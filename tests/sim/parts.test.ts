// every one of the 60 parts runs through the real simulation and does something of its own
import { describe, expect, it } from 'vitest';
import { AURAS, AURA_IDS, WALLS, WALL_IDS, WEAPONS, WEAPON_IDS, partDef } from '../../src/game/sim/data';
import { ARENA, createSim, hashSim, launchBall, speedOf, stepSim } from '../../src/game/sim/physics';
import type { Loadout, SimState } from '../../src/game/sim/types';
import { L, allFinite } from './helpers';

const TICKS = 1200;

/** 20 s of fighting with sturdy balls; the enemy shoots, so projectile parts have something to answer */
function run(player: Loadout) {
  const signature: string[] = [];
  let events = 0, dealt = 0;
  for (const seed of [3, 11, 29]) {
    const s: SimState = createSim({ ...player, hpScale: 20 }, L({ base: 'vamp', weapon1: 'turret', weapon2: 'blade', hpScale: 20 }), seed);
    // start below half so that low-health parts wake up
    s.balls[0].hp = s.balls[0].maxHp * 0.45;
    launchBall(s, 0, -1.9 + seed * 0.03);
    launchBall(s, 1, 1.1);
    for (let i = 0; i < TICKS; i++) {
      stepSim(s);
      events += s.events.length;
      expect(allFinite(s)).toBe(true);
      for (const b of s.balls) {
        expect(Math.hypot(b.vx, b.vy)).toBeCloseTo(speedOf(s, b), 6);
        expect(b.x).toBeGreaterThanOrEqual(0);
        expect(b.x).toBeLessThanOrEqual(ARENA);
      }
      if (i % 200 === 199) signature.push(hashSim(s));
    }
    dealt += s.balls[1].maxHp - s.balls[1].hp;
  }
  return { signature: signature.join(' '), events, dealt };
}

describe('catalogue', () => {
  it('has 20 weapons, 20 body parts and 20 wall parts with unique ids', () => {
    expect(WEAPON_IDS).toHaveLength(20);
    expect(AURA_IDS).toHaveLength(20);
    expect(WALL_IDS).toHaveLength(20);
    expect(new Set([...WEAPON_IDS, ...AURA_IDS, ...WALL_IDS]).size).toBe(60);
  });
  it.each([['weapon', WEAPONS], ['aura', AURAS], ['wall', WALLS]] as const)('%s names, colours and traits are all different', (_, table) => {
    for (const key of ['ko', 'name', 'color', 'trait'] as const) expect(new Set(Object.values(table).map((p) => p[key])).size).toBe(20);
    for (const id of Object.keys(table)) expect(partDef(id as never).ko.length).toBeGreaterThan(0);
  });
});

const seen = { weapon: new Set<string>(), aura: new Set<string>(), wall: new Set<string>() };

describe('weapons (20)', () => {
  const none = run(L()).signature;
  it.each(WEAPON_IDS)('%s hits and changes the fight in either slot', (id) => {
    const alone = run(L({ weapon1: id }));
    expect(alone.dealt).toBeGreaterThan(0);
    const second = run(L({ weapon2: id }));
    expect(second.signature).not.toBe(none);
    seen.weapon.add(alone.signature);
  });
  it('all twenty behave differently', () => expect(seen.weapon.size).toBe(20));
});

describe('body parts (20)', () => {
  const none = run(L()).signature;
  it.each(AURA_IDS)('%s changes the fight', (id) => {
    const r = run(L({ aura: id }));
    expect(r.signature).not.toBe(none);
    seen.aura.add(r.signature);
  });
  it('all twenty behave differently', () => expect(seen.aura.size).toBe(20));
});

describe('wall parts (20)', () => {
  const none = run(L()).signature;
  it.each(WALL_IDS)('%s changes the fight', (id) => {
    const r = run(L({ wall: id }));
    expect(r.signature).not.toBe(none);
    seen.wall.add(r.signature);
  });
  it('all twenty behave differently', () => expect(seen.wall.size).toBe(20));
});
