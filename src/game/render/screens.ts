/** battle HUD, forge (workshop) and the dialogs; reads app state and reports taps through `App` */
import { AURA_IDS, BASE_IDS, CHAMPIONS, MAX_LEVEL, WALL_IDS, WEAPON_IDS, categoryOf, champion, partDef, type Category } from '../sim/data';
import type { Ghost } from '../sim/ghost';
import { BOX_COST, canOpenBox, levelOf, playerLoadout, upgradeCost, type BoxResult, type OfflineReport, type PvpReward, type WinStreak } from '../sim/meta';
import { tierDef, tierIndex, type TierId } from '../sim/rank';
import { nextMilestone, nextReturnTeaser } from '../sim/retention';
import { dailyCleared, dailyGhost, dateKey, seasonDaysLeft, seasonId, type DailyReward } from '../sim/season';
import { cooldown01, maxHpOf } from '../sim/physics';
import type { MatchState, PartId, RoundEntry, SaveData, SimState, SlotId, Team } from '../sim/types';
import { drawPresetChips, drawPresetModal, drawRoundResult, stripShown } from './presetArt';
import { IDLE_AURA, drawAura } from './auraArt';
import { drawBall } from './balls';
import { ABILITY_SLOTS, FONT, POP_SEC, outlined, wrapText, type Fx } from './fx';
import { drawPartIcon } from './icons';
import { STRIP_BAND, abilityCells, battleLayout, forgeLayout,gridCards, modalLayout, type Rect, type View } from './layout';
import { drawMiniBall, drawRankGauge, drawReel, drawTierBadge, tierFrame } from './pvpArt';
import { INK, circle, ink } from './shapes';
import { CATEGORY_LABELS, SLOT_LABELS, TEXT, rewardText, unlockText, winStreakText } from './strings';
import { drawSettings, gearButton } from './settingsArt';
import { box, roundPath, type Ui } from './ui';
import { champName, partName, partTrait, tierName } from '../i18n';
import { drawWallIcon } from './wallArt';
import { drawWeapon } from './weaponArt';

type C = CanvasRenderingContext2D;

export type Modal =
  | { kind: 'result'; won: boolean; coins: number; unlocked: number | null; doubled: boolean; streak?: WinStreak; pvp?: PvpReward; daily?: DailyReward; rescue?: boolean; /** absent for a one-round match */ rounds?: RoundEntry[]; wins?: [number, number] }
  /** the dialog of the active preset; swap: the first of two presets picked to trade places */
  | { kind: 'preset'; swap: number | null; sure: boolean }
  | { kind: 'preset-new' }
  | { kind: 'box'; result: BoxResult }
  | { kind: 'offline'; report: OfflineReport }
  /** t: seconds spinning; lock: seconds since it stopped, -1 while spinning */
  | { kind: 'roulette'; reel: Ghost[]; t: number; lock: number }
  | { kind: 'profile' }
  | { kind: 'settings' };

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
  openSettings(): void;
  closeSettings(): void;
  setLanguage(lang: 'en' | 'ko'): void;
  selectSlot(slot: SlotId): void;
  choose(id: PartId): void;
  upgrade(pay: 'scrap' | 'coins'): void;
  openBox(): void;
  closeModal(): void;
  equipAndFight(id: PartId): void;
  claimOffline(double: boolean): void;
  doubleCoins(): void;
  secondChance(): void;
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
  claimCheckin(): void;
  /** what the check-in just paid, while the card still celebrates it */
  claim: { coins: number; scrap: number; t: number } | null;
  /** true while the dash button would do something */
  dashReady: boolean;
  dash(): void;
  /** a mouse and keyboard device: shows the key hint */
  keys: boolean;
  openProfile(): void;
  editNickname(): void;
  rerollNickname(): void;
  /** a chip of the forge: selects that preset, or opens its dialog when it already is */
  tapPreset(i: number): void;
  openPreset(): void;
  openPresetNew(): void;
  addPreset(copy: boolean): void;
  editPresetName(): void;
  deletePreset(): void;
  swapTap(i: number): void;
  /** the build for the round being counted down */
  pickRound(i: number): void;
}

export const SLOTS: { id: SlotId }[] = (['base', 'wall', 'aura', 'weapon1', 'weapon2'] as const).map((id) => ({ id }));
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

