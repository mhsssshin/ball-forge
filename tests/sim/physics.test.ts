import { describe, expect, it } from 'vitest';
import { BASES, GIMMICK_IDS, WEAPON_IDS } from '../../src/game/sim/data';
import { createMatch, launch, runMatch, stepMatch, AIM_TICKS } from '../../src/game/sim/match';
import { ARENA, collide, createSim, damage, hashSim, onWall, stepSim, updateWeapon } from '../../src/game/sim/physics';
import type { BaseId, GimmickId, Loadout, SimState, WeaponId } from '../../src/game/sim/types';

const L = (base: BaseId = 'heavy', weapon: WeaponId = 'blade', gimmick: GimmickId | null = null, lv = 1): Loadout => ({
  base, weapon, gimmick, levels: { base: lv, weapon: lv, gimmick: lv }, hpScale: 1, dmgScale: 1,
});

/** two balls a fixed distance apart, at rest */
function duel(a: Loadout, b: Loadout, gap = 100): SimState {
  const s = createSim(a, b, 1);
  Object.assign(s.balls[0], { x: 250, y: 300, angle: 0 });
  Object.assign(s.balls[1], { x: 250 + gap, y: 300 });
  return s;
}

describe('collision', () => {
  it('conserves momentum and energy between equal masses', () => {
    const s = duel(L('vamp'), L('vamp'), 75);
    const [a, b] = s.balls;
    a.vx = 200; b.vx = -100;
    expect(collide(s, a, b)).toBe(true);
    expect(a.vx).toBeCloseTo(-100);
    expect(b.vx).toBeCloseTo(200);
    expect(b.x - a.x).toBeCloseTo(a.r + b.r);
  });

  it('heavy knocks the other ball 35% harder', () => {
    const run = (base: BaseId) => {
      const s = duel(L(base), L('vamp'), 75);
      s.balls[0].mass = 1;
      s.balls[0].vx = 300;
      collide(s, s.balls[0], s.balls[1]);
      return s.balls[1].vx;
    };
    expect(run('heavy') / run('vamp')).toBeCloseTo(1.35);
  });

  it('damages both on a hard hit, not on a soft touch', () => {
    const s = duel(L(), L(), 75);
    s.balls[0].vx = 20;
    collide(s, s.balls[0], s.balls[1]);
    expect(s.balls[1].hp).toBe(s.balls[1].maxHp);
    Object.assign(s.balls[1], { x: 325, vx: 0 });
    s.balls[0].vx = 400;
    collide(s, s.balls[0], s.balls[1]);
    expect(s.balls[1].hp).toBeLessThan(s.balls[1].maxHp);
    expect(s.balls[0].hp).toBeLessThan(s.balls[0].maxHp);
  });

  it('does not report distant balls', () => {
    const s = duel(L(), L(), 200);
    expect(collide(s, s.balls[0], s.balls[1])).toBe(false);
  });
});

describe('damage traits', () => {
  it('glass deals +45%', () => {
    const s = duel(L('glass'), L('vamp'));
    expect(damage(s, 0, s.balls[1], 10, 'weapon')).toBeCloseTo(14.5);
  });
  it('iron takes 25% less collision damage only', () => {
    const s = duel(L('vamp'), L('iron'));
    expect(damage(s, 0, s.balls[1], 10, 'collide')).toBeCloseTo(7.5);
    expect(damage(s, 0, s.balls[1], 10, 'weapon')).toBeCloseTo(10);
  });
  it('iron reflects part of collision damage', () => {
    const s = duel(L('vamp'), L('iron'), 75);
    const t = duel(L('vamp'), L('vamp'), 75);
    for (const x of [s, t]) { x.balls[0].vx = 400; collide(x, x.balls[0], x.balls[1]); }
    const taken = (x: SimState) => x.balls[0].maxHp - x.balls[0].hp;
    expect(s.events.filter((e) => e.type === 'hit' && e.team === 1).length).toBe(2);
    expect(taken(s)).toBeGreaterThan(0);
    expect(taken(t)).toBeGreaterThan(0);
  });
  it('vampire heals 18% of damage dealt', () => {
    const s = duel(L('vamp'), L());
    s.balls[0].hp = 50;
    damage(s, 0, s.balls[1], 20, 'weapon');
    expect(s.balls[0].hp).toBeCloseTo(53.6);
  });
  it('never deals more than the remaining hp and emits ko', () => {
    const s = duel(L(), L());
    expect(damage(s, 0, s.balls[1], 9999, 'weapon')).toBe(120);
    expect(s.balls[1].hp).toBe(0);
    expect(s.events.some((e) => e.type === 'ko')).toBe(true);
  });
});

