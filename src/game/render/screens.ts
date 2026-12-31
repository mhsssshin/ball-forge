/** battle HUD, forge (workshop) and the dialogs; reads app state and reports taps through `App` */
import { AURA_IDS, BASES, BASE_IDS, CHAMPIONS, MAX_LEVEL, WALL_IDS, WEAPON_IDS, categoryOf, champion, partDef, type Category } from '../sim/data';
import type { Ghost } from '../sim/ghost';
import { BOX_COST, canOpenBox, isFirstFight, levelOf, playerLoadout, upgradeCost, type BoxResult, type OfflineReport, type PvpReward } from '../sim/meta';
import { tierDef, tierIndex, type TierId } from '../sim/rank';
import { DAILY_COINS, DAILY_SCRAP, dailyCleared, dailyGhost, dateKey, seasonDaysLeft, seasonId, type DailyReward } from '../sim/season';
import { cooldown01, maxHpOf } from '../sim/physics';
import type { MatchState, PartId, SaveData, SimState, SlotId, Team } from '../sim/types';
import { IDLE_AURA, drawAura } from './auraArt';
import { drawBall } from './balls';
import { ABILITY_SLOTS, POP_SEC, outlined, type Fx } from './fx';
import { drawPartIcon } from './icons';
import { abilityCells, battleLayout, forgeLayout,gridCards, modalLayout, type Rect, type View } from './layout';
import { drawMiniBall, drawRankGauge, drawReel, drawTierBadge, tierFrame } from './pvpArt';
import { INK, circle, ink } from './shapes';
import { box, type Ui } from './ui';
import { drawWallIcon } from './wallArt';
import { drawWeapon } from './weaponArt';

type C = CanvasRenderingContext2D;

/** wording of the dash, best-of-three, season and daily ghost, kept in one place for translation */
export const TEXT = {
  dash: 'DASH!',
  dashLeft: (n: number, keys: boolean): string => (keys ? `×${n} · D/Shift` : `남은 ×${n}`),
  bestOf3: 'BEST OF 3',
  season: (id: string, days: number): string => `SEASON ${id} · ${days}일 남음`,
  seasonBest: (tier: string, rating: number): string => `시즌 최고 ${tier} · R ${rating}`,
  lastSeason: (id: string, tier: string, rating: number): string => `지난 시즌 ${id} 최고 ${tier} · R ${rating}`,
  settled: '지난 시즌에 정산됨',
  daily: '오늘의 고스트',
  dailyDone: '오늘 완료 ✓',
  dailyPrize: `승리 시 코인 ${DAILY_COINS} · 조각 ${DAILY_SCRAP}`,
  dailyShort: `+${DAILY_COINS}`,
  dailyTitle: '오늘의 도전',
  dailyWon: '도전 성공!',
  dailyLost: '도전 실패…',
  dailyPaid: (coins: number, scrap: number): string => `일일 보상 코인 +${coins} · 조각 +${scrap}`,
  dailyAlready: '오늘 보상은 이미 받았어요',
  dailyLocked: '보상 잠김 · 이기면 받아요',
  dailyAgain: '다시 도전',
};

export type Modal =
  | { kind: 'result'; won: boolean; coins: number; unlocked: number | null; doubled: boolean; pvp?: PvpReward; daily?: DailyReward }
  | { kind: 'box'; result: BoxResult }
  | { kind: 'offline'; report: OfflineReport }
  /** t: seconds spinning; lock: seconds since it stopped, -1 while spinning */
  | { kind: 'roulette'; reel: Ghost[]; t: number; lock: number }
  | { kind: 'profile' };

export const SPIN_SECONDS = 2.6;
export const AUTO_FIGHT_SECONDS = 1;
/** fractional reel position: fast at first, easing to a stop on the last card */
export const reelPos = (length: number, t: number): number => (length - 1) * (1 - (1 - Math.min(1, t / SPIN_SECONDS)) ** 3);

export interface App {
  save: SaveData;
  match: MatchState;
  ads: boolean;
  intro: boolean;
  /** forge: the equip position being filled */
  slot: SlotId;
  pick: PartId;
  /** forge: list offset and its limit, in view units */
  scroll: number;
  scrollMax: number;
  modal: Modal | null;
  fight(): void;
  restart(): void;
  openForge(): void;
  closeForge(): void;
  stage(delta: number): void;
  toggleMode(): void;
  toggleMute(): void;
  selectSlot(slot: SlotId): void;
  choose(id: PartId): void;
  upgrade(pay: 'scrap' | 'coins'): void;
  openBox(): void;
  closeModal(): void;
  equipAndFight(id: PartId): void;
  claimOffline(double: boolean): void;
  doubleCoins(): void;
  /** the ghost being fought, null in a champion match */
  foe: Ghost | null;
  nickname: string;
  online: boolean;
  openPvp(): void;
  startPvp(): void;
  /** wall clock, for the season and the daily ghost */
  now: number;
  /** the date of the daily match being played, null otherwise */
  dailyDate: string | null;
  openDaily(): void;
  /** true while the dash button would do something */
  dashReady: boolean;
  dash(): void;
  /** a mouse and keyboard device: shows the key hint */
  keys: boolean;
  openProfile(): void;
  editNickname(): void;
  rerollNickname(): void;
}

