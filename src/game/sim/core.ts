/** shared sim rules: geometry, straight-line heading/speed and the single damage path. No DOM, clock or Math.random. */
import { DT } from '../../config';
import { BASES } from './data';
import { next } from './rng';
import type { BallEntity, Loadout, SimEvent, SimEventType, SimState, SlotId, Team } from './types';

export const ARENA = 600;
export const BALL_R = 56;
export const DECOY_R = 33;
export const CRUISE = 400;
/** hit points are stretched so a four-part build still fights for 10+ seconds */
export const HP_SCALE = 1.5;
export const SUDDEN_DEATH_SEC = 18;
/** headings closer than this to an axis are tilted, so two balls cannot loop past each other for ever */
export const MIN_AXIS = 0.13;

/** the dash: how long it lasts, and what the first body hit inside it deals and takes */
export const DASH_SEC = 0.8;
export const DASH_RAM = 2;
export const DASH_GUARD = 0.5;

export const foeOf = (t: Team): Team => (t === 0 ? 1 : 0);

/** level 1..5 multipliers */
export const partMul = (lv: number): number => 1 + 0.12 * (lv - 1);
export const baseHpMul = (lv: number): number => 1 + 0.08 * (lv - 1);
export const lvOf = (s: SimState, team: Team, slot: SlotId): number => partMul(s.loadouts[team].levels[slot]);

export const maxHpOf = (l: Loadout): number => Math.round(BASES[l.base].hp * baseHpMul(l.levels.base) * l.hpScale * HP_SCALE);

export const sudden = (s: SimState): number => Math.max(0, s.tick * DT - SUDDEN_DEATH_SEC);

export function emit(s: SimState, type: SimEventType, x: number, y: number, team: Team, amount = 0, extra?: Partial<SimEvent>): void {
  s.events.push({ type, x, y, team, amount, ...extra });
}

/** the cooldown of the reactive armour blast */
export const REACTIVE_CD = 2.6;

/** reports that the part in this slot went off. Events never feed back into the fight. */
export function proc(s: SimState, team: Team, slot: SlotId): void {
  const part = s.loadouts[team][slot];
  if (!part) return;
  const b = s.balls[team];
  emit(s, 'proc', b.x, b.y, team, 0, { part, slot });
}

/** proc() for parts that act on every hit or every tick: at most one report per `gap` seconds */
export function passiveProc(s: SimState, team: Team, slot: 'base' | 'aura', gap = 0.6): void {
  const b = s.balls[team];
  const key = slot === 'base' ? 'baseProc' : 'auraProc';
  if (b[key] > 0) return;
  b[key] = gap;
  proc(s, team, slot);
}

export const near = (a: BallEntity, x: number, y: number, reach: number): boolean => {
  const dx = a.x - x, dy = a.y - y;
  return dx * dx + dy * dy <= (a.r + reach) * (a.r + reach);
};

export function segHit(x1: number, y1: number, x2: number, y2: number, t: BallEntity, pad: number): boolean {
  const dx = x2 - x1, dy = y2 - y1;
  const len = dx * dx + dy * dy || 1;
  const k = Math.max(0, Math.min(1, ((t.x - x1) * dx + (t.y - y1) * dy) / len));
  const ex = t.x - (x1 + dx * k), ey = t.y - (y1 + dy * k);
  return ex * ex + ey * ey <= (t.r + pad) * (t.r + pad);
}

/** the one speed a ball moves at right now; only status effects and parts change it */
export function speedOf(s: SimState, b: BallEntity): number {
  const l = s.loadouts[b.team];
  let v = CRUISE * BASES[l.base].speed;
  if (b.slowT > 0) v *= 0.65;
  if (b.boostT > 0) v *= 1.45;
  if (b.decoy) return v * 1.1;
  if (l.aura === 'booster') v *= 1.25;
  else if (l.aura === 'stone') v *= 0.9;
  else if (l.aura === 'berserk' && b.hp <= b.maxHp * 0.5) v *= 1.15;
  return v;
}

