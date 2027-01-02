/**
 * Horde Challenge: one preset against 1,000 foes in a cross shaped arena.
 * A sim of its own (the 1v1 sim is not touched): fixed 60 Hz ticks, a seeded rng, every object allocated
 * up front and a spatial grid for all area checks. Part numbers are the 1v1 ones from data.ts; the wall and
 * body numbers that live inside walls.ts / auras.ts / core.ts are repeated here with the same values.
 * No DOM, clock or Math.random.
 */
import { DT } from '../../config';
import { AURA_PERIOD, AURA_REACH } from './auras';
import { BALL_R, CRUISE, REACTIVE_CD, maxHpOf, partMul } from './core';
import { BASES, WALLS, WEAPONS, type WeaponDef } from './data';
import { makeRng, next, type Rng } from './rng';
import type { Loadout, SaveData, WallId, WeaponId } from './types';

// ---------- arena ----------
export const WORLD = 900;
export const PLAZA_MIN = 250;
export const PLAZA_MAX = 650;
export const LANE_MIN = 340;
export const LANE_MAX = 560;
/** top, bottom, left, right */
export const GATES: readonly { x: number; y: number }[] = [{ x: 450, y: 0 }, { x: 450, y: 900 }, { x: 0, y: 450 }, { x: 900, y: 450 }];
export const inCross = (x: number, y: number): boolean =>
  x >= 0 && x <= WORLD && y >= 0 && y <= WORLD && ((x >= LANE_MIN && x <= LANE_MAX) || (y >= LANE_MIN && y <= LANE_MAX) || (x >= PLAZA_MIN && x <= PLAZA_MAX && y >= PLAZA_MIN && y <= PLAZA_MAX));

// ---------- numbers ----------
export const CAP_MOBILE = 80;
export const CAP_DESKTOP = 120;
export const CLEAR_GOAL = 1000;
export const ENDLESS_GOAL = 10000;
export const MILESTONES = [1000, 2500, 5000, 10000] as const;
/** the Nth foe of the run that is a mini-boss */
export const BOSS_AT = [100, 250, 500, 1000] as const;
export const WAVE_SIZE = 25;
export const HP_GROWTH = 1.06;
export const HP_MUL_CAP = 6;
export const HP_MUL_CAP_ENDLESS = 14;
export const SAVE_COIN_CAP = 150;
export const MAX_COINS = 240;
export const MAX_SHOTS = 120;
export const MAX_ZONES = 32;
export const MAX_EVENTS = 96;
const ZONES_PER_KIND = 4;
/** seconds the ball cannot be hit again after a contact hit */
export const HURT_GRACE = 0.6;

export type FoeKind = 'grunt' | 'runner' | 'brute' | 'mini-boss';
export const FOE_KINDS: readonly FoeKind[] = ['grunt', 'runner', 'brute', 'mini-boss'];
export const FOE_STATS: Record<FoeKind, { r: number; hp: number; speed: number; dmg: number }> = {
  grunt: { r: 17, hp: 8, speed: 80, dmg: 2.5 },
  runner: { r: 13, hp: 5, speed: 138, dmg: 2 },
  brute: { r: 27, hp: 38, speed: 48, dmg: 7 },
  'mini-boss': { r: 42, hp: 240, speed: 56, dmg: 12 },
};

export interface HordeFoe {
  id: number; kind: FoeKind; x: number; y: number; vx: number; vy: number; r: number; hp: number; maxHp: number; speed: number; dmg: number;
  state: 'free' | 'alive';
  /** knockback velocity, decays */
  kx: number; ky: number;
  /** re-hit clocks: weapon 1, weapon 2, ram, own attack */
  cd1: number; cd2: number; ram: number; bite: number;
  poisonT: number; poisonDps: number; burnT: number; burnDps: number; slowT: number; dot: number; flash: number;
}

export interface HordeCoin { live: boolean; x: number; y: number; vx: number; vy: number; age: number }
export interface HordeShot { live: boolean; kind: WeaponId | WallId; slot: number; x: number; y: number; vx: number; vy: number; r: number; dmg: number; life: number; age: number; pierce: number; bounce: number; turnAt: number; last: number; last2: number }
export interface HordeZone { live: boolean; kind: WallId; x: number; y: number; r: number; life: number; maxLife: number; tick: number; fuse: number; angle: number; order: number }

export type HordeEventType = 'kill' | 'hit' | 'hurt' | 'pulse' | 'explode' | 'beam' | 'arc' | 'shot' | 'wall' | 'gate' | 'milestone' | 'boss' | 'coin' | 'tier' | 'tech' | 'clear' | 'dead';
export interface HordeEvent { type: HordeEventType; x: number; y: number; x2: number; y2: number; val: number; color: string }

export type TechId = 'spin' | 'pierce' | 'leech' | 'radius';
export const TECHS: readonly TechId[] = ['spin', 'pierce', 'leech', 'radius'];
/** RARE and EPIC: damage, cooldown and reach multipliers, extra pierce */
export const TIER_STATS = [
  { dmg: 1, cd: 1, reach: 1, pierce: 0 },
  { dmg: 1.4, cd: 0.85, reach: 1.15, pierce: 0 },
  { dmg: 2, cd: 0.72, reach: 1.3, pierce: 1 },
] as const;

/** 40, 90, 200, 440, then x2.2 rounded to tens */
export function buyCost(bought: number): number {
  const first = [40, 90, 200, 440];
  if (bought < first.length) return first[Math.max(0, bought)];
  let c = first[first.length - 1];
  for (let i = first.length; i <= bought; i++) c = Math.round((c * 2.2) / 10) * 10;
  return c;
}

export type KillSource = 'weapon1' | 'weapon2' | 'ram' | 'status' | 'wall' | 'body';

export interface HordeRun {
  rng: Rng;
  seed: number;
  loadout: Loadout;
  presetId: string;
  cap: number;
  endless: boolean;
  phase: 'run' | 'clear' | 'over';
  /** test switch: the ball takes no damage (load test) */
  invincible: boolean;
  tick: number;
  // the ball
  x: number; y: number; vx: number; vy: number; r: number; hp: number; maxHp: number; shield: number;
  boostT: number; charge: number; calm: number; wallCd: number; auraT: number; auraCd: number; hurtT: number;
  /** weapon slots */
  angle: [number, number]; timer: [number, number]; bumps: [number, number]; stacks: [number, number];
  // foes
  foes: HordeFoe[];
  alive: number;
  spawned: number;
  spawnT: number;
  kills: number;
  wave: number;
  killsBy: Record<KillSource, number>;
  // pools
  coins: HordeCoin[];
  shots: HordeShot[];
  zones: HordeZone[];
  zoneOrder: number;
  decoy: { life: number; x: number; y: number; vx: number; vy: number };
  events: HordeEvent[];
  eventCount: number;
  // run-only economy
  purse: number;
  upgrades: number;
  techs: number;
  tiers: [number, number];
  tech: Record<TechId, number>;
  /** save coins already paid out for this run */
  paid: number;
  /** this run's 1,000 clear is in the save */
  counted: boolean;
  // spatial grid
  head: Int16Array;
  link: Int16Array;
  found: Int16Array;
}

export const CELL = 72;
const COLS = Math.ceil(WORLD / CELL);

