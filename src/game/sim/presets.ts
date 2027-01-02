/**
 * Loadout presets. A preset stores part ids only; levels stay global in `save.levels`.
 * The equipped fields of the save (base, weapon1, ...) mirror the active preset and are the copy that
 * counts while it is active, so code that edits them keeps working. Pure, no I/O.
 */
import { AURA_IDS, BASE_IDS, WALL_IDS, WEAPON_IDS } from './data';
import { stripInvisible } from './ghost';
import type { AuraId, BaseId, Loadout, PartId, Preset, PresetParts, SaveData, WallId, WeaponId } from './types';

export const PRESET_MAX = 5;
export const PRESET_NAME_MAX = 12;
export const MAIN_NAME = 'MAIN';

/** matched against the name in lower case with everything but letters removed; the escapes are Korean words */
const BANNED = [
  'fuck', 'shit', 'bitch', 'cunt', 'nigger', 'nigga', 'faggot', 'asshole', 'pussy', 'porn', 'nazi', 'hitler', 'rapist', 'retard',
  '\uc528\ubc1c', '\uc2dc\ubc1c', '\ubcd1\uc2e0', '\uac1c\uc0c8\ub07c', '\uc886', '\uc9c0\ub784', '\uc139\uc2a4',
];

/** 1..12 characters without control, bidi or zero-width ones and without a banned word; null otherwise */
export function cleanPresetName(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const s = Array.from(stripInvisible(v)).slice(0, PRESET_NAME_MAX).join('').trim();
  const bare = s.toLowerCase().replace(/[^\p{L}]/gu, '');
  return s && !BANNED.some((w) => bare.includes(w)) ? s : null;
}

const partsOf = (p: PresetParts): PresetParts => ({ base: p.base, weapon1: p.weapon1, weapon2: p.weapon2, aura: p.aura, wall: p.wall });

/** what preset `i` holds right now */
export const presetParts = (s: SaveData, i: number): PresetParts => partsOf(i === s.activePreset || !s.presets[i] ? s : s.presets[i]);

/** writes the equipped fields back into the active preset */
export function syncActive(s: SaveData): void {
  const p = s.presets[s.activePreset];
  if (p) Object.assign(p, partsOf(s));
}

export function presetLoadout(s: SaveData, i: number): Loadout {
  const p = presetParts(s, i);
  const lv = (id: PartId | null): number => (id && s.levels[id]) || 1;
  return { ...p, levels: { base: lv(p.base), weapon1: lv(p.weapon1), weapon2: lv(p.weapon2), aura: lv(p.aura), wall: lv(p.wall) }, hpScale: 1, dmgScale: 1 };
}

/** every preset as a fighter, indexed like `save.presets` */
export const presetLoadouts = (s: SaveData): Loadout[] => s.presets.map((_, i) => presetLoadout(s, i));

/** makes preset `i` the one being edited and equipped */
export function selectPreset(s: SaveData, i: number): boolean {
  if (!s.presets[i] || i === s.activePreset) return false;
  syncActive(s);
  s.activePreset = i;
  Object.assign(s, partsOf(s.presets[i]));
  return true;
}

const freeId = (list: Preset[]): string => {
  let n = 1;
  while (list.some((p) => p.id === `p${n}`)) n++;
  return `p${n}`;
};

/** the build of a preset made from nothing: starter parts only, which every save owns */
export const NEW_PRESET: PresetParts = { base: 'heavy', weapon1: 'blade', weapon2: null, aura: null, wall: null };

/** adds a copy of the equipped build (or the bare starter one), last in the lineup, and selects it */
export function addPreset(s: SaveData, copy = true): boolean {
  if (s.presets.length >= PRESET_MAX) return false;
  syncActive(s);
  const id = freeId(s.presets);
  s.presets.push({ id, name: `SET ${id.slice(1)}`, ...partsOf(copy ? s : NEW_PRESET) });
  s.lineup.push(s.presets.length - 1);
  return selectPreset(s, s.presets.length - 1);
}

