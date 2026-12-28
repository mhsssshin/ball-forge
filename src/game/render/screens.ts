/** battle HUD, forge (workshop) and the dialogs; reads app state and reports taps through `App` */
import { AURA_IDS, BASES, BASE_IDS, CHAMPIONS, MAX_LEVEL, WALL_IDS, WEAPON_IDS, categoryOf, champion, partDef, type Category } from '../sim/data';
import { BOX_COST, canOpenBox, levelOf, playerLoadout, upgradeCost, type BoxResult, type OfflineReport } from '../sim/meta';
import { maxHpOf } from '../sim/physics';
import type { Loadout, MatchState, PartId, SaveData, SlotId } from '../sim/types';
import { IDLE_AURA, drawAura } from './auraArt';
import { drawBall } from './balls';
import { outlined } from './fx';
import { drawPartIcon } from './icons';
import { battleLayout, forgeLayout, gridCards, modalLayout, type Rect, type View } from './layout';
import { INK, circle, ink } from './shapes';
import { box, type Ui } from './ui';
import { drawWallIcon } from './wallArt';
import { drawWeapon } from './weaponArt';

type C = CanvasRenderingContext2D;
export type Modal =
  | { kind: 'result'; won: boolean; coins: number; unlocked: number | null; doubled: boolean }
  | { kind: 'box'; result: BoxResult }
  | { kind: 'offline'; report: OfflineReport };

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

/** the five equipped parts in one row */
function partRow(c: C, x: number, y: number, w: number, s: number, parts: (PartId | null)[]): void {
  const step = w / parts.length;
  parts.forEach((id, i) => {
    const cx = x + step * i + step / 2;
    if (id) drawPartIcon(c, id, cx, y, s);
    else emptyMark(c, cx, y, s * 0.7);
  });
}

function fighterPanel(c: C, r: Rect, name: string, l: Loadout, hp: number, max: number, wins: number, need: number, color: string): void {
  box(c, r, '#2c2342');
  outlined(c, name, r.x + 10, r.y + 16, 16, color, r.w - 20 - (need > 1 ? 40 : 0), 'left');
  if (need > 1) for (let i = 0; i < need; i++) { circle(c, r.x + r.w - 14 - i * 14, r.y + 15, 5); ink(c, i < wins ? '#ffd23f' : '#4a3f66', 2); }
  const bar = { x: r.x + 8, y: r.y + 29, w: r.w - 16, h: 17 };
  box(c, bar, INK, 6, 3);
  const f = Math.max(0, hp / max);
  c.fillStyle = color; c.fillRect(bar.x + 2, bar.y + 2, (bar.w - 4) * f, bar.h - 4);
  c.fillStyle = '#ffffff55'; c.fillRect(bar.x + 2, bar.y + 2, (bar.w - 4) * f, 4);
  outlined(c, `${Math.ceil(hp)} / ${max}`, bar.x + bar.w / 2, bar.y + bar.h / 2 + 1, 13, '#fff', bar.w);
  const tall = r.h > 90;
  const s = Math.min(tall ? 17 : r.h > 70 ? 11 : 10, (r.w - 16) / 10 - 1);
  partRow(c, r.x + 8, tall ? r.y + 74 : r.y + r.h - 14, Math.min(r.w - 16, tall ? r.w - 16 : 220), s, [l.base, l.wall, l.aura, l.weapon1, l.weapon2]);
  if (tall) outlined(c, '베 · 벽 · 몸 · 무1 · 무2', r.x + r.w / 2, r.y + 100, 10, '#b9aed8', r.w - 12);
}