/** FNV-1a of the build: same parts and levels, same number */
export function fingerprint(l: Loadout): number {
  const text = [l.base, l.weapon1, l.weapon2, l.aura, l.wall, l.levels.base, l.levels.weapon1, l.levels.weapon2, l.levels.aura, l.levels.wall].join('|');
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return h >>> 0;
}
export const runSeed = (l: Loadout, runIndex: number): number => (fingerprint(l) ^ Math.imul(runIndex + 1, 0x9e3779b1)) >>> 0;

const newFoe = (id: number): HordeFoe => ({ id, kind: 'grunt', x: 0, y: 0, vx: 0, vy: 0, r: 0, hp: 0, maxHp: 0, speed: 0, dmg: 0, state: 'free', kx: 0, ky: 0, cd1: 0, cd2: 0, ram: 0, bite: 0, poisonT: 0, poisonDps: 0, burnT: 0, burnDps: 0, slowT: 0, dot: 0, flash: 0 });

export interface HordeOptions { presetId?: string; runIndex?: number; cap?: number; endless?: boolean; invincible?: boolean; seed?: number }

export function createHorde(loadout: Loadout, o: HordeOptions = {}): HordeRun {
  const seed = o.seed ?? runSeed(loadout, o.runIndex ?? 0);
  const rng = makeRng(seed);
  const cap = Math.max(1, Math.min(CAP_DESKTOP, o.cap ?? CAP_MOBILE));
  const a = next(rng) * Math.PI * 2;
  const v = CRUISE * BASES[loadout.base].speed;
  const hp = maxHpOf(loadout);
  const w2 = loadout.weapon2;
  return {
    rng, seed, loadout, presetId: o.presetId ?? 'p1', cap, endless: !!o.endless, phase: 'run', invincible: !!o.invincible, tick: 0,
    x: WORLD / 2, y: WORLD / 2, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: BALL_R, hp, maxHp: hp,
    shield: loadout.aura === 'shield' ? 16 * partMul(loadout.levels.aura) : 0,
    boostT: 0, charge: 0, calm: 0, wallCd: 0, auraT: 0, auraCd: 0, hurtT: 1.5,
    angle: [0, Math.PI / 2], timer: [0, w2 ? WEAPONS[w2].cd * 0.5 : 0], bumps: [0, 0], stacks: [0, 0],
    foes: Array.from({ length: cap }, (_, i) => newFoe(i)), alive: 0, spawned: 0, spawnT: 0, kills: 0, wave: 1,
    killsBy: { weapon1: 0, weapon2: 0, ram: 0, status: 0, wall: 0, body: 0 },
    coins: Array.from({ length: MAX_COINS }, () => ({ live: false, x: 0, y: 0, vx: 0, vy: 0, age: 0 })),
    shots: Array.from({ length: MAX_SHOTS }, () => ({ live: false, kind: 'turret' as WeaponId, slot: 0, x: 0, y: 0, vx: 0, vy: 0, r: 0, dmg: 0, life: 0, age: 0, pierce: 0, bounce: 0, turnAt: 0, last: -1, last2: -1 })),
    zones: Array.from({ length: MAX_ZONES }, () => ({ live: false, kind: 'venom' as WallId, x: 0, y: 0, r: 0, life: 0, maxLife: 0, tick: 0, fuse: 0, angle: 0, order: 0 })),
    zoneOrder: 0,
    decoy: { life: 0, x: 0, y: 0, vx: 0, vy: 0 },
    events: Array.from({ length: MAX_EVENTS }, () => ({ type: 'hit' as HordeEventType, x: 0, y: 0, x2: 0, y2: 0, val: 0, color: '' })),
    eventCount: 0,
    purse: 0, upgrades: 0, techs: 0, tiers: [0, 0], tech: { spin: 0, pierce: 0, leech: 0, radius: 0 }, paid: 0, counted: false,
    head: new Int16Array(COLS * COLS), link: new Int16Array(cap), found: new Int16Array(cap),
  };
}

// ---------- events ----------
/** the oldest events of a crowded tick are dropped, never grown */
export function emit(h: HordeRun, type: HordeEventType, x: number, y: number, val = 0, color = '', x2 = 0, y2 = 0): void {
  if (h.eventCount >= MAX_EVENTS) return;
  const e = h.events[h.eventCount++];
  e.type = type; e.x = x; e.y = y; e.val = val; e.color = color; e.x2 = x2; e.y2 = y2;
}

// ---------- spatial grid ----------
const cellOf = (v: number): number => Math.max(0, Math.min(COLS - 1, Math.floor(v / CELL)));

export function buildGrid(h: HordeRun): void {
  h.head.fill(-1);
  for (let i = 0; i < h.foes.length; i++) {
    const f = h.foes[i];
    if (f.state !== 'alive') continue;
    const c = cellOf(f.y) * COLS + cellOf(f.x);
    h.link[i] = h.head[c];
    h.head[c] = i;
  }
}

/** biggest foe radius: a box query is widened by it */
const FOE_R_MAX = FOE_STATS['mini-boss'].r;

/** foes whose centre cell touches the box; returns how many indices are in `h.found` */
export function queryBox(h: HordeRun, x1: number, y1: number, x2: number, y2: number): number {
  let n = 0;
  const cx1 = cellOf(x1 - FOE_R_MAX), cx2 = cellOf(x2 + FOE_R_MAX), cy2 = cellOf(y2 + FOE_R_MAX);
  for (let cy = cellOf(y1 - FOE_R_MAX); cy <= cy2; cy++) {
    for (let cx = cx1; cx <= cx2; cx++) {
      for (let i = h.head[cy * COLS + cx]; i >= 0; i = h.link[i]) if (h.foes[i].state === 'alive') h.found[n++] = i;
    }
  }
  return n;
}

const queryCircle = (h: HordeRun, x: number, y: number, r: number): number => queryBox(h, x - r, y - r, x + r, y + r);

const touches = (f: HordeFoe, x: number, y: number, reach: number): boolean => {
  const dx = f.x - x, dy = f.y - y, m = f.r + reach;
  return dx * dx + dy * dy <= m * m;
};

/** how far along the segment the foe is hit, or -1 */
function segT(f: HordeFoe, x1: number, y1: number, x2: number, y2: number, pad: number): number {
  const dx = x2 - x1, dy = y2 - y1;
  const len = dx * dx + dy * dy || 1;
  const k = Math.max(0, Math.min(1, ((f.x - x1) * dx + (f.y - y1) * dy) / len));
  const ex = f.x - (x1 + dx * k), ey = f.y - (y1 + dy * k);
  return ex * ex + ey * ey <= (f.r + pad) * (f.r + pad) ? k : -1;
}

export function nearestFoe(h: HordeRun, x: number, y: number, within = Infinity): HordeFoe | null {
  let best: HordeFoe | null = null, at = within * within;
  for (const f of h.foes) {
    if (f.state !== 'alive') continue;
    const dx = f.x - x, dy = f.y - y, d = dx * dx + dy * dy;
    if (d < at) { at = d; best = f; }
  }
  return best;
}

// ---------- damage ----------
export const hpMulOf = (wave: number, endless: boolean): number => Math.min(endless ? HP_MUL_CAP_ENDLESS : HP_MUL_CAP, Math.pow(HP_GROWTH, wave - 1));

