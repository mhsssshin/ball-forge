/** draws one sim state inside an arena rectangle */
import { BASES } from '../sim/data';
import { ARENA } from '../sim/physics';
import type { SimState } from '../sim/types';
import { drawArena, drawProjectile, drawZone } from './arena';
import { INK, circle, drawBall, drawWeapon, ink } from './balls';
import type { Fx } from './fx';
import { outlined } from './fx';
import type { Rect } from './layout';

type C = CanvasRenderingContext2D;

export function drawScene(c: C, s: SimState, fx: Fx, rect: Rect, t: number): void {
  const k = rect.w / (ARENA + 28);
  c.save();
  c.translate(rect.x + 14 * k, rect.y + 14 * k);
  c.scale(k, k);
  c.save();
  if (fx.shake > 0) c.translate((Math.random() - 0.5) * fx.shake, (Math.random() - 0.5) * fx.shake);
  drawArena(c);
  c.save();
  c.beginPath(); c.rect(0, 0, ARENA, ARENA); c.clip();
  for (const z of s.zones) drawZone(c, z, t);
  c.restore();
  for (const b of s.balls) if (b.hp > 0 && !b.decoy) fx.drawTrail(c, b.team, BASES[s.loadouts[b.team].base].light, b.r);
  for (const b of s.balls) {
    if (b.hp <= 0) continue;
    const l = s.loadouts[b.team];
    const foe = s.balls[b.team === 0 ? 1 : 0];
    c.beginPath(); c.ellipse(b.x + 6, b.y + b.r * 0.86, b.r * 0.95, b.r * 0.32, 0, 0, Math.PI * 2); c.fillStyle = '#00000055'; c.fill();
    // team ring: cyan is the player, red the champion
    circle(c, b.x, b.y, b.r + 7); c.lineWidth = 4; c.strokeStyle = b.team === 0 ? '#4de1ff' : '#ff4d6a'; c.setLineDash(b.decoy ? [8, 8] : []); c.stroke(); c.setLineDash([]);
    if (!b.decoy && (l.weapon === 'blade' || l.weapon === 'axe')) {
      // motion smear behind the spinning weapon
      const reach = b.r + (l.weapon === 'blade' ? 30 : 48);
      for (let i = 0; i < (l.weapon === 'blade' ? 2 : 1); i++) {
        c.beginPath(); c.arc(b.x, b.y, reach, b.angle + i * Math.PI - 1.3, b.angle + i * Math.PI - 0.1);
        c.lineWidth = 18; c.strokeStyle = l.weapon === 'blade' ? '#ffffff44' : '#ffb06a55'; c.stroke();
      }
    }
    if (!b.decoy && l.gimmick === 'charge' && b.calm > 1) {
      circle(c, b.x, b.y, b.r + 14 + Math.sin(t * 20) * 3); c.lineWidth = Math.min(9, b.calm * 1.6); c.strokeStyle = '#ffd23f99'; c.stroke();
    }
    if (b.slowT > 0) { circle(c, b.x, b.y, b.r + 11); c.lineWidth = 5; c.strokeStyle = '#eeeaffcc'; c.setLineDash([5, 9]); c.stroke(); c.setLineDash([]); }
    drawBall(c, b.x, b.y, b.r, {
      base: l.base, look: Math.atan2(foe.y - b.y, foe.x - b.x), hurt: 1 - b.hp / b.maxHp,
      flash: b.decoy ? 0 : fx.flash[b.team], squash: b.decoy ? 0 : fx.squash[b.team], dir: Math.atan2(b.vy, b.vx),
    });
    if (b.poisonT > 0) for (let i = 0; i < 4; i++) {
      const a = t * 3 + i * 1.6; circle(c, b.x + Math.cos(a) * b.r, b.y + Math.sin(a * 1.3) * b.r * 0.8, 6); ink(c, '#8ee04a', 2);
    }
    if (!b.decoy) drawWeapon(c, l.weapon, b.x, b.y, b.r, b.angle, b.bumps / 4);
    // hp pip above the ball
    const w = b.r * 2, y = Math.max(22, b.y - b.r - 24);
    c.beginPath(); c.rect(b.x - w / 2, y, w, 11); ink(c, INK, 3);
    c.fillStyle = b.team === 0 ? '#4de1ff' : '#ff4d6a'; c.fillRect(b.x - w / 2 + 2, y + 2, (w - 4) * (b.hp / b.maxHp), 7);
    if (b.team === 0 && !b.decoy) outlined(c, 'YOU', b.x, y - 13, 19, '#4de1ff');
  }
  for (const p of s.projectiles) drawProjectile(c, p, t);
  fx.draw(c);
  c.restore();
  c.restore();
}
