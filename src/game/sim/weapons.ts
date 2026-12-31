/** the two weapon slots and every flying projectile */
import { DT } from '../../config';
import { ARENA, damage, emit, foeOf, heal, knock, lvOf, near, passiveProc, proc, segHit, slow, yank } from './core';
import { WEAPONS, type WeaponDef } from './data';
import type { BallEntity, Projectile, SimState, Team, WeaponId } from './types';

export const MAX_PROJECTILES = 120;

/** status effects and turns a weapon leaves on what it hits */
function afflict(s: SimState, team: Team, t: BallEntity, w: WeaponDef, mul: number): void {
  if (w.poison) { t.poisonT = 2.6; t.poisonDps = w.poison * mul; }
  if (w.burn) { t.burnT = 2; t.burnDps = w.burn * mul; }
  if (w.slow) slow(s, t, w.slow);
  if (w.yank) { const me = s.balls[team]; yank(s, t, me.x, me.y); }
}

function strike(s: SimState, me: BallEntity, t: BallEntity, w: WeaponDef, mul: number, dmg: number, kind: 'weapon' | 'effect' = 'weapon'): void {
  const dealt = damage(s, me.team, t, dmg, kind);
  if (w.leech) heal(s, me, dealt * w.leech);
  afflict(s, me.team, t, w, mul);
  if (w.knock) knock(s, t, me.x, me.y, w.knock);
}

export function shoot(s: SimState, team: Team, kind: Projectile['kind'], x: number, y: number, angle: number, speed: number, r: number, dmg: number, life: number, extra: Partial<Projectile> = {}): void {
  if (s.projectiles.length >= MAX_PROJECTILES) return;
  s.projectiles.push({ team, kind, x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, r, dmg, life, age: 0, pierce: false, spent: false, bounce: 0, turnAt: 0, ...extra });
}

/** how far a thrusting weapon reaches at this point of its stroke (0.35..1) */
export const thrustAt = (timer: number, spin: number): number => 0.35 + 0.65 * Math.abs(Math.sin(timer * spin));

/** seconds between two activations of the weapon `w` on this ball right now */
export function weaponCooldown(s: SimState, me: BallEntity, w: WeaponDef): number {
  const aura = s.loadouts[me.team].aura;
  return w.cd * (aura === 'berserk' && me.hp <= me.maxHp * 0.5 ? 0.6 : aura === 'resonance' ? 0.9 : 1);
}

function updateSlot(s: SimState, me: BallEntity, i: 0 | 1, id: WeaponId): void {
  const l = s.loadouts[me.team];
  const w = WEAPONS[id];
  const st = me.slots[i];
  const mul = lvOf(s, me.team, i === 0 ? 'weapon1' : 'weapon2');
  const foes = s.balls.filter((b) => b.team !== me.team && b.hp > 0);
  const foe = s.balls[foeOf(me.team)];
  const cd = weaponCooldown(s, me, w);
  const slot = i === 0 ? 'weapon1' : 'weapon2';
  const aim = Math.atan2(foe.y - me.y, foe.x - me.x);
  // two aimed weapons sit side by side; two orbiting weapons turn against each other
  const side = l.weapon2 ? (i === 0 ? -0.5 : 0.5) : 0;
  const turn = i === 0 ? 1 : -1;
  st.cd = Math.max(0, st.cd - DT);
  st.timer += DT;
  switch (w.kind) {
    case 'orbit': {
      st.angle += DT * w.spin! * turn * (1 + (w.ramp ? 0.1 * st.stacks : 0));
      if (st.cd > 0) break;
      const arms = w.arms ?? 1;
      for (let k = 0; k < arms; k++) {
        const a = st.angle + (k * Math.PI * 2) / arms, c = Math.cos(a), sn = Math.sin(a);
        const t = foes.find((f) => segHit(me.x + c * me.r, me.y + sn * me.r, me.x + c * (me.r + w.reach), me.y + sn * (me.r + w.reach), f, w.width));
        if (!t) continue;
        strike(s, me, t, w, mul, w.dmg * mul * (1 + (w.ramp ?? 0) * st.stacks));
        if (w.ramp) st.stacks = Math.min(8, st.stacks + 1);
        st.cd = cd;
        proc(s, me.team, slot);
        break;
      }
      break;
    }
    case 'swing':
    case 'thrust': {
      const swing = w.kind === 'swing';
      st.angle = aim + side + (swing ? Math.sin(st.timer * w.spin!) * 1.25 : 0);
      if (st.cd > 0) break;
      const len = me.r + w.reach * (swing ? 1 : thrustAt(st.timer, w.spin!));
      const c = Math.cos(st.angle), sn = Math.sin(st.angle);
      const t = foes.find((f) => segHit(me.x + c * me.r, me.y + sn * me.r, me.x + c * len, me.y + sn * len, f, w.width));
      if (t) { strike(s, me, t, w, mul, w.dmg * mul); st.cd = cd; proc(s, me.team, slot); }
      break;
    }
    case 'ring': {
      st.angle += DT * w.spin! * turn;
      if (st.cd > 0) break;
      const t = foes.find((f) => near(f, me.x, me.y, me.r + w.reach));
      if (t) { strike(s, me, t, w, mul, w.dmg * mul); st.cd = cd; proc(s, me.team, slot); }
      break;
    }
    case 'gun': {
      st.angle = aim + side;
      if (st.timer < cd) break;
      st.timer = 0;
      const mx = me.x + Math.cos(st.angle) * (me.r + 14), my = me.y + Math.sin(st.angle) * (me.r + 14);
      const dir = Math.atan2(foe.y - my, foe.x - mx);
      const n = w.count ?? 1;
      for (let k = 0; k < n; k++) {
        shoot(s, me.team, id, mx, my, dir + (k - (n - 1) / 2) * (w.spread ?? 0), w.speed!, w.width, w.dmg * mul, w.life!, { pierce: !!w.pierce, bounce: w.bounce ?? 0, turnAt: w.turnAt ?? 0 });
      }
      emit(s, 'shot', mx, my, me.team, 0, { color: w.color, part: id, slot });
      proc(s, me.team, slot);
      break;
    }
    case 'beam': {
      st.angle = aim + side;
      if (st.timer < cd) break;
      st.timer = 0;
      const mx = me.x + Math.cos(st.angle) * (me.r + 10), my = me.y + Math.sin(st.angle) * (me.r + 10);
      const dir = Math.atan2(foe.y - my, foe.x - mx);
      const x2 = mx + Math.cos(dir) * w.reach, y2 = my + Math.sin(dir) * w.reach;
      emit(s, 'beam', mx, my, me.team, w.width, { x2, y2, color: w.color, part: id, slot });
      proc(s, me.team, slot);
      for (const f of foes) if (segHit(mx, my, x2, y2, f, w.width)) strike(s, me, f, w, mul, w.dmg * mul);
      break;
    }
    case 'pulse': {
      st.angle += DT * w.spin! * turn;
      if (st.timer < cd) break;
      st.timer = 0;
      emit(s, 'pulse', me.x, me.y, me.team, w.reach, { color: w.color, part: id, slot });
      proc(s, me.team, slot);
      for (const f of foes) if (near(f, me.x, me.y, w.reach)) strike(s, me, f, w, mul, w.dmg * mul, 'effect');
      break;
    }
    case 'bomb': {
      st.angle += DT * w.spin! * turn;
      const close = foes.some((f) => near(f, me.x, me.y, w.reach * 0.8));
      if (st.timer < cd && st.bumps < 4 && !(st.timer >= cd * 0.65 && close)) break;
      st.timer = 0;
      st.bumps = 0;
      emit(s, 'explode', me.x, me.y, me.team, w.reach, { part: id, slot });
      proc(s, me.team, slot);
      for (const f of foes) if (near(f, me.x, me.y, w.reach)) strike(s, me, f, w, mul, w.dmg * mul, 'effect');
      break;
    }
  }
}

