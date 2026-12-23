import { useMemo, useState } from 'react';
import { ArrowRight, Search, SlidersHorizontal } from 'lucide-react';
import { HERO_BANNER_PATH } from '../data/seedGames';
import { AdSlot } from '../components/AdSlot';
import GameCover from '../components/GameCover';
import type { GameCategory, GameEntry, PortalAdConfig, ScoreRecord } from '../types/portal';

interface Props {
  games: GameEntry[];
  scores: ScoreRecord[];
  adConfig: PortalAdConfig;
  onPlayGame: (slug: string) => void;
  onOpenAdmin: () => void;
  onOpenStudio: () => void;
}

const CATEGORIES: Array<'All' | GameCategory> = [
  'All',
  'Trending',
  'Arcade',
  'Puzzle',
  'Reflex',
  'Multiplayer-Lite',
];

type SortTab = 'hot' | 'new' | 'winrate';

export default function HomePage({
  games,
  scores,
  adConfig,
  onPlayGame,
  onOpenAdmin,
  onOpenStudio,
}: Props) {
  const [category, setCategory] = useState<'All' | GameCategory>('All');
  const [queryText, setQueryText] = useState('');
  const [sortTab, setSortTab] = useState<SortTab>('hot');
  const [heroImgError, setHeroImgError] = useState(false);

  const spotlight = useMemo(
    () => games.find((g) => g.featured) || games[0],
    [games]
  );

  const dailyChallenge = useMemo(
    () => games.find((g) => g.slug === 'orbit-dash') || games[1] || spotlight,
    [games, spotlight]
  );

  const filteredGames = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    const list = games.filter((g) => {
      const catMatch =
        category === 'All'
          ? true
          : category === 'Trending'
            ? g.trending || g.category === 'Trending'
            : g.category === category;
      const textMatch =
        !q ||
        g.title.toLowerCase().includes(q) ||
        g.tagline.toLowerCase().includes(q) ||
        g.category.toLowerCase().includes(q);
      return catMatch && textMatch;
    });

    if (sortTab === 'new') {
      return [...list].sort((a, b) => b.createdAtMs - a.createdAtMs);
    }
    if (sortTab === 'winrate') {
      return [...list].sort((a, b) => b.winRate - a.winRate);
    }
    return [...list].sort((a, b) => b.playCount - a.playCount);
  }, [games, category, queryText, sortTab]);

  const tickerItems = useMemo(() => {
    const base = scores.slice(0, 10);
    return [...base, ...base];
  }, [scores]);

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-6 sm:py-8 space-y-8 sm:space-y-10">
      {/* Top Desktop Leaderboard Ad Slot (CLS-safe) */}
      <AdSlot variant="leaderboard" config={adConfig} />

      {/* Bento Hero Grid */}
      {spotlight && (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Dominant Spotlight Card */}
          <div className="lg:col-span-8 relative rounded-2xl overflow-hidden border border-white/10 bg-[#0e1218] min-h-[340px] sm:min-h-[390px] flex items-end group">
            {!heroImgError && (
              <img
                src={HERO_BANNER_PATH}
                alt="Obsidian Arcade Spotlight Arena"
                referrerPolicy="no-referrer"
                onError={() => setHeroImgError(true)}
                className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
              />
            )}
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-[#07090d] via-[#07090d]/70 to-transparent"
            />
            <div className="relative z-10 p-6 sm:p-8 max-w-2xl space-y-3">
              <div className="flex items-center gap-2 text-xs text-slate-300">
                <span className="text-[#a3e635] font-medium">Trending Spotlight</span>
                <span aria-hidden="true">·</span>
                <span>{spotlight.category}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{spotlight.playCount.toLocaleString()} plays</span>
              </div>
              <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-white leading-[1.08]">
                {spotlight.title}
              </h1>
              <p className="text-sm sm:text-base text-slate-300 max-w-xl leading-relaxed">
                {spotlight.tagline}
              </p>
              <div className="pt-2 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onPlayGame(spotlight.slug)}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[#a3e635] text-[#07090d] text-sm font-semibold hover:bg-[#bef264] transition-colors active:scale-[0.98]"
                >
                  Play Now
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={onOpenStudio}
                  className="px-5 py-3 rounded-lg border border-white/15 bg-white/5 text-white text-sm font-medium hover:bg-white/10 transition-colors"
                >
                  Open AI Studio
                </button>
              </div>
            </div>
          </div>

          {/* Right Bento Stack: Daily Challenge + Quick Stats */}
          <div className="lg:col-span-4 flex flex-col gap-5">
            {dailyChallenge && (
              <div className="flex-1 rounded-2xl border border-white/10 bg-[#0e1218] p-6 flex flex-col justify-between">
                <div className="space-y-2.5">
                  <div className="text-xs text-[#22d3ee] font-medium">Daily Challenge</div>
                  <h2 className="font-display text-2xl font-semibold text-white">
                    {dailyChallenge.title}
                  </h2>
                  <p className="text-sm text-slate-400 leading-relaxed">
                    Clear 1,500 points in one run and generate a shareable rank card for your squad.
                  </p>
                </div>
                <div className="pt-5 flex items-center justify-between gap-4 border-t border-white/8 mt-5">
                  <div className="text-xs text-slate-400 tabular-nums">
                    Win Rate <strong className="text-white">{dailyChallenge.winRate.toFixed(1)}%</strong>
                  </div>
                  <button
                    type="button"
                    onClick={() => onPlayGame(dailyChallenge.slug)}
                    className="px-4 py-2 rounded-lg border border-[#22d3ee]/40 text-[#22d3ee] text-xs font-semibold hover:bg-[#22d3ee]/10 transition-colors whitespace-nowrap shrink-0"
                  >
                    Accept Challenge
                  </button>
                </div>
              </div>
            )}

            <div className="rounded-2xl border border-white/10 bg-[#0e1218] p-6 grid grid-cols-2 gap-4">
              <div>
                <div className="text-xs text-slate-400">Live Games</div>
                <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-white">
                  {games.length}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-400">Verified Runs</div>
                <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#a3e635]">
                  {scores.length}
                </div>
              </div>
              <div className="col-span-2 pt-3 border-t border-white/8 flex items-center justify-between">
                <span className="text-xs text-slate-400">Publish your own HTML5 build</span>
                <button
                  type="button"
                  onClick={onOpenAdmin}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-white hover:text-[#22d3ee] whitespace-nowrap shrink-0"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  Manage Games
                </button>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Recent Winners Ticker */}
      <section
        aria-label="Recent winners"
        className="rounded-xl border border-white/8 bg-[#0b0f15] overflow-hidden py-2.5"
      >
        <div className="ticker-track items-center gap-8 px-4">
          {tickerItems.map((item, idx) => (
            <button
              key={`${item.id}-${idx}`}
              type="button"
              onClick={() => onPlayGame(item.gameSlug)}
              className="flex items-center gap-2 text-xs text-slate-300 hover:text-white whitespace-nowrap shrink-0 transition-colors"
            >
              <span className="font-semibold text-white">{item.playerName}</span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span className="text-slate-400">{item.gameTitle}</span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span className="font-mono tabular-nums text-[#a3e635]">{item.score.toLocaleString()} pts</span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span className="font-mono tabular-nums text-[#22d3ee]">Streak {item.streak}</span>
            </button>
          ))}
        </div>
      </section>

      {/* Discovery & Filtering Toolbar */}
      <section className="space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`px-3.5 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  category === cat
                    ? 'bg-white text-[#07090d]'
                    : 'bg-[#0e1218] text-slate-300 border border-white/8 hover:border-white/20'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <div className="relative flex-1 sm:w-56">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={queryText}
                onChange={(e) => setQueryText(e.target.value)}
                placeholder="Search games..."
                className="w-full pl-9 pr-3 py-2 rounded-lg border border-white/10 bg-[#0e1218] text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#22d3ee]"
              />
            </div>
            <div className="flex items-center gap-1 p-1 rounded-lg bg-[#0e1218] border border-white/8 self-start sm:self-auto">
              {[
                { id: 'hot' as SortTab, label: 'Hot' },
                { id: 'new' as SortTab, label: 'New' },
                { id: 'winrate' as SortTab, label: 'Win Rate' },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSortTab(t.id)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                    sortTab === t.id
                      ? 'bg-white/12 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Game Cards Grid */}
        {filteredGames.length === 0 ? (
          <div className="rounded-2xl border border-white/10 bg-[#0e1218] p-12 text-center space-y-2">
            <p className="text-sm font-medium text-white">No matching games found</p>
            <p className="text-xs text-slate-400">Try clearing your search or selecting another category.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredGames.map((game) => (
              <article
                key={game.slug}
                onClick={() => onPlayGame(game.slug)}
                className="group cursor-pointer rounded-2xl overflow-hidden border border-white/10 bg-[#0e1218] flex flex-col transition-transform duration-200 hover:-translate-y-0.5 hover:border-white/22"
              >
                <GameCover game={game} className="aspect-[4/3]" />
                <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2 text-xs text-slate-400">
                      <span>{game.category}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{game.winRate.toFixed(1)}% win rate</span>
                    </div>
                    <h3 className="font-display text-lg font-semibold text-white group-hover:text-[#a3e635] transition-colors">
                      {game.title}
                    </h3>
                    <p className="text-xs text-slate-400 line-clamp-2 leading-relaxed">
                      {game.tagline}
                    </p>
                  </div>
                  <div className="pt-3 border-t border-white/8 flex items-center justify-between text-xs">
                    <span className="font-mono tabular-nums text-slate-400">
                      {game.playCount.toLocaleString()} plays
                    </span>
                    <span className="font-medium text-[#22d3ee] group-hover:translate-x-0.5 transition-transform">
                      Play →
                    </span>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Responsive In-Feed Sponsor Banner */}
      <AdSlot variant="banner" config={adConfig} />
    </div>
  );
}
