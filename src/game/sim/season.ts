/**
 * Calendar rules: the monthly ranked season and the daily ghost. Pure; the time is always passed in.
 * Days and months turn over at midnight Korea time (UTC+9, no daylight saving) for every player.
 */
import { SEED_GHOSTS, type Ghost } from './ghost';
import { START_RATING, clampRating, resolveTier, tierIndex } from './rank';
import type { OfflineReport, SaveData } from './types';

const KST_MS = 9 * 3600_000;
const DAY_MS = 24 * 3600_000;

/** 'YYYY-MM-DD' */
export const dateKey = (now: number): string => new Date(now + KST_MS).toISOString().slice(0, 10);
/** 'YYYY-MM' */
export const seasonId = (now: number): string => dateKey(now).slice(0, 7);

/** days of the season left, today included: 1 on the last day */
export function seasonDaysLeft(now: number): number {
  const d = new Date(now + KST_MS);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate() - d.getUTCDate() + 1;
}

/** share of the distance from the start rating that survives a new season */
export const SEASON_KEEP = 0.5;
export const softReset = (rating: number): number => clampRating(START_RATING + (rating - START_RATING) * SEASON_KEEP);

/** raises the season best to the current ranking */
export function trackPeak(s: SaveData): void {
  s.season.peakRating = Math.max(s.season.peakRating, s.pvp.rating);
  if (tierIndex(s.pvp.tier) > tierIndex(s.season.peakTier)) s.season.peakTier = s.pvp.tier;
}

/** counts a defence report into the ranking */
export function applyReportRank(s: SaveData, rep: OfflineReport): void {
  const stats = { rating: clampRating(s.pvp.rating + rep.ratingAfter - rep.ratingBefore), wins: s.pvp.wins + rep.wins, losses: s.pvp.losses + rep.losses };
  s.pvp = { ...stats, tier: resolveTier(s.pvp.tier, stats) };
}

/**
 * Brings the save into the season of `now`; returns true if it changed.
 * A new month: an uncollected defence report is first counted into the closing season (its coins stay
 * claimable), the best of that season is kept, then the rating is soft-reset once, however many months
 * passed, and wins and losses start at 0. A save without a season adopts the current one unchanged.
 * A clock set backwards changes nothing.
 */
export function rollSeason(s: SaveData, now: number): boolean {
  const id = seasonId(now);
  if (!s.season.id) {
    s.season = { id, peakRating: s.pvp.rating, peakTier: s.pvp.tier, last: s.season.last };
    return true;
  }
  if (id <= s.season.id) return false;
  if (s.pending && !s.pending.settled) {
    applyReportRank(s, s.pending);
    s.pending.settled = true;
  }
  trackPeak(s);
  const { id: closed, peakRating, peakTier } = s.season;
  const stats = { rating: softReset(s.pvp.rating), wins: 0, losses: 0 };
  s.pvp = { ...stats, tier: resolveTier('bronze', stats) };
  s.season = { id, peakRating: s.pvp.rating, peakTier: s.pvp.tier, last: { id: closed, peakRating, peakTier } };
  return true;
}

export const DAILY_COINS = 60;
export const DAILY_SCRAP = 10;
/**
 * Built-in ghosts that take a turn as the daily opponent: 17 of the lower and middle ranks. The two there
 * that the starter ball almost never beats (PocketBoom 2%, ScytheSnail under 1%) are left out, so that no
 * day's reward is out of reach for a new player.
 */
export const DAILY_POOL: readonly Ghost[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 14, 15, 16, 18, 19].map((i) => SEED_GHOSTS[i]);

/**
 * The same opponent for everyone on one date. Only built-in ghosts, so the online pool cannot change it.
 * The step is coprime with the pool size: no repeat until every ghost had its day.
 */
export function dailyGhost(date: string): Ghost {
  const day = Math.floor(Date.parse(`${date}T00:00:00Z`) / DAY_MS) || 0;
  const n = DAILY_POOL.length;
  return DAILY_POOL[(((day * 7) % n) + n) % n];
}

/** true once that day's reward is gone; earlier dates count as gone too */
export const dailyCleared = (s: SaveData, date: string): boolean => s.daily.cleared && date <= s.daily.date;

export interface DailyReward { claimed: boolean; coins: number; scrap: number }

/** pays the first win of the day; a loss or a repeat pays nothing. The ranking is never touched. */
export function applyDailyResult(s: SaveData, date: string, won: boolean): DailyReward {
  if (!won || dailyCleared(s, date)) return { claimed: false, coins: 0, scrap: 0 };
  s.coins += DAILY_COINS;
  s.scrap += DAILY_SCRAP;
  s.daily = { date, cleared: true };
  return { claimed: true, coins: DAILY_COINS, scrap: DAILY_SCRAP };
}
