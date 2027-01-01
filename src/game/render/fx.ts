/** particles, debris, shockwaves, impact bursts, beams, floating damage, trails, hit stop and screen shake (render only) */
import { BASES } from '../sim/data';
import { ARENA, BALL_R } from '../sim/physics';
import type { PartId, SimEvent, SimState, SlotId } from '../sim/types';
import { INK, circle, ink, poly, star } from './shapes';
import { TEXT } from './strings';

type C = CanvasRenderingContext2D;
export const MAX_PARTICLES = 240;
export const MAX_HITSTOP = 3;
/** floating numbers and words on screen at once */
export const MAX_TEXTS = 38;
/** smallest damage number in arena units: the arena is drawn at about 0.6, so this is 20 virtual px */
export const NUM_MIN = 34;
/** how long an ability icon pops, and how long it floats next to the player's ball */
export const POP_SEC = 0.35;
export const FLOAT_SEC = 0.55;
/** the order of the ability bar */
export const ABILITY_SLOTS: SlotId[] = ['base', 'wall', 'aura', 'weapon1', 'weapon2'];
export const DAMAGE_COLORS = { mine: '#ff7a8a', theirs: '#fff2a8', dot: '#b9ff6a', block: '#8fe3ff' } as const;
/** where a number may appear around the ball it belongs to (degrees, 0 = right, up is negative) */
const AROUND = [-20, -160, 5, 175, 28, 152, -48, -132, 55, 125, -90, 90];

/** damage as shown: whole numbers, one decimal below 1 so that no hit reads as 0 */
export const damageText = (amount: number): string => (amount >= 1 ? String(Math.round(amount)) : Math.max(0.1, amount).toFixed(1));

export interface AbilityFloat { slot: SlotId; part: PartId; life: number }

interface Particle { x: number; y: number; vx: number; vy: number; life: number; max: number; size: number; color: string; shape: 'spark' | 'chip' | 'dot'; rot: number }
interface Ring { x: number; y: number; r: number; life: number; max: number; color: string }
interface Burst { x: number; y: number; size: number; life: number; rot: number; color: string; word: string }
interface Text { x: number; y: number; life: number; max: number; value: string; color: string; size: number; damage: boolean }
interface Line { x: number; y: number; x2: number; y2: number; life: number; width: number; color: string; jagged: boolean }

export class Fx {
  particles: Particle[] = [];
  rings: Ring[] = [];
  bursts: Burst[] = [];
  texts: Text[] = [];
  lines: Line[] = [];
  trails: { x: number; y: number }[][] = [[], []];
  flash = [0, 0];
  squash = [0, 0];
  shake = 0;
  /** frames the sim is frozen for, never more than 3 */
  hitstop = 0;
  /** seconds of pop left per team and ability slot */
  pops: Record<SlotId, number>[] = [noPops(), noPops()];
  /** icons of the player's parts that just went off, one per slot */
  floats: AbilityFloat[] = [];
  lastProc: (PartId | null)[] = [null, null];

  reset(): void {
    this.particles = []; this.rings = []; this.bursts = []; this.texts = []; this.lines = [];
    this.trails = [[], []]; this.flash = [0, 0]; this.squash = [0, 0]; this.shake = 0; this.hitstop = 0;
    this.pops = [noPops(), noPops()]; this.floats = []; this.lastProc = [null, null];
  }

