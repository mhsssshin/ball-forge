/** ghost builds: validation, the built-in pool and weighted matchmaking. No I/O. */
import { AURA_IDS, BASE_IDS, MAX_LEVEL, WALL_IDS, WEAPON_IDS } from './data';
import { next, type Rng } from './rng';
import { TIERS, clampRating, resolveTier, tierIndex, type TierId } from './rank';
import type { AuraId, BaseId, Loadout, SlotId, WallId, WeaponId } from './types';

export interface GhostBuild {
  base: BaseId;
  weapon1: WeaponId;
  weapon2: WeaponId | null;
  aura: AuraId | null;
  wall: WallId | null;
  levels: Record<SlotId, number>;
}

export interface Ghost {
  playerId: string;
  nickname: string;
  /** the main build, also the first of the lineup */
  build: GhostBuild;
  /** the builds sent out over a match, in order; without it the ghost only has `build` */
  lineup?: GhostBuild[];
  rating: number;
  wins: number;
  losses: number;
  tier: TierId;
  source: 'seed' | 'online';
}

export const NICK_MAX = 16;
export const LINEUP_MAX = 5;

/** drops control, bidi and zero-width characters and folds runs of space into one */
export const stripInvisible = (v: string): string => v.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069\ufeff]/g, '').replace(/\s+/g, ' ').trim();

/** strips control, bidi and zero-width characters; null when fewer than 2 characters remain */
export function cleanNickname(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const chars = Array.from(stripInvisible(v)).slice(0, NICK_MAX);
  const s = chars.join('').trim();
  return Array.from(s).length >= 2 ? s : null;
}

const pick = <T extends string>(list: readonly T[], v: unknown): T | null => (list.includes(v as T) ? (v as T) : null);
const whole = (v: unknown, def: number, lo: number, hi: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.floor(v))) : def);

/** anything from the network or storage: base and weapon1 are required, other unknown parts are dropped */
export function sanitizeBuild(raw: unknown): GhostBuild | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const base = pick<BaseId>(BASE_IDS, r.base), weapon1 = pick<WeaponId>(WEAPON_IDS, r.weapon1);
  if (!base || !weapon1) return null;
  const lv = (r.levels && typeof r.levels === 'object' ? r.levels : {}) as Record<string, unknown>;
  const level = (slot: SlotId): number => whole(lv[slot], 1, 1, MAX_LEVEL);
  return {
    base, weapon1,
    weapon2: pick<WeaponId>(WEAPON_IDS, r.weapon2),
    aura: pick<AuraId>(AURA_IDS, r.aura),
    wall: pick<WallId>(WALL_IDS, r.wall),
    levels: { base: level('base'), weapon1: level('weapon1'), weapon2: level('weapon2'), aura: level('aura'), wall: level('wall') },
  };
}

/** one table row; the tier is recomputed rather than trusted */
export function sanitizeGhost(raw: unknown): Ghost | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  // a row is either one build (older clients) or { lineup: [...] }
  const raws = r.build_json && typeof r.build_json === 'object' ? (r.build_json as Record<string, unknown>).lineup : undefined;
  const lineup = (Array.isArray(raws) ? raws : [r.build_json]).slice(0, LINEUP_MAX).map(sanitizeBuild).filter((b): b is GhostBuild => !!b);
  const build = lineup[0];
  const nickname = cleanNickname(r.nickname);
  const playerId = typeof r.player_id === 'string' && r.player_id.length <= 64 ? r.player_id : '';
  if (!build || !nickname || !playerId) return null;
  const rating = clampRating(whole(r.rating, 1000, 0, 100000));
  const wins = whole(r.wins, 0, 0, 1_000_000), losses = whole(r.losses, 0, 0, 1_000_000);
  const held = TIERS[tierIndex(r.tier)].id;
  return { playerId, nickname, build, lineup, rating, wins, losses, tier: resolveTier(held, { rating, wins, losses }), source: 'online' };
}

const buildLoadout = (b: GhostBuild): Loadout => ({ ...b, levels: { ...b.levels }, hpScale: 1, dmgScale: 1 });
export const ghostLoadout = (g: Ghost): Loadout => buildLoadout(g.build);
/** what the ghost sends out over a match */
export const ghostLineup = (g: Ghost): Loadout[] => (g.lineup?.length ? g.lineup : [g.build]).map(buildLoadout);

type Row = [string, BaseId, WeaponId, WeaponId | null, AuraId | null, WallId | null, number, number, number, number];

