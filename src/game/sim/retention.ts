/**
 * Reasons to come back tomorrow: the daily check-in with its streak, and what waits next.
 * Pure; the time is always passed in and days turn over at midnight Korea time (see season.ts).
 */
import { CHAMPIONS } from './data';
import { BOX_COST, canOpenBox, openBox, type BoxResult } from './meta';
import { K_PVP, tierGap, type TierId } from './rank';
import { dateKey } from './season';
import type { SaveData } from './types';

export interface CheckinPrize { coins: number; scrap: number }

/** one week of check-ins; day 3 and day 7 are the milestones. Day 8 starts the week again, the streak keeps counting. */
export const CHECKIN_REWARDS: readonly CheckinPrize[] = [
  { coins: 25, scrap: 0 },
  { coins: 30, scrap: 0 },
  { coins: 40, scrap: 5 },
  { coins: 45, scrap: 5 },
  { coins: 55, scrap: 5 },
  { coins: 60, scrap: 8 },
  { coins: 80, scrap: 12 },
];
const MILESTONE_DAYS: readonly number[] = [3, 7];

const weekDay = (streak: number): number => ((Math.max(1, streak) - 1) % CHECKIN_REWARDS.length) + 1;
export const checkinPrize = (streak: number): CheckinPrize => CHECKIN_REWARDS[weekDay(streak) - 1];
export const isMilestone = (streak: number): boolean => MILESTONE_DAYS.includes(weekDay(streak));

const dayNumber = (date: string): number => Date.parse(`${date}T00:00:00Z`) / 86400_000;

/** false once today is collected; an earlier date (clock set back) counts as collected too */
export const canCheckin = (s: SaveData, now: number): boolean => dateKey(now) > s.checkin.date;

/** the streak a check-in on this day would reach: one more right after the last one, otherwise 1 */
function streakOnClaim(s: SaveData, now: number): number {
  const { date, streak } = s.checkin;
  return date && dayNumber(dateKey(now)) - dayNumber(date) === 1 ? streak + 1 : 1;
}

export interface CheckinReward extends CheckinPrize { streak: number; milestone: boolean }

/** pays the check-in of the day once; null when it is already collected */
export function claimCheckin(s: SaveData, now: number): CheckinReward | null {
  if (!canCheckin(s, now)) return null;
  const streak = streakOnClaim(s, now);
  const prize = checkinPrize(streak);
  s.coins += prize.coins;
  s.scrap += prize.scrap;
  s.checkin = { date: dateKey(now), streak };
  return { ...prize, streak, milestone: isMilestone(streak) };
}

export type NextUnlock =
  | { kind: 'freeBox'; wins: number }
  | { kind: 'box'; coins: number }
  | { kind: 'boxReady' }
  | { kind: 'stage'; stage: number; wins: number }
  | { kind: 'tier'; tier: TierId; wins: number };

/** straight wins against equal opponents until the next tier; null at the top */
function winsToTier(s: SaveData): { tier: TierId; wins: number } | null {
  const gap = tierGap(s.pvp);
  if (!gap.next) return null;
  const { wins, losses } = s.pvp;
  const rate = gap.next.winRate;
  const forRate = Math.ceil((rate * (wins + losses) - wins) / (1 - rate) - 1e-9);
  return { tier: gap.next.id, wins: Math.max(1, gap.wins, Math.ceil(gap.rating / (K_PVP / 2)), forRate) };
}

/**
 * The closest thing to look forward to, measured in wins; missing coins count as a share of one champion win.
 * A crate that can already be opened is not "next" (FORGE announces it), unless nothing else is left.
 */
export function nextUnlock(s: SaveData): NextUnlock {
  if (!s.firstBox && s.wins === 0) return { kind: 'freeBox', wins: 1 };
  const goals: { distance: number; goal: NextUnlock }[] = [];
  if (!canOpenBox(s)) {
    const coins = BOX_COST - s.coins;
    goals.push({ distance: coins / (60 + s.stage * 15), goal: { kind: 'box', coins } });
  }
  if (s.unlocked < CHAMPIONS.length) goals.push({ distance: 1, goal: { kind: 'stage', stage: s.unlocked + 1, wins: 1 } });
  const tier = winsToTier(s);
  if (tier) goals.push({ distance: tier.wins, goal: { kind: 'tier', ...tier } });
  // the sort is stable: on a tie the earlier entry stays in front
  return goals.sort((a, b) => a.distance - b.distance)[0]?.goal ?? { kind: 'boxReady' };
}

export interface ReturnTeaser {
  claimed: boolean;
  /** what today's check-in pays, or paid */
  today: CheckinReward;
  /** what the day after pays if no day is missed */
  tomorrow: CheckinReward;
  unlock: NextUnlock;
}

export interface Milestone { min: number; coins: number; scrap: number; boxes: number }

/** rewards for the play time of one KST day */
export const MILESTONES: readonly Milestone[] = [
  { min: 2, coins: 40, scrap: 0, boxes: 0 },
  { min: 5, coins: 0, scrap: 0, boxes: 1 },
  { min: 8, coins: 0, scrap: 15, boxes: 0 },
  { min: 10, coins: 80, scrap: 0, boxes: 0 },
  { min: 12, coins: 0, scrap: 0, boxes: 1 },
];

/** a later day starts from zero; an earlier one (clock set back) keeps today's record */
export function rollSession(s: SaveData, now: number): void {
  const today = dateKey(now);
  if (today > s.session.date) s.session = { date: today, playSec: 0, claimed: [] };
}

export interface MilestoneReward extends Milestone { box: BoxResult | null }

/** records `playSec` as today's total and pays every milestone it reaches, each once a day */
export function claimMilestone(s: SaveData, now: number, playSec: number): MilestoneReward[] {
  rollSession(s, now);
  s.session.playSec = Math.max(s.session.playSec, playSec);
  const paid: MilestoneReward[] = [];
  for (const m of MILESTONES) {
    if (s.session.playSec < m.min * 60 || s.session.claimed.includes(m.min)) continue;
    s.session.claimed.push(m.min);
    s.coins += m.coins;
    s.scrap += m.scrap;
    paid.push({ ...m, box: m.boxes ? openBox(s, true) : null });
  }
  return paid;
}

/** the next unpaid milestone and how far the day is toward it; null once all are paid */
export function nextMilestone(s: SaveData, now: number): { next: Milestone; ratio: number } | null {
  const same = dateKey(now) <= s.session.date;
  const next = MILESTONES.find((m) => !same || !s.session.claimed.includes(m.min));
  return next ? { next, ratio: same ? Math.min(1, s.session.playSec / (next.min * 60)) : 0 } : null;
}

/** everything the home card says */
export function nextReturnTeaser(s: SaveData, now: number): ReturnTeaser {
  const claimed = !canCheckin(s, now);
  const streak = claimed ? s.checkin.streak : streakOnClaim(s, now);
  const day = (n: number): CheckinReward => ({ ...checkinPrize(n), streak: n, milestone: isMilestone(n) });
  return { claimed, today: day(streak), tomorrow: day(streak + 1), unlock: nextUnlock(s) };
}