/** a glassy health bar: lit top, shaded foot, quarter ticks and a bright leading edge */
function hpFill(c: C, r: Rect, f: number, color: string): void {
  const w = r.w * Math.min(1, f);
  c.fillStyle = color; c.fillRect(r.x, r.y, w, r.h);
  const g = c.createLinearGradient(0, r.y, 0, r.y + r.h);
  g.addColorStop(0, '#ffffff66'); g.addColorStop(0.45, '#ffffff00'); g.addColorStop(1, '#00000050');
  c.fillStyle = g; c.fillRect(r.x, r.y, w, r.h);
  c.fillStyle = '#150d1c55';
  for (let i = 1; i < 4; i++) c.fillRect(r.x + (r.w * i) / 4 - 0.5, r.y, 1, r.h);
  if (f > 0 && f < 1) { c.fillStyle = '#ffffffcc'; c.fillRect(r.x + w - 2, r.y, 2, r.h); }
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
  const narrow = r.h > 90;
  outlined(c, name, r.x + nx, r.y + 16, 16, color, r.w - nx - 8 - (need > 1 && !narrow ? 40 : 0), 'left');
  if (need > 1) for (let i = 0; i < need; i++) {
    const px = narrow ? r.x + r.w / 2 + 14 + i * 17 : r.x + r.w - 14 - i * 14;
    circle(c, px, narrow ? r.y + 105 : r.y + 15, narrow ? 6 : 5); ink(c, i < wins ? '#ffd23f' : '#4a3f66', 2);
  }
  const bar = { x: r.x + 8, y: r.y + 28, w: r.w - 16, h: 19 };
  box(c, bar, INK, 6, 3);
  const f = Math.max(0, hp / max);
  hpFill(c, { x: bar.x + 2, y: bar.y + 2, w: bar.w - 4, h: bar.h - 4 }, f, color);
  outlined(c, `${Math.ceil(hp)} / ${max}`, bar.x + bar.w / 2, bar.y + bar.h / 2 + 1, 15, '#fff', bar.w);
  abilityBar(c, r, s, team, fx, team === 0);
  if (narrow && need > 1) outlined(c, TEXT.wins, r.x + r.w / 2 - 2, r.y + 106, FONT.label, '#b9aed8', r.w / 2 - 8, 'right');
}

export function drawBattleHud(c: C, v: View, ui: Ui, app: App, fx: Fx): void {
  const L = battleLayout(v);
  const { match: m, save } = app;
  const [pl] = m.sim.loadouts;
  const champ = champion(save.stage);
  // the round choice lies over the top of the arena, which leaves that band to it
  const band = stripShown(app) ? STRIP_BAND : 0;
  if (!app.intro) ui.region('arena', { ...L.arena, y: L.arena.y + band, h: L.arena.h - band }); // during the intro FIGHT! sits on the arena
  ui.region('player', L.player);
  ui.region('enemy', L.enemy);
  const foe = app.foe;
  fighterPanel(c, L.player, TEXT.you(partName(pl.base)), m.sim, 0, fx, m.wins[0], m.roundsToWin, '#4de1ff', save.pvp.tier);
  fighterPanel(c, L.enemy, foe ? foe.nickname : champName(champ.stage), m.sim, 1, fx, m.wins[1], m.roundsToWin, '#ff4d6a', foe?.tier ?? null);
  // a ranked ghost match cannot be walked away from until it is decided; the daily one is unranked
  const ranked = !!foe && !app.dailyDate && m.phase !== 'matchEnd';
  const locked = (m.phase === 'clash' && !app.intro) || ranked;
  ui.button(c, 'prev', L.prev, '◀', () => app.stage(-1), { disabled: locked || !!foe || save.stage <= 1 });
  ui.button(c, 'next', L.next, '▶', () => app.stage(1), { disabled: locked || !!foe || save.stage >= save.unlocked });
  ui.region('stage', L.stage);
  box(c, { x: L.stage.x + 2, y: L.stage.y + 2, w: L.stage.w - 4, h: L.stage.h - 6 }, '#43336b');
  const sx = L.stage.x + L.stage.w / 2, sy = L.stage.y + L.stage.h / 2 - 1;
  const title = app.dailyDate ? TEXT.dailyTitle : foe ? TEXT.pvp : TEXT.stage;
  const value = foe ? `R ${foe.rating}` : `${save.stage}/${CHAMPIONS.length}`;
  if (L.stage.w < 130) { outlined(c, title, sx, sy - 8, FONT.label, '#fff', L.stage.w - 6); outlined(c, value, sx, sy + 9, 17, '#ffd23f', L.stage.w - 6); }
  else outlined(c, `${title} ${value}`, sx, sy, 18, '#ffd23f', L.stage.w - 10);
  // goal bar along the bottom of the stage box: how close the next play time reward is
  const goal = nextMilestone(save, app.now);
  if (goal) {
    const bw = L.stage.w - 16, by = L.stage.y + L.stage.h - 10;
    c.fillStyle = INK; c.fillRect(L.stage.x + 8, by, bw, 4);
    c.fillStyle = '#5dffb0'; c.fillRect(L.stage.x + 8, by, bw * goal.ratio, 4);
  }
  // the match rule and the round; the one-round test switch lives in the settings
  ui.region('mode', L.mode);
  box(c, { x: L.mode.x + 2, y: L.mode.y + 2, w: L.mode.w - 4, h: L.mode.h - 6 }, '#3f6a9a');
  const mx = L.mode.x + L.mode.w / 2, my = L.mode.y + L.mode.h / 2 - 1;
  const single = m.roundsToWin === 1;
  outlined(c, single ? TEXT.quick : TEXT.bestOf5, mx, my - (single ? 0 : 9), 15, '#fff', L.mode.w - 10);
  if (!single) outlined(c, TEXT.roundNo(m.round), mx, my + 10, 13, '#ffe9a8', L.mode.w - 10);
  ui.button(c, 'pvp', L.pvp, TEXT.pvp, () => app.openPvp(), { size: 24, disabled: ranked, fill: '#8a3fc4', sub: `R ${save.pvp.rating}` });
  ui.button(c, 'forge', L.forge, TEXT.forge, () => app.openForge(), { size: 20, disabled: ranked, fill: '#d0662c', sub: canOpenBox(save) ? TEXT.crateReady : undefined });
  gearButton(c, ui, 'gear', L.sound, () => app.openSettings());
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
  outlined(c, TEXT.daily, x, r.y + (tall ? 15 : 13), tall ? 13 : FONT.label, '#fff', w);
  if (tall) outlined(c, `${tierName(g.tier)} · ${g.nickname}`, x, r.y + 35, FONT.label, tierDef(g.tier).color, w);
  outlined(c, done ? TEXT.dailyDone : tall ? TEXT.dailyPrize : `${TEXT.dailyShort} ${g.nickname}`, x, r.y + (tall ? 55 : 30), FONT.label, '#ffe9a8', w);
  c.restore();
}

