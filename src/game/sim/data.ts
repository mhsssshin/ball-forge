import type { AuraId, BaseId, Loadout, PartId, WallId, WeaponId } from './types';

export interface BaseDef { id: BaseId; name: string; hp: number; mass: number; speed: number; trait: string; color: string; dark: string; light: string }
export interface PartDef<T> { id: T; name: string; trait: string; color: string; tags: string[] }

export const BASES: Record<BaseId, BaseDef> = {
  heavy: { id: 'heavy', name: 'Heavy', hp: 120, mass: 1.6, speed: 0.9, trait: 'Ram damage +25%', color: '#ff6a3d', dark: '#b8361f', light: '#ffc08a' },
  speed: { id: 'speed', name: 'Speed', hp: 85, mass: 0.75, speed: 1.35, trait: 'Fast straight charge', color: '#ffd23f', dark: '#c78a0c', light: '#fff3a8' },
  iron: { id: 'iron', name: 'Iron', hp: 150, mass: 2.0, speed: 0.78, trait: 'Ram damage -25% · reflects', color: '#93a5bd', dark: '#4f5d75', light: '#dfe8f5' },
  glass: { id: 'glass', name: 'Glass', hp: 70, mass: 0.85, speed: 1.15, trait: 'Deals +45% damage', color: '#62dcf0', dark: '#2289b8', light: '#d8fbff' },
  vamp: { id: 'vamp', name: 'Vampire', hp: 100, mass: 1.0, speed: 1.0, trait: 'Heals 18% of damage', color: '#c0397f', dark: '#6b1650', light: '#ff8fc4' },
};

/**
 * How a weapon acts.
 * orbit: arms circling the ball · swing: arc swept at the enemy · thrust: stabbing at the enemy
 * ring: anything touching a band around the ball · gun: projectiles · beam: instant line
 * pulse: timed radial burst · bomb: radial burst on a timer or after bumps
 */
export type WeaponKind = 'orbit' | 'swing' | 'thrust' | 'ring' | 'gun' | 'beam' | 'pulse' | 'bomb';

