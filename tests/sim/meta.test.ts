import { describe, expect, it } from 'vitest';
import { ALL_IDS, CHAMPIONS } from '../../src/game/sim/data';
import { createMatch, runMatch } from '../../src/game/sim/match';
import { BOX_COST, DUPLICATE_SCRAP, OFFLINE_CAP_MS, STARTER_PARTS, applyMatchResult, claimOffline, computeOffline, defaultSave, equip, openBox, playerLoadout, sanitizeSave, unequip, upgrade } from '../../src/game/sim/meta';

const HOUR = 3_600_000;
const T0 = 1_800_000_000_000;

describe('four slots', () => {
  it('starts with both weapons and a body part, wall empty', () => {
    const s = defaultSave(T0);
    expect([s.base, s.weapon1, s.weapon2, s.aura, s.wall]).toEqual(['heavy', 'blade', 'spike', 'shield', null]);
  });
  it('equips into the named slot and allows the same weapon twice', () => {
    const s = defaultSave(T0);
    expect(equip(s, 'turret', 'weapon2')).toBe(true);
    expect(equip(s, 'turret', 'weapon1')).toBe(true);
    expect([s.weapon1, s.weapon2]).toEqual(['turret', 'turret']);
    expect(equip(s, 'axe', 'weapon2')).toBe(false);
  });
  it('can empty weapon2, body and wall but never base or weapon1', () => {
    const s = defaultSave(T0);
    expect(unequip(s, 'weapon2')).toBe(true);
    expect(unequip(s, 'aura')).toBe(true);
    expect(unequip(s, 'weapon1')).toBe(false);
    expect(unequip(s, 'base')).toBe(false);
    expect(sanitizeSave(JSON.parse(JSON.stringify(s)), T0)).toMatchObject({ weapon2: null, aura: null });
  });
});

describe('save migration from v1', () => {
  const v1 = { v: 1, coins: 250, scrap: 24, base: 'glass', weapon: 'axe', gimmick: 'web', owned: ['blade', 'axe', 'web'], levels: { axe: 3, web: 2 }, unlocked: 4, stage: 3, wins: 9, losses: 2, onboarded: true, firstBox: true, boxesOpened: 3, seed: 99, muted: true, quick: false, lastSeen: T0 - 5 };
  it('moves weapon to weapon1, gimmick to wall and fills the new slots', () => {
    const s = sanitizeSave(v1, T0);
    expect(s).toMatchObject({ v: 2, base: 'glass', weapon1: 'axe', weapon2: 'spike', aura: 'shield', wall: 'web', coins: 250, scrap: 24, unlocked: 4, stage: 3, wins: 9, losses: 2, muted: true, quick: false, firstBox: true });
    expect(s.levels).toEqual({ axe: 3, web: 2 });
    for (const id of ['axe', 'web', ...STARTER_PARTS]) expect(s.owned).toContain(id);
  });
  it('gives a different second weapon when the old one was the default', () => {
    expect(sanitizeSave({ ...v1, weapon: 'spike', owned: ['spike'] }, T0)).toMatchObject({ weapon1: 'spike', weapon2: 'blade' });
  });
  it('keeps an empty wall slot empty and is stable when read again', () => {
    const s = sanitizeSave({ ...v1, gimmick: null }, T0);
    expect(s.wall).toBeNull();
    expect(sanitizeSave(JSON.parse(JSON.stringify(s)), T0)).toEqual(s);
  });
});

