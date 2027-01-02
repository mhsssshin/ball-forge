/** coins, part boxes, scrap upgrades, stage unlocks, ghost PvP rewards and the offline defence. Time is always passed in. */
import { sanitizeCup } from './cup';
import { defaultHorde, sanitizeHorde } from './horde';
import { ALL_IDS, AURA_IDS, BASE_IDS, CHAMPIONS, MAX_LEVEL, WALL_IDS, WEAPON_IDS, categoryOf, champion } from './data';
import { SEED_GHOSTS, cleanNickname, ghostLineup, ghostLoadout, pickGhost, type Ghost } from './ghost';
import { createMatch, runMatch, setRoundLineup } from './match';
import { MAIN_NAME, presetLoadouts, sanitizePresets, syncActive } from './presets';
import { K_DEFENSE, START_RATING, TIERS, applyBattle, clampRating, defaultRank, resolveTier, tierDef, tierIndex, type RankState, type TierId } from './rank';
import { int, makeRng, next } from './rng';
import { applyReportRank, trackPeak } from './season';
import type { AuraId, BaseId, Loadout, MatchState, OfflineReport, PartId, SaveData, SeasonBest, SlotId, WallId, WeaponId } from './types';

export type { OfflineReport } from './types';

export const BOX_COST = 40;
export const DUPLICATE_SCRAP = 12;
export const OFFLINE_MIN_MS = 30 * 60 * 1000;
export const OFFLINE_CAP_MS = 8 * 60 * 60 * 1000;
export const OFFLINE_BATTLE_MS = 10 * 60 * 1000;
/** most coins the gold wall can add to one match */
export const SPARK_CAP = 40;
/** most rating one defence report can move */
export const DEFENSE_SWING_CAP = 120;

/** owned from the start, so every slot can be tried at once */
export const STARTER_PARTS: PartId[] = [...BASE_IDS, 'blade', 'spike', 'turret', 'shield', 'regen'];

export function defaultSave(now = 0): SaveData {
  return {
    v: 2, coins: 0, scrap: 0, base: 'heavy', weapon1: 'blade', weapon2: 'spike', aura: 'shield', wall: null,
    presets: [{ id: 'p1', name: MAIN_NAME, base: 'heavy', weapon1: 'blade', weapon2: 'spike', aura: 'shield', wall: null }], activePreset: 0, lineup: [0],
    owned: [...STARTER_PARTS], levels: {}, unlocked: 1, stage: 1, wins: 0, losses: 0,
    onboarded: false, firstBox: false, boxesOpened: 0, seed: (now % 4294967291) >>> 0 || 1,
    muted: false, lang: null, sfxVol: 60, quick: false, lastSeen: now, pvp: defaultRank(), pending: null,
    season: { id: '', peakRating: START_RATING, peakTier: 'bronze', last: null }, daily: { date: '', cleared: false },
    checkin: { date: '', streak: 0 }, winStreak: 0,
    session: { date: '', playSec: 0, claimed: [] }, rescue: { date: '' }, cup: null, horde: defaultHorde(),
  };
}

const has = <T>(list: readonly T[], v: unknown): v is T => list.includes(v as T);

/**
 * turns anything read from storage into a valid save.
 * A v1 save has `weapon` and `gimmick`: they become weapon1 and wall, and the new slots get the starter parts.
 */
