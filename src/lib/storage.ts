import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import {
  ADMIN_EMAIL,
  OperationType,
  db,
  handleFirestoreError,
} from './firebase';
import { DEFAULT_AD_CONFIG, INITIAL_WINNER_TICKER, SEED_GAMES } from '../data/seedGames';
import type {
  GameEntry,
  PortalAdConfig,
  ResearchReportRecord,
  ScoreRecord,
  StudioAssetRecord,
  UserProfile,
} from '../types/portal';

const LOCAL_GAMES_KEY = 'obsidian_arcade_games_v1';
const LOCAL_SCORES_KEY = 'obsidian_arcade_scores_v1';
const LOCAL_ADS_KEY = 'obsidian_arcade_ads_v1';
const LOCAL_STATS_KEY = 'obsidian_arcade_player_stats_v1';

export interface LocalPlayerStats {
  totalPlays: number;
  totalWins: number;
  currentStreak: number;
  bestStreak: number;
  bySlug: Record<string, { plays: number; wins: number; bestScore: number; bestStreak: number }>;
}

const DEFAULT_LOCAL_STATS: LocalPlayerStats = {
  totalPlays: 0,
  totalWins: 0,
  currentStreak: 0,
  bestStreak: 0,
  bySlug: {},
};

function sanitizeId(raw: string): string {
  return raw.toLowerCase().replace(/[^a-z0-9_-]/g, '-').slice(0, 64) || `item-${Date.now()}`;
}

function toMs(val: unknown): number {
  if (typeof val === 'number') return val;
  if (val && typeof (val as Timestamp).toMillis === 'function') {
    return (val as Timestamp).toMillis();
  }
  return Date.now();
}

export function isVerifiedAdmin(user: User | null): boolean {
  return Boolean(user && user.emailVerified && user.email === ADMIN_EMAIL);
}

export function makeReferralCode(uidOrName: string): string {
  const clean = uidOrName.replace(/[^a-zA-Z0-9]/g, '').slice(0, 6).toUpperCase() || 'ARCADE';
  const suffix = Math.abs(
    uidOrName.split('').reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) | 0, 7)
  )
    .toString(36)
    .slice(0, 4)
    .toUpperCase();
  return `${clean}${suffix}`.slice(0, 12);
}

