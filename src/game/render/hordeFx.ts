/** horde effects, render only: every particle, number, ring and beam lives in a pool made once */
import type { HordeRun } from '../sim/horde';

export const HORDE_PARTICLES = 120;
const NUMBERS = 18;
const RINGS = 10;
const BEAMS = 10;

export interface P { life: number; x: number; y: number; vx: number; vy: number; size: number; color: string }
export interface N { life: number; x: number; y: number; value: number }
export interface R { life: number; x: number; y: number; r: number; color: string; fill: boolean }
export interface B { life: number; x: number; y: number; x2: number; y2: number; width: number; color: string; jagged: boolean }

const pool = <T>(n: number, make: () => T): T[] => Array.from({ length: n }, make);

export class HordeFx {
  particles = pool<P>(HORDE_PARTICLES, () => ({ life: 0, x: 0, y: 0, vx: 0, vy: 0, size: 0, color: '' }));
  numbers = pool<N>(NUMBERS, () => ({ life: 0, x: 0, y: 0, value: 0 }));
  rings = pool<R>(RINGS, () => ({ life: 0, x: 0, y: 0, r: 0, color: '', fill: false }));
  beams = pool<B>(BEAMS, () => ({ life: 0, x: 0, y: 0, x2: 0, y2: 0, width: 0, color: '', jagged: false }));
  private nextP = 0;
  private nextN = 0;
  private nextR = 0;
  private nextB = 0;
  private hits = 0;
  /** seconds left of the gate warning */
  warn = 0;
  /** the big word after an upgrade: tier 1 RARE, 2 EPIC */
  tier = 0;
  tierSlot = 0;
  tierT = 0;
  /** the line over the arena: wave milestone, boss, tech */
  banner: 'wave' | 'boss' | 'tech' | 'clear' = 'wave';
  bannerT = 0;
  /** the kill count of the clear banner */
  reached = 0;
  hurt = 0;

  reset(): void {
    for (const list of [this.particles, this.numbers, this.rings, this.beams]) for (const x of list) x.life = 0;
    this.warn = 2; this.tierT = this.bannerT = this.hurt = 0; this.tier = 0;
  }

  private spray(x: number, y: number, n: number, speed: number, color: string, size: number): void {
    for (let i = 0; i < n; i++) {
      // the oldest spark gives way
      const p = this.particles[this.nextP++ % HORDE_PARTICLES];
      const a = Math.random() * Math.PI * 2, v = speed * (0.4 + Math.random() * 0.6);
      p.life = 0.25 + Math.random() * 0.25;
      p.x = x; p.y = y; p.vx = Math.cos(a) * v; p.vy = Math.sin(a) * v; p.size = size * (0.6 + Math.random() * 0.6); p.color = color;
    }
  }

  private ring(x: number, y: number, r: number, color: string, fill: boolean, life = 0.28): void {
    const q = this.rings[this.nextR++ % RINGS];
    q.life = life; q.x = x; q.y = y; q.r = r; q.color = color; q.fill = fill;
  }

  private beam(x: number, y: number, x2: number, y2: number, width: number, color: string, jagged: boolean): void {
    const q = this.beams[this.nextB++ % BEAMS];
    q.life = 0.16; q.x = x; q.y = y; q.x2 = x2; q.y2 = y2; q.width = width; q.color = color; q.jagged = jagged;
  }

  consume(h: HordeRun): void {
    for (let i = 0; i < h.eventCount; i++) {
      const e = h.events[i];
      switch (e.type) {
        case 'kill': this.spray(e.x, e.y, e.val > 30 ? 16 : 4, 320, '#ff4fa3', e.val > 30 ? 12 : 7); break;
        case 'hit':
          // one number in three is enough to read a crowd
          if (e.val >= 1 && this.hits++ % 3 === 0) {
            const n = this.numbers[this.nextN++ % NUMBERS];
            n.life = 0.5; n.x = e.x; n.y = e.y; n.value = Math.round(e.val);
          }
          break;
        case 'hurt': this.hurt = 0.25; this.spray(e.x, e.y, 5, 260, '#ff5d6c', 8); break;
        case 'pulse': this.ring(e.x, e.y, e.val, e.color || '#ffffff', false); break;
        case 'explode': this.ring(e.x, e.y, e.val, '#ff9a4d', true); this.spray(e.x, e.y, 8, 420, '#ffd23f', 8); break;
        case 'beam': this.beam(e.x, e.y, e.x2, e.y2, e.val, e.color, false); break;
        case 'arc': this.beam(e.x, e.y, e.x2, e.y2, 5, e.color || '#f7ff5c', true); break;
        case 'wall': this.spray(e.x, e.y, 3, 200, '#ffd27a', 5); break;
        case 'milestone': this.warn = 1.2; this.banner = 'wave'; this.bannerT = 1.4; break;
        case 'boss': this.warn = 1.6; this.banner = 'boss'; this.bannerT = 1.6; break;
        case 'clear': this.banner = 'clear'; this.bannerT = 2; this.reached = e.val; this.spray(h.x, h.y, 40, 620, '#ffd23f', 11); break;
        case 'tier':
          this.tier = e.val; this.tierSlot = e.x2; this.tierT = 1.3;
          this.ring(e.x, e.y, 210, e.val >= 2 ? '#c47bff' : '#4dff88', false, 0.5);
          this.spray(e.x, e.y, 36, 560, e.val >= 2 ? '#d7a0ff' : '#7dffab', 11);
          break;
        case 'tech': this.banner = 'tech'; this.bannerT = 1.2; this.ring(e.x, e.y, 130, '#5ad1ff', false, 0.4); break;
        default: break;
      }
    }
  }

  update(dt: number): void {
    for (const p of this.particles) if (p.life > 0) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.9; p.vy *= 0.9; }
    for (const n of this.numbers) if (n.life > 0) { n.life -= dt; n.y -= 60 * dt; }
    for (const q of this.rings) if (q.life > 0) q.life -= dt;
    for (const q of this.beams) if (q.life > 0) q.life -= dt;
    this.warn = Math.max(0, this.warn - dt);
    this.tierT = Math.max(0, this.tierT - dt);
    this.bannerT = Math.max(0, this.bannerT - dt);
    this.hurt = Math.max(0, this.hurt - dt);
  }
}
