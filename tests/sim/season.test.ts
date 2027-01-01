// monthly season, daily ghost, best-of-three default and the places of the new widgets
import { describe, expect, it } from 'vitest';
import { battleLayout, computeView, introCards, overlaps } from '../../src/game/render/layout';
import { SEED_GHOSTS, mergePool } from '../../src/game/sim/ghost';
import { applyPvpResult, claimOffline, computeOffline, defaultSave, sanitizeSave } from '../../src/game/sim/meta';
import { defaultRank } from '../../src/game/sim/rank';
import { DAILY_COINS, DAILY_POOL, DAILY_SCRAP, applyDailyResult, dailyCleared, dailyGhost, dateKey, rollSeason, seasonDaysLeft, seasonId, softReset } from '../../src/game/sim/season';
import type { SaveData } from '../../src/game/sim/types';

/** a moment given in Korea time */
const kst = (s: string): number => Date.parse(`${s}+09:00`);
const DEC = kst('2026-12-15T12:00:00'), JAN = kst('2027-01-01T00:00:00');

const ranked = (now = DEC): SaveData => {
  const s = { ...defaultSave(now), pvp: { rating: 1500, wins: 20, losses: 10, tier: 'platinum' as const } };
  rollSeason(s, now);
  return s;
};
const reload = (s: SaveData, now: number): SaveData => sanitizeSave(JSON.parse(JSON.stringify(s)), now);

describe('calendar', () => {
  it('turns over at midnight Korea time', () => {
    expect(dateKey(Date.parse('2026-12-31T14:59:59Z'))).toBe('2026-12-31');
    expect(dateKey(Date.parse('2026-12-31T15:00:00Z'))).toBe('2027-01-01');
    expect(seasonId(Date.parse('2026-12-31T15:00:00Z'))).toBe('2027-01');
  });
  it('counts the days left, today included', () => {
    expect(seasonDaysLeft(kst('2026-12-31T23:00:00'))).toBe(1);
    expect(seasonDaysLeft(kst('2026-12-27T09:00:00'))).toBe(5);
    expect(seasonDaysLeft(kst('2028-02-01T00:00:00'))).toBe(29);
  });
});

describe('ranked season', () => {
  it('a new save has best of three and adopts the running season', () => {
    const s = defaultSave(DEC);
    expect(s.quick).toBe(false);
    expect(rollSeason(s, DEC)).toBe(true);
    expect(s.season).toEqual({ id: '2026-12', peakRating: 1000, peakTier: 'bronze', last: null });
    expect(s.pvp).toEqual(defaultRank());
  });
  it('changes nothing inside a month or when the clock goes back', () => {
    const s = ranked();
    const before = structuredClone(s);
    expect(rollSeason(s, kst('2026-12-31T23:59:59'))).toBe(false);
    expect(rollSeason(s, kst('2026-11-02T00:00:00'))).toBe(false);
    expect(s).toEqual(before);
  });
  it('soft-resets across the year boundary and keeps the best of the old season', () => {
    const s = ranked();
    s.season.peakRating = 1620;
    s.season.peakTier = 'diamond';
    expect(rollSeason(s, JAN)).toBe(true);
    expect(s.pvp).toEqual({ rating: 1250, wins: 0, losses: 0, tier: 'bronze' });
    expect(s.season).toEqual({ id: '2027-01', peakRating: 1250, peakTier: 'bronze', last: { id: '2026-12', peakRating: 1620, peakTier: 'diamond' } });
    expect(rollSeason(s, JAN)).toBe(false);
    expect(reload(s, JAN).season).toEqual(s.season);
  });
  it('halves the distance from 1000, once, however long the absence', () => {
    expect([softReset(1500), softReset(1001), softReset(900), softReset(1000)]).toEqual([1250, 1001, 950, 1000]);
    const s = ranked();
    rollSeason(s, kst('2027-06-10T00:00:00'));
    expect(s.pvp.rating).toBe(1250);
  });
  it('raises the season best with ranked results', () => {
    const s = ranked();
    applyPvpResult(s, SEED_GHOSTS[20], true);
    expect(s.season.peakRating).toBe(s.pvp.rating);
    const best = s.season.peakRating;
    applyPvpResult(s, SEED_GHOSTS[0], false);
    expect(s.season.peakRating).toBe(best);
  });
  it('keeps the ranking of a save from before seasons', () => {
    const old = { v: 2, quick: true, pvp: { rating: 1300, wins: 9, losses: 3, tier: 'gold' } };
    const s = sanitizeSave(old, DEC);
    expect(s.quick).toBe(true);
    expect(s.season).toEqual({ id: '', peakRating: 1300, peakTier: 'gold', last: null });
    expect(s.daily).toEqual({ date: '', cleared: false });
    rollSeason(s, DEC);
    expect(s.pvp).toEqual(old.pvp);
    expect(s.season.id).toBe('2026-12');
    expect(sanitizeSave({ v: 2, season: { id: '2026-13' }, daily: { date: 'x', cleared: true } }, DEC)).toMatchObject({ season: { id: '' }, daily: { date: '', cleared: false } });
  });
  it('counts a report from the old season into it before the reset, and only once', () => {
    const s = ranked();
    Object.assign(s, { onboarded: true, lastSeen: kst('2026-12-31T20:00:00') });
    const now = kst('2027-01-01T01:00:00');
    const rep = computeOffline(s, now)!;
    s.pending = rep;
    const closing = rep.ratingAfter;
    const [wins, losses] = [20 + rep.wins, 10 + rep.losses];
    expect(wins + losses).toBeGreaterThan(30);
    rollSeason(s, now);
    expect(s.season.last!.id).toBe('2026-12');
    expect(s.season.last!.peakRating).toBe(Math.max(1500, closing));
    expect(s.pvp).toEqual({ rating: softReset(closing), wins: 0, losses: 0, tier: 'bronze' });
    // reloaded before it was collected: still marked as counted, coins still waiting
    const again = reload(s, now);
    expect(again.pending).toMatchObject({ settled: true, coins: rep.coins });
    claimOffline(again, again.pending!, now);
    expect(again.coins).toBe(rep.coins);
    expect(again.pvp).toEqual(s.pvp);
    expect(again.pending).toBeNull();
  });
  it('counts a report collected before the reset as usual', () => {
    const s = ranked();
    Object.assign(s, { onboarded: true, lastSeen: DEC });
    const now = DEC + 3600_000;
    const rep = computeOffline(s, now)!;
    claimOffline(s, rep, now);
    expect(s.pvp.wins).toBe(20 + rep.wins);
    rollSeason(s, JAN);
    expect(s.pvp.rating).toBe(softReset(rep.ratingAfter));
  });
});