const radiusMul = (h: HordeRun): number => 1 + 0.25 * h.tech.radius;
const auraLv = (h: HordeRun): number => partMul(h.loadout.levels.aura);
const wallLv = (h: HordeRun): number => partMul(h.loadout.levels.wall);

function heal(h: HordeRun, amount: number): void {
  if (h.hp > 0 && amount > 0) h.hp = Math.min(h.maxHp, h.hp + amount);
}

function dropCoins(h: HordeRun, x: number, y: number): void {
  const n = 1 + Math.floor(next(h.rng) * 3);
  let placed = 0;
  for (let i = 0; i < h.coins.length && placed < n; i++) {
    const c = h.coins[i];
    if (c.live) continue;
    const a = next(h.rng) * Math.PI * 2;
    c.live = true; c.x = x; c.y = y; c.vx = Math.cos(a) * 140; c.vy = Math.sin(a) * 140; c.age = 0;
    placed++;
  }
  // a full pool pays straight into the purse
  if (placed < n) gain(h, n - placed);
}

/** gold plate: +50% run coins */
function gain(h: HordeRun, n: number): void {
  h.purse += h.loadout.aura === 'gold' ? n * 1.5 : n;
}

function kill(h: HordeRun, f: HordeFoe, by: KillSource): void {
  f.state = 'free';
  h.alive--;
  h.kills++;
  h.killsBy[by]++;
  emit(h, 'kill', f.x, f.y, f.r);
  dropCoins(h, f.x, f.y);
  if (h.tech.leech) heal(h, f.maxHp * 0.02 * h.tech.leech);
  // the stretch milestones; the 1,000 one is the clear itself
  if (h.endless && h.kills > CLEAR_GOAL && (MILESTONES as readonly number[]).includes(h.kills)) emit(h, 'clear', h.x, h.y, h.kills);
  const wave = 1 + Math.floor(h.kills / WAVE_SIZE);
  if (wave !== h.wave) {
    h.wave = wave;
    emit(h, 'milestone', h.x, h.y, h.kills);
  }
}

/**
 * Every point of damage to a foe. `direct` hits (ball, weapons) spend the wall charge. Damage modifiers and
 * lifesteal are those of core.ts damage().
 */
export function hurtFoe(h: HordeRun, f: HordeFoe, raw: number, by: KillSource, direct: boolean): number {
  if (f.state !== 'alive' || raw <= 0) return 0;
  const l = h.loadout;
  let d = raw * l.dmgScale;
  if (l.base === 'glass') d *= 1.45;
  if (by === 'ram' && l.base === 'heavy') d *= 1.25;
  if (by === 'ram' && l.aura === 'booster') d *= 1.15;
  if ((by === 'weapon1' || by === 'weapon2') && l.aura === 'resonance') d *= 1.2 * (1 + (auraLv(h) - 1) * 0.4);
  if (l.aura === 'chargering') d *= 1 + Math.min(0.6, h.calm * 0.06) * auraLv(h);
  if (direct && h.charge > 0) {
    d *= 1 + h.charge * 0.25 * wallLv(h);
    h.charge = 0;
  }
  const dealt = Math.min(d, f.hp);
  f.hp -= dealt;
  f.flash = 0.12;
  const leech = (l.base === 'vamp' ? 0.18 : 0) + (l.aura === 'vampaura' ? 0.15 * auraLv(h) : 0);
  if (leech > 0) heal(h, dealt * leech);
  if (f.hp <= 0.001) kill(h, f, by);
  else if (by !== 'status') emit(h, 'hit', f.x, f.y, dealt);
  return dealt;
}

function knockFoe(f: HordeFoe, fromX: number, fromY: number, strength: number): void {
  const dx = f.x - fromX, dy = f.y - fromY;
  const d = Math.sqrt(dx * dx + dy * dy) || 1;
  const v = (strength * 320) / (f.kind === 'mini-boss' ? 4 : f.kind === 'brute' ? 2 : 1);
  f.kx = (dx / d) * v; f.ky = (dy / d) * v;
}

/** the ball is hit; `from` is the biting foe */
function hurtBall(h: HordeRun, raw: number, from: HordeFoe): void {
  const l = h.loadout;
  h.hurtT = HURT_GRACE;
  if (l.aura === 'shadow' && next(h.rng) < 0.28) return;
  let d = raw;
  if (l.base === 'iron') d *= 0.75;
  if (l.aura === 'stone') d *= 1 - 0.22 * Math.min(1.5, auraLv(h));
  else if (l.aura === 'gold') d *= 0.92;
  const full = d;
  if (h.shield > 0) {
    const soaked = Math.min(h.shield, d);
    h.shield -= soaked;
    d -= soaked;
  }
  if (!h.invincible) h.hp = Math.max(0, h.hp - d);
  h.calm = 0;
  emit(h, 'hurt', h.x, h.y, full);
  if (l.base === 'iron') hurtFoe(h, from, full * 0.2, 'body', false);
  if (l.aura === 'thorns') hurtFoe(h, from, (full * 0.45 + 2) * auraLv(h), 'body', false);
  // reactive armour answers a heavy blow with a blast of its own
  if (l.aura === 'reactive' && full >= 6 && h.auraCd <= 0 && h.hp > 0) {
    h.auraCd = REACTIVE_CD;
    blastAt(h, h.x, h.y, 150 * radiusMul(h), 11 * auraLv(h), 'body', 0.8);
  }
}

function blastAt(h: HordeRun, x: number, y: number, r: number, dmg: number, by: KillSource, knock: number): void {
  emit(h, 'explode', x, y, r);
  const n = queryCircle(h, x, y, r);
  for (let i = 0; i < n; i++) {
    const f = h.foes[h.found[i]];
    if (!touches(f, x, y, r)) continue;
    knockFoe(f, x, y, knock);
    hurtFoe(h, f, dmg, by, false);
  }
}

// ---------- weapons ----------
const slotBy = (i: number): KillSource => (i === 0 ? 'weapon1' : 'weapon2');

/** what a weapon does to one foe: damage, status, knockback, lifesteal */
function strike(h: HordeRun, f: HordeFoe, w: WeaponDef, i: number, mul: number, dmg: number, direct = true): void {
  const dealt = hurtFoe(h, f, dmg, slotBy(i), direct);
  if (w.leech) heal(h, dealt * w.leech);
  if (f.state !== 'alive') return;
  if (w.poison) { f.poisonT = 2.6; f.poisonDps = w.poison * mul; }
  if (w.burn) { f.burnT = 2; f.burnDps = w.burn * mul; }
  if (w.slow) f.slowT = Math.max(f.slowT, w.slow);
  if (w.knock) knockFoe(f, h.x, h.y, w.knock);
  if (w.yank) knockFoe(f, h.x, h.y, -0.8);
}

export interface WeaponNumbers { dmg: number; cd: number; reach: number; pierce: number; mul: number; spin: number }

