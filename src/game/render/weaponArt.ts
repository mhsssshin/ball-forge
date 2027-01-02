/** the 20 weapons: one silhouette each, drawn along +x from the ball surface (radius r) */
import { WEAPONS } from '../sim/data';
import { thrustAt } from '../sim/physics';
import type { WeaponId } from '../sim/types';
import { circle, ink, poly, star } from './shapes';

type C = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

function bar(c: C, x: number, y: number, w: number, h: number, fill: string, lw = 3.5): void {
  c.beginPath(); c.rect(x, y, w, h); ink(c, fill, lw);
}

/** one arm of a hand-held weapon; `len` is how far past the surface it reaches */
function held(c: C, id: WeaponId, r: number, len: number, t: number): void {
  const col = WEAPONS[id].color;
  const tip = r + len;
  if (id === 'blade') {
    bar(c, r * 0.85, -5, 12, 10, '#7a4a2a', 3);
    bar(c, r + 2, -12, 7, 24, '#ffd23f', 3);
    poly(c, [r + 9, -9, tip - 14, -10, tip + 4, 0, tip - 16, 11, r + 9, 8]); ink(c, col, 4);
    poly(c, [r + 11, -6, tip - 15, -7, tip - 2, 0, r + 11, 0]); c.fillStyle = '#fff'; c.fill();
  } else if (id === 'axe') {
    bar(c, r * 0.8, -5, len + 14, 10, '#8a5530', 4);
    for (const s of [-1, 1]) {
      c.beginPath(); c.moveTo(tip - 30, s * 4); c.quadraticCurveTo(tip - 36, s * 34, tip - 12, s * 40);
      c.quadraticCurveTo(tip + 16, s * 24, tip + 6, s * 4); c.closePath(); ink(c, '#b9c6da', 4.5);
    }
    bar(c, tip - 27, -9, 28, 18, col);
  } else if (id === 'hammer') {
    bar(c, r * 0.8, -5, len, 10, '#6b4a35', 4);
    bar(c, tip - 22, -30, 36, 60, col, 4.5);
    bar(c, tip - 22, -30, 36, 12, '#eadcff', 3); bar(c, tip - 22, 18, 36, 12, '#7d5cb8', 3);
    circle(c, tip - 4, 0, 6); ink(c, '#ffd23f', 2.5);
  } else if (id === 'dagger') {
    bar(c, r * 0.9, -4, 14, 8, '#1f5c48', 3);
    bar(c, r + 5, -9, 5, 18, '#3fae86', 2.5);
    poly(c, [r + 10, -7, tip + 6, 0, r + 10, 7]); ink(c, col, 3.5);
    c.beginPath(); c.moveTo(r + 12, 0); c.lineTo(tip - 2, 0); c.lineWidth = 2; c.strokeStyle = '#fff'; c.stroke();
  } else if (id === 'lance') {
    bar(c, r * 0.7, -4, len + r * 0.3 - 26, 8, '#c4904a', 3.5);
    poly(c, [tip - 34, -13, tip + 8, 0, tip - 34, 13, tip - 26, 0]); ink(c, col, 4);
    poly(c, [tip - 44, -4, tip - 74, -24, tip - 60, -4]); ink(c, '#e2452f', 3);
    c.beginPath(); c.arc(r + 6, 0, 14, -1.4, 1.4); c.lineWidth = 9; c.strokeStyle = '#b9c6da'; c.stroke();
  } else if (id === 'scythe') {
    bar(c, r * 0.8, -4, len + 8, 8, '#3b2a4f', 3.5);
    c.beginPath(); c.moveTo(tip - 4, -6); c.quadraticCurveTo(tip + 26, 16, tip - 16, 52);
    c.quadraticCurveTo(tip + 2, 18, tip - 22, 6); c.closePath(); ink(c, col, 4);
    circle(c, tip - 6, 0, 7); ink(c, '#e8f0fb', 3);
  } else if (id === 'drill') {
    bar(c, r - 4, -14, 16, 28, '#5a5568');
    poly(c, [r + 12, -19, tip + 12, 0, r + 12, 19]); ink(c, col, 4);
    c.strokeStyle = '#8a5a00'; c.lineWidth = 3.5;
    for (let i = 0; i < 4; i++) {
      const k = (i / 4 + t * 3) % 1, x = r + 14 + k * (len - 6), h = 17 * (1 - k);
      c.beginPath(); c.moveTo(x - 4, -h); c.lineTo(x + 4, h); c.stroke();
    }
  }
}