  private spray(x: number, y: number, n: number, speed: number, color: string, shape: Particle['shape'], size = 6): void {
    for (let i = 0; i < n && this.particles.length < MAX_PARTICLES; i++) {
      const a = Math.random() * Math.PI * 2, v = speed * (0.35 + Math.random() * 0.65), life = 0.25 + Math.random() * 0.4;
      this.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life, max: life, size: size * (0.6 + Math.random() * 0.7), color, shape, rot: a });
    }
  }

  private stop(frames: number): void {
    this.hitstop = Math.min(MAX_HITSTOP, Math.max(this.hitstop, frames));
  }

  /** at the cap a word makes room first; the newest text is always shown */
  private push(t: Text): void {
    if (this.texts.length >= MAX_TEXTS) {
      const word = this.texts.findIndex((o) => !o.damage);
      this.texts.splice(Math.max(0, word), 1);
    }
    this.texts.push(t);
  }

  number(x: number, y: number, value: string, color: string, size: number): void {
    this.push({ x: x + (Math.random() - 0.5) * 30, y: y - 34, life: 0.9, max: 0.9, value, color, size, damage: false });
  }

  /**
   * A damage number beside the ball that took it, never on top of a ball and, where there is room,
   * not on a number that just appeared. In a crowd it is drawn small and leaves quickly.
   */
  private hurt(s: SimState, x: number, y: number, amount: number, color: string, prefix = ''): void {
    const r = s.balls.find((b) => b.x === x && b.y === y)?.r ?? BALL_R;
    let size = Math.min(56, NUM_MIN + amount * 1.1);
    const fresh = this.texts.filter((t) => t.damage && t.max - t.life < 0.3);
    const spots = [0.7, 1.8].flatMap((out) => AROUND.map((deg) => {
      const a = (deg * Math.PI) / 180;
      return { x: x + Math.cos(a) * (r + size * out), y: y + Math.sin(a) * (r + size * out) };
    })).filter((p) => p.x >= size && p.x <= ARENA - size && p.y >= size / 2 && p.y <= ARENA - size / 2
      && s.balls.every((b) => b.hp <= 0 || Math.hypot(p.x - b.x, p.y - b.y) >= b.r + size * 0.5));
    const free = spots.find((p) => fresh.every((t) => Math.abs(t.x - p.x) >= (t.size + size) * 0.55 || Math.abs(t.y - p.y) >= (t.size + size) * 0.4));
    const crowded = !free;
    if (crowded) size = NUM_MIN;
    const at = free ?? spots[Math.floor(Math.random() * spots.length)] ?? { x, y: y > ARENA / 2 ? y - r - size : y + r + size };
    const life = crowded || amount < 3 ? 0.55 : 0.9;
    this.push({ x: at.x, y: at.y, life, max: life, value: prefix + damageText(amount), color, size, damage: true });
  }

  private ability(team: number, slot: SlotId, part: PartId): void {
    this.lastProc[team] = part;
    this.pops[team][slot] = POP_SEC;
    if (team !== 0) return;
    const f = this.floats.find((o) => o.slot === slot);
    // a part that keeps going off holds its icon up instead of stacking new ones
    if (f) { f.part = part; f.life = Math.max(f.life, FLOAT_SEC * 0.75); }
    else this.floats.push({ slot, part, life: FLOAT_SEC });
  }

  private line(x: number, y: number, x2: number, y2: number, width: number, color: string, jagged: boolean): void {
    if (this.lines.length < 24) this.lines.push({ x, y, x2, y2, life: 0.2, width, color, jagged });
  }

  consume(events: SimEvent[], s: SimState): void {
    for (const e of events) {
      const base = BASES[s.loadouts[e.team].base];
      const x2 = e.x2 ?? e.x, y2 = e.y2 ?? e.y;
      switch (e.type) {
        case 'collide': {
          const big = e.amount > 600;
          this.bursts.push({ x: e.x, y: e.y, size: Math.min(95, 34 + e.amount * 0.07), life: 0.22, rot: Math.random() * 3, color: '#ffd23f', word: big ? TEXT.fx.bigHit : '' });
          this.rings.push({ x: e.x, y: e.y, r: 70, life: 0.25, max: 0.25, color: '#ffffff' });
          this.spray(e.x, e.y, 12, 420, '#ffe27a', 'spark', 5);
          this.shake = Math.max(this.shake, Math.min(12, e.amount / 70));
          this.squash = [1, 1];
          this.stop(big ? 3 : 2);
          break;
        }
        case 'hit': {
          const victim = e.team === 0 ? 1 : 0;
          this.hurt(s, e.x, e.y, e.amount, victim === 0 ? DAMAGE_COLORS.mine : DAMAGE_COLORS.theirs);
          if (e.amount < 0.5) break;
          this.flash[victim] = 0.8;
          this.spray(e.x, e.y, Math.min(14, 4 + e.amount), 300, BASES[s.loadouts[victim].base].color, 'chip', 8);
          if (e.amount >= 12) { this.bursts.push({ x: e.x, y: e.y, size: 60, life: 0.18, rot: Math.random() * 3, color: '#ff8a3d', word: '' }); this.shake = Math.max(this.shake, 9); this.stop(3); }
          else if (e.amount >= 5) this.stop(1);
          break;
        }
        case 'dot': this.hurt(s, e.x, e.y, e.amount, DAMAGE_COLORS.dot); break;
        case 'proc': if (e.slot && e.part) this.ability(e.team, e.slot, e.part); break;
        case 'heal': if (e.amount >= 1) this.number(e.x, e.y - 14, `+${Math.round(e.amount)}`, '#ff8fc4', 22); break;
        case 'wall': this.spray(e.x, e.y, 5, 220, base.light, 'spark', 4); this.shake = Math.max(this.shake, 1.5); break;
        case 'explode':
          this.bursts.push({ x: e.x, y: e.y, size: e.amount * 0.85, life: 0.34, rot: Math.random(), color: '#ff5d3a', word: e.amount >= 100 ? TEXT.fx.blast : '' });
          this.rings.push({ x: e.x, y: e.y, r: e.amount, life: 0.4, max: 0.4, color: '#ffd23f' });
          this.spray(e.x, e.y, 22, 480, '#ff9a4d', 'chip', 10);
          this.spray(e.x, e.y, 10, 200, '#8a7ca8', 'dot', 13);
          this.shake = Math.max(this.shake, 12); this.stop(2);
          break;
        case 'pulse':
          this.rings.push({ x: e.x, y: e.y, r: e.amount + 40, life: 0.3, max: 0.3, color: e.color ?? '#7ef7ff' });
          for (let i = 0; i < 6; i++) {
            const a = (i * Math.PI) / 3 + Math.random() * 0.5;
            this.line(e.x, e.y, e.x + Math.cos(a) * (e.amount + 30), e.y + Math.sin(a) * (e.amount + 30), 4, e.color ?? '#c8fbff', true);
          }
          break;
        case 'beam': this.line(e.x, e.y, x2, y2, e.amount + 5, e.color ?? '#ff3df0', false); this.shake = Math.max(this.shake, 4); break;
        case 'arc': this.line(e.x, e.y, x2, y2, 5, '#f7ff5c', true); break;
        case 'yank': this.line(e.x, e.y, x2, y2, 4, '#ff5a5a', true); this.number(e.x, e.y, TEXT.fx.pull, '#ff9a9a', 22); break;
        case 'shot': this.spray(e.x, e.y, 5, 180, e.color ?? '#ffd23f', 'spark', 5); break;
        case 'zone': this.spray(e.x, e.y, 6, 140, e.color ?? '#e6e1f5', 'dot', 7); break;
        case 'slow': this.number(e.x, e.y, TEXT.fx.slow, '#e6e1f5', 22); break;
        case 'split': this.spray(e.x, e.y, 18, 300, '#d48bff', 'dot', 10); this.number(e.x, e.y, TEXT.fx.split, '#d48bff', 28); break;
        case 'shield': this.rings.push({ x: e.x, y: e.y, r: 80, life: 0.3, max: 0.3, color: '#7ab8ff' }); break;
        case 'block':
          this.spray(e.x, e.y, 6, 260, '#cfe4ff', 'spark', 5);
          // what the shield soaked; a reflected or swallowed shot carries no damage
          if (e.amount > 0) this.hurt(s, e.x, e.y, e.amount, DAMAGE_COLORS.block);
          break;
        case 'dash':
          if (e.amount) {
            this.bursts.push({ x: e.x, y: e.y, size: 100, life: 0.3, rot: 0.4, color: '#4de1ff', word: TEXT.fx.ram });
            this.shake = Math.max(this.shake, 14); this.stop(3);
          } else {
            this.rings.push({ x: e.x, y: e.y, r: 130, life: 0.35, max: 0.35, color: '#4de1ff' });
            this.line(e.x, e.y, x2, y2, 6, '#4de1ff', false);
            this.spray(e.x, e.y, 20, 460, '#8ff0ff', 'spark', 7);
            this.number(e.x, e.y - 40, TEXT.dash, '#4de1ff', 34);
          }
          break;
        case 'dodge': this.number(e.x, e.y, TEXT.fx.dodge, '#c9a8ff', 24); break;
        case 'boost': this.spray(e.x, e.y, 14, 380, '#ff9f1c', 'spark', 6); this.number(e.x, e.y, TEXT.fx.boost, '#ffb347', 22); break;
        case 'gold': this.spray(e.x, e.y, 8, 240, '#ffcf33', 'dot', 7); this.number(e.x, e.y, TEXT.fx.coin, '#ffe27a', 22); break;
        case 'charge': this.number(e.x, e.y - 30, TEXT.fx.charge((1 + e.amount).toFixed(1)), '#ffd23f', 26); this.shake = Math.max(this.shake, 8); break;
        case 'ko':
          this.bursts.push({ x: e.x, y: e.y, size: 130, life: 0.5, rot: 0.2, color: '#ffd23f', word: TEXT.fx.ko });
          this.spray(e.x, e.y, 40, 560, BASES[s.loadouts[e.team].base].color, 'chip', 13);
          this.shake = 16; this.stop(3);
          break;
        default: break;
      }
    }
  }

  trail(i: number, x: number, y: number): void {
    const t = this.trails[i];
    t.push({ x, y });
    if (t.length > 12) t.shift();
  }

  update(dt: number): void {
    for (const p of this.particles) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.93; p.vy = p.vy * 0.93 + (p.shape === 'chip' ? 14 : 0); p.rot += dt * 9; }
    this.particles = this.particles.filter((p) => p.life > 0);
    for (const list of [this.rings, this.bursts, this.texts, this.lines]) for (const x of list) x.life -= dt;
    this.rings = this.rings.filter((x) => x.life > 0);
    this.bursts = this.bursts.filter((x) => x.life > 0);
    this.lines = this.lines.filter((x) => x.life > 0);
    for (const t of this.texts) t.y -= 46 * dt;
    this.texts = this.texts.filter((x) => x.life > 0);
    for (const p of this.pops) for (const slot of ABILITY_SLOTS) p[slot] = Math.max(0, p[slot] - dt);
    for (const f of this.floats) f.life -= dt;
    this.floats = this.floats.filter((f) => f.life > 0);
    this.flash = this.flash.map((f) => Math.max(0, f - dt * 6));
    this.squash = this.squash.map((f) => Math.max(0, f - dt * 7));
    this.shake = Math.max(0, this.shake - dt * 45);
  }

  drawTrail(c: C, i: number, color: string, r: number): void {
    const t = this.trails[i];
    for (let k = 0; k < t.length - 1; k++) {
      const f = k / t.length;
      c.globalAlpha = f * 0.4;
      circle(c, t[k].x, t[k].y, r * (0.35 + f * 0.6));
      c.fillStyle = color; c.fill();
    }
    c.globalAlpha = 1;
  }

  draw(c: C): void {
    for (const r of this.rings) {
      const k = 1 - r.life / r.max;
      c.globalAlpha = 1 - k;
      circle(c, r.x, r.y, 10 + r.r * k);
      c.lineWidth = 12 * (1 - k) + 3; c.strokeStyle = INK; c.stroke();
      c.lineWidth = 9 * (1 - k) + 1; c.strokeStyle = r.color; c.stroke();
      // a second, thinner wave trailing inside
      circle(c, r.x, r.y, 6 + r.r * k * 0.68);
      c.lineWidth = 3 * (1 - k) + 0.5; c.strokeStyle = '#ffffff99'; c.stroke();
    }
    c.globalAlpha = 1;
    for (const l of this.lines) {
      c.beginPath(); c.moveTo(l.x, l.y);
      if (l.jagged) for (let k = 1; k < 5; k++) c.lineTo(l.x + (l.x2 - l.x) * (k / 5) + (Math.random() - 0.5) * 34, l.y + (l.y2 - l.y) * (k / 5) + (Math.random() - 0.5) * 34);
      c.lineTo(l.x2, l.y2);
      c.lineCap = 'round';
      c.lineWidth = l.width + 5; c.strokeStyle = INK; c.stroke();
      c.lineWidth = l.width; c.strokeStyle = l.color; c.stroke();
      c.lineWidth = Math.max(1, l.width * 0.3); c.strokeStyle = '#ffffff'; c.stroke();
    }
    for (const b of this.bursts) {
      const k = Math.min(1, b.life * 8);
      // heat bloom and thin streaks around the impact
      c.save();
      c.globalCompositeOperation = 'lighter';
      const bloom = c.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.size * 1.7);
      bloom.addColorStop(0, b.color + 'aa'); bloom.addColorStop(1, b.color + '00');
      c.globalAlpha = k;
      circle(c, b.x, b.y, b.size * 1.7); c.fillStyle = bloom; c.fill();
      c.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = b.rot * 2 + (i * Math.PI) / 4, from = b.size * (1.05 + (i % 2) * 0.2), to = from + b.size * (0.35 + (i % 3) * 0.18) * k;
        c.moveTo(b.x + Math.cos(a) * from, b.y + Math.sin(a) * from);
        c.lineTo(b.x + Math.cos(a) * to, b.y + Math.sin(a) * to);
      }
      c.lineWidth = 3; c.lineCap = 'round'; c.strokeStyle = '#fff2c0'; c.stroke();
      c.restore();
      star(c, b.x, b.y, 11, b.size * k, b.size * 0.5 * k, b.rot); ink(c, b.color, 5);
      star(c, b.x, b.y, 9, b.size * 0.6 * k, b.size * 0.3 * k, b.rot + 0.3); c.fillStyle = '#fff7d6'; c.fill();
      if (b.word) outlined(c, b.word, b.x, b.y - b.size * 0.55, Math.min(60, b.size * 0.55), '#ffffff');
    }
    for (const p of this.particles) {
      c.globalAlpha = Math.min(1, (p.life / p.max) * 2);
      if (p.shape === 'spark') {
        c.lineCap = 'round'; c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x - p.vx * 0.05, p.y - p.vy * 0.05);
        c.lineWidth = p.size; c.strokeStyle = p.color; c.stroke();
        // white-hot head
        c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x - p.vx * 0.016, p.y - p.vy * 0.016);
        c.lineWidth = p.size * 0.5; c.strokeStyle = '#ffffff'; c.stroke();
      } else if (p.shape === 'chip') {
        c.save(); c.translate(p.x, p.y); c.rotate(p.rot); poly(c, [p.size, 0, -p.size * 0.7, p.size * 0.6, -p.size * 0.5, -p.size * 0.7]); ink(c, p.color, 2.5); c.restore();
      } else { circle(c, p.x, p.y, p.size * (p.life / p.max)); ink(c, p.color, 2); }
    }
    c.globalAlpha = 1;
    for (const t of this.texts) {
      c.globalAlpha = Math.min(1, t.life * 3);
      outlined(c, t.value, t.x, t.y, t.size * (1 + Math.max(0, t.life - t.max + 0.15) * 2.5), t.color);
    }
    c.globalAlpha = 1;
  }
}