/** the numbers of weapon slot `i` right now: data.ts x part level, x the run's temporary upgrades */
export function weaponNumbers(h: HordeRun, i: 0 | 1): WeaponNumbers | null {
  const l = h.loadout;
  const id = i === 0 ? l.weapon1 : l.weapon2;
  if (!id) return null;
  const w = WEAPONS[id];
  const mul = partMul(l.levels[i === 0 ? 'weapon1' : 'weapon2']);
  const tier = TIER_STATS[h.tiers[i]];
  const haste = l.aura === 'berserk' && h.hp <= h.maxHp * 0.5 ? 0.6 : l.aura === 'resonance' ? 0.9 : 1;
  const area = w.kind === 'pulse' || w.kind === 'bomb' ? radiusMul(h) : 1;
  return {
    mul,
    dmg: w.dmg * mul * tier.dmg,
    cd: w.cd * haste * tier.cd,
    reach: w.reach * tier.reach * area,
    pierce: tier.pierce + h.tech.pierce + (w.pierce || w.tags.includes('pierce') ? 99 : 0),
    spin: (w.spin ?? 0) * (1 + 0.2 * h.tech.spin),
  };
}

export function shoot(h: HordeRun, kind: HordeShot['kind'], slot: number, x: number, y: number, angle: number, speed: number, r: number, dmg: number, life: number, pierce = 0, bounce = 0, turnAt = 0): void {
  for (let i = 0; i < h.shots.length; i++) {
    const p = h.shots[i];
    if (p.live) continue;
    p.live = true; p.kind = kind; p.slot = slot; p.x = x; p.y = y; p.vx = Math.cos(angle) * speed; p.vy = Math.sin(angle) * speed;
    p.r = r; p.dmg = dmg; p.life = life; p.age = 0; p.pierce = pierce; p.bounce = bounce; p.turnAt = turnAt; p.last = -1; p.last2 = -1;
    return;
  }
}

/** the first `hits` foes along a line take the strike, nearest first */
function line(h: HordeRun, x1: number, y1: number, x2: number, y2: number, pad: number, hits: number, w: WeaponDef, i: number, mul: number, dmg: number): number {
  const n = queryBox(h, Math.min(x1, x2) - pad, Math.min(y1, y2) - pad, Math.max(x1, x2) + pad, Math.max(y1, y2) + pad);
  let m = 0;
  for (let k = 0; k < n; k++) if (segT(h.foes[h.found[k]], x1, y1, x2, y2, pad) >= 0) h.found[m++] = h.found[k];
  let done = 0;
  while (done < hits && m > 0) {
    let best = 0, at = 2;
    for (let k = 0; k < m; k++) {
      const t = segT(h.foes[h.found[k]], x1, y1, x2, y2, pad);
      if (t < at) { at = t; best = k; }
    }
    const f = h.foes[h.found[best]];
    h.found[best] = h.found[--m];
    strike(h, f, w, i, mul, dmg);
    done++;
  }
  return done;
}

function updateWeapon(h: HordeRun, i: 0 | 1, target: HordeFoe | null): void {
  const l = h.loadout;
  const id = i === 0 ? l.weapon1 : l.weapon2;
  const num = weaponNumbers(h, i);
  if (!id || !num) return;
  const w = WEAPONS[id];
  const side = l.weapon2 ? (i === 0 ? -0.5 : 0.5) : 0;
  const turn = i === 0 ? 1 : -1;
  const aim = target ? Math.atan2(target.y - h.y, target.x - h.x) : h.angle[i] - side;
  h.timer[i] += DT;
  switch (w.kind) {
    case 'orbit':
    case 'swing':
    case 'thrust':
    case 'ring': {
      if (w.kind === 'orbit') h.angle[i] += DT * num.spin * turn * (1 + (w.ramp ? 0.1 * h.stacks[i] : 0));
      else if (w.kind === 'ring') h.angle[i] += DT * num.spin * turn;
      else h.angle[i] = aim + side + (w.kind === 'swing' ? Math.sin(h.timer[i] * num.spin) * 1.25 : 0);
      const len = h.r + num.reach * (w.kind === 'thrust' ? 0.35 + 0.65 * Math.abs(Math.sin(h.timer[i] * num.spin)) : 1);
      const arms = w.kind === 'orbit' ? w.arms ?? 1 : 1;
      const dmg = num.dmg * (1 + (w.ramp ?? 0) * h.stacks[i]);
      // every foe has its own re-hit clock, so against one foe this is the 1v1 cooldown
      let left = w.kind === 'thrust' ? 1 + num.pierce : 999;
      const n = queryCircle(h, h.x, h.y, len + w.width);
      for (let k = 0; k < n && left > 0; k++) {
        const f = h.foes[h.found[k]];
        if (f.state !== 'alive' || (i === 0 ? f.cd1 : f.cd2) > 0) continue;
        let hit = false;
        if (w.kind === 'ring') hit = touches(f, h.x, h.y, len);
        else for (let a = 0; a < arms && !hit; a++) {
          const at = h.angle[i] + (a * Math.PI * 2) / arms, c = Math.cos(at), s = Math.sin(at);
          hit = segT(f, h.x + c * h.r, h.y + s * h.r, h.x + c * len, h.y + s * len, w.width) >= 0;
        }
        if (!hit) continue;
        if (i === 0) f.cd1 = num.cd; else f.cd2 = num.cd;
        strike(h, f, w, i, num.mul, dmg);
        if (w.ramp) h.stacks[i] = Math.min(8, h.stacks[i] + 1);
        left--;
      }
      break;
    }
    case 'gun': {
      h.angle[i] = aim + side;
      if (h.timer[i] < num.cd || !target) break;
      h.timer[i] = 0;
      const mx = h.x + Math.cos(h.angle[i]) * (h.r + 14), my = h.y + Math.sin(h.angle[i]) * (h.r + 14);
      const dir = Math.atan2(target.y - my, target.x - mx);
      const count = w.count ?? 1;
      for (let k = 0; k < count; k++) {
        shoot(h, id, i, mx, my, dir + (k - (count - 1) / 2) * (w.spread ?? 0), w.speed!, w.width, num.dmg, w.life!, num.pierce, w.bounce ?? 0, w.turnAt ?? 0);
      }
      emit(h, 'shot', mx, my, 0, w.color);
      break;
    }
    case 'beam': {
      h.angle[i] = aim + side;
      if (h.timer[i] < num.cd || !target) break;
      h.timer[i] = 0;
      const mx = h.x + Math.cos(h.angle[i]) * (h.r + 10), my = h.y + Math.sin(h.angle[i]) * (h.r + 10);
      const dir = Math.atan2(target.y - my, target.x - mx);
      const x2 = mx + Math.cos(dir) * num.reach, y2 = my + Math.sin(dir) * num.reach;
      emit(h, 'beam', mx, my, w.width, w.color, x2, y2);
      line(h, mx, my, x2, y2, w.width, 1 + num.pierce, w, i, num.mul, num.dmg);
      break;
    }
    case 'pulse':
    case 'bomb': {
      h.angle[i] += DT * num.spin * turn;
      if (w.kind === 'pulse') {
        if (h.timer[i] < num.cd) break;
      } else {
        const close = h.timer[i] >= num.cd * 0.65 && target !== null && touches(target, h.x, h.y, num.reach * 0.8);
        if (h.timer[i] < num.cd && h.bumps[i] < 4 && !close) break;
        h.bumps[i] = 0;
      }
      h.timer[i] = 0;
      emit(h, w.kind === 'pulse' ? 'pulse' : 'explode', h.x, h.y, num.reach, w.color);
      const n = queryCircle(h, h.x, h.y, num.reach);
      for (let k = 0; k < n; k++) {
        const f = h.foes[h.found[k]];
        if (f.state === 'alive' && touches(f, h.x, h.y, num.reach)) strike(h, f, w, i, num.mul, num.dmg, false);
      }
      break;
    }
  }
}

