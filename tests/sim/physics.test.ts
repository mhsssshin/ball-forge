import { describe, expect, it } from 'vitest';
import { BASES, BASE_IDS, AURA_IDS, WALL_IDS, WEAPON_IDS } from '../../src/game/sim/data';
import { AIM_TICKS, createMatch, launch, runMatch, stepMatch } from '../../src/game/sim/match';
import { ARENA, BALL_R, CRUISE, collide, createSim, damage, hashSim, launchBall, onWall, speedOf, stepSim, updateAura, updateProjectiles, updateWeapons } from '../../src/game/sim/physics';
import type { AuraId, BaseId, SimState, WallId, WeaponId } from '../../src/game/sim/types';
import { L, heading } from './helpers';

/** two balls a fixed distance apart, at rest */
function duel(a = L(), b = L(), gap = 140): SimState {
  const s = createSim(a, b, 1);
  Object.assign(s.balls[0], { x: 230, y: 300 });
  Object.assign(s.balls[1], { x: 230 + gap, y: 300 });
  return s;
}

describe('straight lines at constant speed', () => {
  it('uses the bigger ball: radius 56, +40% over 40', () => {
    expect(BALL_R).toBe(56);
    expect(createSim(L(), L(), 1).balls.every((b) => b.r === 56)).toBe(true);
  });

  it('launches at its own cruise speed along the aimed angle', () => {
    for (const base of BASE_IDS) {
      const s = createSim(L({ base }), L(), 1);
      launchBall(s, 0, -1.2);
      expect(Math.hypot(s.balls[0].vx, s.balls[0].vy)).toBeCloseTo(CRUISE * BASES[base].speed);
      expect(heading(s.balls[0])).toBeCloseTo(-1.2);
    }
  });

  it('keeps speed every tick and never curves between bounces', () => {
    let free = 0, bounces = 0;
    for (const seed of [1, 2, 3, 4, 5]) {
      const s = createSim(L({ hpScale: 30 }), L({ base: 'speed', hpScale: 30 }), seed);
      launchBall(s, 0, -1.3);
      launchBall(s, 1, 0.7);
      for (let i = 0; i < 1800; i++) {
        const before = s.balls.map(heading);
        stepSim(s);
        const turned = s.events.some((e) => ['wall', 'collide', 'hit', 'yank', 'block'].includes(e.type));
        const touching = Math.hypot(s.balls[0].x - s.balls[1].x, s.balls[0].y - s.balls[1].y) < BALL_R * 2 + 20;
        for (const [k, b] of s.balls.entries()) {
          expect(Math.hypot(b.vx, b.vy)).toBeCloseTo(speedOf(s, b), 6);
          if (!turned && !touching) { expect(heading(b)).toBeCloseTo(before[k], 9); free++; }
        }
        bounces += s.events.filter((e) => e.type === 'collide').length;
      }
    }
    expect(free).toBeGreaterThan(10000);
    expect(bounces).toBeGreaterThan(20);
  });

  it('mirrors off a wall: only the normal component flips', () => {
    const s = duel(L(), L(), 300);
    const b = s.balls[0];
    Object.assign(b, { x: BALL_R + 1, y: 150 });
    Object.assign(s.balls[1], { x: 500, y: 450 });
    launchBall(s, 0, Math.PI - 0.6);
    const { vx, vy } = b;
    stepSim(s);
    expect(b.vx).toBeCloseTo(-vx, 9);
    expect(b.vy).toBeCloseTo(vy, 9);
  });

  it('wall boost changes speed only, not direction', () => {
    const s = duel(L({ wall: 'bounceboost' }), L(), 300);
    const b = s.balls[0];
    launchBall(s, 0, -0.9);
    const h = heading(b), v = Math.hypot(b.vx, b.vy);
    onWall(s, b, 0, 300);
    expect(heading(b)).toBeCloseTo(h, 9);
    expect(Math.hypot(b.vx, b.vy)).toBeCloseTo(v * 1.45);
  });

  it('tilts a dead-vertical launch so the balls cannot loop past each other', () => {
    const s = createSim(L(), L(), 1);
    launchBall(s, 0, -Math.PI / 2);
    expect(Math.abs(s.balls[0].vx)).toBeGreaterThan(20);
    expect(s.balls[0].vy).toBeLessThan(0);
  });
});

