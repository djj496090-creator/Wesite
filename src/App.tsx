import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { Gamepad2, Layers, Shield, Trophy } from 'lucide-react';
import { auth, googleProvider, testConnection } from './lib/firebase';
import {
  fetchAdConfig,
  fetchGlobalScores,
  fetchPortalGames,
  syncUserProfile,
} from './lib/storage';
import { DEFAULT_AD_CONFIG, INITIAL_WINNER_TICKER, SEED_GAMES } from './data/seedGames';
import { updatePageMeta } from './lib/meta';
import { ErrorBoundary } from './components/ErrorBoundary';
import Navbar from './components/Navbar';
import AdminDrawer from './components/AdminDrawer';
import CookieConsentBanner from './components/CookieConsentBanner';
import HomePage from './pages/HomePage';
import GamePlayerPage from './pages/GamePlayerPage';
import LeaderboardPage from './pages/LeaderboardPage';
import StudioPage from './pages/StudioPage';
import LegalPage from './pages/LegalPage';
import type { GameEntry, PortalAdConfig, PortalRoute, ScoreRecord, UserProfile } from './types/portal';

function parseRoute(pathname: string): PortalRoute {
  if (pathname.startsWith('/game/')) {
    const slug = decodeURIComponent(pathname.replace('/game/', '').split('/')[0] || '');
    if (slug) return { page: 'game', slug };
  }
  if (pathname === '/leaderboard') return { page: 'leaderboard' };
  if (pathname === '/studio') return { page: 'studio' };
  if (pathname === '/legal' || pathname === '/about' || pathname === '/privacy') {
    return { page: 'legal' };
  }
  return { page: 'home' };
}

