import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import DOMPurify from 'dompurify';
import {
  ArrowDown,
  ArrowUp,
  Download,
  Eye,
  EyeOff,
  Film,
  Layers,
  Loader2,
  Search,
  Upload,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  fetchUserResearchReports,
  saveResearchReport,
  saveStudioAssetMeta,
} from '../lib/storage';
import type { ResearchReportRecord } from '../types/portal';

interface Props {
  user: User | null;
}

type StudioTab = 'svg' | 'video' | 'research';

interface SvgLayerItem {
  id: string;
  label: string;
  visible: boolean;
  html: string;
}

interface TextEditItem {
  index: number;
  value: string;
}

export default function StudioPage({ user }: Props) {
  const [tab, setTab] = useState<StudioTab>('svg');

  // --- 1. Editable Layered SVG State ---
  const [svgPrompt, setSvgPrompt] = useState(
    'Minimalist neo-arcade championship emblem with cyan geometric wings, electric lime shield, and bold text "APEX"'
  );
  const [svgAspect, setSvgAspect] = useState<'1:1' | '16:9' | '4:3' | '3:4'>('1:1');
  const [svgLoading, setSvgLoading] = useState(false);
  const [svgError, setSvgError] = useState('');
  const [svgRaw, setSvgRaw] = useState('');
  const [svgViewBox, setSvgViewBox] = useState('0 0 512 512');
  const [svgLayers, setSvgLayers] = useState<SvgLayerItem[]>([]);
  const [svgTexts, setSvgTexts] = useState<TextEditItem[]>([]);
  const [accentColor, setAccentColor] = useState('#a3e635');
  const [svgPreviewUrl, setSvgPreviewUrl] = useState<string | null>(null);

  // --- 2. Image-to-Video State ---
  const [videoFileBase64, setVideoFileBase64] = useState('');
  const [videoFileMime, setVideoFileMime] = useState('image/png');
  const [videoPreviewImg, setVideoPreviewImg] = useState('');
  const [videoPrompt, setVideoPrompt] = useState(
    'Smooth slow cinematic camera push-in with subtle cyan light pulses moving across the dark metallic geometry.'
  );
  const [videoAspect, setVideoAspect] = useState<'16:9' | '9:16'>('16:9');
  const [videoDuration, setVideoDuration] = useState('5s');
  const [videoLoading, setVideoLoading] = useState(false);
  const [videoError, setVideoError] = useState('');
  const [videoUrl, setVideoUrl] = useState('');

  // --- 3. Deep Research State ---
  const [researchTopic, setResearchTopic] = useState(
    'HTML5 web gaming portals monetization benchmarks and viral social sharing mechanics in 2026'
  );
  const [collaborative, setCollaborative] = useState(false);
  const [researchLoading, setResearchLoading] = useState(false);
  const [researchError, setResearchError] = useState('');
  const [researchStatus, setResearchStatus] = useState('');
  const [researchInteractionId, setResearchInteractionId] = useState('');
  const [researchThoughts, setResearchThoughts] = useState<string[]>([]);
  const [researchSearches, setResearchSearches] = useState<string[]>([]);
  const [researchCitations, setResearchCitations] = useState<{ title: string; url: string }[]>([]);
  const [researchReport, setResearchReport] = useState('');
  const [savedReports, setSavedReports] = useState<ResearchReportRecord[]>([]);
  const pollRef = useRef<number | null>(null);

  useEffect(() => {
    if (!user || !user.emailVerified) return;
    fetchUserResearchReports(user)
      .then(setSavedReports)
      .catch(() => {});
  }, [user]);

  useEffect(() => {
    return () => {
      if (pollRef.current) window.clearInterval(pollRef.current);
    };
  }, []);

  const parseSvgIntoLayers = (rawSvg: string) => {
    const clean = DOMPurify.sanitize(rawSvg, { USE_PROFILES: { svg: true } });
    const parser = new DOMParser();
    const doc = parser.parseFromString(clean, 'image/svg+xml');
    const svgEl = doc.querySelector('svg');
    if (!svgEl) return;

    setSvgViewBox(svgEl.getAttribute('viewBox') || '0 0 512 512');
    const groups = Array.from(svgEl.children).filter((el) => el.tagName.toLowerCase() === 'g');
    const nodes = groups.length > 0 ? groups : Array.from(svgEl.children);
    const parsedLayers: SvgLayerItem[] = nodes.map((el, idx) => ({
      id: el.getAttribute('id') || `layer-${idx + 1}`,
      label: el.getAttribute('id') || `${el.tagName.toUpperCase()} ${idx + 1}`,
      visible: true,
      html: el.outerHTML,
    }));
    setSvgLayers(parsedLayers);

    const textNodes = Array.from(svgEl.querySelectorAll('text')).map((t, index) => ({
      index,
      value: t.textContent || '',
    }));
    setSvgTexts(textNodes);
    setSvgRaw(clean);
  };

  const buildComposedSvg = (): string => {
    const inner = svgLayers
      .filter((l) => l.visible)
      .map((l) => l.html)
      .join('\n');
    let composed = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${svgViewBox}" width="100%" height="100%">\n${inner}\n</svg>`;
    if (svgTexts.length > 0) {
      const parser = new DOMParser();
      const doc = parser.parseFromString(composed, 'image/svg+xml');
      const els = doc.querySelectorAll('text');
      svgTexts.forEach((item) => {
        if (els[item.index]) els[item.index].textContent = item.value;
      });
      composed = doc.documentElement.outerHTML;
    }
    return DOMPurify.sanitize(composed, { USE_PROFILES: { svg: true } });
  };

  const applyAccentToVisibleLayers = (color: string) => {
    setAccentColor(color);
    setSvgLayers((prev) =>
      prev.map((layer, idx) => {
        if (!layer.visible || idx === 0) return layer;
        const parser = new DOMParser();
        const doc = parser.parseFromString(`<svg xmlns="http://www.w3.org/2000/svg">${layer.html}</svg>`, 'image/svg+xml');
        const shapes = doc.querySelectorAll('path, polygon, rect, circle, ellipse, line');
        shapes.forEach((s) => {
          const fill = s.getAttribute('fill');
          if (fill && fill !== 'none' && !fill.startsWith('url(') && fill !== '#000000' && fill !== '#07090d') {
            s.setAttribute('fill', color);
          }
          const stroke = s.getAttribute('stroke');
          if (stroke && stroke !== 'none' && !stroke.startsWith('url(')) {
            s.setAttribute('stroke', color);
          }
        });
        return { ...layer, html: doc.documentElement.innerHTML };
      })
    );
  };

  const handleGenerateSvg = async (e: FormEvent) => {
    e.preventDefault();
    setSvgLoading(true);
    setSvgError('');
    setSvgPreviewUrl(null);
    try {
      const res = await fetch('/api/studio/svg-layers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: svgPrompt, aspectRatio: svgAspect }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSvgError(data?.error || 'Could not generate layered SVG.');
        return;
      }
      if (data.previewDataUrl) setSvgPreviewUrl(data.previewDataUrl);
      if (data.svg) {
        parseSvgIntoLayers(data.svg);
        if (user && user.emailVerified) {
          saveStudioAssetMeta(user, 'layered_svg', svgPrompt.slice(0, 60), svgPrompt, svgAspect).catch(() => {});
        }
      }
    } catch (err) {
      setSvgError(err instanceof Error ? err.message : 'Request failed.');
    } finally {
      setSvgLoading(false);
    }
  };

  const moveLayer = (index: number, dir: -1 | 1) => {
    const nextIdx = index + dir;
    if (nextIdx < 0 || nextIdx >= svgLayers.length) return;
    const copy = [...svgLayers];
    const [moved] = copy.splice(index, 1);
    copy.splice(nextIdx, 0, moved);
    setSvgLayers(copy);
  };

  const exportSvg = () => {
    const markup = buildComposedSvg();
    const blob = new Blob([markup], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'obsidian-arcade-layers.svg';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setVideoError('');
    setVideoFileMime(file.type || 'image/png');
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      setVideoPreviewImg(result);
      const comma = result.indexOf(',');
      setVideoFileBase64(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.readAsDataURL(file);
  };

  const handleAnimateVideo = async (e: FormEvent) => {
    e.preventDefault();
    if (!videoFileBase64) {
      setVideoError('Upload a starting image first.');
      return;
    }
    setVideoLoading(true);
    setVideoError('');
    if (videoUrl) {
      URL.revokeObjectURL(videoUrl);
      setVideoUrl('');
    }
    try {
      const res = await fetch('/api/studio/animate-video', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: videoFileBase64,
          mimeType: videoFileMime,
          prompt: videoPrompt,
          aspectRatio: videoAspect,
          duration: videoDuration,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: 'Video generation failed.' }));
        setVideoError(err?.error || 'Video generation failed.');
        return;
      }
      const blob = await res.blob();
      setVideoUrl(URL.createObjectURL(blob));
      if (user && user.emailVerified) {
        saveStudioAssetMeta(user, 'video_trailer', videoPrompt.slice(0, 60), videoPrompt, videoAspect).catch(() => {});
      }
    } catch (err) {
      setVideoError(err instanceof Error ? err.message : 'Request failed.');
    } finally {
      setVideoLoading(false);
    }
  };

  const startPollingResearch = (id: string, topicSnapshot: string) => {
    if (pollRef.current) window.clearInterval(pollRef.current);
    const pollOnce = async () => {
      try {
        const res = await fetch(`/api/research/${encodeURIComponent(id)}`);
        const data = await res.json();
        if (!res.ok) {
          setResearchError(data?.error || 'Polling failed.');
          setResearchLoading(false);
          if (pollRef.current) window.clearInterval(pollRef.current);
          return;
        }
        setResearchStatus(data.status || 'in_progress');
        if (Array.isArray(data.thoughts)) setResearchThoughts(data.thoughts);
        if (Array.isArray(data.searches)) setResearchSearches(data.searches);
        if (Array.isArray(data.citations)) setResearchCitations(data.citations);
        if (data.report) setResearchReport(data.report);

        if (data.status === 'completed' || data.status === 'failed') {
          setResearchLoading(false);
          if (pollRef.current) window.clearInterval(pollRef.current);
          if (data.status === 'failed' && data.error) {
            setResearchError(String(data.error));
          }
          if (data.status === 'completed' && user && user.emailVerified) {
            saveResearchReport(user, topicSnapshot, 'completed', data.report || '')
              .then((saved) => {
                if (saved) setSavedReports((prev) => [saved, ...prev]);
              })
              .catch(() => {});
          }
        }
      } catch (err) {
        setResearchError(err instanceof Error ? err.message : 'Network error polling research.');
      }
    };
    pollOnce();
    pollRef.current = window.setInterval(pollOnce, 5000);
  };

  const handleStartResearch = async (e: FormEvent, followUpPrevId?: string) => {
    e.preventDefault();
    setResearchLoading(true);
    setResearchError('');
    setResearchStatus('in_progress');
    if (!followUpPrevId) {
      setResearchReport('');
      setResearchThoughts([]);
      setResearchSearches([]);
      setResearchCitations([]);
    }
    try {
      const res = await fetch('/api/research/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic: researchTopic,
          collaborative: followUpPrevId ? false : collaborative,
          previousInteractionId: followUpPrevId,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setResearchError(data?.error || 'Could not start deep research.');
        setResearchLoading(false);
        return;
      }
      setResearchInteractionId(data.interactionId);
      startPollingResearch(data.interactionId, researchTopic);
    } catch (err) {
      setResearchError(err instanceof Error ? err.message : 'Failed to start research.');
      setResearchLoading(false);
    }
  };

  const composedSvg = svgRaw ? buildComposedSvg() : '';

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-white">Creator Studio</h1>
          <p className="mt-1 text-sm text-slate-400">
            Generate editable vector layers, animate promotional game trailers, and run cited market research.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-[#0e1218] border border-white/10 self-start">
          {[
            { id: 'svg' as StudioTab, label: 'SVG Layers', icon: Layers },
            { id: 'video' as StudioTab, label: 'Image to Video', icon: Film },
            { id: 'research' as StudioTab, label: 'Deep Research', icon: Search },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  tab === item.id ? 'bg-white text-[#07090d]' : 'text-slate-300 hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: Editable Layered SVG */}
      {tab === 'svg' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 rounded-2xl border border-white/10 bg-[#0e1218] p-6 space-y-5">
            <form onSubmit={handleGenerateSvg} className="space-y-4">
              <div>
                <h2 className="font-display text-lg font-semibold text-white">Editable Layered SVG</h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Powered by <span className="font-mono text-slate-300">gemini-nano-banana-3</span>. Requires a paid API key in Settings &gt; Secrets.
                </p>
              </div>
              <textarea
                rows={4}
                value={svgPrompt}
                onChange={(e) => setSvgPrompt(e.target.value)}
                placeholder="Describe a layered game badge, icon, or vector poster..."
                className="w-full rounded-xl border border-white/12 bg-[#07090d] p-3 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#22d3ee]"
              />
              <div className="flex items-center gap-3">
                <select
                  value={svgAspect}
                  onChange={(e) => setSvgAspect(e.target.value as typeof svgAspect)}
                  className="rounded-lg border border-white/12 bg-[#07090d] px-3 py-2 text-xs text-white"
                >
                  <option value="1:1">1:1 Square</option>
                  <option value="16:9">16:9 Landscape</option>
                  <option value="4:3">4:3 Card</option>
                  <option value="3:4">3:4 Poster</option>
                </select>
                <button
                  type="submit"
                  disabled={svgLoading}
                  className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#a3e635] text-[#07090d] text-xs font-semibold hover:bg-[#bef264] disabled:opacity-50"
                >
                  {svgLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {svgLoading ? 'Generating Layers...' : 'Generate Layered SVG'}
                </button>
              </div>
              {svgError && (
                <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
                  {svgError}
                </div>
              )}
            </form>

            {svgLayers.length > 0 && (
              <div className="pt-4 border-t border-white/8 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-white">Layers ({svgLayers.length})</h3>
                  <label className="inline-flex items-center gap-2 text-xs text-slate-300">
                    Accent
                    <input
                      type="color"
                      value={accentColor}
                      onChange={(e) => applyAccentToVisibleLayers(e.target.value)}
                      className="w-6 h-6 rounded bg-transparent border border-white/15 cursor-pointer"
                    />
                  </label>
                </div>
                <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                  {svgLayers.map((layer, idx) => (
                    <div
                      key={`${layer.id}-${idx}`}
                      className="flex items-center justify-between gap-2 rounded-lg border border-white/8 bg-[#07090d] px-3 py-2 text-xs"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setSvgLayers((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, visible: !item.visible } : item))
                          )
                        }
                        className="inline-flex items-center gap-2 text-slate-200 min-w-0"
                      >
                        {layer.visible ? (
                          <Eye className="w-3.5 h-3.5 text-[#a3e635] shrink-0" />
                        ) : (
                          <EyeOff className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                        )}
                        <span className="truncate">{layer.label}</span>
                      </button>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => moveLayer(idx, -1)}
                          className="p-1 text-slate-400 hover:text-white"
                          aria-label="Move layer up"
                        >
                          <ArrowUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveLayer(idx, 1)}
                          className="p-1 text-slate-400 hover:text-white"
                          aria-label="Move layer down"
                        >
                          <ArrowDown className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                {svgTexts.length > 0 && (
                  <div className="space-y-2">
                    <h3 className="text-xs font-semibold text-white">Live Text Copy</h3>
                    {svgTexts.map((t) => (
                      <input
                        key={t.index}
                        value={t.value}
                        onChange={(e) =>
                          setSvgTexts((prev) =>
                            prev.map((item) =>
                              item.index === t.index ? { ...item, value: e.target.value } : item
                            )
                          )
                        }
                        className="w-full rounded-lg border border-white/12 bg-[#07090d] px-3 py-1.5 text-xs text-white"
                      />
                    ))}
                  </div>
                )}

                <button
                  type="button"
                  onClick={exportSvg}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-lg border border-[#22d3ee]/40 text-[#22d3ee] text-xs font-semibold hover:bg-[#22d3ee]/10"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export .svg
                </button>
              </div>
            )}
          </div>

          <div className="lg:col-span-7 rounded-2xl border border-white/10 bg-[#0b0f15] min-h-[420px] flex items-center justify-center p-6">
            {composedSvg ? (
              <div
                className="w-full max-w-[500px] aspect-square flex items-center justify-center"
                dangerouslySetInnerHTML={{ __html: composedSvg }}
              />
            ) : svgPreviewUrl ? (
              <img src={svgPreviewUrl} alt="Generated preview" className="max-h-[420px] rounded-xl" />
            ) : (
              <div className="text-center space-y-2 max-w-sm">
                <Layers className="w-8 h-8 text-slate-600 mx-auto" />
                <p className="text-sm font-medium text-slate-300">No layered SVG generated yet</p>
                <p className="text-xs text-slate-500">
                  Enter a prompt to generate sanitized, toggleable vector layers you can recolor and export.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: Animate Image into Video */}
      {tab === 'video' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleAnimateVideo}
            className="lg:col-span-5 rounded-2xl border border-white/10 bg-[#0e1218] p-6 space-y-4"
          >
            <div>
              <h2 className="font-display text-lg font-semibold text-white">Animate Image into Video</h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Powered by <span className="font-mono text-slate-300">gemini-omni-1.2-flash</span>. Requires a paid API key in Settings &gt; Secrets.
              </p>
            </div>

            <label className="block rounded-xl border border-dashed border-white/20 bg-[#07090d] p-5 text-center cursor-pointer hover:border-[#22d3ee]/50 transition-colors">
              <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handleFileUpload} className="sr-only" />
              {videoPreviewImg ? (
                <img src={videoPreviewImg} alt="Uploaded start frame" className="max-h-40 mx-auto rounded-lg object-contain" />
              ) : (
                <div className="space-y-1.5">
                  <Upload className="w-6 h-6 text-slate-400 mx-auto" />
                  <p className="text-xs text-slate-200 font-medium">Upload starting photo (PNG / JPEG / WebP)</p>
                </div>
              )}
            </label>

            <textarea
              rows={3}
              value={videoPrompt}
              onChange={(e) => setVideoPrompt(e.target.value)}
              placeholder="Describe the camera motion and scene animation..."
              className="w-full rounded-xl border border-white/12 bg-[#07090d] p-3 text-xs text-white focus:outline-none focus:border-[#22d3ee]"
            />

            <div className="grid grid-cols-2 gap-3">
              <select
                value={videoAspect}
                onChange={(e) => setVideoAspect(e.target.value as '16:9' | '9:16')}
                className="rounded-lg border border-white/12 bg-[#07090d] px-3 py-2 text-xs text-white"
              >
                <option value="16:9">16:9 Landscape</option>
                <option value="9:16">9:16 Portrait</option>
              </select>
              <select
                value={videoDuration}
                onChange={(e) => setVideoDuration(e.target.value)}
                className="rounded-lg border border-white/12 bg-[#07090d] px-3 py-2 text-xs text-white"
              >
                <option value="4s">4s Clip</option>
                <option value="5s">5s Clip</option>
                <option value="8s">8s Clip</option>
                <option value="10s">10s Clip</option>
              </select>
            </div>

            {videoError && (
              <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
                {videoError}
              </div>
            )}

            <button
              type="submit"
              disabled={videoLoading}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-lg bg-[#22d3ee] text-[#07090d] text-xs font-semibold hover:bg-[#67e8f9] disabled:opacity-50"
            >
              {videoLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {videoLoading ? 'Rendering Video (may take 1–2 min)...' : 'Generate Video Trailer'}
            </button>
          </form>

          <div className="lg:col-span-7 rounded-2xl border border-white/10 bg-[#0b0f15] min-h-[420px] flex flex-col items-center justify-center p-6 gap-4">
            {videoUrl ? (
              <>
                <video
                  src={videoUrl}
                  controls
                  playsInline
                  className={`rounded-xl border border-white/10 max-h-[460px] ${
                    videoAspect === '9:16' ? 'aspect-[9/16]' : 'aspect-video w-full'
                  }`}
                />
                <a
                  href={videoUrl}
                  download={`obsidian-trailer-${videoAspect.replace(':', 'x')}.mp4`}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-white/15 text-xs text-white hover:bg-white/5"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download MP4
                </a>
              </>
            ) : (
              <div className="text-center space-y-2 max-w-sm">
                <Film className="w-8 h-8 text-slate-600 mx-auto" />
                <p className="text-sm font-medium text-slate-300">Ready to animate your cover art</p>
                <p className="text-xs text-slate-500">
                  Upload any game thumbnail or key art and render a 16:9 or 9:16 promotional clip.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: Deep Research Agent */}
      {tab === 'research' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 space-y-5">
            <form
              onSubmit={(e) => handleStartResearch(e)}
              className="rounded-2xl border border-white/10 bg-[#0e1218] p-6 space-y-4"
            >
              <div>
                <h2 className="font-display text-lg font-semibold text-white">Deep Research Agent</h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Powered by <span className="font-mono text-slate-300">deep-research-preview-04-2026</span>. Requires a paid API key in Settings &gt; Secrets.
                </p>
              </div>
              <textarea
                rows={4}
                value={researchTopic}
                onChange={(e) => setResearchTopic(e.target.value)}
                placeholder="Ask a complex question about gaming markets, monetization, or retention..."
                className="w-full rounded-xl border border-white/12 bg-[#07090d] p-3 text-xs text-white focus:outline-none focus:border-[#22d3ee]"
              />
              <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={collaborative}
                  onChange={(e) => setCollaborative(e.target.checked)}
                  className="accent-[#22d3ee]"
                />
                Request collaborative plan before execution
              </label>

              {researchError && (
                <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
                  {researchError}
                </div>
              )}

              <div className="flex items-center gap-2.5">
                <button
                  type="submit"
                  disabled={researchLoading}
                  className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 rounded-lg bg-[#a3e635] text-[#07090d] text-xs font-semibold hover:bg-[#bef264] disabled:opacity-50"
                >
                  {researchLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {researchLoading ? `Running (${researchStatus || 'active'})...` : 'Start Research'}
                </button>
                {collaborative && researchInteractionId && !researchLoading && researchStatus === 'completed' && (
                  <button
                    type="button"
                    onClick={(e) => handleStartResearch(e, researchInteractionId)}
                    className="px-4 py-2.5 rounded-lg border border-[#22d3ee]/40 text-[#22d3ee] text-xs font-semibold hover:bg-[#22d3ee]/10"
                  >
                    Approve Plan
                  </button>
                )}
              </div>
            </form>

            {savedReports.length > 0 && (
              <div className="rounded-2xl border border-white/10 bg-[#0e1218] p-5 space-y-3">
                <h3 className="text-xs font-semibold text-white">Saved Reports</h3>
                <div className="space-y-2">
                  {savedReports.slice(0, 5).map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => {
                        setResearchTopic(r.topic);
                        setResearchReport(r.summary);
                        setResearchStatus(r.status);
                      }}
                      className="w-full text-left rounded-lg border border-white/8 bg-[#07090d] px-3 py-2 text-xs text-slate-200 hover:border-white/25"
                    >
                      <p className="truncate font-medium">{r.topic}</p>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="lg:col-span-7 rounded-2xl border border-white/10 bg-[#0b0f15] p-6 space-y-5 min-h-[420px]">
            {(researchThoughts.length > 0 || researchSearches.length > 0) && (
              <div className="space-y-3 pb-4 border-b border-white/8">
                {researchSearches.length > 0 && (
                  <div className="space-y-1.5">
                    <h3 className="text-xs font-semibold text-[#22d3ee]">Web Searches</h3>
                    <div className="text-xs text-slate-400 space-y-1">
                      {researchSearches.map((q, i) => (
                        <p key={i}>· {q}</p>
                      ))}
                    </div>
                  </div>
                )}
                {researchThoughts.length > 0 && (
                  <div className="space-y-1.5">
                    <h3 className="text-xs font-semibold text-slate-300">Progress Notes</h3>
                    <div className="text-xs text-slate-400 space-y-1 max-h-32 overflow-y-auto">
                      {researchThoughts.map((t, i) => (
                        <p key={i}>{t}</p>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {researchReport ? (
              <div className="space-y-4">
                <div className="whitespace-pre-wrap text-sm text-slate-200 leading-relaxed">
                  {researchReport}
                </div>
                {researchCitations.length > 0 && (
                  <div className="pt-4 border-t border-white/8 space-y-2">
                    <h3 className="text-xs font-semibold text-white">Cited Sources</h3>
                    <ul className="space-y-1.5 text-xs">
                      {researchCitations.map((c, i) => (
                        <li key={i}>
                          <a
                            href={c.url}
                            target="_blank"
                            rel="noreferrer"
                            className="text-[#22d3ee] hover:underline break-all"
                          >
                            {c.title}
                          </a>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            ) : (
              <div className="h-full min-h-[280px] flex flex-col items-center justify-center text-center space-y-2">
                <Search className="w-8 h-8 text-slate-600" />
                <p className="text-sm font-medium text-slate-300">No research report loaded</p>
                <p className="text-xs text-slate-500 max-w-sm">
                  Start an autonomous research run to view live reasoning steps, search queries, and cited findings.
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