export function drawBattleHud(c: C, v: View, ui: Ui, app: App): void {
  const L = battleLayout(v);
  const { match: m, save } = app;
  const [a, b] = m.sim.balls;
  const [pl, el] = m.sim.loadouts;
  const champ = champion(save.stage);
  if (!app.intro) ui.region('arena', L.arena); // during the intro FIGHT! sits on the arena
  ui.region('player', L.player);
  ui.region('enemy', L.enemy);
  fighterPanel(c, L.player, `나 · ${BASES[pl.base].ko}`, pl, a.hp, maxHpOf(pl), m.wins[0], m.roundsToWin, '#4de1ff');
  fighterPanel(c, L.enemy, champ.name, el, b.hp, maxHpOf(el), m.wins[1], m.roundsToWin, '#ff4d6a');
  const locked = m.phase === 'clash' && !app.intro;
  ui.button(c, 'prev', L.prev, '◀', () => app.stage(-1), { disabled: locked || save.stage <= 1 });
  ui.button(c, 'next', L.next, '▶', () => app.stage(1), { disabled: locked || save.stage >= save.unlocked });
  ui.region('stage', L.stage);
  box(c, { x: L.stage.x + 2, y: L.stage.y + 2, w: L.stage.w - 4, h: L.stage.h - 6 }, '#43336b');
  const sx = L.stage.x + L.stage.w / 2, sy = L.stage.y + L.stage.h / 2 - 1;
  if (L.stage.w < 130) { outlined(c, 'STAGE', sx, sy - 8, 12, '#fff', L.stage.w - 8); outlined(c, `${save.stage}/${CHAMPIONS.length}`, sx, sy + 9, 17, '#ffd23f', L.stage.w - 8); }
  else outlined(c, `STAGE ${save.stage}/${CHAMPIONS.length}`, sx, sy, 18, '#ffd23f', L.stage.w - 10);
  ui.button(c, 'mode', L.mode, save.quick ? '빠른 1판' : '3선승', () => app.toggleMode(), { size: 16, disabled: locked, fill: '#3f6a9a' });
  ui.button(c, 'forge', L.forge, '정비소', () => app.openForge(), { size: 20, fill: '#d0662c', sub: canOpenBox(save) ? '상자 열기 가능!' : undefined });
  ui.button(c, 'sound', L.sound, save.muted ? '소리 꺼짐' : '소리', () => app.toggleMute(), { size: 14 });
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
  outlined(c, '대장간 정비소', L.title.x + L.title.w / 2, L.title.y + L.title.h / 2, 20, '#ffd23f', L.title.w);
  ui.region('preview', L.preview);
  preview(c, L.preview, s, t, v.landscape);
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
  ui.button(c, 'back', L.back, '전투', () => app.closeForge(), { size: 18, fill: '#d0662c' });
}

export function drawModal(c: C, v: View, ui: Ui, app: App, t: number): void {
  const m = app.modal;
  if (!m) return;
  const L = modalLayout(v);
  const s = app.save;
  c.fillStyle = '#0b0712bb';
  c.fillRect(0, 0, v.W, v.H);
  ui.region('dim', { x: 0, y: 0, w: 0, h: 0 }, 1);
  box(c, L.panel, '#3a2c58', 20, 6);
  const cx = L.panel.x + L.panel.w / 2, y = L.panel.y, w = L.panel.w - 24;
  const [main, left, right] = L.buttons;
  if (m.kind === 'result') {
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
    outlined(c, '방어 아레나 결과', cx, y + 34, 24, '#ffd23f', w);
    drawBall(c, cx, y + 92, 28, { base: s.base });
    outlined(c, `${Math.floor(r.minutes / 60)}시간 ${r.minutes % 60}분 동안 방어`, cx, y + 136, 14, '#fff', w);
    outlined(c, `${r.wins}승 ${r.losses}패`, cx, y + 158, 20, '#4de1ff', w);
    outlined(c, `코인 +${r.coins}${r.boxes ? ` · 상자 ${r.boxes}개` : ''}`, cx, y + 180, 15, '#ffe9a8', w);
    ui.button(c, 'claim', main, '받기', () => app.claimOffline(false), { size: 21, fill: '#d0662c' }, 1);
    if (app.ads) ui.button(c, 'claim-double', left, '광고: 2배 받기', () => app.claimOffline(true), { size: 14, fill: '#3f6a9a' }, 1);
  }
}