function PortalShell() {
  const [route, setRoute] = useState<PortalRoute>(() => parseRoute(window.location.pathname));
  const [games, setGames] = useState<GameEntry[]>(SEED_GAMES);
  const [scores, setScores] = useState<ScoreRecord[]>(INITIAL_WINNER_TICKER);
  const [adConfig, setAdConfig] = useState<PortalAdConfig>(DEFAULT_AD_CONFIG);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [adminOpen, setAdminOpen] = useState(false);
  const [authNotice, setAuthNotice] = useState('');

  // Capture referral code if visitor arrives via ?ref=...
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const ref = params.get('ref');
    if (ref) {
      try {
        localStorage.setItem('obsidian_arcade_referred_by', ref.slice(0, 32));
      } catch {
        // ignore
      }
    }
  }, []);

  // Firebase connection probe & auth state subscription
  useEffect(() => {
    testConnection();
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (nextUser && nextUser.emailVerified) {
        try {
          const p = await syncUserProfile(nextUser);
          setProfile(p);
        } catch {
          setProfile(null);
        }
      } else {
        setProfile(null);
      }
    });
    return unsub;
  }, []);

  // Load games, leaderboard scores, and ad settings
  useEffect(() => {
    let active = true;
    Promise.all([fetchPortalGames(), fetchGlobalScores(), fetchAdConfig()])
      .then(([g, s, a]) => {
        if (!active) return;
        setGames(g);
        setScores(s);
        setAdConfig(a);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // History navigation sync
  useEffect(() => {
    const onPop = () => setRoute(parseRoute(window.location.pathname));
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const navigate = useCallback((path: string) => {
    if (window.location.pathname !== path) {
      window.history.pushState({}, '', path);
    }
    setRoute(parseRoute(path));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const activeGame = useMemo(() => {
    if (route.page !== 'game') return undefined;
    return games.find((g) => g.slug === route.slug);
  }, [route, games]);

  // Dynamic OpenGraph & title sync
  useEffect(() => {
    if (route.page === 'game' && activeGame) {
      updatePageMeta(activeGame.title, activeGame.tagline, activeGame.thumbnail || undefined);
    } else if (route.page === 'leaderboard') {
      updatePageMeta('Leaderboard', 'Top verified HTML5 arcade scores on Obsidian Arcade.');
    } else if (route.page === 'studio') {
      updatePageMeta('Creator Studio', 'Generate editable SVG layers, game trailers, and cited research.');
    } else if (route.page === 'legal') {
      updatePageMeta('About & Policies', 'Privacy, cookie policy, ad compliance, and DMCA details.');
    } else {
      updatePageMeta('Instant HTML5 Gaming Portal', 'Play instant neo-arcade HTML5 games, share rank cards, and climb live leaderboards.');
    }
  }, [route, activeGame]);

  const handleSignIn = async () => {
    setAuthNotice('');
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in cancelled or blocked.';
      setAuthNotice(msg.includes('popup-closed') ? '' : 'Google sign-in could not complete. Please allow popups and try again.');
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setProfile(null);
  };

  const handleScoreAdded = useCallback((entry: ScoreRecord) => {
    setScores((prev) => [entry, ...prev.filter((s) => s.id !== entry.id)].sort((a, b) => b.score - a.score).slice(0, 60));
  }, []);

  return (
    <div className="min-h-screen bg-[#07090d] text-[#f0f4f8] flex flex-col">
      <Navbar
        route={route}
        onNavigate={navigate}
        user={user}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
      />

      {authNotice && (
        <div className="mx-auto max-w-7xl w-full px-4 sm:px-6 pt-3">
          <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-2 text-xs text-amber-200 flex items-center justify-between">
            <span>{authNotice}</span>
            <button type="button" onClick={() => setAuthNotice('')} className="underline">
              Dismiss
            </button>
          </div>
        </div>
      )}

      <main className="flex-1 pb-20 md:pb-8">
        {route.page === 'home' && (
          <HomePage
            games={games}
            scores={scores}
            adConfig={adConfig}
            onPlayGame={(slug) => navigate(`/game/${slug}`)}
            onOpenAdmin={() => setAdminOpen(true)}
            onOpenStudio={() => navigate('/studio')}
          />
        )}
        {route.page === 'game' && (
          <GamePlayerPage
            game={activeGame}
            allGames={games}
            scores={scores}
            adConfig={adConfig}
            user={user}
            profile={profile}
            onScoreAdded={handleScoreAdded}
            onBack={() => navigate('/')}
            onPlayOther={(slug) => navigate(`/game/${slug}`)}
          />
        )}
        {route.page === 'leaderboard' && (
          <LeaderboardPage
            games={games}
            scores={scores}
            onPlayGame={(slug) => navigate(`/game/${slug}`)}
          />
        )}
        {route.page === 'studio' && <StudioPage user={user} />}
        {route.page === 'legal' && <LegalPage />}
      </main>

      <footer className="hidden md:block border-t border-white/8 bg-[#07090d]">
        <div className="mx-auto max-w-7xl px-6 py-6 flex items-center justify-between gap-6 text-xs text-slate-400">
          <span>© {new Date().getFullYear()} Obsidian Arcade</span>
          <div className="flex items-center gap-6">
            <button type="button" onClick={() => navigate('/leaderboard')} className="hover:text-white">
              Leaderboard
            </button>
            <button type="button" onClick={() => navigate('/studio')} className="hover:text-white">
              Creator Studio
            </button>
            <button type="button" onClick={() => navigate('/legal')} className="hover:text-white">
              Privacy & DMCA
            </button>
            <button type="button" onClick={() => setAdminOpen(true)} className="hover:text-[#a3e635]">
              Manage Games
            </button>
          </div>
        </div>
      </footer>

      {/* Mobile Thumb Navigation (<=15% mobile height) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 border-t border-white/10 bg-[#0b0f15]/95 backdrop-blur-md grid grid-cols-4 h-14"
      >
        {[
          { label: 'Games', icon: Gamepad2, active: route.page === 'home' || route.page === 'game', onClick: () => navigate('/') },
          { label: 'Ranks', icon: Trophy, active: route.page === 'leaderboard', onClick: () => navigate('/leaderboard') },
          { label: 'Studio', icon: Layers, active: route.page === 'studio', onClick: () => navigate('/studio') },
          { label: 'Admin', icon: Shield, active: adminOpen, onClick: () => setAdminOpen(true) },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.label}
              type="button"
              onClick={item.onClick}
              className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
                item.active ? 'text-[#a3e635]' : 'text-slate-400'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      <AdminDrawer
        open={adminOpen}
        onClose={() => setAdminOpen(false)}
        games={games}
        onGamesChanged={setGames}
        adConfig={adConfig}
        onAdConfigChanged={setAdConfig}
        user={user}
      />

      <CookieConsentBanner onOpenLegal={() => navigate('/legal')} />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <PortalShell />
    </ErrorBoundary>
  );
}
