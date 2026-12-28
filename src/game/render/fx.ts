/** particles, debris, shockwaves, impact bursts, floating damage, trails, hit stop and screen shake (render only) */
import { BASES } from '../sim/data';
import { BOMB_R, SHOCK_R } from '../sim/physics';
import type { SimEvent, SimState } from '../sim/types';
import { INK, circle, ink, poly, star } from './balls';

type C = CanvasRenderingContext2D;
export const MAX_PARTICLES = 240;
export const MAX_HITSTOP = 3;

interface Particle { x: number; y: number; vx: number; vy: number; life: number; max: number; size: number; color: string; shape: 'spark' | 'chip' | 'dot'; rot: number }
interface Ring { x: number; y: number; r: number; life: number; max: number; color: string }
interface Burst { x: number; y: number; size: number; life: number; rot: number; color: string; word: string }
interface Text { x: number; y: number; life: number; value: string; color: string; size: number }

export class Fx {
  particles: Particle[] = [];
  rings: Ring[] = [];
  bursts: Burst[] = [];
  texts: Text[] = [];
  bolts: { x: number; y: number; life: number }[] = [];
  trails: { x: number; y: number }[][] = [[], []];
  flash = [0, 0];
  squash = [0, 0];
  shake = 0;
  /** frames the sim is frozen for, never more than 3 */
  hitstop = 0;

