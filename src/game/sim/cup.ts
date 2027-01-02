/**
 * Weekly challenge cup: a 32-player knockout, best of five per round. Pure, no I/O, time is passed in.
 * The week turns over on Monday 00:00 Korea time. Theme rules only rewrite loadouts, the sim is untouched,
 * so 1v1 matches outside the cup replay exactly as before.
 */
import { AURA_IDS, AURAS, BASE_IDS, WALL_IDS, WALLS, WEAPON_IDS, WEAPONS, MAX_LEVEL } from './data';
import { SEED_GHOSTS, cleanNickname, sanitizeBuild, type Ghost, type GhostBuild } from './ghost';
import { createMatch, setRoundLineup } from './match';
import { presetLoadouts } from './presets';
import { TIERS, tierIndex, type TierId } from './rank';
import { int, makeRng, type Rng } from './rng';
import { dateKey } from './season';
import type { BaseId, Loadout, MatchState, PartId, PresetParts, SaveData } from './types';

export const CUP_THEMES = ['lightweight', 'heavy', 'synergy', 'lab', 'walls', 'oneweapon'] as const;
export type CupTheme = (typeof CUP_THEMES)[number];

export const CUP_ROUNDS = 5;
export const CUP_SIZE = 32;
/** coins for winning round 0..3; the final pays the champion prize */
export const CUP_ROUND_COINS = [40, 60, 90, 120] as const;
export const CUP_CHAMPION_COINS = 300;
export const CUP_CHAMPION_SCRAP = 30;
/** tier of the opponent met in each round, relative to the player's */
const TIER_OFFSET = [-1, 0, 0, 1, 1];
/** hp and damage of the opponents of each round */
export const CUP_ROUND_SCALE = [0.85, 0.92, 1, 1.06, 1.12];
const TIER_LEVEL = [1, 1, 2, 3, 4, 5];
const BADGES_MAX = 200;

export interface CupOpponent { nickname: string; tier: TierId; power: number; lineup: GhostBuild[] }

export interface CupState {
  weekId: string;
  themeId: CupTheme;
  seed: number;
  /** the player's tier when the bracket was drawn: a promotion mid-week does not redraw it */
  tier: TierId;
  /** the round to be fought next, 0 (round of 32) .. 4 (final) */
  round: number;
  alive: boolean;
  /** rounds won in the running attempt, 0..5 */
  wins: number;
  /** 31 opponents: index 0 is met in round 0, 1..2 hold round 1, 3..6 round 2, and so on */
  bracket: { opponents: CupOpponent[] };
  checkpointRound: number;
  /** most rounds ever won, over all weeks */
  bestRound: number;
  badges: string[];
  /** checkpoint retries of one day */
  attempts: { date: string; used: number };
  /** round prizes already paid this week, so replays pay nothing twice */
  paid: number;
  /** the rewarded-ad revival of this week is used up */
  revived: boolean;
  /** lab week only: a build of any parts, lent for the cup */
  rental: PresetParts | null;
  /** the match that knocked the player out: rounds won, rounds lost, the opponent's build that won most */
  lastLoss: [number, number, number] | null;
}

const DAY = 86400_000;

/** Monday of the KST week of `now`, as a UTC midnight timestamp */
function mondayOf(now: number): number {
  const day = Date.parse(`${dateKey(now)}T00:00:00Z`);
  return day - ((new Date(day).getUTCDay() + 6) % 7) * DAY;
}

/** ISO week 'YYYY-Www' of Korea time */
export function weekId(now: number): string {
  const thu = mondayOf(now) + 3 * DAY;
  const year = new Date(thu).getUTCFullYear();
  const week = Math.floor((thu - Date.UTC(year, 0, 1)) / (7 * DAY)) + 1;
  return `${year}-W${String(week).padStart(2, '0')}`;
}

/** six themes in turn: two weeks in a row never share one */
export function themeOf(now: number): CupTheme {
  // 1970-01-05 was the first Monday
  const n = Math.round((mondayOf(now) - 4 * DAY) / (7 * DAY));
  return CUP_THEMES[((n % CUP_THEMES.length) + CUP_THEMES.length) % CUP_THEMES.length];
}

