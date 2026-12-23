// Lightweight Web Audio API synth for tactile arcade sound feedback

let audioCtx: AudioContext | null = null;
let muted = false;

try {
  muted = localStorage.getItem('obsidian_arcade_muted') === '1';
} catch {
  muted = false;
}

function getContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function isSoundMuted(): boolean {
  return muted;
}

export function setSoundMuted(next: boolean): void {
  muted = next;
  try {
    localStorage.setItem('obsidian_arcade_muted', next ? '1' : '0');
  } catch {
    // ignore
  }
}

export function playTone(
  frequency: number,
  duration = 0.08,
  type: OscillatorType = 'triangle',
  volume = 0.08,
  slideTo?: number
): void {
  if (muted) return;
  const ctx = getContext();
  if (!ctx) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(frequency, now);
  if (slideTo !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), now + duration);
  }
  gain.gain.setValueAtTime(volume, now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.01);
}

export function sfxHit(streak = 1): void {
  const base = 360 + Math.min(streak, 12) * 32;
  playTone(base, 0.09, 'triangle', 0.09, base * 1.45);
}

export function sfxSwap(): void {
  playTone(280, 0.055, 'sine', 0.06, 420);
}

export function sfxClear(combo = 1): void {
  const root = 440 + Math.min(combo, 8) * 40;
  playTone(root, 0.1, 'triangle', 0.08, root * 1.25);
  setTimeout(() => playTone(root * 1.5, 0.12, 'sine', 0.07), 55);
}

export function sfxDamage(): void {
  playTone(170, 0.22, 'sawtooth', 0.09, 65);
}

export function sfxWin(): void {
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((freq, idx) => {
    setTimeout(() => playTone(freq, 0.18, 'triangle', 0.075), idx * 75);
  });
}

export function sfxClick(): void {
  playTone(620, 0.035, 'sine', 0.04, 720);
}
