import type { BaseId, GimmickId, Loadout, PartId, WeaponId } from './types';

export interface BaseDef { id: BaseId; name: string; ko: string; hp: number; mass: number; speed: number; trait: string; color: string; dark: string; light: string }
export interface PartDef<T> { id: T; name: string; ko: string; trait: string; color: string }

export const BASES: Record<BaseId, BaseDef> = {
  heavy: { id: 'heavy', name: 'Heavy', ko: '돌격', hp: 120, mass: 1.6, speed: 0.9, trait: '충돌 넉백 +35%', color: '#ff6a3d', dark: '#b8361f', light: '#ffc08a' },
  speed: { id: 'speed', name: 'Speed', ko: '스피드', hp: 85, mass: 0.75, speed: 1.35, trait: '고속 바운스', color: '#ffd23f', dark: '#c78a0c', light: '#fff3a8' },
  iron: { id: 'iron', name: 'Iron', ko: '철벽', hp: 150, mass: 2.0, speed: 0.78, trait: '충돌 피해 -25% · 반사', color: '#93a5bd', dark: '#4f5d75', light: '#dfe8f5' },
  glass: { id: 'glass', name: 'Glass', ko: '유리', hp: 70, mass: 0.85, speed: 1.15, trait: '주는 피해 +45%', color: '#62dcf0', dark: '#2289b8', light: '#d8fbff' },
  vamp: { id: 'vamp', name: 'Vampire', ko: '흡혈', hp: 100, mass: 1.0, speed: 1.0, trait: '피해의 18% 회복', color: '#c0397f', dark: '#6b1650', light: '#ff8fc4' },
};

export const WEAPONS: Record<WeaponId, PartDef<WeaponId>> = {
  blade: { id: 'blade', name: 'Blade', ko: '회전 칼날', trait: '명중할수록 빨라지고 강해짐', color: '#dfe8f5' },
  axe: { id: 'axe', name: 'Axe', ko: '스윙 도끼', trait: '느리지만 묵직한 한 방', color: '#ff9a4d' },
  spike: { id: 'spike', name: 'Spike', ko: '독 가시', trait: '닿으면 중독 지속 피해', color: '#8ee04a' },
  turret: { id: 'turret', name: 'Turret', ko: '미니 포탑', trait: '2.2초마다 조준 사격', color: '#8fb4ff' },
  shock: { id: 'shock', name: 'Shock', ko: '전기 고리', trait: '주기적 근거리 전기 펄스', color: '#7ef7ff' },
  bomb: { id: 'bomb', name: 'Bomb', ko: '폭탄', trait: '주기·충돌 누적 폭발', color: '#ff5d6c' },
};

export const GIMMICKS: Record<GimmickId, PartDef<GimmickId>> = {
  shards: { id: 'shards', name: 'Shards', ko: '유리 파편', trait: '벽에 부딪히면 파편 3개', color: '#bff3ff' },
  venom: { id: 'venom', name: 'Venom', ko: '독 장판', trait: '벽 충돌 지점에 독 웅덩이', color: '#8ee04a' },
  charge: { id: 'charge', name: 'Charge', ko: '차지', trait: '안 부딪힌 만큼 다음 한 방 강화', color: '#ffd23f' },
  web: { id: 'web', name: 'Web', ko: '감속 거미줄', trait: '밟으면 1.5초 -35% 감속', color: '#e6e1f5' },
  split: { id: 'split', name: 'Split', ko: '분열체', trait: '체력 50% 이하 디코이 1개', color: '#d48bff' },
};

export const BASE_IDS = Object.keys(BASES) as BaseId[];
export const WEAPON_IDS = Object.keys(WEAPONS) as WeaponId[];
export const GIMMICK_IDS = Object.keys(GIMMICKS) as GimmickId[];
export const MAX_LEVEL = 5;

export const partDef = (id: PartId): { name: string; ko: string; trait: string; color: string } =>
  (BASES as Record<string, BaseDef>)[id] ?? (WEAPONS as Record<string, PartDef<WeaponId>>)[id] ?? (GIMMICKS as Record<string, PartDef<GimmickId>>)[id];

export interface Champion { stage: number; name: string; loadout: Loadout }

const champ = (stage: number, name: string, base: BaseId, weapon: WeaponId, gimmick: GimmickId | null, lv: number, hpScale: number, dmgScale: number): Champion => ({
  stage, name, loadout: { base, weapon, gimmick, levels: { base: lv, weapon: lv, gimmick: lv }, hpScale, dmgScale },
});

/** ten champions, each a unique build, getting steadily stronger */
export const CHAMPIONS: Champion[] = [
  champ(1, '콩알 유리', 'glass', 'spike', null, 1, 0.8, 0.5),
  champ(2, '번개 꼬마', 'speed', 'blade', null, 1, 0.9, 0.65),
  champ(3, '녹슨 문지기', 'iron', 'spike', 'web', 1, 0.8, 0.72),
  champ(4, '포탑 박사', 'vamp', 'turret', 'shards', 1, 0.95, 0.82),
  champ(5, '벼락 탱크', 'heavy', 'shock', 'charge', 2, 0.92, 0.84),
  champ(6, '독늪 여왕', 'vamp', 'spike', 'venom', 2, 1.05, 0.92),
  champ(7, '폭파 장인', 'iron', 'bomb', 'split', 2, 0.95, 0.92),
  champ(8, '수정 처형자', 'glass', 'axe', 'shards', 3, 1.05, 0.92),
  champ(9, '질풍 거미', 'speed', 'shock', 'web', 4, 1.45, 1.35),
  champ(10, '대장간 챔피언', 'heavy', 'axe', 'split', 4, 1.2, 1.05),
];

export const champion = (stage: number): Champion => CHAMPIONS[Math.min(CHAMPIONS.length, Math.max(1, stage)) - 1];