/** scales the velocity to speedOf() without changing its direction */
export function retune(s: SimState, b: BallEntity): void {
  const v = Math.sqrt(b.vx * b.vx + b.vy * b.vy);
  const want = speedOf(s, b);
  if (v < 1e-6) {
    b.vx = want * Math.SQRT1_2; b.vy = want * (b.team === 0 ? -Math.SQRT1_2 : Math.SQRT1_2);
    return;
  }
  b.vx *= want / v; b.vy *= want / v;
}

/** an instant change of heading (never a curve): points the ball along (dx,dy) at its own speed */
export function setHeading(s: SimState, b: BallEntity, dx: number, dy: number): void {
  const d = Math.sqrt(dx * dx + dy * dy);
  if (d < 1e-6) return;
  b.vx = dx / d; b.vy = dy / d;
  offAxis(b);
  retune(s, b);
}

/** tilts a nearly horizontal or vertical heading; keeps the speed */
export function offAxis(b: BallEntity): void {
  const v = Math.sqrt(b.vx * b.vx + b.vy * b.vy);
  if (v < 1e-6) return;
  const min = v * MIN_AXIS, rest = v * Math.sqrt(1 - MIN_AXIS * MIN_AXIS);
  if (Math.abs(b.vx) < min) { b.vx = b.vx < 0 ? -min : min; b.vy = b.vy < 0 ? -rest : rest; }
  else if (Math.abs(b.vy) < min) { b.vy = b.vy < 0 ? -min : min; b.vx = b.vx < 0 ? -rest : rest; }
}

/** turns the ball away from a point; strength 1 = straight away */
export function knock(s: SimState, b: BallEntity, fromX: number, fromY: number, strength: number): void {
  const dx = b.x - fromX, dy = b.y - fromY;
  const d = Math.sqrt(dx * dx + dy * dy) || 1;
  const v = Math.sqrt(b.vx * b.vx + b.vy * b.vy) || 1;
  setHeading(s, b, (b.vx / v) * (1 - strength) + (dx / d) * strength, (b.vy / v) * (1 - strength) + (dy / d) * strength);
}

export function yank(s: SimState, b: BallEntity, x: number, y: number): void {
  setHeading(s, b, x - b.x, y - b.y);
  emit(s, 'yank', b.x, b.y, b.team, 0, { x2: x, y2: y });
}

/**
 * The player's intervention: turns the ball straight at the opponent and boosts it for DASH_SEC.
 * The boost is the normal boostT (x1.45), so it never stacks with a boost part: the longer one wins.
 */
export function dash(s: SimState, team: Team): boolean {
  const b = s.balls[team], foe = s.balls[foeOf(team)];
  if (b.hp <= 0 || foe.hp <= 0) return false;
  b.boostT = Math.max(b.boostT, DASH_SEC);
  b.dashT = DASH_SEC;
  setHeading(s, b, foe.x - b.x, foe.y - b.y);
  retune(s, b);
  emit(s, 'dash', b.x, b.y, team, 0, { part: s.loadouts[team].base, x2: foe.x, y2: foe.y });
  return true;
}

export function slow(s: SimState, t: BallEntity, seconds: number): void {
  if (t.slowT <= 0) emit(s, 'slow', t.x, t.y, t.team);
  t.slowT = Math.max(t.slowT, seconds);
  retune(s, t);
}

export function heal(s: SimState, b: BallEntity, amount: number): void {
  if (b.hp <= 0 || b.hp >= b.maxHp || amount <= 0) return;
  const h = Math.min(b.maxHp - b.hp, amount);
  b.hp += h;
  emit(s, 'heal', b.x, b.y, b.team, h);
}

export function addShield(s: SimState, b: BallEntity, amount: number, cap: number): void {
  if (b.shield >= cap) return;
  b.shield = Math.min(cap, b.shield + amount);
  emit(s, 'shield', b.x, b.y, b.team, amount);
}

export type DamageKind = 'collide' | 'weapon' | 'effect' | 'dot' | 'reflect';

