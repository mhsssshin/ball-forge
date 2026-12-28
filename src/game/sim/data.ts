import type { AuraId, BaseId, Loadout, PartId, WallId, WeaponId } from './types';

export interface BaseDef { id: BaseId; name: string; ko: string; hp: number; mass: number; speed: number; trait: string; color: string; dark: string; light: string }
export interface PartDef<T> { id: T; name: string; ko: string; trait: string; color: string; tags: string[] }

export const BASES: Record<BaseId, BaseDef> = {
  heavy: { id: 'heavy', name: 'Heavy', ko: '돌격', hp: 120, mass: 1.6, speed: 0.9, trait: '충돌 피해 +25%', color: '#ff6a3d', dark: '#b8361f', light: '#ffc08a' },
  speed: { id: 'speed', name: 'Speed', ko: '스피드', hp: 85, mass: 0.75, speed: 1.35, trait: '빠른 직선 돌진', color: '#ffd23f', dark: '#c78a0c', light: '#fff3a8' },
  iron: { id: 'iron', name: 'Iron', ko: '철벽', hp: 150, mass: 2.0, speed: 0.78, trait: '충돌 피해 -25% · 반사', color: '#93a5bd', dark: '#4f5d75', light: '#dfe8f5' },
  glass: { id: 'glass', name: 'Glass', ko: '유리', hp: 70, mass: 0.85, speed: 1.15, trait: '주는 피해 +45%', color: '#62dcf0', dark: '#2289b8', light: '#d8fbff' },
  vamp: { id: 'vamp', name: 'Vampire', ko: '흡혈', hp: 100, mass: 1.0, speed: 1.0, trait: '피해의 18% 회복', color: '#c0397f', dark: '#6b1650', light: '#ff8fc4' },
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
  blade: { id: 'blade', name: 'Blade', ko: '회전 칼날', trait: '명중할수록 빨라지고 강해짐', color: '#dfe8f5', tags: ['근접', '누적'], kind: 'orbit', dmg: 5.5, cd: 0.45, reach: 48, width: 6, spin: 6, arms: 2, knock: 0.15, ramp: 0.06 },
  axe: { id: 'axe', name: 'Axe', ko: '스윙 도끼', trait: '느리지만 묵직한 한 방', color: '#ff9a4d', tags: ['근접', '강타'], kind: 'orbit', dmg: 16, cd: 1.1, reach: 66, width: 22, spin: 3.2, arms: 1, knock: 0.6 },
  spike: { id: 'spike', name: 'Spike', ko: '독 가시', trait: '닿으면 중독 지속 피해', color: '#8ee04a', tags: ['접촉', '중독'], kind: 'ring', dmg: 4.5, cd: 0.8, reach: 26, width: 0, spin: 1.8, poison: 4 },
  turret: { id: 'turret', name: 'Turret', ko: '미니 포탑', trait: '2연발 조준 사격', color: '#8fb4ff', tags: ['원거리'], kind: 'gun', dmg: 5, cd: 1.9, reach: 0, width: 10, count: 2, spread: 0.18, speed: 540, life: 1.6 },
  shock: { id: 'shock', name: 'Shock', ko: '전기 고리', trait: '주기적 근거리 전기 펄스', color: '#7ef7ff', tags: ['범위', '전기'], kind: 'pulse', dmg: 10, cd: 1.9, reach: 108, width: 0, spin: 4, knock: 0.35 },
  bomb: { id: 'bomb', name: 'Bomb', ko: '폭탄', trait: '주기·충돌 누적 폭발', color: '#ff5d6c', tags: ['범위', '폭발'], kind: 'bomb', dmg: 15, cd: 3.4, reach: 146, width: 0, spin: 2, knock: 0.9 },
  lance: { id: 'lance', name: 'Lance', ko: '돌격 창', trait: '적을 향해 길게 찌르고 밀어냄', color: '#ffe08a', tags: ['근접', '관통'], kind: 'thrust', dmg: 11, cd: 0.9, reach: 100, width: 8, spin: 3.4, knock: 0.7 },
  chakram: { id: 'chakram', name: 'Chakram', ko: '차크람', trait: '벽에 3번 튕기는 고리', color: '#ffb347', tags: ['원거리', '도탄'], kind: 'gun', dmg: 7, cd: 1.7, reach: 0, width: 17, count: 1, speed: 430, life: 2.6, bounce: 3 },
  hammer: { id: 'hammer', name: 'Hammer', ko: '거대 망치', trait: '맞으면 튕겨나가고 둔화', color: '#c9a2ff', tags: ['근접', '기절'], kind: 'orbit', dmg: 14, cd: 1.3, reach: 52, width: 28, spin: 2.6, arms: 1, knock: 1, slow: 0.9 },
  laser: { id: 'laser', name: 'Laser', ko: '레이저 빔', trait: '충전 후 즉시 꽂히는 광선', color: '#ff3df0', tags: ['원거리', '빔'], kind: 'beam', dmg: 9, cd: 2.3, reach: 520, width: 9 },
  boomerang: { id: 'boomerang', name: 'Boomerang', ko: '부메랑', trait: '날아갔다 곧게 되돌아옴', color: '#d9a066', tags: ['원거리', '귀환'], kind: 'gun', dmg: 7, cd: 1.6, reach: 0, width: 16, count: 1, speed: 470, life: 1.3, turnAt: 0.62, pierce: true },
  saw: { id: 'saw', name: 'Saw', ko: '톱날', trait: '빠른 연속 절삭 출혈', color: '#ff7272', tags: ['접촉', '출혈'], kind: 'ring', dmg: 1.8, cd: 0.22, reach: 17, width: 0, spin: 11, poison: 2 },
  dagger: { id: 'dagger', name: 'Daggers', ko: '쌍단검', trait: '아주 빠른 짧은 연타', color: '#9ff0c8', tags: ['근접', '연타'], kind: 'orbit', dmg: 2.8, cd: 0.2, reach: 28, width: 6, spin: 10, arms: 2 },
  frostorb: { id: 'frostorb', name: 'Frost Orb', ko: '빙결구', trait: '느린 얼음탄, 강한 감속', color: '#a8e6ff', tags: ['원거리', '빙결'], kind: 'gun', dmg: 6, cd: 2, reach: 0, width: 17, count: 1, speed: 300, life: 2.2, slow: 1.6 },
  fireball: { id: 'fireball', name: 'Fireball', ko: '화염탄', trait: '명중 시 화상', color: '#ff6b2d', tags: ['원거리', '화상'], kind: 'gun', dmg: 8, cd: 1.8, reach: 0, width: 15, count: 1, speed: 420, life: 1.8, burn: 4 },
  harpoon: { id: 'harpoon', name: 'Harpoon', ko: '작살', trait: '맞은 적을 내 쪽으로 꺾음', color: '#6fd0c0', tags: ['원거리', '견인'], kind: 'gun', dmg: 8, cd: 2.2, reach: 0, width: 9, count: 1, speed: 620, life: 1.1, yank: true },
  scythe: { id: 'scythe', name: 'Scythe', ko: '사신 낫', trait: '적을 향한 반달 베기, 흡혈', color: '#b06bff', tags: ['근접', '흡혈'], kind: 'swing', dmg: 10, cd: 0.9, reach: 62, width: 20, spin: 4.2, leech: 0.4 },
  drill: { id: 'drill', name: 'Drill', ko: '드릴', trait: '전방 고속 다단 관통', color: '#ffd23f', tags: ['근접', '다단'], kind: 'thrust', dmg: 2.4, cd: 0.14, reach: 42, width: 14, spin: 9 },
  shuriken: { id: 'shuriken', name: 'Shuriken', ko: '표창', trait: '부채꼴 3발', color: '#aab4c8', tags: ['원거리', '산탄'], kind: 'gun', dmg: 3.4, cd: 1.3, reach: 0, width: 11, count: 3, spread: 0.3, speed: 600, life: 1.1 },
  plasma: { id: 'plasma', name: 'Plasma', ko: '플라즈마 펄스', trait: '관통하는 큰 에너지 구', color: '#4dffb0', tags: ['원거리', '관통'], kind: 'gun', dmg: 12, cd: 2.8, reach: 0, width: 28, count: 1, speed: 260, life: 2.6, pierce: true },
};

