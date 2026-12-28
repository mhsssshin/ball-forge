/** the 20 body parts: a halo / field behind the ball and armour or particles on top of it */
import { AURAS } from '../sim/data';
import { AURA_REACH } from '../sim/physics';
import type { AuraId } from '../sim/types';
import { INK, circle, ink, poly, star } from './shapes';

type C = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

export interface AuraState {
  shield: number;
  /** 0..1 remaining health */
  hp: number;
  calm: number;
  /** heading of travel, for thrusters and afterimages */
  dir: number;
}
export const IDLE_AURA: AuraState = { shield: 16, hp: 1, calm: 6, dir: -0.7 };

function ringDash(c: C, r: number, color: string, width: number, dash: number[], offset: number): void {
  c.save();
  circle(c, 0, 0, r);
  c.setLineDash(dash); c.lineDashOffset = offset;
  c.lineWidth = width; c.strokeStyle = color; c.stroke();
  c.restore();
}

/** soft disc showing how far an area part reaches; `field` is false in icons */
function area(c: C, radius: number, color: string, field: boolean): void {
  if (!field) return;
  circle(c, 0, 0, radius);
  c.fillStyle = color + '1f'; c.fill();
  ringDash(c, radius, color + '88', 3, [10, 12], 0);
}

function orbit(n: number, rad: number, spin: number, f: (x: number, y: number, i: number, a: number) => void): void {
  for (let i = 0; i < n; i++) {
    const a = spin + (i * TAU) / n;
    f(Math.cos(a) * rad, Math.sin(a) * rad, i, a);
  }
}