function updateShots(h: HordeRun): void {
  for (let s = 0; s < h.shots.length; s++) {
    const p = h.shots[s];
    if (!p.live) continue;
    p.age += DT;
    if (p.turnAt && p.age >= p.turnAt) { p.turnAt = 0; p.vx = -p.vx; p.vy = -p.vy; p.last = p.last2 = -1; }
    const px = p.x, py = p.y;
    p.x += p.vx * DT; p.y += p.vy * DT; p.life -= DT;
    if (p.life <= 0) { p.live = false; continue; }
    if (!inCross(p.x, p.y)) {
      if (p.bounce > 0) {
        p.bounce--;
        if (!inCross(p.x, py)) p.vx = -p.vx;
        if (!inCross(px, p.y)) p.vy = -p.vy;
        p.x = px; p.y = py; p.last = p.last2 = -1;
      } else if (!p.turnAt) { p.live = false; continue; }
    }
    const n = queryCircle(h, p.x, p.y, p.r);
    for (let k = 0; k < n; k++) {
      const i = h.found[k], f = h.foes[i];
      if (i === p.last || i === p.last2 || f.state !== 'alive' || !touches(f, p.x, p.y, p.r)) continue;
      p.last2 = p.last; p.last = i;
      if (p.kind in WEAPONS) {
        const w = WEAPONS[p.kind as WeaponId];
        strike(h, f, w, p.slot, partMul(h.loadout.levels[p.slot === 0 ? 'weapon1' : 'weapon2']), p.dmg);
      } else hurtFoe(h, f, p.dmg, 'wall', false);
      if (p.pierce > 0) p.pierce--; else p.live = false;
      break;
    }
  }
}

// ---------- wall parts ----------
function addZone(h: HordeRun, kind: WallId, x: number, y: number, r: number, life: number, fuse = 0, angle = 0): void {
  let mine = 0, oldest: HordeZone | null = null, free: HordeZone | null = null;
  for (const z of h.zones) {
    if (!z.live) { free ??= z; continue; }
    if (z.kind !== kind) continue;
    mine++;
    if (!oldest || z.order < oldest.order) oldest = z;
  }
  const z = mine >= ZONES_PER_KIND ? oldest : free;
  if (!z) return;
  z.live = true; z.kind = kind; z.x = x; z.y = y; z.r = r * (1 + (wallLv(h) - 1) * 0.4); z.life = z.maxLife = life; z.tick = 0; z.fuse = fuse; z.angle = angle; z.order = h.zoneOrder++;
}

/** the equipped wall part at the contact point, numbers as in walls.ts */
export function onWall(h: HordeRun, x: number, y: number): void {
  emit(h, 'wall', x, y);
  const id = h.loadout.wall;
  if (!id || h.wallCd > 0) return;
  h.wallCd = WALLS[id].cd;
  const mul = wallLv(h), area = radiusMul(h);
  const foe = nearestFoe(h, x, y);
  const aim = foe ? Math.atan2(foe.y - y, foe.x - x) : Math.atan2(WORLD / 2 - y, WORLD / 2 - x);
  const inward = Math.atan2(WORLD / 2 - y, WORLD / 2 - x);
  const color = WALLS[id].color;
  switch (id) {
    case 'shards':
      for (let i = 0; i < 3; i++) {
        const a = (i === 0 ? aim : inward) + (next(h.rng) * 1.4 - 0.7) * (i === 0 ? 0.3 : 1);
        shoot(h, id, 0, x, y, a, 430, 9, 3 * mul, 0.9, h.tech.pierce);
      }
      break;
    case 'venom': addZone(h, id, x, y, 72 * area, 3.5); break;
    case 'web': addZone(h, id, x, y, 76 * area, 5); break;
    case 'firetrail': addZone(h, id, x, y, 80 * area, 2.6); break;
    case 'frostwall': addZone(h, id, x, y, 90 * area, 3); break;
    case 'turretwall': addZone(h, id, x, y, 30, 3.2, 0.3); break;
    case 'bombwall': addZone(h, id, x, y, 62 * area, 6, 0.5); break;
    case 'gravitywell': addZone(h, id, x + Math.cos(inward) * 90, y + Math.sin(inward) * 90, 100 * area, 2.8, 0.3); break;
    case 'meteors':
      for (let i = 0; i < 3; i++) {
        const tx = foe ? foe.x : h.x, ty = foe ? foe.y : h.y;
        addZone(h, id, tx + next(h.rng) * 180 - 90, ty + next(h.rng) * 180 - 90, 52 * area, 1.4, 0.55 + i * 0.18);
      }
      break;
    case 'lasersweep': addZone(h, id, x, y, 12, 0.8, 0.5, aim); break;
    case 'charge': if (h.charge < 5) h.charge++; break;
    case 'split': {
      const d = h.decoy;
      if (d.life > 0) break;
      const a = next(h.rng) * Math.PI * 2, v = CRUISE * BASES[h.loadout.base].speed * 1.1;
      d.life = 5; d.x = h.x; d.y = h.y; d.vx = Math.cos(a) * v; d.vy = Math.sin(a) * v;
      break;
    }
    case 'lightning':
      if (foe && touches(foe, x, y, 300 * area)) {
        emit(h, 'arc', x, y, 0, color, foe.x, foe.y);
        hurtFoe(h, foe, 6.5 * mul, 'wall', false);
      }
      break;
    case 'bounceboost': h.boostT = 1.2; break;
    case 'healbounce': heal(h, 5 * mul); break;
    case 'shieldbounce': if (h.shield < 22 * mul) h.shield = Math.min(22 * mul, h.shield + 6 * mul); break;
    case 'shockwave': blastAt(h, x, y, 150 * area, 8 * mul, 'wall', 0.7); break;
    case 'boomerangwall': shoot(h, id, 0, x, y, aim, 440, 18, 6 * mul, 1.4, 99, 0, 0.65); break;
    case 'magnetwall': {
      const r = 340 * area;
      const n = queryCircle(h, x, y, r);
      for (let i = 0; i < n; i++) {
        const f = h.foes[h.found[i]];
        if (!touches(f, x, y, r)) continue;
        knockFoe(f, x, y, -0.9);
        hurtFoe(h, f, 4 * mul, 'wall', false);
      }
      break;
    }
    case 'goldwall':
      gain(h, 1);
      shoot(h, id, 0, x, y, aim, 520, 8, 2.5 * mul, 0.9, h.tech.pierce);
      break;
  }
}