/** body parts: the effects live in auras.ts, the numbers here */
export const AURAS: Record<AuraId, PartDef<AuraId>> = {
  shield: { id: 'shield', name: 'Aegis', ko: '철벽 쉴드', trait: '5초마다 보호막 충전', color: '#7ab8ff', tags: ['방어'] },
  thorns: { id: 'thorns', name: 'Thorns', ko: '가시 갑옷', trait: '충돌 피해의 45% 반사', color: '#b7c96a', tags: ['반사'] },
  vampaura: { id: 'vampaura', name: 'Blood Aura', ko: '흡혈 오라', trait: '준 피해의 15% 회복', color: '#ff4f7b', tags: ['회복'] },
  flamecloak: { id: 'flamecloak', name: 'Flame Cloak', ko: '화염 망토', trait: '가까운 적에게 화상', color: '#ff7a1f', tags: ['화상'] },
  icemantle: { id: 'icemantle', name: 'Ice Mantle', ko: '얼음 장막', trait: '가까운 적 감속', color: '#bfefff', tags: ['감속'] },
  coil: { id: 'coil', name: 'Tesla Coil', ko: '전기 코일', trait: '근접한 적을 계속 지짐', color: '#f7ff5c', tags: ['전기'] },
  regen: { id: 'regen', name: 'Regen', ko: '재생 링', trait: '초당 체력 재생', color: '#5dff8a', tags: ['회복'] },
  magnet: { id: 'magnet', name: 'Magnet', ko: '마그넷', trait: '적 진로를 꺾고 탄을 흡수', color: '#ff5a5a', tags: ['견인'] },
  gravity: { id: 'gravity', name: 'Gravity', ko: '중력장', trait: '장 안의 적을 눌러 감속·압박', color: '#8d6bff', tags: ['감속', '압박'] },
  booster: { id: 'booster', name: 'Booster', ko: '가속 부스터', trait: '속력 +25%, 충돌 피해 +15%', color: '#ff9f1c', tags: ['속도'] },
  toxic: { id: 'toxic', name: 'Toxic Mist', ko: '독 안개', trait: '안개 속 적을 중독', color: '#9bd13c', tags: ['중독'] },
  mirror: { id: 'mirror', name: 'Mirror', ko: '거울 반사', trait: '날아오는 탄을 튕겨 보냄', color: '#e8f4ff', tags: ['반사'] },
  shadow: { id: 'shadow', name: 'Shadow', ko: '그림자 회피', trait: '공격의 28% 회피', color: '#7a5c99', tags: ['회피'] },
  stone: { id: 'stone', name: 'Stone Skin', ko: '바위 피부', trait: '받는 피해 -22%, 속력 -10%', color: '#a8967c', tags: ['방어'] },
  gold: { id: 'gold', name: 'Gold Plate', ko: '황금 도금', trait: '승패 코인 +50%, 피해 -8%', color: '#ffcf33', tags: ['코인'] },
  reactive: { id: 'reactive', name: 'Reactive', ko: '폭발 갑옷', trait: '큰 피해를 받으면 폭발', color: '#ff5d3a', tags: ['폭발'] },
  chargering: { id: 'chargering', name: 'Charge Ring', ko: '차지 링', trait: '안 부딪힐수록 강해짐 (+60%)', color: '#ffe34d', tags: ['강화'] },
  resonance: { id: 'resonance', name: 'Resonance', ko: '공명 링', trait: '무기 피해 +20%, 재사용 -10%', color: '#4de1ff', tags: ['무기강화'] },
  berserk: { id: 'berserk', name: 'Berserk', ko: '버서커', trait: '체력 50% 이하 공속·속력↑', color: '#ff2e2e', tags: ['광폭'] },
  sanctuary: { id: 'sanctuary', name: 'Sanctuary', ko: '성역', trait: '6초마다 치유와 상태 해제', color: '#fff1b8', tags: ['회복', '정화'] },
};