/** the intro card of today's ghost: tap to fight it at once */
export function drawDailyCard(c: C, ui: Ui, r: Rect, app: App, t: number): void {
  const date = dateKey(app.now);
  const g = dailyGhost(date);
  const done = dailyCleared(app.save, date);
  ui.button(c, 'daily-card', r, '', () => app.openDaily(), { fill: done ? '#3a6a66' : '#8d3760' });
  drawMiniBall(c, g.build, r.x + 30, r.y + r.h / 2 - 2, 13, t);
  const x = r.x + 56, w = r.w - 64;
  outlined(c, `${TEXT.daily} · ${g.nickname}`, x, r.y + 13, 14, '#fff', w, 'left');
  outlined(c, `${tierName(g.tier)} · R ${g.rating} · ${done ? TEXT.dailyDone : TEXT.dailyPrize}`, x, r.y + 29, FONT.label, '#ffe9a8', w, 'left');
}

/** one line: the next play time reward, with a bar that fills toward it */
export function drawMilestoneChip(c: C, ui: Ui, r: Rect, app: App, layer = 0): void {
  ui.region('milestone', r, layer);
  const m = nextMilestone(app.save, app.now);
  box(c, r, '#1b1430', 8, 2);
  if (m && m.ratio > 0) { c.fillStyle = '#2f8a6a'; c.fillRect(r.x + 2, r.y + 2, (r.w - 4) * m.ratio, r.h - 4); }
  outlined(c, m ? TEXT.milestone(m.next.min, rewardText(m.next)) : TEXT.milestoneDone, r.x + r.w / 2, r.y + r.h / 2 + 0.5, FONT.label, '#ffe9a8', r.w - 8);
}

/** seconds the paid amount stays on the card after a claim */
export const CLAIM_SECONDS = 1.6;

/** the daily check-in: one tap collects it, afterwards the card tells what tomorrow brings */
export function drawCheckinCard(c: C, ui: Ui, r: Rect, app: App, t: number): void {
  const d = nextReturnTeaser(app.save, app.now);
  const unlock = unlockText(d.unlock);
  const x = r.x + r.w / 2, w = r.w - 16;
  const lines = (...rows: [string, number, string][]): void => rows.forEach(([s, size, color], i) => outlined(c, s, x, r.y + 12 + i * 15.5, size, color, w));
  if (!d.claimed) {
    ui.button(c, 'checkin', r, '', () => app.claimCheckin(), { fill: Math.sin(t * 5) > 0 ? '#2f9a6e' : '#2a8a62' });
    const title = d.today.milestone ? TEXT.checkinBonus(d.today.streak) : TEXT.checkinOpen(d.today.streak);
    return lines([title, 14, '#fff'], [TEXT.prize(d.today.coins, d.today.scrap), 15, '#ffd23f'], [TEXT.next(unlock), FONT.label, '#d8ffe9']);
  }
  ui.region('checkin', r);
  box(c, { x: r.x + 2, y: r.y + 2, w: r.w - 4, h: r.h - 6 }, '#2c2342ee');
  if (app.claim) {
    const pop = Math.max(0, app.claim.t / CLAIM_SECONDS - 0.8) * 5;
    outlined(c, TEXT.prize(app.claim.coins, app.claim.scrap), x, r.y + 19, 20 + pop * 6, '#ffd23f', w);
    outlined(c, TEXT.wallet(app.save.coins, app.save.scrap), x, r.y + 41, FONT.body, '#ffe9a8', w);
    return;
  }
  lines([TEXT.checkinDone(d.today.streak), FONT.label, '#b9ffd8'], [TEXT.tomorrow(d.tomorrow.coins, d.tomorrow.scrap, d.tomorrow.streak), FONT.body, '#ffe9a8'], [TEXT.missed(unlock), FONT.label, '#d9cff2']);
}

