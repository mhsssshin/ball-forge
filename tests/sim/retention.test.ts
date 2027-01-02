// daily check-in, its streak, the come-back teaser, the win streak and the save fields behind them
import { describe, expect, it } from 'vitest';
import { computeView, battleLayout, introCards, overlaps } from '../../src/game/render/layout';
import { unlockText, winStreakText } from '../../src/game/render/strings';
import { SEED_GHOSTS } from '../../src/game/sim/ghost';
import { BOX_COST, WIN_STREAK_BONUS, applyMatchResult, applyPvpResult, campaignMatch, defaultSave, openBox, sanitizeSave } from '../../src/game/sim/meta';
import { runMatch } from '../../src/game/sim/match';
import { hashSim } from '../../src/game/sim/physics';
import { CHECKIN_REWARDS, canCheckin, checkinPrize, claimCheckin, claimMilestone, isMilestone,nextReturnTeaser, nextUnlock } from '../../src/game/sim/retention';
import { applyDailyResult } from '../../src/game/sim/season';
import type { SaveData } from '../../src/game/sim/types';

const kst = (s: string): number => Date.parse(`${s}+09:00`);
const DAY = 86400_000;
const NOON = kst('2026-12-29T12:00:00');
const reload = (s: SaveData, now: number): SaveData => sanitizeSave(JSON.parse(JSON.stringify(s)), now);
/** a player past the first free crate */
const veteran = (over: Partial<SaveData> = {}): SaveData => ({ ...defaultSave(NOON), firstBox: true, wins: 5, unlocked: 4, stage: 4, ...over });

describe('play time milestones', () => {
  const at = (s: SaveData, sec: number, now = NOON) => claimMilestone(s, now, sec);

  it('pays 2, 5, 8, 10 and 12 minutes exactly once each', () => {
    const s = veteran();
    const coins = s.coins, scrap = s.scrap;
    expect(at(s, 119)).toEqual([]);
    expect(at(s, 120).map((m) => m.min)).toEqual([2]);
    expect(s.coins).toBe(coins + 40);
    expect(at(s, 720).map((m) => m.min)).toEqual([5, 8, 10, 12]);
    expect(s.coins).toBe(coins + 120);
    expect(s.scrap).toBeGreaterThanOrEqual(scrap + 15);
  });

  it('never pays again on the same day, even after a reload', () => {
    const s = veteran();
    at(s, 800);
    const again = reload(s, NOON);
    const coins = again.coins;
    expect(at(again, 900)).toEqual([]);
    expect(again.coins).toBe(coins);
  });

  it('keeps the time across a reload', () => {
    const s = veteran();
    at(s, 100);
    expect(reload(s, NOON).session.playSec).toBe(100);
  });

  it('starts over on the next KST day', () => {
    const s = veteran();
    at(s, 800);
    expect(at(s, 120, NOON + DAY).map((m) => m.min)).toEqual([2]);
    expect(s.session.claimed).toEqual([2]);
  });

  it('ignores a clock set back', () => {
    const s = veteran();
    at(s, 130);
    expect(at(s, 130, NOON - DAY)).toEqual([]);
  });

  it('opens crates like a free crate: counted and deterministic', () => {
    const a = veteran(), b = veteran();
    const ra = at(a, 300), rb = at(b, 300);
    expect(ra[1].box).toEqual(openBox(veteran(), true));
    expect(ra).toEqual(rb);
    expect(a.boxesOpened).toBe(veteran().boxesOpened + 1);
  });
});