export interface WallDef extends PartDef<WallId> {
  /** minimum seconds between two triggers */
  cd: number;
}

/** wall parts: fire on wall contact, effects in walls.ts */
export const WALLS: Record<WallId, WallDef> = {
  shards: { id: 'shards', name: 'Shards', ko: '유리 파편', trait: '벽에 부딪히면 파편 3개', color: '#bff3ff', tags: ['투사체'], cd: 0.3 },
  venom: { id: 'venom', name: 'Venom', ko: '독 장판', trait: '벽 충돌 지점에 독 웅덩이', color: '#8ee04a', tags: ['장판', '중독'], cd: 0.5 },
  charge: { id: 'charge', name: 'Charge', ko: '차지', trait: '벽마다 충전, 다음 직격 강화', color: '#ffd23f', tags: ['강화'], cd: 0.2 },
  web: { id: 'web', name: 'Web', ko: '감속 거미줄', trait: '밟으면 1.5초 감속', color: '#e6e1f5', tags: ['장판', '감속'], cd: 0.9 },
  split: { id: 'split', name: 'Split', ko: '분열체', trait: '벽에서 미니 볼 분리', color: '#d48bff', tags: ['소환'], cd: 3.5 },
  firetrail: { id: 'firetrail', name: 'Fire Trail', ko: '화염 장판', trait: '타오르는 지대 생성', color: '#ff6b2d', tags: ['장판', '화상'], cd: 0.7 },
  frostwall: { id: 'frostwall', name: 'Frost Wall', ko: '빙결 지대', trait: '감속하며 얼리는 지대', color: '#9fdcff', tags: ['장판', '빙결'], cd: 1.1 },
  lightning: { id: 'lightning', name: 'Lightning', ko: '벽 번개', trait: '벽에서 적에게 번개 아크', color: '#f7ff5c', tags: ['전기'], cd: 0.9 },
  turretwall: { id: 'turretwall', name: 'Wall Turret', ko: '벽 터렛', trait: '벽에 임시 포탑 설치', color: '#8fb4ff', tags: ['소환', '원거리'], cd: 2 },
  bounceboost: { id: 'bounceboost', name: 'Boost Pad', ko: '반사 가속', trait: '튕긴 뒤 1.2초 급가속', color: '#ff9f1c', tags: ['속도'], cd: 0.4 },
  healbounce: { id: 'healbounce', name: 'Heal Bounce', ko: '벽 힐', trait: '벽에 닿으면 회복', color: '#5dff8a', tags: ['회복'], cd: 0.8 },
  shieldbounce: { id: 'shieldbounce', name: 'Guard Bounce', ko: '벽 실드', trait: '벽에 닿으면 보호막', color: '#7ab8ff', tags: ['방어'], cd: 0.9 },
  shockwave: { id: 'shockwave', name: 'Shockwave', ko: '충격파 링', trait: '충돌점에서 충격파', color: '#ffffff', tags: ['범위'], cd: 0.8 },
  boomerangwall: { id: 'boomerangwall', name: 'Return Edge', ko: '귀환 칼날', trait: '벽에서 칼날이 갔다 옴', color: '#e0b0ff', tags: ['투사체', '귀환'], cd: 0.8 },
  magnetwall: { id: 'magnetwall', name: 'Magnet Wall', ko: '벽 자석', trait: '적 진로를 충돌점으로 꺾음', color: '#ff5a5a', tags: ['견인'], cd: 1.6 },
  bombwall: { id: 'bombwall', name: 'Wall Mine', ko: '벽 지뢰', trait: '접근하면 터지는 지뢰', color: '#ff5d6c', tags: ['함정', '폭발'], cd: 1 },
  gravitywell: { id: 'gravitywell', name: 'Black Hole', ko: '블랙홀', trait: '빨려든 적을 꺾고 압축', color: '#8d6bff', tags: ['함정', '견인'], cd: 2.6 },
  goldwall: { id: 'goldwall', name: 'Gold Spark', ko: '코인 스파크', trait: '코인 획득 + 금빛 파편', color: '#ffcf33', tags: ['코인'], cd: 0.6 },
  meteors: { id: 'meteors', name: 'Meteors', ko: '낙하 파편', trait: '적 위치에 운석 3개', color: '#c87a50', tags: ['범위', '지연'], cd: 1.7 },
  lasersweep: { id: 'lasersweep', name: 'Wall Laser', ko: '벽 레이저', trait: '벽에서 조준 광선', color: '#ff3df0', tags: ['빔', '지연'], cd: 1.3 },
};