/** every point of damage goes through here; `team` is the attacker. Returns the hit points removed. */
export function damage(s: SimState, team: Team, target: BallEntity, raw: number, kind: DamageKind): number {
  if (target.hp <= 0 || raw <= 0) return 0;
  const l = s.loadouts[team];
  const me = s.balls[team];
  const def = s.loadouts[target.team];
  const defAura = target.decoy ? null : def.aura;
  if (defAura === 'shadow' && kind !== 'dot' && kind !== 'reflect' && next(s.rng) < 0.28) {
    emit(s, 'dodge', target.x, target.y, target.team);
    passiveProc(s, target.team, 'aura');
    return 0;
  }
  let d = raw * l.dmgScale;
  if (kind !== 'reflect') {
    if (l.base === 'glass') { d *= 1.45; passiveProc(s, team, 'base'); }
    if (kind === 'collide' && l.base === 'heavy') { d *= 1.25; passiveProc(s, team, 'base'); }
    if (kind === 'collide' && l.aura === 'booster') { d *= 1.15; passiveProc(s, team, 'aura'); }
    if (kind === 'weapon' && l.aura === 'resonance') { d *= 1.2 * (1 + (lvOf(s, team, 'aura') - 1) * 0.4); passiveProc(s, team, 'aura'); }
    if (l.aura === 'chargering') {
      d *= 1 + Math.min(0.6, me.calm * 0.06) * lvOf(s, team, 'aura');
      if (me.calm >= 3) passiveProc(s, team, 'aura');
    }
    if ((kind === 'collide' || kind === 'weapon') && me.charge > 0) {
      const bonus = me.charge * 0.25 * lvOf(s, team, 'wall');
      d *= 1 + bonus;
      me.charge = 0;
      emit(s, 'charge', target.x, target.y, team, bonus);
      proc(s, team, 'wall');
    }
  }
  if (kind === 'collide' && !target.decoy && def.base === 'iron') { d *= 0.75; passiveProc(s, target.team, 'base'); }
  if (defAura === 'stone') { d *= 1 - 0.22 * Math.min(1.5, lvOf(s, target.team, 'aura')); passiveProc(s, target.team, 'aura'); }
  else if (defAura === 'gold') { d *= 0.92; passiveProc(s, target.team, 'aura'); }
  d *= 1 + sudden(s) * 0.12;
  if (target.shield > 0) {
    const soaked = Math.min(target.shield, d);
    target.shield -= soaked;
    d -= soaked;
    emit(s, 'block', target.x, target.y, target.team, soaked);
    if (d <= 0) return 0;
  }
  d = Math.min(d, target.hp);
  target.hp -= d;
  emit(s, kind === 'dot' ? 'dot' : 'hit', target.x, target.y, team, d);
  if (kind !== 'reflect' && me.hp > 0) {
    const leech = (l.base === 'vamp' ? 0.18 : 0) + (l.aura === 'vampaura' ? 0.15 * lvOf(s, team, 'aura') : 0);
    if (leech > 0) {
      if (me.hp < me.maxHp) {
        if (l.base === 'vamp') passiveProc(s, team, 'base');
        if (l.aura === 'vampaura') passiveProc(s, team, 'aura');
      }
      heal(s, me, d * leech);
    }
  }
  if (target.hp <= 0.001) {
    target.hp = 0;
    emit(s, 'ko', target.x, target.y, target.team);
  }
  // reactive armour answers a heavy blow with a blast of its own
  if (defAura === 'reactive' && kind !== 'reflect' && kind !== 'dot' && d >= 6 && target.auraCd <= 0 && target.hp > 0) {
    target.auraCd = REACTIVE_CD;
    proc(s, target.team, 'aura');
    emit(s, 'explode', target.x, target.y, target.team, 150);
    for (const f of s.balls) {
      if (f.team === target.team || f.hp <= 0 || !near(f, target.x, target.y, 150)) continue;
      damage(s, target.team, f, 11 * lvOf(s, target.team, 'aura'), 'reflect');
      knock(s, f, target.x, target.y, 0.8);
    }
  }
  return d;
}
