/** ink-outlined, three-tone cartoon balls */
import { BASES } from '../sim/data';
import type { BaseId } from '../sim/types';
import { INK, circle, ink, poly } from './shapes';

type C = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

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
  const lit = c.createRadialGradient(-r * 0.38, -r * 0.46, 0, -r * 0.38, -r * 0.46, r * 0.8);
  lit.addColorStop(0, b.light); lit.addColorStop(0.45, b.light + '88'); lit.addColorStop(1, b.light + '00');
  circle(c, 0, 0, r); c.fillStyle = lit; c.fill();
  texture(c, o.base, r, hurt);
  // form shadow over body and pattern alike, so the surface reads as a sphere
  const dim = c.createRadialGradient(-r * 0.25, -r * 0.35, r * 0.55, -r * 0.1, -r * 0.15, r * 1.3);
  dim.addColorStop(0, '#150d1c00'); dim.addColorStop(0.65, '#150d1c22'); dim.addColorStop(1, '#150d1c88');
  circle(c, 0, 0, r); c.fillStyle = dim; c.fill();
  // light bounced back from the forge floor
  c.beginPath(); c.arc(0, 0, r * 0.9, 0.5, 2.1); c.lineWidth = r * 0.12; c.strokeStyle = '#ffb34755'; c.stroke();
  c.restore();
  face(c, o.base, r, o.look ?? -Math.PI / 2, hurt);
  c.beginPath(); c.ellipse(-r * 0.56, -r * 0.6, r * 0.2, r * 0.09, -0.75, 0, TAU); c.fillStyle = '#ffffffdd'; c.fill();
  circle(c, -r * 0.72, -r * 0.34, r * 0.045); c.fillStyle = '#ffffffcc'; c.fill();
  c.beginPath(); c.arc(0, 0, r * 0.87, 3.5, 4.5); c.lineWidth = r * 0.035; c.lineCap = 'round'; c.strokeStyle = '#ffffff77'; c.stroke();
  circle(c, 0, 0, r); c.lineWidth = r * 0.13; c.strokeStyle = INK; c.stroke();
  c.beginPath(); c.arc(0, 0, r * 0.86, 0.35, 1.45); c.lineWidth = r * 0.05; c.strokeStyle = b.light; c.stroke();
  if ((o.flash ?? 0) > 0) { circle(c, 0, 0, r); c.fillStyle = `rgba(255,255,255,${Math.min(0.85, o.flash!)})`; c.fill(); }
  c.restore();
}
