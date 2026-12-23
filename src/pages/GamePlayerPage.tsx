import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, AlertTriangle, FlaskConical, Share2 } from 'lucide-react';
import type { User } from 'firebase/auth';
import PulseReflexGame from '../games/PulseReflexGame';
import OrbitDashGame from '../games/OrbitDashGame';
import PrismMatchGame from '../games/PrismMatchGame';
import GridBreachGame from '../games/GridBreachGame';
import { AdSlot, PreGameAdModal } from '../components/AdSlot';
import ShareScoreCardModal from '../components/ShareScoreCardModal';
import {
  getLocalPlayerStats,
  makeReferralCode,
  recordLocalPlayResult,
  submitScoreRecord,
  updateProfileStats,
} from '../lib/storage';
import type { GameBridgeMessage, GameEntry, PortalAdConfig, ScoreRecord, UserProfile } from '../types/portal';

interface Props {
  game: GameEntry | undefined;
  allGames: GameEntry[];
  scores: ScoreRecord[];
  adConfig: PortalAdConfig;
  user: User | null;
  profile: UserProfile | null;
  onScoreAdded: (entry: ScoreRecord) => void;
  onBack: () => void;
  onPlayOther: (slug: string) => void;
}

export default function GamePlayerPage({
  game,
  allGames,
  scores,
  adConfig,
  user,
  profile,
  onScoreAdded,
  onBack,
  onPlayOther,
}: Props) {
  const [liveScore, setLiveScore] = useState(0);
  const [lastStreak, setLastStreak] = useState(0);
  const [localStats, setLocalStats] = useState(() => getLocalPlayerStats());
  const [shareOpen, setShareOpen] = useState(false);
  const [interstitialDone, setInterstitialDone] = useState(!adConfig.preGameInterstitialEnabled);
  const [iframeError, setIframeError] = useState(false);
  const [bridgeNotice, setBridgeNotice] = useState('');

  useEffect(() => {
    setLiveScore(0);
    setLastStreak(0);
    setIframeError(false);
    setBridgeNotice('');
    setInterstitialDone(!adConfig.preGameInterstitialEnabled);
  }, [game?.slug, adConfig.preGameInterstitialEnabled]);

  const referralCode =
    profile?.referralCode ||
    makeReferralCode(user?.displayName || user?.uid || 'OBSIDIAN');

  const gameScores = useMemo(() => {
    if (!game) return [];
    return scores.filter((s) => s.gameSlug === game.slug).sort((a, b) => b.score - a.score);
  }, [game, scores]);

  const playerSlugStats = game ? localStats.bySlug[game.slug] : undefined;
  const displayScore = Math.max(liveScore, playerSlugStats?.bestScore || 0);
  const displayPlays = (game?.playCount || 0) + (playerSlugStats?.plays || 0);
  const displayWinRate =
    playerSlugStats && playerSlugStats.plays > 0
      ? (playerSlugStats.wins / playerSlugStats.plays) * 100
      : game?.winRate || 0;
  const displayStreak = Math.max(lastStreak, playerSlugStats?.bestStreak || 0);

  const computedRank = useMemo(() => {
    const better = gameScores.filter((s) => s.score > displayScore).length;
    return better + 1;
  }, [gameScores, displayScore]);

  const handleBridgeEvent = useCallback(
    async (msg: GameBridgeMessage) => {
      if (!game) return;
      if (msg.type === 'SCORE_UPDATE' && typeof msg.score === 'number') {
        setLiveScore(Math.floor(msg.score));
        if (typeof msg.streak === 'number') setLastStreak(msg.streak);
        return;
      }
      if (msg.type === 'GAME_OVER') {
        const finalScore = Math.max(0, Math.floor(msg.score ?? liveScore));
        const streak = Math.max(0, Math.floor(msg.streak ?? lastStreak));
        const won = Boolean(msg.won);
        setLiveScore(finalScore);
        setLastStreak(streak);
        const updatedStats = recordLocalPlayResult(game.slug, finalScore, won, streak);
        setLocalStats(updatedStats);

        const nextWinRate =
          updatedStats.totalPlays > 0
            ? (updatedStats.totalWins / updatedStats.totalPlays) * 100
            : game.winRate;

        const saved = await submitScoreRecord(
          {
            gameSlug: game.slug,
            gameTitle: game.title,
            score: finalScore,
            win: won,
            winRate: nextWinRate,
            streak,
            playerName: msg.playerName || user?.displayName || 'Guest Player',
            referralCode,
          },
          user
        );
        onScoreAdded(saved);
        if (user && user.emailVerified) {
          updateProfileStats(
            user,
            updatedStats.totalPlays,
            updatedStats.totalWins,
            updatedStats.bestStreak
          ).catch(() => {});
        }
        setBridgeNotice(
          `Recorded ${finalScore.toLocaleString()} pts (${saved.source === 'firestore' ? 'cloud' : 'local'}).`
        );
      }
    },
    [game, liveScore, lastStreak, user, referralCode, onScoreAdded]
  );

  // Listen to HTML5 iframe postMessage events
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const data = event.data as GameBridgeMessage | null;
      if (!data || typeof data !== 'object') return;
      if (data.type === 'GAME_OVER' || data.type === 'SCORE_UPDATE' || data.type === 'WIN_RESULT') {
        handleBridgeEvent(data);
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [handleBridgeEvent]);

  const simulateDummyScore = () => {
    const randomScore = 1400 + Math.floor(Math.random() * 4800);
    const randomStreak = 4 + Math.floor(Math.random() * 11);
    handleBridgeEvent({
      type: 'GAME_OVER',
      score: randomScore,
      streak: randomStreak,
      won: true,
    });
    setShareOpen(true);
  };

  if (!game) {
    return (
      <div className="mx-auto max-w-4xl px-4 sm:px-6 py-20 text-center space-y-4">
        <h1 className="font-display text-2xl font-semibold text-white">Game not found</h1>
        <p className="text-sm text-slate-400">This game slug does not exist in the portal registry.</p>
        <button
          type="button"
          onClick={onBack}
          className="px-5 py-2.5 rounded-lg bg-[#a3e635] text-[#07090d] text-sm font-semibold"
        >
          Back to Games
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-6 space-y-6">
      <PreGameAdModal
        open={!interstitialDone && adConfig.preGameInterstitialEnabled}
        slotId={adConfig.bannerSlotId}
        onContinue={() => setInterstitialDone(true)}
      />

      {/* Top row: Breadcrumb + Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            All Games
          </button>
          <div className="flex flex-wrap items-baseline gap-3">
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">{game.title}</h1>
            <span className="text-xs text-slate-400">{game.category} · {game.orientation}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={simulateDummyScore}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-white/12 bg-white/5 text-xs text-slate-200 hover:bg-white/10"
          >
            <FlaskConical className="w-3.5 h-3.5 text-[#22d3ee]" />
            Test Dummy Score
          </button>
          <button
            type="button"
            onClick={() => setShareOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#a3e635] text-[#07090d] text-xs font-semibold hover:bg-[#bef264]"
          >
            <Share2 className="w-3.5 h-3.5" />
            Share Score Card
          </button>
        </div>
      </div>

      {/* High-contrast Scoreboard Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {[
          { label: 'Best / Live Score', value: displayScore.toLocaleString(), tone: 'text-[#a3e635]' },
          { label: 'Win Rate', value: `${displayWinRate.toFixed(1)}%`, tone: 'text-[#22d3ee]' },
          { label: 'Best Streak', value: String(displayStreak), tone: 'text-white' },
          { label: 'Total Plays', value: displayPlays.toLocaleString(), tone: 'text-white' },
        ].map((stat) => (
          <div key={stat.label} className="rounded-xl border border-white/10 bg-[#0e1218] px-4 py-3.5">
            <div className="text-xs text-slate-400">{stat.label}</div>
            <div className={`mt-1 font-mono text-2xl font-bold tabular-nums ${stat.tone}`}>
              {stat.value}
            </div>
          </div>
        ))}
      </div>

      {bridgeNotice && (
        <div className="rounded-lg border border-[#22d3ee]/30 bg-[#22d3ee]/10 px-4 py-2 text-xs text-[#67e8f9]">
          {bridgeNotice}
        </div>
      )}

      {/* Main Playfield + Sticky Sidebar */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 space-y-5">
          {game.builtInKey === 'pulse-reflex' && (
            <PulseReflexGame onBridgeEvent={handleBridgeEvent} />
          )}
          {game.builtInKey === 'orbit-dash' && (
            <OrbitDashGame onBridgeEvent={handleBridgeEvent} />
          )}
          {game.builtInKey === 'prism-drop' && (
            <PrismMatchGame onBridgeEvent={handleBridgeEvent} />
          )}
          {game.builtInKey === 'grid-breach' && (
            <GridBreachGame onBridgeEvent={handleBridgeEvent} />
          )}

          {!game.builtInKey && (
            <div className="relative rounded-xl overflow-hidden border border-white/10 bg-[#07090d]">
              {iframeError ? (
                <div className="min-h-[380px] flex flex-col items-center justify-center p-8 text-center space-y-3">
                  <AlertTriangle className="w-8 h-8 text-amber-400" />
                  <h2 className="font-display text-lg font-semibold text-white">Game frame failed to load</h2>
                  <p className="text-xs text-slate-400 max-w-sm">
                    Verify the game entry URL ({game.entryUrl}) is accessible and allows iframe embedding.
                  </p>
                  <button
                    type="button"
                    onClick={() => setIframeError(false)}
                    className="px-4 py-2 rounded-lg border border-white/15 text-xs text-white hover:bg-white/5"
                  >
                    Retry
                  </button>
                </div>
              ) : (
                <iframe
                  title={game.title}
                  src={game.entryUrl}
                  onError={() => setIframeError(true)}
                  className={`w-full block border-0 ${
                    game.orientation === 'portrait' ? 'h-[620px] max-w-[400px] mx-auto' : 'aspect-[16/9] min-h-[380px]'
                  }`}
                  sandbox="allow-scripts allow-same-origin allow-pointer-lock"
                />
              )}
            </div>
          )}

          <p className="text-sm text-slate-400 leading-relaxed">{game.tagline}</p>

          {/* More games strip */}
          <div className="pt-4 border-t border-white/8 space-y-3">
            <h2 className="text-sm font-semibold text-white">More Instant Games</h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {allGames
                .filter((g) => g.slug !== game.slug)
                .slice(0, 4)
                .map((other) => (
                  <button
                    key={other.slug}
                    type="button"
                    onClick={() => onPlayOther(other.slug)}
                    className="text-left rounded-xl border border-white/10 bg-[#0e1218] p-3 hover:border-[#22d3ee]/40 transition-colors"
                  >
                    <p className="text-xs font-semibold text-white truncate">{other.title}</p>
                    <p className="mt-0.5 text-[11px] text-slate-400">{other.category}</p>
                  </button>
                ))}
            </div>
          </div>
        </div>

        {/* Sticky Sidebar: Top Runs + 300x250 Ad Slot */}
        <aside className="lg:col-span-4 space-y-5 lg:sticky lg:top-24">
          <div className="rounded-xl border border-white/10 bg-[#0e1218] p-5 space-y-3.5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white">Top Scores</h2>
              <span className="text-xs text-slate-400 tabular-nums">Your rank #{computedRank}</span>
            </div>
            <div className="space-y-2">
              {gameScores.slice(0, 5).map((sc, idx) => (
                <div
                  key={sc.id}
                  className="flex items-center justify-between text-xs py-1.5 border-b border-white/6 last:border-0"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="font-mono tabular-nums text-slate-500 w-5">#{idx + 1}</span>
                    <span className="text-slate-200 truncate">{sc.playerName}</span>
                  </div>
                  <span className="font-mono tabular-nums text-[#a3e635]">
                    {sc.score.toLocaleString()}
                  </span>
                </div>
              ))}
              {gameScores.length === 0 && (
                <p className="text-xs text-slate-500 py-2">No scores recorded yet. Set the first high score.</p>
              )}
            </div>
          </div>

          <AdSlot variant="sidebar" config={adConfig} />
        </aside>
      </div>

      <ShareScoreCardModal
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        gameTitle={game.title}
        gameSlug={game.slug}
        playerName={user?.displayName || 'Guest Player'}
        score={displayScore}
        winRate={displayWinRate}
        streak={displayStreak}
        rank={computedRank}
        referralCode={referralCode}
      />
    </div>
  );
}