export const SLOTS: { id: SlotId; label: string }[] = [
  { id: 'base', label: '베이스' }, { id: 'wall', label: '벽' }, { id: 'aura', label: '몸' }, { id: 'weapon1', label: '무기1' }, { id: 'weapon2', label: '무기2' },
];
const CATEGORY_KO: Record<Category, string> = { base: '베이스 공', weapon: '무기', aura: '몸에 두르기', wall: '벽 기믹' };
const IDS: Record<Category, readonly PartId[]> = { base: BASE_IDS, weapon: WEAPON_IDS, aura: AURA_IDS, wall: WALL_IDS };
export const categoryOfSlot = (s: SlotId): Category => (s === 'weapon1' || s === 'weapon2' ? 'weapon' : s);
export const idsFor = (s: SlotId): readonly PartId[] => IDS[categoryOfSlot(s)];

function emptyMark(c: C, x: number, y: number, r: number): void {
  c.save();
  circle(c, x, y, r); c.setLineDash([3, 4]); c.lineWidth = 2; c.strokeStyle = '#8a78b8'; c.stroke();
  c.restore();
}

/**
 * The five equipped parts with their real cooldowns: a dark sweep covers what is still charging,
 * a bright rim means ready, and the icon pops when the part goes off. `mine` draws it louder.
 */
function abilityBar(c: C, r: Rect, s: SimState, team: Team, fx: Fx, mine: boolean): void {
  const l = s.loadouts[team];
  abilityCells(r).forEach((cell, i) => {
    const slot = ABILITY_SLOTS[i];
    const id = l[slot];
    const cx = cell.x + cell.w / 2, cy = cell.y + cell.h / 2, R = cell.w / 2;
    if (!id) return emptyMark(c, cx, cy, R * 0.7);
    const ready = cooldown01(s, team, slot);
    const pop = fx.pops[team][slot] / POP_SEC;
    c.save();
    c.translate(cx, cy);
    c.scale(1 + pop * (mine ? 0.3 : 0.15), 1 + pop * (mine ? 0.3 : 0.15));
    circle(c, 0, 0, R); c.fillStyle = '#1b1430'; c.fill();
    drawPartIcon(c, id, 0, 0, R * 0.78);
    if (ready < 1) {
      c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, R, -Math.PI / 2 + ready * Math.PI * 2, Math.PI * 1.5); c.closePath();
      c.fillStyle = '#0b0712b8'; c.fill();
    }
    circle(c, 0, 0, R);
    c.lineWidth = mine ? 2 : 1.5;
    c.strokeStyle = ready >= 1 ? (mine ? '#fff6a8' : '#ffb3bf') : '#5b4a86';
    c.stroke();
    c.restore();
    if (pop > 0) {
      c.globalAlpha = pop;
      circle(c, cx, cy, R + (1 - pop) * (mine ? 9 : 5)); c.lineWidth = mine ? 3 : 2; c.strokeStyle = partDef(id).color; c.stroke();
      c.globalAlpha = 1;
    }
  });
}

function fighterPanel(c: C, r: Rect, name: string, s: SimState, team: Team, fx: Fx, wins: number, need: number, color: string, tier: TierId | null): void {
  const { hp } = s.balls[team];
  const max = maxHpOf(s.loadouts[team]);
  box(c, r, '#2c2342');
  if (tier) {
    tierFrame(c, r, tier, 2, 3);
    drawTierBadge(c, tier, r.x + 17, r.y + 16, 11);
  }
  const nx = tier ? 32 : 10;
  outlined(c, name, r.x + nx, r.y + 16, 16, color, r.w - nx - 10 - (need > 1 ? 40 : 0), 'left');
  if (need > 1) for (let i = 0; i < need; i++) { circle(c, r.x + r.w - 14 - i * 14, r.y + 15, 5); ink(c, i < wins ? '#ffd23f' : '#4a3f66', 2); }
  const bar = { x: r.x + 8, y: r.y + 29, w: r.w - 16, h: 17 };
  box(c, bar, INK, 6, 3);
  const f = Math.max(0, hp / max);
  c.fillStyle = color; c.fillRect(bar.x + 2, bar.y + 2, (bar.w - 4) * f, bar.h - 4);
  c.fillStyle = '#ffffff55'; c.fillRect(bar.x + 2, bar.y + 2, (bar.w - 4) * f, 4);
  outlined(c, `${Math.ceil(hp)} / ${max}`, bar.x + bar.w / 2, bar.y + bar.h / 2 + 1, 13, '#fff', bar.w);
  abilityBar(c, r, s, team, fx, team === 0);
  if (r.h > 90) outlined(c, '베 · 벽 · 몸 · 무1 · 무2', r.x + r.w / 2, r.y + 100, 10, '#b9aed8', r.w - 12);
}

