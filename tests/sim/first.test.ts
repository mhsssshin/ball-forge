// the first fight of a new save: weaker opponent, one round, always won quickly enough to open the box inside 30 s
import { describe, expect, it } from 'vitest';
import { Fx } from '../../src/game/render/fx';
import { champion } from '../../src/game/sim/data';
import { launch, stepMatch } from '../../src/game/sim/match';
import { FIRST_FIGHT_HP, applyMatchResult, campaignFoe, campaignMatch, defaultSave, openBox } from '../../src/game/sim/meta';
import { maxHpOf } from '../../src/game/sim/physics';
import type { MatchState, SaveData } from '../../src/game/sim/types';

const SEEDS = 1000;
/** the real game seeds from the clock, so the seeds are spread over the whole range */
const seedOf = (i: number): number => (Math.imul(i + 1, 2654435761) >>> 0) || 1;

/** frames from the FIGHT! tap to matchEnd at 60 Hz, hit stop included. angle = null: no input at all. */
function play(m: MatchState, angle: number | null): number {
  const fx = new Fx();
  let frames = 0;
  if (angle !== null) launch(m, angle);
  for (; frames < 60 * 120 && m.phase !== 'matchEnd'; frames++) {
    if (fx.hitstop > 0) { fx.hitstop--; continue; }
    stepMatch(m);
    fx.consume(m.sim.events, m.sim);
    m.sim.events.length = 0;
    if (fx.hitstop <= 0) fx.update(1 / 60);
  }
  return frames;
}

function measure(save: SaveData, angle: (i: number) => number | null) {
  let wins = 0, worst = 0, total = 0;
  for (let i = 0; i < SEEDS; i++) {
    const m = campaignMatch(save, seedOf(i));
    const sec = play(m, angle(i)) / 60;
    if (m.winner === 0) wins++;
    worst = Math.max(worst, sec);
    total += sec;
  }
  return { wins, worst, mean: total / SEEDS };
}

describe('the opponent before the first win', () => {
  it('has 70% of the usual max hp, in the hp bar too', () => {
    const s = defaultSave();
    const usual = maxHpOf(champion(1).loadout);
    expect(FIRST_FIGHT_HP).toBe(0.7);
    expect(maxHpOf(campaignFoe(s))).toBe(Math.round(usual * 0.7));
    const [, foe] = campaignMatch(s, 1).sim.balls;
    expect([foe.hp, foe.maxHp]).toEqual([Math.round(usual * 0.7), Math.round(usual * 0.7)]);
  });
  it('is a single round even with best-of-three chosen, and stays weak after a loss', () => {
    const s = { ...defaultSave(), quick: false };
    expect(campaignMatch(s, 1).roundsToWin).toBe(1);
    applyMatchResult(s, 1, false);
    expect(campaignFoe(s).hpScale).toBeCloseTo(champion(1).loadout.hpScale * 0.7);
    expect(campaignMatch(s, 2).roundsToWin).toBe(1);
  });
  it('is back to normal after the first win, on stage 1 and above', () => {
    const s = { ...defaultSave(), quick: false };
    applyMatchResult(s, 1, true);
    expect(openBox(s)).toMatchObject({ id: 'shards' });
    for (const stage of [1, 2]) {
      s.stage = stage;
      expect(campaignFoe(s)).toEqual(champion(stage).loadout);
      expect(campaignMatch(s, 3).roundsToWin).toBe(3);
    }
    s.quick = true;
    expect(campaignMatch(s, 3).roundsToWin).toBe(1);
  });
  it('never weakens a stage above 1', () => {
    const s = { ...defaultSave(), unlocked: 5, stage: 5 };
    expect(campaignFoe(s)).toEqual(champion(5).loadout);
  });
});

describe(`first-win guarantee over ${SEEDS} seeds`, () => {
  it('wins every time with no input, in under 20 s from the FIGHT! tap', () => {
    const r = measure(defaultSave(), () => null);
    console.log(`no input: ${r.wins}/${SEEDS} won, FIGHT->matchEnd worst ${r.worst.toFixed(2)}s mean ${r.mean.toFixed(2)}s`);
    expect(r.wins).toBe(SEEDS);
    expect(r.worst).toBeLessThanOrEqual(20);
  });
  it('wins every time wherever the player aims', () => {
    const r = measure(defaultSave(), (i) => (i / SEEDS) * Math.PI * 2 - Math.PI);
    console.log(`aimed: ${r.wins}/${SEEDS} won, launch->matchEnd worst ${r.worst.toFixed(2)}s mean ${r.mean.toFixed(2)}s`);
    expect(r.wins).toBe(SEEDS);
    // aiming can only happen inside the 3 s countdown
    expect(r.worst + 3).toBeLessThanOrEqual(20);
  });
});