/** the player's tier and the way to the next one, shown over the attract fight */
export function drawTierCard(c: C, ui: Ui, r: Rect, app: App): void {
  const rank = app.save.pvp;
  ui.region('tier', r);
  box(c, r, '#2c2342ee');
  tierFrame(c, r, rank.tier, 3, 4);
  drawTierBadge(c, rank.tier, r.x + 26, r.y + r.h / 2, 16);
  const x = r.x + 50, w = r.w - 60;
  outlined(c, `${tierName(rank.tier)} · ${app.nickname} · R ${rank.rating}`, x, r.y + 14, 13, tierDef(rank.tier).color, w, 'left');
  drawRankGauge(c, { x, y: r.y + 22, w, h: 18 }, rank);
  const s = app.save.season;
  const streak = app.save.winStreak;
  outlined(c, TEXT.season(seasonId(app.now), seasonDaysLeft(app.now)), x, r.y + 48, FONT.label, '#fff', w, 'left');
  if (streak > 1) outlined(c, TEXT.winStreak(streak), x + w, r.y + 48, FONT.label, '#ffd23f', w * 0.38, 'right');
  outlined(c, TEXT.seasonBest(tierName(s.peakTier), s.peakRating), x, r.y + 61, FONT.label, '#b9aed8', w, 'left');
}

const NOTICE_LINE = 15;

/** what online ghosts publish, in small print centred in `r`; shown wherever a first upload can start */
export function drawGhostNotice(c: C, ui: Ui, r: Rect, layer = 0): void {
  ui.region('notice', r, layer);
  // over the attract fight it needs a backing of its own
  if (!layer) box(c, r, '#2c2342ee', 10, 3);
  const w = r.w - 10;
  const lines = wrapText(c, TEXT.ghostNotice, FONT.label, w);
  lines.forEach((line, i) => outlined(c, line, r.x + r.w / 2, r.y + r.h / 2 + (i - (lines.length - 1) / 2) * NOTICE_LINE, FONT.label, '#d9cff2', w));
}

/** the equipped build, turning, with both weapons and the body part */
function preview(c: C, p: Rect, s: SaveData, t: number, landscape: boolean): void {
  box(c, p, '#3a2c58');
  const cx = p.x + p.w / 2, cy = p.y + p.h / 2 + 4;
  const R = landscape ? Math.min(p.w * 0.17, p.h * 0.19) : p.h * 0.22;
  c.save();
  c.beginPath(); c.rect(p.x + 2, p.y + 2, p.w - 4, p.h - 4); c.clip();
  c.translate(cx, cy);
  // forge spotlight and a pedestal under the ball
  const light = c.createRadialGradient(0, -R * 0.4, R * 0.3, 0, 0, R * 2.4);
  light.addColorStop(0, '#ffd28a55'); light.addColorStop(0.55, '#ffb34720'); light.addColorStop(1, '#ffb34700');
  circle(c, 0, 0, R * 2.4); c.fillStyle = light; c.fill();
  for (const [dy, rx, fill] of [[1.34, 1.55, '#150d1c'], [1.24, 1.5, '#6d5f8f'], [1.2, 1.25, '#8a7cb0']] as const) {
    c.beginPath(); c.ellipse(0, R * dy, R * rx, R * rx * 0.22, 0, 0, Math.PI * 2); c.fillStyle = fill; c.fill();
  }
  c.beginPath(); c.ellipse(0, R * 1.16, R * 0.85, R * 0.15, 0, 0, Math.PI * 2); c.fillStyle = '#00000066'; c.fill();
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
    outlined(c, partName(s.wall), p.x + 8, p.y + p.h - 46, FONT.label, '#fff', p.w - 16, 'left');
  }
}

