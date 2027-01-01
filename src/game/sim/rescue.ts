/**
 * Second chance: once per page session, a lost champion match replays its last round. Same round seed,
 * the champion keeps the hp it had when the player fell, the player is whole again. Pure.
 */
import { TICK_HZ } from '../../config';
import { createSim } from './physics';
import type { MatchState, SaveData } from './types';

export const RESCUE_AIM_TICKS = 5 * TICK_HZ;

export interface RescueContext { used: boolean; won: boolean; pvpOrDaily: boolean }

/** only a lost champion match, and only before the session's one chance is spent */
export const canRescue = (c: RescueContext): boolean => !c.used && !c.won && !c.pvpOrDaily;

/** turns a lost match back into the aim phase of its last round; false when there is nothing to replay */
export function rescueMatch(m: MatchState): boolean {
  if (m.phase !== 'matchEnd' || m.winner !== 1) return false;
  const [player, foe] = m.sim.loadouts;
  const ratio = Math.max(0, m.sim.balls[1].hp) / m.sim.balls[1].maxHp;
  m.wins[1]--;
  m.roundLog.pop();
  // the replay is the same fight, so the same build
  m.locked = true;
  m.sparks -= m.sim.sparks[0];
  m.sim = createSim(player, foe, m.roundSeed);
  const b = m.sim.balls[1];
  b.hp = Math.max(1, b.maxHp * ratio);
  m.winner = null;
  m.phase = 'aim';
  m.phaseTicks = 0;
  m.dashUsed = false;
  m.aimTicks = RESCUE_AIM_TICKS;
  return true;
}

/** what the lost match changed, so that the replayed one counts instead of it */
export interface Defeat { coins: number; winStreak: number }

/** the replay is decided: takes the first defeat back, right before the new result is applied */
export function revertDefeat(s: SaveData, d: Defeat): void {
  s.coins = Math.max(0, s.coins - d.coins);
  s.losses = Math.max(0, s.losses - 1);
  s.winStreak = d.winStreak;
}
