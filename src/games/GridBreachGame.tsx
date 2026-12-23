import { useMemo, useState, useCallback } from 'react';
import { RotateCcw } from 'lucide-react';
import { sfxClear, sfxSwap, sfxWin } from '../lib/audio';
import type { GameBridgeMessage } from '../types/portal';

interface Props {
  onBridgeEvent: (msg: GameBridgeMessage) => void;
}

const SIZE = 4;
// Directions: 0=Up, 1=Right, 2=Down, 3=Left
type TileKind = 'straight' | 'corner' | 'tee';
interface Cell {
  kind: TileKind;
  rot: number; // 0..3 clockwise 90 deg
}

const BASE_PORTS: Record<TileKind, number[]> = {
  straight: [1, 3],
  corner: [0, 1],
  tee: [1, 2, 3],
};

function getPorts(cell: Cell): number[] {
  return BASE_PORTS[cell.kind].map((d) => (d + cell.rot) % 4);
}

const SOLVED_LAYOUTS: Cell[][] = [
  [
    { kind: 'straight', rot: 0 }, { kind: 'corner', rot: 1 }, { kind: 'corner', rot: 2 }, { kind: 'corner', rot: 1 },
    { kind: 'corner', rot: 0 },   { kind: 'tee', rot: 2 },    { kind: 'corner', rot: 3 }, { kind: 'straight', rot: 1 },
    { kind: 'corner', rot: 1 },   { kind: 'corner', rot: 0 }, { kind: 'straight', rot: 0 }, { kind: 'corner', rot: 3 },
    { kind: 'straight', rot: 0 }, { kind: 'straight', rot: 0 }, { kind: 'corner', rot: 0 }, { kind: 'corner', rot: 3 },
  ],
  [
    { kind: 'corner', rot: 1 },   { kind: 'corner', rot: 2 }, { kind: 'straight', rot: 0 }, { kind: 'corner', rot: 2 },
    { kind: 'corner', rot: 0 },   { kind: 'corner', rot: 3 }, { kind: 'corner', rot: 1 },   { kind: 'straight', rot: 1 },
    { kind: 'straight', rot: 1 }, { kind: 'straight', rot: 0 }, { kind: 'corner', rot: 3 }, { kind: 'corner', rot: 0 },
    { kind: 'corner', rot: 0 },   { kind: 'straight', rot: 0 }, { kind: 'straight', rot: 0 }, { kind: 'straight', rot: 0 },
  ],
];

function scramble(sector: number): Cell[] {
  const base = SOLVED_LAYOUTS[sector % SOLVED_LAYOUTS.length];
  return base.map((c, idx) => ({
    kind: c.kind,
    rot: (c.rot + ((idx * 3 + sector + 1) % 3) + 1) % 4,
  }));
}

function computePowered(cells: Cell[]): { powered: Set<number>; reachedExit: boolean } {
  const powered = new Set<number>();
  const queue: number[] = [];
  // Source enters left side of (0,0)
  if (getPorts(cells[0]).includes(3)) {
    powered.add(0);
    queue.push(0);
  }
  const dr = [-1, 0, 1, 0];
  const dc = [0, 1, 0, -1];
  while (queue.length > 0) {
    const idx = queue.shift()!;
    const r = Math.floor(idx / SIZE);
    const c = idx % SIZE;
    for (const dir of getPorts(cells[idx])) {
      const nr = r + dr[dir];
      const nc = c + dc[dir];
      if (nr < 0 || nr >= SIZE || nc < 0 || nc >= SIZE) continue;
      const nIdx = nr * SIZE + nc;
      const opp = (dir + 2) % 4;
      if (!powered.has(nIdx) && getPorts(cells[nIdx]).includes(opp)) {
        powered.add(nIdx);
        queue.push(nIdx);
      }
    }
  }
  const exitIdx = SIZE * SIZE - 1;
  const reachedExit = powered.has(exitIdx) && getPorts(cells[exitIdx]).includes(1);
  return { powered, reachedExit };
}

