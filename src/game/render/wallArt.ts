/** the 20 wall parts: card emblems, the zones they leave in the arena and every projectile */
import { WALLS, WEAPONS } from '../sim/data';
import type { Projectile, WallId, WeaponId, Zone } from '../sim/types';
import { INK, circle, ink, poly, star } from './shapes';

type C = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

function line(c: C, pts: number[], color: string, width: number): void {
  c.beginPath();
  c.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
  c.lineCap = 'round'; c.lineJoin = 'round';
  c.lineWidth = width + 5; c.strokeStyle = INK; c.stroke();
  c.lineWidth = width; c.strokeStyle = color; c.stroke();
}

function flame(c: C, x: number, y: number, s: number, color: string): void {
  c.beginPath(); c.moveTo(x, y - s * 1.5);
  c.quadraticCurveTo(x + s * 1.3, y - s * 0.2, x + s * 0.7, y + s * 0.6);
  c.quadraticCurveTo(x, y + s * 1.2, x - s * 0.7, y + s * 0.6);
  c.quadraticCurveTo(x - s * 1.2, y - s * 0.3, x - s * 0.2, y - s * 0.5);
  c.closePath(); ink(c, color, 3);
}

function wallSlab(c: C): void {
  c.beginPath(); c.rect(-36, -34, 13, 68); ink(c, '#6d5f8f', 3.5);
}

