/** draws one sim state inside an arena rectangle */
import { BASES, WEAPONS } from '../sim/data';
import { ARENA } from '../sim/physics';
import type { SimState } from '../sim/types';
import { drawArena } from './arena';
import { drawAura, type AuraState } from './auraArt';
import { drawBall } from './balls';
import { ABILITY_SLOTS, FLOAT_SEC, outlined, type Fx } from './fx';
import { drawPartIcon } from './icons';
import type { Rect } from './layout';
import { INK, circle, ink } from './shapes';
import { TEXT } from './strings';
import { drawProjectile, drawZone } from './wallArt';
import { drawWeapon } from './weaponArt';

type C = CanvasRenderingContext2D;

/** which of the player's parts just went off: a small icon under the ball, above it near the floor */
function drawFloats(c: C, s: SimState, fx: Fx): void {
  const b = s.balls[0];
  if (b.hp <= 0) return;
  for (const f of fx.floats) {
    const rise = (1 - f.life / FLOAT_SEC) * 8;
    const x = Math.max(22, Math.min(ARENA - 22, b.x + (ABILITY_SLOTS.indexOf(f.slot) - 2) * 42));
    const y = b.y + b.r + 80 > ARENA ? b.y - b.r - 72 - rise : b.y + b.r + 34 - rise;
    c.globalAlpha = Math.min(1, f.life * 5);
    circle(c, x, y, 20); ink(c, '#2c2342', 3);
    drawPartIcon(c, f.part, x, y, 15);
    c.globalAlpha = 1;
  }
}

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
    const aura = b.decoy ? null : l.aura;
    const state: AuraState = { shield: b.shield, hp: b.hp / b.maxHp, calm: b.calm, dir: Math.atan2(b.vy, b.vx) };
    // soft contact shadow with a darker core, and a faint pool of the team colour
    c.save();
    c.translate(b.x + 6, b.y + b.r * 0.9);
    c.scale(1, 0.36);
    const shadow = c.createRadialGradient(0, 0, b.r * 0.2, 0, 0, b.r * 1.35);
    shadow.addColorStop(0, '#000000aa'); shadow.addColorStop(0.6, '#00000055'); shadow.addColorStop(1, '#00000000');
    circle(c, 0, 0, b.r * 1.35); c.fillStyle = shadow; c.fill();
    c.restore();
    const pool = c.createRadialGradient(b.x, b.y, b.r, b.x, b.y, b.r * 1.9);
    pool.addColorStop(0, b.team === 0 ? '#4de1ff30' : '#ff4d6a30'); pool.addColorStop(1, '#00000000');
    circle(c, b.x, b.y, b.r * 1.9); c.fillStyle = pool; c.fill();
    if (aura) drawAura(c, aura, b.x, b.y, b.r, t, 'under', state);
    // team ring: cyan is the player, red the champion
    circle(c, b.x, b.y, b.r + 6); c.lineWidth = 4; c.strokeStyle = b.team === 0 ? '#4de1ff' : '#ff4d6a'; c.setLineDash(b.decoy ? [8, 8] : []); c.stroke(); c.setLineDash([]);
    const slots = b.decoy ? [] : [l.weapon1, l.weapon2];
    // motion smear behind spinning arms
    slots.forEach((id, i) => {
      if (!id || WEAPONS[id].kind !== 'orbit') return;
      const w = WEAPONS[id], st = b.slots[i], dir = i === 0 ? 1 : -1;
      for (let n = 0; n < (w.arms ?? 1); n++) {
        const a = st.angle + (n * Math.PI * 2) / (w.arms ?? 1);
        c.beginPath(); c.arc(b.x, b.y, b.r + w.reach * 0.65 + i * 9, a - dir * 1.2, a - dir * 0.1, dir < 0);
        c.lineWidth = 16; c.strokeStyle = w.color + '44'; c.stroke();
      }
    });
    if (b.charge > 0) { circle(c, b.x, b.y, b.r + 14 + Math.sin(t * 20) * 3); c.lineWidth = 2 + b.charge * 2; c.strokeStyle = '#ffd23f99'; c.stroke(); }
    if (b.slowT > 0) { circle(c, b.x, b.y, b.r + 11); c.lineWidth = 5; c.strokeStyle = '#eeeaffcc'; c.setLineDash([5, 9]); c.stroke(); c.setLineDash([]); }
    drawBall(c, b.x, b.y, b.r, {
      base: l.base, look: Math.atan2(foe.y - b.y, foe.x - b.x), hurt: 1 - b.hp / b.maxHp,
      flash: b.decoy ? 0 : fx.flash[b.team], squash: b.decoy ? 0 : fx.squash[b.team], dir: state.dir,
    });
    if (b.poisonT > 0 || b.burnT > 0) for (let i = 0; i < 4; i++) {
      const a = t * 3 + i * 1.6; circle(c, b.x + Math.cos(a) * b.r, b.y + Math.sin(a * 1.3) * b.r * 0.8, 6); ink(c, b.burnT > 0 && (i % 2 || b.poisonT <= 0) ? '#ff8a2d' : '#8ee04a', 2);
    }
    if (aura) drawAura(c, aura, b.x, b.y, b.r, t, 'over', state);
    slots.forEach((id, i) => {
      if (id) drawWeapon(c, id, b.x, b.y, b.r, { angle: b.slots[i].angle, timer: b.slots[i].timer, slot: i, bumps: b.slots[i].bumps });
    });
    // hp bar above the ball, shield on top of it
    const w = b.r * 1.7, y = Math.max(20, b.y - b.r - 26);
    c.beginPath(); c.rect(b.x - w / 2, y, w, 12); ink(c, INK, 3);
    c.fillStyle = b.team === 0 ? '#4de1ff' : '#ff4d6a'; c.fillRect(b.x - w / 2 + 2, y + 2, (w - 4) * (b.hp / b.maxHp), 8);
    if (b.shield > 0) { c.fillStyle = '#e8f4ff'; c.fillRect(b.x - w / 2 + 2, y + 2, (w - 4) * Math.min(1, b.shield / b.maxHp), 3); }
    if (b.team === 0 && !b.decoy) outlined(c, TEXT.youTag, b.x, y - 14, 22, '#4de1ff');
  }
  for (const p of s.projectiles) drawProjectile(c, p, t);
  drawFloats(c, s, fx);
  fx.draw(c);
  c.restore();
  c.restore();
}