export interface WeaponDef extends PartDef<WeaponId> {
  kind: WeaponKind;
  dmg: number;
  /** seconds between hits / shots / bursts */
  cd: number;
  /** length beyond the ball surface, or burst radius */
  reach: number;
  /** extra hit width, or projectile radius */
  width: number;
  /** orbit / swing speed in rad/s */
  spin?: number;
  arms?: number;
  /** 0..1 how hard the hit turns the target away */
  knock?: number;
  /** projectiles per volley */
  count?: number;
  spread?: number;
  speed?: number;
  life?: number;
  poison?: number;
  burn?: number;
  slow?: number;
  /** turns the target's heading toward the attacker */
  yank?: boolean;
  /** fraction of damage healed */
  leech?: number;
  pierce?: boolean;
  bounce?: number;
  turnAt?: number;
  /** damage bonus per successive hit */
  ramp?: number;
}

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  blade: { id: 'blade', name: 'Blade', trait: 'Faster, stronger per hit', color: '#dfe8f5', tags: ['melee', 'ramp'], kind: 'orbit', dmg: 5.5, cd: 0.45, reach: 48, width: 6, spin: 6, arms: 2, knock: 0.15, ramp: 0.06 },
  axe: { id: 'axe', name: 'Axe', trait: 'Slow but heavy blow', color: '#ff9a4d', tags: ['melee', 'heavy'], kind: 'orbit', dmg: 16, cd: 1.1, reach: 66, width: 22, spin: 3.2, arms: 1, knock: 0.6 },
  spike: { id: 'spike', name: 'Spike', trait: 'Poisons on touch', color: '#8ee04a', tags: ['contact', 'poison'], kind: 'ring', dmg: 4.5, cd: 0.8, reach: 26, width: 0, spin: 1.8, poison: 4 },
  turret: { id: 'turret', name: 'Turret', trait: 'Aimed double shot', color: '#8fb4ff', tags: ['ranged'], kind: 'gun', dmg: 5, cd: 1.9, reach: 0, width: 10, count: 2, spread: 0.18, speed: 540, life: 1.6 },
  shock: { id: 'shock', name: 'Shock', trait: 'Short-range electric pulse', color: '#7ef7ff', tags: ['area', 'electric'], kind: 'pulse', dmg: 10, cd: 1.9, reach: 108, width: 0, spin: 4, knock: 0.35 },
  bomb: { id: 'bomb', name: 'Bomb', trait: 'Timed and bump blasts', color: '#ff5d6c', tags: ['area', 'blast'], kind: 'bomb', dmg: 15, cd: 3.4, reach: 146, width: 0, spin: 2, knock: 0.9 },
  lance: { id: 'lance', name: 'Lance', trait: 'Long thrust that shoves', color: '#ffe08a', tags: ['melee', 'pierce'], kind: 'thrust', dmg: 11, cd: 0.9, reach: 100, width: 8, spin: 3.4, knock: 0.7 },
  chakram: { id: 'chakram', name: 'Chakram', trait: 'Ring that bounces 3 times', color: '#ffb347', tags: ['ranged', 'ricochet'], kind: 'gun', dmg: 7, cd: 1.7, reach: 0, width: 17, count: 1, speed: 430, life: 2.6, bounce: 3 },
  hammer: { id: 'hammer', name: 'Hammer', trait: 'Knocks away and slows', color: '#c9a2ff', tags: ['melee', 'stun'], kind: 'orbit', dmg: 14, cd: 1.3, reach: 52, width: 28, spin: 2.6, arms: 1, knock: 1, slow: 0.9 },
  laser: { id: 'laser', name: 'Laser', trait: 'Charged instant beam', color: '#ff3df0', tags: ['ranged', 'beam'], kind: 'beam', dmg: 9, cd: 2.3, reach: 520, width: 9 },
  boomerang: { id: 'boomerang', name: 'Boomerang', trait: 'Flies out and returns', color: '#d9a066', tags: ['ranged', 'return'], kind: 'gun', dmg: 7, cd: 1.6, reach: 0, width: 16, count: 1, speed: 470, life: 1.3, turnAt: 0.62, pierce: true },
  saw: { id: 'saw', name: 'Saw', trait: 'Rapid bleeding cuts', color: '#ff7272', tags: ['contact', 'bleed'], kind: 'ring', dmg: 1.8, cd: 0.22, reach: 17, width: 0, spin: 11, poison: 2 },
  dagger: { id: 'dagger', name: 'Daggers', trait: 'Very fast short stabs', color: '#9ff0c8', tags: ['melee', 'combo'], kind: 'orbit', dmg: 2.8, cd: 0.2, reach: 28, width: 6, spin: 10, arms: 2 },
  frostorb: { id: 'frostorb', name: 'Frost Orb', trait: 'Slow ice shot, heavy chill', color: '#a8e6ff', tags: ['ranged', 'freeze'], kind: 'gun', dmg: 6, cd: 2, reach: 0, width: 17, count: 1, speed: 300, life: 2.2, slow: 1.6 },
  fireball: { id: 'fireball', name: 'Fireball', trait: 'Burns on hit', color: '#ff6b2d', tags: ['ranged', 'burn'], kind: 'gun', dmg: 8, cd: 1.8, reach: 0, width: 15, count: 1, speed: 420, life: 1.8, burn: 4 },
  harpoon: { id: 'harpoon', name: 'Harpoon', trait: 'Turns the foe toward you', color: '#6fd0c0', tags: ['ranged', 'pull'], kind: 'gun', dmg: 8, cd: 2.2, reach: 0, width: 9, count: 1, speed: 620, life: 1.1, yank: true },
  scythe: { id: 'scythe', name: 'Scythe', trait: 'Sweeping slash, lifesteal', color: '#b06bff', tags: ['melee', 'leech'], kind: 'swing', dmg: 10, cd: 0.9, reach: 62, width: 20, spin: 4.2, leech: 0.4 },
  drill: { id: 'drill', name: 'Drill', trait: 'Rapid multi-hit front', color: '#ffd23f', tags: ['melee', 'multihit'], kind: 'thrust', dmg: 2.4, cd: 0.14, reach: 42, width: 14, spin: 9 },
  shuriken: { id: 'shuriken', name: 'Shuriken', trait: '3-way spread', color: '#aab4c8', tags: ['ranged', 'spread'], kind: 'gun', dmg: 3.4, cd: 1.3, reach: 0, width: 11, count: 3, spread: 0.3, speed: 600, life: 1.1 },
  plasma: { id: 'plasma', name: 'Plasma', trait: 'Big piercing energy orb', color: '#4dffb0', tags: ['ranged', 'pierce'], kind: 'gun', dmg: 12, cd: 2.8, reach: 0, width: 28, count: 1, speed: 260, life: 2.6, pierce: true },
};