export function sanitizeSave(raw: unknown, now = 0): SaveData {
  const d = defaultSave(now);
  if (!raw || typeof raw !== 'object') return d;
  const r = raw as Record<string, unknown>;
  const num = (v: unknown, def: number, lo = 0, hi = Number.MAX_SAFE_INTEGER): number =>
    typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.floor(v))) : def;
  const owned = new Set<PartId>(d.owned);
  if (Array.isArray(r.owned)) for (const id of r.owned) if (has(ALL_IDS, id)) owned.add(id);
  const levels: SaveData['levels'] = {};
  if (r.levels && typeof r.levels === 'object') {
    for (const [id, lv] of Object.entries(r.levels)) if (has(ALL_IDS, id)) levels[id] = num(lv, 1, 1, MAX_LEVEL);
  }
  const mine = <T extends PartId>(list: T[], v: unknown): T | null => (has(list, v) && owned.has(v) ? v : null);
  const old = r.v !== 2;
  const weapon1 = mine<WeaponId>(WEAPON_IDS, old ? r.weapon : r.weapon1) ?? d.weapon1;
  // an emptied slot is stored as null and stays empty
  const weapon2 = old ? (weapon1 === d.weapon2 ? d.weapon1 : d.weapon2) : mine<WeaponId>(WEAPON_IDS, r.weapon2);
  const aura = old ? d.aura : mine<AuraId>(AURA_IDS, r.aura);
  const unlocked = num(r.unlocked, 1, 1, CHAMPIONS.length);
  const save: SaveData = {
    v: 2,
    presets: [], activePreset: 0, lineup: [],
    coins: num(r.coins, 0), scrap: num(r.scrap, 0),
    base: has<BaseId>(BASE_IDS, r.base) ? r.base : d.base,
    weapon1, weapon2, aura,
    wall: mine<WallId>(WALL_IDS, old ? r.gimmick : r.wall),
    owned: [...owned], levels, unlocked,
    stage: num(r.stage, unlocked, 1, unlocked),
    wins: num(r.wins, 0), losses: num(r.losses, 0),
    onboarded: r.onboarded === true, firstBox: r.firstBox === true,
    boxesOpened: num(r.boxesOpened, 0), seed: num(r.seed, d.seed, 1, 4294967295),
    muted: r.muted === true,
    lang: r.lang === 'en' || r.lang === 'ko' ? r.lang : null,
    sfxVol: Math.round(num(r.sfxVol, d.sfxVol, 0, 100) / 10) * 10,
    quick: typeof r.quick === 'boolean' ? r.quick : d.quick,
    lastSeen: num(r.lastSeen, now),
    pvp: sanitizeRank(r.pvp),
    pending: sanitizeReport(r.pending),
    season: sanitizeSeason(r.season, sanitizeRank(r.pvp)),
    daily: sanitizeDaily(r.daily),
    checkin: sanitizeCheckin(r.checkin),
    winStreak: count(r.winStreak),
    session: sanitizeSession(r.session),
    rescue: { date: isDate(asObject(r.rescue).date) ? (asObject(r.rescue).date as string) : '' },
    cup: sanitizeCup(r.cup),
    horde: defaultHorde(),
  };
  sanitizePresets(save, r, owned);
  save.horde = sanitizeHorde(r.horde, save.presets.map((p) => p.id));
  return save;
}

const count = (x: unknown, def = 0): number => (typeof x === 'number' && Number.isFinite(x) ? Math.min(1e9, Math.max(0, Math.floor(x))) : def);

function sanitizeRank(raw: unknown): RankState {
  const d = defaultRank();
  if (!raw || typeof raw !== 'object') return d;
  const r = raw as Record<string, unknown>;
  const s = { rating: clampRating(count(r.rating, d.rating)), wins: count(r.wins), losses: count(r.losses) };
  return { ...s, tier: resolveTier(TIERS[tierIndex(r.tier)].id, s) };
}

const asObject = (x: unknown): Record<string, unknown> => (x && typeof x === 'object' ? (x as Record<string, unknown>) : {});

function sanitizeBest(raw: unknown): SeasonBest | null {
  const r = asObject(raw);
  if (typeof r.id !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(r.id)) return null;
  return { id: r.id, peakRating: clampRating(count(r.peakRating, START_RATING)), peakTier: TIERS[tierIndex(r.peakTier)].id };
}

/** a save from before seasons keeps its ranking: id '' adopts the current month on the first sync */
function sanitizeSeason(raw: unknown, rank: RankState): SaveData['season'] {
  const best = sanitizeBest(raw) ?? { id: '', peakRating: rank.rating, peakTier: rank.tier };
  return { ...best, last: sanitizeBest(asObject(raw).last) };
}

function sanitizeDaily(raw: unknown): SaveData['daily'] {
  const r = asObject(raw);
  if (typeof r.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(r.date)) return { date: '', cleared: false };
  return { date: r.date, cleared: r.cleared === true };
}

/** a date that does not exist could compare as later than every real day and lock the reward for good */
function isDate(v: unknown): v is string {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const t = Date.parse(`${v}T00:00:00Z`);
  return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === v;
}

