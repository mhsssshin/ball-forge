/** coins, part boxes, scrap upgrades, stage unlocks and the offline defence arena. Time is always passed in. */
import { BASE_IDS, CHAMPIONS, GIMMICK_IDS, MAX_LEVEL, WEAPON_IDS, champion } from './data';
import { int, makeRng, next } from './rng';
import type { BaseId, GimmickId, Loadout, PartId, SaveData, WeaponId } from './types';

export const BOX_COST = 100;
export const DUPLICATE_SCRAP = 12;
export const OFFLINE_MIN_MS = 30 * 60 * 1000;
export const OFFLINE_CAP_MS = 8 * 60 * 60 * 1000;
export const OFFLINE_BATTLE_MS = 10 * 60 * 1000;

export function defaultSave(now = 0): SaveData {
  return {
    v: 1, coins: 0, scrap: 0, base: 'heavy', weapon: 'blade', gimmick: null,
    owned: [...BASE_IDS, 'blade'], levels: {}, unlocked: 1, stage: 1, wins: 0, losses: 0,
    onboarded: false, firstBox: false, boxesOpened: 0, seed: (now % 4294967291) >>> 0 || 1,
    muted: false, quick: true, lastSeen: now,
  };
}

const has = <T>(list: T[], v: unknown): v is T => list.includes(v as T);

/** turns anything read from storage into a valid save */
export function sanitizeSave(raw: unknown, now = 0): SaveData {
  const d = defaultSave(now);
  if (!raw || typeof raw !== 'object') return d;
  const r = raw as Record<string, unknown>;
  const num = (v: unknown, def: number, lo = 0, hi = Number.MAX_SAFE_INTEGER): number =>
    typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.floor(v))) : def;
  const all: PartId[] = [...BASE_IDS, ...WEAPON_IDS, ...GIMMICK_IDS];
  const owned = new Set<PartId>(d.owned);
  if (Array.isArray(r.owned)) for (const id of r.owned) if (has(all, id)) owned.add(id);
  const levels: SaveData['levels'] = {};
  if (r.levels && typeof r.levels === 'object') {
    for (const [id, lv] of Object.entries(r.levels)) if (has(all, id)) levels[id] = num(lv, 1, 1, MAX_LEVEL);
  }
  const unlocked = num(r.unlocked, 1, 1, CHAMPIONS.length);
  return {
    v: 1,
    coins: num(r.coins, 0), scrap: num(r.scrap, 0),
    base: has<BaseId>(BASE_IDS, r.base) ? r.base : d.base,
    weapon: has<WeaponId>(WEAPON_IDS, r.weapon) && owned.has(r.weapon) ? r.weapon : d.weapon,
    gimmick: has<GimmickId>(GIMMICK_IDS, r.gimmick) && owned.has(r.gimmick) ? r.gimmick : null,
    owned: [...owned], levels, unlocked,
    stage: num(r.stage, unlocked, 1, unlocked),
    wins: num(r.wins, 0), losses: num(r.losses, 0),
    onboarded: r.onboarded === true, firstBox: r.firstBox === true,
    boxesOpened: num(r.boxesOpened, 0), seed: num(r.seed, d.seed, 1, 4294967295),
    muted: r.muted === true, quick: r.quick !== false,
    lastSeen: num(r.lastSeen, now),
  };
}

export const levelOf = (s: SaveData, id: PartId | null): number => (id && s.levels[id]) || 1;

export const playerLoadout = (s: SaveData): Loadout => ({
  base: s.base, weapon: s.weapon, gimmick: s.gimmick,
  levels: { base: levelOf(s, s.base), weapon: levelOf(s, s.weapon), gimmick: levelOf(s, s.gimmick) },
  hpScale: 1, dmgScale: 1,
});

export function equip(s: SaveData, id: PartId): boolean {
  if (!s.owned.includes(id)) return false;
  if (has<BaseId>(BASE_IDS, id)) s.base = id;
  else if (has<WeaponId>(WEAPON_IDS, id)) s.weapon = id;
  else s.gimmick = s.gimmick === id ? null : (id as GimmickId);
  return true;
}

export interface BoxResult { id: PartId; duplicate: boolean; scrap: number }

export const canOpenBox = (s: SaveData): boolean => (!s.firstBox && s.wins > 0) || s.coins >= BOX_COST;

/** the first box is free after the first win and always holds the shards gimmick, so round 2 shows it off */
export function openBox(s: SaveData, free = false): BoxResult | null {
  const starter = !s.firstBox && s.wins > 0;
  if (!starter && !free) {
    if (s.coins < BOX_COST) return null;
    s.coins -= BOX_COST;
  }
  const r = makeRng((s.seed + Math.imul(s.boxesOpened + 1, 2654435761)) >>> 0);
  s.boxesOpened++;
  let id: PartId;
  if (starter) {
    s.firstBox = true;
    id = 'shards';
  } else {
    const all: PartId[] = [...BASE_IDS, ...WEAPON_IDS, ...GIMMICK_IDS];
    const missing = all.filter((p) => !s.owned.includes(p));
    // leans toward new parts while any are left
    id = missing.length && next(r) < 0.7 ? missing[int(r, missing.length)] : all[int(r, all.length)];
  }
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

export interface Reward { coins: number; unlockedStage: number | null }

export function applyMatchResult(s: SaveData, stage: number, won: boolean): Reward {
  if (!won) {
    s.losses++;
    s.coins += 15;
    return { coins: 15, unlockedStage: null };
  }
  s.wins++;
  const coins = 60 + stage * 15;
  s.coins += coins;
  let unlockedStage: number | null = null;
  if (stage === s.unlocked && s.unlocked < CHAMPIONS.length) {
    unlockedStage = ++s.unlocked;
    s.stage = unlockedStage;
  }
  return { coins, unlockedStage };
}

export interface OfflineReport { minutes: number; wins: number; losses: number; coins: number; boxes: number }

/** the equipped ball defended the arena while away: 30 min minimum, capped at 8 h */
export function computeOffline(s: SaveData, now: number): OfflineReport | null {
  const away = now - s.lastSeen;
  if (!s.onboarded || s.lastSeen <= 0 || !(away >= OFFLINE_MIN_MS)) return null;
  const ms = Math.min(away, OFFLINE_CAP_MS);
  const battles = Math.floor(ms / OFFLINE_BATTLE_MS);
  const l = playerLoadout(s);
  const power = l.levels.base + l.levels.weapon + (l.gimmick ? l.levels.gimmick + 1 : 0);
  const rate = Math.min(0.85, Math.max(0.25, 0.55 + 0.035 * power - 0.02 * champion(s.unlocked).stage));
  const r = makeRng((s.seed ^ Math.floor(s.lastSeen / 1000)) >>> 0);
  let wins = 0;
  for (let i = 0; i < battles; i++) if (next(r) < rate) wins++;
  return {
    minutes: Math.floor(ms / 60000), wins, losses: battles - wins,
    coins: wins * 6 + (battles - wins) * 2,
    boxes: Math.floor(ms / (4 * 60 * 60 * 1000)),
  };
}

export function claimOffline(s: SaveData, rep: OfflineReport, now: number, double = false): BoxResult[] {
  s.coins += rep.coins * (double ? 2 : 1);
  const boxes: BoxResult[] = [];
  for (let i = 0; i < rep.boxes * (double ? 2 : 1); i++) {
    const b = openBox(s, true);
    if (b) boxes.push(b);
  }
  s.lastSeen = now;
  return boxes;
}