export default function GridBreachGame({ onBridgeEvent }: Props) {
  const [phase, setPhase] = useState<'TITLE_MENU' | 'PLAYING' | 'GAME_OVER'>('TITLE_MENU');
  const [sector, setSector] = useState(0);
  const [cells, setCells] = useState<Cell[]>(() => scramble(0));
  const [moves, setMoves] = useState(0);
  const [score, setScore] = useState(0);

  const { powered, reachedExit } = useMemo(() => computePowered(cells), [cells]);

  const startGame = useCallback(() => {
    setSector(0);
    setCells(scramble(0));
    setMoves(0);
    setScore(0);
    setPhase('PLAYING');
  }, []);

  const rotateCell = (idx: number) => {
    if (phase !== 'PLAYING') return;
    sfxSwap();
    const next = cells.map((c, i) => (i === idx ? { ...c, rot: (c.rot + 1) % 4 } : c));
    const nextMoves = moves + 1;
    setCells(next);
    setMoves(nextMoves);

    const status = computePowered(next);
    if (status.reachedExit) {
      const bonus = Math.max(350, 1200 - nextMoves * 25);
      const nextScore = score + bonus;
      setScore(nextScore);
      sfxClear(3);
      onBridgeEvent({ type: 'SCORE_UPDATE', score: nextScore, streak: sector + 1 });

      if (sector + 1 >= 2) {
        sfxWin();
        setPhase('GAME_OVER');
        onBridgeEvent({ type: 'WIN_RESULT', won: true, score: nextScore, streak: sector + 1 });
        onBridgeEvent({ type: 'GAME_OVER', won: true, score: nextScore, streak: sector + 1 });
      } else {
        setTimeout(() => {
          setSector((s) => s + 1);
          setCells(scramble(sector + 1));
          setMoves(0);
        }, 420);
      }
    }
  };

  return (
    <div className="relative w-full min-h-[380px] bg-[#070a10] rounded-xl border border-white/10 p-4 sm:p-6 flex flex-col items-center justify-center">
      {phase !== 'TITLE_MENU' && (
        <div className="w-full max-w-[340px] flex items-center justify-between text-xs font-mono tabular-nums text-slate-300 mb-4">
          <span>SECTOR <strong className="text-[#a3e635]">{sector + 1}/2</strong></span>
          <span>MOVES <strong className="text-white">{moves}</strong></span>
          <span>SCORE <strong className="text-[#22d3ee]">{score.toLocaleString()}</strong></span>
        </div>
      )}

      <div className="relative flex items-center gap-2">
        <div className="text-[11px] font-mono text-[#a3e635] self-start mt-7">IN</div>
        <div className="grid grid-cols-4 gap-2 w-[264px] sm:w-[296px]">
          {cells.map((cell, idx) => {
            const isLit = powered.has(idx);
            const ports = getPorts(cell);
            return (
              <button
                key={idx}
                type="button"
                onClick={() => rotateCell(idx)}
                className={`aspect-square min-h-[58px] rounded-lg border transition-colors ${
                  isLit
                    ? 'bg-[#102418] border-[#a3e635]/70'
                    : 'bg-[#0e1218] border-white/10 hover:border-white/25'
                }`}
                aria-label={`Rotate conduit ${idx + 1}`}
              >
                <svg viewBox="0 0 60 60" className="w-full h-full">
                  <g stroke={isLit ? '#a3e635' : '#475569'} strokeWidth="8" strokeLinecap="round">
                    {ports.includes(0) && <line x1="30" y1="30" x2="30" y2="4" />}
                    {ports.includes(1) && <line x1="30" y1="30" x2="56" y2="30" />}
                    {ports.includes(2) && <line x1="30" y1="30" x2="30" y2="56" />}
                    {ports.includes(3) && <line x1="30" y1="30" x2="4" y2="30" />}
                  </g>
                  <circle cx="30" cy="30" r="6" fill={isLit ? '#22d3ee' : '#64748b'} />
                </svg>
              </button>
            );
          })}
        </div>
        <div className={`text-[11px] font-mono self-end mb-7 ${reachedExit ? 'text-[#a3e635]' : 'text-slate-500'}`}>
          OUT
        </div>
      </div>

      {phase === 'TITLE_MENU' && (
        <div className="absolute inset-0 rounded-xl flex flex-col items-center justify-center p-6 text-center bg-[#070a10]/82">
          <h2 className="font-display text-3xl font-bold text-white">Grid Breach</h2>
          <p className="mt-2 max-w-sm text-sm text-slate-300">
            Tap conduit tiles to rotate them 90° and route the live power signal from IN to OUT across 2 sectors.
          </p>
          <button
            type="button"
            onClick={startGame}
            className="mt-5 px-7 py-3 rounded-lg bg-[#a3e635] text-[#07090d] font-semibold text-sm hover:bg-[#bef264]"
          >
            Start Game
          </button>
        </div>
      )}

      {phase === 'GAME_OVER' && (
        <div className="absolute inset-0 rounded-xl flex items-center justify-center bg-[#07090d]/85 p-4">
          <div className="rounded-xl bg-[#0e1218] border border-white/10 p-6 text-center space-y-4 w-full max-w-xs">
            <p className="text-xs font-mono uppercase tracking-wider text-[#a3e635]">All Sectors Cleared</p>
            <div className="font-display text-4xl font-bold tabular-nums text-white">{score.toLocaleString()}</div>
            <button
              type="button"
              onClick={startGame}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-lg bg-[#a3e635] text-[#07090d] font-semibold text-sm"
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
