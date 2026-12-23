import { useState } from 'react';
import type { GameEntry } from '../types/portal';

interface Props {
  game: GameEntry;
  className?: string;
}

export default function GameCover({ game, className = 'aspect-[4/3]' }: Props) {
  const [failed, setFailed] = useState(false);

  if (game.thumbnail && !failed) {
    return (
      <div className={`relative overflow-hidden bg-[#0b0f15] ${className}`}>
        <img
          src={game.thumbnail}
          alt={game.title}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
        />
        {/* Subtle hover gameplay preview sweep */}
        <div
          aria-hidden="true"
          className="preview-sweep pointer-events-none absolute inset-x-0 h-16 bg-gradient-to-b from-transparent via-[#22d3ee]/20 to-transparent opacity-0"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#07090d]/80 via-transparent to-transparent"
        />
      </div>
    );
  }

  // Stylized SVG/CSS fallback cover (Zero-Broken-Image policy)
  const accent = game.accent === 'lime' ? '#a3e635' : '#22d3ee';
  return (
    <div
      className={`relative overflow-hidden bg-[#0b1018] flex flex-col items-center justify-center p-6 text-center ${className}`}
    >
      <svg
        viewBox="0 0 240 160"
        className="absolute inset-0 w-full h-full opacity-35"
        aria-hidden="true"
      >
        <defs>
          <pattern id={`grid-${game.slug}`} width="24" height="24" patternUnits="userSpaceOnUse">
            <path d="M 24 0 L 0 0 0 24" fill="none" stroke="rgba(148,163,184,0.2)" strokeWidth="0.8" />
          </pattern>
        </defs>
        <rect width="240" height="160" fill={`url(#grid-${game.slug})`} />
        <rect x="44" y="68" width="152" height="24" rx="12" fill="none" stroke={accent} strokeWidth="2" />
        <rect x="108" y="64" width="24" height="32" rx="4" fill={accent} fillOpacity="0.4" />
      </svg>
      <span className="relative z-10 font-display text-lg font-semibold text-white">{game.title}</span>
      <span className="relative z-10 mt-1 text-xs text-slate-400">{game.category}</span>
    </div>
  );
}
