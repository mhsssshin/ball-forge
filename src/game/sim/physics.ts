/** Deterministic 60 Hz arena physics: elastic circles, walls, weapons and wall gimmicks. No DOM, clock or Math.random. */
import { DT } from '../../config';
import { BASES } from './data';
import { makeRng, next, range } from './rng';
import type { BallEntity, Loadout, SimEventType, SimState, Team } from './types';

export const ARENA = 600;
export const BALL_R = 40;
export const DECOY_R = 24;
export const CRUISE = 330;
export const MAX_PROJECTILES = 120;
export const MAX_ZONES_PER_TEAM = 4;
export const SUDDEN_DEATH_SEC = 18;

/** level 1..5 multipliers */
export const weaponMul = (lv: number): number => 1 + 0.12 * (lv - 1);
export const baseHpMul = (lv: number): number => 1 + 0.08 * (lv - 1);

export const maxHpOf = (l: Loadout): number => Math.round(BASES[l.base].hp * baseHpMul(l.levels.base) * l.hpScale);

export function makeBall(team: Team, l: Loadout, x: number, y: number): BallEntity {
  const hp = maxHpOf(l);
  return {
    team, decoy: false, x, y, vx: 0, vy: 0, r: BALL_R, mass: BASES[l.base].mass, hp, maxHp: hp,
    angle: team === 0 ? 0 : Math.PI, weaponCd: 0, timer: 0, contactCd: 0, stacks: 0, bumps: 0,
    poisonT: 0, poisonDps: 0, poisonTick: 0, slowT: 0, wallCd: 0, calm: 0, splitUsed: false,
  };
}

export function createSim(a: Loadout, b: Loadout, seed: number): SimState {
  return {
    rng: makeRng(seed), tick: 0, loadouts: [a, b],
    balls: [makeBall(0, a, ARENA * 0.5, ARENA * 0.78), makeBall(1, b, ARENA * 0.5, ARENA * 0.22)],
    projectiles: [], zones: [], events: [],
  };
}

export function launchBall(s: SimState, team: Team, angle: number): void {
  const b = s.balls[team];
  const v = CRUISE * BASES[s.loadouts[team].base].speed * 1.5;
  b.vx = Math.cos(angle) * v;
  b.vy = Math.sin(angle) * v;
}

export const mainBall = (s: SimState, team: Team): BallEntity => s.balls[team];

function emit(s: SimState, type: SimEventType, x: number, y: number, team: Team, amount = 0): void {
  s.events.push({ type, x, y, team, amount });
}

const sudden = (s: SimState): number => Math.max(0, s.tick * DT - SUDDEN_DEATH_SEC);
const foeOf = (t: Team): Team => (t === 0 ? 1 : 0);

export type DamageKind = 'collide' | 'weapon' | 'effect' | 'dot' | 'reflect';

/** every point of damage goes through here; `team` is the attacker. Returns the damage dealt. */
export function damage(s: SimState, team: Team, target: BallEntity, raw: number, kind: DamageKind): number {
  if (target.hp <= 0 || raw <= 0) return 0;
  const l = s.loadouts[team];
  const me = s.balls[team];
  let d = raw * l.dmgScale;
  if (l.base === 'glass' && kind !== 'reflect') d *= 1.45;
  if ((kind === 'collide' || kind === 'weapon') && l.gimmick === 'charge' && me.calm > 0.6) {
    const bonus = Math.min(1.6, me.calm * 0.3) * weaponMul(l.levels.gimmick);
    d *= 1 + bonus;
    emit(s, 'charge', target.x, target.y, team, bonus);
    me.calm = 0;
  }
  if (kind === 'collide' && !target.decoy && s.loadouts[target.team].base === 'iron') d *= 0.75;
  d *= 1 + sudden(s) * 0.12;
  d = Math.min(d, target.hp);
  target.hp -= d;
  emit(s, kind === 'dot' ? 'dot' : 'hit', target.x, target.y, team, d);
  if (l.base === 'vamp' && kind !== 'reflect' && me.hp > 0 && me.hp < me.maxHp) {
    const heal = Math.min(me.maxHp - me.hp, d * 0.18);
    me.hp += heal;
    emit(s, 'heal', me.x, me.y, team, heal);
  }
  if (target.hp <= 0.001) {
    target.hp = 0;
    emit(s, 'ko', target.x, target.y, target.team);
  }
  return d;
}

