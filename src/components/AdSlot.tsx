import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { PortalAdConfig } from '../types/portal';

interface SlotProps {
  variant: 'leaderboard' | 'banner' | 'sidebar';
  config: PortalAdConfig;
}

export function AdSlot({ variant, config }: SlotProps) {
  if (variant === 'leaderboard' && !config.topLeaderboardEnabled) return null;
  if (variant === 'banner' && !config.inFeedBannerEnabled) return null;
  if (variant === 'sidebar' && !config.sidebarUnitEnabled) return null;

  const slotId =
    variant === 'leaderboard'
      ? config.topSlotId
      : variant === 'banner'
        ? config.bannerSlotId
        : config.sidebarSlotId;

  const dimensions =
    variant === 'leaderboard'
      ? 'hidden lg:flex w-full max-w-[728px] h-[90px] mx-auto'
      : variant === 'banner'
        ? 'flex w-full min-h-[100px] sm:min-h-[112px]'
        : 'flex w-full min-h-[250px]';

  return (
    <aside
      aria-label="Advertisement"
      className={`${dimensions} flex-col items-center justify-center rounded-xl border border-white/8 bg-[#0b0f15] px-4 py-3 text-center select-none`}
    >
      <span className="text-[11px] font-medium tracking-wider uppercase text-slate-500">Ad</span>
      <p className="mt-1 text-xs text-slate-400">
        {variant === 'leaderboard'
          ? 'Reserved 728×90 Leaderboard Placement'
          : variant === 'banner'
            ? 'Responsive Display Sponsor Slot'
            : 'Sticky 300×250 Partner Placement'}
      </p>
      <span className="mt-1 text-[11px] font-mono tabular-nums text-slate-600">
        {config.publisherId ? `${config.publisherId} · ` : ''}
        {slotId || 'UNCONFIGURED'}
      </span>
    </aside>
  );
}

interface InterstitialProps {
  open: boolean;
  slotId: string;
  onContinue: () => void;
}

export function PreGameAdModal({ open, slotId, onContinue }: InterstitialProps) {
  const [countdown, setCountdown] = useState(3);

  useEffect(() => {
    if (!open) return;
    setCountdown(3);
    const id = window.setInterval(() => {
      setCountdown((c) => {
        if (c <= 1) {
          window.clearInterval(id);
          return 0;
        }
        return c - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [open]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#0e1218] p-6 space-y-4">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium uppercase tracking-wider text-slate-400">Ad · Pre-Game</span>
          <button
            type="button"
            disabled={countdown > 0}
            onClick={onContinue}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white disabled:opacity-40"
            aria-label="Skip ad"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="min-h-[200px] rounded-xl border border-white/8 bg-[#07090d] flex flex-col items-center justify-center text-center p-6">
          <p className="text-sm font-medium text-slate-200">Sponsored Slot Placeholder</p>
          <p className="mt-1 text-xs font-mono text-slate-500">{slotId || 'OBS-INTERSTITIAL'}</p>
        </div>
        <button
          type="button"
          disabled={countdown > 0}
          onClick={onContinue}
          className="w-full py-2.5 rounded-lg bg-[#a3e635] text-[#07090d] text-sm font-semibold hover:bg-[#bef264] disabled:bg-slate-800 disabled:text-slate-400 transition-colors"
        >
          {countdown > 0 ? `Continue in ${countdown}s` : 'Launch Game'}
        </button>
      </div>
    </div>
  );
}