describe('collision', () => {
  it('turns both balls away from each other and keeps their speeds', () => {
    const s = duel(L({ base: 'vamp' }), L({ base: 'iron' }), 110);
    launchBall(s, 0, 0.3);
    launchBall(s, 1, Math.PI + 0.3);
    const speeds = s.balls.map((b) => Math.hypot(b.vx, b.vy));
    expect(collide(s, s.balls[0], s.balls[1])).toBe(true);
    expect(s.balls[0].vx).toBeLessThan(0);
    expect(s.balls[1].vx).toBeGreaterThan(0);
    s.balls.forEach((b, i) => expect(Math.hypot(b.vx, b.vy)).toBeCloseTo(speeds[i]));
    expect(s.balls[1].x - s.balls[0].x).toBeCloseTo(BALL_R * 2);
  });
  it('damages both on a hard hit, not on a soft touch', () => {
    const s = duel(L(), L(), 110);
    s.balls[0].vx = 20;
    collide(s, s.balls[0], s.balls[1]);
    expect(s.balls[1].hp).toBe(s.balls[1].maxHp);
    Object.assign(s.balls[1], { x: 340, vx: 0 });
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
  const vamp = L({ base: 'vamp' });
  it('glass deals +45%, heavy collides +25%', () => {
    expect(damage(duel(L({ base: 'glass' }), vamp), 0, duel(vamp, vamp).balls[1], 10, 'weapon')).toBeCloseTo(14.5);
    const s = duel(L(), vamp);
    expect(damage(s, 0, s.balls[1], 10, 'collide')).toBeCloseTo(12.5);
  });
  it('iron takes 25% less collision damage only', () => {
    const s = duel(vamp, L({ base: 'iron' }));
    expect(damage(s, 0, s.balls[1], 10, 'collide')).toBeCloseTo(7.5);
    expect(damage(s, 0, s.balls[1], 10, 'weapon')).toBeCloseTo(10);
  });
  it('vampire heals 18% of damage dealt', () => {
    const s = duel(vamp, L());
    s.balls[0].hp = 50;
    damage(s, 0, s.balls[1], 20, 'weapon');
    expect(s.balls[0].hp).toBeCloseTo(53.6);
  });
  it('shield soaks first', () => {
    const s = duel(vamp, L({ aura: 'shield' }));
    expect(s.balls[1].shield).toBe(16);
    expect(damage(s, 0, s.balls[1], 20, 'weapon')).toBeCloseTo(4);
    expect(s.balls[1].shield).toBe(0);
  });
  it('never deals more than the remaining hp and emits ko', () => {
    const s = duel();
    expect(damage(s, 0, s.balls[1], 9999, 'weapon')).toBe(180);
    expect(s.balls[1].hp).toBe(0);
    expect(s.events.some((e) => e.type === 'ko')).toBe(true);
  });
});

describe('weapon slots', () => {
  const tick = (s: SimState, seconds: number) => {
    for (let i = 0; i < seconds * 60; i++) updateWeapons(s, s.balls[0]);
  };
  const lost = (s: SimState) => s.balls[1].maxHp - s.balls[1].hp;

  it('two equal blades both strike and turn against each other', () => {
    const one = duel(L(), L(), 140), two = duel(L({ weapon2: 'blade' }), L(), 140);
    tick(one, 5); tick(two, 5);
    expect(lost(two)).toBeGreaterThan(lost(one));
    const [a, b] = two.balls[0].slots;
    expect(a.angle).toBeGreaterThan(0);
    expect(b.angle).toBeLessThan(Math.PI / 2);
  });
  it('two guns sit at different angles and fire out of step', () => {
    const s = duel(L({ weapon1: 'turret', weapon2: 'turret' }), L(), 300);
    tick(s, 1);
    expect(s.projectiles).toHaveLength(2);
    tick(s, 1);
    expect(s.projectiles.length).toBeGreaterThan(2);
    expect(s.balls[0].slots[0].angle).not.toBeCloseTo(s.balls[0].slots[1].angle);
  });
  it('axe hits harder than blade', () => {
    const first = (w: WeaponId) => {
      const s = duel(L({ weapon1: w }), L(), 160);
      for (let i = 0; i < 300 && lost(s) === 0; i++) updateWeapons(s, s.balls[0]);
      return lost(s);
    };
    expect(first('axe')).toBeGreaterThan(first('blade') * 2);
  });
  it('spike poisons and fireball burns', () => {
    const s = duel(L({ weapon1: 'spike' }), L(), 125);
    updateWeapons(s, s.balls[0]);
    expect(s.balls[1].poisonT).toBeGreaterThan(2);
    const f = duel(L({ weapon1: 'fireball' }), L(), 250);
    for (let i = 0; i < 200; i++) { updateWeapons(f, f.balls[0]); updateProjectiles(f); }
    expect(lost(f)).toBeGreaterThanOrEqual(8);
    expect(f.balls[1].burnT).toBeGreaterThan(0);
  });
  it('level raises weapon damage', () => {
    const at = (lv: number) => {
      const s = duel(L({ base: 'vamp', weapon1: 'spike' }, lv), L(), 125);
      updateWeapons(s, s.balls[0]);
      return lost(s);
    };
    expect(at(5) / at(1)).toBeCloseTo(1.48);
  });
});

describe('body and wall effects', () => {
  const after = (aura: AuraId, gap: number, ticks: number) => {
    const s = duel(L({ aura }), L(), gap);
    for (let i = 0; i < ticks; i++) updateAura(s, s.balls[0]);
    return s;
  };
  it('ice slows a near enemy only', () => {
    expect(after('icemantle', 150, 1).balls[1].slowT).toBeGreaterThan(0);
    expect(after('icemantle', 320, 1).balls[1].slowT).toBe(0);
  });
  it('regen heals', () => {
    const s = duel(L({ aura: 'regen' }), L());
    s.balls[0].hp = 100;
    for (let i = 0; i < 70; i++) updateAura(s, s.balls[0]);
    expect(s.balls[0].hp).toBeCloseTo(103);
  });
  it('magnet turns the enemy once toward the owner', () => {
    const s = duel(L({ aura: 'magnet' }), L(), 250);
    launchBall(s, 1, 0.4);
    for (let i = 0; i < 181; i++) updateAura(s, s.balls[0]);
    expect(s.balls[1].vx).toBeLessThan(0);
  });
  const wall = (id: WallId) => {
    const s = duel(L({ wall: id }), L(), 250);
    onWall(s, s.balls[0], 0, 300);
    return s;
  };
  it('shards scatter three', () => expect(wall('shards').projectiles).toHaveLength(3));
  it('charge stores stacks that empower the next direct hit once', () => {
    const s = wall('charge');
    expect(damage(s, 0, s.balls[1], 10, 'weapon')).toBeCloseTo(12.5);
    expect(damage(s, 0, s.balls[1], 10, 'weapon')).toBeCloseTo(10);
  });
  it('split releases one short-lived mini ball', () => {
    const s = wall('split');
    s.balls[0].wallCd = 0;
    onWall(s, s.balls[0], 0, 300);
    expect(s.balls.filter((b) => b.decoy)).toHaveLength(1);
    for (let i = 0; i < 360; i++) stepSim(s);
    expect(s.balls.filter((b) => b.decoy)).toHaveLength(0);
  });
  it('venom leaves a pool that hurts', () => {
    const s = wall('venom');
    Object.assign(s.balls[1], { x: s.zones[0].x + 60, y: s.zones[0].y });
    stepSim(s);
    expect(s.balls[1].hp).toBeLessThan(s.balls[1].maxHp);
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
      const m = createMatch(L({ base: 'glass', weapon1: 'bomb', weapon2: 'laser', aura: 'shadow', wall: 'meteors' }), L({ base: 'vamp', weapon1: 'turret', aura: 'reactive', wall: 'split' }), seed);
      launch(m, -1.2);
      const out: string[] = [];
      for (let i = 0; i < 900; i++) { stepMatch(m); if (i % 100 === 0) out.push(hashSim(m.sim)); }
      return out;
    };
    expect(run(42)).toEqual(run(42));
    expect(run(42)).not.toEqual(run(43));
  });
  it('mixed builds all finish inside the arena', () => {
    for (let i = 0; i < 60; i++) {
      const build = (k: number) => L({ base: BASE_IDS[k % 5] as BaseId, weapon1: WEAPON_IDS[k % 20], weapon2: WEAPON_IDS[(k * 7 + 3) % 20], aura: AURA_IDS[(k * 3) % 20], wall: WALL_IDS[(k * 9 + 1) % 20] });
      const m = createMatch(build(i), build(i + 11), i + 1, 3);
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
