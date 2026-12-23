import { useEffect, useRef, useState } from 'react';
import { Check, Copy, Download, Share2, X } from 'lucide-react';

interface Props {
  open: boolean;
  onClose: () => void;
  gameTitle: string;
  gameSlug: string;
  playerName: string;
  score: number;
  winRate: number;
  streak: number;
  rank: number;
  referralCode: string;
}

export default function ShareScoreCardModal({
  open,
  onClose,
  gameTitle,
  gameSlug,
  playerName,
  score,
  winRate,
  streak,
  rank,
  referralCode,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [format, setFormat] = useState<'landscape' | 'square'>('landscape');
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedImg, setCopiedImg] = useState(false);

  const referralUrl = `${window.location.origin}/game/${gameSlug}?ref=${encodeURIComponent(referralCode)}`;

  useEffect(() => {
    if (!open) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = format === 'landscape' ? 1080 : 1080;
    const h = format === 'landscape' ? 600 : 1080;
    canvas.width = w;
    canvas.height = h;

    // Deep obsidian base
    ctx.fillStyle = '#07090d';
    ctx.fillRect(0, 0, w, h);

    // Subtle geometric accent lines
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, 'rgba(34, 211, 238, 0.14)');
    grad.addColorStop(0.5, 'rgba(7, 9, 13, 0)');
    grad.addColorStop(1, 'rgba(163, 230, 53, 0.14)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Crisp outer frame
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.lineWidth = 2;
    ctx.strokeRect(44, 44, w - 88, h - 88);

    // Top accent bar
    const barGrad = ctx.createLinearGradient(44, 44, w - 44, 44);
    barGrad.addColorStop(0, '#22d3ee');
    barGrad.addColorStop(1, '#a3e635');
    ctx.fillStyle = barGrad;
    ctx.fillRect(44, 44, w - 88, 6);

    // Brand mark
    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 22px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('OBSIDIAN ARCADE', 88, 118);

    ctx.fillStyle = '#22d3ee';
    ctx.textAlign = 'right';
    ctx.fillText(`RANK #${rank}`, w - 88, 118);
    ctx.textAlign = 'left';

    // Game Title
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 62px "Outfit", system-ui, sans-serif';
    ctx.fillText(gameTitle, 88, format === 'landscape' ? 208 : 260);

    // Player subtitle
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '500 26px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(`Achieved by ${playerName}`, 88, format === 'landscape' ? 254 : 316);

    // Big Score
    const scoreY = format === 'landscape' ? 378 : 500;
    ctx.fillStyle = '#a3e635';
    ctx.font = '700 120px "JetBrains Mono", monospace';
    ctx.fillText(score.toLocaleString(), 88, scoreY);

    ctx.fillStyle = '#64748b';
    ctx.font = '500 20px "JetBrains Mono", monospace';
    ctx.fillText('POINTS SCORED', 88, scoreY + 34);

    // Stats row
    const statsY = format === 'landscape' ? 470 : 680;
    const stats = [
      { label: 'WIN RATE', value: `${winRate.toFixed(1)}%` },
      { label: 'BEST STREAK', value: `${streak}` },
      { label: 'REF CODE', value: referralCode },
    ];
    stats.forEach((st, idx) => {
      const sx = 88 + idx * 305;
      ctx.fillStyle = '#94a3b8';
      ctx.font = '500 18px "JetBrains Mono", monospace';
      ctx.fillText(st.label, sx, statsY);
      ctx.fillStyle = '#f8fafc';
      ctx.font = '700 34px "JetBrains Mono", monospace';
      ctx.fillText(st.value, sx, statsY + 42);
    });

    // Referral footer line
    const footY = h - 76;
    ctx.fillStyle = '#22d3ee';
    ctx.font = '500 20px "JetBrains Mono", monospace';
    ctx.fillText(`Play & beat my score -> ${referralUrl.replace(/^https?:\/\//, '')}`, 88, footY);
  }, [open, format, gameTitle, playerName, score, winRate, streak, rank, referralCode, referralUrl]);

  if (!open) return null;

  const downloadPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = `${gameSlug}-${score}.png`;
    a.click();
  };

  const copyImage = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (blob && 'ClipboardItem' in window && navigator.clipboard?.write) {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        setCopiedImg(true);
        setTimeout(() => setCopiedImg(false), 1800);
      } else {
        downloadPng();
      }
    } catch {
      downloadPng();
    }
  };

  const copyReferral = async () => {
    try {
      await navigator.clipboard.writeText(referralUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // ignore
    }
  };

  const shareText = `I scored ${score.toLocaleString()} pts in ${gameTitle} (Rank #${rank}, ${winRate.toFixed(1)}% win rate) on Obsidian Arcade! Think you can beat me?`;

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="w-full max-w-2xl rounded-2xl border border-white/10 bg-[#0e1218] p-5 sm:p-6 space-y-5 my-auto">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-semibold text-white">Share Score Card</h2>
            <p className="text-xs text-slate-400">Export a high-contrast PNG or post your referral challenge link.</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share modal"
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/5"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setFormat('landscape')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              format === 'landscape' ? 'bg-white text-[#07090d]' : 'bg-white/5 text-slate-300 hover:bg-white/10'
            }`}
          >
            Landscape (X / FB)
          </button>
          <button
            type="button"
            onClick={() => setFormat('square')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              format === 'square' ? 'bg-white text-[#07090d]' : 'bg-white/5 text-slate-300 hover:bg-white/10'
            }`}
          >
            Square (Feed / Story)
          </button>
        </div>

        <div className="rounded-xl overflow-hidden border border-white/10 bg-[#07090d]">
          <canvas
            ref={canvasRef}
            className={`w-full h-auto block ${format === 'square' ? 'max-h-[380px] object-contain mx-auto' : ''}`}
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={downloadPng}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#a3e635] text-[#07090d] text-xs font-semibold hover:bg-[#bef264]"
          >
            <Download className="w-3.5 h-3.5" />
            Download PNG
          </button>
          <button
            type="button"
            onClick={copyImage}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-white/15 text-slate-200 text-xs font-medium hover:bg-white/5"
          >
            {copiedImg ? <Check className="w-3.5 h-3.5 text-[#a3e635]" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedImg ? 'Copied Card' : 'Copy Image'}
          </button>
          <button
            type="button"
            onClick={copyReferral}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[#22d3ee]/40 text-[#22d3ee] text-xs font-medium hover:bg-[#22d3ee]/10"
          >
            {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Share2 className="w-3.5 h-3.5" />}
            {copiedLink ? 'Link Copied' : 'Copy Referral Link'}
          </button>
        </div>

        <div className="pt-3 border-t border-white/8 flex flex-wrap items-center gap-4 text-xs text-slate-400">
          <span>Share directly:</span>
          <a
            href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(referralUrl)}`}
            target="_blank"
            rel="noreferrer"
            className="text-slate-200 hover:text-[#22d3ee] underline underline-offset-4"
          >
            X
          </a>
          <a
            href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(referralUrl)}`}
            target="_blank"
            rel="noreferrer"
            className="text-slate-200 hover:text-[#22d3ee] underline underline-offset-4"
          >
            Facebook
          </a>
          <a
            href={`https://wa.me/?text=${encodeURIComponent(`${shareText} ${referralUrl}`)}`}
            target="_blank"
            rel="noreferrer"
            className="text-slate-200 hover:text-[#22d3ee] underline underline-offset-4"
          >
            WhatsApp
          </a>
        </div>
      </div>
    </div>
  );
}