function sanitizeCheckin(raw: unknown): SaveData['checkin'] {
  const r = asObject(raw);
  return isDate(r.date) ? { date: r.date, streak: Math.max(1, count(r.streak, 1)) } : { date: '', streak: 0 };
}

function sanitizeSession(raw: unknown): SaveData['session'] {
  const r = asObject(raw);
  if (!isDate(r.date)) return { date: '', playSec: 0, claimed: [] };
  const playSec = typeof r.playSec === 'number' && Number.isFinite(r.playSec) ? Math.min(86400, Math.max(0, r.playSec)) : 0;
  const claimed = Array.isArray(r.claimed) ? [...new Set(r.claimed.filter((n): n is number => typeof n === 'number' && Number.isFinite(n)))] : [];
  return { date: r.date, playSec, claimed };
}

function sanitizeReport(raw: unknown): OfflineReport | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const tier = (x: unknown): TierId => TIERS[tierIndex(x)].id;
  return {
    minutes: Math.min(480, count(r.minutes)), wins: Math.min(48, count(r.wins)), losses: Math.min(48, count(r.losses)),
    coins: Math.min(2000, count(r.coins)), scrap: Math.min(500, count(r.scrap)), boxes: Math.min(2, count(r.boxes)),
    ratingBefore: clampRating(count(r.ratingBefore, 1000)), ratingAfter: clampRating(count(r.ratingAfter, 1000)),
    tierBefore: tier(r.tierBefore), tierAfter: tier(r.tierAfter),
    rivals: Array.isArray(r.rivals) ? r.rivals.map(cleanNickname).filter((n): n is string => !!n).slice(0, 3) : [],
    ...(r.settled === true ? { settled: true } : {}),
  };
}

export const levelOf = (s: SaveData, id: PartId | null): number => (id && s.levels[id]) || 1;

export const playerLoadout = (s: SaveData): Loadout => ({
  base: s.base, weapon1: s.weapon1, weapon2: s.weapon2, aura: s.aura, wall: s.wall,
  levels: { base: levelOf(s, s.base), weapon1: levelOf(s, s.weapon1), weapon2: levelOf(s, s.weapon2), aura: levelOf(s, s.aura), wall: levelOf(s, s.wall) },
  hpScale: 1, dmgScale: 1,
});

/** the first opponent's max hp, as a share of the champion's usual value, until the first win */
export const FIRST_FIGHT_HP = 0.7;

/** no campaign win yet: the fight that has to be won, and its box opened, inside the first 30 s */
export const isFirstFight = (s: SaveData): boolean => s.wins === 0 && s.stage === 1;

/** the champion of the chosen stage as it is fought right now */
export function campaignFoe(s: SaveData): Loadout {
  const l = champion(s.stage).loadout;
  return isFirstFight(s) ? { ...l, hpScale: l.hpScale * FIRST_FIGHT_HP } : l;
}

/** best of five */
export const ROUNDS_TO_WIN = 3;

/** a match the player's presets are sent into, in lineup order */
const lineupMatch = (s: SaveData, foes: Loadout[], seed: number, roundsToWin: number): MatchState =>
  setRoundLineup(createMatch(playerLoadout(s), foes[0], seed, roundsToWin), presetLoadouts(s), [...s.lineup], foes);

/** ranked and daily ghost matches: always best of five */
export const ghostMatch = (s: SaveData, foe: Ghost, seed: number): MatchState => lineupMatch(s, ghostLineup(foe), seed, ROUNDS_TO_WIN);

/** a champion match; the first one is a single round whatever the test switch says */
export const campaignMatch = (s: SaveData, seed: number): MatchState =>
  lineupMatch(s, [campaignFoe(s)], seed, isFirstFight(s) || s.quick ? 1 : ROUNDS_TO_WIN);

/** the slot a part goes into when none is named */
export const slotFor = (id: PartId, preferred?: SlotId): SlotId => {
  const c = categoryOf(id);
  if (c === 'weapon') return preferred === 'weapon2' ? 'weapon2' : 'weapon1';
  return c;
};