describe('boxes and upgrades', () => {
  it('first box after the first win is free and holds shards', () => {
    const s = defaultSave(T0);
    expect(openBox(s)).toBeNull();
    applyMatchResult(s, 1, true);
    const coins = s.coins;
    expect(openBox(s)).toMatchObject({ id: 'shards', duplicate: false });
    expect(s.coins).toBe(coins);
    expect(equip(s, 'shards')).toBe(true);
    expect(s.wall).toBe('shards');
  });
  it('later boxes cost coins, reach the whole catalogue and turn duplicates into scrap', () => {
    const s = defaultSave(T0);
    s.firstBox = true;
    s.coins = BOX_COST * 200;
    let dupes = 0;
    for (let i = 0; i < 200; i++) if (openBox(s)!.duplicate) dupes++;
    expect(s.coins).toBe(0);
    expect(s.scrap).toBe(dupes * DUPLICATE_SCRAP);
    expect(s.owned).toHaveLength(ALL_IDS.length);
  });
  it('upgrades from Lv1 to Lv5 and no further', () => {
    const s = defaultSave(T0);
    s.scrap = 1000;
    for (let i = 0; i < 4; i++) expect(upgrade(s, 'blade', 'scrap')).toBe(true);
    expect(upgrade(s, 'blade', 'scrap')).toBe(false);
    expect(s.levels.blade).toBe(5);
    expect(s.scrap).toBe(1000 - 100);
    expect(playerLoadout(s).levels.weapon1).toBe(5);
  });
  it('refuses upgrades that are unaffordable or unowned', () => {
    const s = defaultSave(T0);
    expect(upgrade(s, 'blade', 'coins')).toBe(false);
    s.coins = 9999;
    expect(upgrade(s, 'axe', 'coins')).toBe(false);
  });
  it('unlocks the next stage only by beating the newest one', () => {
    const s = defaultSave(T0);
    expect(applyMatchResult(s, 1, true).unlockedStage).toBe(2);
    expect(applyMatchResult(s, 1, true).unlockedStage).toBeNull();
    expect(applyMatchResult(s, 2, false).unlockedStage).toBeNull();
    expect(s.unlocked).toBe(2);
  });
  it('gold plate and gold wall raise the coins', () => {
    const s = defaultSave(T0);
    s.aura = 'gold';
    expect(applyMatchResult(s, 1, true, 7).coins).toBe(Math.round(75 * 1.5) + 7);
    expect(applyMatchResult(s, 1, false, 999).coins).toBe(Math.round(15 * 1.5) + 40);
  });
  it('repairs a damaged save', () => {
    const s = sanitizeSave({ v: 2, coins: -5, weapon1: 'axe', base: 'nope', unlocked: 99, stage: 50, levels: { blade: 77, junk: 3 } }, T0);
    expect(s).toMatchObject({ coins: 0, weapon1: 'blade', weapon2: null, base: 'heavy', unlocked: 10, stage: 10, levels: { blade: 5 } });
    expect(sanitizeSave('garbage', T0)).toEqual(defaultSave(T0));
  });
});

describe('offline defence', () => {
  const away = (ms: number) => {
    const s = defaultSave(T0);
    s.onboarded = true;
    return { s, rep: computeOffline(s, T0 + ms) };
  };
  it('needs 30 minutes', () => expect(away(29 * 60_000).rep).toBeNull());
  it('counts one battle per 10 minutes', () => {
    const { rep } = away(HOUR);
    expect(rep!.wins + rep!.losses).toBe(6);
  });
  it('caps at 8 hours', () => {
    expect(away(100 * HOUR).rep).toEqual(away(OFFLINE_CAP_MS).rep);
    expect(away(100 * HOUR).rep!.minutes).toBe(480);
    expect(away(100 * HOUR).rep!.boxes).toBe(2);
  });
  it('is deterministic and pays out once', () => {
    const { s, rep } = away(5 * HOUR);
    expect(away(5 * HOUR).rep).toEqual(rep);
    const boxes = claimOffline(s, rep!, T0 + 5 * HOUR);
    expect(boxes).toHaveLength(1);
    expect(s.coins).toBe(rep!.coins);
    expect(computeOffline(s, T0 + 5 * HOUR)).toBeNull();
  });
  it('ignores a clock that went backwards', () => expect(away(-5 * HOUR).rep).toBeNull());
});

describe('balance', () => {
  const rate = (stage: number) => {
    let won = 0, ticks = 0;
    for (let seed = 1; seed <= 100; seed++) {
      const m = runMatch(createMatch(playerLoadout(defaultSave(T0)), CHAMPIONS[stage - 1].loadout, seed * 101));
      if (m.winner === 0) won++;
      ticks += m.sim.tick;
    }
    return { win: won / 100, sec: ticks / 100 / 60 };
  };
  it('has ten champions with distinct builds', () => {
    expect(new Set(CHAMPIONS.map((c) => JSON.stringify([c.loadout.base, c.loadout.weapon1, c.loadout.weapon2, c.loadout.aura, c.loadout.wall]))).size).toBe(10);
  });
  it('the starter ball wins the first fight, quickly', () => {
    const r = rate(1);
    expect(r.win).toBeGreaterThan(0.95);
    expect(r.sec).toBeGreaterThan(4);
    expect(r.sec).toBeLessThan(18);
  });
  it('the champions get harder, and the last is not impossible', () => {
    expect(rate(10).win).toBeLessThan(rate(2).win);
    expect(rate(10).win).toBeLessThan(0.5);
  });
});