describe('daily ghost', () => {
  const days = Array.from({ length: DAILY_POOL.length }, (_, i) => dateKey(kst('2026-12-28T12:00:00') + i * 86400_000));
  it('is one built-in ghost per date, whatever the online pool holds', () => {
    const first = dailyGhost('2026-12-31');
    mergePool([...SEED_GHOSTS].reverse().map((g) => ({ ...g, playerId: `x-${g.playerId}`, source: 'online' as const })));
    expect(dailyGhost('2026-12-31')).toBe(first);
    for (const d of days) expect(SEED_GHOSTS).toContain(dailyGhost(d));
  });
  it('does not repeat until the whole pool had its day', () => {
    expect(new Set(days.slice(0, 7).map((d) => dailyGhost(d).nickname)).size).toBe(7);
    expect(new Set(days.map((d) => dailyGhost(d).nickname)).size).toBe(DAILY_POOL.length);
  });
  it('pays the first win of the day once and nothing for a loss', () => {
    const s = defaultSave(DEC);
    expect(applyDailyResult(s, '2026-12-31', false)).toEqual({ claimed: false, coins: 0, scrap: 0 });
    expect(dailyCleared(s, '2026-12-31')).toBe(false);
    expect([s.coins, s.scrap]).toEqual([0, 0]);
    expect(applyDailyResult(s, '2026-12-31', true)).toEqual({ claimed: true, coins: DAILY_COINS, scrap: DAILY_SCRAP });
    expect(applyDailyResult(s, '2026-12-31', true).claimed).toBe(false);
    expect([s.coins, s.scrap, s.wins, s.losses]).toEqual([60, 10, 0, 0]);
    expect(s.pvp).toEqual(defaultRank());
    expect(dailyCleared(reload(s, DEC), '2026-12-31')).toBe(true);
  });
  it('opens again the next day, not on an earlier one', () => {
    const s = defaultSave(DEC);
    applyDailyResult(s, '2026-12-31', true);
    expect(dailyCleared(s, '2027-01-01')).toBe(false);
    expect(dailyCleared(s, '2026-12-30')).toBe(true);
    expect(applyDailyResult(s, '2027-01-01', true).claimed).toBe(true);
    expect(s.coins).toBe(120);
  });
});

describe('places of the new widgets', () => {
  it.each([[390, 844], [844, 390], [907, 510], [1280, 720], [370, 208], [390, 660]])('%ix%i: no overlap, all inside', (w, h) => {
    const v = computeView(w, h);
    const L = battleLayout(v);
    const all = Object.values(L);
    for (const [i, a] of all.entries()) {
      expect(a.x >= 0 && a.y >= 0 && a.x + a.w <= v.W && a.y + a.h <= v.H).toBe(true);
      for (const b of all.slice(i + 1)) expect(overlaps(a, b)).toBe(false);
    }
    const cards = introCards(L.arena);
    expect(overlaps(cards.tier, cards.daily)).toBe(false);
    // the check-in card and FIGHT! follow; retention.test.ts checks the whole stack
    expect(cards.daily.y + cards.daily.h).toBeLessThanOrEqual(cards.checkin.y);
  });
  it('the dash button is at least 44 px on a 390x844 phone', () => {
    const v = computeView(390, 844);
    const { dash } = battleLayout(v);
    expect(Math.min(dash.w, dash.h) * v.scale).toBeGreaterThanOrEqual(44);
  });
});
