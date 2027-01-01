/** round / match state machine: aim -> clash -> roundEnd -> matchEnd */
import { TICK_HZ } from '../../config';
import { createSim, dash, launchBall, stepSim } from './physics';
import { range } from './rng';
import type { Loadout, MatchState, RoundEntry, Team } from './types';

export const AIM_TICKS = 3 * TICK_HZ;
export const ROUND_END_TICKS = 1 * TICK_HZ;
export const ROUND_LIMIT_TICKS = 35 * TICK_HZ;
/** most rounds one build may fight in a match, when there is more than one to choose from */
export const PRESET_USES = 2;

export function createMatch(player: Loadout, enemy: Loadout, seed: number, roundsToWin = 1): MatchState {
  return { sim: createSim(player, enemy, seed), phase: 'aim', phaseTicks: 0, round: 1, roundsToWin, wins: [0, 0], winner: null, sparks: 0, dashUsed: false, roundSeed: seed, presetIndex: 0, foeIndex: 0, roundLog: [] };
}

/**
 * Whether build `i` out of `order` may fight after the rounds in `used` (indices, oldest first).
 * Two builds cannot cover a fifth round at two uses each: once all are spent, anything that would not
 * be a third round in a row is allowed.
 */
export function allowedAfter(order: readonly number[], used: readonly number[], i: number): boolean {
  if (!order.includes(i)) return false;
  if (order.length <= 1) return true;
  const uses = (k: number): number => used.filter((x) => x === k).length;
  if (uses(i) < PRESET_USES) return true;
  return order.every((k) => uses(k) >= PRESET_USES) && !(used[used.length - 1] === i && used[used.length - 2] === i);
}

/** the build sent out when nobody chooses: lineup order, skipping the spent ones */
export function autoPreset(order: readonly number[], used: readonly number[], round: number): number {
  for (let k = 0; k < order.length; k++) {
    const i = order[(round - 1 + k) % order.length];
    if (allowedAfter(order, used, i)) return i;
  }
  return order[(round - 1) % order.length];
}

const logged = (m: MatchState, key: 'presetIndex' | 'foeIndex'): number[] => m.roundLog.map((e: RoundEntry) => e[key]);

export const canChoosePreset = (m: MatchState, i: number): boolean =>
  !!m.roster && m.phase === 'aim' && !m.locked && allowedAfter(m.roster.order, logged(m, 'presetIndex'), i);

function buildRound(m: MatchState): void {
  const r = m.roster;
  const [a, b] = m.sim.loadouts;
  m.sim = createSim(r ? r.player[m.presetIndex] : a, r ? r.foe[m.foeIndex] : b, m.roundSeed);
}

function autoPick(m: MatchState): void {
  const r = m.roster;
  if (!r) return;
  m.presetIndex = autoPreset(r.order, logged(m, 'presetIndex'), m.round);
  m.foeIndex = autoPreset(r.foe.map((_, i) => i), logged(m, 'foeIndex'), m.round);
}

/** how each of the player's builds did, by preset index */
export function summarizeRounds(log: readonly RoundEntry[]): { preset: number; wins: number; losses: number }[] {
  const by = new Map<number, { preset: number; wins: number; losses: number }>();
  for (const e of log) {
    const row = by.get(e.presetIndex) ?? { preset: e.presetIndex, wins: 0, losses: 0 };
    if (e.winner === 0) row.wins++; else row.losses++;
    by.set(e.presetIndex, row);
  }
  return [...by.values()].sort((a, b) => a.preset - b.preset);
}

/** hands a fresh match the builds of both sides and puts the first ones into the arena */
export function setRoundLineup(m: MatchState, player: Loadout[], order: number[], foe: Loadout[] = [m.sim.loadouts[1]]): MatchState {
  m.roster = { player, order: order.filter((i) => !!player[i]), foe };
  autoPick(m);
  buildRound(m);
  return m;
}

/** the player's pick during the countdown; the round keeps its seed and the countdown keeps running */
export function choosePreset(m: MatchState, i: number): boolean {
  if (!canChoosePreset(m, i)) return false;
  if (i !== m.presetIndex) {
    m.presetIndex = i;
    buildRound(m);
  }
  return true;
}

/** the angle used when the 3 s countdown runs out, and by the AI: toward the opponent with some spread */
export function autoAngle(m: MatchState, team: Team): number {
  const me = m.sim.balls[team], foe = m.sim.balls[team === 0 ? 1 : 0];
  return Math.atan2(foe.y - me.y, foe.x - me.x) + range(m.sim.rng, -0.55, 0.55);
}

export function launch(m: MatchState, angle: number): boolean {
  if (m.phase !== 'aim' || !Number.isFinite(angle)) return false;
  launchBall(m.sim, 0, angle);
  launchBall(m.sim, 1, autoAngle(m, 1));
  m.phase = 'clash';
  m.phaseTicks = 0;
  m.sim.events.push({ type: 'launch', x: m.sim.balls[0].x, y: m.sim.balls[0].y, team: 0, amount: 0 });
  return true;
}

/** the player's one dash of the round; only during the fight, and never for the opponent */
export function intervene(m: MatchState): boolean {
  if (m.phase !== 'clash' || m.dashUsed || !dash(m.sim, 0)) return false;
  m.dashUsed = true;
  return true;
}

function endRound(m: MatchState): void {
  const [a, b] = m.sim.balls;
  // a double KO or a time-out goes to the healthier ball; an exact tie goes to the player
  const winner: Team = a.hp / a.maxHp >= b.hp / b.maxHp ? 0 : 1;
  m.wins[winner]++;
  m.roundLog.push({ round: m.round, presetIndex: m.presetIndex, foeIndex: m.foeIndex, winner });
  m.sparks += m.sim.sparks[0];
  m.sim.events.push({ type: 'roundEnd', x: 300, y: 300, team: winner, amount: 0 });
  if (m.wins[winner] >= m.roundsToWin) {
    m.winner = winner;
    m.phase = 'matchEnd';
    m.sim.events.push({ type: 'matchEnd', x: 300, y: 300, team: winner, amount: 0 });
  } else {
    m.phase = 'roundEnd';
  }
  m.phaseTicks = 0;
}

export function stepMatch(m: MatchState): void {
  m.phaseTicks++;
  if (m.phase === 'aim') {
    m.sim.events.length = 0;
    if (m.phaseTicks >= (m.aimTicks ?? AIM_TICKS)) launch(m, autoAngle(m, 0));
  } else if (m.phase === 'clash') {
    stepSim(m.sim);
    const [a, b] = m.sim.balls;
    if (a.hp <= 0 || b.hp <= 0 || m.phaseTicks >= ROUND_LIMIT_TICKS) endRound(m);
  } else if (m.phase === 'roundEnd') {
    m.sim.events.length = 0;
    if (m.phaseTicks >= ROUND_END_TICKS) {
      m.round++;
      m.dashUsed = false;
      m.locked = false;
      m.roundSeed = (m.sim.rng.s + m.round * 7919) >>> 0;
      autoPick(m);
      buildRound(m);
      m.aimTicks = undefined;
      m.phase = 'aim';
      m.phaseTicks = 0;
    }
  } else {
    m.sim.events.length = 0;
  }
}

/** headless full match (tests and the offline estimate) */
export function runMatch(m: MatchState, maxTicks = 60 * TICK_HZ * 6): MatchState {
  for (let i = 0; i < maxTicks && m.phase !== 'matchEnd'; i++) stepMatch(m);
  return m;
}
