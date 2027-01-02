import type { CupState } from './cup';
import type { HordeSave } from './horde';
import type { RankState, TierId } from './rank';
import type { Rng } from './rng';

export type BaseId = 'heavy' | 'speed' | 'iron' | 'glass' | 'vamp';
export type WeaponId =
  | 'blade' | 'axe' | 'spike' | 'turret' | 'shock' | 'bomb' | 'lance' | 'chakram' | 'hammer' | 'laser'
  | 'boomerang' | 'saw' | 'dagger' | 'frostorb' | 'fireball' | 'harpoon' | 'scythe' | 'drill' | 'shuriken' | 'plasma';
export type AuraId =
  | 'shield' | 'thorns' | 'vampaura' | 'flamecloak' | 'icemantle' | 'coil' | 'regen' | 'magnet' | 'gravity' | 'booster'
  | 'toxic' | 'mirror' | 'shadow' | 'stone' | 'gold' | 'reactive' | 'chargering' | 'resonance' | 'berserk' | 'sanctuary';
export type WallId =
  | 'shards' | 'venom' | 'charge' | 'web' | 'split' | 'firetrail' | 'frostwall' | 'lightning' | 'turretwall' | 'bounceboost'
  | 'healbounce' | 'shieldbounce' | 'shockwave' | 'boomerangwall' | 'magnetwall' | 'bombwall' | 'gravitywell' | 'goldwall' | 'meteors' | 'lasersweep';
export type PartId = BaseId | WeaponId | AuraId | WallId;
export type Team = 0 | 1;
/** the five equip positions of the forge */
export type SlotId = 'base' | 'wall' | 'aura' | 'weapon1' | 'weapon2';

export interface PresetParts {
  base: BaseId;
  weapon1: WeaponId;
  weapon2: WeaponId | null;
  aura: AuraId | null;
  wall: WallId | null;
}

/** a named build of the forge; part levels are not stored here */
export interface Preset extends PresetParts { id: string; name: string }

/** the builds both sides may send out over the rounds of one match */
export interface Roster {
  player: Loadout[];
  /** indices into `player`, in the order they are sent out */
  order: number[];
  foe: Loadout[];
}

export interface RoundEntry { round: number; presetIndex: number; foeIndex: number; winner: Team }

export interface Loadout {
  base: BaseId;
  weapon1: WeaponId;
  weapon2: WeaponId | null;
  aura: AuraId | null;
  wall: WallId | null;
  levels: Record<SlotId, number>;
  hpScale: number;
  dmgScale: number;
}

/** runtime state of one weapon slot */
export interface WeaponState {
  angle: number;
  /** re-hit cooldown */
  cd: number;
  /** fire / swing clock */
  timer: number;
  stacks: number;
  bumps: number;
}

export interface BallEntity {
  team: Team;
  decoy: boolean;
  x: number; y: number; vx: number; vy: number;
  r: number; mass: number;
  hp: number; maxHp: number;
  shield: number;
  slots: [WeaponState, WeaponState];
  auraT: number;
  auraCd: number;
  contactCd: number;
  wallCd: number;
  /** seconds before a passive base / body part may report another activation; presentation only */
  baseProc: number; auraProc: number;
  poisonT: number; poisonDps: number;
  burnT: number; burnDps: number;
  dotTick: number;
  slowT: number;
  boostT: number;
  /** seconds left of the player's dash: the next body hit rams; 0 unless a dash was used */
  dashT: number;
  /** stored wall-charge stacks, spent by the next direct hit */
  charge: number;
  /** seconds since the last body contact with the enemy */
  calm: number;
  /** remaining lifetime of a decoy */
  life: number;
}

export interface Projectile {
  team: Team;
  /** the weapon or wall part that made it; picks the look */
  kind: WeaponId | WallId;
  x: number; y: number; vx: number; vy: number;
  r: number; dmg: number; life: number; age: number;
  /** flies on through the target (hits once) */
  pierce: boolean;
  spent: boolean;
  /** remaining wall bounces */
  bounce: number;
  /** age at which it turns straight back, 0 = never */
  turnAt: number;
}

export interface Zone {
  team: Team;
  kind: WallId;
  x: number; y: number; r: number; life: number; maxLife: number; tick: number;
  /** seconds before it goes live */
  fuse: number;
  angle: number;
}