/** the launcher of a ranged weapon, mounted just outside the ball; centred around x = r + 8 */
function mount(c: C, id: WeaponId, r: number, t: number): void {
  const col = WEAPONS[id].color;
  const x = r + 8;
  if (id === 'turret') {
    for (const s of [-1, 1]) { bar(c, r - 2, s * 10 - 5, 30, 10, '#4f5d75'); bar(c, r + 24, s * 10 - 7, 8, 14, '#2d3548', 3); }
    circle(c, r, 0, 19); ink(c, col, 4);
    circle(c, r + 3, 0, 5); ink(c, '#ff5d6c', 2);
  } else if (id === 'chakram') {
    c.save(); c.translate(x + 6, 0); c.rotate(t * 7);
    star(c, 0, 0, 10, 24, 18); ink(c, col, 3.5);
    circle(c, 0, 0, 10); ink(c, '#3a2a18', 3);
    c.restore();
  } else if (id === 'laser') {
    bar(c, r - 6, -13, 22, 26, '#40264f', 4);
    poly(c, [r + 16, -13, r + 36, 0, r + 16, 13]); ink(c, col, 3.5);
    circle(c, r + 36, 0, 4 + Math.sin(t * 9) * 2); c.fillStyle = '#fff'; c.fill();
  } else if (id === 'boomerang') {
    c.save(); c.translate(x + 4, 0); c.rotate(t * 5);
    poly(c, [-4, -28, 16, 0, -4, 28, -13, 22, 1, 0, -13, -22]); ink(c, col, 4);
    c.restore();
  } else if (id === 'frostorb') {
    star(c, x + 6, 0, 6, 25, 11, t * 1.5); ink(c, '#e8fbff', 3);
    circle(c, x + 6, 0, 13); ink(c, col, 3.5);
    circle(c, x + 2, -4, 4); c.fillStyle = '#fff'; c.fill();
  } else if (id === 'fireball') {
    bar(c, r - 4, -15, 14, 30, '#4a2b22');
    poly(c, [r + 8, -16, r + 22, -9, r + 40 + Math.sin(t * 14) * 5, -4, r + 28, 0, r + 38, 9, r + 20, 9, r + 8, 16]); ink(c, col, 3.5);
    circle(c, r + 17, 0, 8); ink(c, '#ffd23f', 2.5);
  } else if (id === 'harpoon') {
    circle(c, r + 2, 0, 15); ink(c, '#7a5a3a', 3.5);
    circle(c, r + 2, 0, 8); c.lineWidth = 3; c.strokeStyle = '#e0c090'; c.stroke();
    bar(c, r + 8, -3, 30, 6, '#c9bfe4', 3);
    poly(c, [r + 36, -13, r + 54, 0, r + 36, 13, r + 41, 0]); ink(c, col, 3.5);
  } else if (id === 'shuriken') {
    c.save(); c.translate(x + 8, 0); c.rotate(t * 8);
    star(c, 0, 0, 4, 26, 8); ink(c, col, 3.5);
    circle(c, 0, 0, 5); ink(c, '#333a4a', 2);
    c.restore();
  } else if (id === 'plasma') {
    bar(c, r - 4, -18, 12, 36, '#1d4a3c');
    for (const s of [-1, 1]) { poly(c, [r + 6, s * 18, r + 34, s * 14, r + 30, s * 7, r + 8, s * 9]); ink(c, '#b9c6da', 3); }
    circle(c, r + 22, 0, 9 + Math.sin(t * 11) * 2); ink(c, col, 3);
    circle(c, r + 20, -2, 3); c.fillStyle = '#fff'; c.fill();
  }
}

export interface WeaponPose {
  angle: number;
  /** clock of the slot, drives thrusts and spins */
  timer: number;
  /** 0 or 1; the second slot orbits a little further out */
  slot: number;
  bumps?: number;
  /** horde upgrade step: 1 RARE (green), 2 EPIC (violet); a glow of that colour and a longer reach */
  tier?: number;
  stretch?: number;
}

/** RARE and EPIC */
export const TIER_COLORS = ['', '#4dff88', '#c47bff'] as const;