function updateZones(h: HordeRun): void {
  const mul = wallLv(h);
  for (let s = 0; s < h.zones.length; s++) {
    const z = h.zones[s];
    if (!z.live) continue;
    z.life -= DT;
    z.tick = Math.max(0, z.tick - DT);
    z.fuse = Math.max(0, z.fuse - DT);
    if (z.fuse <= 0 && z.life > 0) {
      switch (z.kind) {
        case 'venom':
        case 'firetrail':
        case 'frostwall':
        case 'web':
        case 'gravitywell': {
          const r = z.kind === 'gravitywell' ? z.r : z.r * 0.8;
          const due = z.tick <= 0;
          const n = queryCircle(h, z.x, z.y, r);
          let any = false;
          for (let i = 0; i < n; i++) {
            const f = h.foes[h.found[i]];
            if (f.state !== 'alive' || !touches(f, z.x, z.y, r)) continue;
            any = true;
            if (z.kind === 'frostwall') f.slowT = Math.max(f.slowT, 0.6);
            else if (z.kind === 'web') f.slowT = Math.max(f.slowT, 1.5);
            if (!due || z.kind === 'web') continue;
            if (z.kind === 'gravitywell') knockFoe(f, z.x, z.y, -0.7);
            else if (z.kind === 'firetrail') { f.burnT = 1; f.burnDps = 3 * mul; }
            hurtFoe(h, f, (z.kind === 'venom' ? 2.4 : z.kind === 'firetrail' ? 3 : z.kind === 'frostwall' ? 1.4 : 4) * mul, 'wall', false);
          }
          if (due && any) z.tick = z.kind === 'gravitywell' ? 0.8 : 0.4;
          break;
        }
        case 'turretwall': {
          if (z.tick > 0) break;
          const f = nearestFoe(h, z.x, z.y);
          if (!f) break;
          z.tick = 0.7;
          shoot(h, z.kind, 0, z.x, z.y, Math.atan2(f.y - z.y, f.x - z.x), 480, 9, 3.2 * mul, 1.2, h.tech.pierce);
          break;
        }
        case 'bombwall':
        case 'meteors': {
          if (z.kind === 'bombwall' && !nearestFoe(h, z.x, z.y, z.r * 0.8 + FOE_STATS.grunt.r)) break;
          blastAt(h, z.x, z.y, z.r, (z.kind === 'bombwall' ? 14 : 7) * mul, 'wall', 0.6);
          z.life = 0;
          break;
        }
        case 'lasersweep': {
          if (z.tick > 0) break;
          z.tick = 9;
          const x2 = z.x + Math.cos(z.angle) * 900, y2 = z.y + Math.sin(z.angle) * 900;
          emit(h, 'beam', z.x, z.y, z.r, WALLS.lasersweep.color, x2, y2);
          const n = queryBox(h, Math.min(z.x, x2), Math.min(z.y, y2), Math.max(z.x, x2), Math.max(z.y, y2));
          for (let i = 0; i < n; i++) {
            const f = h.foes[h.found[i]];
            if (f.state === 'alive' && segT(f, z.x, z.y, x2, y2, z.r) >= 0) hurtFoe(h, f, 9 * mul, 'wall', false);
          }
          break;
        }
        default:
          break;
      }
    }
    if (z.life <= 0) z.live = false;
  }
}

// ---------- body parts ----------
/** body parts that act over time, numbers as in auras.ts. Mirror has nothing to bounce: foes do not shoot. */
function updateAura(h: HordeRun): void {
  const id = h.loadout.aura;
  if (!id) return;
  const mul = auraLv(h), area = radiusMul(h);
  h.auraT += DT;
  const every = (seconds: number): boolean => {
    if (h.auraT < seconds) return false;
    h.auraT = 0;
    return true;
  };
  switch (id) {
    case 'shield': if (every(AURA_PERIOD.shield) && h.shield < 24 * mul) h.shield = Math.min(24 * mul, h.shield + 16 * mul); break;
    case 'regen': if (every(AURA_PERIOD.regen)) heal(h, 3 * mul); break;
    case 'sanctuary': if (every(AURA_PERIOD.sanctuary)) { heal(h, 14 * mul); emit(h, 'pulse', h.x, h.y, h.r + 40, '#fff1b8'); } break;
    case 'coil': {
      if (h.auraT < AURA_PERIOD.coil) break;
      const f = nearestFoe(h, h.x, h.y);
      if (!f || !touches(f, h.x, h.y, h.r + AURA_REACH.coil * area)) break;
      h.auraT = 0;
      emit(h, 'arc', h.x, h.y, 0, '#f7ff5c', f.x, f.y);
      hurtFoe(h, f, 4 * mul, 'body', false);
      break;
    }
    case 'flamecloak':
    case 'icemantle':
    case 'toxic':
    case 'gravity': {
      const reach = h.r + AURA_REACH[id] * area;
      const crush = id === 'gravity' && h.auraT >= AURA_PERIOD.gravity;
      const n = queryCircle(h, h.x, h.y, reach);
      let any = false;
      for (let i = 0; i < n; i++) {
        const f = h.foes[h.found[i]];
        if (f.state !== 'alive' || !touches(f, h.x, h.y, reach)) continue;
        any = true;
        if (id === 'flamecloak') { f.burnT = Math.max(f.burnT, 1.2); f.burnDps = 5 * mul; }
        else if (id === 'icemantle') f.slowT = Math.max(f.slowT, 0.4);
        else if (id === 'toxic') { f.poisonT = Math.max(f.poisonT, 1.6); f.poisonDps = 3.5 * mul; }
        else {
          f.slowT = Math.max(f.slowT, 0.25);
          if (crush) hurtFoe(h, f, 2.6 * mul, 'body', false);
        }
      }
      if (crush && any) h.auraT = 0;
      break;
    }
    default:
      break;
  }
}

// ---------- spawning ----------
export const goalOf = (h: HordeRun): number => (h.endless ? ENDLESS_GOAL : CLEAR_GOAL);
export const spawnInterval = (wave: number): number => Math.max(0.13, 0.3 - (wave - 1) * 0.005);
/** the crowd that is already at the gates when a run starts */
export const OPENING_CROWD = 20;

function kindFor(h: HordeRun): FoeKind {
  if ((BOSS_AT as readonly number[]).includes(h.spawned + 1)) return 'mini-boss';
  const roll = next(h.rng);
  const brute = h.wave >= 5 ? Math.min(0.14, 0.04 + h.wave * 0.003) : 0;
  const runner = h.wave >= 3 ? Math.min(0.3, 0.1 + h.wave * 0.008) : 0;
  return roll < brute ? 'brute' : roll < brute + runner ? 'runner' : 'grunt';
}

/** puts the next queued foe into a free slot at a gate; false when the cap or the goal is reached */
export function spawnFoe(h: HordeRun): boolean {
  if (h.alive >= h.cap || h.spawned >= goalOf(h)) return false;
  let f: HordeFoe | null = null;
  for (let i = 0; i < h.foes.length; i++) if (h.foes[i].state === 'free') { f = h.foes[i]; break; }
  if (!f) return false;
  const kind = kindFor(h);
  const st = FOE_STATS[kind];
  const gate = Math.floor(next(h.rng) * 4);
  const g = GATES[gate];
  const across = next(h.rng) * 160 - 80;
  const boss = kind === 'mini-boss' ? 1 + (BOSS_AT as readonly number[]).indexOf(h.spawned + 1) * 0.6 : 1;
  f.kind = kind; f.state = 'alive'; f.r = st.r; f.dmg = st.dmg;
  f.x = gate < 2 ? g.x + across : gate === 2 ? st.r : WORLD - st.r;
  f.y = gate >= 2 ? g.y + across : gate === 0 ? st.r : WORLD - st.r;
  f.hp = f.maxHp = st.hp * boss * hpMulOf(h.wave, h.endless);
  f.speed = st.speed * Math.min(1.5, 1 + (h.wave - 1) * 0.008) * (0.92 + next(h.rng) * 0.16);
  f.vx = f.vy = f.kx = f.ky = 0;
  f.cd1 = f.cd2 = f.ram = f.poisonT = f.burnT = f.slowT = f.flash = 0;
  f.bite = 0.3; f.dot = 0.5;
  h.alive++;
  h.spawned++;
  if (kind === 'mini-boss') emit(h, 'boss', f.x, f.y, gate);
  return true;
}