export function updateWeapons(s: SimState, me: BallEntity): void {
  const l = s.loadouts[me.team];
  updateSlot(s, me, 0, l.weapon1);
  if (l.weapon2) updateSlot(s, me, 1, l.weapon2);
}

export function updateProjectiles(s: SimState): void {
  for (let i = s.projectiles.length - 1; i >= 0; i--) {
    const p = s.projectiles[i];
    p.age += DT;
    if (p.turnAt && p.age >= p.turnAt) {
      p.turnAt = 0;
      p.vx = -p.vx; p.vy = -p.vy;
      p.spent = false;
    }
    p.x += p.vx * DT; p.y += p.vy * DT; p.life -= DT;
    let dead = p.life <= 0;
    if (p.x < 0 || p.x > ARENA || p.y < 0 || p.y > ARENA) {
      if (p.bounce > 0) {
        p.bounce--;
        if (p.x < 0 || p.x > ARENA) p.vx = -p.vx;
        if (p.y < 0 || p.y > ARENA) p.vy = -p.vy;
        p.x = Math.max(0, Math.min(ARENA, p.x)); p.y = Math.max(0, Math.min(ARENA, p.y));
        p.spent = false;
      } else if (!p.turnAt) dead = true;
    }
    if (!dead) {
      for (const t of s.balls) {
        if (t.team === p.team || t.hp <= 0 || !near(t, p.x, p.y, p.r)) continue;
        const aura = t.decoy ? null : s.loadouts[t.team].aura;
        if (aura === 'mirror') {
          // bounced straight back and now ours
          p.team = t.team; p.vx = -p.vx; p.vy = -p.vy; p.life = Math.max(p.life, 0.8); p.spent = false; p.turnAt = 0;
          emit(s, 'block', p.x, p.y, t.team, 0);
          passiveProc(s, t.team, 'aura');
          break;
        }
        if (aura === 'magnet') {
          heal(s, t, 2 * lvOf(s, t.team, 'aura'));
          emit(s, 'block', p.x, p.y, t.team, 0);
          passiveProc(s, t.team, 'aura');
          dead = true;
          break;
        }
        if (p.spent) break;
        damage(s, p.team, t, p.dmg, p.kind in WEAPONS ? 'weapon' : 'effect');
        if (p.kind in WEAPONS) {
          const w = WEAPONS[p.kind as WeaponId];
          afflict(s, p.team, t, w, 1);
        }
        if (p.pierce) p.spent = true; else dead = true;
        break;
      }
    }
    if (dead) s.projectiles.splice(i, 1);
  }
}
