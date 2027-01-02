/** every sound is synthesised with Web Audio; no asset files */
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let noise: AudioBuffer | null = null;
let muted = false;
let volume = 0.6;
const last: Record<string, number> = {};

export function unlockAudio(): void {
  try {
    if (!ctx) {
      ctx = new AudioContext();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : volume;
      master.connect(ctx.destination);
      noise = ctx.createBuffer(1, ctx.sampleRate * 0.6, ctx.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') void ctx.resume();
  } catch { ctx = null; }
}

export function setMuted(m: boolean): void {
  muted = m;
  if (master) master.gain.value = m ? 0 : volume;
}

/** master volume 0..1; muting keeps it for later */
export function setVolume(v01: number): void {
  volume = Math.min(1, Math.max(0, v01));
  if (master) master.gain.value = muted ? 0 : volume;
}

function tone(type: OscillatorType, from: number, to: number, dur: number, vol: number, delay = 0): void {
  if (!ctx || !master) return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(from, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(master);
  o.start(t);
  o.stop(t + dur);
}

function hiss(freq: number, dur: number, vol: number, type: BiquadFilterType = 'bandpass'): void {
  if (!ctx || !master || !noise) return;
  const t = ctx.currentTime;
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noise;
  f.type = type;
  f.frequency.value = freq;
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  s.connect(f).connect(g).connect(master);
  s.start(t);
  s.stop(t + dur);
}

export type Sound = 'clang' | 'slash' | 'boom' | 'zap' | 'shot' | 'wall' | 'splat' | 'launch' | 'tap' | 'box' | 'win' | 'lose' | 'upgrade' | 'tick' | 'lock' | 'swap' | 'round' | 'roundWin' | 'roundLose' | 'matchWin' | 'matchLose' | 'cupAdvance' | 'trophy' | 'confetti' | 'cupOut' | 'rare' | 'epic' | 'wave' | 'gate' | 'fanfare' | 'coin';

/** cues asked for while not muted, by name: what the test hook reads */
export const cued: Partial<Record<Sound, number>> = {};
/** coins in a row climb in pitch */
let coinStep = 0;
let coinAt = 0;

export function play(name: Sound): void {
  if (muted) return;
  cued[name] = (cued[name] ?? 0) + 1;
  if (!ctx) return;
  const now = ctx.currentTime;
  // coins arrive in streams: 40 ms apart at least
  if (now - (last[name] ?? -1) < (name === 'tick' ? 0.03 : name === 'coin' ? 0.04 : 0.05)) return;
  last[name] = now;
  switch (name) {
    case 'coin': {
      coinStep = now - coinAt < 0.25 ? Math.min(14, coinStep + 1) : 0;
      coinAt = now;
      const f = 880 * Math.pow(1.06, coinStep);
      tone('square', f, f * 1.5, 0.045, 0.07);
      break;
    }
    case 'rare': [660, 990].forEach((f, i) => tone('square', f, f, 0.16, 0.18, i * 0.11)); break;
    case 'epic': [523, 659, 784, 1047, 1319].forEach((f, i) => tone('triangle', f, f, 0.22, 0.26, i * 0.08)); hiss(5200, 0.4, 0.14, 'highpass'); break;
    case 'wave': [392, 587].forEach((f, i) => tone('triangle', f, f, 0.14, 0.2, i * 0.08)); break;
    case 'gate': tone('sawtooth', 150, 90, 0.3, 0.14); tone('square', 310, 300, 0.12, 0.08, 0.16); break;
    case 'fanfare': [523, 523, 523, 659, 784, 659, 1047].forEach((f, i) => tone('square', f, f, 0.2, 0.14, i * 0.12)); [523, 659, 784].forEach((f) => tone('triangle', f, f, 0.9, 0.18, 0.86)); break;
    case 'clang': tone('square', 520, 180, 0.16, 0.22); tone('triangle', 1330, 900, 0.22, 0.18); hiss(2500, 0.08, 0.3); break;
    case 'slash': hiss(4200, 0.12, 0.35); tone('sawtooth', 900, 300, 0.09, 0.1); break;
    case 'boom': hiss(420, 0.5, 0.8, 'lowpass'); tone('sine', 150, 35, 0.4, 0.6); break;
    case 'zap': tone('sawtooth', 1800, 220, 0.18, 0.18); hiss(3200, 0.15, 0.2, 'highpass'); break;
    case 'shot': tone('square', 700, 200, 0.09, 0.14); break;
    case 'wall': tone('sine', 220, 90, 0.08, 0.2); break;
    case 'splat': tone('sine', 340, 70, 0.2, 0.25); hiss(900, 0.14, 0.2); break;
    case 'launch': tone('sawtooth', 160, 760, 0.25, 0.18); hiss(1800, 0.25, 0.2); break;
    case 'tap': tone('triangle', 660, 880, 0.07, 0.2); break;
    case 'tick': tone('square', 1500, 1100, 0.03, 0.1); break;
    case 'lock': tone('square', 330, 160, 0.14, 0.28); tone('triangle', 1047, 1047, 0.25, 0.3, 0.05); hiss(3000, 0.1, 0.3); break;
    case 'box': [392, 523, 659, 988].forEach((f, i) => tone('triangle', f, f, 0.18, 0.25, i * 0.08)); break;
    case 'upgrade': [523, 784, 1047].forEach((f, i) => tone('square', f, f, 0.12, 0.14, i * 0.07)); break;
    case 'win': [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone('triangle', f, f, 0.2, 0.3, i * 0.11)); break;
    case 'lose': [392, 330, 262].forEach((f, i) => tone('triangle', f, f * 0.94, 0.3, 0.25, i * 0.16)); break;
    // a part clicking into the forge, the anvil calling the next round, and how a round or a match went
    case 'swap': tone('square', 240, 480, 0.07, 0.18); tone('triangle', 960, 1440, 0.09, 0.16, 0.04); hiss(3600, 0.05, 0.18); break;
    case 'round': tone('triangle', 784, 770, 0.28, 0.24); tone('square', 196, 180, 0.18, 0.16); hiss(2800, 0.06, 0.2); break;
    case 'roundWin': [659, 988].forEach((f, i) => tone('square', f, f, 0.12, 0.15, i * 0.09)); break;
    case 'roundLose': [330, 247].forEach((f, i) => tone('triangle', f, f * 0.95, 0.18, 0.22, i * 0.1)); break;
    case 'matchWin': [523, 659, 784, 1047].forEach((f, i) => tone('triangle', f, f, 0.22, 0.3, i * 0.1)); [1047, 1319, 1568].forEach((f) => tone('square', f, f, 0.45, 0.07, 0.45)); hiss(5200, 0.4, 0.14, 'highpass'); break;
    case 'cupAdvance': tone('sawtooth', 220, 880, 0.6, 0.12); [784, 988, 1319].forEach((f, i) => tone('triangle', f, f, 0.18, 0.2, 0.5 + i * 0.07)); break;
    case 'trophy': [392, 523, 659, 784, 1047].forEach((f, i) => tone('square', f, f, 0.3, 0.12, i * 0.12)); [523, 659, 784].forEach((f) => tone('triangle', f, f, 0.9, 0.18, 0.65)); break;
    case 'confetti': [0, 0.1, 0.22, 0.31, 0.45, 0.6].forEach((d, i) => tone('triangle', 1600 + i * 230, 2400 + i * 180, 0.07, 0.1, d)); hiss(6000, 0.5, 0.18, 'highpass'); break;
    case 'cupOut': [330, 277, 220].forEach((f, i) => tone('sawtooth', f, f * 0.9, 0.4, 0.1, i * 0.22)); tone('sine', 82, 45, 0.9, 0.3, 0.55); break;
    case 'matchLose': [392, 311, 262, 196].forEach((f, i) => tone('triangle', f, f * 0.92, 0.34, 0.25, i * 0.18)); tone('sine', 98, 55, 0.7, 0.3, 0.5); break;
  }
}
