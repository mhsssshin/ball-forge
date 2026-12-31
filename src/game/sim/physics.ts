/**
 * Deterministic 60 Hz arena. Balls move in straight lines at their own constant speed and only change
 * heading by mirror reflection (walls, balls) or an instant part effect. No drift, gravity or homing.
 */
import { DT } from '../../config';
import { updateAura } from './auras';
import { ARENA, BALL_R, DASH_GUARD, DASH_RAM, damage, emit, foeOf, knock, lvOf, maxHpOf, offAxis, passiveProc, retune } from './core';
import { BASES, WEAPONS } from './data';
import { makeRng } from './rng';
import { updateProjectiles, updateWeapons } from './weapons';
import { onWall, updateZones } from './walls';
import type { BallEntity, Loadout, SimState, Team, WeaponState } from './types';

export * from './core';
export { AURA_REACH, updateAura } from './auras';
export { MAX_PROJECTILES, thrustAt, updateProjectiles, updateWeapons, weaponCooldown } from './weapons';
export { cooldown01 } from './cooldown';
export { MAX_ZONES_PER_KIND, onWall, updateZones } from './walls';

const slotState = (l: Loadout, i: 0 | 1, facing: number): WeaponState => {
  const id = i === 0 ? l.weapon1 : l.weapon2;
  // the second gun starts half a cycle late so the two do not fire as one
  return { angle: facing + i * (Math.PI / 2), cd: 0, timer: i === 1 && id ? WEAPONS[id].cd * 0.5 : 0, stacks: 0, bumps: 0 };
};

export function makeBall(team: Team, l: Loadout, x: number, y: number): BallEntity {
  const hp = maxHpOf(l);
  const facing = team === 0 ? 0 : Math.PI;
  return {
    team, decoy: false, x, y, vx: 0, vy: 0, r: BALL_R, mass: BASES[l.base].mass, hp, maxHp: hp, shield: 0,
    slots: [slotState(l, 0, facing), slotState(l, 1, facing)],
    auraT: 0, auraCd: 0, contactCd: 0, wallCd: 0, baseProc: 0, auraProc: 0, poisonT: 0, poisonDps: 0, burnT: 0, burnDps: 0, dotTick: 0,
    slowT: 0, boostT: 0, dashT: 0, charge: 0, calm: 0, life: 0,
  };
}

export function createSim(a: Loadout, b: Loadout, seed: number): SimState {
  const s: SimState = {
    rng: makeRng(seed), tick: 0, loadouts: [a, b],
    balls: [makeBall(0, a, ARENA * 0.5, ARENA * 0.78), makeBall(1, b, ARENA * 0.5, ARENA * 0.22)],
    projectiles: [], zones: [], events: [], sparks: [0, 0],
  };
  // a shield bearer starts the round with it up
  for (const x of s.balls) if (s.loadouts[x.team].aura === 'shield') x.shield = 16 * lvOf(s, x.team, 'aura');
  return s;
}

export function launchBall(s: SimState, team: Team, angle: number): void {
  const b = s.balls[team];
  b.vx = Math.cos(angle);
  b.vy = Math.sin(angle);
  offAxis(b);
  retune(s, b);
}

/** mirrors the ball off the walls; speed and the other velocity component are untouched */
function walls(s: SimState, b: BallEntity): void {
  let cx = -1, cy = -1;
  if (b.x < b.r) { b.x = 2 * b.r - b.x; b.vx = Math.abs(b.vx); cx = 0; cy = b.y; }
  else if (b.x > ARENA - b.r) { b.x = 2 * (ARENA - b.r) - b.x; b.vx = -Math.abs(b.vx); cx = ARENA; cy = b.y; }
  if (b.y < b.r) { b.y = 2 * b.r - b.y; b.vy = Math.abs(b.vy); cx = b.x; cy = 0; }
  else if (b.y > ARENA - b.r) { b.y = ARENA - b.r - (b.y - (ARENA - b.r)); b.vy = -Math.abs(b.vy); cx = b.x; cy = ARENA; }
  if (cx >= 0) {
    if (!b.decoy) for (const st of b.slots) st.bumps += 0.5;
    onWall(s, b, cx, cy);
  }
}

