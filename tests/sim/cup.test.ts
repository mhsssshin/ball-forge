import { describe, expect, it, vi } from 'vitest';
import {
  CUP_ROUNDS, CUP_ROUND_COINS, CUP_THEMES, ME, applyCupResult, applyTheme, badgeId, bracketLeaves, buildOpponents, canRetry, canRevive,
  championIndex, cupMatch, cycleRental, ensureCup, groupOf, isChampion, nextOpponent, nodeAt, restartCup, retryCheckpoint, revive, themeOf, weekId,
} from '../../src/game/sim/cup';
import { campaignMatch, defaultSave, sanitizeSave } from '../../src/game/sim/meta';
import { runMatch } from '../../src/game/sim/match';
import { hashSim } from '../../src/game/sim/physics';
import { TIERS, tierIndex } from '../../src/game/sim/rank';

const at = (kst: string): number => Date.parse(`${kst}+09:00`);
const NOW = at('2027-01-06T12:00:00');
const WEEK = 7 * 86400_000;
const fresh = () => { const s = defaultSave(NOW); ensureCup(s, NOW); return s; };
const win = (s: ReturnType<typeof fresh>, n: number) => { for (let i = 0; i < n; i++) applyCupResult(s, true, [3, 0]); };
const reload = (s: ReturnType<typeof fresh>) => sanitizeSave(JSON.parse(JSON.stringify(s)), NOW);

describe('week and theme', () => {
  it('turns the week over at Monday 00:00 KST', () => {
    expect(weekId(at('2027-01-10T23:59:59'))).toBe('2027-W01');
    expect(weekId(at('2027-01-11T00:00:00'))).toBe('2027-W02');
    // ISO year: the first days of 2027 belong to 2026
    expect(weekId(at('2027-01-02T14:00:00'))).toBe('2026-W53');
  });
  it('rotates six themes without a repeat, across years', () => {
    const seen = Array.from({ length: 120 }, (_, i) => themeOf(NOW + i * WEEK));
    seen.slice(1).forEach((t, i) => expect(t).not.toBe(seen[i]));
    expect(new Set(seen.slice(0, 6)).size).toBe(CUP_THEMES.length);
  });
});

describe('bracket', () => {
  it('is the same for the same week and tier, and differs between weeks', () => {
    const a = fresh(), b = fresh();
    expect(a.cup).toEqual(b.cup);
    const c = defaultSave(NOW);
    ensureCup(c, NOW + WEEK);
    expect(c.cup!.bracket).not.toEqual(a.cup!.bracket);
  });
  it('draws 31 unique opponents within one tier, stronger every round, for every tier', () => {
    for (const tier of TIERS.map((t) => t.id)) for (let seed = 1; seed <= 20; seed++) {
      const list = buildOpponents(seed, tier);
      expect(list).toHaveLength(31);
      expect(new Set(list.map((o) => o.nickname)).size).toBe(31);
      for (const o of list) {
        expect(Math.abs(tierIndex(o.tier) - tierIndex(tier))).toBeLessThanOrEqual(1);
        expect(o.lineup).toHaveLength(3);
      }
      const met = Array.from({ length: CUP_ROUNDS }, (_, r) => list[championIndex(r)]);
      for (let r = 1; r < met.length; r++) {
        expect(tierIndex(met[r].tier)).toBeGreaterThanOrEqual(tierIndex(met[r - 1].tier));
        expect(met[r].power).toBeGreaterThan(met[r - 1].power);
      }
      list.forEach((o, i) => expect(o.power).toBeLessThanOrEqual(list[championIndex(groupOf(i))].power));
    }
  });
  it('places everyone once and shows the path as it is played', () => {
    const s = fresh(), c = s.cup!;
    const leaves = bracketLeaves(c);
    expect([...leaves].sort((a, b) => a - b)).toEqual(Array.from({ length: 32 }, (_, i) => i - 1));
    const mine = leaves.indexOf(ME);
    for (let r = 0; r < CUP_ROUNDS; r++) {
      // the sibling block holds the group of that round
      const start = ((mine >> r) ^ 1) << r;
      expect(leaves.slice(start, start + (1 << r)).map(groupOf).every((g) => g === r)).toBe(true);
    }
    expect(nodeAt(c, leaves, 1, mine >> 1)).toBeNull();
    win(s, 2);
    expect(nodeAt(c, leaves, 2, mine >> 2)).toBe(ME);
    expect(nodeAt(c, leaves, 3, mine >> 3)).toBeNull();
    applyCupResult(s, false, [1, 3]);
    expect(nodeAt(c, leaves, 3, mine >> 3)).toBe(championIndex(2));
  });
});