/** body parts: the effects live in auras.ts, the numbers here */
export const AURAS: Record<AuraId, PartDef<AuraId>> = {
  shield: { id: 'shield', name: 'Aegis', trait: 'Shield recharges every 5s', color: '#7ab8ff', tags: ['guard'] },
  thorns: { id: 'thorns', name: 'Thorns', trait: 'Reflects 45% of rams', color: '#b7c96a', tags: ['reflect'] },
  vampaura: { id: 'vampaura', name: 'Blood Aura', trait: 'Heals 15% of damage dealt', color: '#ff4f7b', tags: ['heal'] },
  flamecloak: { id: 'flamecloak', name: 'Flame Cloak', trait: 'Burns nearby foes', color: '#ff7a1f', tags: ['burn'] },
  icemantle: { id: 'icemantle', name: 'Ice Mantle', trait: 'Slows nearby foes', color: '#bfefff', tags: ['slow'] },
  coil: { id: 'coil', name: 'Tesla Coil', trait: 'Keeps zapping close foes', color: '#f7ff5c', tags: ['electric'] },
  regen: { id: 'regen', name: 'Regen', trait: 'Health regen per second', color: '#5dff8a', tags: ['heal'] },
  magnet: { id: 'magnet', name: 'Magnet', trait: 'Bends foe, eats shots', color: '#ff5a5a', tags: ['pull'] },
  gravity: { id: 'gravity', name: 'Gravity', trait: 'Slows and crushes inside', color: '#8d6bff', tags: ['slow', 'crush'] },
  booster: { id: 'booster', name: 'Booster', trait: 'Speed +25%, rams +15%', color: '#ff9f1c', tags: ['speed'] },
  toxic: { id: 'toxic', name: 'Toxic Mist', trait: 'Poisons foes in the mist', color: '#9bd13c', tags: ['poison'] },
  mirror: { id: 'mirror', name: 'Mirror', trait: 'Bounces incoming shots', color: '#e8f4ff', tags: ['reflect'] },
  shadow: { id: 'shadow', name: 'Shadow', trait: 'Dodges 28% of attacks', color: '#7a5c99', tags: ['dodge'] },
  stone: { id: 'stone', name: 'Stone Skin', trait: 'Takes -22%, speed -10%', color: '#a8967c', tags: ['guard'] },
  gold: { id: 'gold', name: 'Gold Plate', trait: 'Coins +50%, damage -8%', color: '#ffcf33', tags: ['coin'] },
  reactive: { id: 'reactive', name: 'Reactive', trait: 'Explodes on big hits', color: '#ff5d3a', tags: ['blast'] },
  chargering: { id: 'chargering', name: 'Charge Ring', trait: 'Grows until you bump (+60%)', color: '#ffe34d', tags: ['boost'] },
  resonance: { id: 'resonance', name: 'Resonance', trait: 'Weapons +20%, cooldown -10%', color: '#4de1ff', tags: ['weapon'] },
  berserk: { id: 'berserk', name: 'Berserk', trait: 'Faster below half health', color: '#ff2e2e', tags: ['rage'] },
  sanctuary: { id: 'sanctuary', name: 'Sanctuary', trait: 'Heals, cleanses every 6s', color: '#fff1b8', tags: ['heal', 'cleanse'] },
};

export interface WallDef extends PartDef<WallId> {
  /** minimum seconds between two triggers */
  cd: number;
}

/** wall parts: fire on wall contact, effects in walls.ts */
export const WALLS: Record<WallId, WallDef> = {
  shards: { id: 'shards', name: 'Shards', trait: '3 shards on wall hit', color: '#bff3ff', tags: ['shot'], cd: 0.3 },
  venom: { id: 'venom', name: 'Venom', trait: 'Poison pool at impact', color: '#8ee04a', tags: ['zone', 'poison'], cd: 0.5 },
  charge: { id: 'charge', name: 'Charge', trait: 'Walls charge your next hit', color: '#ffd23f', tags: ['boost'], cd: 0.2 },
  web: { id: 'web', name: 'Web', trait: 'Slows 1.5s when touched', color: '#e6e1f5', tags: ['zone', 'slow'], cd: 0.9 },
  split: { id: 'split', name: 'Split', trait: 'Spawns a mini ball', color: '#d48bff', tags: ['summon'], cd: 3.5 },
  firetrail: { id: 'firetrail', name: 'Fire Trail', trait: 'Leaves burning ground', color: '#ff6b2d', tags: ['zone', 'burn'], cd: 0.7 },
  frostwall: { id: 'frostwall', name: 'Frost Wall', trait: 'Freezing slow zone', color: '#9fdcff', tags: ['zone', 'freeze'], cd: 1.1 },
  lightning: { id: 'lightning', name: 'Lightning', trait: 'Lightning arcs to the foe', color: '#f7ff5c', tags: ['electric'], cd: 0.9 },
  turretwall: { id: 'turretwall', name: 'Wall Turret', trait: 'Plants a short-lived turret', color: '#8fb4ff', tags: ['summon', 'ranged'], cd: 2 },
  bounceboost: { id: 'bounceboost', name: 'Boost Pad', trait: '1.2s burst after bounce', color: '#ff9f1c', tags: ['speed'], cd: 0.4 },
  healbounce: { id: 'healbounce', name: 'Heal Bounce', trait: 'Heal on wall hit', color: '#5dff8a', tags: ['heal'], cd: 0.8 },
  shieldbounce: { id: 'shieldbounce', name: 'Guard Bounce', trait: 'Shield on wall hit', color: '#7ab8ff', tags: ['guard'], cd: 0.9 },
  shockwave: { id: 'shockwave', name: 'Shockwave', trait: 'Shockwave at impact', color: '#ffffff', tags: ['area'], cd: 0.8 },
  boomerangwall: { id: 'boomerangwall', name: 'Return Edge', trait: 'Wall blade goes and returns', color: '#e0b0ff', tags: ['shot', 'return'], cd: 0.8 },
  magnetwall: { id: 'magnetwall', name: 'Magnet Wall', trait: 'Bends foe to impact point', color: '#ff5a5a', tags: ['pull'], cd: 1.6 },
  bombwall: { id: 'bombwall', name: 'Wall Mine', trait: 'Proximity mine', color: '#ff5d6c', tags: ['trap', 'blast'], cd: 1 },
  gravitywell: { id: 'gravitywell', name: 'Black Hole', trait: 'Pulls in and crushes', color: '#8d6bff', tags: ['trap', 'pull'], cd: 2.6 },
  goldwall: { id: 'goldwall', name: 'Gold Spark', trait: 'Coins and golden shards', color: '#ffcf33', tags: ['coin'], cd: 0.6 },
  meteors: { id: 'meteors', name: 'Meteors', trait: '3 meteors on the foe', color: '#c87a50', tags: ['area', 'delayed'], cd: 1.7 },
  lasersweep: { id: 'lasersweep', name: 'Wall Laser', trait: 'Aimed beam from the wall', color: '#ff3df0', tags: ['beam', 'delayed'], cd: 1.3 },
};

