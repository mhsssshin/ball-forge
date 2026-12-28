import { describe, expect, it } from 'vitest';
import { CHAMPIONS } from '../../src/game/sim/data';
import { createMatch, runMatch } from '../../src/game/sim/match';
import { BOX_COST, DUPLICATE_SCRAP, OFFLINE_CAP_MS, applyMatchResult, claimOffline, computeOffline, defaultSave, equip, openBox, playerLoadout, sanitizeSave, upgrade } from '../../src/game/sim/meta';

const HOUR = 3_600_000;
const T0 = 1_800_000_000_000;

describe('boxes and upgrades', () => {
  it('starts as Heavy + Blade with no gimmick', () => {
    const s = defaultSave(T0);
    expect([s.base, s.weapon, s.gimmick]).toEqual(['heavy', 'blade', null]);
  });
  it('first box after the first win is free and holds shards', () => {
    const s = defaultSave(T0);
    expect(openBox(s)).toBeNull();
    applyMatchResult(s, 1, true);
    const coins = s.coins;
    expect(openBox(s)).toMatchObject({ id: 'shards', duplicate: false });
    expect(s.coins).toBe(coins);
    expect(equip(s, 'shards')).toBe(true);
    expect(s.gimmick).toBe('shards');
  });
  it('later boxes cost coins and duplicates turn into scrap', () => {
    const s = defaultSave(T0);
    s.firstBox = true;
    s.coins = BOX_COST * 80;
    let dupes = 0;
    for (let i = 0; i < 80; i++) if (openBox(s)!.duplicate) dupes++;
    expect(s.coins).toBe(0);
    expect(s.scrap).toBe(dupes * DUPLICATE_SCRAP);
    expect(s.owned).toHaveLength(16);
  });
  it('upgrades from Lv1 to Lv5 and no further', () => {
    const s = defaultSave(T0);
    s.scrap = 1000;
    for (let i = 0; i < 4; i++) expect(upgrade(s, 'blade', 'scrap')).toBe(true);
    expect(upgrade(s, 'blade', 'scrap')).toBe(false);
    expect(s.levels.blade).toBe(5);
    expect(s.scrap).toBe(1000 - 100);
    expect(playerLoadout(s).levels.weapon).toBe(5);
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
  it('repairs a damaged save', () => {
    const s = sanitizeSave({ coins: -5, weapon: 'axe', base: 'nope', unlocked: 99, stage: 50, levels: { blade: 77, junk: 3 } }, T0);
    expect(s).toMatchObject({ coins: 0, weapon: 'blade', base: 'heavy', unlocked: 10, stage: 10, levels: { blade: 5 } });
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
  const rate = (stage: number, loadout = playerLoadout(defaultSave(T0))) => {
    let won = 0, ticks = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const m = runMatch(createMatch(loadout, CHAMPIONS[stage - 1].loadout, seed * 101));
      if (m.winner === 0) won++;
      ticks += m.sim.tick;
    }
    return { win: won / 200, sec: ticks / 200 / 60 };
  };
  it('has ten champions with distinct builds', () => {
    expect(new Set(CHAMPIONS.map((c) => `${c.loadout.base}/${c.loadout.weapon}/${c.loadout.gimmick}`)).size).toBe(10);
  });
  it('the starter ball wins the first fight, quickly', () => {
    const r = rate(1);
    expect(r.win).toBeGreaterThan(0.95);
    expect(r.sec).toBeLessThan(16);
  });
});