  reset(): void {
    this.particles = []; this.rings = []; this.bursts = []; this.texts = []; this.bolts = [];
    this.trails = [[], []]; this.flash = [0, 0]; this.squash = [0, 0]; this.shake = 0; this.hitstop = 0;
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

  number(x: number, y: number, value: string, color: string, size: number): void {
    if (this.texts.length > 30) this.texts.shift();
    this.texts.push({ x: x + (Math.random() - 0.5) * 30, y: y - 34, life: 0.9, value, color, size });
  }

  consume(events: SimEvent[], s: SimState): void {
    for (const e of events) {
      const base = BASES[s.loadouts[e.team].base];
      switch (e.type) {
        case 'collide': {
          const big = e.amount > 500;
          this.bursts.push({ x: e.x, y: e.y, size: Math.min(95, 34 + e.amount * 0.08), life: 0.22, rot: Math.random() * 3, color: '#ffd23f', word: big ? '쾅!' : '' });
          this.rings.push({ x: e.x, y: e.y, r: 70, life: 0.25, max: 0.25, color: '#ffffff' });
          this.spray(e.x, e.y, 12, 420, '#ffe27a', 'spark', 5);
          this.shake = Math.max(this.shake, Math.min(12, e.amount / 60));
          this.squash = [1, 1];
          this.stop(big ? 3 : 2);
          break;
        }
        case 'hit': {
          const victim = e.team === 0 ? 1 : 0;
          if (e.amount < 0.5) break;
          this.flash[victim] = 0.8;
          this.number(e.x, e.y, String(Math.round(e.amount)), victim === 0 ? '#ff7a8a' : '#fff2a8', Math.min(48, 24 + e.amount * 1.1));
          this.spray(e.x, e.y, Math.min(14, 4 + e.amount), 300, BASES[s.loadouts[victim].base].color, 'chip', 8);
          if (e.amount >= 12) { this.bursts.push({ x: e.x, y: e.y, size: 60, life: 0.18, rot: Math.random() * 3, color: '#ff8a3d', word: '' }); this.shake = Math.max(this.shake, 9); this.stop(3); }
          else if (e.amount >= 5) this.stop(1);
          break;
        }
        case 'dot': this.number(e.x, e.y, String(Math.max(1, Math.round(e.amount))), '#b9ff6a', 22); break;
        case 'heal': if (e.amount >= 1) this.number(e.x, e.y - 14, `+${Math.round(e.amount)}`, '#ff8fc4', 22); break;
        case 'wall': this.spray(e.x, e.y, 5, 220, base.light, 'spark', 4); this.shake = Math.max(this.shake, 1.5); break;
        case 'explode':
          this.bursts.push({ x: e.x, y: e.y, size: BOMB_R * 0.9, life: 0.34, rot: Math.random(), color: '#ff5d3a', word: '펑!' });
          this.rings.push({ x: e.x, y: e.y, r: BOMB_R, life: 0.4, max: 0.4, color: '#ffd23f' });
          this.spray(e.x, e.y, 30, 520, '#ff9a4d', 'chip', 11);
          this.spray(e.x, e.y, 14, 200, '#8a7ca8', 'dot', 15);
          this.shake = 14; this.stop(3);
          break;
        case 'pulse':
          this.rings.push({ x: e.x, y: e.y, r: SHOCK_R + 40, life: 0.3, max: 0.3, color: '#7ef7ff' });
          this.bolts.push({ x: e.x, y: e.y, life: 0.2 });
          break;
        case 'shot': this.spray(e.x, e.y, 5, 180, '#ffd23f', 'spark', 5); break;
        case 'shards': this.spray(e.x, e.y, 8, 260, '#bff3ff', 'chip', 7); break;
        case 'zone': this.spray(e.x, e.y, 6, 140, '#e6e1f5', 'dot', 7); break;
        case 'web': this.number(e.x, e.y, '감속!', '#e6e1f5', 22); break;
        case 'split': this.spray(e.x, e.y, 18, 300, '#d48bff', 'dot', 10); this.number(e.x, e.y, '분열!', '#d48bff', 28); break;
        case 'charge': this.number(e.x, e.y - 30, `차지 x${(1 + e.amount).toFixed(1)}`, '#ffd23f', 26); this.shake = Math.max(this.shake, 8); break;
        case 'ko':
          this.bursts.push({ x: e.x, y: e.y, size: 130, life: 0.5, rot: 0.2, color: '#ffd23f', word: 'K.O!' });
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
    for (const list of [this.rings, this.bursts, this.texts, this.bolts]) for (const x of list) x.life -= dt;
    this.rings = this.rings.filter((x) => x.life > 0);
    this.bursts = this.bursts.filter((x) => x.life > 0);
    this.bolts = this.bolts.filter((x) => x.life > 0);
    for (const t of this.texts) t.y -= 46 * dt;
    this.texts = this.texts.filter((x) => x.life > 0);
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
    }
    c.globalAlpha = 1;
    for (const b of this.bolts) {
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3 + b.life * 20;
        c.beginPath(); c.moveTo(b.x, b.y);
        for (let k = 1; k <= 4; k++) {
          const d = (SHOCK_R + 30) * (k / 4), j = (Math.random() - 0.5) * 0.45;
          c.lineTo(b.x + Math.cos(a + j) * d, b.y + Math.sin(a + j) * d);
        }
        c.lineWidth = 9; c.strokeStyle = INK; c.stroke(); c.lineWidth = 4; c.strokeStyle = '#c8fbff'; c.stroke();
      }
    }
    for (const b of this.bursts) {
      const k = Math.min(1, b.life * 8);
      star(c, b.x, b.y, 11, b.size * k, b.size * 0.5 * k, b.rot); ink(c, b.color, 5);
      star(c, b.x, b.y, 9, b.size * 0.6 * k, b.size * 0.3 * k, b.rot + 0.3); c.fillStyle = '#fff7d6'; c.fill();
      if (b.word) outlined(c, b.word, b.x, b.y - b.size * 0.55, Math.min(60, b.size * 0.55), '#ffffff');
    }
    for (const p of this.particles) {
      c.globalAlpha = Math.min(1, (p.life / p.max) * 2);
      if (p.shape === 'spark') {
        c.lineCap = 'round'; c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x - p.vx * 0.05, p.y - p.vy * 0.05);
        c.lineWidth = p.size; c.strokeStyle = p.color; c.stroke();
      } else if (p.shape === 'chip') {
        c.save(); c.translate(p.x, p.y); c.rotate(p.rot); poly(c, [p.size, 0, -p.size * 0.7, p.size * 0.6, -p.size * 0.5, -p.size * 0.7]); ink(c, p.color, 2.5); c.restore();
      } else { circle(c, p.x, p.y, p.size * (p.life / p.max)); ink(c, p.color, 2); }
    }
    c.globalAlpha = 1;
    for (const t of this.texts) {
      c.globalAlpha = Math.min(1, t.life * 3);
      outlined(c, t.value, t.x, t.y, t.size * (1 + Math.max(0, t.life - 0.75) * 2.5), t.color);
    }
    c.globalAlpha = 1;
  }
}

/** thick-outlined comic lettering */
export function outlined(c: C, text: string, x: number, y: number, size: number, color: string, maxWidth?: number, align: CanvasTextAlign = 'center'): void {
  c.font = `900 ${size}px "Arial Black", "Noto Sans KR", "Malgun Gothic", system-ui, sans-serif`;
  c.textAlign = align;
  c.textBaseline = 'middle';
  c.lineJoin = 'round';
  c.lineWidth = Math.max(3, size * 0.22);
  c.strokeStyle = INK;
  c.strokeText(text, x, y, maxWidth);
  c.fillStyle = color;
  c.fillText(text, x, y, maxWidth);
}
