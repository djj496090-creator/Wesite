import { useState, useCallback } from 'react';
import { RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { isSoundMuted, setSoundMuted, sfxClear, sfxDamage, sfxSwap, sfxWin } from '../lib/audio';
import type { GameBridgeMessage } from '../types/portal';

interface Props {
  onBridgeEvent: (msg: GameBridgeMessage) => void;
}

const SIZE = 6;
const TYPES = 5;
const MAX_MOVES = 18;
const WIN_SCORE = 1200;

const TILE_STYLES = [
  { bg: 'bg-[#0d242d] border-[#22d3ee]/60 text-[#22d3ee]', shape: 'diamond' },
  { bg: 'bg-[#1c280b] border-[#a3e635]/60 text-[#a3e635]', shape: 'hex' },
  { bg: 'bg-[#2a1d08] border-[#f59e0b]/60 text-[#f59e0b]', shape: 'tri' },
  { bg: 'bg-[#19202c] border-[#94a3b8]/60 text-[#e2e8f0]', shape: 'square' },
  { bg: 'bg-[#1a1830] border-[#818cf8]/60 text-[#a5b4fc]', shape: 'ring' },
];

function createBoard(): number[] {
  const b: number[] = Array(SIZE * SIZE).fill(0);
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      let t = Math.floor(Math.random() * TYPES);
      while (
        (c >= 2 && b[r * SIZE + c - 1] === t && b[r * SIZE + c - 2] === t) ||
        (r >= 2 && b[(r - 1) * SIZE + c] === t && b[(r - 2) * SIZE + c] === t)
      ) {
        t = (t + 1) % TYPES;
      }
      b[r * SIZE + c] = t;
    }
  }
  return b;
}

function findMatches(b: number[]): Set<number> {
  const matched = new Set<number>();
  for (let r = 0; r < SIZE; r++) {
    let run = 1;
    for (let c = 1; c <= SIZE; c++) {
      if (c < SIZE && b[r * SIZE + c] === b[r * SIZE + c - 1]) run++;
      else {
        if (run >= 3) {
          for (let k = c - run; k < c; k++) matched.add(r * SIZE + k);
        }
        run = 1;
      }
    }
  }
  for (let c = 0; c < SIZE; c++) {
    let run = 1;
    for (let r = 1; r <= SIZE; r++) {
      if (r < SIZE && b[r * SIZE + c] === b[(r - 1) * SIZE + c]) run++;
      else {
        if (run >= 3) {
          for (let k = r - run; k < r; k++) matched.add(k * SIZE + c);
        }
        run = 1;
      }
    }
  }
  return matched;
}

function TileGlyph({ type }: { type: number }) {
  const s = TILE_STYLES[type] || TILE_STYLES[0];
  if (s.shape === 'diamond') {
    return (
      <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
        <polygon points="10,2 18,10 10,18 2,10" fill="currentColor" fillOpacity="0.88" />
      </svg>
    );
  }
  if (s.shape === 'hex') {
    return (
      <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
        <polygon points="10,2 17,6 17,14 10,18 3,14 3,6" fill="currentColor" fillOpacity="0.88" />
      </svg>
    );
  }
  if (s.shape === 'tri') {
    return (
      <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
        <polygon points="10,3 18,17 2,17" fill="currentColor" fillOpacity="0.88" />
      </svg>
    );
  }
  if (s.shape === 'square') {
    return (
      <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true">
        <rect x="4" y="4" width="12" height="12" rx="2" fill="currentColor" fillOpacity="0.88" />
      </svg>
    );
  }
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
      <circle cx="10" cy="10" r="6" fill="none" stroke="currentColor" strokeWidth="3" />
    </svg>
  );
}

