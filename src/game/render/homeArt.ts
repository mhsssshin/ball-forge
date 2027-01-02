/** the home screen over the attract fight: title, rank line, FIGHT!, the mode chips and the season dialog */
import { isChampion, themeOf, weekId } from '../sim/cup';
import { tierDef } from '../sim/rank';
import { drawTrophy } from './cupArt';
import { nextMilestone, nextReturnTeaser } from '../sim/retention';
import { dailyCleared, dailyGhost, dateKey, seasonDaysLeft, seasonId } from '../sim/season';
import { tierName } from '../i18n';
import { FONT, outlined } from './fx';
import { introCards, modeSlotRects, type Rect } from './layout';
import { drawMiniBall, drawRankGauge, drawTierBadge, tierFrame } from './pvpArt';
import type { App } from './screens';
import { INK, circle, ink, poly } from './shapes';
import { TEXT } from './strings';
import { box, roundPath, type Ui } from './ui';

type C = CanvasRenderingContext2D;

/** one chip of the row under FIGHT!; a new mode only has to add an entry to `modeSlots` */
export interface ModeSlot {
  id: string;
  /** drawn centred on the point, about 22 across */
  icon(c: C, x: number, y: number): void;
  label: string;
  value: string;
  fill: string;
  /** 0..1, filled from the left behind the words */
  progress?: number;
  /** absent: the chip only informs */
  tap?: () => void;
}

function checkMark(c: C, x: number, y: number): void {
  poly(c, [x - 9, y - 1, x - 3, y + 4, x + 8, y - 8, x + 11, y - 4, x - 3, y + 10, x - 12, y + 3]);
  ink(c, '#5dffb0', 2);
}

function giftIcon(c: C, x: number, y: number): void {
  box(c, { x: x - 9, y: y - 3, w: 18, h: 13 }, '#ffd23f', 2, 2);
  box(c, { x: x - 11, y: y - 8, w: 22, h: 7 }, '#ffb347', 2, 2);
  c.fillStyle = '#e2452f';
  c.fillRect(x - 2, y - 7, 4, 16);
}

function clockIcon(c: C, x: number, y: number): void {
  circle(c, x, y, 10); ink(c, '#f1ebff', 2);
  c.beginPath(); c.moveTo(x, y - 6); c.lineTo(x, y); c.lineTo(x + 5, y + 2);
  c.lineWidth = 2.5; c.strokeStyle = INK; c.stroke();
}

/** the weekly cup: the theme of the week, or how far the running cup has got */
function cupSlot(app: App): ModeSlot {
  const cup = app.save.cup?.weekId === weekId(app.now) ? app.save.cup : null;
  const value = !cup || (cup.alive && cup.wins === 0) ? TEXT.cupThemes[themeOf(app.now)][1]
    : isChampion(cup) ? TEXT.cupChampShort : cup.alive ? TEXT.cupShort[cup.round] : TEXT.cupOutShort;
  return { id: 'mode-cup', icon: (c, x, y) => drawTrophy(c, x, y, 10, true), label: TEXT.cupChip, value, fill: '#7a5318', tap: () => app.openCup() };
}

function foeIcon(c: C, x: number, y: number): void {
  for (const s of [-1, 1]) { poly(c, [x + s * 3, y - 6, x + s * 11, y - 12, x + s * 9, y - 1]); ink(c, '#e0572f', 2); }
  circle(c, x, y, 9); ink(c, '#c2266b', 2);
  c.fillStyle = '#ffe27a';
  c.fillRect(x - 5, y - 3, 3.5, 3.5);
  c.fillRect(x + 1.5, y - 3, 3.5, 3.5);
}

function hordeSlot(app: App): ModeSlot {
  const best = Math.max(0, ...Object.values(app.save.horde.best).map((b) => b.foes));
  return { id: 'mode-horde', icon: foeIcon, label: TEXT.hordeChip, value: best ? TEXT.hordeBest(best.toLocaleString('en-US')) : TEXT.hordeVs, fill: '#7a1f4f', tap: () => app.openHorde() };
}

/** the chips of the home screen, in order: three on the first row, the rest under them */
export function modeSlots(app: App, t: number): ModeSlot[] {
  const date = dateKey(app.now);
  const ghost = dailyGhost(date);
  const done = dailyCleared(app.save, date);
  const d = nextReturnTeaser(app.save, app.now);
  const goal = nextMilestone(app.save, app.now);
  const claim = app.claim;
  return [
    {
      id: 'mode-daily',
      icon: (c, x, y) => (done ? checkMark(c, x, y) : drawMiniBall(c, ghost.build, x, y, 8, t)),
      label: TEXT.chipGhost,
      value: done ? TEXT.chipDone : TEXT.dailyShort,
      fill: done ? '#3a6a66' : '#8d3760',
      tap: () => app.openDaily(),
    },
    {
      id: 'mode-checkin',
      icon: d.claimed ? checkMark : giftIcon,
      label: TEXT.chipCheckin(d.today.streak),
      value: claim ? `+${claim.coins}` : d.claimed ? TEXT.chipTomorrow(d.tomorrow.coins) : `+${d.today.coins}`,
      fill: d.claimed ? '#2c2342' : Math.sin(t * 5) > 0 ? '#2f9a6e' : '#2a8a62',
      tap: d.claimed ? undefined : () => app.claimCheckin(),
    },
    {
      id: 'mode-milestone',
      icon: goal ? clockIcon : checkMark,
      label: goal ? TEXT.chipPlay(goal.next.min) : TEXT.chipPlayAll,
      value: !goal ? TEXT.chipDone : goal.next.boxes ? TEXT.rewardCrate : goal.next.scrap ? TEXT.rewardScrap(goal.next.scrap) : `+${goal.next.coins}`,
      fill: '#2c2342',
      progress: goal?.ratio,
    },
    cupSlot(app),
    hordeSlot(app),
  ];
}