/** puts an owned part into a slot; returns false if it is not owned */
export function equip(s: SaveData, id: PartId, preferred?: SlotId): boolean {
  if (!s.owned.includes(id)) return false;
  const slot = slotFor(id, preferred);
  if (slot === 'base') s.base = id as BaseId;
  else if (slot === 'weapon1') s.weapon1 = id as WeaponId;
  else if (slot === 'weapon2') s.weapon2 = id as WeaponId;
  else if (slot === 'aura') s.aura = id as AuraId;
  else s.wall = id as WallId;
  syncActive(s);
  return true;
}

/** empties an optional slot; base and weapon1 always hold a part */
export function unequip(s: SaveData, slot: SlotId): boolean {
  if (slot === 'base' || slot === 'weapon1' || !s[slot]) return false;
  s[slot] = null;
  syncActive(s);
  return true;
}

export interface BoxResult { id: PartId; duplicate: boolean; scrap: number }

export const canOpenBox = (s: SaveData): boolean => (!s.firstBox && s.wins > 0) || s.coins >= BOX_COST;

/** the first box is free after the first win and holds the shards wall part, so round 2 shows it off */
export function openBox(s: SaveData, free = false): BoxResult | null {
  const starter = !s.firstBox && s.wins > 0;
  if (!starter && !free) {
    if (s.coins < BOX_COST) return null;
    s.coins -= BOX_COST;
  }
  const r = makeRng((s.seed + Math.imul(s.boxesOpened + 1, 2654435761)) >>> 0);
  s.boxesOpened++;
  let id: PartId;
  if (starter && !s.owned.includes('shards')) {
    id = 'shards';
  } else {
    const missing = ALL_IDS.filter((p) => !s.owned.includes(p));
    // leans strongly toward new parts while any are left
    id = missing.length && next(r) < 0.85 ? missing[int(r, missing.length)] : ALL_IDS[int(r, ALL_IDS.length)];
  }
  if (starter) s.firstBox = true;
  if (s.owned.includes(id)) {
    s.scrap += DUPLICATE_SCRAP;
    return { id, duplicate: true, scrap: DUPLICATE_SCRAP };
  }
  s.owned.push(id);
  return { id, duplicate: false, scrap: 0 };
}

export const upgradeCost = (level: number): { scrap: number; coins: number } => ({ scrap: level * 10, coins: level * 120 });

export function upgrade(s: SaveData, id: PartId, pay: 'scrap' | 'coins'): boolean {
  const lv = levelOf(s, id);
  if (!s.owned.includes(id) || lv >= MAX_LEVEL) return false;
  const cost = upgradeCost(lv)[pay];
  if (s[pay] < cost) return false;
  s[pay] -= cost;
  s.levels[id] = lv + 1;
  return true;
}

/** extra coins on reaching this many champion or ranked wins in a row */
export const WIN_STREAK_BONUS: Readonly<Record<number, number>> = { 3: 20, 5: 40 };
export const winStreakBonus = (wins: number): number => WIN_STREAK_BONUS[wins] ?? 0;

/** `count`: wins in a row after this match; `bonus`: coins already paid for it, on top of the match coins */
export interface WinStreak { count: number; bonus: number }

/** the daily ghost does not come through here: it neither extends nor breaks the streak */
function trackWinStreak(s: SaveData, won: boolean): WinStreak {
  s.winStreak = won ? s.winStreak + 1 : 0;
  const bonus = winStreakBonus(s.winStreak);
  s.coins += bonus;
  return { count: s.winStreak, bonus };
}

export interface Reward { coins: number; unlockedStage: number | null; streak: WinStreak }

export function applyMatchResult(s: SaveData, stage: number, won: boolean, sparks = 0, aura: AuraId | null = s.aura): Reward {
  const base = won ? 60 + stage * 15 : 15;
  const coins = Math.round(base * (aura === 'gold' ? 1.5 : 1)) + Math.min(SPARK_CAP, Math.max(0, Math.floor(sparks)));
  s.coins += coins;
  const streak = trackWinStreak(s, won);
  if (!won) {
    s.losses++;
    return { coins, unlockedStage: null, streak };
  }
  s.wins++;
  let unlockedStage: number | null = null;
  if (stage === s.unlocked && s.unlocked < CHAMPIONS.length) {
    unlockedStage = ++s.unlocked;
    s.stage = unlockedStage;
  }
  return { coins, unlockedStage, streak };
}