export function drawBattleHud(c: C, v: View, ui: Ui, app: App, fx: Fx): void {
  const L = battleLayout(v);
  const { match: m, save } = app;
  const [pl] = m.sim.loadouts;
  const champ = champion(save.stage);
  if (!app.intro) ui.region('arena', L.arena); // during the intro FIGHT! sits on the arena
  ui.region('player', L.player);
  ui.region('enemy', L.enemy);
  const foe = app.foe;
  fighterPanel(c, L.player, `나 · ${BASES[pl.base].ko}`, m.sim, 0, fx, m.wins[0], m.roundsToWin, '#4de1ff', save.pvp.tier);
  fighterPanel(c, L.enemy, foe ? foe.nickname : champ.name, m.sim, 1, fx, m.wins[1], m.roundsToWin, '#ff4d6a', foe?.tier ?? null);
  // the first fight is always a single round
  const first = !foe && isFirstFight(save);
  // a ranked ghost match cannot be walked away from until it is decided; the daily one is unranked
  const ranked = !!foe && !app.dailyDate && m.phase !== 'matchEnd';
  const locked = (m.phase === 'clash' && !app.intro) || ranked;
  ui.button(c, 'prev', L.prev, '◀', () => app.stage(-1), { disabled: locked || !!foe || save.stage <= 1 });
  ui.button(c, 'next', L.next, '▶', () => app.stage(1), { disabled: locked || !!foe || save.stage >= save.unlocked });
  ui.region('stage', L.stage);
  box(c, { x: L.stage.x + 2, y: L.stage.y + 2, w: L.stage.w - 4, h: L.stage.h - 6 }, '#43336b');
  const sx = L.stage.x + L.stage.w / 2, sy = L.stage.y + L.stage.h / 2 - 1;
  const title = app.dailyDate ? TEXT.dailyTitle : foe ? 'PvP 대전' : 'STAGE';
  const value = foe ? `R ${foe.rating}` : `${save.stage}/${CHAMPIONS.length}`;
  if (L.stage.w < 130) { outlined(c, title, sx, sy - 8, 12, '#fff', L.stage.w - 8); outlined(c, value, sx, sy + 9, 17, '#ffd23f', L.stage.w - 8); }
  else outlined(c, `${title} ${value}`, sx, sy, 18, '#ffd23f', L.stage.w - 10);
  ui.button(c, 'mode', L.mode, save.quick || first ? '빠른 1판' : '3선승', () => app.toggleMode(), { size: 16, disabled: locked || !!foe || first, fill: '#3f6a9a' });
  ui.button(c, 'pvp', L.pvp, 'PvP', () => app.openPvp(), { size: 24, disabled: ranked, fill: '#8a3fc4', sub: `R ${save.pvp.rating}` });
  ui.button(c, 'forge', L.forge, '정비소', () => app.openForge(), { size: 20, disabled: ranked, fill: '#d0662c', sub: canOpenBox(save) ? '상자 가능!' : undefined });
  ui.button(c, 'sound', L.sound, save.muted ? '소리 꺼짐' : '소리', () => app.toggleMute(), { size: 14 });
  ui.button(c, 'dash', L.dash, TEXT.dash, () => app.dash(), { size: 20, disabled: !app.dashReady, fill: app.dashReady ? '#e2452f' : '#5a5668', sub: TEXT.dashLeft(m.dashUsed ? 0 : 1, app.keys) });
  dailyButton(c, ui, L.daily, app, locked || ranked);
}

/** today's ghost in the HUD: who, and whether the reward is still there */
function dailyButton(c: C, ui: Ui, r: Rect, app: App, disabled: boolean): void {
  const date = dateKey(app.now);
  const g = dailyGhost(date);
  const done = dailyCleared(app.save, date);
  ui.button(c, 'daily', r, '', () => app.openDaily(), { disabled, fill: done ? '#3a6a66' : '#b8476f' });
  c.save();
  if (disabled) c.globalAlpha = 0.5;
  const x = r.x + r.w / 2, w = r.w - 10, tall = r.h > 60;
  outlined(c, TEXT.daily, x, r.y + (tall ? 14 : 13), 12, '#fff', w);
  if (tall) outlined(c, `${tierDef(g.tier).name} · ${g.nickname}`, x, r.y + 31, 11, tierDef(g.tier).color, w);
  outlined(c, done ? TEXT.dailyDone : tall ? TEXT.dailyPrize : `${TEXT.dailyShort} ${g.nickname}`, x, r.y + (tall ? 48 : 30), 11, '#ffe9a8', w);
  c.restore();
}