export const BASE_IDS = Object.keys(BASES) as BaseId[];
export const WEAPON_IDS = Object.keys(WEAPONS) as WeaponId[];
export const AURA_IDS = Object.keys(AURAS) as AuraId[];
export const WALL_IDS = Object.keys(WALLS) as WallId[];
export const ALL_IDS: PartId[] = [...BASE_IDS, ...WEAPON_IDS, ...AURA_IDS, ...WALL_IDS];
export const MAX_LEVEL = 5;

export type Category = 'base' | 'weapon' | 'aura' | 'wall';
export const categoryOf = (id: PartId): Category => (id in BASES ? 'base' : id in WEAPONS ? 'weapon' : id in AURAS ? 'aura' : 'wall');

export const partDef = (id: PartId): { name: string; trait: string; color: string } =>
  (BASES as Record<string, BaseDef>)[id] ?? (WEAPONS as Record<string, WeaponDef>)[id] ?? (AURAS as Record<string, PartDef<AuraId>>)[id] ?? (WALLS as Record<string, WallDef>)[id];

export interface Champion { stage: number; name: string; loadout: Loadout }

type Build = [BaseId, WeaponId, WeaponId | null, AuraId | null, WallId | null];

const champ = (stage: number, name: string, [base, weapon1, weapon2, aura, wall]: Build, lv: number, hpScale: number, dmgScale: number): Champion => ({
  stage, name, loadout: { base, weapon1, weapon2, aura, wall, levels: { base: lv, weapon1: lv, weapon2: lv, aura: lv, wall: lv }, hpScale, dmgScale },
});

/** ten champions, each a unique build, getting steadily stronger */
export const CHAMPIONS: Champion[] = [
  champ(1, 'Glass Pea', ['glass', 'spike', null, null, null], 1, 0.75, 0.45),
  champ(2, 'Zap Kid', ['speed', 'dagger', null, null, null], 1, 0.85, 0.6),
  champ(3, 'Rusty Guard', ['iron', 'spike', null, 'stone', 'web'], 1, 0.5, 0.75),
  champ(4, 'Dr. Turret', ['vamp', 'turret', 'shuriken', null, 'turretwall'], 1, 0.9, 1),
  champ(5, 'Volt Tank', ['heavy', 'shock', 'hammer', 'coil', 'charge'], 2, 0.85, 1.05),
  champ(6, 'Toxic Queen', ['vamp', 'spike', 'saw', 'toxic', 'venom'], 2, 1, 1.15),
  champ(7, 'Blast Master', ['iron', 'bomb', 'fireball', 'reactive', 'bombwall'], 2, 0.65, 0.58),
  champ(8, 'Crystal Axe', ['glass', 'axe', 'laser', 'mirror', 'shards'], 3, 1.1, 0.98),
  champ(9, 'Gale Spider', ['speed', 'boomerang', 'scythe', 'booster', 'web'], 4, 1.3, 1.05),
  champ(10, 'Forge Champion', ['heavy', 'axe', 'plasma', 'shield', 'meteors'], 4, 1, 0.92),
];

export const champion = (stage: number): Champion => CHAMPIONS[Math.min(CHAMPIONS.length, Math.max(1, stage)) - 1];