function updateSpawns(h: HordeRun): void {
  h.spawnT -= DT;
  if (h.spawnT > 0) return;
  const batch = h.spawned === 0 ? OPENING_CROWD : h.wave >= 18 ? 2 : 1;
  let any = false;
  for (let i = 0; i < batch; i++) any = spawnFoe(h) || any;
  if (!any) return;
  h.spawnT = spawnInterval(h.wave);
}

// ---------- movement ----------
function updateFoes(h: HordeRun): void {
  for (let i = 0; i < h.foes.length; i++) {
    const f = h.foes[i];
    if (f.state !== 'alive') continue;
    f.cd1 -= DT; f.cd2 -= DT; f.ram -= DT; f.bite -= DT; f.flash -= DT;
    if (f.poisonT > 0 || f.burnT > 0) {
      f.dot -= DT;
      const dps = (f.poisonT > 0 ? f.poisonDps : 0) + (f.burnT > 0 ? f.burnDps : 0);
      f.poisonT -= DT; f.burnT -= DT;
      if (f.dot <= 0) { f.dot = 0.5; hurtFoe(h, f, dps * 0.5, 'status', false); if ((f.state as string) !== 'alive') continue; }
    }
    // down the lane first, then straight at the ball
    let tx = h.x, ty = h.y;
    if (f.y < PLAZA_MIN || f.y > PLAZA_MAX) { tx = Math.max(LANE_MIN + f.r, Math.min(LANE_MAX - f.r, f.x)); ty = WORLD / 2; }
    else if (f.x < PLAZA_MIN || f.x > PLAZA_MAX) { tx = WORLD / 2; ty = Math.max(LANE_MIN + f.r, Math.min(LANE_MAX - f.r, f.y)); }
    const dx = tx - f.x, dy = ty - f.y;
    const d = Math.sqrt(dx * dx + dy * dy) || 1;
    const v = f.slowT > 0 ? f.speed * 0.65 : f.speed;
    f.slowT -= DT;
    f.vx = (dx / d) * v + f.kx; f.vy = (dy / d) * v + f.ky;
    f.kx *= 0.88; f.ky *= 0.88;
    let x = f.x + f.vx * DT, y = f.y + f.vy * DT;
    x = Math.max(f.r, Math.min(WORLD - f.r, x));
    y = Math.max(f.r, Math.min(WORLD - f.r, y));
    // knocked into a corner outside the cross: stay on the side that was legal
    if (!inCross(x, y)) { if (inCross(x, f.y)) y = f.y; else if (inCross(f.x, y)) x = f.x; else { x = f.x; y = f.y; } }
    f.x = x; f.y = y;
  }
}

/** foes of one cell lean apart, so a crowd stays readable */
function separate(h: HordeRun): void {
  for (let c = 0; c < h.head.length; c++) {
    for (let i = h.head[c]; i >= 0; i = h.link[i]) {
      const a = h.foes[i];
      for (let k = h.link[i]; k >= 0; k = h.link[k]) {
        const b = h.foes[k];
        const dx = b.x - a.x, dy = b.y - a.y, min = (a.r + b.r) * 0.85, d2 = dx * dx + dy * dy;
        if (d2 >= min * min || d2 === 0) continue;
        const d = Math.sqrt(d2), push = ((min - d) / d) * 0.2;
        a.x -= dx * push; a.y -= dy * push; b.x += dx * push; b.y += dy * push;
      }
    }
  }
}

function ballSpeed(h: HordeRun): number {
  const l = h.loadout;
  let v = CRUISE * BASES[l.base].speed;
  if (h.boostT > 0) v *= 1.45;
  if (l.aura === 'booster') v *= 1.25;
  else if (l.aura === 'stone') v *= 0.9;
  else if (l.aura === 'berserk' && h.hp <= h.maxHp * 0.5) v *= 1.15;
  return v;
}

/** the ball keeps to the plaza, so the camera can stay put; it mirrors off the plaza walls */
function moveBall(h: HordeRun): void {
  const v = Math.hypot(h.vx, h.vy) || 1, want = ballSpeed(h);
  h.vx *= want / v; h.vy *= want / v;
  h.x += h.vx * DT; h.y += h.vy * DT;
  const lo = PLAZA_MIN + h.r, hi = PLAZA_MAX - h.r;
  let cx = -1, cy = -1;
  if (h.x < lo) { h.x = 2 * lo - h.x; h.vx = Math.abs(h.vx); cx = PLAZA_MIN; cy = h.y; }
  else if (h.x > hi) { h.x = 2 * hi - h.x; h.vx = -Math.abs(h.vx); cx = PLAZA_MAX; cy = h.y; }
  if (h.y < lo) { h.y = 2 * lo - h.y; h.vy = Math.abs(h.vy); cx = h.x; cy = PLAZA_MIN; }
  else if (h.y > hi) { h.y = 2 * hi - h.y; h.vy = -Math.abs(h.vy); cx = h.x; cy = PLAZA_MAX; }
  if (cx < 0) return;
  // a small seeded turn: the ball cannot loop one line for ever
  const a = Math.atan2(h.vy, h.vx) + (next(h.rng) - 0.5) * 0.3;
  h.vx = Math.cos(a) * want; h.vy = Math.sin(a) * want;
  h.bumps[0] += 0.5; h.bumps[1] += 0.5;
  onWall(h, cx, cy);
}

/** the ball runs foes over: the 1v1 collision damage of its mass and speed */
function ram(h: HordeRun): void {
  const mass = BASES[h.loadout.base].mass;
  const raw = (Math.hypot(h.vx, h.vy) / 100) * (0.45 + 0.55 * mass);
  const n = queryCircle(h, h.x, h.y, h.r);
  for (let i = 0; i < n; i++) {
    const f = h.foes[h.found[i]];
    if (f.state !== 'alive' || !touches(f, h.x, h.y, h.r)) continue;
    // its bite first: a foe that survives the ram still answers
    if (f.bite <= 0 && h.hurtT <= 0) {
      f.bite = 0.9;
      hurtBall(h, f.dmg * Math.min(2, 1 + (h.wave - 1) * 0.02), f);
      if ((f.state as string) !== 'alive') continue;
    }
    if (f.ram > 0) continue;
    f.ram = 0.35;
    h.bumps[0] += 1; h.bumps[1] += 1;
    knockFoe(f, h.x, h.y, 0.8);
    hurtFoe(h, f, raw, 'ram', true);
  }
  const d = h.decoy;
  if (d.life <= 0) return;
  d.life -= DT;
  d.x += d.vx * DT; d.y += d.vy * DT;
  if (d.x < PLAZA_MIN + 33 || d.x > PLAZA_MAX - 33) { d.vx = -d.vx; d.x = Math.max(PLAZA_MIN + 33, Math.min(PLAZA_MAX - 33, d.x)); }
  if (d.y < PLAZA_MIN + 33 || d.y > PLAZA_MAX - 33) { d.vy = -d.vy; d.y = Math.max(PLAZA_MIN + 33, Math.min(PLAZA_MAX - 33, d.y)); }
  const m = queryCircle(h, d.x, d.y, 33);
  for (let i = 0; i < m; i++) {
    const f = h.foes[h.found[i]];
    if (f.state !== 'alive' || f.ram > 0 || !touches(f, d.x, d.y, 33)) continue;
    f.ram = 0.35;
    hurtFoe(h, f, (Math.hypot(d.vx, d.vy) / 100) * 0.45 * wallLv(h), 'wall', false);
  }
}