export function getLocalPlayerStats(): LocalPlayerStats {
  try {
    const raw = localStorage.getItem(LOCAL_STATS_KEY);
    if (!raw) return DEFAULT_LOCAL_STATS;
    return { ...DEFAULT_LOCAL_STATS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_LOCAL_STATS;
  }
}

export function recordLocalPlayResult(
  slug: string,
  score: number,
  won: boolean,
  streak: number
): LocalPlayerStats {
  const current = getLocalPlayerStats();
  const prevSlug = current.bySlug[slug] || { plays: 0, wins: 0, bestScore: 0, bestStreak: 0 };
  const nextStreak = won ? Math.max(current.currentStreak + 1, streak) : 0;
  const next: LocalPlayerStats = {
    totalPlays: current.totalPlays + 1,
    totalWins: current.totalWins + (won ? 1 : 0),
    currentStreak: nextStreak,
    bestStreak: Math.max(current.bestStreak, nextStreak, streak),
    bySlug: {
      ...current.bySlug,
      [slug]: {
        plays: prevSlug.plays + 1,
        wins: prevSlug.wins + (won ? 1 : 0),
        bestScore: Math.max(prevSlug.bestScore, score),
        bestStreak: Math.max(prevSlug.bestStreak, streak, nextStreak),
      },
    },
  };
  try {
    localStorage.setItem(LOCAL_STATS_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
  return next;
}

export function getLocalGames(): GameEntry[] {
  try {
    const raw = localStorage.getItem(LOCAL_GAMES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLocalGames(games: GameEntry[]) {
  try {
    localStorage.setItem(LOCAL_GAMES_KEY, JSON.stringify(games));
  } catch {
    // ignore
  }
}

export function getLocalScores(): ScoreRecord[] {
  try {
    const raw = localStorage.getItem(LOCAL_SCORES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLocalScore(entry: ScoreRecord) {
  const current = getLocalScores();
  const updated = [entry, ...current].slice(0, 60);
  try {
    localStorage.setItem(LOCAL_SCORES_KEY, JSON.stringify(updated));
  } catch {
    // ignore
  }
  return updated;
}

export function getLocalAdConfig(): PortalAdConfig {
  try {
    const raw = localStorage.getItem(LOCAL_ADS_KEY);
    if (!raw) return DEFAULT_AD_CONFIG;
    return { ...DEFAULT_AD_CONFIG, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_AD_CONFIG;
  }
}

export function saveLocalAdConfig(config: PortalAdConfig) {
  try {
    localStorage.setItem(LOCAL_ADS_KEY, JSON.stringify(config));
  } catch {
    // ignore
  }
}

// -----------------------------------------------------------------------------
// Firestore Operations (bounded queries + strict error wrapper)
// -----------------------------------------------------------------------------
export async function syncUserProfile(user: User): Promise<UserProfile> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data();
      return {
        userId: data.userId,
        email: data.email,
        displayName: data.displayName,
        photoURL: data.photoURL,
        referralCode: data.referralCode,
        totalPlays: Number(data.totalPlays || 0),
        totalWins: Number(data.totalWins || 0),
        bestStreak: Number(data.bestStreak || 0),
      };
    }

    const referralCode = makeReferralCode(user.displayName || user.uid);
    const localStats = getLocalPlayerStats();
    const profilePayload: Record<string, unknown> = {
      userId: user.uid,
      email: (user.email || 'player@obsidian.local').slice(0, 200),
      displayName: (user.displayName || 'Arcade Player').slice(0, 80),
      referralCode,
      totalPlays: localStats.totalPlays,
      totalWins: localStats.totalWins,
      bestStreak: localStats.bestStreak,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (user.photoURL) {
      profilePayload.photoURL = user.photoURL.slice(0, 500);
    }

    await setDoc(ref, profilePayload);
    return {
      userId: user.uid,
      email: String(profilePayload.email),
      displayName: String(profilePayload.displayName),
      photoURL: user.photoURL || undefined,
      referralCode,
      totalPlays: localStats.totalPlays,
      totalWins: localStats.totalWins,
      bestStreak: localStats.bestStreak,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateProfileStats(
  user: User,
  totalPlays: number,
  totalWins: number,
  bestStreak: number
): Promise<void> {
  if (!user.emailVerified) return;
  const path = `users/${user.uid}`;
  try {
    await updateDoc(doc(db, 'users', user.uid), {
      totalPlays: Math.max(0, Math.floor(totalPlays)),
      totalWins: Math.max(0, Math.floor(totalWins)),
      bestStreak: Math.max(0, Math.floor(bestStreak)),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchPortalGames(): Promise<GameEntry[]> {
  const localOverrides = getLocalGames();
  let remoteGames: GameEntry[] = [];
  try {
    const q = query(
      collection(db, 'games'),
      where('published', '==', true),
      limit(50)
    );
    const snap = await getDocs(q);
    remoteGames = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        slug: String(data.slug),
        title: String(data.title),
        tagline: String(data.tagline),
        category: data.category,
        thumbnail: String(data.thumbnail || ''),
        entryUrl: String(data.entryUrl || ''),
        builtInKey: data.builtInKey || '',
        orientation: data.orientation === 'portrait' ? 'portrait' : 'landscape',
        featured: Boolean(data.featured),
        trending: Boolean(data.trending),
        published: Boolean(data.published),
        playCount: Number(data.playCount || 0),
        winRate: Number(data.winRate || 0),
        bestScore: Number(data.bestScore || 0),
        ownerId: String(data.ownerId || 'system'),
        createdAtMs: toMs(data.createdAt),
        updatedAtMs: toMs(data.updatedAt),
        source: 'firestore',
      } as GameEntry;
    });
  } catch {
    // Graceful fallback to seed + local registry when offline or rules restrict
    remoteGames = [];
  }

  const bySlug = new Map<string, GameEntry>();
  for (const g of SEED_GAMES) bySlug.set(g.slug, g);
  for (const g of remoteGames) bySlug.set(g.slug, g);
  for (const g of localOverrides) bySlug.set(g.slug, { ...g, source: 'local' });

  return Array.from(bySlug.values());
}

export async function upsertGameEntry(
  game: Omit<GameEntry, 'id' | 'ownerId' | 'createdAtMs' | 'updatedAtMs'>,
  user: User | null
): Promise<{ synced: 'firestore' | 'local'; game: GameEntry }> {
  const cleanSlug = game.slug
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 64);

  const normalized: GameEntry = {
    ...game,
    id: cleanSlug,
    slug: cleanSlug,
    title: game.title.trim().slice(0, 80),
    tagline: game.tagline.trim().slice(0, 180),
    thumbnail: game.thumbnail.trim().slice(0, 500),
    entryUrl: game.entryUrl.trim().slice(0, 500),
    ownerId: user?.uid || 'local-admin',
    playCount: Math.max(0, Math.floor(game.playCount || 0)),
    winRate: Math.min(100, Math.max(0, Number(game.winRate || 50))),
    bestScore: Math.max(0, Math.floor(game.bestScore || 0)),
    createdAtMs: Date.now(),
    updatedAtMs: Date.now(),
  };

  if (isVerifiedAdmin(user) && user) {
    const path = `games/${cleanSlug}`;
    const ref = doc(db, 'games', cleanSlug);
    try {
      const existing = await getDoc(ref);
      const payload: Record<string, unknown> = {
        slug: normalized.slug,
        title: normalized.title,
        tagline: normalized.tagline,
        category: normalized.category,
        thumbnail: normalized.thumbnail,
        entryUrl: normalized.entryUrl,
        builtInKey: normalized.builtInKey || '',
        orientation: normalized.orientation,
        featured: normalized.featured,
        trending: normalized.trending,
        published: normalized.published,
        playCount: normalized.playCount,
        winRate: normalized.winRate,
        bestScore: normalized.bestScore,
        updatedAt: serverTimestamp(),
      };
      if (existing.exists()) {
        await updateDoc(ref, {
          ...payload,
          title: normalized.title,
        });
      } else {
        await setDoc(ref, {
          ...payload,
          ownerId: user.uid,
          createdAt: serverTimestamp(),
        });
      }
      // Remove any stale local override for the same slug
      const nextLocal = getLocalGames().filter((g) => g.slug !== cleanSlug);
      saveLocalGames(nextLocal);
      return { synced: 'firestore', game: { ...normalized, source: 'firestore' } };
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  }

  const localGames = getLocalGames().filter((g) => g.slug !== cleanSlug);
  const saved = { ...normalized, source: 'local' as const };
  saveLocalGames([saved, ...localGames]);
  return { synced: 'local', game: saved };
}

export async function removeGameEntry(slug: string, user: User | null): Promise<void> {
  const nextLocal = getLocalGames().filter((g) => g.slug !== slug);
  saveLocalGames(nextLocal);
  if (isVerifiedAdmin(user)) {
    const path = `games/${slug}`;
    try {
      await deleteDoc(doc(db, 'games', slug));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  }
}

export async function fetchGlobalScores(): Promise<ScoreRecord[]> {
  let remote: ScoreRecord[] = [];
  try {
    const q = query(
      collection(db, 'scores'),
      where('score', '>=', 0),
      orderBy('score', 'desc'),
      limit(50)
    );
    const snap = await getDocs(q);
    remote = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        gameSlug: String(data.gameSlug),
        gameTitle: String(data.gameTitle),
        userId: String(data.userId),
        playerName: String(data.playerName),
        score: Number(data.score || 0),
        win: Boolean(data.win),
        winRate: Number(data.winRate || 0),
        streak: Number(data.streak || 0),
        referralCode: data.referralCode ? String(data.referralCode) : undefined,
        createdAtMs: toMs(data.createdAt),
        source: 'firestore',
      } as ScoreRecord;
    });
  } catch {
    remote = [];
  }

  const local = getLocalScores();
  const merged = [...remote, ...local, ...INITIAL_WINNER_TICKER];
  const deduped = new Map<string, ScoreRecord>();
  for (const s of merged) {
    if (!deduped.has(s.id)) deduped.set(s.id, s);
  }
  return Array.from(deduped.values()).sort((a, b) => b.score - a.score).slice(0, 60);
}

export async function submitScoreRecord(
  params: {
    gameSlug: string;
    gameTitle: string;
    score: number;
    win: boolean;
    winRate: number;
    streak: number;
    playerName: string;
    referralCode?: string;
  },
  user: User | null
): Promise<ScoreRecord> {
  const id = sanitizeId(`sc-${params.gameSlug}-${Date.now()}-${Math.floor(Math.random() * 999)}`);
  const localRecord: ScoreRecord = {
    id,
    gameSlug: params.gameSlug,
    gameTitle: params.gameTitle.slice(0, 80),
    userId: user?.uid || 'guest',
    playerName: (params.playerName || user?.displayName || 'Guest').slice(0, 60),
    score: Math.max(0, Math.floor(params.score)),
    win: Boolean(params.win),
    winRate: Math.min(100, Math.max(0, Number(params.winRate.toFixed(1)))),
    streak: Math.max(0, Math.floor(params.streak)),
    referralCode: params.referralCode?.slice(0, 32),
    createdAtMs: Date.now(),
    source: 'local',
  };

  if (user && user.emailVerified) {
    const path = `scores/${id}`;
    try {
      const payload: Record<string, unknown> = {
        gameSlug: localRecord.gameSlug,
        gameTitle: localRecord.gameTitle,
        userId: user.uid,
        playerName: localRecord.playerName,
        score: localRecord.score,
        win: localRecord.win,
        winRate: localRecord.winRate,
        streak: localRecord.streak,
        createdAt: serverTimestamp(),
      };
      if (localRecord.referralCode) {
        payload.referralCode = localRecord.referralCode;
      }
      await setDoc(doc(db, 'scores', id), payload);
      return { ...localRecord, source: 'firestore' };
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  }

  saveLocalScore(localRecord);
  return localRecord;
}

export async function fetchAdConfig(): Promise<PortalAdConfig> {
  try {
    const snap = await getDoc(doc(db, 'portalSettings', 'ad_config'));
    if (snap.exists()) {
      const d = snap.data();
      return {
        topLeaderboardEnabled: Boolean(d.topLeaderboardEnabled),
        inFeedBannerEnabled: Boolean(d.inFeedBannerEnabled),
        sidebarUnitEnabled: Boolean(d.sidebarUnitEnabled),
        preGameInterstitialEnabled: Boolean(d.preGameInterstitialEnabled),
        publisherId: String(d.publisherId || ''),
        topSlotId: String(d.topSlotId || 'OBS-TOP-728x90'),
        bannerSlotId: String(d.bannerSlotId || 'OBS-MID-RESP'),
        sidebarSlotId: String(d.sidebarSlotId || 'OBS-SIDE-300x250'),
      };
    }
  } catch {
    // fallback to local
  }
  return getLocalAdConfig();
}

export async function saveAdConfig(
  config: PortalAdConfig,
  user: User | null
): Promise<'firestore' | 'local'> {
  saveLocalAdConfig(config);
  if (isVerifiedAdmin(user)) {
    const path = 'portalSettings/ad_config';
    try {
      await setDoc(doc(db, 'portalSettings', 'ad_config'), {
        topLeaderboardEnabled: config.topLeaderboardEnabled,
        inFeedBannerEnabled: config.inFeedBannerEnabled,
        sidebarUnitEnabled: config.sidebarUnitEnabled,
        preGameInterstitialEnabled: config.preGameInterstitialEnabled,
        publisherId: config.publisherId.slice(0, 120),
        topSlotId: config.topSlotId.slice(0, 120),
        bannerSlotId: config.bannerSlotId.slice(0, 120),
        sidebarSlotId: config.sidebarSlotId.slice(0, 120),
        updatedAt: serverTimestamp(),
      });
      return 'firestore';
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  }
  return 'local';
}

export async function saveResearchReport(
  user: User,
  topic: string,
  status: 'in_progress' | 'completed' | 'failed',
  summary: string
): Promise<ResearchReportRecord | null> {
  if (!user.emailVerified) return null;
  const id = sanitizeId(`res-${Date.now()}-${Math.floor(Math.random() * 999)}`);
  const path = `researchReports/${id}`;
  try {
    await setDoc(doc(db, 'researchReports', id), {
      ownerId: user.uid,
      topic: topic.slice(0, 240),
      status,
      summary: summary.slice(0, 40000),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      id,
      ownerId: user.uid,
      topic: topic.slice(0, 240),
      status,
      summary: summary.slice(0, 40000),
      createdAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchUserResearchReports(user: User): Promise<ResearchReportRecord[]> {
  const path = 'researchReports';
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', user.uid),
      limit(15)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          ownerId: String(data.ownerId),
          topic: String(data.topic),
          status: data.status,
          summary: String(data.summary || ''),
          createdAtMs: toMs(data.createdAt),
        } as ResearchReportRecord;
      })
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveStudioAssetMeta(
  user: User,
  assetType: 'layered_svg' | 'video_trailer',
  title: string,
  prompt: string,
  aspectRatio: string
): Promise<StudioAssetRecord | null> {
  if (!user.emailVerified) return null;
  const id = sanitizeId(`ast-${Date.now()}-${Math.floor(Math.random() * 999)}`);
  const path = `studioAssets/${id}`;
  try {
    await setDoc(doc(db, 'studioAssets', id), {
      ownerId: user.uid,
      assetType,
      title: title.slice(0, 100),
      prompt: prompt.slice(0, 600),
      aspectRatio: aspectRatio.slice(0, 16),
      createdAt: serverTimestamp(),
    });
    return {
      id,
      ownerId: user.uid,
      assetType,
      title: title.slice(0, 100),
      prompt: prompt.slice(0, 600),
      aspectRatio: aspectRatio.slice(0, 16),
      createdAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchUserStudioAssets(user: User): Promise<StudioAssetRecord[]> {
  const path = 'studioAssets';
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', user.uid),
      limit(20)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          ownerId: String(data.ownerId),
          assetType: data.assetType,
          title: String(data.title),
          prompt: String(data.prompt),
          aspectRatio: String(data.aspectRatio),
          createdAtMs: toMs(data.createdAt),
        } as StudioAssetRecord;
      })
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
