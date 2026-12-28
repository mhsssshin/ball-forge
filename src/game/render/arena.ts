/** layered forge arena (cached off-screen), page backdrop, zones, projectiles */
import { ARENA } from '../sim/physics';
import type { Projectile, Zone } from '../sim/types';
import { INK, circle, ink, poly, star } from './balls';

type C = CanvasRenderingContext2D;
const PAD = 14;
let cache: HTMLCanvasElement | null = null;

function build(): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = cv.height = ARENA + PAD * 2;
  const c = cv.getContext('2d')!;
  c.translate(PAD, PAD);
  // metal rim
  c.beginPath(); c.rect(-PAD + 2, -PAD + 2, ARENA + PAD * 2 - 4, ARENA + PAD * 2 - 4); ink(c, '#6d5f8f', 4);
  const g = c.createRadialGradient(300, 260, 40, 300, 300, 440);
  g.addColorStop(0, '#5a4a6e'); g.addColorStop(0.6, '#3c304f'); g.addColorStop(1, '#261d36');
  c.beginPath(); c.rect(0, 0, ARENA, ARENA); ink(c, g, 6);
  // stone / steel tiles with bevels
  for (let y = 0; y < 6; y++) for (let x = 0; x < 6; x++) {
    const px = x * 100, py = y * 100;
    c.fillStyle = (x + y) % 2 ? '#ffffff0a' : '#00000014';
    c.fillRect(px + 3, py + 3, 94, 94);
    c.fillStyle = '#ffffff18'; c.fillRect(px + 3, py + 3, 94, 3); c.fillRect(px + 3, py + 3, 3, 94);
    c.fillStyle = '#00000055'; c.fillRect(px + 3, py + 94, 94, 3); c.fillRect(px + 94, py + 3, 3, 94);
  }
  // scratches from a fixed pattern
  let s = 7;
  const rnd = (): number => (s = (s * 16807) % 2147483647) / 2147483647;
  c.lineCap = 'round';
  for (let i = 0; i < 90; i++) {
    const x = rnd() * 580 + 10, y = rnd() * 580 + 10, a = rnd() * 6.3, l = 8 + rnd() * 34;
    c.strokeStyle = i % 3 ? '#00000040' : '#ffffff22'; c.lineWidth = 1 + rnd() * 1.6;
    c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); c.stroke();
  }
  // forge emblem
  c.globalAlpha = 0.22;
  circle(c, 300, 300, 118); c.lineWidth = 12; c.strokeStyle = '#ffb347'; c.stroke();
  circle(c, 300, 300, 96); c.lineWidth = 3; c.stroke();
  star(c, 300, 300, 8, 82, 34, 0.39); c.fillStyle = '#ffb347'; c.fill();
  c.globalAlpha = 1;
  c.strokeStyle = '#ffb34733'; c.lineWidth = 4; c.setLineDash([18, 14]);
  c.beginPath(); c.moveTo(16, 300); c.lineTo(584, 300); c.stroke(); c.setLineDash([]);
  // warm corner lamps and rim light
  for (const [x, y] of [[0, 0], [600, 0], [0, 600], [600, 600]]) {
    const l = c.createRadialGradient(x, y, 8, x, y, 190);
    l.addColorStop(0, '#ffb34755'); l.addColorStop(1, '#ffb34700');
    c.fillStyle = l; c.fillRect(0, 0, ARENA, ARENA);
  }
  c.strokeStyle = '#ff9a4d'; c.lineWidth = 3; c.strokeRect(5, 5, ARENA - 10, ARENA - 10);
  // hazard stripes and rivets on the rim
  for (let i = 40; i < 560; i += 34) for (const [x, y, w, h] of [[i, -10, 17, 7], [i, 603, 17, 7], [-10, i, 7, 17], [603, i, 7, 17]]) {
    c.fillStyle = '#ffd23f'; c.fillRect(x, y, w, h);
  }
  for (const [x, y] of [[0, 0], [600, 0], [0, 600], [600, 600], [300, -6], [300, 606], [-6, 300], [606, 300]]) {
    circle(c, x, y, 11); ink(c, '#c9bfe4', 4); circle(c, x - 3, y - 3, 3); c.fillStyle = '#fff'; c.fill();
  }
  return cv;
}