function updateCoins(h: HordeRun): void {
  const pull = h.loadout.aura === 'magnet' ? 2 : 1;
  for (let i = 0; i < h.coins.length; i++) {
    const c = h.coins[i];
    if (!c.live) continue;
    c.age += DT;
    if (c.age < 0.25 / pull) { c.x += c.vx * DT; c.y += c.vy * DT; c.vx *= 0.9; c.vy *= 0.9; continue; }
    const dx = h.x - c.x, dy = h.y - c.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
    const step = (300 + c.age * 1100) * pull * DT;
    if (d <= step + h.r * 0.6) {
      c.live = false;
      gain(h, 1);
      emit(h, 'coin', c.x, c.y, 1);
    } else { c.x += (dx / d) * step; c.y += (dy / d) * step; }
  }
}

// ---------- temporary upgrades ----------
export const canAfford = (h: HordeRun, cost: number): boolean => h.phase === 'run' && h.purse >= cost;

/** the weapon the next UPGRADE raises: they take turns; null when both are EPIC */
export function upgradeTarget(h: HordeRun): 0 | 1 | null {
  const slots = h.loadout.weapon2 ? 2 : 1;
  for (let k = 0; k < slots; k++) {
    const i = ((h.upgrades + k) % slots) as 0 | 1;
    if (h.tiers[i] < 2) return i;
  }
  return null;
}
export const upgradeCost = (h: HordeRun): number => buyCost(h.upgrades);
export const techCost = (h: HordeRun): number => buyCost(h.techs);
/** the TECH on offer: a fixed rotation that starts where the seed says */
export const techOffer = (h: HordeRun): TechId => TECHS[(h.seed + h.techs) % TECHS.length];

export function buyUpgrade(h: HordeRun): boolean {
  const i = upgradeTarget(h);
  const cost = upgradeCost(h);
  if (i === null || !canAfford(h, cost)) return false;
  h.purse -= cost;
  h.upgrades++;
  h.tiers[i]++;
  emit(h, 'tier', h.x, h.y, h.tiers[i], '', i);
  return true;
}

export function buyTech(h: HordeRun): TechId | null {
  const cost = techCost(h);
  if (!canAfford(h, cost)) return null;
  const id = techOffer(h);
  h.purse -= cost;
  h.techs++;
  h.tech[id]++;
  emit(h, 'tech', h.x, h.y, h.tech[id]);
  return id;
}

// ---------- the tick ----------
export function stepHorde(h: HordeRun): void {
  h.eventCount = 0;
  if (h.phase !== 'run') return;
  h.tick++;
  h.calm += DT;
  h.wallCd -= DT; h.auraCd -= DT; h.hurtT -= DT; h.boostT -= DT;
  updateSpawns(h);
  updateFoes(h);
  moveBall(h);
  buildGrid(h);
  if (h.tick % 2 === 0) separate(h);
  ram(h);
  const target = nearestFoe(h, h.x, h.y);
  updateWeapon(h, 0, target);
  updateWeapon(h, 1, target);
  updateAura(h);
  updateShots(h);
  updateZones(h);
  updateCoins(h);
  if (h.hp <= 0) { h.phase = 'over'; emit(h, 'dead', h.x, h.y); }
  else if (h.kills >= goalOf(h)) {
    h.phase = h.endless ? 'over' : 'clear';
    emit(h, 'clear', h.x, h.y, h.kills);
  }
}

/** after the 1,000 clear: carry the same run on towards 10,000 */
export function goEndless(h: HordeRun): boolean {
  if (h.phase !== 'clear') return false;
  h.endless = true;
  h.phase = 'run';
  return true;
}

export function giveUp(h: HordeRun): void {
  if (h.phase === 'run') h.phase = 'over';
}

export const runSeconds = (h: HordeRun): number => Math.floor(h.tick * DT);

// ---------- records and rewards ----------
export const HORDE_MAX_FOES = ENDLESS_GOAL;

export interface HordeBest { foes: number; wave: number; sec: number; at: number }
export interface HordeSave { best: Record<string, HordeBest>; runs: number; cleared: number }

export const defaultHorde = (): HordeSave => ({ best: {}, runs: 0, cleared: 0 });

const count = (v: unknown, max: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(max, Math.floor(v))) : 0);

/** records of unknown presets are dropped, numbers clamped */
export function sanitizeHorde(raw: unknown, presetIds: readonly string[]): HordeSave {
  const out = defaultHorde();
  if (!raw || typeof raw !== 'object') return out;
  const r = raw as Record<string, unknown>;
  out.runs = count(r.runs, 1e6);
  out.cleared = count(r.cleared, 1e6);
  const best = r.best && typeof r.best === 'object' ? (r.best as Record<string, unknown>) : {};
  for (const id of presetIds) {
    const b = Object.prototype.hasOwnProperty.call(best, id) ? best[id] : null;
    if (!b || typeof b !== 'object') continue;
    const x = b as Record<string, unknown>;
    const foes = count(x.foes, HORDE_MAX_FOES);
    if (foes) out.best[id] = { foes, wave: count(x.wave, 1 + HORDE_MAX_FOES / WAVE_SIZE), sec: count(x.sec, 86400), at: count(x.at, 1e14) };
  }
  return out;
}

export const saveCoinsFor = (foes: number): number => Math.min(SAVE_COIN_CAP, Math.floor(foes / 10));

export interface Settled { coins: number; newBest: boolean }

/** counts a started run; its index seeds the next one */
export function beginRun(s: SaveData): void { s.horde.runs++; }

/**
 * Writes the record and pays the save coins of a run that stopped (cleared, dead or given up). Safe to call
 * again after endless carried it on: only what is new is paid. Run coins never enter the save.
 */
export function settleRun(s: SaveData, h: HordeRun, now: number): Settled {
  const coins = Math.max(0, saveCoinsFor(h.kills) - h.paid);
  h.paid += coins;
  s.coins += coins;
  if (h.kills >= CLEAR_GOAL && !h.counted) { h.counted = true; s.horde.cleared++; }
  const old = s.horde.best[h.presetId];
  const sec = runSeconds(h);
  const newBest = h.kills > 0 && (!old || h.kills > old.foes || (h.kills === old.foes && sec < old.sec));
  if (newBest) s.horde.best[h.presetId] = { foes: h.kills, wave: h.wave, sec, at: now };
  return { coins, newBest };
}
