import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

// Shared clients (keep v1 and v1beta clients strictly separate)
function createStandardAi() {
  return new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: {
      headers: { 'User-Agent': 'aistudio-build' },
    },
  });
}

function createBetaMediaAi() {
  return new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    apiVersion: 'v1beta',
    httpOptions: {
      timeout: 300_000,
      headers: { 'User-Agent': 'aistudio-build' },
    },
  });
}

function extractApiError(err: unknown): { status: number; message: string; code?: string } {
  const raw = err instanceof Error ? err.message : String(err);
  const statusMatch = raw.match(/\b(400|401|403|404|429|500|503)\b/);
  const status = statusMatch ? Number(statusMatch[1]) : 500;
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      code: 'RESOURCE_EXHAUSTED',
      message: 'Quota exceeded or this model requires a billing-enabled API key in Settings > Secrets.',
    };
  }
  if (raw.includes('API_KEY_INVALID') || raw.includes('PERMISSION_DENIED') || raw.includes('403')) {
    return {
      status: 403,
      code: 'PERMISSION_DENIED',
      message: 'API key missing or lacking permission. Check your selected key in Settings > Secrets.',
    };
  }
  return { status, message: raw };
}

function getFullOutputText(interaction: any): string {
  let text = '';
  for (const step of interaction?.steps ?? []) {
    if (step?.type === 'model_output') {
      for (const content of step?.content ?? []) {
        if (content?.type === 'text' && typeof content.text === 'string') {
          text += content.text;
        }
      }
    }
  }
  return text || (typeof interaction?.output_text === 'string' ? interaction.output_text : '');
}

