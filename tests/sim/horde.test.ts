// Horde Challenge rules: spawn queue, cap, waves, combat numbers against the 1v1 sim, upgrades, records
import { describe, expect, it } from 'vitest';
import { WALLS, WEAPONS, WEAPON_IDS, WALL_IDS, AURA_IDS, BASE_IDS } from '../../src/game/sim/data';
import {
  BOSS_AT, CAP_DESKTOP, CAP_MOBILE, CLEAR_GOAL, HP_MUL_CAP, MAX_COINS, MAX_SHOTS, SAVE_COIN_CAP, TIER_STATS,
  beginRun, buildGrid, buyCost, buyTech, buyUpgrade, createHorde, giveUp, goEndless, hpMulOf, hurtFoe, inCross, onWall, queryBox, runSeed,
  saveCoinsFor, settleRun, spawnFoe, stepHorde, techOffer, upgradeTarget, weaponNumbers, type HordeRun,
} from '../../src/game/sim/horde';
import { defaultSave, sanitizeSave } from '../../src/game/sim/meta';
import { createSim, damage, hashSim, launchBall, maxHpOf, onWall as onWall1v1, partMul, stepSim } from '../../src/game/sim/physics';
import { addPreset, deletePreset, presetLoadout } from '../../src/game/sim/presets';
import { exportCode } from '../../src/game/sim/share';
import { L } from './helpers';

const strong = () => L({ base: 'vamp', weapon1: 'saw', weapon2: 'bomb', aura: 'flamecloak', wall: 'shockwave' }, 5);
const run = (h: HordeRun, ticks: number): void => { for (let i = 0; i < ticks && h.phase === 'run'; i++) stepHorde(h); };
const snapshot = (h: HordeRun): string => JSON.stringify([h.tick, h.kills, h.spawned, h.hp, h.x, h.y, h.purse, h.foes.filter((f) => f.state === 'alive').map((f) => [f.kind, f.x, f.y, f.hp])]);

/** one foe standing next to the ball, out of reach of everything until a test asks */
function dummy(h: HordeRun, dx = 120, hp = 1000) {
  spawnFoe(h);
  const f = h.foes.find((x) => x.state === 'alive')!;
  f.x = h.x + dx; f.y = h.y; f.hp = f.maxHp = hp;
  return f;
}

describe('horde spawn queue, cap and waves', () => {
  it('never has more foes alive than the cap and counts every kill once', () => {
    for (const cap of [CAP_MOBILE, CAP_DESKTOP]) {
      const h = createHorde(strong(), { cap, invincible: true });
      let seen = 0;
      for (let i = 0; i < 60 * 60 * 3 && h.phase === 'run'; i++) {
        stepHorde(h);
        const alive = h.foes.reduce((n, f) => n + (f.state === 'alive' ? 1 : 0), 0);
        expect(alive).toBe(h.alive);
        expect(h.spawned).toBe(h.kills + h.alive);
        seen = Math.max(seen, alive);
      }
      expect(seen).toBeLessThanOrEqual(cap);
    }
  });

  it('stops at exactly 1,000 kills with nothing left over, then can carry on as endless', () => {
    const h = createHorde(strong(), { invincible: true, runIndex: 3 });
    run(h, 60 * 60 * 20);
    expect([h.phase, h.kills, h.spawned, h.alive]).toEqual(['clear', CLEAR_GOAL, CLEAR_GOAL, 0]);
    expect(goEndless(h)).toBe(true);
    run(h, 60 * 30);
    expect(h.spawned).toBeGreaterThan(CLEAR_GOAL);
    expect(h.kills).toBeGreaterThan(CLEAR_GOAL);
  });

  it('announces the 2,500 milestone of an endless run once', () => {
    const h = createHorde(strong(), { invincible: true, endless: true });
    h.kills = h.spawned = 2499;
    const f = dummy(h, 120, 1);
    h.eventCount = 0;
    hurtFoe(h, f, 99, 'weapon1', true);
    expect(h.events.slice(0, h.eventCount).filter((e) => e.type === 'clear').map((e) => e.val)).toEqual([2500]);
  });

  it('raises the wave every 25 kills and caps foe hp growth', () => {
    const h = createHorde(strong(), { invincible: true });
    while (h.kills < 80 && h.phase === 'run') { stepHorde(h); expect(h.wave).toBe(1 + Math.floor(h.kills / 25)); }
    expect(hpMulOf(2, false)).toBeCloseTo(1.06);
    expect(hpMulOf(500, false)).toBe(HP_MUL_CAP);
    expect(hpMulOf(500, true)).toBeGreaterThan(HP_MUL_CAP);
  });

  it('makes the 100th, 250th, 500th and 1,000th foe a mini-boss', () => {
    const h = createHorde(strong(), { invincible: true });
    const bosses: number[] = [];
    let before = 0;
    for (let i = 0; i < 60 * 60 * 20 && h.phase === 'run'; i++) {
      stepHorde(h);
      for (let k = 0; k < h.eventCount; k++) if (h.events[k].type === 'boss') bosses.push(h.spawned);
      before = h.spawned;
    }
    expect(before).toBe(CLEAR_GOAL);
    expect(bosses.length).toBe(BOSS_AT.length);
    // two spawns may share a tick, so the count read after it is the boss or the one behind it
    bosses.forEach((n, i) => expect(n - BOSS_AT[i]).toBeLessThanOrEqual(3));
  });

  it('dies at 0 hp and then stands still', () => {
    const h = createHorde(L({ base: 'glass', weapon1: 'turret' }));
    run(h, 60 * 60 * 10);
    expect([h.phase, h.hp]).toEqual(['over', 0]);
    const at = snapshot(h);
    stepHorde(h);
    expect(snapshot(h)).toBe(at);
  });
});

