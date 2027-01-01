// second chance: when it is offered, what it replays and how the result counts
import { describe, expect, it } from 'vitest';
import { champion } from '../../src/game/sim/data';
import { createMatch, runMatch } from '../../src/game/sim/match';
import { applyMatchResult, defaultSave, playerLoadout } from '../../src/game/sim/meta';
import { hashSim } from '../../src/game/sim/physics';
import { RESCUE_AIM_TICKS, canRescue, rescueMatch, revertDefeat } from '../../src/game/sim/rescue';
import type { MatchState } from '../../src/game/sim/types';

const lost = (seed = 1): MatchState => runMatch(createMatch(playerLoadout(defaultSave(0)), champion(10).loadout, seed, 3));

describe('second chance', () => {
  it('is offered on the first champion defeat only', () => {
    expect(canRescue({ used: false, won: false, pvpOrDaily: false })).toBe(true);
    expect(canRescue({ used: true, won: false, pvpOrDaily: false })).toBe(false);
    expect(canRescue({ used: false, won: true, pvpOrDaily: false })).toBe(false);
  });

  it('is never offered in PvP or the daily ghost', () => {
    expect(canRescue({ used: false, won: false, pvpOrDaily: true })).toBe(false);
  });

  it('replays the last round: same seed, foe hp kept, player whole, score kept', () => {
    const m = lost();
    expect(m.winner).toBe(1);
    const seed = m.roundSeed, wins = m.wins[1], foe = m.sim.balls[1].hp / m.sim.balls[1].maxHp;
    expect(rescueMatch(m)).toBe(true);
    const [a, b] = m.sim.balls;
    expect([m.phase, m.winner, m.wins[1], m.roundSeed, m.aimTicks]).toEqual(['aim', null, wins - 1, seed, RESCUE_AIM_TICKS]);
    expect(a.hp).toBe(a.maxHp);
    expect(b.hp / b.maxHp).toBeCloseTo(Math.max(foe, 1 / b.maxHp), 6);
  });

  it('is deterministic for the same seed', () => {
    const a = lost(), b = lost();
    rescueMatch(a);
    rescueMatch(b);
    runMatch(a);
    runMatch(b);
    expect([a.winner, hashSim(a.sim)]).toEqual([b.winner, hashSim(b.sim)]);
  });

  it('counts as one match: the first defeat is taken back', () => {
    const s = { ...defaultSave(0), winStreak: 2 };
    const r = applyMatchResult(s, 1, false);
    revertDefeat(s, { coins: r.coins, winStreak: 2 });
    expect([s.coins, s.losses, s.winStreak]).toEqual([0, 0, 2]);
    applyMatchResult(s, 1, true);
    expect([s.wins, s.losses, s.winStreak]).toEqual([1, 0, 3]);
  });

  it('refuses a match that was not lost', () => {
    const m = createMatch(playerLoadout(defaultSave(0)), champion(1).loadout, 1);
    expect(rescueMatch(m)).toBe(false);
  });
});
