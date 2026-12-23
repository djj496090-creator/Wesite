import { useMemo, useState } from 'react';
import { Trophy } from 'lucide-react';
import type { GameEntry, ScoreRecord } from '../types/portal';

interface Props {
  games: GameEntry[];
  scores: ScoreRecord[];
  onPlayGame: (slug: string) => void;
}

export default function LeaderboardPage({ games, scores, onPlayGame }: Props) {
  const [selectedSlug, setSelectedSlug] = useState<string>('all');

  const rows = useMemo(() => {
    const filtered =
      selectedSlug === 'all' ? scores : scores.filter((s) => s.gameSlug === selectedSlug);
    return [...filtered].sort((a, b) => b.score - a.score).slice(0, 40);
  }, [scores, selectedSlug]);

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-white">Global Leaderboard</h1>
          <p className="mt-1 text-sm text-slate-400">
            Top verified runs across all live HTML5 games. Sign in with Google to save scores to the cloud.
          </p>
        </div>

        <select
          value={selectedSlug}
          onChange={(e) => setSelectedSlug(e.target.value)}
          className="rounded-lg border border-white/12 bg-[#0e1218] px-3.5 py-2 text-xs text-white focus:outline-none focus:border-[#22d3ee]"
        >
          <option value="all">All Games</option>
          {games.map((g) => (
            <option key={g.slug} value={g.slug}>{g.title}</option>
          ))}
        </select>
      </div>

      <div className="rounded-2xl border border-white/10 bg-[#0e1218] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/8 text-xs font-medium text-slate-400">
                <th className="px-5 py-3.5 w-16">Rank</th>
                <th className="px-5 py-3.5">Player</th>
                <th className="px-5 py-3.5">Game</th>
                <th className="px-5 py-3.5 text-right">Score</th>
                <th className="px-5 py-3.5 text-right">Win Rate</th>
                <th className="px-5 py-3.5 text-right">Streak</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/6 text-sm">
              {rows.map((row, idx) => (
                <tr key={row.id} className="hover:bg-white/[0.025] transition-colors">
                  <td className="px-5 py-3.5 font-mono tabular-nums text-slate-400">
                    {idx === 0 ? (
                      <span className="inline-flex items-center gap-1 text-[#a3e635] font-semibold">
                        <Trophy className="w-3.5 h-3.5" /> 1
                      </span>
                    ) : (
                      `#${idx + 1}`
                    )}
                  </td>
                  <td className="px-5 py-3.5 font-medium text-white">{row.playerName}</td>
                  <td className="px-5 py-3.5">
                    <button
                      type="button"
                      onClick={() => onPlayGame(row.gameSlug)}
                      className="text-slate-300 hover:text-[#22d3ee] underline underline-offset-4"
                    >
                      {row.gameTitle}
                    </button>
                  </td>
                  <td className="px-5 py-3.5 text-right font-mono tabular-nums font-semibold text-[#a3e635]">
                    {row.score.toLocaleString()}
                  </td>
                  <td className="px-5 py-3.5 text-right font-mono tabular-nums text-slate-300">
                    {row.winRate.toFixed(1)}%
                  </td>
                  <td className="px-5 py-3.5 text-right font-mono tabular-nums text-[#22d3ee]">
                    {row.streak}
                  </td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-5 py-12 text-center text-sm text-slate-500">
                    No runs recorded yet for this filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