export function renamePreset(s: SaveData, i: number, name: string): boolean {
  const clean = cleanPresetName(name);
  if (!clean || !s.presets[i]) return false;
  s.presets[i].name = clean;
  return true;
}

/** removes a preset; the last one stays. The active preset and the lineup keep pointing at the same builds. */
export function deletePreset(s: SaveData, i: number): boolean {
  if (s.presets.length <= 1 || !s.presets[i]) return false;
  syncActive(s);
  const gone = i === s.activePreset;
  // ids are reused: a later preset must not inherit this one's horde record
  delete s.horde.best[s.presets[i].id];
  s.presets.splice(i, 1);
  s.lineup = s.lineup.filter((x) => x !== i).map((x) => (x > i ? x - 1 : x));
  if (i < s.activePreset) s.activePreset--;
  else if (gone) {
    s.activePreset = Math.min(i, s.presets.length - 1);
    Object.assign(s, partsOf(s.presets[s.activePreset]));
  }
  return true;
}

/** trades the places of two presets in the order they are sent out */
export function swapLineup(s: SaveData, a: number, b: number): boolean {
  const i = s.lineup.indexOf(a), k = s.lineup.indexOf(b);
  if (i < 0 || k < 0 || i === k) return false;
  s.lineup[i] = b;
  s.lineup[k] = a;
  return true;
}

/**
 * Presets out of storage, into a save whose equipped fields are already checked. Unowned or unknown parts
 * are dropped, as are broken entries and repeated ids; indices follow their builds. A save without presets
 * becomes a one-preset save holding what is equipped.
 */
export function sanitizePresets(s: SaveData, raw: Record<string, unknown>, owned: ReadonlySet<PartId>): void {
  const mine = <T extends PartId>(list: readonly T[], v: unknown): T | null => (list.includes(v as T) && owned.has(v as T) ? (v as T) : null);
  const list: Preset[] = [];
  /** index in storage -> index kept */
  const moved = new Map<number, number>();
  const ids = new Set<string>();
  (Array.isArray(raw.presets) ? raw.presets : []).forEach((x: unknown, i: number) => {
    if (!x || typeof x !== 'object' || list.length >= PRESET_MAX) return;
    const p = x as Record<string, unknown>;
    if (typeof p.id !== 'string' || !p.id || p.id.length > 16 || ids.has(p.id)) return;
    ids.add(p.id);
    moved.set(i, list.length);
    list.push({
      id: p.id,
      name: cleanPresetName(p.name) ?? (list.length ? `SET ${list.length + 1}` : MAIN_NAME),
      base: mine<BaseId>(BASE_IDS, p.base) ?? NEW_PRESET.base,
      weapon1: mine<WeaponId>(WEAPON_IDS, p.weapon1) ?? NEW_PRESET.weapon1,
      weapon2: mine<WeaponId>(WEAPON_IDS, p.weapon2),
      aura: mine<AuraId>(AURA_IDS, p.aura),
      wall: mine<WallId>(WALL_IDS, p.wall),
    });
  });
  if (!list.length) list.push({ id: 'p1', name: MAIN_NAME, ...partsOf(s) });
  s.presets = list;
  const active = moved.get(raw.activePreset as number);
  s.activePreset = active ?? 0;
  // the equipped fields win for the active preset; if that preset was lost, they are loaded from the new one
  if (active === undefined && moved.size) Object.assign(s, partsOf(list[0]));
  else syncActive(s);
  const order: number[] = [];
  for (const x of Array.isArray(raw.lineup) ? raw.lineup : []) {
    const i = moved.get(x as number);
    if (i !== undefined && !order.includes(i)) order.push(i);
  }
  for (let i = 0; i < list.length; i++) if (!order.includes(i)) order.push(i);
  s.lineup = order;
}