export function drawForge(c: C, v: View, ui: Ui, app: App, t: number): void {
  const L = forgeLayout(v);
  const s = app.save;
  ui.region('title', L.title);
  outlined(c, TEXT.forgeTitle, L.title.x + L.title.w / 2, L.title.y + L.title.h / 2, 20, '#ffd23f', L.title.w);
  ui.button(c, 'profile', L.profile, '', () => app.openProfile(), { fill: '#43336b' });
  // beside the gear the chip is narrow: the badge goes first, then the end of a long name
  c.font = `bold ${FONT.label}px Arial, system-ui, sans-serif`;
  const badge = c.measureText(app.nickname).width <= L.profile.w - 33;
  if (badge) drawTierBadge(c, s.pvp.tier, L.profile.x + 17, L.profile.y + 13, 9);
  const nameX = badge ? 29 : 7, nameW = L.profile.w - nameX - (badge ? 4 : 7);
  let name = app.nickname;
  while (name.length > 1 && c.measureText(name === app.nickname ? name : `${name}…`).width > nameW) name = name.slice(0, -1);
  outlined(c, name === app.nickname ? name : `${name}…`, L.profile.x + nameX, L.profile.y + 13, FONT.label, tierDef(s.pvp.tier).color, nameW, 'left');
  gearButton(c, ui, 'gear', L.gear, () => app.openSettings());
  drawPresetChips(c, ui, L.chips, app);
  ui.region('preview', L.preview);
  preview(c, L.preview, s, t, v.landscape);
  tierFrame(c, L.preview, s.pvp.tier, 3, 4);
  ui.region('wallet', L.wallet);
  box(c, L.wallet, '#2c2342');
  outlined(c, TEXT.wallet(s.coins, s.scrap), L.wallet.x + L.wallet.w / 2, L.wallet.y + L.wallet.h / 2, v.landscape ? 15 : FONT.label, '#ffe9a8', L.wallet.w - 10);

  SLOTS.forEach(({ id }, i) => {
    const label = SLOT_LABELS[id];
    const r = L.slots[i];
    const part = s[id];
    const active = app.slot === id;
    ui.button(c, `slot-${id}`, r, '', () => app.selectSlot(id), { fill: active ? '#d0662c' : '#463a6c', selected: active });
    outlined(c, label, r.x + r.w / 2, r.y + 12, FONT.label, '#ffe9a8', r.w - 6);
    if (part) drawPartIcon(c, part, r.x + r.w / 2, r.y + 31, 12);
    else emptyMark(c, r.x + r.w / 2, r.y + 31, 10);
    outlined(c, part ? partName(part) : TEXT.emptySlot, r.x + r.w / 2, r.y + 48, FONT.label, part ? '#fff' : '#b9aed8', r.w - 6);
  });

  const category = categoryOfSlot(app.slot);
  const [weaponTab, bodyTab, wallTab] = TEXT.tabs(WEAPON_IDS.length, AURA_IDS.length, WALL_IDS.length);
  const tabs: [Category, SlotId, string][] = [['weapon', app.slot === 'weapon2' ? 'weapon2' : 'weapon1', weaponTab], ['aura', 'aura', bodyTab], ['wall', 'wall', wallTab]];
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
    // a plate tinted with the part colour seats the icon
    circle(c, r.x + r.w / 2, r.y + 33, 25);
    c.fillStyle = '#150d1c55'; c.fill();
    c.lineWidth = 1.5; c.strokeStyle = partDef(id).color + (owned ? '99' : '33'); c.stroke();
    if (!owned) c.globalAlpha = 0.45;
    drawPartIcon(c, id, r.x + r.w / 2, r.y + 33, 19);
    c.restore();
    outlined(c, partName(id), r.x + r.w / 2, r.y + r.h - 16, FONT.label, owned ? '#fff' : '#b9aed8', r.w - 6);
    if (marks.length) outlined(c, TEXT.equippedMark(marks.join('·').replace(/^·|·$/g, '')), r.x + 6, r.y + 12, FONT.label, '#b9ffd8', r.w * 0.6, 'left');
    else if (!owned) outlined(c, TEXT.locked, r.x + 6, r.y + 12, FONT.label, '#ff9aa8', r.w * 0.7, 'left');
    if (owned && levelOf(s, id) > 1) outlined(c, TEXT.lvShort(levelOf(s, id)), r.x + r.w - 6, r.y + 12, FONT.label, '#ffe9a8', r.w * 0.35, 'right');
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
  const slotLabel = SLOT_LABELS[app.slot];
  ui.region('info', L.info);
  box(c, L.info, '#2c2342');
  const ix = L.info.x + L.info.w / 2;
  outlined(c, `${partName(app.pick)}${owned ? `  ${TEXT.level(lv, MAX_LEVEL)}` : ''}`, ix, L.info.y + 14, 16, d.color, L.info.w - 12);
  outlined(c, partTrait(app.pick), ix, L.info.y + 32, FONT.body, '#fff', L.info.w - 12);
  const removable = app.slot === 'weapon2' || app.slot === 'aura' || app.slot === 'wall';
  const hint = !owned ? TEXT.getFromCrate : s[app.slot] === app.pick ? TEXT.equippedIn(slotLabel, removable) : TEXT.tapToEquip(slotLabel);
  outlined(c, `${CATEGORY_LABELS[categoryOf(app.pick)]} · ${hint}`, ix, L.info.y + 49, FONT.label, '#b9aed8', L.info.w - 12);

  const top = lv >= MAX_LEVEL;
  const cost = upgradeCost(lv);
  ui.button(c, 'up-scrap', L.upScrap, top ? TEXT.maxLevel : TEXT.upgrade, () => app.upgrade('scrap'), { size: 14, sub: top ? undefined : TEXT.scrapCost(cost.scrap), disabled: !owned || top || s.scrap < cost.scrap, fill: '#2f8a6a' });
  ui.button(c, 'up-coins', L.upCoins, top ? TEXT.maxLevel : TEXT.upgrade, () => app.upgrade('coins'), { size: 14, sub: top ? undefined : TEXT.coinCost(cost.coins), disabled: !owned || top || s.coins < cost.coins, fill: '#2f8a6a' });
  const free = !s.firstBox && s.wins > 0;
  ui.button(c, 'box', L.box, TEXT.crate, () => app.openBox(), { size: 16, sub: free ? TEXT.firstFree : TEXT.coinCost(BOX_COST), disabled: !canOpenBox(s), fill: '#b8476f' });
  ui.button(c, 'pvp', L.pvp, TEXT.pvp, () => app.openPvp(), { size: 18, fill: '#8a3fc4' });
  ui.button(c, 'back', L.back, TEXT.battle, () => app.closeForge(), { size: 18, fill: '#d0662c' });
}