function push(b: BallEntity, fromX: number, fromY: number, power: number): void {
  const dx = b.x - fromX, dy = b.y - fromY;
  const d = Math.sqrt(dx * dx + dy * dy) || 1;
  b.vx += (dx / d) * power / b.mass;
  b.vy += (dy / d) * power / b.mass;
}

function addZone(s: SimState, team: Team, kind: 'venom' | 'web', x: number, y: number): void {
  const mine = s.zones.filter((z) => z.team === team && z.kind === kind);
  if (mine.length >= MAX_ZONES_PER_TEAM) s.zones.splice(s.zones.indexOf(mine[0]), 1);
  const lv = weaponMul(s.loadouts[team].levels.gimmick);
  const life = kind === 'venom' ? 3.5 : 5;
  s.zones.push({ team, kind, x, y, r: (kind === 'venom' ? 68 : 72) * (1 + (lv - 1) * 0.4), life, maxLife: life, tick: 0 });
  emit(s, 'zone', x, y, team);
}

/** fires the owner's wall gimmick at the contact point */
export function onWall(s: SimState, b: BallEntity, x: number, y: number): void {
  emit(s, 'wall', x, y, b.team, Math.sqrt(b.vx * b.vx + b.vy * b.vy));
  if (b.decoy || b.wallCd > 0) return;
  const l = s.loadouts[b.team];
  if (l.gimmick === 'shards') {
    const inward = Math.atan2(ARENA / 2 - y, ARENA / 2 - x);
    const foe = s.balls[foeOf(b.team)];
    const aim = Math.atan2(foe.y - y, foe.x - x);
    for (let i = 0; i < 3 && s.projectiles.length < MAX_PROJECTILES; i++) {
      const a = (i === 0 ? aim : inward) + range(s.rng, -0.7, 0.7) * (i === 0 ? 0.3 : 1);
      s.projectiles.push({ team: b.team, kind: 'shard', x, y, vx: Math.cos(a) * 430, vy: Math.sin(a) * 430, r: 9, dmg: 3 * weaponMul(l.levels.gimmick), life: 0.9 });
    }
    emit(s, 'shards', x, y, b.team);
    b.wallCd = 0.3;
  } else if (l.gimmick === 'venom') {
    addZone(s, b.team, 'venom', x, y);
    b.wallCd = 0.5;
  } else if (l.gimmick === 'web') {
    addZone(s, b.team, 'web', x, y);
    b.wallCd = 0.9;
  }
}

function walls(s: SimState, b: BallEntity): void {
  let cx = -1, cy = -1;
  if (b.x < b.r) { b.x = b.r; b.vx = Math.abs(b.vx); cx = 0; cy = b.y; }
  else if (b.x > ARENA - b.r) { b.x = ARENA - b.r; b.vx = -Math.abs(b.vx); cx = ARENA; cy = b.y; }
  if (b.y < b.r) { b.y = b.r; b.vy = Math.abs(b.vy); cx = b.x; cy = 0; }
  else if (b.y > ARENA - b.r) { b.y = ARENA - b.r; b.vy = -Math.abs(b.vy); cx = b.x; cy = ARENA; }
  if (cx >= 0) {
    if (!b.decoy && s.loadouts[b.team].weapon === 'bomb') b.bumps += 0.5;
    onWall(s, b, cx, cy);
  }
}

