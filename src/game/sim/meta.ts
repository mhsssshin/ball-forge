/** coins, part boxes, scrap upgrades, stage unlocks and the offline defence arena. Time is always passed in. */
import { ALL_IDS, AURA_IDS, BASE_IDS, CHAMPIONS, MAX_LEVEL, WALL_IDS, WEAPON_IDS, categoryOf, champion } from './data';
import { int, makeRng, next } from './rng';
import type { AuraId, BaseId, Loadout, PartId, SaveData, SlotId, WallId, WeaponId } from './types';

export const BOX_COST = 40;
export const DUPLICATE_SCRAP = 12;
export const OFFLINE_MIN_MS = 30 * 60 * 1000;
export const OFFLINE_CAP_MS = 8 * 60 * 60 * 1000;
export const OFFLINE_BATTLE_MS = 10 * 60 * 1000;
/** most coins the gold wall can add to one match */
export const SPARK_CAP = 40;

/** owned from the start, so every slot can be tried at once */
export const STARTER_PARTS: PartId[] = [...BASE_IDS, 'blade', 'spike', 'turret', 'shield', 'regen'];

export function defaultSave(now = 0): SaveData {
  return {
    v: 2, coins: 0, scrap: 0, base: 'heavy', weapon1: 'blade', weapon2: 'spike', aura: 'shield', wall: null,
    owned: [...STARTER_PARTS], levels: {}, unlocked: 1, stage: 1, wins: 0, losses: 0,
    onboarded: false, firstBox: false, boxesOpened: 0, seed: (now % 4294967291) >>> 0 || 1,
    muted: false, quick: true, lastSeen: now,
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
  return {
    v: 2,
    coins: num(r.coins, 0), scrap: num(r.scrap, 0),
    base: has<BaseId>(BASE_IDS, r.base) ? r.base : d.base,
    weapon1, weapon2, aura,
    wall: mine<WallId>(WALL_IDS, old ? r.gimmick : r.wall),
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
  base: s.base, weapon1: s.weapon1, weapon2: s.weapon2, aura: s.aura, wall: s.wall,
  levels: { base: levelOf(s, s.base), weapon1: levelOf(s, s.weapon1), weapon2: levelOf(s, s.weapon2), aura: levelOf(s, s.aura), wall: levelOf(s, s.wall) },
  hpScale: 1, dmgScale: 1,
});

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
  return true;
}

/** empties an optional slot; base and weapon1 always hold a part */
export function unequip(s: SaveData, slot: SlotId): boolean {
  if (slot === 'base' || slot === 'weapon1' || !s[slot]) return false;
  s[slot] = null;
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

export interface Reward { coins: number; unlockedStage: number | null }

export function applyMatchResult(s: SaveData, stage: number, won: boolean, sparks = 0): Reward {
  const base = won ? 60 + stage * 15 : 15;
  const coins = Math.round(base * (s.aura === 'gold' ? 1.5 : 1)) + Math.min(SPARK_CAP, Math.max(0, Math.floor(sparks)));
  s.coins += coins;
  if (!won) {
    s.losses++;
    return { coins, unlockedStage: null };
  }
  s.wins++;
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
  const power = l.levels.base + l.levels.weapon1 + (l.weapon2 ? l.levels.weapon2 : 0) + (l.aura ? l.levels.aura : 0) + (l.wall ? l.levels.wall : 0);
  const rate = Math.min(0.85, Math.max(0.25, 0.52 + 0.022 * power - 0.02 * champion(s.unlocked).stage));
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
