import { useEffect, useRef, useState, useCallback } from 'react';
import { Volume2, VolumeX, Pause, Play, RotateCcw } from 'lucide-react';
import { isSoundMuted, setSoundMuted, sfxDamage, sfxHit, sfxWin } from '../lib/audio';
import type { GameBridgeMessage } from '../types/portal';

interface Props {
  onBridgeEvent: (msg: GameBridgeMessage) => void;
}

type Phase = 'TITLE_MENU' | 'PLAYING' | 'PAUSED' | 'GAME_OVER';

interface TargetNode {
  id: number;
  x: number;
  y: number;
  radius: number;
  life: number;
  maxLife: number;
  decoy: boolean;
  scale: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

interface Shockwave {
  x: number;
  y: number;
  r: number;
  maxR: number;
  life: number;
  color: string;
}

const WIN_SCORE = 1800;

export default function PulseReflexGame({ onBridgeEvent }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [phase, setPhase] = useState<Phase>('TITLE_MENU');
  const [muted, setMuted] = useState(isSoundMuted());
  const [hud, setHud] = useState({ score: 0, streak: 0, lives: 3, timeLeft: 45 });

  const stateRef = useRef({
    phase: 'TITLE_MENU' as Phase,
    score: 0,
    streak: 0,
    bestStreak: 0,
    lives: 3,
    timeLeft: 45,
    spawnTimer: 0.35,
    nextId: 1,
    hitstop: 0,
    shake: 0,
    flash: 0,
    nodes: [] as TargetNode[],
    particles: [] as Particle[],
    waves: [] as Shockwave[],
    width: 800,
    height: 450,
  });

  const emitHud = useCallback(() => {
    const s = stateRef.current;
    setHud({
      score: s.score,
      streak: s.streak,
      lives: s.lives,
      timeLeft: Math.ceil(Math.max(0, s.timeLeft)),
    });
  }, []);

  const endGame = useCallback(
    (won: boolean) => {
      const s = stateRef.current;
      if (s.phase === 'GAME_OVER') return;
      s.phase = 'GAME_OVER';
      setPhase('GAME_OVER');
      if (won) sfxWin();
      else sfxDamage();
      emitHud();
      onBridgeEvent({ type: 'WIN_RESULT', won, score: s.score, streak: s.bestStreak });
      onBridgeEvent({ type: 'GAME_OVER', won, score: s.score, streak: s.bestStreak });
    },
    [emitHud, onBridgeEvent]
  );

  const startGame = useCallback(() => {
    const s = stateRef.current;
    s.phase = 'PLAYING';
    s.score = 0;
    s.streak = 0;
    s.bestStreak = 0;
    s.lives = 3;
    s.timeLeft = 45;
    s.spawnTimer = 0.25;
    s.nodes = [];
    s.particles = [];
    s.waves = [];
    s.shake = 0;
    s.flash = 0;
    s.hitstop = 0;
    setPhase('PLAYING');
    emitHud();
  }, [emitHud]);

  const togglePause = useCallback(() => {
    const s = stateRef.current;
    if (s.phase === 'PLAYING') {
      s.phase = 'PAUSED';
      setPhase('PAUSED');
    } else if (s.phase === 'PAUSED') {
      s.phase = 'PLAYING';
      setPhase('PLAYING');
    }
  }, []);

  const spawnBurst = (x: number, y: number, color: string, count = 16) => {
    const s = stateRef.current;
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const speed = 90 + Math.random() * 190;
      s.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0.45 + Math.random() * 0.25,
        maxLife: 0.65,
        color,
        size: 2.5 + Math.random() * 3,
      });
    }
    s.waves.push({ x, y, r: 12, maxR: 78, life: 0.35, color });
  };

  const handlePointerDown = (clientX: number, clientY: number) => {
    const s = stateRef.current;
    const canvas = canvasRef.current;
    if (!canvas || s.phase !== 'PLAYING') return;
    const rect = canvas.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * s.width;
    const y = ((clientY - rect.top) / rect.height) * s.height;

    let hitIdx = -1;
    let bestDist = Infinity;
    for (let i = 0; i < s.nodes.length; i++) {
      const n = s.nodes[i];
      const d = Math.hypot(x - n.x, y - n.y);
      if (d <= n.radius + 14 && d < bestDist) {
        bestDist = d;
        hitIdx = i;
      }
    }

    if (hitIdx >= 0) {
      const node = s.nodes[hitIdx];
      s.nodes.splice(hitIdx, 1);
      if (node.decoy) {
        s.lives = Math.max(0, s.lives - 1);
        s.streak = 0;
        s.shake = 10;
        s.flash = 0.25;
        sfxDamage();
        spawnBurst(node.x, node.y, '#f59e0b', 18);
        if (s.lives <= 0) {
          endGame(s.score >= WIN_SCORE);
          return;
        }
      } else {
        s.streak += 1;
        s.bestStreak = Math.max(s.bestStreak, s.streak);
        const mult = Math.min(6, 1 + Math.floor(s.streak / 4));
        const timingBonus = Math.round((node.life / node.maxLife) * 60);
        s.score += (100 + timingBonus) * mult;
        s.shake = Math.min(6, 2 + mult * 0.6);
        if (s.streak % 5 === 0) s.hitstop = 0.035;
        sfxHit(s.streak);
        spawnBurst(node.x, node.y, mult >= 3 ? '#a3e635' : '#22d3ee', 16);
        onBridgeEvent({ type: 'SCORE_UPDATE', score: s.score, streak: s.bestStreak });
      }
      emitHud();
    } else {
      // slight miss feedback
      s.streak = 0;
      s.shake = 3;
      spawnBurst(x, y, '#475569', 6);
      emitHud();
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape' && (stateRef.current.phase === 'PLAYING' || stateRef.current.phase === 'PAUSED')) {
        togglePause();
      } else if ((e.code === 'Enter' || e.code === 'Space') && stateRef.current.phase === 'TITLE_MENU') {
        e.preventDefault();
        startGame();
      }
    };
    const onBlur = () => {
      if (stateRef.current.phase === 'PLAYING') {
        stateRef.current.phase = 'PAUSED';
        setPhase('PAUSED');
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('blur', onBlur);
    };
  }, [startGame, togglePause]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastTime = performance.now();
    let hudTimer = 0;
    let ambientAngle = 0;

    const drawHex = (x: number, y: number, r: number) => {
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i - Math.PI / 6;
        const px = x + Math.cos(a) * r;
        const py = y + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
    };

    const tick = (now: number) => {
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const dt = Math.min(rawDt, 0.05);
      const s = stateRef.current;
      ambientAngle += dt * 0.45;

      // Sync crisp DPR canvas size
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const displayW = canvas.clientWidth || 800;
      const displayH = canvas.clientHeight || 450;
      if (canvas.width !== Math.round(displayW * dpr) || canvas.height !== Math.round(displayH * dpr)) {
        canvas.width = Math.round(displayW * dpr);
        canvas.height = Math.round(displayH * dpr);
      }
      s.width = displayW;
      s.height = displayH;

      ctx.save();
      ctx.scale(dpr, dpr);

      if (s.phase === 'PLAYING') {
        if (s.hitstop > 0) {
          s.hitstop = Math.max(0, s.hitstop - dt);
        } else {
          s.timeLeft -= dt;
          if (s.timeLeft <= 0) {
            s.timeLeft = 0;
            endGame(s.score >= WIN_SCORE);
          }

          s.spawnTimer -= dt;
          const elapsed = 45 - s.timeLeft;
          const difficulty = Math.min(1, elapsed / 40);
          if (s.spawnTimer <= 0 && s.nodes.length < 6) {
            const decoy = Math.random() < 0.14 + difficulty * 0.12 && elapsed > 4;
            const radius = 32 - difficulty * 7;
            const marginX = radius + 44;
            const marginY = radius + 64;
            let x = marginX + Math.random() * Math.max(40, s.width - marginX * 2);
            let y = marginY + Math.random() * Math.max(40, s.height - marginY * 1.6);
            // Keep nodes spaced cleanly
            for (let tries = 0; tries < 6; tries++) {
              const overlap = s.nodes.some((n) => Math.hypot(n.x - x, n.y - y) < n.radius + radius + 24);
              if (!overlap) break;
              x = marginX + Math.random() * Math.max(40, s.width - marginX * 2);
              y = marginY + Math.random() * Math.max(40, s.height - marginY * 1.6);
            }
            const maxLife = decoy ? 2.1 : 2.35 - difficulty * 0.9;
            s.nodes.push({
              id: s.nextId++,
              x,
              y,
              radius,
              life: maxLife,
              maxLife,
              decoy,
              scale: 0.2,
            });
            s.spawnTimer = Math.max(0.38, 0.98 - difficulty * 0.52);
          }

          for (let i = s.nodes.length - 1; i >= 0; i--) {
            const n = s.nodes[i];
            n.life -= dt;
            n.scale = Math.min(1, n.scale + dt * 7);
            if (n.life <= 0) {
              s.nodes.splice(i, 1);
              if (!n.decoy) {
                s.lives = Math.max(0, s.lives - 1);
                s.streak = 0;
                s.shake = 7;
                s.flash = 0.2;
                sfxDamage();
                if (s.lives <= 0) {
                  endGame(s.score >= WIN_SCORE);
                }
              }
            }
          }
        }

        hudTimer += dt;
        if (hudTimer >= 0.1) {
          hudTimer = 0;
          emitHud();
        }
      }

      // Update particles & waves
      for (let i = s.particles.length - 1; i >= 0; i--) {
        const p = s.particles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.94;
        p.vy *= 0.94;
        p.life -= dt;
        if (p.life <= 0) s.particles.splice(i, 1);
      }
      for (let i = s.waves.length - 1; i >= 0; i--) {
        const w = s.waves[i];
        w.life -= dt;
        w.r += (w.maxR - w.r) * dt * 11;
        if (w.life <= 0) s.waves.splice(i, 1);
      }

      s.shake = Math.max(0, s.shake - dt * 28);
      s.flash = Math.max(0, s.flash - dt * 1.4);

      // Camera shake offset
      if (s.shake > 0.2) {
        ctx.translate((Math.random() - 0.5) * s.shake, (Math.random() - 0.5) * s.shake);
      }

      // Obsidian arena background
      ctx.fillStyle = '#070a10';
      ctx.fillRect(0, 0, s.width, s.height);

      // Subtle perspective dot grid
      ctx.fillStyle = 'rgba(148, 163, 184, 0.12)';
      const step = 44;
      for (let gx = 22; gx < s.width; gx += step) {
        for (let gy = 22; gy < s.height; gy += step) {
          ctx.fillRect(gx, gy, 1.5, 1.5);
        }
      }

      // Ambient center rings
      const cx = s.width / 2;
      const cy = s.height / 2;
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.08)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, Math.min(s.width, s.height) * 0.34, 0, Math.PI * 2);
      ctx.stroke();

      if (s.phase === 'TITLE_MENU') {
        for (let i = 0; i < 4; i++) {
          const a = ambientAngle + (i * Math.PI) / 2;
          const nx = cx + Math.cos(a) * Math.min(s.width * 0.28, 170);
          const ny = cy + Math.sin(a * 1.2) * Math.min(s.height * 0.2, 80);
          drawHex(nx, ny, 24);
          ctx.fillStyle = 'rgba(14, 18, 24, 0.9)';
          ctx.fill();
          ctx.strokeStyle = i % 2 === 0 ? 'rgba(163, 230, 53, 0.45)' : 'rgba(34, 211, 238, 0.45)';
          ctx.lineWidth = 2;
          ctx.stroke();
        }
      }

      // Shockwaves
      for (const w of s.waves) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, w.life / 0.35);
        ctx.strokeStyle = w.color;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(w.x, w.y, w.r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Active hex targets
      for (const n of s.nodes) {
        const ratio = Math.max(0, n.life / n.maxLife);
        const r = n.radius * n.scale;
        const primary = n.decoy ? '#f59e0b' : ratio > 0.45 ? '#a3e635' : '#22d3ee';

        // Outer decay ring
        ctx.beginPath();
        ctx.arc(n.x, n.y, r + 9, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
        ctx.strokeStyle = primary;
        ctx.lineWidth = 3;
        ctx.stroke();

        // Hex body
        drawHex(n.x, n.y, r);
        ctx.fillStyle = n.decoy ? '#2a1c06' : '#0f1722';
        ctx.fill();
        ctx.strokeStyle = primary;
        ctx.lineWidth = 2;
        ctx.stroke();

        // Inner core mark
        ctx.fillStyle = primary;
        ctx.font = '700 13px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(n.decoy ? '×' : '+', n.x, n.y + 0.5);
      }

      // Particles
      for (const p of s.particles) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      if (s.flash > 0) {
        ctx.fillStyle = `rgba(245, 158, 11, ${s.flash * 0.35})`;
        ctx.fillRect(0, 0, s.width, s.height);
      }

      ctx.restore();
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [emitHud, endGame]);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    setSoundMuted(next);
  };

  return (
    <div className="relative w-full aspect-[16/9] min-h-[340px] max-h-[560px] bg-[#070a10] rounded-xl overflow-hidden select-none border border-white/10">
      <canvas
        ref={canvasRef}
        onPointerDown={(e) => handlePointerDown(e.clientX, e.clientY)}
        className="w-full h-full block cursor-crosshair touch-none"
      />

      {/* Minimal perimeter HUD (zero backdrop blur, >=85% unobstructed) */}
      {phase !== 'TITLE_MENU' && (
        <div className="pointer-events-none absolute top-3 left-4 right-4 flex items-center justify-between text-xs font-mono tabular-nums text-slate-200">
          <div className="flex items-center gap-4">
            <span>SCORE <strong className="text-[#a3e635] text-sm">{hud.score.toLocaleString()}</strong></span>
            <span>STREAK <strong className="text-[#22d3ee] text-sm">×{hud.streak}</strong></span>
            <span>TIME <strong className="text-white text-sm">{hud.timeLeft}s</strong></span>
          </div>
          <div className="flex items-center gap-3 pointer-events-auto">
            <span className="text-slate-300">LIVES {hud.lives}/3</span>
            <button
              type="button"
              onClick={togglePause}
              aria-label={phase === 'PAUSED' ? 'Resume game' : 'Pause game'}
              className="p-2 rounded-lg bg-[#0e1218]/90 border border-white/10 hover:border-white/25 text-white"
            >
              {phase === 'PAUSED' ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={toggleMute}
              aria-label={muted ? 'Unmute audio' : 'Mute audio'}
              className="p-2 rounded-lg bg-[#0e1218]/90 border border-white/10 hover:border-white/25 text-white"
            >
              {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
      )}

      {/* Title Screen */}
      {phase === 'TITLE_MENU' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-[#070a10]/55">
          <svg width="56" height="56" viewBox="0 0 56 56" className="mb-3" aria-hidden="true">
            <polygon points="28,4 50,16 50,40 28,52 6,40 6,16" fill="#0e1218" stroke="#a3e635" strokeWidth="2.5" />
            <polygon points="28,14 40,21 40,35 28,42 16,35 16,21" fill="none" stroke="#22d3ee" strokeWidth="2" />
            <circle cx="28" cy="28" r="4" fill="#a3e635" />
          </svg>
          <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white">Pulse Reflex</h2>
          <p className="mt-2 max-w-md text-sm text-slate-300">
            Strike lime and cyan nodes before their ring expires. Skip amber decoys. Target {WIN_SCORE.toLocaleString()} pts to win.
          </p>
          <button
            type="button"
            onClick={startGame}
            className="mt-5 px-7 py-3 rounded-lg bg-[#a3e635] text-[#07090d] font-semibold text-sm hover:bg-[#bef264] transition-colors active:scale-[0.98]"
          >
            Start Game
          </button>
          <p className="mt-3 text-xs text-slate-400">Click or Tap Nodes · Avoid × Decoys · Esc Pause</p>
        </div>
      )}

      {/* Pause Modal */}
      {phase === 'PAUSED' && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#07090d]/75 p-4">
          <div className="rounded-xl bg-[#0e1218] border border-white/10 p-6 text-center space-y-4 w-full max-w-xs">
            <h3 className="font-display text-xl font-semibold text-white">Paused</h3>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={togglePause}
                className="w-full py-2.5 rounded-lg bg-[#a3e635] text-[#07090d] font-semibold text-sm"
              >
                Resume
              </button>
              <button
                type="button"
                onClick={startGame}
                className="w-full py-2.5 rounded-lg border border-white/15 text-slate-200 text-sm hover:bg-white/5"
              >
                Restart
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Game Over Modal */}
      {phase === 'GAME_OVER' && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#07090d]/82 p-4">
          <div className="rounded-xl bg-[#0e1218] border border-white/10 p-6 text-center space-y-4 w-full max-w-sm">
            <p className="text-xs font-mono uppercase tracking-wider text-slate-400">
              {hud.score >= WIN_SCORE ? 'Target Cleared · Victory' : 'Round Complete'}
            </p>
            <div className="font-display text-4xl font-bold tabular-nums text-white">
              {hud.score.toLocaleString()}
            </div>
            <p className="text-sm text-slate-300 tabular-nums">
              Best Streak {stateRef.current.bestStreak} · Goal {WIN_SCORE.toLocaleString()}
            </p>
            <button
              type="button"
              onClick={startGame}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-lg bg-[#a3e635] text-[#07090d] font-semibold text-sm hover:bg-[#bef264]"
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
