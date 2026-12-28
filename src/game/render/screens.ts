/** battle HUD, forge (workshop) and the dialogs; reads app state and reports taps through `App` */
import { BASES, BASE_IDS, CHAMPIONS, GIMMICKS, GIMMICK_IDS, MAX_LEVEL, WEAPONS, WEAPON_IDS, champion, partDef } from '../sim/data';
import { BOX_COST, canOpenBox, levelOf, playerLoadout, upgradeCost, type BoxResult, type OfflineReport } from '../sim/meta';
import { maxHpOf } from '../sim/physics';
import type { Loadout, MatchState, PartId, SaveData } from '../sim/types';
import { INK, circle, drawBall, drawGimmick, drawPartIcon, drawWeapon, ink } from './balls';
import { outlined } from './fx';
import { battleLayout, forgeLayout, modalLayout, type Rect, type View } from './layout';
import { box, type Ui } from './ui';

type C = CanvasRenderingContext2D;
export type Tab = 'base' | 'weapon' | 'gimmick';
export type Modal =
  | { kind: 'result'; won: boolean; coins: number; unlocked: number | null; doubled: boolean }
  | { kind: 'box'; result: BoxResult }
  | { kind: 'offline'; report: OfflineReport };

export interface App {
  save: SaveData;
  match: MatchState;
  ads: boolean;
  intro: boolean;
  tab: Tab;
  pick: PartId;
  modal: Modal | null;
  fight(): void;
  restart(): void;
  openForge(): void;
  closeForge(): void;
  stage(delta: number): void;
  toggleMode(): void;
  toggleMute(): void;
  choose(id: PartId): void;
  upgrade(pay: 'scrap' | 'coins'): void;
  openBox(): void;
  closeModal(): void;
  equipAndFight(id: PartId): void;
  claimOffline(double: boolean): void;
  doubleCoins(): void;
}

