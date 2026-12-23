export type GameCategory = 'Trending' | 'Arcade' | 'Puzzle' | 'Reflex' | 'Multiplayer-Lite';
export type GameOrientation = 'landscape' | 'portrait';
export type BuiltInGameKey = 'pulse-reflex' | 'prism-drop' | 'orbit-dash' | 'grid-breach';

export interface GameEntry {
  id: string;
  slug: string;
  title: string;
  tagline: string;
  category: GameCategory;
  thumbnail: string;
  entryUrl: string;
  builtInKey?: BuiltInGameKey | '';
  orientation: GameOrientation;
  featured: boolean;
  trending: boolean;
  published: boolean;
  playCount: number;
  winRate: number;
  bestScore: number;
  ownerId: string;
  accent?: 'cyan' | 'lime';
  createdAtMs: number;
  updatedAtMs: number;
  source?: 'seed' | 'firestore' | 'local';
}

export interface ScoreRecord {
  id: string;
  gameSlug: string;
  gameTitle: string;
  userId: string;
  playerName: string;
  score: number;
  win: boolean;
  winRate: number;
  streak: number;
  referralCode?: string;
  createdAtMs: number;
  source?: 'firestore' | 'local';
}

export interface UserProfile {
  userId: string;
  email: string;
  displayName: string;
  photoURL?: string;
  referralCode: string;
  totalPlays: number;
  totalWins: number;
  bestStreak: number;
}

export interface PortalAdConfig {
  topLeaderboardEnabled: boolean;
  inFeedBannerEnabled: boolean;
  sidebarUnitEnabled: boolean;
  preGameInterstitialEnabled: boolean;
  publisherId: string;
  topSlotId: string;
  bannerSlotId: string;
  sidebarSlotId: string;
}

export interface ResearchReportRecord {
  id: string;
  ownerId: string;
  topic: string;
  status: 'in_progress' | 'completed' | 'failed';
  summary: string;
  createdAtMs: number;
}

export interface StudioAssetRecord {
  id: string;
  ownerId: string;
  assetType: 'layered_svg' | 'video_trailer';
  title: string;
  prompt: string;
  aspectRatio: string;
  createdAtMs: number;
}

export interface GameBridgeMessage {
  type: 'GAME_OVER' | 'SCORE_UPDATE' | 'WIN_RESULT';
  score?: number;
  won?: boolean;
  streak?: number;
  playerName?: string;
}

export type PortalRoute =
  | { page: 'home' }
  | { page: 'game'; slug: string }
  | { page: 'leaderboard' }
  | { page: 'studio' }
  | { page: 'legal' };