export type SimEventType =
  | 'collide' | 'hit' | 'dot' | 'wall' | 'explode' | 'pulse' | 'shot' | 'beam' | 'arc' | 'zone' | 'yank'
  | 'split' | 'charge' | 'heal' | 'shield' | 'block' | 'dodge' | 'slow' | 'boost' | 'gold' | 'ko' | 'launch' | 'roundEnd' | 'matchEnd'
  /** an equipped part went off; carries `part` and `slot` */
  | 'proc'
  /** the once-per-round intervention: amount 0 when used, 1 when the ram lands */
  | 'dash';

export interface SimEvent {
  type: SimEventType;
  x: number; y: number;
  team: Team;
  amount: number;
  /** end point of beams and arcs */
  x2?: number; y2?: number;
  color?: string;
  part?: PartId;
  slot?: SlotId;
}

export interface SimState {
  rng: Rng;
  tick: number;
  loadouts: [Loadout, Loadout];
  balls: BallEntity[];
  projectiles: Projectile[];
  zones: Zone[];
  events: SimEvent[];
  /** coins sparked by the gold wall */
  sparks: [number, number];
}

export type Phase = 'aim' | 'clash' | 'roundEnd' | 'matchEnd';

export interface MatchState {
  sim: SimState;
  phase: Phase;
  phaseTicks: number;
  round: number;
  roundsToWin: number;
  wins: [number, number];
  winner: Team | null;
  /** player's gold-wall coins over all rounds */
  sparks: number;
  /** the player's one intervention of this round is spent */
  dashUsed: boolean;
  /** the seed the running round was built from */
  roundSeed: number;
  /** aim countdown of this match when it differs from the usual */
  aimTicks?: number;
  /** absent: both sides keep their one build */
  roster?: Roster;
  /** which of the roster is fighting this round */
  presetIndex: number;
  foeIndex: number;
  /** every decided round, in order */
  roundLog: RoundEntry[];
  /** this round's build cannot be changed (a second chance replays it) */
  locked?: boolean;
}

/** best rating and tier reached in one monthly season */
export interface SeasonBest { id: string; peakRating: number; peakTier: TierId }

export interface SaveData {
  v: 2;
  coins: number;
  scrap: number;
  base: BaseId;
  weapon1: WeaponId;
  weapon2: WeaponId | null;
  aura: AuraId | null;
  wall: WallId | null;
  /** 1..5 builds; the five fields above mirror the active one */
  presets: Preset[];
  activePreset: number;
  /** preset indices in the order they are sent out */
  lineup: number[];
  owned: PartId[];
  levels: Partial<Record<PartId, number>>;
  /** highest unlocked champion stage, 1..10 */
  unlocked: number;
  stage: number;
  wins: number;
  losses: number;
  onboarded: boolean;
  firstBox: boolean;
  boxesOpened: number;
  seed: number;
  muted: boolean;
  /** chosen language, null until the first start picks one */
  lang: 'en' | 'ko' | null;
  /** sound effect volume 0..100 in steps of 10 */
  sfxVol: number;
  quick: boolean;
  lastSeen: number;
  /** ghost PvP ranking */
  pvp: RankState;
  /** a defence report that has not been collected yet */
  pending: OfflineReport | null;
  /** the running season (id '' until the first sync) and the one before it */
  season: SeasonBest & { last: SeasonBest | null };
  /** the last day whose daily ghost was beaten */
  daily: { date: string; cleared: boolean };
  /** the last collected check-in ('' before the first) and the days in a row up to it */
  checkin: { date: string; streak: number };
  /** champion and ranked matches won in a row */
  winStreak: number;
  /** play time of one KST day and the milestones (minutes) already paid */
  session: { date: string; playSec: number; claimed: number[] };
  /** the day the last second chance was used (the once-per-session limit itself lives in memory) */
  rescue: { date: string };
  /** the weekly cup, null until it is first opened */
  cup: CupState | null;
  /** Horde Challenge records per preset id */
  horde: HordeSave;
}

export interface OfflineReport {
  minutes: number;
  wins: number;
  losses: number;
  coins: number;
  scrap: number;
  boxes: number;
  ratingBefore: number;
  ratingAfter: number;
  tierBefore: TierId;
  tierAfter: TierId;
  /** the opponents met most often */
  rivals: string[];
  /** its ranking was already counted when the season it belongs to closed */
  settled?: boolean;
}