/** draws the arena floor and rim in world coordinates */
export function drawArena(c: C): void {
  cache ??= build();
  c.drawImage(cache, -PAD, -PAD);
}

export function drawBackdrop(c: C, W: number, H: number, t: number): void {
  const g = c.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#2b1f45'); g.addColorStop(1, '#110c1c');
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  c.save();
  c.globalAlpha = 0.06; c.fillStyle = '#ffffff';
  for (let x = -H; x < W; x += 56) { poly(c, [x, H, x + 26, H, x + 26 + H, 0, x + H, 0]); c.fill(); }
  c.globalAlpha = 0.5;
  for (let i = 0; i < 16; i++) {
    const x = (i * 137.5) % W, y = H - ((t * (14 + (i % 5) * 7) + i * 61) % (H + 20));
    circle(c, x, y, 1.2 + (i % 3)); c.fillStyle = i % 2 ? '#ffb347' : '#ff6a3d'; c.fill();
  }
  c.restore();
}

export function drawZone(c: C, z: Zone, t: number): void {
  c.save();
  c.globalAlpha = Math.min(1, z.life * 2, (z.maxLife - z.life) * 8 + 0.2);
  if (z.kind === 'venom') {
    c.beginPath();
    for (let i = 0; i <= 14; i++) {
      const a = (i / 14) * Math.PI * 2, r = z.r * (0.88 + 0.12 * Math.sin(a * 5 + t * 4));
      c[i ? 'lineTo' : 'moveTo'](z.x + Math.cos(a) * r, z.y + Math.sin(a) * r);
    }
    ink(c, '#4f9a2ccc', 5);
    circle(c, z.x, z.y, z.r * 0.6); c.fillStyle = '#8ee04a99'; c.fill();
    for (let i = 0; i < 5; i++) {
      const k = (t * 0.9 + i * 0.23) % 1, a = i * 2.4;
      circle(c, z.x + Math.cos(a) * z.r * 0.5, z.y + Math.sin(a) * z.r * 0.5 - k * 14, 3 + k * 6); ink(c, '#d4ff8a', 2);
    }
  } else {
    for (let pass = 0; pass < 2; pass++) {
      c.strokeStyle = pass ? '#eeeaff' : INK; c.lineWidth = pass ? 2.5 : 6; c.beginPath();
      for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4; c.moveTo(z.x, z.y); c.lineTo(z.x + Math.cos(a) * z.r, z.y + Math.sin(a) * z.r); }
      for (const k of [0.35, 0.65, 0.95]) for (let i = 0; i <= 8; i++) { const a = (i * Math.PI) / 4; c[i ? 'lineTo' : 'moveTo'](z.x + Math.cos(a) * z.r * k, z.y + Math.sin(a) * z.r * k); }
      c.stroke();
    }
  }
  c.restore();
}

export function drawProjectile(c: C, p: Projectile, t: number): void {
  const a = Math.atan2(p.vy, p.vx);
  c.save();
  c.translate(p.x, p.y);
  c.rotate(a);
  poly(c, [-30, 0, -4, -p.r * 0.7, -4, p.r * 0.7]);
  c.fillStyle = p.kind === 'bullet' ? '#ffb34788' : '#bff3ff66'; c.fill();
  if (p.kind === 'bullet') {
    circle(c, 0, 0, p.r); ink(c, '#ffd23f', 3.5);
    circle(c, 2, -2, p.r * 0.4); c.fillStyle = '#fff'; c.fill();
  } else {
    c.rotate(t * 14);
    poly(c, [p.r * 1.5, 0, -p.r * 0.6, p.r, -p.r * 0.9, -p.r * 0.8]); ink(c, '#9deaff', 3);
    poly(c, [p.r * 0.9, 0, -p.r * 0.3, -p.r * 0.4, -p.r * 0.2, p.r * 0.1]); c.fillStyle = '#fff'; c.fill();
  }
  c.restore();
}