describe('weapons', () => {
  const tick = (s: SimState, seconds: number) => {
    for (let i = 0; i < seconds * 60; i++) updateWeapon(s, s.balls[0]);
  };
  const lost = (s: SimState) => s.balls[1].maxHp - s.balls[1].hp;

  it.each(WEAPON_IDS)('%s damages an enemy in reach', (w) => {
    const s = duel(L('heavy', w), L(), 100);
    tick(s, 4);
    for (let i = 0; i < 40; i++) stepSimProjectiles(s);
    expect(lost(s)).toBeGreaterThan(0);
  });
  it('blade stacks on every hit', () => {
    const s = duel(L('heavy', 'blade'), L(), 100);
    tick(s, 2);
    expect(s.balls[0].stacks).toBeGreaterThan(1);
  });
  it('axe hits harder than blade', () => {
    const first = (w: WeaponId) => {
      const s = duel(L('heavy', w), L(), 110);
      for (let i = 0; i < 200 && lost(s) === 0; i++) updateWeapon(s, s.balls[0]);
      return lost(s);
    };
    expect(first('axe')).toBeGreaterThan(first('blade') * 2);
  });
  it('spike poisons over time', () => {
    const s = duel(L('heavy', 'spike'), L(), 90);
    updateWeapon(s, s.balls[0]);
    expect(s.balls[1].poisonT).toBeGreaterThan(2);
    expect(s.balls[1].poisonDps).toBeGreaterThan(0);
  });
  it('turret fires bullets on a 2.2 s cycle', () => {
    const s = duel(L('heavy', 'turret'), L(), 300);
    tick(s, 2);
    expect(s.projectiles).toHaveLength(0);
    tick(s, 0.3);
    expect(s.projectiles).toHaveLength(2);
  });
  it('shock and bomb spare a far enemy', () => {
    for (const w of ['shock', 'bomb'] as const) {
      const s = duel(L('heavy', w), L(), 320);
      tick(s, 4);
      expect(lost(s)).toBe(0);
    }
  });
  it('bomb goes off early after enough bumps', () => {
    const s = duel(L('heavy', 'bomb'), L(), 120);
    s.balls[0].bumps = 4;
    updateWeapon(s, s.balls[0]);
    expect(s.events.some((e) => e.type === 'explode')).toBe(true);
    expect(lost(s)).toBeGreaterThan(0);
  });
  it('level raises weapon damage', () => {
    const at = (lv: number) => {
      const s = duel(L('vamp', 'spike', null, lv), L(), 90);
      updateWeapon(s, s.balls[0]);
      return lost(s);
    };
    expect(at(5) / at(1)).toBeCloseTo(1.48);
  });
});

/** flies bullets without moving the balls */
function stepSimProjectiles(s: SimState): void {
  for (const p of s.projectiles) {
    p.x += p.vx / 60; p.y += p.vy / 60;
    const t = s.balls[1];
    if (p.dmg && Math.hypot(t.x - p.x, t.y - p.y) < t.r + p.r) { damage(s, p.team, t, p.dmg, 'effect'); p.dmg = 0; }
  }
}