/** emblem of a wall part, drawn in a box of half size `s` */
export function drawWallIcon(c: C, id: WallId, x: number, y: number, s: number): void {
  const col = WALLS[id].color;
  c.save();
  c.translate(x, y);
  c.scale(s / 40, s / 40);
  switch (id) {
    case 'shards':
      for (const [dx, dy, a] of [[-18, 8, -0.5], [2, -14, 0.2], [19, 10, 0.9]]) { c.save(); c.translate(dx, dy); c.rotate(a); poly(c, [0, -18, 10, 8, -8, 12]); ink(c, '#8fe4f8', 4); c.restore(); }
      break;
    case 'venom':
      c.beginPath(); c.ellipse(0, 12, 34, 18, 0, 0, TAU); ink(c, '#4f9a2c', 4);
      for (const [dx, dy, r] of [[-12, -6, 8], [10, -16, 6], [14, 6, 5]]) { circle(c, dx, dy, r); ink(c, col, 3); }
      break;
    case 'charge':
      poly(c, [6, -34, -20, 6, -3, 6, -10, 34, 22, -10, 4, -10, 16, -34]); ink(c, col, 4);
      break;
    case 'web':
      for (let pass = 0; pass < 2; pass++) {
        c.strokeStyle = pass ? col : INK; c.lineWidth = pass ? 3 : 8; c.beginPath();
        for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3; c.moveTo(0, 0); c.lineTo(Math.cos(a) * 32, Math.sin(a) * 32); }
        for (const r of [14, 26]) for (let i = 0; i <= 6; i++) { const a = (i * Math.PI) / 3; c[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
        c.stroke();
      }
      break;
    case 'split':
      circle(c, -9, -3, 22); ink(c, '#b35cff', 4);
      circle(c, 17, 13, 14); ink(c, col, 4);
      circle(c, -16, -10, 7); c.fillStyle = '#f2e2ff'; c.fill();
      break;
    case 'firetrail':
      flame(c, -19, 12, 12, '#ff3d1f'); flame(c, 17, 13, 11, '#ff3d1f'); flame(c, 0, 6, 20, col); flame(c, 0, 14, 9, '#ffd23f');
      break;
    case 'frostwall':
      for (const [dx, h] of [[-24, 34], [-8, 58], [10, 44], [25, 28]]) { poly(c, [dx - 10, 30, dx, 30 - h, dx + 10, 30]); ink(c, col, 3.5); }
      break;
    case 'lightning':
      wallSlab(c);
      line(c, [-23, -18, 0, -2, -8, 6, 16, 14, 8, 22, 32, 30], col, 5);
      line(c, [-23, 2, -4, 12, -10, 22, 6, 32], col, 3);
      break;
    case 'turretwall':
      wallSlab(c);
      c.beginPath(); c.rect(-6, -8, 38, 16); ink(c, '#4f5d75', 3.5);
      circle(c, -8, 0, 21); ink(c, col, 4);
      circle(c, -8, 0, 7); ink(c, '#ff5d6c', 2.5);
      break;
    case 'bounceboost':
      for (const dx of [-26, -4, 18]) { poly(c, [dx, -24, dx + 18, 0, dx, 24, dx + 4, 0]); ink(c, col, 3.5); }
      break;
    case 'healbounce':
      wallSlab(c);
      poly(c, [-4, -28, 14, -28, 14, -10, 32, -10, 32, 8, 14, 8, 14, 26, -4, 26, -4, 8, -22, 8, -22, -10, -4, -10]); ink(c, col, 4);
      break;
    case 'shieldbounce':
      c.beginPath(); c.moveTo(0, -34); c.lineTo(28, -22); c.quadraticCurveTo(26, 18, 0, 34); c.quadraticCurveTo(-26, 18, -28, -22); c.closePath(); ink(c, col, 4);
      line(c, [0, -20, 0, 18], '#eef6ff', 5); line(c, [-14, -6, 14, -6], '#eef6ff', 5);
      break;
    case 'shockwave':
      for (const r of [32, 20, 8]) { circle(c, 0, 0, r); c.lineWidth = 9; c.strokeStyle = INK; c.stroke(); c.lineWidth = 4; c.strokeStyle = r === 8 ? '#ffd23f' : col; c.stroke(); }
      break;
    case 'boomerangwall':
      for (const a of [0, Math.PI]) { c.save(); c.rotate(a); c.beginPath(); c.arc(0, 0, 28, -2.6, -0.3); c.quadraticCurveTo(6, -6, -24, -14); c.closePath(); ink(c, col, 3.5); c.restore(); }
      break;
    case 'magnetwall':
      c.beginPath(); c.arc(-4, 0, 20, Math.PI / 2, -Math.PI / 2); c.lineWidth = 21; c.strokeStyle = INK; c.stroke(); c.lineWidth = 13; c.strokeStyle = col; c.stroke();
      for (const dy of [-20, 20]) { c.beginPath(); c.rect(-4, dy - 9, 18, 18); ink(c, '#e8f0fb', 3.5); }
      for (const dy of [-12, 0, 12]) line(c, [21, dy, 34, dy], '#ffd23f', 2.5);
      break;
    case 'bombwall':
      for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4; line(c, [Math.cos(a) * 18, Math.sin(a) * 18, Math.cos(a) * 32, Math.sin(a) * 32], '#b9a8e0', 5); }
      circle(c, 0, 0, 22); ink(c, '#3a2f4f', 4);
      circle(c, 0, 0, 8); ink(c, col, 3);
      break;
    case 'gravitywell':
      circle(c, 0, 0, 30); ink(c, '#1a0f33', 4);
      for (let k = 0; k < 3; k++) { c.beginPath(); for (let i = 0; i <= 20; i++) { const a = k * (TAU / 3) + i * 0.17, r = 30 - i * 1.3; c[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } c.lineWidth = 4; c.strokeStyle = col; c.stroke(); }
      break;
    case 'goldwall':
      circle(c, 0, 0, 27); ink(c, col, 4);
      circle(c, 0, 0, 18); c.lineWidth = 3; c.strokeStyle = '#a87400'; c.stroke();
      star(c, 0, 0, 5, 13, 5.5, -Math.PI / 2); ink(c, '#fff3b0', 2);
      star(c, 24, -24, 4, 12, 3); ink(c, '#fff', 2);
      break;
    case 'meteors':
      for (const [dx, dy, r] of [[-14, 14, 15], [17, 0, 11], [4, -23, 8]]) {
        line(c, [dx + r * 0.6, dy - r * 0.6, dx + r * 2, dy - r * 2], '#ff9a4d', 4);
        circle(c, dx, dy, r); ink(c, col, 3.5); circle(c, dx - r * 0.3, dy + r * 0.1, r * 0.25); c.fillStyle = '#7a4830'; c.fill();
      }
      break;
    case 'lasersweep':
      wallSlab(c);
      line(c, [-22, -14, 34, 24], col, 9); line(c, [-22, -14, 34, 24], '#ffd6f8', 2);
      circle(c, -22, -14, 11); ink(c, '#40264f', 3.5); circle(c, -22, -14, 4); c.fillStyle = col; c.fill();
      break;
  }
  c.restore();
}

export function drawZone(c: C, z: Zone, t: number): void {
  c.save();
  c.globalAlpha = Math.min(1, z.life * 2, (z.maxLife - z.life) * 8 + 0.3);
  c.translate(z.x, z.y);
  const col = WALLS[z.kind].color;
  if (z.kind === 'venom') {
    c.beginPath();
    for (let i = 0; i <= 14; i++) { const a = (i / 14) * TAU, r = z.r * (0.88 + 0.12 * Math.sin(a * 5 + t * 4)); c[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
    ink(c, '#4f9a2ccc', 5);
    for (let i = 0; i < 5; i++) { const k = (t * 0.9 + i * 0.23) % 1, a = i * 2.4; circle(c, Math.cos(a) * z.r * 0.5, Math.sin(a) * z.r * 0.5 - k * 14, 3 + k * 6); ink(c, '#d4ff8a', 2); }
  } else if (z.kind === 'web') {
    for (let pass = 0; pass < 2; pass++) {
      c.strokeStyle = pass ? col : INK; c.lineWidth = pass ? 2.5 : 6; c.beginPath();
      for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4; c.moveTo(0, 0); c.lineTo(Math.cos(a) * z.r, Math.sin(a) * z.r); }
      for (const k of [0.35, 0.65, 0.95]) for (let i = 0; i <= 8; i++) { const a = (i * Math.PI) / 4; c[i ? 'lineTo' : 'moveTo'](Math.cos(a) * z.r * k, Math.sin(a) * z.r * k); }
      c.stroke();
    }
  } else if (z.kind === 'firetrail') {
    circle(c, 0, 0, z.r); c.fillStyle = '#ff3d1f55'; c.fill();
    for (let i = 0; i < 9; i++) { const a = i * 2.4, d = z.r * 0.72 * Math.sqrt((i + 0.5) / 9); flame(c, Math.cos(a) * d, Math.sin(a) * d, 10 + Math.sin(t * 12 + i) * 4, i % 2 ? col : '#ffc14d'); }
  } else if (z.kind === 'frostwall') {
    circle(c, 0, 0, z.r); c.fillStyle = '#9fdcff55'; c.fill(); c.lineWidth = 4; c.strokeStyle = col; c.stroke();
    for (let i = 0; i < 8; i++) { c.save(); c.rotate((i * TAU) / 8 + 0.3); poly(c, [z.r * 0.45, -9, z.r * 0.95, 0, z.r * 0.45, 9]); ink(c, col, 2.5); c.restore(); }
  } else if (z.kind === 'turretwall') {
    drawWallIcon(c, 'turretwall', 0, 0, 34);
  } else if (z.kind === 'bombwall') {
    circle(c, 0, 0, z.r); c.setLineDash([8, 10]); c.lineWidth = 3; c.strokeStyle = col + '99'; c.stroke(); c.setLineDash([]);
    drawWallIcon(c, 'bombwall', 0, 0, 26 + (z.fuse <= 0 && Math.sin(t * 12) > 0 ? 4 : 0));
  } else if (z.kind === 'gravitywell') {
    circle(c, 0, 0, z.r); c.fillStyle = '#4a2a8a44'; c.fill();
    c.rotate(t * 5); drawWallIcon(c, 'gravitywell', 0, 0, z.r * 0.6);
  } else if (z.kind === 'meteors') {
    circle(c, 0, 0, z.r); c.fillStyle = '#ff6a3d33'; c.fill(); c.lineWidth = 3.5; c.strokeStyle = '#ff9a4d'; c.stroke();
    circle(c, 0, 0, z.r * Math.min(1, z.fuse)); c.stroke();
    const h = z.fuse * 340;
    line(c, [h * 0.5, -h, h * 0.5 + 24, -h - 48], '#ff9a4d', 7);
    circle(c, h * 0.5, -h, 16); ink(c, col, 3.5);
  } else if (z.kind === 'lasersweep' && z.fuse > 0) {
    c.rotate(z.angle);
    c.setLineDash([14, 12]); c.beginPath(); c.moveTo(0, 0); c.lineTo(900, 0); c.lineWidth = 4; c.strokeStyle = col; c.stroke(); c.setLineDash([]);
    circle(c, 0, 0, 14); ink(c, col, 3);
  }
  c.restore();
}

export function drawProjectile(c: C, p: Projectile, t: number): void {
  const a = Math.atan2(p.vy, p.vx);
  const col = (WEAPONS as Record<string, { color: string }>)[p.kind]?.color ?? WALLS[p.kind as WallId].color;
  const kind = p.kind as WeaponId | WallId;
  c.save();
  c.translate(p.x, p.y);
  c.rotate(a);
  poly(c, [-p.r * 3, 0, -p.r * 0.4, -p.r * 0.7, -p.r * 0.4, p.r * 0.7]);
  c.fillStyle = col + '77'; c.fill();
  if (kind === 'turret' || kind === 'turretwall') {
    circle(c, 0, 0, p.r); ink(c, kind === 'turret' ? '#ffd23f' : col, 3.5);
    circle(c, 2, -2, p.r * 0.4); c.fillStyle = '#fff'; c.fill();
  } else if (kind === 'chakram') {
    c.rotate(t * 18); star(c, 0, 0, 10, p.r, p.r * 0.75); ink(c, col, 3); circle(c, 0, 0, p.r * 0.4); ink(c, '#3a2a18', 2.5);
  } else if (kind === 'boomerang') {
    c.rotate(t * 16); poly(c, [-4, -p.r * 1.5, p.r, 0, -4, p.r * 1.5, -12, p.r * 1.2, 0, 0, -12, -p.r * 1.2]); ink(c, col, 3.5);
  } else if (kind === 'boomerangwall') {
    c.rotate(t * 20); drawWallIcon(c, 'boomerangwall', 0, 0, p.r * 1.3);
  } else if (kind === 'frostorb') {
    star(c, 0, 0, 6, p.r * 1.4, p.r * 0.6, t * 3); ink(c, '#e8fbff', 2.5); circle(c, 0, 0, p.r * 0.75); ink(c, col, 3);
  } else if (kind === 'fireball') {
    c.rotate(Math.PI / 2); flame(c, 0, 0, p.r, col); circle(c, 0, 2, p.r * 0.45); c.fillStyle = '#ffe27a'; c.fill();
  } else if (kind === 'harpoon') {
    line(c, [-44, 0, 6, 0], '#c9bfe4', 4); poly(c, [2, -11, 22, 0, 2, 11, 8, 0]); ink(c, col, 3);
  } else if (kind === 'shuriken') {
    c.rotate(t * 22); star(c, 0, 0, 4, p.r * 1.5, p.r * 0.45); ink(c, col, 3);
  } else if (kind === 'plasma') {
    circle(c, 0, 0, p.r * (1.05 + Math.sin(t * 24) * 0.1)); c.fillStyle = col + '88'; c.fill();
    circle(c, 0, 0, p.r * 0.65); ink(c, col, 3); circle(c, -4, -4, p.r * 0.25); c.fillStyle = '#fff'; c.fill();
  } else if (kind === 'goldwall') {
    circle(c, 0, 0, p.r); ink(c, col, 3); circle(c, 0, 0, p.r * 0.45); c.fillStyle = '#fff3b0'; c.fill();
  } else {
    c.rotate(t * 14); poly(c, [p.r * 1.5, 0, -p.r * 0.6, p.r, -p.r * 0.9, -p.r * 0.8]); ink(c, col, 3);
  }
  c.restore();
}