export default function PrismMatchGame({ onBridgeEvent }: Props) {
  const [phase, setPhase] = useState<'TITLE_MENU' | 'PLAYING' | 'GAME_OVER'>('TITLE_MENU');
  const [board, setBoard] = useState<number[]>(() => createBoard());
  const [selected, setSelected] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [moves, setMoves] = useState(MAX_MOVES);
  const [bestCombo, setBestCombo] = useState(0);
  const [muted, setMuted] = useState(isSoundMuted());

  const startGame = useCallback(() => {
    setBoard(createBoard());
    setSelected(null);
    setScore(0);
    setMoves(MAX_MOVES);
    setBestCombo(0);
    setPhase('PLAYING');
  }, []);

  const resolveBoard = (initial: number[], baseScore: number, nextMoves: number, prevBestCombo: number) => {
    const working = [...initial];
    let totalGained = 0;
    let combo = 0;
    while (combo < 8) {
      const matched = findMatches(working);
      if (matched.size === 0) break;
      combo += 1;
      totalGained += matched.size * 45 * combo;
      matched.forEach((idx) => {
        working[idx] = -1;
      });
      // Gravity drop
      for (let c = 0; c < SIZE; c++) {
        let write = SIZE - 1;
        for (let r = SIZE - 1; r >= 0; r--) {
          if (working[r * SIZE + c] !== -1) {
            working[write * SIZE + c] = working[r * SIZE + c];
            if (write !== r) working[r * SIZE + c] = -1;
            write -= 1;
          }
        }
        for (let r = write; r >= 0; r--) {
          working[r * SIZE + c] = Math.floor(Math.random() * TYPES);
        }
      }
    }

    if (combo > 0) {
      sfxClear(combo);
      const nextScore = baseScore + totalGained;
      const nextCombo = Math.max(prevBestCombo, combo);
      setBoard(working);
      setScore(nextScore);
      setBestCombo(nextCombo);
      setMoves(nextMoves);
      onBridgeEvent({ type: 'SCORE_UPDATE', score: nextScore, streak: nextCombo });
      if (nextMoves <= 0) {
        const won = nextScore >= WIN_SCORE;
        if (won) sfxWin();
        else sfxDamage();
        setPhase('GAME_OVER');
        onBridgeEvent({ type: 'WIN_RESULT', won, score: nextScore, streak: nextCombo });
        onBridgeEvent({ type: 'GAME_OVER', won, score: nextScore, streak: nextCombo });
      }
      return true;
    }
    return false;
  };

  const handleTileClick = (idx: number) => {
    if (phase !== 'PLAYING') return;
    if (selected === null) {
      setSelected(idx);
      sfxSwap();
      return;
    }
    if (selected === idx) {
      setSelected(null);
      return;
    }
    const r1 = Math.floor(selected / SIZE);
    const c1 = selected % SIZE;
    const r2 = Math.floor(idx / SIZE);
    const c2 = idx % SIZE;
    if (Math.abs(r1 - r2) + Math.abs(c1 - c2) !== 1) {
      setSelected(idx);
      sfxSwap();
      return;
    }

    const swapped = [...board];
    const tmp = swapped[selected];
    swapped[selected] = swapped[idx];
    swapped[idx] = tmp;
    setSelected(null);

    const matched = resolveBoard(swapped, score, moves - 1, bestCombo);
    if (!matched) {
      sfxDamage();
    }
  };

  return (
    <div className="relative w-full min-h-[380px] bg-[#070a10] rounded-xl border border-white/10 p-4 sm:p-6 flex flex-col items-center justify-center">
      {phase !== 'TITLE_MENU' && (
        <div className="w-full max-w-[360px] flex items-center justify-between text-xs font-mono tabular-nums text-slate-300 mb-4">
          <div className="flex items-center gap-4">
            <span>SCORE <strong className="text-[#a3e635] text-sm">{score.toLocaleString()}</strong></span>
            <span>MOVES <strong className="text-[#22d3ee] text-sm">{moves}</strong></span>
          </div>
          <button
            type="button"
            onClick={() => {
              const next = !muted;
              setMuted(next);
              setSoundMuted(next);
            }}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            className="p-2 rounded-lg bg-[#0e1218] border border-white/10 hover:border-white/25"
          >
            {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>
        </div>
      )}

      <div className="grid grid-cols-6 gap-2 w-full max-w-[348px]">
        {board.map((type, idx) => {
          const style = TILE_STYLES[type] || TILE_STYLES[0];
          const isSelected = selected === idx;
          return (
            <button
              key={idx}
              type="button"
              onClick={() => handleTileClick(idx)}
              className={`aspect-square min-h-[46px] rounded-lg border flex items-center justify-center transition-transform duration-150 ${style.bg} ${
                isSelected ? 'scale-105 ring-2 ring-white border-white' : 'hover:scale-[1.03]'
              }`}
              aria-label={`Tile ${Math.floor(idx / SIZE) + 1}, ${(idx % SIZE) + 1}`}
            >
              <TileGlyph type={type} />
            </button>
          );
        })}
      </div>

      {phase === 'TITLE_MENU' && (
        <div className="absolute inset-0 rounded-xl flex flex-col items-center justify-center p-6 text-center bg-[#070a10]/80">
          <h2 className="font-display text-3xl font-bold text-white">Prism Match</h2>
          <p className="mt-2 max-w-sm text-sm text-slate-300">
            Swap adjacent prism tiles to match 3 or more identical shapes. Score {WIN_SCORE.toLocaleString()} pts in {MAX_MOVES} moves to win.
          </p>
          <button
            type="button"
            onClick={startGame}
            className="mt-5 px-7 py-3 rounded-lg bg-[#22d3ee] text-[#07090d] font-semibold text-sm hover:bg-[#67e8f9]"
          >
            Start Game
          </button>
        </div>
      )}

      {phase === 'GAME_OVER' && (
        <div className="absolute inset-0 rounded-xl flex items-center justify-center bg-[#07090d]/85 p-4">
          <div className="rounded-xl bg-[#0e1218] border border-white/10 p-6 text-center space-y-4 w-full max-w-xs">
            <p className="text-xs font-mono uppercase tracking-wider text-slate-400">
              {score >= WIN_SCORE ? 'Target Cleared · Victory' : 'Out of Moves'}
            </p>
            <div className="font-display text-4xl font-bold tabular-nums text-white">{score.toLocaleString()}</div>
            <p className="text-sm text-slate-300 tabular-nums">Best Cascade ×{bestCombo} · Goal {WIN_SCORE.toLocaleString()}</p>
            <button
              type="button"
              onClick={startGame}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-lg bg-[#22d3ee] text-[#07090d] font-semibold text-sm"
            >
              <RotateCcw className="w-4 h-4" />
              Play Again
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