const noPops = (): Record<SlotId, number> => ({ base: 0, wall: 0, aura: 0, weapon1: 0, weapon2: 0 });

/**
 * UI type sizes in virtual px. `label` is the smallest used on any screen (15.7 css px in a 907x510
 * frame); below `display` the lettering is Arial Bold, which is much narrower and clearer than Arial Black.
 */
export const FONT = { label: 12, body: 13, display: 15 } as const;

const fontOf = (size: number): string => (size > FONT.display
  ? `900 ${size}px "Arial Black", system-ui, sans-serif`
  : `bold ${size}px Arial, system-ui, sans-serif`);

/** breaks a sentence into lines that fit `maxWidth` at `size` */
export function wrapText(c: C, text: string, size: number, maxWidth: number): string[] {
  c.font = fontOf(size);
  const lines: string[] = [];
  for (const word of text.split(' ')) {
    const last = lines.length - 1;
    const joined = `${lines[last]} ${word}`;
    if (last >= 0 && c.measureText(joined).width <= maxWidth) lines[last] = joined;
    else lines.push(word);
  }
  return lines;
}

/**
 * Thick-outlined comic lettering. Text wider than `maxWidth` gets a smaller size first (down to
 * `FONT.label`) and is only then squeezed sideways.
 */
export function outlined(c: C, text: string, x: number, y: number, size: number, color: string, maxWidth?: number, align: CanvasTextAlign = 'center'): void {
  c.font = fontOf(size);
  if (maxWidth !== undefined) {
    while (size > FONT.label && c.measureText(text).width > maxWidth) c.font = fontOf(size = Math.max(FONT.label, size - 1));
  }
  c.textAlign = align;
  c.textBaseline = 'middle';
  c.lineJoin = 'round';
  c.lineWidth = Math.max(3, size * 0.22);
  c.strokeStyle = INK;
  c.strokeText(text, x, y, maxWidth);
  c.fillStyle = color;
  c.fillText(text, x, y, maxWidth);
}
