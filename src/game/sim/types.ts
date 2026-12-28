import type { Rng } from './rng';

export type BaseId = 'heavy' | 'speed' | 'iron' | 'glass' | 'vamp';
export type WeaponId = 'blade' | 'axe' | 'spike' | 'turret' | 'shock' | 'bomb';
export type GimmickId = 'shards' | 'venom' | 'charge' | 'web' | 'split';
export type PartId = BaseId | WeaponId | GimmickId;
export type Team = 0 | 1;

export interface Loadout {
  base: BaseId;
  weapon: WeaponId;
  gimmick: GimmickId | null;
  levels: { base: number; weapon: number; gimmick: number };
  hpScale: number;
  dmgScale: number;
}

export interface BallEntity {
  team: Team;
  decoy: boolean;
  x: number; y: number; vx: number; vy: number;
  r: number; mass: number;
  hp: number; maxHp: number;
  angle: number;
  /** weapon re-hit / fire cooldown in seconds */
  weaponCd: number;
  timer: number;
  contactCd: number;
  stacks: number;
  bumps: number;
  poisonT: number; poisonDps: number; poisonTick: number;
  slowT: number;
  wallCd: number;
  /** seconds since the last body contact with the enemy (charge gimmick) */
  calm: number;
  splitUsed: boolean;
}

export interface Projectile {
  team: Team; kind: 'bullet' | 'shard';
  x: number; y: number; vx: number; vy: number;
  r: number; dmg: number; life: number;
}

export interface Zone {
  team: Team; kind: 'venom' | 'web';
  x: number; y: number; r: number; life: number; maxLife: number; tick: number;
}

export type SimEventType =
  | 'collide' | 'hit' | 'dot' | 'wall' | 'explode' | 'pulse' | 'shot' | 'shards' | 'zone'
  | 'web' | 'split' | 'charge' | 'heal' | 'ko' | 'launch' | 'roundEnd' | 'matchEnd';

export interface SimEvent {
  type: SimEventType;
  x: number; y: number;
  team: Team;
  amount: number;
}

export interface SimState {
  rng: Rng;
  tick: number;
  loadouts: [Loadout, Loadout];
  balls: BallEntity[];
  projectiles: Projectile[];
  zones: Zone[];
  events: SimEvent[];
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
}

export interface SaveData {
  v: 1;
  coins: number;
  scrap: number;
  base: BaseId;
  weapon: WeaponId;
  gimmick: GimmickId | null;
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
  quick: boolean;
  lastSeen: number;
}