/** the intro card of today's ghost: tap to fight it at once */
export function drawDailyCard(c: C, ui: Ui, r: Rect, app: App, t: number): void {
  const date = dateKey(app.now);
  const g = dailyGhost(date);
  const done = dailyCleared(app.save, date);
  ui.button(c, 'daily-card', r, '', () => app.openDaily(), { fill: done ? '#3a6a66' : '#8d3760' });
  drawMiniBall(c, g.build, r.x + 30, r.y + r.h / 2 - 2, 13, t);
  const x = r.x + 60, w = r.w - 68;
  outlined(c, `${TEXT.daily} · ${g.nickname}`, x, r.y + 17, 13, '#fff', w, 'left');
  outlined(c, `${tierDef(g.tier).name} · R ${g.rating} · ${done ? TEXT.dailyDone : TEXT.dailyPrize}`, x, r.y + 36, 11, '#ffe9a8', w, 'left');
}

/** the player's tier and the way to the next one, shown over the attract fight */
export function drawTierCard(c: C, ui: Ui, r: Rect, app: App): void {
  const rank = app.save.pvp;
  ui.region('tier', r);
  box(c, r, '#2c2342ee');
  tierFrame(c, r, rank.tier, 3, 4);
  drawTierBadge(c, rank.tier, r.x + 26, r.y + r.h / 2, 16);
  const x = r.x + 50, w = r.w - 60;
  outlined(c, `${tierDef(rank.tier).name} · ${app.nickname} · R ${rank.rating}`, x, r.y + 17, 13, tierDef(rank.tier).color, w, 'left');
  drawRankGauge(c, { x, y: r.y + 28, w, h: 18 }, rank);
  const s = app.save.season;
  outlined(c, TEXT.season(seasonId(app.now), seasonDaysLeft(app.now)), x, r.y + 56, 11, '#fff', w, 'left');
  outlined(c, TEXT.seasonBest(tierDef(s.peakTier).name, s.peakRating), x, r.y + 69, 10, '#b9aed8', w, 'left');
}

/** the equipped build, turning, with both weapons and the body part */
function preview(c: C, p: Rect, s: SaveData, t: number, landscape: boolean): void {
  box(c, p, '#3a2c58');
  const cx = p.x + p.w / 2, cy = p.y + p.h / 2 + 4;
  const R = landscape ? Math.min(p.w * 0.17, p.h * 0.19) : p.h * 0.22;
  c.save();
  c.beginPath(); c.rect(p.x + 2, p.y + 2, p.w - 4, p.h - 4); c.clip();
  c.translate(cx, cy);
  circle(c, 0, 0, R * 2.1); c.fillStyle = '#ffb34718'; c.fill();
  c.scale(R / 56, R / 56);
  const state = { ...IDLE_AURA, calm: (t * 3) % 10 };
  if (s.aura) drawAura(c, s.aura, 0, 0, 56, t, 'under', state, false);
  drawBall(c, 0, 0, 56, { base: s.base, look: t });
  if (s.aura) drawAura(c, s.aura, 0, 0, 56, t, 'over', state, false);
  [s.weapon1, s.weapon2].forEach((id, i) => {
    if (id) drawWeapon(c, id, 0, 0, 56, { angle: (i ? Math.PI - t * 1.6 : t * 1.6), timer: t, slot: i });
  });
  c.restore();
  if (s.wall) {
    drawWallIcon(c, s.wall, p.x + 24, p.y + p.h - 22, 15);
    outlined(c, partDef(s.wall).ko, p.x + 8, p.y + p.h - 46, 11, '#fff', 90, 'left');
  }
}