/** elastic circle-circle response; damages enemies on a hard enough contact */
export function collide(s: SimState, a: BallEntity, b: BallEntity): boolean {
  const dx = b.x - a.x, dy = b.y - a.y;
  const dist = Math.sqrt(dx * dx + dy * dy);
  const min = a.r + b.r;
  if (dist >= min) return false;
  const nx = dist > 0 ? dx / dist : 1, ny = dist > 0 ? dy / dist : 0;
  const overlap = min - dist, total = a.mass + b.mass;
  a.x -= nx * overlap * (b.mass / total); a.y -= ny * overlap * (b.mass / total);
  b.x += nx * overlap * (a.mass / total); b.y += ny * overlap * (a.mass / total);
  const rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
  if (rel <= 0) return true;
  const j = (2 * rel) / (1 / a.mass + 1 / b.mass); // 2x = restitution 1
  const ka = a.team !== b.team && !b.decoy && s.loadouts[b.team].base === 'heavy' ? 1.35 : 1;
  const kb = a.team !== b.team && !a.decoy && s.loadouts[a.team].base === 'heavy' ? 1.35 : 1;
  // perfectly elastic impulse; a heavy attacker throws the other ball 35% harder
  a.vx -= (nx * j * ka) / a.mass; a.vy -= (ny * j * ka) / a.mass;
  b.vx += (nx * j * kb) / b.mass; b.vy += (ny * j * kb) / b.mass;
  if (a.team === b.team || rel < 60 || a.contactCd > 0 || b.contactCd > 0) return true;
  a.contactCd = b.contactCd = 0.35;
  emit(s, 'collide', a.x + nx * a.r, a.y + ny * a.r, a.team, rel);
  const hit = (att: BallEntity, def: BallEntity): void => {
    const raw = (rel / 100) * (att.decoy ? 0.45 : 0.45 + 0.55 * att.mass);
    const dealt = damage(s, att.team, def, raw, 'collide');
    if (!def.decoy && s.loadouts[def.team].base === 'iron') damage(s, def.team, att, dealt * 0.2, 'reflect');
  };
  hit(a, b);
  hit(b, a);
  for (const [me, other] of [[a, b], [b, a]] as const) {
    if (!me.decoy && !other.decoy) me.calm = 0;
    if (!me.decoy && s.loadouts[me.team].weapon === 'bomb') me.bumps += 1;
  }
  return true;
}

function segHit(x1: number, y1: number, x2: number, y2: number, t: BallEntity, pad: number): boolean {
  const dx = x2 - x1, dy = y2 - y1;
  const len = dx * dx + dy * dy || 1;
  const k = Math.max(0, Math.min(1, ((t.x - x1) * dx + (t.y - y1) * dy) / len));
  const ex = t.x - (x1 + dx * k), ey = t.y - (y1 + dy * k);
  return ex * ex + ey * ey <= (t.r + pad) * (t.r + pad);
}

const near = (a: BallEntity, x: number, y: number, reach: number): boolean => {
  const dx = a.x - x, dy = a.y - y;
  return dx * dx + dy * dy <= (a.r + reach) * (a.r + reach);
};

export const BLADE_LEN = 46;
export const AXE_LEN = 64;
export const SHOCK_R = 112;
export const BOMB_R = 150;