export const BASE_IDS = Object.keys(BASES) as BaseId[];
export const WEAPON_IDS = Object.keys(WEAPONS) as WeaponId[];
export const AURA_IDS = Object.keys(AURAS) as AuraId[];
export const WALL_IDS = Object.keys(WALLS) as WallId[];
export const ALL_IDS: PartId[] = [...BASE_IDS, ...WEAPON_IDS, ...AURA_IDS, ...WALL_IDS];
export const MAX_LEVEL = 5;

export type Category = 'base' | 'weapon' | 'aura' | 'wall';
export const categoryOf = (id: PartId): Category => (id in BASES ? 'base' : id in WEAPONS ? 'weapon' : id in AURAS ? 'aura' : 'wall');

export const partDef = (id: PartId): { name: string; ko: string; trait: string; color: string } =>
  (BASES as Record<string, BaseDef>)[id] ?? (WEAPONS as Record<string, WeaponDef>)[id] ?? (AURAS as Record<string, PartDef<AuraId>>)[id] ?? (WALLS as Record<string, WallDef>)[id];

export interface Champion { stage: number; name: string; loadout: Loadout }

type Build = [BaseId, WeaponId, WeaponId | null, AuraId | null, WallId | null];

const champ = (stage: number, name: string, [base, weapon1, weapon2, aura, wall]: Build, lv: number, hpScale: number, dmgScale: number): Champion => ({
  stage, name, loadout: { base, weapon1, weapon2, aura, wall, levels: { base: lv, weapon1: lv, weapon2: lv, aura: lv, wall: lv }, hpScale, dmgScale },
});