/** equal-speed bounce: each ball mirrors its heading off the contact line; damage on a hard enough hit */
export function collide(s: SimState, a: BallEntity, b: BallEntity): boolean {
  const dx = b.x - a.x, dy = b.y - a.y;
  const dist = Math.sqrt(dx * dx + dy * dy);
  const min = a.r + b.r;
  if (dist >= min) return false;
  const nx = dist > 0 ? dx / dist : 1, ny = dist > 0 ? dy / dist : 0;
  const overlap = min - dist, total = a.mass + b.mass;
  const clampIn = (o: BallEntity): void => {
    o.x = Math.max(o.r, Math.min(ARENA - o.r, o.x));
    o.y = Math.max(o.r, Math.min(ARENA - o.r, o.y));
  };
  a.x -= nx * overlap * (b.mass / total); a.y -= ny * overlap * (b.mass / total);
  b.x += nx * overlap * (a.mass / total); b.y += ny * overlap * (a.mass / total);
  clampIn(a); clampIn(b);
  const rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
  if (rel <= 0) return true;
  const an = a.vx * nx + a.vy * ny, bn = b.vx * nx + b.vy * ny;
  if (an > 0) { a.vx -= 2 * an * nx; a.vy -= 2 * an * ny; offAxis(a); }
  if (bn < 0) { b.vx -= 2 * bn * nx; b.vy -= 2 * bn * ny; offAxis(b); }
  if (a.team === b.team || rel < 60 || a.contactCd > 0 || b.contactCd > 0) return true;
  a.contactCd = b.contactCd = 0.35;
  emit(s, 'collide', a.x + nx * a.r, a.y + ny * a.r, a.team, rel);
  // read before either hit: both halves of a ram see the same dash
  const dashing = [a, b].filter((o) => o.dashT > 0 && !o.decoy);
  const hit = (att: BallEntity, def: BallEntity): void => {
    let raw = (rel / 100) * (att.decoy ? 0.45 : 0.45 + 0.55 * att.mass);
    if (!def.decoy && dashing.includes(att)) raw *= DASH_RAM;
    if (!att.decoy && dashing.includes(def)) raw *= DASH_GUARD;
    const dealt = damage(s, att.team, def, raw, 'collide');
    if (def.decoy) return;
    const l = s.loadouts[def.team];
    if (l.base === 'iron') { passiveProc(s, def.team, 'base'); damage(s, def.team, att, dealt * 0.2, 'reflect'); }
    if (l.aura === 'thorns') { passiveProc(s, def.team, 'aura'); damage(s, def.team, att, (dealt * 0.45 + 2) * lvOf(s, def.team, 'aura'), 'reflect'); }
  };
  hit(a, b);
  hit(b, a);
  for (const o of dashing) {
    if ((o === a ? b : a).decoy) continue;
    o.dashT = 0;
    emit(s, 'dash', a.x + nx * a.r, a.y + ny * a.r, o.team, 1);
  }
  for (const [me, other] of [[a, b], [b, a]] as const) {
    if (me.decoy) continue;
    if (!other.decoy) me.calm = 0;
    for (const st of me.slots) st.bumps += 1;
  }
  return true;
}

function status(s: SimState, b: BallEntity): void {
  b.contactCd = Math.max(0, b.contactCd - DT);
  b.wallCd = Math.max(0, b.wallCd - DT);
  b.auraCd = Math.max(0, b.auraCd - DT);
  b.baseProc = Math.max(0, b.baseProc - DT);
  b.auraProc = Math.max(0, b.auraProc - DT);
  b.slowT = Math.max(0, b.slowT - DT);
  b.boostT = Math.max(0, b.boostT - DT);
  b.dashT = Math.max(0, b.dashT - DT);
  b.calm += DT;
  if (b.poisonT <= 0 && b.burnT <= 0) return;
  b.poisonT = Math.max(0, b.poisonT - DT);
  b.burnT = Math.max(0, b.burnT - DT);
  b.dotTick -= DT;
  if (b.dotTick <= 0) {
    b.dotTick = 0.5;
    const dps = (b.poisonT > 0 ? b.poisonDps : 0) + (b.burnT > 0 ? b.burnDps : 0);
    damage(s, foeOf(b.team), b, dps * 0.5, 'dot');
  }
}

/** advances the arena by one fixed tick; events of this tick are left in s.events */
export function stepSim(s: SimState): void {
  s.events.length = 0;
  s.tick++;
  for (const b of s.balls) {
    if (b.hp <= 0) continue;
    status(s, b);
    if (b.decoy && (b.life -= DT) <= 0) b.hp = 0;
    retune(s, b);
    b.x += b.vx * DT;
    b.y += b.vy * DT;
    walls(s, b);
  }
  for (let i = 0; i < s.balls.length; i++) {
    for (let k = i + 1; k < s.balls.length; k++) {
      if (s.balls[i].hp > 0 && s.balls[k].hp > 0) collide(s, s.balls[i], s.balls[k]);
    }
  }
  for (const team of [0, 1] as const) {
    const b = s.balls[team];
    if (b.hp <= 0) continue;
    updateWeapons(s, b);
    updateAura(s, b);
  }
  updateProjectiles(s);
  updateZones(s);
  s.balls = s.balls.filter((b) => !b.decoy || b.hp > 0);
  // effects above may have changed a speed modifier
  for (const b of s.balls) if (b.vx || b.vy) retune(s, b);
}

/** exported for tests and part effects that turn a ball */
export { knock };

/** FNV-1a over the rounded dynamic state: equal seeds and inputs must give equal hashes */
export function hashSim(s: SimState): string {
  const parts: number[] = [s.tick, s.rng.s, s.sparks[0], s.sparks[1]];
  for (const b of s.balls) parts.push(b.x, b.y, b.vx, b.vy, b.hp, b.shield, b.charge, b.slowT, b.poisonT, b.burnT, b.slots[0].angle, b.slots[1].angle);
  for (const p of s.projectiles) parts.push(p.x, p.y, p.dmg);
  for (const z of s.zones) parts.push(z.x, z.y, z.r, z.life);
  let h = 0x811c9dc5;
  for (const c of parts.map((n) => Math.round(n * 1000)).join(',')) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193);
  return (h >>> 0).toString(16).padStart(8, '0');
}