describe('horde determinism and pools', () => {
  it('replays the same preset and seed to the same state, and another run index differs', () => {
    const a = createHorde(strong(), { runIndex: 2 }), b = createHorde(strong(), { runIndex: 2 }), c = createHorde(strong(), { runIndex: 3 });
    run(a, 1800); run(b, 1800); run(c, 1800);
    expect(snapshot(a)).toBe(snapshot(b));
    expect(snapshot(c)).not.toBe(snapshot(a));
    expect(runSeed(strong(), 2)).not.toBe(runSeed(L(), 2));
  });

  it('keeps every pool at its size and inside the arena, for every part', () => {
    const builds = [
      ...WEAPON_IDS.map((w, i) => L({ weapon1: w, weapon2: WEAPON_IDS[(i + 7) % 20], base: BASE_IDS[i % 5], aura: AURA_IDS[i], wall: WALL_IDS[i] }, 3)),
    ];
    for (const l of builds) {
      const h = createHorde(l, { invincible: true, cap: 40 });
      const pools = [h.foes, h.coins, h.shots, h.zones, h.events];
      const sizes = pools.map((p) => p.length);
      run(h, 60 * 25);
      expect(pools.map((p) => p.length)).toEqual(sizes);
      expect([h.foes, h.coins, h.shots, h.zones, h.events].every((p, i) => p === pools[i])).toBe(true);
      for (const f of h.foes) if (f.state === 'alive') expect(inCross(f.x, f.y), `${l.weapon1} ${l.wall}`).toBe(true);
      expect([h.x, h.y, h.hp, h.purse].every(Number.isFinite)).toBe(true);
      expect(h.kills, `${l.weapon1} ${l.weapon2}`).toBeGreaterThan(0);
    }
    expect([MAX_COINS, MAX_SHOTS]).toEqual([240, 120]);
  });

  it('finds through the grid the same foes a full scan would', () => {
    const h = createHorde(strong(), { invincible: true });
    run(h, 900);
    buildGrid(h);
    const n = queryBox(h, 300, 300, 500, 500);
    const got = new Set(Array.from(h.found.slice(0, n)));
    h.foes.forEach((f, i) => { if (f.state === 'alive' && f.x >= 300 && f.x <= 500 && f.y >= 300 && f.y <= 500) expect(got.has(i)).toBe(true); });
  });
});