function drawModeSlots(c: C, ui: Ui, area: Rect, slots: ModeSlot[]): void {
  const rects = modeSlotRects(area, slots.length);
  slots.forEach((s, i) => {
    const r = rects[i];
    if (s.tap) ui.button(c, s.id, r, '', s.tap, { fill: s.fill });
    else {
      ui.region(s.id, r);
      box(c, { x: r.x + 2, y: r.y + 2, w: r.w - 4, h: r.h - 6 }, s.fill);
      if (s.progress) {
        c.save();
        roundPath(c, { x: r.x + 4, y: r.y + 4, w: r.w - 8, h: r.h - 10 }, 9);
        c.clip();
        c.fillStyle = '#2f8a6a';
        c.fillRect(r.x + 4, r.y + 4, (r.w - 8) * s.progress, r.h - 10);
        c.restore();
      }
    }
    const x = r.x + r.w / 2, w = r.w - 6;
    // the icon keeps its footprint above the label (no glyph touches the art)
    s.icon(c, x, r.y + 14);
    outlined(c, s.label, x, r.y + 36, FONT.label, '#fff', w);
    outlined(c, s.value, x, r.y + 48, FONT.label, '#ffd23f', w);
  });
}

/** tier badge and rating on one line; tap for the season */
function rankBadge(c: C, ui: Ui, r: Rect, app: App): void {
  const { tier, rating } = app.save.pvp;
  ui.button(c, 'rank-badge', r, '', () => app.openSeason(), { fill: '#2c2342' });
  tierFrame(c, { x: r.x + 2, y: r.y + 2, w: r.w - 4, h: r.h - 8 }, tier, 2, 2);
  const cy = r.y + r.h / 2 - 2;
  drawTierBadge(c, tier, r.x + 22, cy, 11);
  outlined(c, `${tierName(tier)} · R ${rating}`, r.x + r.w / 2 + 6, cy + 1, 16, tierDef(tier).color, r.w - 68);
  outlined(c, '›', r.x + r.w - 16, cy, 20, '#d9cff2');
}

/** the home screen: only the title, the rank line, FIGHT! and the chips lie on the arena */
export function drawIntro(c: C, ui: Ui, a: Rect, app: App, t: number): void {
  const L = introCards(a);
  // the attract fight steps back so that the title and cards read first
  const dim = c.createLinearGradient(0, a.y, 0, a.y + a.h);
  dim.addColorStop(0, '#0b0712b0'); dim.addColorStop(0.3, '#0b071240'); dim.addColorStop(0.65, '#0b071240'); dim.addColorStop(1, '#0b0712a0');
  c.fillStyle = dim;
  c.fillRect(a.x, a.y, a.w, a.h);
  outlined(c, TEXT.title, a.x + a.w / 2, L.title.y + L.title.h / 2, 44, '#ffd23f', a.w - 96);
  rankBadge(c, ui, L.rank, app);
  const pulse = 1 + Math.sin(t * 6) * 0.04;
  const f = L.fight, w = f.w * pulse, h = f.h * pulse;
  ui.button(c, 'fight', { x: f.x + (f.w - w) / 2, y: f.y + (f.h - h) / 2, w, h }, TEXT.fight, () => app.fight(), { size: 34, fill: '#e2452f' });
  drawModeSlots(c, ui, L.slots, modeSlots(app, t));
}

/** the season dialog of the rank line; drawn on the dialog panel, `y` is its top */
export function drawSeason(c: C, ui: Ui, panel: Rect, app: App): void {
  const s = app.save;
  const rank = s.pvp;
  const cx = panel.x + panel.w / 2, y = panel.y, w = panel.w - 24;
  ui.region('season-info', { x: panel.x + 12, y: y + 48, w, h: 206 }, 1);
  outlined(c, TEXT.seasonTitle, cx, y + 28, 24, '#ffd23f', w);
  drawTierBadge(c, rank.tier, cx, y + 72, 24);
  outlined(c, `${tierName(rank.tier)} · R ${rank.rating}`, cx, y + 114, 20, tierDef(rank.tier).color, w);
  drawRankGauge(c, { x: panel.x + 20, y: y + 132, w: panel.w - 40, h: 20 }, rank);
  outlined(c, TEXT.season(seasonId(app.now), seasonDaysLeft(app.now)), cx, y + 174, FONT.body, '#fff', w);
  outlined(c, TEXT.seasonBest(tierName(s.season.peakTier), s.season.peakRating), cx, y + 196, FONT.body, '#ffe9a8', w);
  const last = s.season.last;
  outlined(c, last ? TEXT.lastSeason(last.id, tierName(last.peakTier), last.peakRating) : TEXT.noLastSeason, cx, y + 218, FONT.body, '#b9aed8', w);
  if (s.winStreak > 1) outlined(c, TEXT.winStreak(s.winStreak), cx, y + 240, FONT.body, '#ffd23f', w);
}
