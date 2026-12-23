import { useEffect, useRef, useState, useCallback } from 'react';
import { Volume2, VolumeX, RotateCcw } from 'lucide-react';
import { isSoundMuted, setSoundMuted, sfxDamage, sfxHit, sfxSwap, sfxWin } from '../lib/audio';
import type { GameBridgeMessage } from '../types/portal';

interface Props {
  onBridgeEvent: (msg: GameBridgeMessage) => void;
}

type Phase = 'TITLE_MENU' | 'PLAYING' | 'GAME_OVER';

interface Entity {
  lane: number; // 0 inner, 1 mid, 2 outer
  angle: number;
  kind: 'hazard' | 'orb';
  hit: boolean;
}

const WIN_SCORE = 1500;

export default function OrbitDashGame({ onBridgeEvent }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [phase, setPhase] = useState<Phase>('TITLE_MENU');
  const [muted, setMuted] = useState(isSoundMuted());
  const [hud, setHud] = useState({ score: 0, streak: 0, lane: 2 });

  const stateRef = useRef({
    phase: 'TITLE_MENU' as Phase,
    playerAngle: -Math.PI / 2,
    lane: 1,
    visualLane: 1,
    score: 0,
    streak: 0,
    bestStreak: 0,
    elapsed: 0,
    spawnTimer: 0.9,
    shake: 0,
    entities: [] as Entity[],
    trail: [] as { x: number; y: number; life: number }[],
    width: 800,
    height: 450,
  });

  const emitHud = useCallback(() => {
    const s = stateRef.current;
    setHud({ score: Math.floor(s.score), streak: s.streak, lane: s.lane + 1 });
  }, []);

  const endGame = useCallback(() => {
    const s = stateRef.current;
    if (s.phase === 'GAME_OVER') return;
    s.phase = 'GAME_OVER';
    setPhase('GAME_OVER');
    const finalScore = Math.floor(s.score);
    const won = finalScore >= WIN_SCORE;
    if (won) sfxWin();
    else sfxDamage();
    emitHud();
    onBridgeEvent({ type: 'WIN_RESULT', won, score: finalScore, streak: s.bestStreak });
    onBridgeEvent({ type: 'GAME_OVER', won, score: finalScore, streak: s.bestStreak });
  }, [emitHud, onBridgeEvent]);

  const startGame = useCallback(() => {
    const s = stateRef.current;
    s.phase = 'PLAYING';
    s.playerAngle = -Math.PI / 2;
    s.lane = 1;
    s.visualLane = 1;
    s.score = 0;
    s.streak = 0;
    s.bestStreak = 0;
    s.elapsed = 0;
    s.spawnTimer = 0.8;
    s.shake = 0;
    s.entities = [];
    s.trail = [];
    setPhase('PLAYING');
    emitHud();
  }, [emitHud]);

  const shiftLane = useCallback((delta?: number) => {
    const s = stateRef.current;
    if (s.phase !== 'PLAYING') return;
    if (typeof delta === 'number') {
      s.lane = Math.max(0, Math.min(2, s.lane + delta));
    } else {
      s.lane = (s.lane + 1) % 3;
    }
    sfxSwap();
    emitHud();
  }, [emitHud]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (stateRef.current.phase === 'TITLE_MENU' && (e.code === 'Space' || e.code === 'Enter')) {
        e.preventDefault();
        startGame();
        return;
      }
      if (stateRef.current.phase !== 'PLAYING') return;
      if (e.code === 'ArrowUp' || e.code === 'KeyW') {
        e.preventDefault();
        shiftLane(1);
      } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
        e.preventDefault();
        shiftLane(-1);
      } else if (e.code === 'Space') {
        e.preventDefault();
        shiftLane();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [shiftLane, startGame]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastTime = performance.now();
    let hudTimer = 0;

    const tick = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      const s = stateRef.current;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const displayW = canvas.clientWidth || 800;
      const displayH = canvas.clientHeight || 450;
      if (canvas.width !== Math.round(displayW * dpr) || canvas.height !== Math.round(displayH * dpr)) {
        canvas.width = Math.round(displayW * dpr);
        canvas.height = Math.round(displayH * dpr);
      }
      s.width = displayW;
      s.height = displayH;

      const cx = s.width / 2;
      const cy = s.height / 2;
      const baseR = Math.min(s.width, s.height) * 0.2;
      const laneGap = Math.min(s.width, s.height) * 0.1;
      const radii = [baseR, baseR + laneGap, baseR + laneGap * 2];

      const speed = 1.65 + Math.min(1.6, s.elapsed * 0.032);
      s.playerAngle += dt * (s.phase === 'PLAYING' ? speed : 0.7);
      s.visualLane += (s.lane - s.visualLane) * Math.min(1, dt * 16);

      if (s.phase === 'PLAYING') {
        s.elapsed += dt;
        s.score += dt * 42;
        s.spawnTimer -= dt;
        if (s.spawnTimer <= 0) {
          const hazardLane = Math.floor(Math.random() * 3);
          const spawnAngle = s.playerAngle + Math.PI * 1.15;
          s.entities.push({ lane: hazardLane, angle: spawnAngle, kind: 'hazard', hit: false });
          if (Math.random() < 0.75) {
            const orbLane = (hazardLane + 1 + Math.floor(Math.random() * 2)) % 3;
            s.entities.push({ lane: orbLane, angle: spawnAngle + 0.16, kind: 'orb', hit: false });
          }
          s.spawnTimer = Math.max(0.55, 1.05 - s.elapsed * 0.012);
        }

        for (let i = s.entities.length - 1; i >= 0; i--) {
          const ent = s.entities[i];
          const diff = ent.angle - s.playerAngle;
          if (Math.abs(diff) < 0.16 && Math.abs(s.visualLane - ent.lane) < 0.48 && !ent.hit) {
            ent.hit = true;
            if (ent.kind === 'hazard') {
              s.shake = 12;
              endGame();
              break;
            } else {
              s.streak += 1;
              s.bestStreak = Math.max(s.bestStreak, s.streak);
              s.score += 120 + Math.min(s.streak, 10) * 15;
              sfxHit(s.streak);
              onBridgeEvent({ type: 'SCORE_UPDATE', score: Math.floor(s.score), streak: s.bestStreak });
            }
          }
          if (ent.angle < s.playerAngle - 1.2 || ent.hit) {
            s.entities.splice(i, 1);
          }
        }

        hudTimer += dt;
        if (hudTimer >= 0.1) {
          hudTimer = 0;
          emitHud();
        }
      }

      const pr = radii[0] + s.visualLane * laneGap;
      const px = cx + Math.cos(s.playerAngle) * pr;
      const py = cy + Math.sin(s.playerAngle) * pr;
      s.trail.push({ x: px, y: py, life: 0.32 });
      for (let i = s.trail.length - 1; i >= 0; i--) {
        s.trail[i].life -= dt;
        if (s.trail[i].life <= 0) s.trail.splice(i, 1);
      }

      s.shake = Math.max(0, s.shake - dt * 28);

      ctx.save();
      ctx.scale(dpr, dpr);
      if (s.shake > 0.2) {
        ctx.translate((Math.random() - 0.5) * s.shake, (Math.random() - 0.5) * s.shake);
      }

      ctx.fillStyle = '#06090e';
      ctx.fillRect(0, 0, s.width, s.height);

      // Core planet
      ctx.beginPath();
      ctx.arc(cx, cy, baseR * 0.56, 0, Math.PI * 2);
      ctx.fillStyle = '#0f1621';
      ctx.fill();
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // 3 orbital rings
      radii.forEach((r, idx) => {
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.strokeStyle = idx === s.lane && s.phase === 'PLAYING'
          ? 'rgba(34, 211, 238, 0.55)'
          : 'rgba(148, 163, 184, 0.16)';
        ctx.lineWidth = idx === s.lane && s.phase === 'PLAYING' ? 2 : 1;
        ctx.stroke();
      });

      // Entities
      for (const ent of s.entities) {
        const er = radii[ent.lane];
        const ex = cx + Math.cos(ent.angle) * er;
        const ey = cy + Math.sin(ent.angle) * er;
        if (ent.kind === 'hazard') {
          ctx.fillStyle = '#f59e0b';
          ctx.beginPath();
          ctx.moveTo(ex, ey - 10);
          ctx.lineTo(ex + 9, ey + 7);
          ctx.lineTo(ex - 9, ey + 7);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = 'rgba(245, 158, 11, 0.35)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(ex, ey, 14, 0, Math.PI * 2);
          ctx.stroke();
        } else {
          ctx.fillStyle = '#a3e635';
          ctx.beginPath();
          ctx.arc(ex, ey, 7.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Trail
      for (const t of s.trail) {
        ctx.fillStyle = `rgba(163, 230, 53, ${Math.max(0, t.life / 0.32) * 0.55})`;
        ctx.beginPath();
        ctx.arc(t.x, t.y, 4 * (t.life / 0.32), 0, Math.PI * 2);
        ctx.fill();
      }

      // Glider chevron
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(s.playerAngle + Math.PI / 2);
      ctx.fillStyle = '#f0f9ff';
      ctx.strokeStyle = '#22d3ee';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(12, 0);
      ctx.lineTo(-9, -7);
      ctx.lineTo(-5, 0);
      ctx.lineTo(-9, 7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      ctx.restore();
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [emitHud, endGame, onBridgeEvent]);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    setSoundMuted(next);
  };

  return (
    <div className="relative w-full aspect-[16/9] min-h-[340px] max-h-[560px] bg-[#06090e] rounded-xl overflow-hidden select-none border border-white/10">
      <canvas
        ref={canvasRef}
        onPointerDown={() => shiftLane()}
        className="w-full h-full block cursor-pointer touch-none"
      />

      {phase !== 'TITLE_MENU' && (
        <div className="pointer-events-none absolute top-3 left-4 right-4 flex items-center justify-between text-xs font-mono tabular-nums text-slate-200">
          <div className="flex items-center gap-4">
            <span>SCORE <strong className="text-[#a3e635] text-sm">{hud.score.toLocaleString()}</strong></span>
            <span>CELLS <strong className="text-[#22d3ee] text-sm">{hud.streak}</strong></span>
            <span>RING <strong className="text-white text-sm">{hud.lane}/3</strong></span>
          </div>
          <div className="flex items-center gap-2 pointer-events-auto">
            <button
              type="button"
              onClick={() => shiftLane(-1)}
              className="px-2.5 py-1.5 rounded-lg bg-[#0e1218]/90 border border-white/10 text-xs hover:border-white/25"
            >
              In
            </button>
            <button
              type="button"
              onClick={() => shiftLane(1)}
              className="px-2.5 py-1.5 rounded-lg bg-[#0e1218]/90 border border-white/10 text-xs hover:border-white/25"
            >
              Out
            </button>
            <button
              type="button"
              onClick={toggleMute}
              aria-label={muted ? 'Unmute audio' : 'Mute audio'}
              className="p-2 rounded-lg bg-[#0e1218]/90 border border-white/10 hover:border-white/25"
            >
              {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
      )}

      {phase === 'TITLE_MENU' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-[#06090e]/55">
          <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white">Orbit Dash</h2>
          <p className="mt-2 max-w-md text-sm text-slate-300">
            Cycle orbital lanes to dodge amber hazard beacons and collect lime energy cells. Reach {WIN_SCORE.toLocaleString()} pts to win.
          </p>
          <button
            type="button"
            onClick={startGame}
            className="mt-5 px-7 py-3 rounded-lg bg-[#22d3ee] text-[#06090e] font-semibold text-sm hover:bg-[#67e8f9] transition-colors active:scale-[0.98]"
          >
            Start Game
          </button>
          <p className="mt-3 text-xs text-slate-400">Tap / Space Cycle Ring · W/S or ↑/↓ Shift Lane</p>
        </div>
      )}

      {phase === 'GAME_OVER' && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#06090e]/82 p-4">
          <div className="rounded-xl bg-[#0e1218] border border-white/10 p-6 text-center space-y-4 w-full max-w-sm">
            <p className="text-xs font-mono uppercase tracking-wider text-slate-400">
              {hud.score >= WIN_SCORE ? 'Orbit Cleared · Victory' : 'Signal Lost'}
            </p>
            <div className="font-display text-4xl font-bold tabular-nums text-white">
              {hud.score.toLocaleString()}
            </div>
            <p className="text-sm text-slate-300 tabular-nums">
              Cells Collected {stateRef.current.bestStreak} · Goal {WIN_SCORE.toLocaleString()}
            </p>
            <button
              type="button"
              onClick={startGame}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-lg bg-[#22d3ee] text-[#06090e] font-semibold text-sm hover:bg-[#67e8f9]"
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