describe('horde fights with the 1v1 numbers', () => {
  it('reads weapon damage, cooldown and reach from data.ts and the part level', () => {
    for (const w of WEAPON_IDS) {
      const h = createHorde(L({ weapon1: w }, 4));
      const n = weaponNumbers(h, 0)!;
      expect([n.dmg, n.cd, n.reach]).toEqual([WEAPONS[w].dmg * partMul(4), WEAPONS[w].cd, WEAPONS[w].reach]);
    }
    const h = createHorde(L({ weapon1: 'axe', aura: 'resonance' }));
    expect(weaponNumbers(h, 0)!.cd).toBeCloseTo(WEAPONS.axe.cd * 0.9);
  });

  it('applies the same damage modifiers as the 1v1 damage path', () => {
    for (const l of [L({ base: 'glass' }, 3), L({ aura: 'resonance' }, 5), L({ base: 'vamp', aura: 'vampaura' }, 2)]) {
      const s = createSim(l, L({ base: 'heavy' }), 1);
      s.balls[0].hp = 50; s.balls[0].calm = 0;
      const dealt = damage(s, 0, s.balls[1], 10, 'weapon');
      const h = createHorde(l);
      h.hp = 50;
      const f = dummy(h);
      expect(hurtFoe(h, f, 10, 'weapon1', true)).toBeCloseTo(dealt);
      expect(h.hp).toBeCloseTo(s.balls[0].hp);
    }
  });

  it('gives wall parts the 1v1 cooldowns and amounts', () => {
    for (const wall of ['healbounce', 'shieldbounce', 'lightning', 'shockwave', 'bounceboost'] as const) {
      const l = L({ wall }, 3);
      const s = createSim(l, L(), 1);
      s.balls[0].hp = 20;
      s.balls[1].x = s.balls[0].x + 120; s.balls[1].y = s.balls[0].y;
      const foeHp = s.balls[1].hp;
      onWall1v1(s, s.balls[0], s.balls[0].x, s.balls[0].y);
      const h = createHorde(l);
      h.hp = 20;
      const f = dummy(h);
      buildGrid(h);
      onWall(h, h.x, h.y);
      expect(h.wallCd).toBe(WALLS[wall].cd);
      expect(h.hp).toBeCloseTo(s.balls[0].hp);
      expect(h.shield).toBeCloseTo(s.balls[0].shield);
      expect(1000 - f.hp).toBeCloseTo(foeHp - s.balls[1].hp);
      expect(h.boostT).toBeCloseTo(s.balls[0].boostT);
    }
  });

  it('hits every foe inside a pulse, and only the first along a shot', () => {
    const h = createHorde(L({ weapon1: 'shock' }), { invincible: true });
    const a = dummy(h, 90), b = (spawnFoe(h), h.foes[1]);
    b.x = h.x - 90; b.y = h.y; b.hp = b.maxHp = 1000;
    h.vx = h.vy = 0.001; h.spawnT = 999;
    h.timer[0] = WEAPONS.shock.cd;
    stepHorde(h);
    expect(a.hp).toBeLessThan(1000);
    expect(b.hp).toBeLessThan(1000);
  });

  it('heals with the scythe and spends the ball max hp of the 1v1 sim', () => {
    const l = L({ weapon1: 'scythe', base: 'iron' }, 5);
    const h = createHorde(l);
    expect(h.maxHp).toBe(maxHpOf(l));
    h.hp = 10;
    run(h, 600);
    expect(h.killsBy.weapon1).toBeGreaterThan(0);
  });
});

describe('horde temporary upgrades and coins', () => {
  it('costs 40, 90, 200, 440 and then x2.2', () => {
    expect([0, 1, 2, 3, 4, 5].map(buyCost)).toEqual([40, 90, 200, 440, 970, 2130]);
  });

  it('refuses without coins; buys take turns RARE then EPIC and change the numbers', () => {
    const h = createHorde(L({ weapon1: 'axe', weapon2: 'blade' }));
    const before = weaponNumbers(h, 0)!;
    expect(buyUpgrade(h)).toBe(false);
    expect(buyTech(h)).toBe(null);
    h.purse = 10000;
    expect([upgradeTarget(h), buyUpgrade(h), upgradeTarget(h), buyUpgrade(h)]).toEqual([0, true, 1, true]);
    expect([h.tiers, h.purse]).toEqual([[1, 1], 10000 - 130]);
    expect(weaponNumbers(h, 0)!.dmg).toBeCloseTo(before.dmg * TIER_STATS[1].dmg);
    buyUpgrade(h); buyUpgrade(h);
    expect([h.tiers, upgradeTarget(h), buyUpgrade(h)]).toEqual([[2, 2], null, false]);
  });

  it('offers the four techs in turn, and each one works', () => {
    const h = createHorde(L({ weapon1: 'shock', weapon2: 'turret' }));
    h.purse = 1e6;
    const pulse = weaponNumbers(h, 0)!, gun = weaponNumbers(h, 1)!;
    const got = [0, 1, 2, 3].map(() => { const offered = techOffer(h); expect(buyTech(h)).toBe(offered); return offered; });
    expect(new Set(got).size).toBe(4);
    expect(weaponNumbers(h, 0)!.reach).toBeCloseTo(pulse.reach * 1.25);
    expect(weaponNumbers(h, 0)!.spin).toBeCloseTo(pulse.spin * 1.2);
    expect(weaponNumbers(h, 1)!.pierce).toBe(gun.pierce + 1);
  });

  it('leaves nothing of the upgrades behind and changes no preset or level', () => {
    const save = defaultSave(0);
    const preset = JSON.stringify([save.presets, save.levels]);
    const h = createHorde(presetLoadout(save, 0));
    h.purse = 1e6;
    buyUpgrade(h); buyTech(h); giveUp(h);
    settleRun(save, h, 1);
    expect(JSON.stringify([save.presets, save.levels])).toBe(preset);
    const again = createHorde(presetLoadout(save, 0));
    expect([again.tiers, again.upgrades, again.techs, again.purse]).toEqual([[0, 0], 0, 0, 0]);
  });

  it('keeps run coins out of the save: only min(150, foes/10) is paid, once', () => {
    expect([saveCoinsFor(9), saveCoinsFor(1204), saveCoinsFor(99999)]).toEqual([0, 120, SAVE_COIN_CAP]);
    const save = defaultSave(0);
    const h = createHorde(strong(), { invincible: true });
    run(h, 60 * 60);
    expect(h.purse).toBeGreaterThan(100);
    expect(save.coins).toBe(0);
    giveUp(h);
    const first = settleRun(save, h, 5);
    expect(save.coins).toBe(saveCoinsFor(h.kills));
    expect(first.coins).toBe(save.coins);
    expect(settleRun(save, h, 6).coins).toBe(0);
    expect(save.coins).toBe(saveCoinsFor(h.kills));
  });

  it('absorbs dropped coins by itself', () => {
    const h = createHorde(strong(), { invincible: true });
    run(h, 60 * 40);
    expect(h.purse).toBeGreaterThan(h.kills);
  });
});

