// the once-per-round dash
import { describe, expect, it } from 'vitest';
import { BASES, champion } from '../../src/game/sim/data';
import { AIM_TICKS, createMatch, intervene, launch, stepMatch } from '../../src/game/sim/match';
import { campaignMatch, defaultSave } from '../../src/game/sim/meta';
import { CRUISE, DASH_GUARD, DASH_RAM, DASH_SEC, collide, createSim, hashSim, speedOf, stepSim } from '../../src/game/sim/physics';
import type { MatchState, SimState } from '../../src/game/sim/types';
import { L, heading } from './helpers';

const speed = (b: { vx: number; vy: number }): number => Math.hypot(b.vx, b.vy);

/** a fight in progress, the balls placed apart and the player heading away from the opponent */
function fighting(rounds = 1): MatchState {
  const m = createMatch(L(), L(), 5, rounds);
  launch(m, -Math.PI / 2);
  const [a, b] = m.sim.balls;
  Object.assign(a, { x: 150, y: 450, vx: -200, vy: 300 });
  Object.assign(b, { x: 420, y: 160 });
  return m;
}

describe('the dash', () => {
  it('turns the ball at the opponent and speeds it up at once', () => {
    const m = fighting();
    const [a, b] = m.sim.balls;
    const before = speedOf(m.sim, a);
    expect(intervene(m)).toBe(true);
    expect(heading(a)).toBeCloseTo(Math.atan2(b.y - a.y, b.x - a.x), 6);
    expect(before).toBeCloseTo(CRUISE * BASES.heavy.speed, 6);
    expect(speed(a)).toBeCloseTo(before * 1.45, 6);
    expect([a.boostT, a.dashT]).toEqual([DASH_SEC, DASH_SEC]);
    expect(m.sim.events[m.sim.events.length - 1]).toMatchObject({ type: 'dash', team: 0, amount: 0, part: 'heavy', x2: b.x, y2: b.y });
  });
  it('does not stack with another boost: the longer one stays, at x1.45', () => {
    const m = fighting();
    const [a] = m.sim.balls;
    a.boostT = 2;
    const before = speedOf(m.sim, a);
    expect(intervene(m)).toBe(true);
    expect(a.boostT).toBe(2);
    expect(speed(a)).toBeCloseTo(before, 6);
  });
  it('ends after DASH_SEC', () => {
    const m = fighting();
    intervene(m);
    const [a, b] = m.sim.balls;
    Object.assign(b, { hp: 1e9, maxHp: 1e9 });
    for (let i = 0; i < Math.ceil(DASH_SEC * 60) + 1; i++) stepMatch(m);
    expect([a.boostT, a.dashT]).toEqual([0, 0]);
  });
  it('rams: the first body hit deals double and takes half', () => {
    const hit = (dashing: boolean): [number, number, SimState] => {
      const s = createSim(L(), L(), 1);
      const [a, b] = s.balls;
      Object.assign(a, { x: 250, y: 300, vx: 400, vy: 0, dashT: dashing ? DASH_SEC : 0 });
      Object.assign(b, { x: 350, y: 300, vx: -400, vy: 0 });
      collide(s, a, b);
      return [b.maxHp - b.hp, a.maxHp - a.hp, s];
    };
    const [dealt, taken] = hit(false);
    const [rammed, guarded, s] = hit(true);
    expect(rammed).toBeCloseTo(dealt * DASH_RAM, 6);
    expect(guarded).toBeCloseTo(taken * DASH_GUARD, 6);
    expect(s.balls[0].dashT).toBe(0);
    expect(s.events.filter((e) => e.type === 'dash')).toMatchObject([{ team: 0, amount: 1 }]);
  });
  it('works once a round', () => {
    const m = fighting();
    expect(intervene(m)).toBe(true);
    const hash = hashSim(m.sim);
    expect(intervene(m)).toBe(false);
    expect(hashSim(m.sim)).toBe(hash);
  });
  it('fails outside the fight and for a ball that is down', () => {
    const aim = createMatch(L(), L(), 1);
    expect(intervene(aim)).toBe(false);
    const m = fighting();
    m.sim.balls[0].hp = 0;
    expect(intervene(m)).toBe(false);
    expect(m.dashUsed).toBe(false);
    for (const phase of ['roundEnd', 'matchEnd'] as const) expect(intervene({ ...fighting(), phase })).toBe(false);
  });
  it('is charged again in the next round', () => {
    const m = fighting(3);
    expect(intervene(m)).toBe(true);
    m.sim.balls[1].hp = 0;
    stepMatch(m);
    expect(m.phase).toBe('roundEnd');
    expect(intervene(m)).toBe(false);
    for (let i = 0; i < 200 && m.phase !== 'aim'; i++) stepMatch(m);
    expect([m.round, m.dashUsed]).toEqual([2, false]);
    for (let i = 0; i < AIM_TICKS; i++) stepMatch(m);
    expect(m.phase).toBe('clash');
    expect(intervene(m)).toBe(true);
  });
  it('leaves a fight without it exactly as before', () => {
    const run = (s: SimState): string => { for (let i = 0; i < 600; i++) stepSim(s); return hashSim(s); };
    const a = createMatch(L(), champion(5).loadout, 77), b = createMatch(L(), champion(5).loadout, 77), c = createMatch(L(), champion(5).loadout, 77);
    for (const m of [a, b, c]) launch(m, -1);
    // a refused call changes nothing; a used one does
    b.dashUsed = true;
    expect(intervene(b)).toBe(false);
    expect(intervene(c)).toBe(true);
    const plain = run(a.sim);
    expect(run(b.sim)).toBe(plain);
    expect(run(c.sim)).not.toBe(plain);
    expect(a.sim.balls.every((x) => x.dashT === 0)).toBe(true);
  });
  it('never costs the first fight of a new save', () => {
    for (let i = 0; i < 300; i++) {
      const m = campaignMatch(defaultSave(), (Math.imul(i + 1, 2654435761) >>> 0) || 1);
      let fought = 0;
      for (let t = 0; t < 3000 && m.phase !== 'matchEnd'; t++) {
        stepMatch(m);
        if (m.phase === 'clash' && fought++ === i % 240) intervene(m);
      }
      expect(m.winner).toBe(0);
    }
  });
});
