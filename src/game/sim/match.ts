/** round / match state machine: aim -> clash -> roundEnd -> matchEnd */
import { TICK_HZ } from '../../config';
import { createSim, dash, launchBall, stepSim } from './physics';
import { range } from './rng';
import type { Loadout, MatchState, Team } from './types';

export const AIM_TICKS = 3 * TICK_HZ;
export const ROUND_END_TICKS = Math.round(1.1 * TICK_HZ);
export const ROUND_LIMIT_TICKS = 35 * TICK_HZ;

export function createMatch(player: Loadout, enemy: Loadout, seed: number, roundsToWin = 1): MatchState {
  return { sim: createSim(player, enemy, seed), phase: 'aim', phaseTicks: 0, round: 1, roundsToWin, wins: [0, 0], winner: null, sparks: 0, dashUsed: false, roundSeed: seed };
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
      const [a, b] = m.sim.loadouts;
      m.round++;
      m.dashUsed = false;
      m.roundSeed = (m.sim.rng.s + m.round * 7919) >>> 0;
      m.sim = createSim(a, b, m.roundSeed);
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