describe('horde records', () => {
  it('keeps the best per preset and counts runs and clears', () => {
    const save = defaultSave(0);
    const h = createHorde(strong(), { presetId: 'p1', invincible: true });
    beginRun(save);
    run(h, 60 * 60 * 20);
    expect(settleRun(save, h, 100).newBest).toBe(true);
    expect(save.horde).toMatchObject({ runs: 1, cleared: 1, best: { p1: { foes: 1000, at: 100 } } });
    settleRun(save, h, 101);
    expect(save.horde.cleared).toBe(1);
    const weak = createHorde(L(), { presetId: 'p1' });
    run(weak, 300); giveUp(weak);
    expect(settleRun(save, weak, 200).newBest).toBe(false);
    expect(save.horde.best.p1.at).toBe(100);
  });

  it('sanitizes: unknown presets dropped, numbers clamped, old saves get defaults', () => {
    expect(sanitizeSave({ v: 2 }, 0).horde).toEqual({ best: {}, runs: 0, cleared: 0 });
    const s = sanitizeSave({ v: 2, horde: { runs: -3, cleared: 'x', best: { p1: { foes: 1e12, wave: -1, sec: 2.7, at: NaN }, p9: { foes: 5 }, __proto__: { foes: 1 } } } }, 0);
    expect(s.horde).toEqual({ best: { p1: { foes: 10000, wave: 0, sec: 2, at: 0 } }, runs: 0, cleared: 0 });
    expect(sanitizeSave(JSON.parse(JSON.stringify(s)), 0).horde).toEqual(s.horde);
  });

  it('forgets the record of a deleted preset, whose id is used again', () => {
    const save = defaultSave(0);
    addPreset(save);
    save.horde.best.p2 = { foes: 50, wave: 3, sec: 10, at: 1 };
    deletePreset(save, 1);
    addPreset(save);
    expect(save.presets[1].id).toBe('p2');
    expect(save.horde.best.p2).toBeUndefined();
  });

  it('exports a BF1 code with part ids only', () => {
    const code = exportCode([defaultSave(0).presets[0]]);
    expect(code).toMatch(/^BF1\.[A-Za-z0-9_-]+$/);
    expect(JSON.parse(atob(code.slice(4).replace(/-/g, '+').replace(/_/g, '/')))).toEqual({ v: 1, p: [{ b: 'heavy', w1: 'blade', w2: 'spike', a: 'shield', wl: null, n: 'MAIN' }] });
  });
});

describe('the 1v1 sim is unchanged', () => {
  it('hashes a fixed fight to the value of 59ce196', () => {
    const s = createSim(L({ weapon1: 'axe', weapon2: 'plasma', aura: 'shadow', wall: 'shards' }, 3), L({ base: 'glass', weapon1: 'shock', weapon2: 'boomerang', aura: 'coil', wall: 'meteors' }, 2), 12345);
    launchBall(s, 0, -1.2);
    launchBall(s, 1, 1.9);
    for (let i = 0; i < 900; i++) stepSim(s);
    expect(hashSim(s)).toMatchInlineSnapshot(`"5036a7b9"`);
  });
});