describe('wall gimmicks', () => {
  const wall = (g: GimmickId) => {
    const s = duel(L('heavy', 'blade', g), L(), 250);
    onWall(s, s.balls[0], 0, 300);
    return s;
  };
  it('covers all five', () => expect(GIMMICK_IDS).toHaveLength(5));
  it('shards scatters three', () => {
    expect(wall('shards').projectiles.filter((p) => p.kind === 'shard')).toHaveLength(3);
  });
  it('venom leaves a pool that hurts', () => {
    const s = wall('venom');
    expect(s.zones[0]).toMatchObject({ kind: 'venom', life: 3.5 });
    Object.assign(s.balls[1], { x: s.zones[0].x + 30, y: s.zones[0].y });
    stepSim(s);
    expect(s.balls[1].hp).toBeLessThan(s.balls[1].maxHp);
  });
  it('web slows by 35% for 1.5 s', () => {
    const s = wall('web');
    Object.assign(s.balls[1], { x: 40, y: 300 });
    stepSim(s);
    expect(s.balls[1].slowT).toBeCloseTo(1.5);
  });
  it('charge empowers the next direct hit once', () => {
    const s = duel(L('heavy', 'blade', 'charge'), L(), 250);
    s.balls[0].calm = 4;
    expect(damage(s, 0, s.balls[1], 10, 'weapon')).toBeGreaterThan(18);
    expect(damage(s, 0, s.balls[1], 10, 'weapon')).toBeCloseTo(10);
  });
  it('split spawns one decoy at half health, once', () => {
    const s = duel(L('heavy', 'blade', 'split'), L(), 250);
    s.balls[0].hp = 55;
    stepSim(s);
    expect(s.balls.filter((b) => b.decoy)).toHaveLength(1);
    s.balls = s.balls.filter((b) => !b.decoy);
    stepSim(s);
    expect(s.balls.filter((b) => b.decoy)).toHaveLength(0);
  });
});

describe('match and determinism', () => {
  it('auto launches after the 3 s countdown', () => {
    const m = createMatch(L(), L(), 5);
    for (let i = 0; i < AIM_TICKS - 1; i++) stepMatch(m);
    expect(m.phase).toBe('aim');
    stepMatch(m);
    expect(m.phase).toBe('clash');
  });
  it('rejects a second launch and bad angles', () => {
    const m = createMatch(L(), L(), 5);
    expect(launch(m, NaN)).toBe(false);
    expect(launch(m, -1.5)).toBe(true);
    expect(launch(m, -1.5)).toBe(false);
  });
  it('gives identical hashes for identical seed and input', () => {
    const run = (seed: number) => {
      const m = createMatch(L('glass', 'bomb', 'shards'), L('vamp', 'turret', 'split'), seed);
      launch(m, -1.2);
      const out: string[] = [];
      for (let i = 0; i < 900; i++) { stepMatch(m); if (i % 100 === 0) out.push(hashSim(m.sim)); }
      return out;
    };
    expect(run(42)).toEqual(run(42));
    expect(run(42)).not.toEqual(run(43));
  });
  it('every build finishes, stays inside the arena and ends by the time limit', () => {
    const bases = Object.keys(BASES) as BaseId[];
    for (let i = 0; i < 60; i++) {
      const a = L(bases[i % 5], WEAPON_IDS[i % 6], GIMMICK_IDS[i % 5]);
      const b = L(bases[(i + 2) % 5], WEAPON_IDS[(i + 3) % 6], GIMMICK_IDS[(i + 1) % 5]);
      const m = createMatch(a, b, i + 1, 3);
      runMatch(m);
      expect(m.phase).toBe('matchEnd');
      expect(Math.max(...m.wins)).toBe(3);
      for (const x of m.sim.balls) {
        expect(x.x).toBeGreaterThanOrEqual(0);
        expect(x.x).toBeLessThanOrEqual(ARENA);
        expect(Number.isFinite(x.hp)).toBe(true);
      }
    }
  });
});