function extractResearchProgress(interaction: any) {
  const thoughts: string[] = [];
  const searches: string[] = [];
  const citations: { title: string; url: string }[] = [];
  const seenUrls = new Set<string>();

  for (const step of interaction?.steps ?? []) {
    if (step?.type === 'thought' && Array.isArray(step.summary)) {
      const t = step.summary
        .filter((c: any) => c?.type === 'text' && typeof c.text === 'string')
        .map((c: any) => c.text)
        .join(' ')
        .trim();
      if (t) thoughts.push(t);
    }
    if (step?.type === 'google_search_call') {
      const queries = step?.arguments?.queries ?? step?.queries ?? [];
      if (Array.isArray(queries)) {
        for (const q of queries) {
          if (typeof q === 'string' && q.trim()) searches.push(q.trim());
        }
      } else if (typeof step?.query === 'string') {
        searches.push(step.query);
      }
    }
    if (step?.type === 'google_search_result' && Array.isArray(step?.result)) {
      for (const item of step.result) {
        const url = item?.url || item?.uri;
        if (typeof url === 'string' && url.startsWith('http') && !seenUrls.has(url)) {
          seenUrls.add(url);
          citations.push({
            title: typeof item?.title === 'string' && item.title ? item.title : url,
            url,
          });
        }
      }
    }
    if (step?.type === 'model_output' && Array.isArray(step?.content)) {
      for (const content of step.content) {
        if (Array.isArray(content?.annotations)) {
          for (const ann of content.annotations) {
            const url = ann?.url || ann?.uri || ann?.url_citation?.url;
            if (typeof url === 'string' && url.startsWith('http') && !seenUrls.has(url)) {
              seenUrls.add(url);
              citations.push({
                title: ann?.title || ann?.url_citation?.title || url,
                url,
              });
            }
          }
        }
      }
    }
  }

  return {
    thoughts: thoughts.slice(-12),
    searches: Array.from(new Set(searches)).slice(-15),
    citations: citations.slice(0, 25),
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '25mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, hasApiKey: Boolean(process.env.GEMINI_API_KEY) });
  });

  // ---------------------------------------------------------------------------
  // 1. Editable Layered SVG Studio (gemini-nano-banana-3 via v1beta)
  // ---------------------------------------------------------------------------
  app.post('/api/studio/svg-layers', async (req: Request, res: Response) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        return res.status(400).json({ error: 'GEMINI_API_KEY is not configured in Settings > Secrets.' });
      }
      const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
      const aspectRatio = ['1:1', '16:9', '4:3', '3:4'].includes(req.body?.aspectRatio)
        ? req.body.aspectRatio
        : '1:1';
      if (!prompt || prompt.length > 600) {
        return res.status(400).json({ error: 'Please provide a prompt between 1 and 600 characters.' });
      }

      const imageBetaAi = createBetaMediaAi();
      const interaction: any = await imageBetaAi.interactions.create({
        model: 'gemini-nano-banana-3',
        input: prompt,
        generation_config: {
          image_config: { task: 'svg_layering' },
          thinking_level: 'medium',
        } as any,
        response_format: {
          type: 'image',
          aspect_ratio: aspectRatio,
        } as any,
        store: false,
      });

      let svgMarkup = '';
      let previewDataUrl = '';
      for (const step of interaction?.steps ?? []) {
        if (step?.type === 'model_output') {
          for (const block of step?.content ?? []) {
            if (block?.type === 'image' && block?.data) {
              const mime = String(block.mime_type || '').toLowerCase();
              if (mime.includes('svg')) {
                svgMarkup = Buffer.from(block.data, 'base64').toString('utf-8');
              } else if (!previewDataUrl) {
                previewDataUrl = `data:${mime || 'image/png'};base64,${block.data}`;
              }
            } else if (block?.type === 'text' && typeof block?.text === 'string' && block.text.includes('<svg')) {
              const match = block.text.match(/<svg[\s\S]*?<\/svg>/i);
              if (match && !svgMarkup) svgMarkup = match[0];
            }
          }
        }
      }

      if (!svgMarkup && interaction?.output_image?.data) {
        const outMime = String(interaction.output_image.mime_type || '').toLowerCase();
        if (outMime.includes('svg')) {
          svgMarkup = Buffer.from(interaction.output_image.data, 'base64').toString('utf-8');
        } else {
          previewDataUrl = `data:${outMime || 'image/png'};base64,${interaction.output_image.data}`;
        }
      }

      if (!svgMarkup) {
        return res.status(502).json({
          error: 'No layered SVG markup was returned for this prompt. Try a cleaner emblem, badge, or vector poster description.',
          previewDataUrl: previewDataUrl || undefined,
        });
      }

      res.json({ svg: svgMarkup, previewDataUrl: previewDataUrl || null });
    } catch (err) {
      const parsed = extractApiError(err);
      console.error('[svg-layers]', parsed.message);
      res.status(parsed.status).json({ error: parsed.message, code: parsed.code });
    }
  });

  // ---------------------------------------------------------------------------
  // 2. Animate Image into Video (gemini-omni-1.2-flash via v1beta)
  // ---------------------------------------------------------------------------
  app.post('/api/studio/animate-video', async (req: Request, res: Response) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        return res.status(400).json({ error: 'GEMINI_API_KEY is not configured in Settings > Secrets.' });
      }
      const imageBase64 = typeof req.body?.imageBase64 === 'string' ? req.body.imageBase64.trim() : '';
      const mimeType = typeof req.body?.mimeType === 'string' ? req.body.mimeType.trim() : 'image/png';
      const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
      const aspectRatio = req.body?.aspectRatio === '9:16' ? '9:16' : '16:9';
      const allowedDurations = ['3s', '4s', '5s', '6s', '7s', '8s', '9s', '10s'];
      const duration = allowedDurations.includes(req.body?.duration) ? req.body.duration : '5s';

      if (!imageBase64) {
        return res.status(400).json({ error: 'Please upload a valid starting image.' });
      }
      if (!['image/png', 'image/jpeg', 'image/webp'].includes(mimeType)) {
        return res.status(400).json({ error: 'Unsupported image format. Use PNG, JPEG, or WebP.' });
      }
      if (!prompt || prompt.length > 600) {
        return res.status(400).json({ error: 'Please provide a motion prompt between 1 and 600 characters.' });
      }

      const mediaBetaAi = createBetaMediaAi();
      const interaction: any = await mediaBetaAi.interactions.create(
        {
          model: 'gemini-omni-1.2-flash',
          input: [
            { type: 'image', mime_type: mimeType, data: imageBase64 },
            { type: 'text', text: prompt },
          ],
          background: false,
          store: false,
          stream: false,
          response_format: {
            type: 'video',
            aspect_ratio: aspectRatio,
            duration,
            resolution: '720p',
          } as any,
        },
        { timeout: 300_000 }
      );

      const videoPart = interaction?.output_video;
      let videoBuffer: Buffer | null = null;
      let outputMime = videoPart?.mime_type || 'video/mp4';

      if (videoPart?.data) {
        videoBuffer = Buffer.from(videoPart.data, 'base64');
      } else if (videoPart?.uri) {
        const parsedUri = new URL(videoPart.uri);
        if (
          parsedUri.protocol !== 'https:' ||
          parsedUri.hostname !== 'generativelanguage.googleapis.com'
        ) {
          throw new Error(`Unexpected video output host: ${parsedUri.origin}`);
        }
        const upstream = await fetch(parsedUri, {
          headers: { 'x-goog-api-key': process.env.GEMINI_API_KEY ?? '' },
        });
        if (!upstream.ok) {
          throw new Error(`Video download failed: HTTP ${upstream.status}`);
        }
        outputMime = upstream.headers.get('content-type') || outputMime;
        videoBuffer = Buffer.from(await upstream.arrayBuffer());
      }

      if (!videoBuffer) {
        return res.status(502).json({
          error: `No video output returned (status: ${interaction?.status ?? 'unknown'}).`,
        });
      }

      res.setHeader('Content-Type', outputMime);
      res.setHeader('Content-Length', String(videoBuffer.length));
      res.send(videoBuffer);
    } catch (err) {
      const parsed = extractApiError(err);
      console.error('[animate-video]', parsed.message);
      res.status(parsed.status).json({ error: parsed.message, code: parsed.code });
    }
  });

  // ---------------------------------------------------------------------------
  // 3. Autonomous Deep Research Agent (deep-research-preview-04-2026)
  // ---------------------------------------------------------------------------
  app.post('/api/research/start', async (req: Request, res: Response) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        return res.status(400).json({ error: 'GEMINI_API_KEY is not configured in Settings > Secrets.' });
      }
      const topic = typeof req.body?.topic === 'string' ? req.body.topic.trim() : '';
      const collaborative = Boolean(req.body?.collaborative);
      const previousInteractionId =
        typeof req.body?.previousInteractionId === 'string' && req.body.previousInteractionId.trim()
          ? req.body.previousInteractionId.trim()
          : undefined;

      if (!topic || topic.length > 500) {
        return res.status(400).json({ error: 'Please enter a research topic (up to 500 characters).' });
      }

      const ai = createStandardAi();
      const payload: any = {
        agent: 'deep-research-preview-04-2026',
        input: topic,
        background: true,
        agent_config: {
          type: 'deep-research',
          thinking_summaries: 'auto',
          collaborative_planning: collaborative,
        },
      };
      if (previousInteractionId) {
        payload.previous_interaction_id = previousInteractionId;
      }

      const interaction: any = await ai.interactions.create(payload);
      res.json({
        interactionId: interaction.id,
        status: interaction.status || 'in_progress',
      });
    } catch (err) {
      const parsed = extractApiError(err);
      console.error('[research/start]', parsed.message);
      res.status(parsed.status).json({ error: parsed.message, code: parsed.code });
    }
  });

  app.get('/api/research/:id', async (req: Request, res: Response) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        return res.status(400).json({ error: 'GEMINI_API_KEY is not configured in Settings > Secrets.' });
      }
      const id = String(req.params.id || '').trim();
      if (!id || !/^[a-zA-Z0-9_\-:.]+$/.test(id)) {
        return res.status(400).json({ error: 'Invalid interaction ID.' });
      }
      const ai = createStandardAi();
      const result: any = await ai.interactions.get(id);
      const progress = extractResearchProgress(result);
      const fullText = getFullOutputText(result);
      res.json({
        interactionId: result.id || id,
        status: result.status || 'in_progress',
        error: result.error || null,
        report: fullText,
        thoughts: progress.thoughts,
        searches: progress.searches,
        citations: progress.citations,
      });
    } catch (err) {
      const parsed = extractApiError(err);
      console.error('[research/get]', parsed.message);
      res.status(parsed.status).json({ error: parsed.message, code: parsed.code });
    }
  });

  // ---------------------------------------------------------------------------
  // Vite dev middleware vs. production static bundle
  // ---------------------------------------------------------------------------
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, '.');
    const candidateDist = fs.existsSync(path.join(distPath, 'index.html'))
      ? distPath
      : path.resolve(__dirname, 'dist');
    app.use(express.static(candidateDist));
    app.use('/src/assets', express.static(path.join(candidateDist, 'src/assets')));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(candidateDist, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Obsidian Arcade running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
