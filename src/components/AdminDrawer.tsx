import { useState, type FormEvent } from 'react';
import { Lock, Plus, Trash2, X, Check } from 'lucide-react';
import type { User } from 'firebase/auth';
import type { GameCategory, GameEntry, GameOrientation, PortalAdConfig } from '../types/portal';
import { isVerifiedAdmin, removeGameEntry, saveAdConfig, upsertGameEntry } from '../lib/storage';

interface Props {
  open: boolean;
  onClose: () => void;
  games: GameEntry[];
  onGamesChanged: (games: GameEntry[]) => void;
  adConfig: PortalAdConfig;
  onAdConfigChanged: (config: PortalAdConfig) => void;
  user: User | null;
}

const CATEGORIES: GameCategory[] = ['Trending', 'Arcade', 'Puzzle', 'Reflex', 'Multiplayer-Lite'];
const DEMO_PASS = 'arcade2026';

export default function AdminDrawer({
  open,
  onClose,
  games,
  onGamesChanged,
  adConfig,
  onAdConfigChanged,
  user,
}: Props) {
  const [unlocked, setUnlocked] = useState(false);
  const [passInput, setPassInput] = useState('');
  const [passError, setPassError] = useState('');
  const [tab, setTab] = useState<'games' | 'ads'>('games');
  const [statusMsg, setStatusMsg] = useState('');
  const [saving, setSaving] = useState(false);

  // Add/edit form state
  const [slug, setSlug] = useState('');
  const [title, setTitle] = useState('');
  const [tagline, setTagline] = useState('');
  const [category, setCategory] = useState<GameCategory>('Arcade');
  const [thumbnail, setThumbnail] = useState('');
  const [entryUrl, setEntryUrl] = useState('/games/sample-iframe-demo/index.html');
  const [orientation, setOrientation] = useState<GameOrientation>('landscape');
  const [featured, setFeatured] = useState(false);
  const [trending, setTrending] = useState(true);
  const [playCount, setPlayCount] = useState(0);

  // Ad config local draft
  const [adDraft, setAdDraft] = useState<PortalAdConfig>(adConfig);

  if (!open) return null;

  const isAdminUser = isVerifiedAdmin(user);

  const handleUnlock = (e: FormEvent) => {
    e.preventDefault();
    if (passInput.trim() === DEMO_PASS) {
      setUnlocked(true);
      setPassError('');
      setAdDraft(adConfig);
    } else {
      setPassError('Incorrect password. Demo key: arcade2026');
    }
  };

  const handleSaveGame = async (e: FormEvent) => {
    e.preventDefault();
    if (!slug.trim() || !title.trim() || !tagline.trim()) {
      setStatusMsg('Slug, title, and tagline are required.');
      return;
    }
    setSaving(true);
    setStatusMsg('');
    try {
      const res = await upsertGameEntry(
        {
          slug,
          title,
          tagline,
          category,
          thumbnail,
          entryUrl: entryUrl.trim() || '/games/sample-iframe-demo/index.html',
          builtInKey: '',
          orientation,
          featured,
          trending,
          published: true,
          playCount: Number(playCount) || 0,
          winRate: 60.0,
          bestScore: 0,
        },
        user
      );
      const nextList = [res.game, ...games.filter((g) => g.slug !== res.game.slug)];
      onGamesChanged(nextList);
      setSlug('');
      setTitle('');
      setTagline('');
      setThumbnail('');
      setPlayCount(0);
      setStatusMsg(
        res.synced === 'firestore'
          ? 'Saved to cloud game registry.'
          : 'Saved locally in this browser (sign in with admin account to publish globally).'
      );
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Failed to save game.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteGame = async (gameSlug: string) => {
    await removeGameEntry(gameSlug, user);
    onGamesChanged(games.filter((g) => g.slug !== gameSlug));
    setStatusMsg(`Removed ${gameSlug}.`);
  };

  const handleSaveAds = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const synced = await saveAdConfig(adDraft, user);
      onAdConfigChanged(adDraft);
      setStatusMsg(
        synced === 'firestore' ? 'Ad slot settings saved to cloud.' : 'Ad slot settings saved locally.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-sm">
      <div className="w-full max-w-lg h-full bg-[#0e1218] border-l border-white/10 flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/8">
          <div>
            <h2 className="font-display text-lg font-semibold text-white">Portal Console</h2>
            <p className="text-xs text-slate-400">
              {isAdminUser ? 'Cloud admin access active' : 'Demo local mode · sign in as admin for cloud sync'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close portal console"
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/5"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {!unlocked ? (
          <form onSubmit={handleUnlock} className="p-6 space-y-4 my-auto">
            <div className="w-11 h-11 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-[#22d3ee]">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-display text-xl font-semibold text-white">Enter Admin Passcode</h3>
              <p className="mt-1 text-sm text-slate-400">
                Manage games and ad placements without editing layout code. Demo passcode:{' '}
                <span className="font-mono text-[#a3e635]">{DEMO_PASS}</span>
              </p>
            </div>
            <input
              type="password"
              value={passInput}
              onChange={(e) => setPassInput(e.target.value)}
              placeholder="Passcode"
              className="w-full rounded-lg border border-white/12 bg-[#07090d] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[#22d3ee]"
            />
            {passError && <p className="text-xs text-amber-400">{passError}</p>}
            <button
              type="submit"
              className="w-full py-2.5 rounded-lg bg-[#a3e635] text-[#07090d] text-sm font-semibold hover:bg-[#bef264]"
            >
              Unlock Console
            </button>
          </form>
        ) : (
          <>
            <div className="px-6 pt-4 flex items-center gap-2 border-b border-white/8 pb-3">
              <button
                type="button"
                onClick={() => {
                  setTab('games');
                  setStatusMsg('');
                }}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  tab === 'games' ? 'bg-white text-[#07090d]' : 'text-slate-300 hover:bg-white/5'
                }`}
              >
                Manage Games
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('ads');
                  setAdDraft(adConfig);
                  setStatusMsg('');
                }}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  tab === 'ads' ? 'bg-white text-[#07090d]' : 'text-slate-300 hover:bg-white/5'
                }`}
              >
                Ad Slot Config
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {statusMsg && (
                <div className="rounded-lg border border-[#a3e635]/30 bg-[#a3e635]/10 px-3.5 py-2.5 text-xs text-[#bef264] flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 shrink-0" />
                  <span>{statusMsg}</span>
                </div>
              )}

              {tab === 'games' ? (
                <>
                  <form onSubmit={handleSaveGame} className="space-y-3.5">
                    <h3 className="text-sm font-semibold text-white">Add or Update Game</h3>
                    <div className="grid grid-cols-2 gap-3">
                      <input
                        value={slug}
                        onChange={(e) => setSlug(e.target.value)}
                        placeholder="slug (e.g. neon-jump)"
                        className="rounded-lg border border-white/12 bg-[#07090d] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#22d3ee]"
                      />
                      <input
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        placeholder="Game Title"
                        className="rounded-lg border border-white/12 bg-[#07090d] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#22d3ee]"
                      />
                    </div>
                    <input
                      value={tagline}
                      onChange={(e) => setTagline(e.target.value)}
                      placeholder="One-line game tagline"
                      className="w-full rounded-lg border border-white/12 bg-[#07090d] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#22d3ee]"
                    />
                    <div className="grid grid-cols-2 gap-3">
                      <select
                        value={category}
                        onChange={(e) => setCategory(e.target.value as GameCategory)}
                        className="rounded-lg border border-white/12 bg-[#07090d] px-3 py-2 text-xs text-white focus:outline-none focus:border-[#22d3ee]"
                      >
                        {CATEGORIES.map((c) => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </select>
                      <select
                        value={orientation}
                        onChange={(e) => setOrientation(e.target.value as GameOrientation)}
                        className="rounded-lg border border-white/12 bg-[#07090d] px-3 py-2 text-xs text-white focus:outline-none focus:border-[#22d3ee]"
                      >
                        <option value="landscape">Landscape</option>
                        <option value="portrait">Portrait</option>
                      </select>
                    </div>
                    <input
                      value={entryUrl}
                      onChange={(e) => setEntryUrl(e.target.value)}
                      placeholder="/games/my-game/index.html"
                      className="w-full rounded-lg border border-white/12 bg-[#07090d] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#22d3ee]"
                    />
                    <div className="grid grid-cols-2 gap-3">
                      <input
                        value={thumbnail}
                        onChange={(e) => setThumbnail(e.target.value)}
                        placeholder="Thumbnail URL (optional)"
                        className="rounded-lg border border-white/12 bg-[#07090d] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#22d3ee]"
                      />
                      <input
                        type="number"
                        value={playCount}
                        onChange={(e) => setPlayCount(Number(e.target.value))}
                        placeholder="Initial Plays"
                        className="rounded-lg border border-white/12 bg-[#07090d] px-3 py-2 text-xs text-white tabular-nums focus:outline-none focus:border-[#22d3ee]"
                      />
                    </div>
                    <div className="flex items-center gap-5 text-xs text-slate-300">
                      <label className="inline-flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={featured}
                          onChange={(e) => setFeatured(e.target.checked)}
                          className="accent-[#a3e635]"
                        />
                        Featured
                      </label>
                      <label className="inline-flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={trending}
                          onChange={(e) => setTrending(e.target.checked)}
                          className="accent-[#22d3ee]"
                        />
                        Trending
                      </label>
                    </div>
                    <button
                      type="submit"
                      disabled={saving}
                      className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-lg bg-[#a3e635] text-[#07090d] text-xs font-semibold hover:bg-[#bef264] disabled:opacity-50"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      {saving ? 'Saving...' : 'Save Game Entry'}
                    </button>
                  </form>

                  <div className="pt-4 border-t border-white/8 space-y-2.5">
                    <h3 className="text-sm font-semibold text-white">Published Registry ({games.length})</h3>
                    <div className="space-y-2">
                      {games.map((g) => (
                        <div
                          key={g.slug}
                          className="flex items-center justify-between gap-3 rounded-lg border border-white/8 bg-[#07090d] px-3 py-2.5"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-white truncate">{g.title}</p>
                            <p className="text-[11px] text-slate-400 truncate">
                              {g.slug} · {g.category} · {g.source || 'seed'}
                            </p>
                          </div>
                          {!g.builtInKey && (
                            <button
                              type="button"
                              onClick={() => handleDeleteGame(g.slug)}
                              aria-label={`Remove ${g.title}`}
                              className="p-1.5 rounded-md text-slate-400 hover:text-amber-400 hover:bg-white/5"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              ) : (
                <form onSubmit={handleSaveAds} className="space-y-4">
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Toggle ad slots cleanly while keeping fixed aspect containers active so layout shifts stay at zero.
                  </p>
                  <div className="space-y-2.5 text-xs text-slate-200">
                    {[
                      { key: 'topLeaderboardEnabled', label: 'Top Desktop Leaderboard (728×90)' },
                      { key: 'inFeedBannerEnabled', label: 'In-Feed Responsive Banner' },
                      { key: 'sidebarUnitEnabled', label: 'Play Page Sidebar Unit (300×250)' },
                      { key: 'preGameInterstitialEnabled', label: 'Pre-Game Interstitial Prompt' },
                    ].map((item) => (
                      <label
                        key={item.key}
                        className="flex items-center justify-between rounded-lg border border-white/8 bg-[#07090d] px-3.5 py-2.5 cursor-pointer"
                      >
                        <span>{item.label}</span>
                        <input
                          type="checkbox"
                          checked={Boolean(adDraft[item.key as keyof PortalAdConfig])}
                          onChange={(e) =>
                            setAdDraft((prev) => ({ ...prev, [item.key]: e.target.checked }))
                          }
                          className="accent-[#22d3ee]"
                        />
                      </label>
                    ))}
                  </div>
                  <div className="space-y-2.5">
                    <input
                      value={adDraft.publisherId}
                      onChange={(e) => setAdDraft((p) => ({ ...p, publisherId: e.target.value }))}
                      placeholder="Publisher ID (e.g. ca-pub-xxxx)"
                      className="w-full rounded-lg border border-white/12 bg-[#07090d] px-3 py-2 text-xs text-white placeholder:text-slate-500"
                    />
                    <input
                      value={adDraft.topSlotId}
                      onChange={(e) => setAdDraft((p) => ({ ...p, topSlotId: e.target.value }))}
                      placeholder="Top Leaderboard Slot ID"
                      className="w-full rounded-lg border border-white/12 bg-[#07090d] px-3 py-2 text-xs text-white placeholder:text-slate-500"
                    />
                    <input
                      value={adDraft.bannerSlotId}
                      onChange={(e) => setAdDraft((p) => ({ ...p, bannerSlotId: e.target.value }))}
                      placeholder="In-Feed Banner Slot ID"
                      className="w-full rounded-lg border border-white/12 bg-[#07090d] px-3 py-2 text-xs text-white placeholder:text-slate-500"
                    />
                    <input
                      value={adDraft.sidebarSlotId}
                      onChange={(e) => setAdDraft((p) => ({ ...p, sidebarSlotId: e.target.value }))}
                      placeholder="Sidebar Slot ID"
                      className="w-full rounded-lg border border-white/12 bg-[#07090d] px-3 py-2 text-xs text-white placeholder:text-slate-500"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={saving}
                    className="w-full py-2.5 rounded-lg bg-[#22d3ee] text-[#07090d] text-xs font-semibold hover:bg-[#67e8f9] disabled:opacity-50"
                  >
                    {saving ? 'Saving...' : 'Save Ad Configuration'}
                  </button>
                </form>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