/** ten champions, each a unique build, getting steadily stronger */
export const CHAMPIONS: Champion[] = [
  champ(1, '콩알 유리', ['glass', 'spike', null, null, null], 1, 0.75, 0.45),
  champ(2, '번개 꼬마', ['speed', 'dagger', null, null, null], 1, 0.85, 0.6),
  champ(3, '녹슨 문지기', ['iron', 'spike', null, 'stone', 'web'], 1, 0.5, 0.75),
  champ(4, '포탑 박사', ['vamp', 'turret', 'shuriken', null, 'turretwall'], 1, 0.9, 1),
  champ(5, '벼락 탱크', ['heavy', 'shock', 'hammer', 'coil', 'charge'], 2, 0.85, 1.05),
  champ(6, '독늪 여왕', ['vamp', 'spike', 'saw', 'toxic', 'venom'], 2, 1, 1.15),
  champ(7, '폭파 장인', ['iron', 'bomb', 'fireball', 'reactive', 'bombwall'], 2, 0.65, 0.58),
  champ(8, '수정 처형자', ['glass', 'axe', 'laser', 'mirror', 'shards'], 3, 1.1, 0.98),
  champ(9, '질풍 거미', ['speed', 'boomerang', 'scythe', 'booster', 'web'], 4, 1.3, 1.05),
  champ(10, '대장간 챔피언', ['heavy', 'axe', 'plasma', 'shield', 'meteors'], 4, 1, 0.92),
];

export const champion = (stage: number): Champion => CHAMPIONS[Math.min(CHAMPIONS.length, Math.max(1, stage)) - 1];