export function updateWeapon(s: SimState, me: BallEntity): void {
  const l = s.loadouts[me.team];
  const mul = weaponMul(l.levels.weapon);
  const foes = s.balls.filter((b) => b.team !== me.team && b.hp > 0);
  me.weaponCd = Math.max(0, me.weaponCd - DT);
  me.timer += DT;
  switch (l.weapon) {
    case 'blade': {
      me.angle += DT * 6.5 * (1 + 0.1 * me.stacks);
      if (me.weaponCd > 0) break;
      for (let i = 0; i < 2; i++) {
        const a = me.angle + i * Math.PI, c = Math.cos(a), sn = Math.sin(a);
        const t = foes.find((f) => segHit(me.x + c * me.r, me.y + sn * me.r, me.x + c * (me.r + BLADE_LEN), me.y + sn * (me.r + BLADE_LEN), f, 6));
        if (!t) continue;
        damage(s, me.team, t, 5.5 * mul * (1 + 0.06 * me.stacks), 'weapon');
        push(t, me.x, me.y, 70);
        me.stacks = Math.min(8, me.stacks + 1);
        me.weaponCd = 0.45;
        break;
      }
      break;
    }
    case 'axe': {
      me.angle += DT * 3.4;
      if (me.weaponCd > 0) break;
      const c = Math.cos(me.angle), sn = Math.sin(me.angle);
      const t = foes.find((f) => segHit(me.x + c * me.r, me.y + sn * me.r, me.x + c * (me.r + AXE_LEN), me.y + sn * (me.r + AXE_LEN), f, 22));
      if (t) {
        damage(s, me.team, t, 17 * mul, 'weapon');
        push(t, me.x, me.y, 300);
        me.weaponCd = 1.0;
      }
      break;
    }
    case 'spike': {
      me.angle += DT * 1.8;
      if (me.weaponCd > 0) break;
      const t = foes.find((f) => near(f, me.x, me.y, me.r + 24));
      if (t) {
        damage(s, me.team, t, 4.5 * mul, 'weapon');
        t.poisonT = 2.6;
        t.poisonDps = 4 * mul;
        me.weaponCd = 0.8;
      }
      break;
    }
    case 'turret': {
      const foe = s.balls[foeOf(me.team)];
      me.angle = Math.atan2(foe.y - me.y, foe.x - me.x);
      if (me.timer >= 2.2 && s.projectiles.length < MAX_PROJECTILES) {
        me.timer = 0;
        for (const spread of [-0.09, 0.09]) {
          const a = me.angle + spread;
          s.projectiles.push({ team: me.team, kind: 'bullet', x: me.x + Math.cos(a) * (me.r + 14), y: me.y + Math.sin(a) * (me.r + 14), vx: Math.cos(a) * 540, vy: Math.sin(a) * 540, r: 10, dmg: 6 * mul, life: 1.6 });
        }
        emit(s, 'shot', me.x, me.y, me.team);
      }
      break;
    }
    case 'shock': {
      me.angle += DT * 4;
      if (me.timer >= 2.0) {
        me.timer = 0;
        emit(s, 'pulse', me.x, me.y, me.team, SHOCK_R);
        for (const f of foes) if (near(f, me.x, me.y, SHOCK_R)) { damage(s, me.team, f, 10.5 * mul, 'effect'); push(f, me.x, me.y, 160); }
      }
      break;
    }
    case 'bomb': {
      me.angle += DT * 2;
      const foeClose = foes.some((f) => near(f, me.x, me.y, BOMB_R * 0.8));
      if ((me.timer >= 3.4 || me.bumps >= 4 || (me.timer >= 2.2 && foeClose))) {
        me.timer = 0;
        me.bumps = 0;
        emit(s, 'explode', me.x, me.y, me.team, BOMB_R);
        for (const f of foes) if (near(f, me.x, me.y, BOMB_R)) { damage(s, me.team, f, 15 * mul, 'effect'); push(f, me.x, me.y, 380); }
      }
      break;
    }
  }
}

function updateProjectiles(s: SimState): void {
  for (let i = s.projectiles.length - 1; i >= 0; i--) {
    const p = s.projectiles[i];
    p.x += p.vx * DT; p.y += p.vy * DT; p.life -= DT;
    let dead = p.life <= 0 || p.x < 0 || p.y < 0 || p.x > ARENA || p.y > ARENA;
    if (!dead) {
      const t = s.balls.find((b) => b.team !== p.team && b.hp > 0 && near(b, p.x, p.y, p.r));
      if (t) { damage(s, p.team, t, p.dmg, 'effect'); dead = true; }
    }
    if (dead) s.projectiles.splice(i, 1);
  }
}

function updateZones(s: SimState): void {
  for (let i = s.zones.length - 1; i >= 0; i--) {
    const z = s.zones[i];
    z.life -= DT;
    z.tick = Math.max(0, z.tick - DT);
    for (const b of s.balls) {
      if (b.team === z.team || b.hp <= 0 || !near(b, z.x, z.y, z.r * 0.8)) continue;
      if (z.kind === 'web') {
        if (b.slowT <= 0) emit(s, 'web', b.x, b.y, z.team);
        b.slowT = 1.5;
      } else if (z.tick <= 0) {
        damage(s, z.team, b, 2.4 * weaponMul(s.loadouts[z.team].levels.gimmick), 'dot');
        z.tick = 0.4;
      }
    }
    if (z.life <= 0) s.zones.splice(i, 1);
  }
}