export function drawForge(c: C, v: View, ui: Ui, app: App, t: number): void {
  const L = forgeLayout(v);
  const s = app.save;
  ui.region('title', L.title);
  outlined(c, v.landscape ? '정비소' : '대장간 정비소', L.title.x + L.title.w / 2, L.title.y + L.title.h / 2, 20, '#ffd23f', L.title.w);
  ui.button(c, 'profile', L.profile, '', () => app.openProfile(), { fill: '#43336b' });
  drawTierBadge(c, s.pvp.tier, L.profile.x + 17, L.profile.y + 13, 9);
  outlined(c, app.nickname, L.profile.x + 31, L.profile.y + 13, 12, tierDef(s.pvp.tier).color, L.profile.w - 39, 'left');
  ui.region('preview', L.preview);
  preview(c, L.preview, s, t, v.landscape);
  tierFrame(c, L.preview, s.pvp.tier, 3, 4);
  // the wallet sits inside the preview in portrait and under it in landscape
  if (v.landscape) ui.region('wallet', L.wallet);
  box(c, L.wallet, '#2c2342');
  outlined(c, `코인 ${s.coins} · 조각 ${s.scrap}`, L.wallet.x + L.wallet.w / 2, L.wallet.y + L.wallet.h / 2, v.landscape ? 14 : 11, '#ffe9a8', L.wallet.w - 10);

  SLOTS.forEach(({ id, label }, i) => {
    const r = L.slots[i];
    const part = s[id];
    const active = app.slot === id;
    ui.button(c, `slot-${id}`, r, '', () => app.selectSlot(id), { fill: active ? '#d0662c' : '#463a6c', selected: active });
    outlined(c, label, r.x + r.w / 2, r.y + 12, 11, '#ffe9a8', r.w - 8);
    if (part) drawPartIcon(c, part, r.x + r.w / 2, r.y + 31, 12);
    else emptyMark(c, r.x + r.w / 2, r.y + 31, 10);
    outlined(c, part ? partDef(part).ko : '비었음', r.x + r.w / 2, r.y + 48, 10, part ? '#fff' : '#b9aed8', r.w - 8);
  });

  const category = categoryOfSlot(app.slot);
  const tabs: [Category, SlotId, string][] = [['weapon', app.slot === 'weapon2' ? 'weapon2' : 'weapon1', `무기 ${WEAPON_IDS.length}`], ['aura', 'aura', `몸 ${AURA_IDS.length}`], ['wall', 'wall', `벽 ${WALL_IDS.length}`]];
  tabs.forEach(([cat, slot, label], i) => ui.button(c, `tab-${cat}`, L.tabs[i], label, () => app.selectSlot(slot), { size: 15, selected: category === cat, fill: category === cat ? '#d0662c' : '#54467e' }));

  const ids = idsFor(app.slot);
  const { cards, max } = gridCards(L, ids.length, app.scroll);
  app.scrollMax = max;
  app.scroll = Math.min(max, Math.max(0, app.scroll));
  const g = L.grid;
  c.save();
  c.beginPath(); c.rect(g.x, g.y, g.w, g.h); c.clip();
  ids.forEach((id, i) => {
    const r = cards[i];
    const top = Math.max(r.y, g.y), bottom = Math.min(r.y + r.h, g.y + g.h);
    if (bottom - top < 2) return;
    const owned = s.owned.includes(id);
    const marks = SLOTS.filter((x) => s[x.id] === id).map((x) => (x.id === 'weapon1' ? '1' : x.id === 'weapon2' ? '2' : ''));
    const here = s[app.slot] === id;
    const style = { fill: here ? '#2f8a6a' : app.pick === id ? '#7a66b8' : marks.length ? '#3a6a66' : '#463a6c', selected: app.pick === id, hit: { x: r.x, y: top, w: r.w, h: bottom - top } };
    // a sliver at the edge is drawn but cannot be tapped by accident
    ui.button(c, `part-${id}`, r, '', () => app.choose(id), { ...style, hit: bottom - top < 24 ? { x: 0, y: 0, w: 0, h: 0 } : style.hit });
    c.save();
    if (!owned) c.globalAlpha = 0.45;
    drawPartIcon(c, id, r.x + r.w / 2, r.y + 33, 19);
    c.restore();
    outlined(c, partDef(id).ko, r.x + r.w / 2, r.y + r.h - 15, 11, owned ? '#fff' : '#b9aed8', r.w - 8);
    if (marks.length) outlined(c, marks.join('') ? `장착${marks.join('·')}` : '장착', r.x + 6, r.y + 12, 10, '#b9ffd8', r.w * 0.6, 'left');
    else if (!owned) outlined(c, '잠김', r.x + 6, r.y + 12, 10, '#ff9aa8', r.w * 0.6, 'left');
    if (owned && levelOf(s, id) > 1) outlined(c, `Lv${levelOf(s, id)}`, r.x + r.w - 6, r.y + 12, 10, '#ffe9a8', r.w * 0.4, 'right');
  });
  c.restore();
  if (max > 0) {
    const h = Math.max(24, (g.h * g.h) / (g.h + max));
    box(c, { x: g.x + g.w - 6, y: g.y, w: 6, h: g.h }, '#2c2342', 3, 2);
    box(c, { x: g.x + g.w - 6, y: g.y + (g.h - h) * (app.scroll / max), w: 6, h }, '#ffd23f', 3, 2);
  }

  const owned = s.owned.includes(app.pick);
  const d = partDef(app.pick);
  const lv = levelOf(s, app.pick);
  const slotLabel = SLOTS.find((x) => x.id === app.slot)!.label;
  ui.region('info', L.info);
  box(c, L.info, '#2c2342');
  const ix = L.info.x + L.info.w / 2;
  outlined(c, `${d.ko} (${d.name})${owned ? `  Lv ${lv}/${MAX_LEVEL}` : ''}`, ix, L.info.y + 15, 15, d.color, L.info.w - 12);
  outlined(c, d.trait, ix, L.info.y + 33, 12, '#fff', L.info.w - 12);
  const removable = app.slot === 'weapon2' || app.slot === 'aura' || app.slot === 'wall';
  const hint = !owned ? '파츠 상자에서 획득' : s[app.slot] === app.pick ? (removable ? `${slotLabel}에 장착 중 · 다시 누르면 해제` : `${slotLabel}에 장착 중`) : `카드를 누르면 ${slotLabel}에 장착`;
  outlined(c, `${CATEGORY_KO[categoryOf(app.pick)]} · ${hint}`, ix, L.info.y + 49, 11, '#b9aed8', L.info.w - 12);

  const top = lv >= MAX_LEVEL;
  const cost = upgradeCost(lv);
  ui.button(c, 'up-scrap', L.upScrap, top ? '최대 레벨' : '강화', () => app.upgrade('scrap'), { size: 14, sub: top ? undefined : `조각 ${cost.scrap}`, disabled: !owned || top || s.scrap < cost.scrap, fill: '#2f8a6a' });
  ui.button(c, 'up-coins', L.upCoins, top ? '최대 레벨' : '강화', () => app.upgrade('coins'), { size: 14, sub: top ? undefined : `코인 ${cost.coins}`, disabled: !owned || top || s.coins < cost.coins, fill: '#2f8a6a' });
  const free = !s.firstBox && s.wins > 0;
  ui.button(c, 'box', L.box, '파츠 상자', () => app.openBox(), { size: 16, sub: free ? '첫 상자 무료!' : `코인 ${BOX_COST}`, disabled: !canOpenBox(s), fill: '#b8476f' });
  ui.button(c, 'pvp', L.pvp, 'PvP', () => app.openPvp(), { size: 18, fill: '#8a3fc4' });
  ui.button(c, 'back', L.back, '전투', () => app.closeForge(), { size: 18, fill: '#d0662c' });
}