export function drawModal(c: C, v: View, ui: Ui, app: App, t: number): void {
  const m = app.modal;
  if (!m) return;
  if (m.kind === 'settings') return drawSettings(c, v, ui, app);
  if (m.kind === 'preset' || m.kind === 'preset-new') return drawPresetModal(c, v, ui, app, m);
  const rounds = m.kind === 'result' ? m.rounds : undefined;
  const streakLine = m.kind === 'result' && m.streak ? winStreakText(m.streak) : '';
  // the win streak gets a line of its own, only when there is one
  // results carry the play time chip on a line above the buttons
  const chip = m.kind === 'result' ? 22 : 0;
  // the second chance gets a row of its own above the usual buttons
  const rescue = m.kind === 'result' && m.rescue ? 60 : 0;
  const L = modalLayout(v, (m.kind === 'offline' ? 372 : m.kind === 'result' && m.pvp ? 340 : m.kind === 'roulette' || m.kind === 'profile' ? 376 : 300) + (streakLine ? 20 : 0) + chip + rescue);
  const s = app.save;
  c.fillStyle = '#0b0712bb';
  c.fillRect(0, 0, v.W, v.H);
  ui.region('dim', { x: 0, y: 0, w: 0, h: 0 }, 1);
  box(c, L.panel, '#3a2c58', 20, 6);
  // warm light falling on the header of the dialog
  const head = c.createRadialGradient(L.panel.x + L.panel.w / 2, L.panel.y, 10, L.panel.x + L.panel.w / 2, L.panel.y, L.panel.w * 0.7);
  head.addColorStop(0, '#ffb34736'); head.addColorStop(1, '#ffb34700');
  roundPath(c, { x: L.panel.x + 4, y: L.panel.y + 4, w: L.panel.w - 8, h: L.panel.h * 0.6 }, 16);
  c.fillStyle = head; c.fill();
  const cx = L.panel.x + L.panel.w / 2, y = L.panel.y, w = L.panel.w - 24;
  const [main, left, right] = L.buttons;
  const wide = { x: left.x, y: left.y, w: right.x + right.w - left.x, h: left.h };
  // a match of more than one round shows its rounds where the ball would be
  const roundStrip = (top: number): boolean => {
    if (!rounds || m.kind !== 'result') return false;
    drawRoundResult(c, ui, { x: L.panel.x + 16, y: top, w: L.panel.w - 32, h: 70 }, rounds, m.wins!);
    return true;
  };
  if (chip) drawMilestoneChip(c, ui, { x: main.x, y: main.y - rescue - 22, w: main.w, h: 18 }, app, 1);
  if (rescue) ui.button(c, 'second-chance', { x: main.x, y: main.y - rescue, w: main.w, h: main.h }, TEXT.rescue, () => app.secondChance(), { size: 20, sub: TEXT.rescueSub, fill: '#2f8a6a' }, 1);
  if (m.kind === 'roulette') {
    const locked = m.lock >= 0;
    outlined(c, locked ? TEXT.locking : TEXT.searching, cx, y + 30, locked ? 32 * (1 + Math.max(0, 0.2 - m.lock)) : 22, locked ? '#ffd23f' : '#fff', w);
    outlined(c, TEXT.bestOf5, cx, y + 50, FONT.body, '#b9ffd8', w);
    const win = { x: L.panel.x + 16, y: y + 60, w: L.panel.w - 32, h: 144 };
    ui.region('reel', win, 1);
    drawReel(c, win, m.reel, reelPos(m.reel.length, m.t), t, locked);
    drawGhostNotice(c, ui, { x: L.panel.x + 8, y: y + 205, w: L.panel.w - 16, h: 46 }, 1);
    if (locked) ui.button(c, 'pvp-fight', main, TEXT.fightNow, () => app.startPvp(), { size: 24, fill: '#e2452f' }, 1);
    else {
      ui.button(c, 'pvp-skip', main, TEXT.skip, () => app.startPvp(), { size: 18, fill: '#8a3fc4' }, 1);
      ui.button(c, 'pvp-cancel', wide, TEXT.cancel, () => app.restart(), { size: 15 }, 1);
    }
  } else if (m.kind === 'profile') {
    outlined(c, TEXT.profile, cx, y + 24, 22, '#ffd23f', w);
    drawTierBadge(c, s.pvp.tier, cx, y + 58, 18);
    outlined(c, app.nickname, cx, y + 91, 20, '#fff', w);
    outlined(c, `${tierName(s.pvp.tier)} · R ${s.pvp.rating} · ${TEXT.record(s.pvp.wins, s.pvp.losses)}`, cx, y + 111, FONT.body, tierDef(s.pvp.tier).color, w);
    drawRankGauge(c, { x: L.panel.x + 20, y: y + 121, w: L.panel.w - 40, h: 18 }, s.pvp);
    outlined(c, app.online ? TEXT.online : TEXT.offline, cx, y + 149, FONT.label, '#b9aed8', w);
    outlined(c, TEXT.season(seasonId(app.now), seasonDaysLeft(app.now)), cx, y + 164, FONT.body, '#fff', w);
    outlined(c, TEXT.seasonBest(tierName(s.season.peakTier), s.season.peakRating), cx, y + 179, FONT.label, '#ffe9a8', w);
    const last = s.season.last;
    if (last) outlined(c, TEXT.lastSeason(last.id, tierName(last.peakTier), last.peakRating), cx, y + 194, FONT.label, '#b9aed8', w);
    drawGhostNotice(c, ui, { x: L.panel.x + 8, y: y + 205, w: L.panel.w - 16, h: 46 }, 1);
    ui.button(c, 'nick-edit', main, TEXT.editName, () => app.editNickname(), { size: 18, fill: '#3f6a9a' }, 1);
    ui.button(c, 'nick-random', left, TEXT.randomName, () => app.rerollNickname(), { size: 14 }, 1);
    ui.button(c, 'profile-close', right, TEXT.close, () => app.closeModal(), { size: 16 }, 1);
  } else if (m.kind === 'result' && m.pvp) {
    const p = m.pvp;
    outlined(c, m.won ? TEXT.pvpWon : TEXT.pvpLost, cx, y + 34, 34, m.won ? '#ffd23f' : '#9fb4ff', w);
    if (!roundStrip(y + 53)) drawBall(c, cx, y + 89, 26, { base: s.base, hurt: m.won ? 0 : 0.9 });
    outlined(c, `${TEXT.vs(app.foe?.nickname ?? '')}  ·  ${TEXT.coins(m.coins, m.doubled)}`, cx, y + 131, 14, '#ffe9a8', w);
    outlined(c, TEXT.rating(p.delta, s.pvp.rating), cx, y + 154, 18, p.delta >= 0 ? '#4de1ff' : '#ff9aa8', w);
    const moved = tierIndex(p.tierAfter) - tierIndex(p.tierBefore);
    drawTierBadge(c, p.tierAfter, L.panel.x + 34, y + 179, 11);
    outlined(c, moved > 0 ? TEXT.promoted(tierName(p.tierAfter)) : moved < 0 ? TEXT.demoted(tierName(p.tierAfter)) : tierName(p.tierAfter), cx, y + 179, 14, tierDef(p.tierAfter).color, w - 60);
    drawRankGauge(c, { x: L.panel.x + 20, y: y + 192, w: L.panel.w - 40, h: 18 }, s.pvp);
    if (streakLine) outlined(c, streakLine, cx, y + 223, FONT.body, '#ffd23f', w);
    ui.button(c, 'pvp-again', main, TEXT.pvpAgain, () => app.openPvp(), { size: 21, fill: '#8a3fc4' }, 1);
    ui.button(c, 'result-forge', left, TEXT.forge, () => app.openForge(), { size: 16 }, 1);
    if (app.ads && !m.doubled) ui.button(c, 'ad-double', right, TEXT.adDouble, () => app.doubleCoins(), { size: 14, fill: '#3f6a9a' }, 1);
    else ui.button(c, 'retry', right, TEXT.champion, () => app.restart(), { size: 15 }, 1);
  } else if (m.kind === 'result' && m.daily) {
    const d = m.daily;
    const done = dailyCleared(s, dateKey(app.now));
    outlined(c, m.won ? TEXT.dailyWon : TEXT.dailyLost, cx, y + 36, 36, m.won ? '#ffd23f' : '#9fb4ff', w);
    if (!roundStrip(y + 62)) drawBall(c, cx, y + 102, 30, { base: s.base, hurt: m.won ? 0 : 0.9 });
    outlined(c, d.claimed ? TEXT.dailyPaid(d.coins, d.scrap) : m.won ? TEXT.dailyAlready : TEXT.dailyLocked, cx, y + 148, 15, '#ffe9a8', w);
    outlined(c, `${TEXT.vs(app.foe?.nickname ?? '')} · ${done ? TEXT.dailyDone : TEXT.dailyPrize}`, cx, y + 170, 12, '#fff', w);
    if (done) ui.button(c, 'retry', main, TEXT.champion, () => app.restart(), { size: 20, fill: '#d0662c' }, 1);
    else ui.button(c, 'daily-again', main, TEXT.dailyAgain, () => app.openDaily(), { size: 21, fill: '#b8476f' }, 1);
    ui.button(c, 'result-forge', left, TEXT.forge, () => app.openForge(), { size: 16 }, 1);
    if (done) ui.button(c, 'daily-again', right, TEXT.dailyAgain, () => app.openDaily(), { size: 16 }, 1);
    else ui.button(c, 'retry', right, TEXT.champion, () => app.restart(), { size: 15 }, 1);
  } else if (m.kind === 'result') {
    outlined(c, m.won ? TEXT.victory : TEXT.defeat, cx, y + 36, 42, m.won ? '#ffd23f' : '#9fb4ff', w);
    const l = playerLoadout(s);
    if (!roundStrip(y + 62)) drawBall(c, cx, y + 102, 30, { base: l.base, hurt: m.won ? 0 : 0.9 });
    outlined(c, `${TEXT.coins(m.coins, m.doubled)}  ·  ${TEXT.owned(s.coins)}`, cx, y + 148, 15, '#ffe9a8', w);
    outlined(c, m.unlocked ? TEXT.nextChallenger(m.unlocked) : m.won ? TEXT.championDown : TEXT.tryAnother, cx, y + 170, FONT.body, '#fff', w);
    if (streakLine) outlined(c, streakLine, cx, y + 187, FONT.body, '#ffd23f', w);
    const free = m.won && !s.firstBox;
    if (free) ui.button(c, 'result-box', main, TEXT.openFreeCrate, () => app.openBox(), { size: 19, fill: '#b8476f' }, 1);
    else ui.button(c, 'retry', main, m.unlocked ? TEXT.nextFight : TEXT.retry, () => app.restart(), { size: 21, fill: '#d0662c' }, 1);
    ui.button(c, 'result-forge', left, TEXT.forge, () => app.openForge(), { size: 16 }, 1);
    if (app.ads && !m.doubled) ui.button(c, 'ad-double', right, TEXT.adDouble, () => app.doubleCoins(), { size: 14, fill: '#3f6a9a' }, 1);
    else if (free) ui.button(c, 'retry', right, TEXT.fightAgain, () => app.restart(), { size: 16 }, 1);
    else ui.button(c, 'result-box', right, s.firstBox || s.wins === 0 ? TEXT.crateCost(BOX_COST) : TEXT.freeCrate, () => app.openBox(), { size: 16, disabled: !canOpenBox(s), fill: '#b8476f' }, 1);
  } else if (m.kind === 'box') {
    const { id, duplicate, scrap } = m.result;
    const d = partDef(id);
    outlined(c, duplicate ? TEXT.duplicate : TEXT.newPart, cx, y + 30, 28, duplicate ? '#b9aed8' : '#ffd23f', w);
    c.save();
    c.translate(cx, y + 92);
    for (let i = 0; i < 10; i++) {
      const a = t + (i * Math.PI) / 5;
      c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, 56, a, a + 0.28); c.closePath(); c.fillStyle = '#ffd23f33'; c.fill();
    }
    c.restore();
    drawPartIcon(c, id, cx, y + 92, 36);
    outlined(c, `${partName(id)} · ${CATEGORY_LABELS[categoryOf(id)]}`, cx, y + 143, 18, d.color, w);
    outlined(c, duplicate ? TEXT.scrapGain(scrap) : partTrait(id), cx, y + 168, FONT.body, '#fff', w);
    if (!duplicate) ui.button(c, 'equip-fight', main, TEXT.equipAndFight, () => app.equipAndFight(id), { size: 20, fill: '#d0662c' }, 1);
    else ui.button(c, 'box-ok', main, TEXT.ok, () => app.closeModal(), { size: 20, fill: '#d0662c' }, 1);
    ui.button(c, 'result-forge', left, TEXT.forge, () => app.openForge(), { size: 16 }, 1);
    ui.button(c, 'box-close', right, TEXT.close, () => app.closeModal(), { size: 16 }, 1);
  } else {
    const r = m.report;
    const delta = r.ratingAfter - r.ratingBefore;
    const tier = tierDef(r.tierAfter);
    outlined(c, TEXT.report, cx, y + 28, 24, '#ffd23f', w);
    drawBall(c, cx, y + 70, 22, { base: s.base });
    drawTierBadge(c, r.tierAfter, cx + 56, y + 70, 16);
    outlined(c, TEXT.defended(Math.floor(r.minutes / 60), r.minutes % 60), cx, y + 108, FONT.body, '#fff', w);
    outlined(c, TEXT.record(r.wins, r.losses), cx, y + 130, 22, '#4de1ff', w);
    outlined(c, TEXT.rating(delta, r.ratingAfter), cx, y + 154, 15, delta >= 0 ? '#b9ffd8' : '#ff9aa8', w);
    outlined(c, TEXT.rivals(r.rivals.join(', ')), cx, y + 174, FONT.label, '#b9aed8', w);
    outlined(c, TEXT.loot(r.coins, r.scrap, r.boxes), cx, y + 195, 15, '#ffe9a8', w);
    const up = tierIndex(r.tierAfter) > tierIndex(r.tierBefore);
    const down = tierIndex(r.tierAfter) < tierIndex(r.tierBefore);
    outlined(c, r.settled ? TEXT.settled : up ? TEXT.promoted(tierName(r.tierAfter)) : down ? TEXT.demoted(tierName(r.tierAfter)) : TEXT.defenseBonus(tierName(r.tierAfter), tierDef(r.tierBefore).bonus), cx, y + 215, FONT.body, tier.color, w);
    // a settled report is already inside the ranking, which the new season has since reset
    const after = r.settled ? s.pvp : { rating: r.ratingAfter, wins: s.pvp.wins + r.wins, losses: s.pvp.losses + r.losses, tier: r.tierAfter };
    drawRankGauge(c, { x: L.panel.x + 20, y: y + 227, w: L.panel.w - 40, h: 18 }, after);
    ui.button(c, 'claim', main, TEXT.claim, () => app.claimOffline(false), { size: 21, fill: '#d0662c' }, 1);
    ui.button(c, 'claim-double', wide, app.ads ? TEXT.claimAd : TEXT.claimTrial, () => app.claimOffline(true), { size: 14, fill: '#3f6a9a' }, 1);
  }
}