export interface PvpReward { coins: number; delta: number; tierBefore: TierId; tierAfter: TierId; streak: WinStreak }

/** a played ghost match: ranking and coins, the champion ladder is untouched */
export function applyPvpResult(s: SaveData, foe: Ghost, won: boolean, sparks = 0, aura: AuraId | null = s.aura): PvpReward {
  const before = s.pvp;
  s.pvp = applyBattle(before, foe.rating, won);
  const base = won ? 60 + tierIndex(before.tier) * 10 : 15;
  const coins = Math.round(base * (aura === 'gold' ? 1.5 : 1)) + Math.min(SPARK_CAP, Math.max(0, Math.floor(sparks)));
  s.coins += coins;
  trackPeak(s);
  return { coins, delta: s.pvp.rating - before.rating, tierBefore: before.tier, tierAfter: s.pvp.tier, streak: trackWinStreak(s, won) };
}

/**
 * The equipped ball defended against ghosts while away: one real simulated round per 10 minutes,
 * 30 min minimum, capped at 8 h. Seeded by the save, so the same input gives the same report.
 * The save is not changed here; claimOffline applies it.
 */
export function computeOffline(s: SaveData, now: number, pool: readonly Ghost[] = SEED_GHOSTS): OfflineReport | null {
  const sim = offlineSim(s, now, pool);
  let step = sim.next();
  while (!step.done) step = sim.next();
  return step.value;
}

/**
 * computeOffline one battle at a time, so the browser can breathe in between.
 * Passing true to next() ends early: the report then covers the battles played so far.
 */
export function* offlineSim(s: SaveData, now: number, pool: readonly Ghost[] = SEED_GHOSTS): Generator<void, OfflineReport | null, boolean | undefined> {
  if (s.pending) return s.pending;
  const away = now - s.lastSeen;
  if (!s.onboarded || s.lastSeen <= 0 || !(away >= OFFLINE_MIN_MS)) return null;
  const ms = Math.min(away, OFFLINE_CAP_MS);
  const battles = Math.floor(ms / OFFLINE_BATTLE_MS);
  const r = makeRng((s.seed ^ Math.floor(s.lastSeen / 1000)) >>> 0);
  const mine = playerLoadout(s);
  const met = new Map<string, number>();
  // taken up front: the player may fight while the report is still being worked out
  const start = s.pvp;
  let rank = start;
  let wins = 0, played = 0;
  for (let i = 0; i < battles; i++) {
    const foe = pickGhost(pool, rank.rating, rank.tier, r);
    const won = runMatch(createMatch(mine, ghostLoadout(foe), int(r, 4294967295))).winner === 0;
    if (won) wins++;
    rank = applyBattle(rank, foe.rating, won, K_DEFENSE);
    met.set(foe.nickname, (met.get(foe.nickname) ?? 0) + 1);
    played++;
    if (yield) break;
  }
  const losses = played - wins;
  const swing = Math.max(-DEFENSE_SWING_CAP, Math.min(DEFENSE_SWING_CAP, rank.rating - start.rating));
  const ratingAfter = clampRating(start.rating + swing);
  const bonus = tierDef(start.tier).bonus;
  return {
    minutes: Math.floor(ms / 60000), wins, losses,
    coins: Math.round((wins * 6 + losses * 2) * bonus),
    scrap: Math.round(wins * 0.5 * bonus),
    boxes: Math.floor(ms / (4 * 60 * 60 * 1000)),
    ratingBefore: start.rating, ratingAfter,
    tierBefore: start.tier,
    tierAfter: resolveTier(start.tier, { rating: ratingAfter, wins: start.wins + wins, losses: start.losses + losses }),
    rivals: [...met].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([name]) => name),
  };
}

export function claimOffline(s: SaveData, rep: OfflineReport, now: number, double = false): BoxResult[] {
  const times = double ? 2 : 1;
  s.coins += rep.coins * times;
  s.scrap += rep.scrap * times;
  if (!rep.settled) {
    applyReportRank(s, rep);
    trackPeak(s);
  }
  const boxes: BoxResult[] = [];
  for (let i = 0; i < rep.boxes * times; i++) {
    const b = openBox(s, true);
    if (b) boxes.push(b);
  }
  s.pending = null;
  s.lastSeen = now;
  return boxes;
}