describe('daily check-in', () => {
  it('has the agreed amounts', () => {
    expect(CHECKIN_REWARDS.map((r) => [r.coins, r.scrap])).toEqual([[25, 0], [30, 0], [40, 5], [45, 5], [55, 5], [60, 8], [80, 12]]);
    expect([1, 2, 3, 4, 5, 6, 7, 10, 14].filter(isMilestone)).toEqual([3, 7, 10, 14]);
  });
  it('pays once a day, also after a reload', () => {
    const s = defaultSave(NOON);
    expect(claimCheckin(s, NOON)).toEqual({ coins: 25, scrap: 0, streak: 1, milestone: false });
    expect(claimCheckin(s, NOON)).toBeNull();
    expect(claimCheckin(s, kst('2026-12-29T23:59:59'))).toBeNull();
    const again = reload(s, NOON);
    expect(claimCheckin(again, NOON)).toBeNull();
    expect([again.coins, again.scrap, again.checkin]).toEqual([25, 0, { date: '2026-12-29', streak: 1 }]);
  });
  it('opens at midnight Korea time', () => {
    const s = defaultSave(NOON);
    claimCheckin(s, kst('2026-12-29T23:59:59'));
    expect(canCheckin(s, kst('2026-12-30T00:00:00'))).toBe(true);
    expect(claimCheckin(s, kst('2026-12-30T00:00:00'))?.streak).toBe(2);
  });
  it('grows day by day across the year boundary and repeats the week after day 7', () => {
    const s = defaultSave(NOON);
    const paid = Array.from({ length: 9 }, (_, i) => claimCheckin(s, NOON + i * DAY)!);
    expect(paid.map((p) => p.streak)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(paid.map((p) => p.coins)).toEqual([25, 30, 40, 45, 55, 60, 80, 25, 30]);
    expect(s.scrap).toBe(35);
    expect(s.checkin).toEqual({ date: '2027-01-06', streak: 9 });
    expect(checkinPrize(700)).toEqual(CHECKIN_REWARDS[6]);
  });
  it('starts over after a missed day', () => {
    const s = defaultSave(NOON);
    for (let i = 0; i < 3; i++) claimCheckin(s, NOON + i * DAY);
    expect(claimCheckin(s, NOON + 4 * DAY)).toMatchObject({ streak: 1, coins: 25 });
  });
  it('pays nothing when the clock goes back, and the streak survives it', () => {
    const s = defaultSave(NOON);
    claimCheckin(s, NOON);
    claimCheckin(s, NOON + DAY);
    for (const back of [0, -1, -40, -400]) expect(claimCheckin(s, NOON + back * DAY)).toBeNull();
    expect(s.coins).toBe(55);
    expect(claimCheckin(s, NOON + 2 * DAY)?.streak).toBe(3);
  });
  it('touches only the wallet: fights, ranking and records stay the same', () => {
    const a = defaultSave(NOON), b = defaultSave(NOON);
    claimCheckin(b, NOON);
    expect({ ...b, coins: 0, checkin: a.checkin }).toEqual(a);
    expect(hashSim(runMatch(campaignMatch(a, 99)).sim)).toBe(hashSim(runMatch(campaignMatch(b, 99)).sim));
  });
});

describe('come-back teaser', () => {
  it('shows today before the claim and tomorrow after it', () => {
    const s = veteran({ checkin: { date: '2026-12-28', streak: 2 } });
    expect(nextReturnTeaser(s, NOON)).toMatchObject({ claimed: false, today: { streak: 3, coins: 40, scrap: 5, milestone: true } });
    claimCheckin(s, NOON);
    const t = nextReturnTeaser(s, NOON);
    expect(t).toMatchObject({ claimed: true, today: { streak: 3 }, tomorrow: { streak: 4, coins: 45, scrap: 5 } });
    // the promise is what the next day really pays
    expect(claimCheckin(s, NOON + DAY)).toEqual(t.tomorrow);
  });
  it('shows day 1 again after a missed day and changes nothing itself', () => {
    const s = veteran({ checkin: { date: '2026-12-20', streak: 6 } });
    const before = structuredClone(s);
    expect(nextReturnTeaser(s, NOON).today).toMatchObject({ streak: 1, coins: 25 });
    expect(s).toEqual(before);
  });
  it('picks the nearest goal', () => {
    expect(nextUnlock(defaultSave(NOON))).toEqual({ kind: 'freeBox', wins: 1 });
    expect(nextUnlock(veteran({ coins: 25 }))).toEqual({ kind: 'box', coins: 15 });
    expect(nextUnlock(veteran({ coins: BOX_COST }))).toEqual({ kind: 'stage', stage: 5, wins: 1 });
  });
  it('counts the wins to the next tier from rating, wins and win rate', () => {
    const done = { coins: 500, unlocked: 10, stage: 10 };
    expect(nextUnlock(veteran({ ...done, pvp: { rating: 1000, wins: 0, losses: 0, tier: 'bronze' } }))).toEqual({ kind: 'tier', tier: 'silver', wins: 7 });
    expect(nextUnlock(veteran({ ...done, pvp: { rating: 1240, wins: 6, losses: 2, tier: 'silver' } }))).toEqual({ kind: 'tier', tier: 'gold', wins: 2 });
    // 16 of 40: (16 + 8) / 48 is the first 50%
    expect(nextUnlock(veteran({ ...done, pvp: { rating: 1450, wins: 16, losses: 24, tier: 'gold' } }))).toEqual({ kind: 'tier', tier: 'platinum', wins: 8 });
    expect(nextUnlock(veteran({ ...done, pvp: { rating: 2000, wins: 90, losses: 10, tier: 'master' } }))).toEqual({ kind: 'boxReady' });
  });
  it('words it in singular and plural', () => {
    expect(unlockText({ kind: 'box', coins: 15 })).toBe('Crate in 15 coins');
    expect(unlockText({ kind: 'box', coins: 1 })).toBe('Crate in 1 coin');
    expect(unlockText({ kind: 'stage', stage: 5, wins: 1 })).toBe('Stage 5 in 1 win');
    expect(unlockText({ kind: 'tier', tier: 'gold', wins: 2 })).toBe('Gold in 2 wins');
  });
});

describe('win streak', () => {
  it('counts champion and ranked wins together and pays at 3 and 5 only', () => {
    const s = veteran();
    const steps = [applyMatchResult(s, 1, true), applyPvpResult(s, SEED_GHOSTS[3], true), applyMatchResult(s, 1, true), applyPvpResult(s, SEED_GHOSTS[3], true), applyMatchResult(s, 1, true), applyMatchResult(s, 1, true)];
    expect(steps.map((r) => r.streak)).toEqual([{ count: 1, bonus: 0 }, { count: 2, bonus: 0 }, { count: 3, bonus: 20 }, { count: 4, bonus: 0 }, { count: 5, bonus: 40 }, { count: 6, bonus: 0 }]);
    // the bonus is on top of the match coins, so an ad doubles only the latter
    expect(s.coins).toBe(steps.reduce((n, r) => n + r.coins, 0) + 60);
    expect(WIN_STREAK_BONUS).toEqual({ 3: 20, 5: 40 });
  });
  it.each(['champion', 'ranked'])('a %s loss resets it and the milestones can be earned again', (kind) => {
    const s = veteran({ winStreak: 4 });
    const lost = kind === 'champion' ? applyMatchResult(s, 1, false) : applyPvpResult(s, SEED_GHOSTS[3], false);
    expect(lost.streak).toEqual({ count: 0, bonus: 0 });
    expect(s.winStreak).toBe(0);
    for (let i = 0; i < 2; i++) applyMatchResult(s, 1, true);
    expect(applyMatchResult(s, 1, true).streak.bonus).toBe(20);
  });
  it('ignores the daily ghost', () => {
    const s = veteran({ winStreak: 2 });
    applyDailyResult(s, '2026-12-29', false);
    applyDailyResult(s, '2026-12-29', true);
    expect(s.winStreak).toBe(2);
  });
  it('says what was paid or what the next win pays', () => {
    expect([0, 1].map((count) => winStreakText({ count, bonus: 0 }))).toEqual(['', '']);
    expect(winStreakText({ count: 2, bonus: 0 })).toBe('Win streak ×2 · next win +20 coins');
    expect(winStreakText({ count: 3, bonus: 20 })).toBe('Win streak ×3 · +20 bonus coins!');
    expect(winStreakText({ count: 7, bonus: 0 })).toBe('Win streak ×7');
  });
});

describe('save', () => {
  it('fills in the new fields of a v0.6.0 save and keeps everything else', () => {
    const { checkin: _c, winStreak: _w, ...old } = veteran({ coins: 321, scrap: 12, daily: { date: '2026-12-28', cleared: true } });
    const s = sanitizeSave(JSON.parse(JSON.stringify(old)), NOON);
    expect(s).toEqual({ ...old, checkin: { date: '', streak: 0 }, winStreak: 0 });
    expect(claimCheckin(s, NOON)?.streak).toBe(1);
  });
  it('fills them in for a v1 save too', () => {
    expect(sanitizeSave({ v: 1, coins: 50, weapon: 'blade' }, NOON)).toMatchObject({ coins: 50, checkin: { date: '', streak: 0 }, winStreak: 0 });
  });
  it('keeps valid values', () => {
    const s = veteran({ checkin: { date: '2026-12-28', streak: 12 }, winStreak: 4 });
    expect(reload(s, NOON)).toEqual(s);
  });
  it.each([null, 7, 'x', {}, { date: 'x', streak: 3 }, { date: '9999-99-99', streak: 3 }, { date: '2026-02-30', streak: 3 }])('drops a broken check-in %j', (checkin) => {
    const s = sanitizeSave({ v: 2, checkin, winStreak: 'many' }, NOON);
    expect(s.checkin).toEqual({ date: '', streak: 0 });
    expect(s.winStreak).toBe(0);
    expect(canCheckin(s, NOON)).toBe(true);
  });
  it('repairs a broken streak on a good date', () => {
    for (const streak of [-3, 0, 'x', null]) expect(sanitizeSave({ v: 2, checkin: { date: '2026-12-28', streak } }, NOON).checkin).toEqual({ date: '2026-12-28', streak: 1 });
  });
});

describe('home screen', () => {
  // 390x630 and 600x1000 are the portrait shapes with the smallest arena
  it.each([[390, 844], [844, 390], [907, 510], [1280, 720], [370, 208], [390, 660], [390, 630], [600, 1000]])('%ix%i: the blocks are stacked without overlap inside the arena', (w, h) => {
    const a = battleLayout(computeView(w, h)).arena;
    const cards = Object.values(introCards(a));
    for (const [i, r] of cards.entries()) {
      expect(r.x >= a.x && r.y >= a.y && r.x + r.w <= a.x + a.w && r.y + r.h <= a.y + a.h).toBe(true);
      for (const o of cards.slice(i + 1)) expect(overlaps(r, o)).toBe(false);
    }
    const { title, rank, fight, slots, notice } = introCards(a);
    expect(title.h).toBeGreaterThanOrEqual(40);
    // FIGHT! breathes by 4% around its centre
    expect(fight.y - fight.h * 0.02).toBeGreaterThan(rank.y + rank.h);
    expect(fight.y + fight.h * 1.02).toBeLessThan(slots.y);
    expect(slots.y + slots.h).toBeLessThan(notice.y);
  });
});