function trySplit(s: SimState, team: Team): void {
  const b = s.balls[team];
  if (s.loadouts[team].gimmick !== 'split' || b.splitUsed || b.hp <= 0 || b.hp > b.maxHp * 0.5) return;
  b.splitUsed = true;
  const a = next(s.rng) * Math.PI * 2;
  const hp = Math.round(24 * weaponMul(s.loadouts[team].levels.gimmick));
  const d = makeBall(team, s.loadouts[team], Math.min(ARENA - DECOY_R, Math.max(DECOY_R, b.x + Math.cos(a) * 66)), Math.min(ARENA - DECOY_R, Math.max(DECOY_R, b.y + Math.sin(a) * 66)));
  Object.assign(d, { decoy: true, r: DECOY_R, mass: 0.5, hp, maxHp: hp, vx: Math.cos(a) * 420, vy: Math.sin(a) * 420 });
  s.balls.push(d);
  emit(s, 'split', d.x, d.y, team);
}

/** advances the arena by one fixed tick; events of this tick are left in s.events */
export function stepSim(s: SimState): void {
  s.events.length = 0;
  s.tick++;
  const late = sudden(s);
  for (const b of s.balls) {
    if (b.hp <= 0) continue;
    b.contactCd = Math.max(0, b.contactCd - DT);
    b.wallCd = Math.max(0, b.wallCd - DT);
    b.slowT = Math.max(0, b.slowT - DT);
    b.calm += DT;
    if (b.poisonT > 0) {
      b.poisonT -= DT;
      b.poisonTick -= DT;
      if (b.poisonTick <= 0) {
        b.poisonTick = 0.5;
        damage(s, foeOf(b.team), b, b.poisonDps * 0.5, 'dot');
      }
    }
    // gentle homing keeps the two fighting; it ramps up in sudden death
    const foe = s.balls[foeOf(b.team)];
    const dx = foe.x - b.x, dy = foe.y - b.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
    const pull = 170 + late * 40;
    b.vx += (dx / d) * pull * DT;
    b.vy += (dy / d) * pull * DT;
    const cruise = CRUISE * BASES[s.loadouts[b.team].base].speed * (b.slowT > 0 ? 0.65 : 1) * (b.decoy ? 1.15 : 1);
    const v = Math.sqrt(b.vx * b.vx + b.vy * b.vy);
    if (v > 1) {
      const nv = v + (cruise - v) * (b.slowT > 0 ? 0.12 : 0.035);
      b.vx *= nv / v; b.vy *= nv / v;
    }
    b.x += b.vx * DT;
    b.y += b.vy * DT;
    walls(s, b);
  }
  for (let i = 0; i < s.balls.length; i++) {
    for (let k = i + 1; k < s.balls.length; k++) {
      if (s.balls[i].hp > 0 && s.balls[k].hp > 0) collide(s, s.balls[i], s.balls[k]);
    }
  }
  for (const team of [0, 1] as const) if (s.balls[team].hp > 0) updateWeapon(s, s.balls[team]);
  updateProjectiles(s);
  updateZones(s);
  trySplit(s, 0);
  trySplit(s, 1);
  s.balls = s.balls.filter((b) => !b.decoy || b.hp > 0);
}

/** FNV-1a over the rounded dynamic state: equal seeds and inputs must give equal hashes */
export function hashSim(s: SimState): string {
  const parts: number[] = [s.tick, s.rng.s];
  for (const b of s.balls) parts.push(b.x, b.y, b.vx, b.vy, b.hp, b.angle);
  for (const p of s.projectiles) parts.push(p.x, p.y);
  for (const z of s.zones) parts.push(z.x, z.y, z.life);
  let h = 0x811c9dc5;
  for (const c of parts.map((n) => Math.round(n * 1000)).join(',')) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193);
  return (h >>> 0).toString(16).padStart(8, '0');
}