function fighterPanel(c: C, r: Rect, name: string, l: Loadout, hp: number, max: number, wins: number, need: number, color: string): void {
  box(c, r, '#2c2342');
  const tall = r.h > 90;
  const lv = l.levels;
  outlined(c, name, r.x + 10, r.y + 16, 16, color, r.w - 20 - (need > 1 ? 40 : 0), 'left');
  if (need > 1) for (let i = 0; i < need; i++) { circle(c, r.x + r.w - 14 - i * 14, r.y + 15, 5); ink(c, i < wins ? '#ffd23f' : '#4a3f66', 2); }
  const bar = { x: r.x + 8, y: r.y + 29, w: r.w - 16, h: 17 };
  box(c, bar, INK, 6, 3);
  const f = Math.max(0, hp / max);
  c.fillStyle = color; c.fillRect(bar.x + 2, bar.y + 2, (bar.w - 4) * f, bar.h - 4);
  c.fillStyle = '#ffffff55'; c.fillRect(bar.x + 2, bar.y + 2, (bar.w - 4) * f, 4);
  outlined(c, `${Math.ceil(hp)} / ${max}`, bar.x + bar.w / 2, bar.y + bar.h / 2 + 1, 13, '#fff', bar.w);
  const parts: [PartId, number][] = [[l.base, lv.base], [l.weapon, lv.weapon]];
  if (l.gimmick) parts.push([l.gimmick, lv.gimmick]);
  if (tall) {
    const step = (r.w - 16) / 3;
    parts.forEach(([id, level], i) => {
      const x = r.x + 8 + step * i + step / 2;
      drawPartIcon(c, id, x, r.y + 70, Math.min(19, step / 2 - 2));
      outlined(c, `Lv${level}`, x, r.y + 99, 11, '#ffe9a8', step);
    });
  } else {
    const y = r.y + r.h - 12, step = (r.w - 16) / 3;
    parts.forEach(([id, level], i) => {
      const x = r.x + 8 + step * i;
      if (r.h > 66) { drawPartIcon(c, id, x + 11, y + 1, 10); outlined(c, `${partDef(id).ko} ${level}`, x + 25, y + 2, 12, '#ffe9a8', step - 29, 'left'); }
      else outlined(c, `${partDef(id).ko} ${level}`, x + step / 2, y + 1, 11, '#ffe9a8', step - 4);
    });
  }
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

export function drawForge(c: C, v: View, ui: Ui, app: App, t: number): void {
  const L = forgeLayout(v);
  const s = app.save;
  ui.region('title', L.title);
  outlined(c, '대장간 정비소', L.title.x + L.title.w / 2, L.title.y + L.title.h / 2, 22, '#ffd23f', L.title.w);
  ui.region('wallet', L.wallet);
  box(c, L.wallet, '#2c2342');
  outlined(c, `코인 ${s.coins}  ·  조각 ${s.scrap}`, L.wallet.x + L.wallet.w / 2, L.wallet.y + L.wallet.h / 2, 16, '#ffe9a8', L.wallet.w - 12);

  // live rotating preview of the equipped build
  const p = L.preview;
  ui.region('preview', p);
  box(c, p, '#3a2c58');
  const cx = p.x + p.w / 2, cy = p.y + p.h / 2 - 6;
  const R = Math.min(p.w, p.h) * 0.17;
  c.save();
  circle(c, cx, cy, R * 2.3); c.fillStyle = '#ffb34722'; c.fill();
  c.translate(cx, cy);
  c.scale(R / 40, R / 40);
  drawBall(c, 0, 0, 40, { base: s.base, look: t });
  drawWeapon(c, s.weapon, 0, 0, 40, t * (s.weapon === 'axe' ? 2.6 : s.weapon === 'blade' ? 4 : 1.2), (t % 2) / 2);
  c.restore();
  if (s.gimmick) drawGimmick(c, s.gimmick, p.x + 26, p.y + p.h - 28, 18);
  outlined(c, `${BASES[s.base].ko} + ${WEAPONS[s.weapon].ko}${s.gimmick ? ` + ${GIMMICKS[s.gimmick].ko}` : ''}`, cx, p.y + p.h - 12, 12, '#fff', p.w - (s.gimmick ? 92 : 12));

  const tabs: [Tab, string][] = [['base', '베이스 공'], ['weapon', '무기'], ['gimmick', '벽 기믹']];
  tabs.forEach(([id, label], i) => ui.button(c, `tab-${id}`, L.tabs[i], label, () => { app.tab = id; app.pick = id === 'gimmick' ? (s.gimmick ?? 'shards') : s[id]; }, { size: 16, selected: app.tab === id, fill: app.tab === id ? '#d0662c' : '#54467e' }));

  const ids: PartId[] = app.tab === 'base' ? BASE_IDS : app.tab === 'weapon' ? WEAPON_IDS : GIMMICK_IDS;
  ids.forEach((id, i) => {
    const r = L.cards[i];
    const owned = s.owned.includes(id);
    const on = s.base === id || s.weapon === id || s.gimmick === id;
    ui.button(c, `part-${id}`, r, '', () => app.choose(id), { fill: on ? '#2f8a6a' : app.pick === id ? '#7a66b8' : '#463a6c', selected: app.pick === id });
    c.save();
    if (!owned) c.globalAlpha = 0.3;
    drawPartIcon(c, id, r.x + r.w / 2, r.y + r.h * 0.38, Math.min(r.w, r.h) * 0.29);
    c.restore();
    outlined(c, partDef(id).ko, r.x + r.w / 2, r.y + r.h - 22, 12, owned ? '#fff' : '#b9aed8', r.w - 10);
    if (on) outlined(c, '장착', r.x + 24, r.y + 14, 11, '#b9ffd8');
    else if (!owned) outlined(c, '잠김', r.x + 24, r.y + 14, 11, '#ff9aa8');
    if (owned) outlined(c, `Lv${levelOf(s, id)}`, r.x + r.w - 20, r.y + 14, 11, '#ffe9a8');
  });

  const owned = s.owned.includes(app.pick);
  const d = partDef(app.pick);
  const lv = levelOf(s, app.pick);
  ui.region('info', L.info);
  box(c, L.info, '#2c2342');
  const ix = L.info.x + L.info.w / 2;
  outlined(c, `${d.ko} (${d.name})${owned ? `  Lv ${lv}/${MAX_LEVEL}` : ''}`, ix, L.info.y + 18, 16, d.color, L.info.w - 12);
  outlined(c, d.trait, ix, L.info.y + 39, 13, '#fff', L.info.w - 12);
  outlined(c, !owned ? '파츠 상자에서 획득' : app.tab === 'base' ? '레벨당 최대 체력 +8%' : app.tab === 'weapon' ? '레벨당 무기 피해 +12%' : s.gimmick === app.pick ? '장착 중 · 카드를 다시 누르면 해제' : '레벨당 기믹 효과 +12%', ix, L.info.y + 56, 11, '#b9aed8', L.info.w - 12);

  const max = lv >= MAX_LEVEL;
  const cost = upgradeCost(lv);
  ui.button(c, 'up-scrap', L.upScrap, max ? '최대 레벨' : '강화', () => app.upgrade('scrap'), { size: 15, sub: max ? undefined : `조각 ${cost.scrap}`, disabled: !owned || max || s.scrap < cost.scrap, fill: '#2f8a6a' });
  ui.button(c, 'up-coins', L.upCoins, max ? '최대 레벨' : '강화', () => app.upgrade('coins'), { size: 15, sub: max ? undefined : `코인 ${cost.coins}`, disabled: !owned || max || s.coins < cost.coins, fill: '#2f8a6a' });
  const free = !s.firstBox && s.wins > 0;
  ui.button(c, 'box', L.box, '파츠 상자', () => app.openBox(), { size: 17, sub: free ? '첫 상자 무료!' : `코인 ${BOX_COST}`, disabled: !canOpenBox(s), fill: '#b8476f' });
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
    drawPartIcon(c, id, cx, y + 92, 38);
    outlined(c, d.ko, cx, y + 143, 20, d.color, w);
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
