import { LogOut, User as UserIcon } from 'lucide-react';
import type { User } from 'firebase/auth';
import type { PortalRoute } from '../types/portal';

interface Props {
  route: PortalRoute;
  onNavigate: (path: string) => void;
  user: User | null;
  onSignIn: () => void;
  onSignOut: () => void;
}

export default function Navbar({ route, onNavigate, user, onSignIn, onSignOut }: Props) {
  const links = [
    { label: 'Games', path: '/', active: route.page === 'home' || route.page === 'game' },
    { label: 'Leaderboard', path: '/leaderboard', active: route.page === 'leaderboard' },
    { label: 'Studio', path: '/studio', active: route.page === 'studio' },
    { label: 'About', path: '/legal', active: route.page === 'legal' },
  ];

  return (
    <header className="sticky top-0 z-30 border-b border-white/8 bg-[#07090d]/88 backdrop-blur-md">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single-element brand wordmark */}
        <button
          type="button"
          onClick={() => onNavigate('/')}
          className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0 hover:text-[#22d3ee] transition-colors"
        >
          Obsidian Arcade
        </button>

        {/* Zone 2: Clean single-line navigation links */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
          {links.map((l) => (
            <button
              key={l.path}
              type="button"
              onClick={() => onNavigate(l.path)}
              className={`whitespace-nowrap shrink-0 transition-colors pb-0.5 ${
                l.active
                  ? 'text-[#a3e635] border-b border-[#a3e635]'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {l.label}
            </button>
          ))}
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="flex items-center gap-3 shrink-0">
          {user ? (
            <button
              type="button"
              onClick={onSignOut}
              title={`Sign out ${user.displayName || ''}`}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-white/12 bg-white/5 text-xs font-medium text-slate-200 hover:bg-white/10 transition-colors whitespace-nowrap shrink-0"
            >
              <UserIcon className="w-3.5 h-3.5 text-[#22d3ee]" />
              <span className="max-w-[110px] truncate">{user.displayName?.split(' ')[0] || 'Player'}</span>
              <LogOut className="w-3.5 h-3.5 text-slate-400" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              className="px-4 py-2 rounded-lg bg-[#a3e635] text-[#07090d] text-xs font-semibold hover:bg-[#bef264] transition-colors whitespace-nowrap shrink-0"
            >
              Sign In
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