describe('progress, rewards and storage', () => {
  it('crowns five straight wins and pays round prizes and the champion prize once', () => {
    const s = fresh();
    const paid: number[] = [];
    for (let i = 0; i < 5; i++) paid.push(applyCupResult(s, true, [3, 1]).coins);
    expect(paid).toEqual([...CUP_ROUND_COINS, 300]);
    expect(isChampion(s.cup!)).toBe(true);
    expect(s.coins).toBe(610);
    expect(s.scrap).toBe(30);
    expect(s.cup!.badges).toEqual([badgeId(s.cup!)]);
    expect(badgeId(s.cup!)).toMatch(/^CUP_[a-z]+_2027-W01$/);
    // a finished cup takes no more results
    expect(applyCupResult(s, true, [3, 0]).coins).toBe(0);
    restartCup(s.cup!);
    win(s, 5);
    expect([s.coins, s.scrap, s.cup!.badges.length]).toEqual([610, 30, 1]);
  });
  it('leaves rank, record and the campaign alone', () => {
    const s = fresh();
    win(s, 2);
    applyCupResult(s, false, [0, 3]);
    const d = defaultSave(NOW);
    expect([s.pvp, s.stage, s.wins, s.losses, s.winStreak]).toEqual([d.pvp, d.stage, d.wins, d.losses, d.winStreak]);
  });
  it('knocks the player out on a loss', () => {
    const s = fresh();
    win(s, 1);
    applyCupResult(s, false, [2, 3]);
    expect(s.cup).toMatchObject({ alive: false, wins: 1, round: 1, checkpointRound: 1, lastLoss: [2, 3, 0] });
    expect(applyCupResult(s, true, [3, 0]).coins).toBe(0);
  });
  it('resumes at the round of 16 after a reload, also the next day', () => {
    const s = fresh();
    win(s, 1);
    const back = reload(s);
    expect(back.cup).toEqual(s.cup);
    expect(ensureCup(back, NOW + 86400_000).round).toBe(1);
  });
  it('starts a new cup next week and keeps badges and the best run', () => {
    const s = fresh();
    win(s, 5);
    const badge = s.cup!.badges[0];
    const next = ensureCup(s, NOW + WEEK);
    expect(next).toMatchObject({ weekId: '2027-W02', round: 0, wins: 0, alive: true, paid: 0, bestRound: 5, badges: [badge] });
    // a clock set back does not draw the old week again
    expect(ensureCup(s, NOW).weekId).toBe('2027-W02');
  });
  it('allows one checkpoint retry a day', () => {
    const s = fresh(), c = s.cup!;
    win(s, 2);
    applyCupResult(s, false, [0, 3]);
    expect(retryCheckpoint(c, NOW)).toBe(true);
    expect(c).toMatchObject({ alive: true, round: 2, wins: 2 });
    applyCupResult(s, false, [0, 3]);
    expect(canRetry(c, NOW)).toBe(false);
    expect(canRetry(reload(s).cup!, NOW)).toBe(false);
    expect(retryCheckpoint(c, NOW + 86400_000)).toBe(true);
  });
  it('revives once, only where ads exist; restarting is unlimited', () => {
    const s = fresh(), c = s.cup!;
    win(s, 3);
    applyCupResult(s, false, [0, 3]);
    expect(canRevive(c, false)).toBe(false);
    expect(canRevive(c, true)).toBe(true);
    expect(revive(c)).toBe(true);
    expect(c).toMatchObject({ alive: true, round: 3 });
    applyCupResult(s, false, [0, 3]);
    expect(canRevive(c, true)).toBe(false);
    for (let i = 0; i < 3; i++) { restartCup(c); expect(c).toMatchObject({ alive: true, wins: 0 }); }
  });
  it('drops broken data and redraws a broken bracket', () => {
    expect(sanitizeSave({ v: 2 }, NOW).cup).toBeNull();
    expect(sanitizeSave({ v: 2, cup: { weekId: 'x' } }, NOW).cup).toBeNull();
    const s = fresh();
    win(s, 1);
    const raw = JSON.parse(JSON.stringify(s));
    raw.cup.bracket.opponents = [{ nickname: 5 }];
    raw.cup.wins = 99;
    raw.cup.badges = ['<script>', 'CUP_lab_2027-W01'];
    const back = sanitizeSave(raw, NOW);
    expect(back.cup).toMatchObject({ wins: 5, round: 4, badges: ['CUP_lab_2027-W01'], bracket: { opponents: [] } });
    expect(ensureCup(back, NOW).bracket.opponents).toHaveLength(31);
  });
  it('makes no outside request', () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    const s = fresh();
    runMatch(cupMatch(s, 3));
    expect(fetch).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});

describe('match and theme rules', () => {
  it('is best of five against the opponent of the round and runs to the end', () => {
    const s = fresh();
    const m = runMatch(cupMatch(s, 11));
    expect(m.roundsToWin).toBe(3);
    expect(m.phase).toBe('matchEnd');
    expect(m.roster!.foe).toHaveLength(nextOpponent(s.cup!).lineup.length);
  });
  it('rewrites loadouts only', () => {
    const l = cupMatch(fresh(), 1).roster!.foe[0];
    const raw = { ...l, base: 'iron' as const, weapon1: 'spike' as const, weapon2: 'blade' as const, aura: 'toxic' as const, wall: null, levels: { base: 3, weapon1: 3, weapon2: 3, aura: 3, wall: 3 }, hpScale: 1, dmgScale: 1 };
    expect(applyTheme('lightweight', raw).base).toBe('glass');
    expect(applyTheme('heavy', { ...raw, base: 'speed' }).base).toBe('heavy');
    expect(applyTheme('synergy', raw).dmgScale).toBeCloseTo(1.2);
    expect(applyTheme('synergy', { ...raw, aura: null }).dmgScale).toBe(1);
    expect(applyTheme('lab', raw).levels.weapon1).toBe(1);
    expect(applyTheme('walls', raw)).toMatchObject({ wall: 'shards' });
    expect(applyTheme('oneweapon', raw).weapon2).toBeNull();
    expect(raw.levels.wall).toBe(3);
  });
  it('lends any part in the lab week only', () => {
    const s = fresh(), c = s.cup!;
    c.themeId = 'lab';
    cycleRental(s, 'wall');
    expect(c.rental!.wall).not.toBeNull();
    expect(cupMatch(s, 1).roster!.order).toEqual([0]);
    expect(s.wall).toBeNull();
    c.themeId = 'heavy';
    c.rental = null;
    cycleRental(s, 'wall');
    expect(c.rental).toBeNull();
  });
  it('does not change a campaign fight of the same seed', () => {
    const hash = () => hashSim(runMatch(campaignMatch(defaultSave(NOW), 5)).sim);
    const before = hash();
    runMatch(cupMatch(fresh(), 5));
    expect(hash()).toBe(before);
  });
});