/** weapon around a ball of radius r centred at (x,y), in world units */
export function drawWeapon(c: C, id: WeaponId, x: number, y: number, radius: number, p: WeaponPose): void {
  const w = WEAPONS[id];
  const r = radius + p.slot * 9;
  c.save();
  c.translate(x, y);
  c.rotate(p.angle);
  const reach = w.reach * (p.stretch ?? 1);
  if (p.tier) {
    const col = TIER_COLORS[p.tier];
    // a soft wake along each arm, or a halo for the weapons that work all around
    const arms = w.kind === 'orbit' ? w.arms ?? 1 : 1;
    for (let i = 0; i < arms; i++) {
      c.save();
      c.rotate((i * TAU) / arms);
      if (w.kind === 'orbit' || w.kind === 'swing' || w.kind === 'thrust') {
        c.beginPath(); c.ellipse(r + reach * 0.6, 0, reach * 0.65 + 10, 16 + p.tier * 7, 0, 0, TAU);
      } else if (w.kind === 'gun' || w.kind === 'beam') {
        circle(c, r + 14, 0, 24 + p.tier * 7);
      } else {
        circle(c, 0, 0, r + 18 + p.tier * 6);
      }
      c.fillStyle = col + (p.tier > 1 ? '66' : '45'); c.fill();
      c.lineWidth = 2 + p.tier; c.strokeStyle = col; c.stroke();
      c.restore();
    }
  }
  if (w.kind === 'orbit') {
    for (let i = 0; i < (w.arms ?? 1); i++) { c.save(); c.rotate((i * TAU) / (w.arms ?? 1)); held(c, id, r, reach, p.timer); c.restore(); }
  } else if (w.kind === 'swing' || w.kind === 'thrust') {
    held(c, id, r, reach * (w.kind === 'swing' ? 1 : thrustAt(p.timer, w.spin!)), p.timer);
  } else if (w.kind === 'gun' || w.kind === 'beam') {
    mount(c, id, r, p.timer);
  } else if (id === 'spike') {
    for (let i = 0; i < 8; i++) {
      c.save(); c.rotate((i * Math.PI) / 4);
      poly(c, [r - 4, -11, r + 26, 0, r - 4, 11]); ink(c, w.color, 3.5);
      circle(c, r + 23, 0, 3.5); ink(c, '#b35cff', 2);
      c.restore();
    }
  } else if (id === 'saw') {
    circle(c, 0, 0, r + 6); c.lineWidth = 7; c.strokeStyle = '#6a2430'; c.stroke();
    for (let i = 0; i < 3; i++) {
      c.save(); c.rotate((i * TAU) / 3); c.translate(r + 7, 0); c.rotate(p.angle * 2);
      star(c, 0, 0, 9, 18, 11); ink(c, w.color, 3);
      circle(c, 0, 0, 5); ink(c, '#f4f1ff', 2);
      c.restore();
    }
  } else if (id === 'shock') {
    circle(c, 0, 0, r + 14); c.lineWidth = 11; c.strokeStyle = '#150d1c'; c.stroke(); c.lineWidth = 5; c.strokeStyle = '#3fb8d8'; c.stroke();
    for (let i = 0; i < 4; i++) {
      c.save(); c.rotate((i * Math.PI) / 2);
      circle(c, r + 14, 0, 9); ink(c, w.color, 3.5);
      c.beginPath(); c.moveTo(r + 14, 10); c.lineTo(r + 22, 20); c.lineTo(r + 11, 26); c.lineTo(r + 17, 38); c.lineWidth = 3.5; c.strokeStyle = '#c8fbff'; c.stroke();
      c.restore();
    }
  } else if (id === 'bomb') {
    const charge = (p.bumps ?? 0) / 4;
    for (let i = 0; i < 3; i++) {
      c.save(); c.rotate((i * TAU) / 3); c.translate(r + 18, 0); c.rotate(-p.angle - (i * TAU) / 3);
      circle(c, 0, 0, 13 + charge * 2); ink(c, '#3a2f4f', 4);
      circle(c, -4, -4, 4); c.fillStyle = '#b9a8e0'; c.fill();
      bar(c, -5, -19, 10, 7, w.color, 2.5);
      star(c, 5, -24, 5, 7 + charge * 3, 3, p.angle * 4); ink(c, '#ffd23f', 1.5);
      c.restore();
    }
  }
  c.restore();
}

/** large picture of the weapon alone for cards and panels; `s` = half size */
export function drawWeaponIcon(c: C, id: WeaponId, x: number, y: number, s: number): void {
  const w = WEAPONS[id];
  c.save();
  c.translate(x, y);
  if (w.kind === 'orbit' || w.kind === 'swing' || w.kind === 'thrust') {
    const r = 20, len = w.reach + 24;
    c.scale((s * 2.1) / len, (s * 2.1) / len);
    c.rotate(-Math.PI / 4);
    c.translate(-(r + w.reach / 2 - 6), 0);
    held(c, id, r, w.reach, 0.4);
  } else if (w.kind === 'gun' || w.kind === 'beam') {
    const r = 18;
    c.scale(s / 31, s / 31);
    c.rotate(-Math.PI / 6);
    c.translate(-(r + 14), 0);
    mount(c, id, r, 0.1);
  } else {
    c.scale(s / 52, s / 52);
    circle(c, 0, 0, 19); ink(c, '#8a78b8', 5);
    drawWeapon(c, id, 0, 0, 19, { angle: -0.5, timer: 0.4, slot: 0 });
  }
  c.restore();
}
