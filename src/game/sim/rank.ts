/** six ranked tiers from rating, total wins and win rate. Pure and deterministic. */

export type TierId = 'bronze' | 'silver' | 'gold' | 'platinum' | 'diamond' | 'master';

export interface TierDef {
  id: TierId;
  name: string;
  color: string;
  /** requirements to be promoted into the tier */
  rating: number;
  wins: number;
  winRate: number;
  /** multiplier on the offline defence reward */
  bonus: number;
}

export const TIERS: readonly TierDef[] = [
  { id: 'bronze', name: 'Bronze', color: '#d08a52', rating: 0, wins: 0, winRate: 0, bonus: 1 },
  { id: 'silver', name: 'Silver', color: '#cfd9e8', rating: 1100, wins: 3, winRate: 0, bonus: 1.2 },
  { id: 'gold', name: 'Gold', color: '#ffd23f', rating: 1250, wins: 8, winRate: 0, bonus: 1.45 },
  { id: 'platinum', name: 'Platinum', color: '#63e6c4', rating: 1400, wins: 16, winRate: 0.5, bonus: 1.75 },
  { id: 'diamond', name: 'Diamond', color: '#6fc3ff', rating: 1550, wins: 28, winRate: 0.55, bonus: 2.1 },
  { id: 'master', name: 'Master', color: '#e06bff', rating: 1700, wins: 45, winRate: 0.6, bonus: 2.5 },
];

export const START_RATING = 1000;
export const MIN_RATING = 100;
export const MAX_RATING = 4000;
/** a held tier survives this far below its promotion line */
export const KEEP_RATING = 40;
export const KEEP_WIN_RATE = 0.03;
/** rating swing of a played match and of a defence battle */
export const K_PVP = 32;
export const K_DEFENSE = 12;

export interface RankState { rating: number; wins: number; losses: number; tier: TierId }

type Stats = Pick<RankState, 'rating' | 'wins' | 'losses'>;

export const defaultRank = (): RankState => ({ rating: START_RATING, wins: 0, losses: 0, tier: 'bronze' });

export const winRate = (s: Stats): number => (s.wins + s.losses > 0 ? s.wins / (s.wins + s.losses) : 0);

export const tierIndex = (id: unknown): number => Math.max(0, TIERS.findIndex((t) => t.id === id));
export const tierDef = (id: TierId): TierDef => TIERS[tierIndex(id)];

const meets = (t: TierDef, s: Stats, slack: boolean): boolean =>
  s.rating >= t.rating - (slack ? KEEP_RATING : 0) && s.wins >= t.wins && winRate(s) >= t.winRate - (slack ? KEEP_WIN_RATE : 0) - 1e-9;

/** promotion needs the full requirements; a tier already held is kept with a little slack */
export function resolveTier(held: TierId, s: Stats): TierId {
  for (let i = TIERS.length - 1; i > 0; i--) {
    if (meets(TIERS[i], s, i <= tierIndex(held))) return TIERS[i].id;
  }
  return 'bronze';
}

/** Elo; a win always gains at least 1 and a loss always costs at least 1 */
export function ratingDelta(mine: number, theirs: number, won: boolean, k = K_PVP): number {
  const expected = 1 / (1 + 10 ** ((theirs - mine) / 400));
  const d = Math.round(k * ((won ? 1 : 0) - expected));
  return won ? Math.max(1, d) : Math.min(-1, d);
}

export const clampRating = (v: number): number => Math.min(MAX_RATING, Math.max(MIN_RATING, Math.round(v)));

export function applyBattle(r: RankState, opponentRating: number, won: boolean, k = K_PVP): RankState {
  const s = { rating: clampRating(r.rating + ratingDelta(r.rating, opponentRating, won, k)), wins: r.wins + (won ? 1 : 0), losses: r.losses + (won ? 0 : 1) };
  return { ...s, tier: resolveTier(r.tier, s) };
}

export interface TierGap {
  next: TierDef | null;
  rating: number;
  wins: number;
  /** required win rate when it is not met yet, else 0 */
  winRate: number;
  /** 0..1 for the gauge */
  progress: number;
}

export function tierGap(r: RankState): TierGap {
  const i = tierIndex(r.tier);
  const next = TIERS[i + 1] ?? null;
  if (!next) return { next, rating: 0, wins: 0, winRate: 0, progress: 1 };
  const cur = TIERS[i];
  const part = (v: number, from: number, to: number): number => Math.min(1, Math.max(0, (v - from) / Math.max(1e-9, to - from)));
  const floor = i === 0 ? START_RATING : cur.rating;
  const parts = [part(r.rating, floor, next.rating), part(r.wins, cur.wins, next.wins)];
  if (next.winRate) parts.push(part(winRate(r), 0, next.winRate));
  return {
    next,
    rating: Math.max(0, next.rating - r.rating),
    wins: Math.max(0, next.wins - r.wins),
    winRate: winRate(r) < next.winRate ? next.winRate : 0,
    progress: parts.reduce((a, b) => a + b, 0) / parts.length,
  };
}