export function drawModal(c: C, v: View, ui: Ui, app: App, t: number): void {
  const m = app.modal;
  if (!m) return;
  const L = modalLayout(v, m.kind === 'offline' ? 372 : (m.kind === 'result' && m.pvp) || m.kind === 'roulette' || m.kind === 'profile' ? 340 : 300);
  const s = app.save;
  c.fillStyle = '#0b0712bb';
  c.fillRect(0, 0, v.W, v.H);
  ui.region('dim', { x: 0, y: 0, w: 0, h: 0 }, 1);
  box(c, L.panel, '#3a2c58', 20, 6);
  const cx = L.panel.x + L.panel.w / 2, y = L.panel.y, w = L.panel.w - 24;
  const [main, left, right] = L.buttons;
  const wide = { x: left.x, y: left.y, w: right.x + right.w - left.x, h: left.h };
  if (m.kind === 'roulette') {
    const locked = m.lock >= 0;
    outlined(c, locked ? 'LOCK!' : '상대 찾는 중…', cx, y + 30, locked ? 32 * (1 + Math.max(0, 0.2 - m.lock)) : 22, locked ? '#ffd23f' : '#fff', w);
    outlined(c, TEXT.bestOf3, cx, y + 50, 10, '#b9ffd8', w);
    const win = { x: L.panel.x + 16, y: y + 60, w: L.panel.w - 32, h: 144 };
    ui.region('reel', win, 1);
    drawReel(c, win, m.reel, reelPos(m.reel.length, m.t), t, locked);
    if (locked) ui.button(c, 'pvp-fight', main, '싸우기!', () => app.startPvp(), { size: 24, fill: '#e2452f' }, 1);
    else {
      ui.button(c, 'pvp-skip', main, '스킵 (즉시 대전)', () => app.startPvp(), { size: 18, fill: '#8a3fc4' }, 1);
      ui.button(c, 'pvp-cancel', wide, '취소', () => app.restart(), { size: 15 }, 1);
    }
  } else if (m.kind === 'profile') {
    outlined(c, '내 프로필', cx, y + 28, 22, '#ffd23f', w);
    drawTierBadge(c, s.pvp.tier, cx, y + 72, 24);
    outlined(c, app.nickname, cx, y + 112, 20, '#fff', w);
    outlined(c, `${tierDef(s.pvp.tier).name} · R ${s.pvp.rating} · ${s.pvp.wins}승 ${s.pvp.losses}패`, cx, y + 134, 13, tierDef(s.pvp.tier).color, w);
    drawRankGauge(c, { x: L.panel.x + 20, y: y + 145, w: L.panel.w - 40, h: 18 }, s.pvp);
    outlined(c, app.online ? '온라인 고스트 연결됨' : '이 기기에 저장 · 연습 고스트 사용', cx, y + 171, 10, '#b9aed8', w);
    outlined(c, TEXT.season(seasonId(app.now), seasonDaysLeft(app.now)), cx, y + 186, 11, '#fff', w);
    outlined(c, TEXT.seasonBest(tierDef(s.season.peakTier).name, s.season.peakRating), cx, y + 199, 10, '#ffe9a8', w);
    const last = s.season.last;
    if (last) outlined(c, TEXT.lastSeason(last.id, tierDef(last.peakTier).name, last.peakRating), cx, y + 211, 10, '#b9aed8', w);
    ui.button(c, 'nick-edit', main, '닉네임 직접 입력', () => app.editNickname(), { size: 18, fill: '#3f6a9a' }, 1);
    ui.button(c, 'nick-random', left, '랜덤 닉네임', () => app.rerollNickname(), { size: 14 }, 1);
    ui.button(c, 'profile-close', right, '닫기', () => app.closeModal(), { size: 16 }, 1);
  } else if (m.kind === 'result' && m.pvp) {
    const p = m.pvp;
    outlined(c, m.won ? 'PvP 승리!' : 'PvP 패배…', cx, y + 34, 34, m.won ? '#ffd23f' : '#9fb4ff', w);
    drawBall(c, cx, y + 89, 26, { base: s.base, hurt: m.won ? 0 : 0.9 });
    outlined(c, `vs ${app.foe?.nickname ?? ''}  ·  코인 +${m.coins}${m.doubled ? ' (2배)' : ''}`, cx, y + 131, 14, '#ffe9a8', w);
    outlined(c, `레이팅 ${p.delta >= 0 ? '+' : ''}${p.delta} → ${s.pvp.rating}`, cx, y + 154, 18, p.delta >= 0 ? '#4de1ff' : '#ff9aa8', w);
    const moved = tierIndex(p.tierAfter) - tierIndex(p.tierBefore);
    drawTierBadge(c, p.tierAfter, L.panel.x + 34, y + 179, 11);
    outlined(c, moved > 0 ? `승급! ${tierDef(p.tierAfter).name}` : moved < 0 ? `강등 · ${tierDef(p.tierAfter).name}` : tierDef(p.tierAfter).name, cx, y + 179, 14, tierDef(p.tierAfter).color, w - 60);
    drawRankGauge(c, { x: L.panel.x + 20, y: y + 192, w: L.panel.w - 40, h: 18 }, s.pvp);
    ui.button(c, 'pvp-again', main, '다시 PvP', () => app.openPvp(), { size: 21, fill: '#8a3fc4' }, 1);
    ui.button(c, 'result-forge', left, '정비소', () => app.openForge(), { size: 16 }, 1);
    if (app.ads && !m.doubled) ui.button(c, 'ad-double', right, '광고: 코인 2배', () => app.doubleCoins(), { size: 14, fill: '#3f6a9a' }, 1);
    else ui.button(c, 'retry', right, '챔피언 전투', () => app.restart(), { size: 15 }, 1);
  } else if (m.kind === 'result' && m.daily) {
    const d = m.daily;
    const done = dailyCleared(s, dateKey(app.now));
    outlined(c, m.won ? TEXT.dailyWon : TEXT.dailyLost, cx, y + 36, 36, m.won ? '#ffd23f' : '#9fb4ff', w);
    drawBall(c, cx, y + 102, 30, { base: s.base, hurt: m.won ? 0 : 0.9 });
    outlined(c, d.claimed ? TEXT.dailyPaid(d.coins, d.scrap) : m.won ? TEXT.dailyAlready : TEXT.dailyLocked, cx, y + 148, 15, '#ffe9a8', w);
    outlined(c, `vs ${app.foe?.nickname ?? ''} · ${done ? TEXT.dailyDone : TEXT.dailyPrize}`, cx, y + 170, 12, '#fff', w);
    if (done) ui.button(c, 'retry', main, '챔피언 전투', () => app.restart(), { size: 20, fill: '#d0662c' }, 1);
    else ui.button(c, 'daily-again', main, TEXT.dailyAgain, () => app.openDaily(), { size: 21, fill: '#b8476f' }, 1);
    ui.button(c, 'result-forge', left, '정비소', () => app.openForge(), { size: 16 }, 1);
    if (done) ui.button(c, 'daily-again', right, TEXT.dailyAgain, () => app.openDaily(), { size: 16 }, 1);
    else ui.button(c, 'retry', right, '챔피언 전투', () => app.restart(), { size: 15 }, 1);
  } else if (m.kind === 'result') {
    outlined(c, m.won ? '승리!' : '패배…', cx, y + 36, 42, m.won ? '#ffd23f' : '#9fb4ff', w);
    const l = playerLoadout(s);
    drawBall(c, cx, y + 102, 30, { base: l.base, hurt: m.won ? 0 : 0.9 });
    outlined(c, `코인 +${m.coins}${m.doubled ? ' (2배)' : ''}  ·  보유 ${s.coins}`, cx, y + 148, 15, '#ffe9a8', w);
    outlined(c, m.unlocked ? `새 챔피언 도전: STAGE ${m.unlocked}` : m.won ? '챔피언 격파!' : '파츠나 강화를 바꿔 다시 도전!', cx, y + 170, 13, '#fff', w);
    const free = m.won && !s.firstBox;
    if (free) ui.button(c, 'result-box', main, '파츠 상자 열기 (무료)', () => app.openBox(), { size: 19, fill: '#b8476f' }, 1);
    else ui.button(c, 'retry', main, m.unlocked ? '다음 상대와 전투' : '재도전', () => app.restart(), { size: 21, fill: '#d0662c' }, 1);
    ui.button(c, 'result-forge', left, '정비소', () => app.openForge(), { size: 16 }, 1);
    if (app.ads && !m.doubled) ui.button(c, 'ad-double', right, '광고: 코인 2배', () => app.doubleCoins(), { size: 14, fill: '#3f6a9a' }, 1);
    else if (free) ui.button(c, 'retry', right, '바로 전투', () => app.restart(), { size: 16 }, 1);
    else ui.button(c, 'result-box', right, s.firstBox || s.wins === 0 ? `상자 ${BOX_COST}` : '무료 상자', () => app.openBox(), { size: 16, disabled: !canOpenBox(s), fill: '#b8476f' }, 1);
  } else if (m.kind === 'box') {
    const { id, duplicate, scrap } = m.result;
    const d = partDef(id);
    outlined(c, duplicate ? '중복 파츠' : 'NEW 파츠!', cx, y + 30, 28, duplicate ? '#b9aed8' : '#ffd23f', w);
    c.save();
    c.translate(cx, y + 92);
    for (let i = 0; i < 10; i++) {
      const a = t + (i * Math.PI) / 5;
      c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, 56, a, a + 0.28); c.closePath(); c.fillStyle = '#ffd23f33'; c.fill();
    }
    c.restore();
    drawPartIcon(c, id, cx, y + 92, 36);
    outlined(c, `${d.ko} · ${CATEGORY_KO[categoryOf(id)]}`, cx, y + 143, 18, d.color, w);
    outlined(c, duplicate ? `조각 +${scrap} (강화에 사용)` : d.trait, cx, y + 168, 13, '#fff', w);
    if (!duplicate) ui.button(c, 'equip-fight', main, '장착하고 전투!', () => app.equipAndFight(id), { size: 20, fill: '#d0662c' }, 1);
    else ui.button(c, 'box-ok', main, '확인', () => app.closeModal(), { size: 20, fill: '#d0662c' }, 1);
    ui.button(c, 'result-forge', left, '정비소', () => app.openForge(), { size: 16 }, 1);
    ui.button(c, 'box-close', right, '닫기', () => app.closeModal(), { size: 16 }, 1);
  } else {
    const r = m.report;
    const delta = r.ratingAfter - r.ratingBefore;
    const tier = tierDef(r.tierAfter);
    outlined(c, 'PvP 방어 리포트', cx, y + 28, 24, '#ffd23f', w);
    drawBall(c, cx, y + 70, 22, { base: s.base });
    drawTierBadge(c, r.tierAfter, cx + 56, y + 70, 16);
    outlined(c, `${Math.floor(r.minutes / 60)}시간 ${r.minutes % 60}분 동안 방어`, cx, y + 108, 13, '#fff', w);
    outlined(c, `${r.wins}승 ${r.losses}패`, cx, y + 130, 22, '#4de1ff', w);
    outlined(c, `레이팅 ${delta >= 0 ? '+' : ''}${delta} → ${r.ratingAfter}`, cx, y + 154, 15, delta >= 0 ? '#b9ffd8' : '#ff9aa8', w);
    outlined(c, `상대: ${r.rivals.join(', ')}`, cx, y + 174, 11, '#b9aed8', w);
    outlined(c, `코인 +${r.coins} · 조각 +${r.scrap}${r.boxes ? ` · 상자 ${r.boxes}개` : ''}`, cx, y + 195, 15, '#ffe9a8', w);
    const up = tierIndex(r.tierAfter) > tierIndex(r.tierBefore);
    const down = tierIndex(r.tierAfter) < tierIndex(r.tierBefore);
    outlined(c, r.settled ? TEXT.settled : up ? `승급! ${tier.name}` : down ? `강등 · ${tier.name}` : `${tier.name} · 방어 보상 ×${tierDef(r.tierBefore).bonus}`, cx, y + 215, 13, tier.color, w);
    // a settled report is already inside the ranking, which the new season has since reset
    const after = r.settled ? s.pvp : { rating: r.ratingAfter, wins: s.pvp.wins + r.wins, losses: s.pvp.losses + r.losses, tier: r.tierAfter };
    drawRankGauge(c, { x: L.panel.x + 20, y: y + 227, w: L.panel.w - 40, h: 18 }, after);
    ui.button(c, 'claim', main, '받기', () => app.claimOffline(false), { size: 21, fill: '#d0662c' }, 1);
    ui.button(c, 'claim-double', wide, app.ads ? '광고 보고 2배 받기' : '2배 받기 (체험)', () => app.claimOffline(true), { size: 14, fill: '#3f6a9a' }, 1);
  }
}
