/** ink-outlined, three-tone cartoon balls, their rotating weapon parts and the part icons */
import { BASES } from '../sim/data';
import { AXE_LEN, BLADE_LEN } from '../sim/physics';
import type { BaseId, GimmickId, PartId, WeaponId } from '../sim/types';

type C = CanvasRenderingContext2D;
export const INK = '#150d1c';
const TAU = Math.PI * 2;

export function ink(c: C, fill: string | CanvasGradient, lw = 4): void {
  c.fillStyle = fill;
  c.fill();
  c.lineWidth = lw;
  c.strokeStyle = INK;
  c.lineJoin = 'round';
  c.stroke();
}

export function poly(c: C, pts: number[]): void {
  c.beginPath();
  c.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
  c.closePath();
}

export function circle(c: C, x: number, y: number, r: number): void {
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
}

/** star polygon used by impact bursts and spikes */
export function star(c: C, x: number, y: number, n: number, ro: number, ri: number, rot = 0): void {
  c.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const a = rot + (i * Math.PI) / n, r = i % 2 ? ri : ro;
    c[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  c.closePath();
}

function bolt(c: C, x: number, y: number, r: number, color: string): void {
  circle(c, x, y, r);
  ink(c, color, 2);
  circle(c, x - r * 0.3, y - r * 0.3, r * 0.35);
  c.fillStyle = '#fff';
  c.fill();
}

/** surface pattern of each base, drawn inside the ball clip */
function texture(c: C, id: BaseId, r: number, hurt: number): void {
  const b = BASES[id];
  c.lineCap = 'round';
  if (id === 'heavy') {
    c.beginPath(); c.rect(-r, -r * 0.16, r * 2, r * 0.36); ink(c, b.dark, r * 0.07);
    for (const x of [-0.7, -0.24, 0.24, 0.7]) bolt(c, x * r, r * 0.02, r * 0.09, '#ffd27a');
    c.strokeStyle = b.dark; c.lineWidth = r * 0.07;
    c.beginPath(); c.moveTo(-r * 0.55, r * 0.6); c.lineTo(-r * 0.2, r * 0.45); c.lineTo(-r * 0.05, r * 0.7); c.stroke();
  } else if (id === 'speed') {
    for (const dy of [-0.45, 0.42]) {
      poly(c, [-r, dy * r - r * 0.12, r * 0.15, dy * r - r * 0.12, -r * 0.02, dy * r + r * 0.02, r, dy * r - r * 0.02, -r * 0.2, dy * r + r * 0.2, -r * 0.02, dy * r + r * 0.05, -r, dy * r + r * 0.08]);
      ink(c, '#fff8d0', r * 0.05);
    }
    c.strokeStyle = b.dark; c.lineWidth = r * 0.08;
    for (const dy of [-0.1, 0.1, 0.72]) { c.beginPath(); c.moveTo(-r * 0.95, dy * r); c.lineTo(-r * 0.5, dy * r); c.stroke(); }
  } else if (id === 'iron') {
    c.strokeStyle = INK; c.lineWidth = r * 0.09;
    c.beginPath(); c.moveTo(0, -r); c.lineTo(0, r); c.moveTo(-r, r * 0.12); c.lineTo(r, r * 0.12); c.stroke();
    c.strokeStyle = '#e8f0fb'; c.lineWidth = r * 0.035;
    c.beginPath(); c.moveTo(r * 0.08, -r); c.lineTo(r * 0.08, r); c.moveTo(-r, r * 0.2); c.lineTo(r, r * 0.2); c.stroke();
    for (const [x, y] of [[-0.62, -0.4], [0.62, -0.4], [-0.55, 0.55], [0.55, 0.55]]) bolt(c, x * r, y * r, r * 0.11, '#c5d2e4');
    c.strokeStyle = '#ffffff88'; c.lineWidth = r * 0.03;
    for (const x of [-0.45, 0.3]) { c.beginPath(); c.moveTo(x * r, -r * 0.6); c.lineTo(x * r + r * 0.2, -r * 0.8); c.stroke(); }
  } else if (id === 'glass') {
    c.strokeStyle = '#ffffffcc'; c.lineWidth = r * 0.04;
    c.beginPath(); c.moveTo(-r, -r * 0.1); c.lineTo(-r * 0.3, -r * 0.5); c.lineTo(r * 0.2, -r); c.moveTo(-r * 0.3, -r * 0.5); c.lineTo(r * 0.5, r * 0.3); c.lineTo(r, r * 0.1); c.moveTo(r * 0.5, r * 0.3); c.lineTo(r * 0.1, r); c.stroke();
    poly(c, [-r * 0.85, r * 0.15, -r * 0.45, r * 0.3, -r * 0.6, r * 0.75]);
    c.fillStyle = '#ffffff55'; c.fill();
    if (hurt > 0.35) {
      c.strokeStyle = INK; c.lineWidth = r * 0.05;
      c.beginPath(); c.moveTo(r * 0.75, -r * 0.65); c.lineTo(r * 0.3, -r * 0.35); c.lineTo(r * 0.45, -r * 0.1); c.lineTo(r * 0.1, r * 0.1);
      if (hurt > 0.65) { c.moveTo(-r * 0.8, -r * 0.55); c.lineTo(-r * 0.45, -r * 0.2); c.lineTo(-r * 0.55, r * 0.05); c.moveTo(r * 0.3, -r * 0.35); c.lineTo(r * 0.85, -r * 0.05); }
      c.stroke();
    }
  } else {
    for (const s of [-1, 1]) {
      poly(c, [s * r * 0.35, -r * 0.05, s * r * 1.05, -r * 0.55, s * r * 0.85, -r * 0.05, s * r * 1.05, r * 0.15, s * r * 0.7, r * 0.15, s * r * 0.72, r * 0.45, s * r * 0.4, r * 0.2]);
      ink(c, b.dark, r * 0.05);
    }
  }
}

function face(c: C, id: BaseId, r: number, look: number, hurt: number): void {
  const lx = Math.cos(look) * r * 0.07, ly = Math.sin(look) * r * 0.07;
  const ey = -r * 0.36;
  for (const s of [-1, 1]) {
    c.beginPath(); c.ellipse(s * r * 0.3, ey, r * 0.2, r * 0.21, 0, 0, TAU); ink(c, '#fff', r * 0.065);
    circle(c, s * r * 0.3 + lx, ey + ly, r * 0.095); c.fillStyle = id === 'vamp' ? '#d3123f' : INK; c.fill();
    circle(c, s * r * 0.3 + lx - r * 0.03, ey + ly - r * 0.03, r * 0.03); c.fillStyle = '#fff'; c.fill();
    c.strokeStyle = INK; c.lineWidth = r * 0.09; c.lineCap = 'round';
    c.beginPath(); c.moveTo(s * r * 0.52, ey - r * 0.3); c.lineTo(s * r * 0.1, ey - r * (hurt > 0.6 ? 0.34 : 0.18)); c.stroke();
  }
  c.beginPath();
  if (hurt > 0.6) c.ellipse(0, r * 0.47, r * 0.15, r * 0.14, 0, 0, TAU);
  else { c.moveTo(-r * 0.24, r * 0.38); c.quadraticCurveTo(0, r * 0.66, r * 0.24, r * 0.38); c.closePath(); }
  ink(c, '#4a1028', r * 0.06);
  if (id === 'vamp') for (const s of [-1, 1]) { poly(c, [s * r * 0.18, r * 0.4, s * r * 0.06, r * 0.41, s * r * 0.12, r * 0.62]); ink(c, '#fff', r * 0.035); }
}

export interface BallLook { base: BaseId; look?: number; hurt?: number; flash?: number; squash?: number; dir?: number }

/** base ball centred on (x,y): rim, base tone, shade crescent, highlight, texture, face */
export function drawBall(c: C, x: number, y: number, r: number, o: BallLook): void {
  const b = BASES[o.base];
  const hurt = o.hurt ?? 0;
  c.save();
  c.translate(x, y);
  const sq = o.squash ?? 0;
  if (sq > 0) { c.rotate(o.dir ?? 0); c.scale(1 - sq * 0.22, 1 + sq * 0.18); c.rotate(-(o.dir ?? 0)); }
  // parts that stick out behind the ball
  if (o.base === 'heavy') for (const s of [-1, 1]) { poly(c, [s * r * 0.55, -r * 0.7, s * r * 1.15, -r * 1.12, s * r * 0.95, -r * 0.35]); ink(c, '#fff0cf', r * 0.09); }
  if (o.base === 'vamp') for (const s of [-1, 1]) { poly(c, [s * r * 0.45, -r * 0.8, s * r * 0.82, -r * 1.22, s * r * 0.9, -r * 0.45]); ink(c, b.dark, r * 0.09); }
  if (o.base === 'speed') for (const s of [-1, 1]) { poly(c, [s * r * 0.75, -r * 0.45, s * r * 1.35, -r * 0.55, s * r * 1.02, -r * 0.2, s * r * 1.28, -r * 0.08, s * r * 0.9, r * 0.2]); ink(c, '#fff8d0', r * 0.08); }
  circle(c, 0, 0, r);
  c.fillStyle = b.dark; c.fill();
  c.save();
  c.clip();
  circle(c, -r * 0.13, -r * 0.17, r * 0.98); c.fillStyle = b.color; c.fill();
  circle(c, -r * 0.36, -r * 0.42, r * 0.52); c.fillStyle = b.light + '99'; c.fill();
  texture(c, o.base, r, hurt);
  c.restore();
  face(c, o.base, r, o.look ?? -Math.PI / 2, hurt);
  c.beginPath(); c.ellipse(-r * 0.56, -r * 0.6, r * 0.2, r * 0.09, -0.75, 0, TAU); c.fillStyle = '#ffffffdd'; c.fill();
  circle(c, 0, 0, r); c.lineWidth = r * 0.13; c.strokeStyle = INK; c.stroke();
  c.beginPath(); c.arc(0, 0, r * 0.86, 0.35, 1.45); c.lineWidth = r * 0.05; c.strokeStyle = b.light; c.stroke();
  if ((o.flash ?? 0) > 0) { circle(c, 0, 0, r); c.fillStyle = `rgba(255,255,255,${Math.min(0.85, o.flash!)})`; c.fill(); }
  c.restore();
}

/** the rotating weapon part around a ball of radius r (world units; scale the context for icons) */
export function drawWeapon(c: C, w: WeaponId, x: number, y: number, r: number, angle: number, charge = 0): void {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  if (w === 'blade') {
    for (let i = 0; i < 2; i++) {
      c.save(); c.rotate(i * Math.PI);
      c.beginPath(); c.rect(r * 0.8, -5, 14, 10); ink(c, '#7a4a2a', 3);
      c.beginPath(); c.rect(r + 2, -12, 7, 24); ink(c, '#ffd23f', 3);
      poly(c, [r + 9, -9, r + BLADE_LEN - 14, -10, r + BLADE_LEN + 4, 0, r + BLADE_LEN - 16, 11, r + 9, 8]); ink(c, '#cfd9ea', 4);
      poly(c, [r + 11, -6, r + BLADE_LEN - 15, -7, r + BLADE_LEN - 2, 0, r + 11, 0]); c.fillStyle = '#fff'; c.fill();
      c.restore();
    }
  } else if (w === 'axe') {
    c.beginPath(); c.rect(r * 0.75, -5, AXE_LEN + 6, 10); ink(c, '#8a5530', 4);
    for (const s of [-1, 1]) {
      c.beginPath(); c.moveTo(r + AXE_LEN - 30, s * 4); c.quadraticCurveTo(r + AXE_LEN - 36, s * 34, r + AXE_LEN - 12, s * 40);
      c.quadraticCurveTo(r + AXE_LEN + 16, s * 24, r + AXE_LEN + 6, s * 4); c.closePath(); ink(c, '#b9c6da', 4.5);
      c.beginPath(); c.moveTo(r + AXE_LEN - 10, s * 36); c.quadraticCurveTo(r + AXE_LEN + 10, s * 22, r + AXE_LEN + 2, s * 7);
      c.lineWidth = 4; c.strokeStyle = '#fff'; c.stroke();
    }
    c.beginPath(); c.rect(r + AXE_LEN - 27, -9, 28, 18); ink(c, '#ff9a4d', 3.5);
    circle(c, r + AXE_LEN - 13, 0, 4); ink(c, '#ffe2b0', 2);
  } else if (w === 'spike') {
    for (let i = 0; i < 8; i++) {
      c.save(); c.rotate((i * Math.PI) / 4);
      poly(c, [r - 4, -10, r + 24, 0, r - 4, 10]); ink(c, '#8ee04a', 3.5);
      poly(c, [r, -5, r + 16, -1, r, -1]); c.fillStyle = '#e2ffb0'; c.fill();
      circle(c, r + 22, 0, 3.5); ink(c, '#b35cff', 2);
      c.restore();
    }
  } else if (w === 'turret') {
    for (const s of [-1, 1]) { c.beginPath(); c.rect(r - 2, s * 10 - 5, 28, 10); ink(c, '#4f5d75', 3.5); c.beginPath(); c.rect(r + 22, s * 10 - 7, 8, 14); ink(c, '#2d3548', 3); }
    c.beginPath(); c.arc(r * 0.8, 0, 19, 0, TAU); ink(c, '#8fb4ff', 4);
    circle(c, r * 0.8 - 5, -6, 6); c.fillStyle = '#e0ecff'; c.fill();
    circle(c, r * 0.8 + 3, 0, 5); ink(c, '#ff5d6c', 2);
  } else if (w === 'shock') {
    circle(c, 0, 0, r + 14); c.lineWidth = 11; c.strokeStyle = INK; c.stroke(); c.lineWidth = 5; c.strokeStyle = '#3fb8d8'; c.stroke();
    for (let i = 0; i < 4; i++) {
      c.save(); c.rotate((i * Math.PI) / 2);
      circle(c, r + 14, 0, 9); ink(c, '#7ef7ff', 3.5);
      circle(c, r + 11, -3, 3); c.fillStyle = '#fff'; c.fill();
      c.beginPath(); c.moveTo(r + 14, 10); c.lineTo(r + 22, 20); c.lineTo(r + 11, 26); c.lineTo(r + 17, 38); c.lineWidth = 3.5; c.strokeStyle = '#c8fbff'; c.stroke();
      c.restore();
    }
  } else {
    for (let i = 0; i < 3; i++) {
      c.save(); c.rotate((i * TAU) / 3); c.translate(r + 18, 0); c.rotate(-angle - (i * TAU) / 3);
      circle(c, 0, 0, 13 + charge * 2); ink(c, '#3a2f4f', 4);
      circle(c, -4, -4, 4); c.fillStyle = '#b9a8e0'; c.fill();
      c.beginPath(); c.rect(-5, -19, 10, 7); ink(c, '#ff5d6c', 2.5);
      star(c, 5, -24, 5, 7 + charge * 3, 3, angle * 4); ink(c, '#ffd23f', 1.5);
      c.restore();
    }
  }
  c.restore();
}

export function drawGimmick(c: C, g: GimmickId, x: number, y: number, s: number): void {
  c.save();
  c.translate(x, y);
  c.scale(s / 40, s / 40);
  if (g === 'shards') {
    for (const [dx, dy, a] of [[-18, 8, -0.5], [2, -14, 0.2], [19, 10, 0.9]]) {
      c.save(); c.translate(dx, dy); c.rotate(a); poly(c, [0, -18, 10, 8, -8, 12]); ink(c, '#8fe4f8', 4); poly(c, [0, -12, 3, 5, -4, 7]); c.fillStyle = '#fff'; c.fill(); c.restore();
    }
  } else if (g === 'venom') {
    c.beginPath(); c.ellipse(0, 12, 34, 18, 0, 0, TAU); ink(c, '#4f9a2c', 4);
    c.beginPath(); c.ellipse(-3, 9, 24, 11, 0, 0, TAU); c.fillStyle = '#8ee04a'; c.fill();
    for (const [dx, dy, r] of [[-12, -6, 8], [10, -16, 6], [14, 6, 5]]) { circle(c, dx, dy, r); ink(c, '#b9ff6a', 3); }
  } else if (g === 'charge') {
    poly(c, [6, -34, -20, 6, -3, 6, -10, 34, 22, -10, 4, -10, 16, -34]); ink(c, '#ffd23f', 4);
    poly(c, [8, -28, -11, 1, 1, 1]); c.fillStyle = '#fff6b8'; c.fill();
  } else if (g === 'web') {
    for (let pass = 0; pass < 2; pass++) {
      c.strokeStyle = pass ? '#f4f1ff' : INK; c.lineWidth = pass ? 3 : 8; c.beginPath();
      for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3; c.moveTo(0, 0); c.lineTo(Math.cos(a) * 32, Math.sin(a) * 32); }
      for (const r of [14, 26]) for (let i = 0; i <= 6; i++) { const a = (i * Math.PI) / 3; c[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
      c.stroke();
    }
  } else {
    circle(c, -9, -3, 22); ink(c, '#b35cff', 4);
    circle(c, -16, -10, 7); c.fillStyle = '#e6c4ff'; c.fill();
    circle(c, 17, 13, 14); ink(c, '#d48bff', 4);
    circle(c, 13, 9, 4); c.fillStyle = '#fff'; c.fill();
  }
  c.restore();
}

/** icon for any part, centred, `s` = half size in pixels */
export function drawPartIcon(c: C, id: PartId, x: number, y: number, s: number): void {
  if (id in BASES) drawBall(c, x, y, s * 0.78, { base: id as BaseId, look: 0.6 });
  else if (['shards', 'venom', 'charge', 'web', 'split'].includes(id)) drawGimmick(c, id as GimmickId, x, y, s);
  else {
    c.save();
    c.translate(x, y);
    const k = s / 60;
    c.scale(k, k);
    circle(c, 0, 0, 22); ink(c, '#8a78b8', 6);
    drawWeapon(c, id as WeaponId, 0, 0, 22, id === 'axe' || id === 'turret' ? -0.7 : -0.5);
    c.restore();
  }
}