export function weekSeed(id: string): number {
  let h = 2166136261;
  for (const ch of `cup:${id}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0 || 1;
}

/** the round whose group opponent `i` of the list belongs to */
export const groupOf = (i: number): number => Math.floor(Math.log2(i + 1));
/** first index of the group of round `r`; that one wins the group and is met */
export const championIndex = (r: number): number => (1 << r) - 1;

const FORGED = ['CinderPip', 'OreWisp', 'SlagRunner', 'AshMallet', 'KilnImp', 'BrassNewt', 'EmberMoth', 'IngotJay', 'RivetOwl', 'SmeltBee', 'TongsYak', 'FluxMink'];

function shuffle<T>(list: T[], r: Rng): T[] {
  for (let i = list.length - 1; i > 0; i--) {
    const k = int(r, i + 1);
    [list[i], list[k]] = [list[k], list[i]];
  }
  return list;
}

const leveled = (b: GhostBuild, lv: number): GhostBuild => ({ ...b, levels: { base: lv, weapon1: lv, weapon2: lv, aura: lv, wall: lv } });

/** three builds: the ghost's own, padded with the main builds of built-in ghosts */
function lineupOf(g: Ghost, lv: number, r: Rng): GhostBuild[] {
  const own = (g.lineup?.length ? g.lineup : [g.build]).slice(0, 3);
  while (own.length < 3) own.push(SEED_GHOSTS[int(r, SEED_GHOSTS.length)].build);
  return own.map((b) => leveled(b, lv));
}

/**
 * The 31 opponents. The same seed, tier and pool give the same list. Tiers stay within one of the player's and
 * the one met grows stronger every round. Names are unique; where the pool is too small new ones are forged.
 */
export function buildOpponents(seed: number, tier: TierId, pool: readonly Ghost[] = SEED_GHOSTS): CupOpponent[] {
  const r = makeRng(seed);
  const mine = tierIndex(tier);
  const clamp = (n: number): number => Math.max(0, Math.min(TIERS.length - 1, n));
  const names = new Set<string>();
  const sources = shuffle([...pool, ...SEED_GHOSTS].filter((g) => !names.has(g.nickname) && !!names.add(g.nickname)), r);
  const out: CupOpponent[] = new Array(CUP_SIZE - 1);
  let forged = 0;
  // the final is drawn first, so that the ghosts closest to its tier are still free
  for (let round = CUP_ROUNDS - 1; round >= 0; round--) {
    const top = clamp(mine + TIER_OFFSET[round]);
    const scale = CUP_ROUND_SCALE[round];
    const best = Math.round((100 + 18 * (TIER_LEVEL[top] - 1)) * scale);
    for (let i = championIndex(round); i <= championIndex(round) * 2; i++) {
      const champion = i === championIndex(round);
      const t = champion ? top : Math.max(clamp(mine - 1), top - int(r, 2));
      let at = -1;
      for (let k = 0; k < sources.length; k++) if (at < 0 || Math.abs(tierIndex(sources[k].tier) - t) < Math.abs(tierIndex(sources[at].tier) - t)) at = k;
      let ghost: Ghost;
      if (at >= 0) ghost = sources.splice(at, 1)[0];
      else {
        const model = SEED_GHOSTS[int(r, SEED_GHOSTS.length)];
        let nickname = FORGED[forged % FORGED.length] + (forged >= FORGED.length ? String(forged) : '');
        while (names.has(nickname)) nickname = `${nickname}x`;
        names.add(nickname);
        forged++;
        ghost = { ...model, nickname };
      }
      out[i] = { nickname: ghost.nickname, tier: TIERS[t].id, power: champion ? best : best - 1 - int(r, 9), lineup: lineupOf(ghost, TIER_LEVEL[t], r) };
    }
  }
  return out;
}

const freshRun = (): Pick<CupState, 'round' | 'alive' | 'wins' | 'checkpointRound' | 'lastLoss'> => ({ round: 0, alive: true, wins: 0, checkpointRound: 0, lastLoss: null });

/**
 * The cup of this week, drawn on first use. A later week starts over and keeps only the records; a clock set
 * backwards keeps the running one.
 */
export function ensureCup(s: SaveData, now: number, pool: readonly Ghost[] = SEED_GHOSTS): CupState {
  const id = weekId(now);
  const old = s.cup;
  if (old && id <= old.weekId) {
    if (old.bracket.opponents.length !== CUP_SIZE - 1) old.bracket.opponents = buildOpponents(old.seed, old.tier, pool);
    return old;
  }
  const seed = weekSeed(id);
  s.cup = {
    weekId: id, themeId: themeOf(now), seed, tier: s.pvp.tier, ...freshRun(),
    bracket: { opponents: buildOpponents(seed, s.pvp.tier, pool) },
    bestRound: old?.bestRound ?? 0, badges: old?.badges ?? [], attempts: { date: '', used: 0 }, paid: 0, revived: false, rental: null,
  };
  return s.cup;
}

export const isChampion = (c: CupState): boolean => c.wins >= CUP_ROUNDS;
export const badgeId = (c: CupState): string => `CUP_${c.themeId}_${c.weekId}`;

/* ---------- theme rules: both sides, loadouts only ---------- */

const LIGHT: Record<BaseId, BaseId> = { heavy: 'speed', iron: 'glass', speed: 'speed', glass: 'glass', vamp: 'vamp' };
const HEAVY: Record<BaseId, BaseId> = { speed: 'heavy', glass: 'iron', vamp: 'heavy', heavy: 'heavy', iron: 'iron' };
const ALIAS: Record<string, string> = { leech: 'heal', freeze: 'slow', shot: 'ranged' };
export const SYNERGY_DMG = 1.2;
export const SYNERGY_HP = 1.1;

/** a tag a weapon shares with the body or wall part, or null */
export function synergyOf(l: Pick<Loadout, 'weapon1' | 'weapon2' | 'aura' | 'wall'>): string | null {
  const norm = (t: string): string => ALIAS[t] ?? t;
  const other = [...(l.aura ? AURAS[l.aura].tags : []), ...(l.wall ? WALLS[l.wall].tags : [])].map(norm);
  for (const w of [l.weapon1, l.weapon2]) if (w) for (const t of WEAPONS[w].tags.map(norm)) if (other.includes(t)) return t;
  return null;
}

export function applyTheme(theme: CupTheme, l: Loadout): Loadout {
  const out: Loadout = { ...l, levels: { ...l.levels } };
  if (theme === 'lightweight') out.base = LIGHT[l.base];
  else if (theme === 'heavy') out.base = HEAVY[l.base];
  else if (theme === 'synergy') {
    if (synergyOf(l)) { out.dmgScale *= SYNERGY_DMG; out.hpScale *= SYNERGY_HP; }
  } else if (theme === 'lab') out.levels = { base: 1, weapon1: 1, weapon2: 1, aura: 1, wall: 1 };
  else if (theme === 'walls') {
    // a build without a wall part is lent one: the starter set holds none
    if (!out.wall) out.wall = 'shards';
    out.levels.wall = Math.min(MAX_LEVEL, out.levels.wall + 1);
  } else out.weapon2 = null;
  return out;
}

/** what the opponent of round `r` sends out, before the theme rule */
const foeLoadouts = (o: CupOpponent, r: number): Loadout[] => o.lineup.map((b) => ({ ...b, levels: { ...b.levels }, hpScale: CUP_ROUND_SCALE[r], dmgScale: CUP_ROUND_SCALE[r] }));

export const nextOpponent = (c: CupState): CupOpponent => c.bracket.opponents[championIndex(c.round)];

/** the match of the round to be fought: best of five, the player's presets in lineup order */
export function cupMatch(s: SaveData, seed: number): MatchState {
  const c = s.cup!;
  const rented = c.themeId === 'lab' && c.rental;
  const mine = (rented ? [{ ...rented, levels: { base: 1, weapon1: 1, weapon2: 1, aura: 1, wall: 1 }, hpScale: 1, dmgScale: 1 }] : presetLoadouts(s)).map((l) => applyTheme(c.themeId, l));
  const foes = foeLoadouts(nextOpponent(c), c.round).map((l) => applyTheme(c.themeId, l));
  return setRoundLineup(createMatch(mine[0], foes[0], seed, 3), mine, rented ? [0] : [...s.lineup], foes);
}

export interface CupReward { round: number; won: boolean; coins: number; scrap: number; champion: boolean; badge: string | null }

export function applyCupResult(s: SaveData, won: boolean, score: [number, number], killer = 0): CupReward {
  const c = s.cup!;
  const round = c.round;
  const out: CupReward = { round, won, coins: 0, scrap: 0, champion: false, badge: null };
  if (!c.alive || isChampion(c)) return out;
  if (!won) {
    c.alive = false;
    c.checkpointRound = round;
    c.lastLoss = [score[0], score[1], killer];
    return out;
  }
  c.wins++;
  c.bestRound = Math.max(c.bestRound, c.wins);
  c.lastLoss = null;
  out.champion = isChampion(c);
  if (!out.champion) c.round = c.checkpointRound = c.wins;
  if (round >= c.paid) {
    c.paid = round + 1;
    out.coins = out.champion ? CUP_CHAMPION_COINS : CUP_ROUND_COINS[round];
    out.scrap = out.champion ? CUP_CHAMPION_SCRAP : 0;
    s.coins += out.coins;
    s.scrap += out.scrap;
  }
  if (out.champion && !c.badges.includes(badgeId(c))) {
    out.badge = badgeId(c);
    c.badges = [...c.badges, out.badge].slice(-BADGES_MAX);
  }
  return out;
}

/** one free retry a day from the round that was lost */
export const canRetry = (c: CupState, now: number): boolean => !c.alive && !(c.attempts.date >= dateKey(now) && c.attempts.used >= 1);

export function retryCheckpoint(c: CupState, now: number): boolean {
  if (!canRetry(c, now)) return false;
  c.attempts = { date: dateKey(now), used: 1 };
  c.alive = true;
  c.round = c.wins = c.checkpointRound;
  c.lastLoss = null;
  return true;
}

/** the rewarded-ad revival, once a week; offered only where ads exist, and granted only after the ad finished */
export const canRevive = (c: CupState, ads: boolean): boolean => ads && !c.alive && !c.revived;

export function revive(c: CupState): boolean {
  if (c.alive || c.revived) return false;
  c.revived = true;
  c.alive = true;
  c.round = c.wins = c.checkpointRound;
  c.lastLoss = null;
  return true;
}

/** from the round of 32 again, as often as liked; prizes already paid stay paid */
export function restartCup(c: CupState): void {
  Object.assign(c, freshRun());
}

/** lab week: steps one slot of the lent build through every part (optional slots also through empty) */
export function cycleRental(s: SaveData, slot: keyof PresetParts): void {
  const c = s.cup;
  if (!c || c.themeId !== 'lab') return;
  const now = c.rental ?? { base: s.base, weapon1: s.weapon1, weapon2: s.weapon2, aura: s.aura, wall: s.wall };
  const ids: (PartId | null)[] = slot === 'base' ? [...BASE_IDS] : slot === 'weapon1' ? [...WEAPON_IDS] : slot === 'weapon2' ? [null, ...WEAPON_IDS] : slot === 'aura' ? [null, ...AURA_IDS] : [null, ...WALL_IDS];
  c.rental = { ...now, [slot]: ids[(ids.indexOf(now[slot]) + 1) % ids.length] } as PresetParts;
}

/* ---------- bracket view ---------- */

/** -1 stands for the player */
export const ME = -1;

/** who sits in each of the 32 places of the round of 32, top to bottom */
export function bracketLeaves(c: Pick<CupState, 'seed'>): number[] {
  const r = makeRng((c.seed ^ 0x5bd1e995) >>> 0);
  const me = int(r, CUP_SIZE);
  const leaves: number[] = new Array(CUP_SIZE).fill(ME);
  for (let round = 0; round < CUP_ROUNDS; round++) {
    const size = 1 << round;
    const start = ((me >> round) ^ 1) << round;
    const group = shuffle(Array.from({ length: size }, (_, i) => championIndex(round) + i), r);
    for (let i = 0; i < size; i++) leaves[start + i] = group[i];
  }
  return leaves;
}

/**
 * Who stands at node `i` of level `level` (0: the 32 places, 5: the winner of the cup); null while undecided.
 * Matches of a level are decided once the player has fought that round. Elsewhere the group's strongest wins.
 */
export function nodeAt(c: CupState, leaves: readonly number[], level: number, i: number): number | null {
  const part = leaves.slice(i << level, (i + 1) << level);
  if (level === 0) return part[0];
  const played = c.wins + (c.alive ? 0 : 1);
  if (level > played) return null;
  // the strongest of a group has its lowest index
  const strongest = (list: readonly number[]): number => Math.min(...list.filter((x) => x !== ME));
  if (!part.includes(ME)) return strongest(part);
  if (level <= c.wins) return ME;
  // the player fell at this level: whoever beat them goes through
  return championIndex(c.round);
}

/* ---------- storage ---------- */

const whole = (v: unknown, lo: number, hi: number, def = lo): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.floor(v))) : def);
const obj = (x: unknown): Record<string, unknown> => (x && typeof x === 'object' ? (x as Record<string, unknown>) : {});

function sanitizeOpponent(raw: unknown): CupOpponent | null {
  const r = obj(raw);
  const nickname = cleanNickname(r.nickname);
  const lineup = (Array.isArray(r.lineup) ? r.lineup : []).slice(0, 3).map(sanitizeBuild).filter((b): b is GhostBuild => !!b);
  return nickname && lineup.length ? { nickname, tier: TIERS[tierIndex(r.tier)].id, power: whole(r.power, 1, 999), lineup } : null;
}

function sanitizeRental(raw: unknown): PresetParts | null {
  const b = sanitizeBuild(raw);
  return b ? { base: b.base, weapon1: b.weapon1, weapon2: b.weapon2, aura: b.aura, wall: b.wall } : null;
}

/** null when there is nothing usable; a broken opponent list is emptied and redrawn by ensureCup */
export function sanitizeCup(raw: unknown): CupState | null {
  const r = obj(raw);
  if (typeof r.weekId !== 'string' || !/^\d{4}-W\d{2}$/.test(r.weekId) || !CUP_THEMES.includes(r.themeId as CupTheme)) return null;
  const list = obj(r.bracket).opponents;
  const opponents = (Array.isArray(list) ? list : []).map(sanitizeOpponent).filter((o): o is CupOpponent => !!o);
  const wins = whole(r.wins, 0, CUP_ROUNDS);
  const round = Math.min(wins, CUP_ROUNDS - 1);
  const attempts = obj(r.attempts);
  const loss = Array.isArray(r.lastLoss) ? r.lastLoss : null;
  return {
    weekId: r.weekId, themeId: r.themeId as CupTheme, seed: whole(r.seed, 1, 4294967295, weekSeed(r.weekId)),
    tier: TIERS[tierIndex(r.tier)].id, round, alive: r.alive !== false || wins >= CUP_ROUNDS, wins,
    bracket: { opponents: opponents.length === CUP_SIZE - 1 ? opponents : [] },
    checkpointRound: round,
    bestRound: Math.max(wins, whole(r.bestRound, 0, CUP_ROUNDS)),
    badges: (Array.isArray(r.badges) ? r.badges : []).filter((b): b is string => typeof b === 'string' && /^CUP_[a-z]+_\d{4}-W\d{2}$/.test(b)).slice(-BADGES_MAX),
    attempts: typeof attempts.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(attempts.date) ? { date: attempts.date, used: whole(attempts.used, 0, 1) } : { date: '', used: 0 },
    paid: Math.max(wins, whole(r.paid, 0, CUP_ROUNDS)),
    revived: r.revived === true,
    rental: sanitizeRental(r.rental),
    lastLoss: loss ? [whole(loss[0], 0, 3), whole(loss[1], 0, 3), whole(loss[2], 0, 2)] : null,
  };
}