/** name, base, weapon1, weapon2, body, wall, level, rating, wins, losses */
const SEEDS: Row[] = [
  ['RustyPebble21', 'glass', 'spike', null, null, null, 1, 880, 0, 4],
  ['SleepyAnvil7', 'iron', 'dagger', null, 'regen', null, 1, 920, 1, 5],
  ['TinyTongs33', 'speed', 'saw', null, null, 'web', 1, 960, 1, 3],
  ['CoalMuncher', 'heavy', 'turret', null, 'shield', null, 1, 990, 2, 3],
  ['CopperKid58', 'vamp', 'blade', 'dagger', null, 'shards', 1, 1010, 2, 2],
  ['BellowsBoy', 'glass', 'shuriken', null, 'booster', 'healbounce', 1, 1040, 3, 3],
  ['NailBiter12', 'speed', 'spike', 'boomerang', 'shadow', null, 1, 1060, 4, 4],
  ['SootyCat', 'iron', 'axe', null, 'thorns', 'shockwave', 1, 1085, 4, 3],
  ['SteelMango', 'heavy', 'lance', 'blade', 'shield', 'charge', 1, 1110, 5, 4],
  ['ZapNoodle9', 'speed', 'shock', 'dagger', 'coil', 'lightning', 1, 1135, 6, 5],
  ['FrostyRivet', 'iron', 'frostorb', 'hammer', 'icemantle', 'frostwall', 2, 1160, 7, 5],
  ['EmberJack', 'glass', 'fireball', null, 'flamecloak', 'firetrail', 2, 1190, 7, 6],
  ['MossyHook44', 'vamp', 'harpoon', 'saw', 'toxic', 'venom', 1, 1215, 7, 4],
  ['PocketBoom', 'heavy', 'bomb', 'turret', 'reactive', 'bombwall', 2, 1270, 9, 7],
  ['QuartzFox', 'glass', 'laser', 'chakram', 'mirror', 'shards', 2, 1290, 10, 8],
  ['IronBadger77', 'iron', 'hammer', 'drill', 'stone', 'shieldbounce', 2, 1315, 11, 8],
  ['SparkWitch', 'speed', 'plasma', 'shuriken', 'resonance', 'turretwall', 2, 1340, 12, 9],
  ['ScytheSnail', 'vamp', 'scythe', 'spike', 'vampaura', 'healbounce', 2, 1360, 13, 9],
  ['MagnetMole', 'heavy', 'saw', 'boomerang', 'magnet', 'magnetwall', 2, 1385, 14, 10],
  ['AzureSmith', 'speed', 'drill', 'blade', 'chargering', 'bounceboost', 3, 1420, 18, 13],
  ['GravelQueen', 'iron', 'axe', 'laser', 'gravity', 'gravitywell', 3, 1455, 20, 15],
  ['NovaRivet8', 'glass', 'plasma', 'fireball', 'berserk', 'meteors', 3, 1490, 23, 17],
  ['GildedOtter', 'vamp', 'lance', 'chakram', 'gold', 'goldwall', 3, 1520, 24, 18],
  ['CometHammer', 'heavy', 'hammer', 'plasma', 'shield', 'meteors', 4, 1570, 31, 21],
  ['PrismDuelist', 'glass', 'laser', 'scythe', 'mirror', 'lasersweep', 4, 1615, 34, 22],
  ['ThunderKiln', 'iron', 'shock', 'bomb', 'reactive', 'lightning', 4, 1660, 38, 25],
  ['MoltenCrown', 'heavy', 'axe', 'fireball', 'sanctuary', 'firetrail', 4, 1720, 48, 29],
  ['VoidTinker', 'vamp', 'scythe', 'plasma', 'resonance', 'gravitywell', 5, 1765, 53, 30],
  ['StarforgeZed', 'speed', 'boomerang', 'drill', 'booster', 'split', 5, 1800, 58, 33],
  ['OldMasterOrb', 'iron', 'harpoon', 'blade', 'sanctuary', 'shockwave', 5, 1850, 66, 36],
];

const seedBuild = ([, base, weapon1, weapon2, aura, wall, lv]: Row): GhostBuild => ({ base, weapon1, weapon2, aura, wall, levels: { base: lv, weapon1: lv, weapon2: lv, aura: lv, wall: lv } });

/**
 * A second and third build: ball and first weapon of a neighbour by rating, its other parts only for the
 * slots this ghost already fills, at this ghost's level, so the lineup stays about as strong.
 */
function variant(main: GhostBuild, other: GhostBuild): GhostBuild {
  return {
    base: other.base, weapon1: other.weapon1,
    weapon2: main.weapon2 && (other.weapon2 ?? main.weapon2),
    aura: main.aura && (other.aura ?? main.aura),
    wall: main.wall && (other.wall ?? main.wall),
    levels: { ...main.levels },
  };
}

export const SEED_GHOSTS: readonly Ghost[] = SEEDS.map((row, i) => {
  const [nickname, , , , , , , rating, wins, losses] = row;
  const build = seedBuild(row);
  // the two nearest rows: one each side, both on one side at the ends of the list
  const near = i === 0 ? [1, 2] : i === SEEDS.length - 1 ? [i - 1, i - 2] : [i - 1, i + 1];
  return {
    playerId: `seed-${i + 1}`,
    nickname,
    build,
    lineup: [build, ...near.map((k) => variant(build, seedBuild(SEEDS[k])))],
    rating, wins, losses,
    tier: resolveTier('bronze', { rating, wins, losses }),
    source: 'seed' as const,
  };
});

/** online ghosts first, padded with the built-in ones, without the player's own row */
export function mergePool(online: readonly Ghost[], selfId = ''): Ghost[] {
  const seen = new Set([selfId]);
  const out: Ghost[] = [];
  for (const g of [...online, ...SEED_GHOSTS]) {
    if (seen.has(g.playerId)) continue;
    seen.add(g.playerId);
    out.push(g);
  }
  return out;
}

/** how likely a ghost is to be matched: close rating first, same tier favoured */
export const matchWeight = (g: Ghost, rating: number, tier: TierId): number =>
  (1 / (1 + ((g.rating - rating) / 90) ** 2) ** 1.5) * (g.tier === tier ? 1.5 : 1) + 0.002;

export function pickGhost(pool: readonly Ghost[], rating: number, tier: TierId, r: Rng): Ghost {
  const list = pool.length ? pool : SEED_GHOSTS;
  const weights = list.map((g) => matchWeight(g, rating, tier));
  let left = next(r) * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < list.length; i++) {
    left -= weights[i];
    if (left <= 0) return list[i];
  }
  return list[list.length - 1];
}