export function drawAura(c: C, id: AuraId, x: number, y: number, r: number, t: number, layer: 'under' | 'over', st: AuraState, field = true): void {
  const col = AURAS[id].color;
  const under = layer === 'under';
  c.save();
  c.translate(x, y);
  switch (id) {
    case 'shield':
      if (!under && st.shield > 0) {
        c.beginPath(); orbit(6, r + 17, t * 0.5, (px, py, i) => c[i ? 'lineTo' : 'moveTo'](px, py)); c.closePath();
        c.fillStyle = col + '30'; c.fill(); c.lineWidth = 6; c.strokeStyle = col; c.stroke();
        orbit(6, r + 17, t * 0.5, (px, py) => { circle(c, px, py, 5); ink(c, '#e0eeff', 2); });
      }
      break;
    case 'thorns':
      if (under) orbit(16, r, -t * 0.8, (_, __, i, a) => { c.save(); c.rotate(a); poly(c, [r - 6, -8, r + (i % 2 ? 13 : 21), 3, r - 6, 8]); ink(c, col, 3); c.restore(); });
      else ringDash(c, r - 3, '#5c6b2a', 6, [18, 8], t * 20);
      break;
    case 'vampaura':
      if (under) { circle(c, 0, 0, r + 16 + Math.sin(t * 5) * 4); c.fillStyle = col + '55'; c.fill(); }
      else orbit(4, r + 15, t * 2.2, (px, py) => { c.save(); c.translate(px, py); poly(c, [0, -10, 7, 3, 0, 8, -7, 3]); ink(c, col, 2.5); c.restore(); });
      break;
    case 'flamecloak':
      if (under) {
        area(c, r + AURA_REACH.flamecloak, col, field);
        orbit(11, r, t * 1.6, (_, __, i, a) => { c.save(); c.rotate(a); const h = 24 + Math.sin(t * 13 + i * 2) * 8; poly(c, [r - 8, -13, r + h, -3, r + h * 0.45, 2, r + h * 0.8, 10, r - 8, 13]); ink(c, i % 2 ? col : '#ffc14d', 3); c.restore(); });
      }
      break;
    case 'icemantle':
      if (under) area(c, r + AURA_REACH.icemantle, col, field);
      else for (let i = -3; i <= 3; i++) { c.save(); c.rotate(-Math.PI / 2 + i * 0.34); poly(c, [r - 5, -8, r + 22 - Math.abs(i) * 3, 0, r - 5, 8]); ink(c, col, 3); c.restore(); }
      break;
    case 'coil':
      if (under) area(c, r + AURA_REACH.coil, col, field);
      else {
        for (const dy of [-0.12, 0.12, 0.36]) { c.beginPath(); c.ellipse(0, r * (dy + 0.3), r * 1.05, r * 0.3, 0, -0.1, Math.PI + 0.1); c.lineWidth = 7; c.strokeStyle = INK; c.stroke(); c.lineWidth = 3.5; c.strokeStyle = '#e08a3c'; c.stroke(); }
        orbit(3, r + 9, t * 6, (px, py) => { star(c, px, py, 4, 9, 3, t * 9); ink(c, col, 2); });
      }
      break;
    case 'regen':
      if (under) ringDash(c, r + 13, col + 'bb', 5, [26, 16], -t * 40);
      else orbit(3, r + 14, t * 1.4, (px, py) => { c.save(); c.translate(px, py); poly(c, [-3, -10, 3, -10, 3, -3, 10, -3, 10, 3, 3, 3, 3, 10, -3, 10, -3, 3, -10, 3, -10, -3, -3, -3]); ink(c, col, 2.5); c.restore(); });
      break;
    case 'magnet':
      if (under) for (let k = 0; k < 3; k++) { const rr = r + 20 + (((t * 0.6 + k / 3) % 1)) * 46; for (const s of [0, Math.PI]) { c.beginPath(); c.arc(0, 0, rr, s - 0.6, s + 0.6); c.lineWidth = 3.5; c.strokeStyle = col + '99'; c.stroke(); } }
      else {
        c.translate(0, -r - 6);
        c.beginPath(); c.arc(0, 0, 17, Math.PI, 0); c.lineWidth = 17; c.strokeStyle = INK; c.stroke(); c.lineWidth = 10; c.strokeStyle = col; c.stroke();
        for (const s of [-1, 1]) { c.beginPath(); c.rect(s * 17 - 7, 0, 14, 10); ink(c, '#e8f0fb', 3); }
      }
      break;
    case 'gravity':
      if (under) {
        area(c, r + AURA_REACH.gravity, col, field);
        for (let k = 0; k < 3; k++) { const f = 1 - ((t * 0.5 + k / 3) % 1); circle(c, 0, 0, r + 10 + f * (field ? AURA_REACH.gravity - 10 : 26)); c.lineWidth = 4; c.strokeStyle = col + 'aa'; c.stroke(); }
      } else orbit(2, r + 12, t * 3, (px, py) => { circle(c, px, py, 8); ink(c, '#2a1a55', 3); });
      break;
    case 'booster':
      c.rotate(st.dir);
      for (const s of [-1, 1]) {
        if (under) { poly(c, [-r - 4, s * r * 0.45 - 9, -r - 38 - Math.sin(t * 30 + s) * 9, s * r * 0.45, -r - 4, s * r * 0.45 + 9]); ink(c, '#ffd23f', 3); }
        else { c.beginPath(); c.rect(-r - 8, s * r * 0.45 - 12, 22, 24); ink(c, col, 3.5); }
      }
      break;
    case 'toxic':
      if (under) area(c, r + AURA_REACH.toxic, col, field);
      else for (let i = 0; i < 6; i++) { const k = (t * 0.7 + i / 6) % 1; circle(c, Math.cos(i * 2.3) * (r + 10), r * 0.7 - k * r * 1.8, 4 + k * 8); c.fillStyle = col + 'aa'; c.fill(); c.lineWidth = 2; c.strokeStyle = INK; c.stroke(); }
      break;
    case 'mirror':
      if (!under) orbit(3, r + 17, t * 1.7, (_, __, i, a) => { c.save(); c.rotate(a); poly(c, [r + 11, -20, r + 21, -14, r + 21, 16, r + 11, 22]); ink(c, col, 3); c.beginPath(); c.moveTo(r + 14, -10); c.lineTo(r + 18, 4 + i); c.lineWidth = 2.5; c.strokeStyle = '#8fd4ff'; c.stroke(); c.restore(); });
      break;
    case 'shadow':
      if (under) for (let i = 3; i > 0; i--) { circle(c, -Math.cos(st.dir) * i * 17, -Math.sin(st.dir) * i * 17, r - i * 3); c.fillStyle = `rgba(52,28,82,${0.62 - i * 0.13})`; c.fill(); }
      else ringDash(c, r + 8, col, 6, [6, 14], t * 50);
      break;
    case 'stone':
      if (!under) orbit(7, r - 2, 0.3, (_, __, i, a) => { c.save(); c.rotate(a); const h = i % 2 ? 9 : 14; poly(c, [r - 13, -15, r + h - 4, -10, r + h, 8, r - 11, 17, r - 19, 2]); ink(c, i % 2 ? col : '#8a7a64', 3); c.restore(); });
      break;
    case 'gold':
      if (under) { circle(c, 0, 0, r + 8); c.fillStyle = col; c.fill(); c.lineWidth = 4; c.strokeStyle = INK; c.stroke(); }
      else {
        poly(c, [-24, -r + 3, -28, -r - 26, -12, -r - 12, 0, -r - 30, 12, -r - 12, 28, -r - 26, 24, -r + 3]); ink(c, col, 3.5);
        orbit(3, r + 6, t, (px, py, i) => { star(c, px, py, 4, 8 + Math.sin(t * 7 + i * 2) * 4, 2.5); c.fillStyle = '#fff8d0'; c.fill(); });
      }
      break;
    case 'reactive':
      if (!under) orbit(8, r + 5, -t * 0.4, (_, __, i, a) => { c.save(); c.rotate(a); c.beginPath(); c.rect(r - 4, -13, 15, 26); ink(c, i % 2 ? col : '#ffb020', 3.5); circle(c, r + 3.5, 0, 3); c.fillStyle = '#fff2c0'; c.fill(); c.restore(); });
      break;
    case 'chargering': {
      const f = Math.min(1, st.calm / 10);
      if (under) { circle(c, 0, 0, r + 14); c.lineWidth = 9; c.strokeStyle = '#4a3f20'; c.stroke(); c.beginPath(); c.arc(0, 0, r + 14, -Math.PI / 2, -Math.PI / 2 + f * TAU); c.strokeStyle = col; c.stroke(); }
      else orbit(Math.floor(f * 6), r + 14, t * 4, (px, py) => { circle(c, px, py, 5); ink(c, '#fff6b0', 2); });
      break;
    }
    case 'resonance':
      if (under) for (const [k, ph] of [[13, 0], [25, Math.PI]] as const) {
        c.beginPath();
        for (let i = 0; i <= 60; i++) { const a = (i / 60) * TAU, rr = r + k + Math.sin(a * 9 + t * 8 + ph) * 5; c[i ? 'lineTo' : 'moveTo'](Math.cos(a) * rr, Math.sin(a) * rr); }
        c.lineWidth = 3.5; c.strokeStyle = col; c.stroke();
      }
      break;
    case 'berserk': {
      const rage = st.hp <= 0.5;
      if (under) {
        if (rage) { circle(c, 0, 0, r + 20 + Math.sin(t * 18) * 5); c.fillStyle = col + '66'; c.fill(); }
        for (const s of [-1, 1]) { c.beginPath(); c.moveTo(s * r * 0.35, -r * 0.82); c.quadraticCurveTo(s * r * 1.1, -r * 0.95, s * r * 0.95, -r * 1.55); c.quadraticCurveTo(s * r * 1.45, -r * 0.8, s * r * 0.85, -r * 0.45); c.closePath(); ink(c, col, 3.5); }
      } else { c.translate(r * 0.62, -r * 0.62); c.strokeStyle = col; c.lineWidth = rage ? 8 : 5; for (let i = 0; i < 4; i++) { c.rotate(Math.PI / 2); c.beginPath(); c.arc(11, 11, 8, Math.PI, Math.PI * 1.5); c.stroke(); } }
      break;
    }
    case 'sanctuary':
      if (under) { circle(c, 0, 0, r + 18); c.fillStyle = col + '40'; c.fill(); orbit(8, r + 20, t * 0.6, (px, py) => { star(c, px, py, 4, 7, 2.5); c.fillStyle = col; c.fill(); }); }
      else { c.beginPath(); c.ellipse(0, -r - 20 + Math.sin(t * 3) * 3, r * 0.6, 10, 0, 0, TAU); c.lineWidth = 11; c.strokeStyle = INK; c.stroke(); c.lineWidth = 6; c.strokeStyle = '#ffdf5a'; c.stroke(); }
      break;
  }
  c.restore();
}
