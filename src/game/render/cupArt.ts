/**
 * The weekly cup screen: step bar, opponent card and path (portrait focus view), the mirrored 32-player
 * bracket (landscape, and the minimap), the defeat card and the champion ceremony. No sim runs here.
 */
import { TEXT, partName, tierName } from '../i18n';
import {
  CUP_ROUNDS, ME, applyTheme, bracketLeaves, canRetry, canRevive, championIndex, isChampion, nextOpponent, nodeAt, synergyOf,
  type CupOpponent, type CupState,
} from '../sim/cup';
import { WEAPONS } from '../sim/data';
import { tierDef } from '../sim/rank';
import type { Loadout, PresetParts } from '../sim/types';
import { FONT, outlined, wrapText } from './fx';
import { drawPartIcon } from './icons';
import type { Rect, View } from './layout';
import { drawTierBadge } from './pvpArt';
import type { App } from './screens';
import { INK, circle, ink, poly } from './shapes';
import { box, roundPath, type Ui } from './ui';

type C = CanvasRenderingContext2D;

/** what the cup screen is showing; times are seconds, -1 while nothing plays */
export interface CupView { mini: boolean; grow: number; ceremony: number }
export const GROW_SEC = 0.75;
export const CONFETTI_MAX = 60;
const CONFETTI = 50;

const GOLD = '#ffd23f';
const DIM = '#5f5478';
const r = (x: number, y: number, w: number, h: number): Rect => ({ x, y, w, h });

export interface CupLayout { bar: Rect; head: Rect; theme: Rect; body: Rect; primary: Rect; actions: Rect; toggle: Rect; left: Rect | null; right: Rect | null; trophy: Rect | null }

export function cupLayout(v: View, mini: boolean): CupLayout {
  const { W, H } = v;
  if (!v.landscape) {
    return {
      bar: r(8, 6, W - 16, 42), head: r(8, 52, W - 120, 36), toggle: r(W - 106, 50, 98, 42), theme: r(8, 94, W - 16, 36),
      body: r(8, 134, W - 16, H - 134 - 120), primary: r(8, H - 114, W - 16, 58), actions: r(8, H - 54, W - 16, 50),
      left: null, right: null, trophy: null,
    };
  }
  const side = 200;
  const x = side + 16, w = W - side * 2 - 32;
  const bar = r(8, 4, W - 16, 38);
  if (mini) {
    return {
      bar, head: r(8, 44, 200, 22), theme: r(212, 44, W - 220, 22), body: r(8, 68, W - 16, H - 124),
      primary: r(x, H - 54, w, 50), actions: r(8, H - 54, side, 50), toggle: r(W - 8 - side, H - 54, side, 50),
      left: null, right: null, trophy: null,
    };
  }
  return {
    bar, head: r(x, 44, w, 20), theme: r(x, 66, w, 34), trophy: r(x, 102, w, 40), body: r(x, 144, w, H - 144 - 106),
    primary: r(x, H - 104, w, 52), actions: r(x, H - 52, w - 100, 48), toggle: r(x + w - 96, H - 52, 96, 48),
    left: r(8, 46, side, H - 50), right: r(W - 8 - side, 46, side, H - 50),
  };
}

/* ---------- small art ---------- */

export function drawTrophy(c: C, x: number, y: number, s: number, lit: boolean): void {
  const gold = lit ? GOLD : '#463a6c';
  c.save();
  c.translate(x, y);
  c.scale(s / 24, s / 24);
  c.lineWidth = 4; c.strokeStyle = lit ? '#c78a0c' : '#5f5478';
  for (const k of [-1, 1]) { c.beginPath(); c.arc(k * 11, -8, 7, 0, Math.PI * 2); c.stroke(); }
  poly(c, [-13, -18, 13, -18, 9, 0, 3, 5, 3, 11, 10, 14, 10, 19, -10, 19, -10, 14, -3, 11, -3, 5, -9, 0]);
  ink(c, gold, 3);
  if (lit) { c.fillStyle = '#fff6a8aa'; c.fillRect(-8, -15, 3, 12); }
  c.restore();
}

function check(c: C, x: number, y: number, s: number): void {
  c.beginPath(); c.moveTo(x - s, y); c.lineTo(x - s * 0.3, y + s * 0.7); c.lineTo(x + s, y - s * 0.7);
  c.lineCap = 'round'; c.lineWidth = 4; c.strokeStyle = INK; c.stroke();
  c.lineWidth = 2; c.strokeStyle = '#5dffb0'; c.stroke();
}

/** the text cut with an ellipsis where it would be squeezed */
function fitted(c: C, text: string, width: number, size: number): string {
  c.font = `bold ${size}px Arial, system-ui, sans-serif`;
  if (c.measureText(text).width <= width) return text;
  const chars = Array.from(text);
  while (chars.length > 1 && c.measureText(`${chars.join('')}…`).width > width) chars.pop();
  return `${chars.join('')}…`;
}

/* ---------- step bar and heading ---------- */

function stepBar(c: C, ui: Ui, bar: Rect, cup: CupState): void {
  ui.region('cup-stepbar', bar);
  const w = (bar.w - 4 * 4) / 5;
  TEXT.cupSteps.forEach((label, i) => {
    const q = r(bar.x + i * (w + 4), bar.y, w, bar.h);
    const done = i < cup.wins, now = i === cup.round && !done;
    box(c, q, done ? '#2f8a6a' : now ? (cup.alive ? '#d0662c' : '#7a3040') : '#332b48', 9, 3);
    const cx = q.x + q.w / 2;
    outlined(c, label, cx, q.y + 14, now ? 15 : 13, done || now ? '#fff' : '#9a92b0', q.w - (done ? 22 : 6));
    if (done) check(c, q.x + 11, q.y + 13, 5);
    circle(c, cx, q.y + q.h - 10, 4.5); ink(c, i < cup.wins ? GOLD : '#1b1430', 2);
  });
}

/* ---------- the tree (minimap and landscape sides) ---------- */

interface Pt { x: number; y: number }

/** node positions of all six levels; `card` is the width of the mini card of the first level, 0 for dots */
function treePoints(area: Rect, card: number): Pt[][] {
  const out: Pt[][] = [];
  for (let level = 0; level <= CUP_ROUNDS; level++) {
    const n = 32 >> level;
    out.push(Array.from({ length: n }, (_, i) => {
      if (level === CUP_ROUNDS) return { x: area.x + area.w / 2, y: area.y + area.h / 2 - 22 };
      const right = i >= n / 2;
      const span = 1 << level;
      const y = area.y + ((((i % (n / 2)) + 0.5) * span) * area.h) / 16;
      let dx: number;
      if (!card) dx = 10 + (level * (area.w - 20)) / 10;
      else dx = level === 0 ? card / 2 : card + level * 15 - 4;
      return { x: right ? area.x + area.w - dx : area.x + dx, y };
    }));
  }
  return out;
}

interface TreeOpts { card: number; nickname: string }

/** the whole bracket as it stands; drawn once into the cache */
function tree(c: C, area: Rect, cup: CupState, o: TreeOpts): void {
  const leaves = bracketLeaves(cup);
  const pts = treePoints(area, o.card);
  const mine = leaves.indexOf(ME);
  const foes = cup.bracket.opponents;
  const beaten = (who: number): boolean => { for (let k = 0; k < cup.wins; k++) if (championIndex(k) === who) return true; return false; };

  // lines: the others first, the player's path on top
  const line = (level: number, i: number, color: string, width: number, dash: number[], glow: boolean): void => {
    const a = pts[level][i], b = pts[level + 1][i >> 1];
    const from = level === 0 && o.card ? { x: a.x + (b.x > a.x ? 1 : -1) * (o.card / 2), y: a.y } : a;
    const mid = (from.x + b.x) / 2;
    c.beginPath(); c.moveTo(from.x, from.y); c.lineTo(mid, from.y); c.lineTo(mid, b.y); c.lineTo(b.x, b.y);
    c.setLineDash(dash);
    if (glow) { c.lineWidth = width + 4; c.strokeStyle = '#ffb34755'; c.stroke(); }
    c.lineWidth = width; c.strokeStyle = color; c.stroke();
    c.setLineDash([]);
  };
  for (let level = 0; level < CUP_ROUNDS; level++) {
    for (let i = 0; i < 32 >> level; i++) {
      if (i === mine >> level) continue;
      const decided = nodeAt(cup, leaves, level + 1, i >> 1) !== null;
      line(level, i, DIM, 1.5, decided ? [] : [3, 3], false);
    }
  }
  for (let level = 0; level < CUP_ROUNDS; level++) {
    const i = mine >> level;
    if (level < cup.wins) line(level, i, GOLD, 3.5, [], true);
    else if (cup.alive) line(level, i, '#d9b64a', 2, [5, 4], false);
    else line(level, i, DIM, 1.5, [3, 3], false);
  }

  const alive = (level: number, i: number, who: number): boolean => {
    if (level === CUP_ROUNDS) return true;
    const up = nodeAt(cup, leaves, level + 1, i >> 1);
    return up === null || up === who;
  };
  for (let level = o.card ? 1 : 0; level < CUP_ROUNDS; level++) {
    for (let i = 0; i < 32 >> level; i++) {
      const who = nodeAt(cup, leaves, level, i);
      const p = pts[level][i];
      c.save();
      if (who !== null && !alive(level, i, who)) c.globalAlpha = 0.45;
      c.beginPath(); c.rect(p.x - 4, p.y - 4, 8, 8);
      c.fillStyle = who === null ? '#1b1430' : who === ME ? GOLD : tierDef(foes[who].tier).color;
      c.fill(); c.lineWidth = 1.5; c.strokeStyle = who === ME ? '#fff6a8' : INK; c.stroke();
      c.restore();
      if (level === 0 && who !== null && who !== ME && beaten(who)) check(c, p.x, p.y, 4);
    }
  }
  if (!o.card) return;

  const h = Math.min(20, area.h / 16 - 1);
  leaves.forEach((who, i) => {
    const p = pts[0][i];
    const q = r(p.x - o.card / 2, p.y - h / 2, o.card, h);
    const out = !alive(0, i, who) || (who === ME && !cup.alive);
    c.save();
    roundPath(c, q, 5);
    c.fillStyle = who === ME ? '#7a5318' : out ? '#211b33' : '#3a2c58';
    c.fill(); c.lineWidth = who === ME ? 2 : 1; c.strokeStyle = who === ME ? GOLD : INK; c.stroke();
    const foe = who === ME ? null : foes[who];
    circle(c, q.x + 8, p.y, 4); ink(c, foe ? tierDef(foe.tier).color : GOLD, 1.5);
    const name = foe ? foe.nickname : o.nickname;
    outlined(c, fitted(c, name, o.card - 48, FONT.label), q.x + 15, p.y + 0.5, FONT.label, who === ME ? '#fff6a8' : out ? '#8d86a6' : '#fff', undefined, 'left');
    if (foe && beaten(who)) check(c, q.x + q.w - 14, p.y, 5);
    else outlined(c, foe ? String(foe.power) : '★', q.x + q.w - 5, p.y + 0.5, FONT.label, out ? '#8d86a6' : '#ffe9a8', 28, 'right');
    c.restore();
  });
}

const cache: Record<string, { key: string; canvas: HTMLCanvasElement }> = {};

/** the static tree is drawn once per state into its own canvas and then only copied */
function cachedTree(c: C, slot: string, area: Rect, key: string, draw: (k: C) => void): void {
  const m = c.getTransform();
  const scale = Math.hypot(m.a, m.b);
  const full = `${key}|${scale.toFixed(3)}|${area.w}x${area.h}`;
  let hit = cache[slot];
  if (!hit || hit.key !== full) {
    const canvas = hit?.canvas ?? document.createElement('canvas');
    canvas.width = Math.ceil(area.w * scale);
    canvas.height = Math.ceil(area.h * scale);
    const k = canvas.getContext('2d')!;
    k.setTransform(scale, 0, 0, scale, -area.x * scale, -area.y * scale);
    draw(k);
    hit = cache[slot] = { key: full, canvas };
  }
  c.drawImage(hit.canvas, area.x, area.y, hit.canvas.width / scale, hit.canvas.height / scale);
}

/** the parts that move over the cached tree: the growing line and the pin on the player's node */
function treeLive(c: C, area: Rect, cup: CupState, card: number, grow: number, t: number): void {
  if (isChampion(cup)) return;
  const leaves = bracketLeaves(cup);
  const pts = treePoints(area, card);
  const mine = leaves.indexOf(ME);
  if (grow >= 0 && cup.wins > 0) {
    const level = cup.wins - 1;
    const a = pts[level][mine >> level], b = pts[level + 1][mine >> (level + 1)];
    const p = Math.min(1, grow / GROW_SEC);
    const tip = { x: a.x + (b.x - a.x) * p, y: a.y + (b.y - a.y) * p };
    // the cached line is already gold: the part not yet reached is covered until the light gets there
    c.beginPath(); c.moveTo(tip.x, tip.y); c.lineTo(b.x, b.y); c.lineWidth = 8; c.strokeStyle = '#241c38'; c.stroke();
    sparks(c, tip.x, tip.y, grow);
  }
  const level = cup.wins;
  if (card && level === 0) return;
  const at = pts[level][mine >> level];
  circle(c, at.x, at.y, 7 + Math.sin(t * 5) * 1.5); c.lineWidth = 2; c.strokeStyle = cup.alive ? '#fff6a8' : '#ff9aa8'; c.stroke();
  const w = 34, left = at.x < area.x + area.w / 2;
  // the pin leans toward the middle on the minimap, and away from the centre card on the full bracket
  const q = r((card ? !left : left) ? at.x - 6 : at.x - w + 6, at.y - 27, w, 17);
  box(c, q, '#e2452f', 6, 2);
  outlined(c, TEXT.youTag, q.x + q.w / 2, q.y + 9, FONT.label, '#fff');
}

function sparks(c: C, x: number, y: number, t: number): void {
  for (let i = 0; i < 12; i++) {
    const a = i * 2.4 + t * 9, d = 4 + ((t * 60 + i * 7) % 18);
    c.fillStyle = i % 2 ? GOLD : '#ff9a4d';
    c.fillRect(x + Math.cos(a) * d - 1.5, y + Math.sin(a) * d - 1.5, 3, 3);
  }
}

/* ---------- cards ---------- */

const shown = (cup: CupState, o: CupOpponent): Loadout[] => o.lineup.map((b) => applyTheme(cup.themeId, { ...b, hpScale: 1, dmgScale: 1 }));

function card(c: C, q: Rect, fill: string): void {
  box(c, q, fill, 16, 5);
  const g = c.createRadialGradient(q.x + q.w / 2, q.y, 8, q.x + q.w / 2, q.y, q.w * 0.7);
  g.addColorStop(0, '#ffb34733'); g.addColorStop(1, '#ffb34700');
  roundPath(c, r(q.x + 4, q.y + 4, q.w - 8, q.h * 0.6), 12);
  c.fillStyle = g; c.fill();
}

function opponentCard(c: C, q: Rect, cup: CupState): void {
  const o = nextOpponent(cup);
  const lineup = shown(cup, o);
  const first = lineup[0];
  card(c, q, '#3a2c58');
  const cx = q.x + q.w / 2, w = q.w - 20;
  const tag = cup.themeId === 'synergy' ? synergyOf(first) : null;
  // rows are spread over whatever height the card got
  const rows = tag ? 5 : 4;
  const step = Math.min(38, (q.h - 16) / rows);
  let y = q.y + 8 + (q.h - 16 - step * rows) / 2 + step / 2;
  outlined(c, o.nickname, cx, y, step > 30 ? 24 : 20, '#fff', w);
  y += step;
  const tier = tierDef(o.tier);
  drawTierBadge(c, o.tier, q.x + 28, y, 11);
  outlined(c, tierName(o.tier), q.x + 44, y, 14, tier.color, w / 2 - 36, 'left');
  const pw = 112;
  box(c, r(q.x + q.w - pw - 14, y - 12, pw, 24), '#7a3040', 8, 2);
  outlined(c, TEXT.cupPower(o.power), q.x + q.w - pw / 2 - 14, y + 1, 13, '#ffe9a8', pw - 8);
  y += step;
  const parts = [first.weapon1, first.weapon2, first.aura, first.wall, first.base];
  const gap = Math.min(54, w / 5);
  const R = Math.min(18, step / 2);
  parts.forEach((id, i) => {
    const x = cx + (i - 2) * gap;
    circle(c, x, y, R); c.fillStyle = '#1b1430'; c.fill(); c.lineWidth = 1.5; c.strokeStyle = '#8a78b8'; c.stroke();
    if (id) drawPartIcon(c, id, x, y, R * 0.75);
  });
  y += step;
  if (tag) {
    box(c, r(cx - 90, y - 11, 180, 22), '#2f8a6a', 8, 2);
    outlined(c, TEXT.cupSynergy(TEXT.cupTags[tag] ?? tag.toUpperCase()), cx, y + 1, FONT.label, '#fff', 170);
    y += step;
  }
  outlined(c, TEXT.cupLineup(lineup.map((l) => partName(l.weapon1)).join(' · ')), cx, y, FONT.body, '#b9ffd8', w);
}

const hintOf = (weapon: keyof typeof WEAPONS): string => {
  const tags = WEAPONS[weapon].tags;
  const has = (...t: string[]): boolean => t.some((x) => tags.includes(x));
  return TEXT.cupHints[has('ranged') ? 'ranged' : has('poison', 'bleed', 'burn', 'freeze', 'stun') ? 'status' : has('area', 'blast') ? 'area' : 'melee'];
};

function wrapped(c: C, text: string, cx: number, y: number, w: number, color: string): number {
  const lines = wrapText(c, text, FONT.body, w).slice(0, 2);
  lines.forEach((s, i) => outlined(c, s, cx, y + i * 16, FONT.body, color, w));
  return y + lines.length * 16;
}

function defeatCard(c: C, q: Rect, cup: CupState): void {
  card(c, q, '#2a2740');
  const cx = q.x + q.w / 2, w = q.w - 20;
  const o = nextOpponent(cup);
  const [wins, losses, build] = cup.lastLoss ?? [0, 3, 0];
  const weapon = shown(cup, o)[Math.min(build, o.lineup.length - 1)].weapon1;
  let y = q.y + Math.max(20, q.h * 0.13);
  outlined(c, TEXT.cupLost, cx, y, 26, '#9fb4ff', w);
  outlined(c, TEXT.cupOutAt(TEXT.cupRounds[cup.round], wins, losses), cx, y + 24, FONT.body, '#fff', w);
  y = wrapped(c, TEXT.cupKiller(o.nickname, partName(weapon)), cx, y + 48, w, '#ffe9a8');
  wrapped(c, hintOf(weapon), cx, y + 6, w, '#b9ffd8');
}

function championCard(c: C, q: Rect, cup: CupState, t: number): void {
  card(c, q, '#5a4318');
  const cx = q.x + q.w / 2, w = q.w - 20;
  const s = Math.min(34, q.h * 0.22);
  drawTrophy(c, cx, q.y + q.h * 0.34 + Math.sin(t * 2) * 2, s, true);
  outlined(c, TEXT.cupChampion, cx, q.y + q.h * 0.66, 22, GOLD, w);
  outlined(c, TEXT.cupThemes[cup.themeId][0], cx, q.y + q.h * 0.66 + 24, FONT.body, '#fff', w);
}

const stateCard = (c: C, q: Rect, cup: CupState, t: number): void => {
  if (isChampion(cup)) championCard(c, q, cup, t);
  else if (!cup.alive) defeatCard(c, q, cup);
  else opponentCard(c, q, cup);
};

/** a straight connector; `p` is how much of it is lit, the rest stays dashed */
function connector(c: C, a: Pt, b: Pt, p: number): void {
  c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y);
  c.setLineDash([5, 5]); c.lineWidth = 2.5; c.strokeStyle = DIM; c.stroke(); c.setLineDash([]);
  if (p <= 0) return;
  c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(a.x + (b.x - a.x) * p, a.y + (b.y - a.y) * p);
  c.lineWidth = 9; c.strokeStyle = '#ffb34755'; c.stroke();
  c.lineWidth = 4; c.strokeStyle = GOLD; c.stroke();
}

/** portrait focus view: the two possible next opponents on top, this opponent, and the way up to it */
function focus(c: C, ui: Ui, body: Rect, cup: CupState, view: CupView, app: App, t: number): void {
  const cx = body.x + body.w / 2;
  const topH = 96, botH = 72;
  const top = r(body.x, body.y, body.w, topH);
  ui.region('cup-bracket', top);
  const champion = isChampion(cup);
  const q = r(body.x, body.y + topH + 4, body.w, Math.min(250, body.h - topH - botH - 8));
  const last = cup.round === CUP_ROUNDS - 1;
  const join = { x: cx, y: top.y + topH - 14 };
  if (champion || last) {
    connector(c, { x: cx, y: q.y }, { x: cx, y: top.y + 62 }, champion ? 1 : 0);
    drawTrophy(c, cx, top.y + 34, 28, champion);
    outlined(c, champion ? TEXT.cupChampion : TEXT.cupLast, cx, top.y + 74, FONT.body, champion ? GOLD : '#ffe9a8', body.w - 20);
  } else {
    outlined(c, TEXT.cupNext, cx, top.y + 10, FONT.label, '#b9aed8', body.w - 10);
    const w = (body.w - 40) / 2;
    const start = championIndex(cup.round + 1);
    // the winners of the two halves of the next group
    const pair = cup.bracket.opponents.slice(start, start + (2 << cup.round)).slice(0, 2);
    pair.forEach((o, i) => {
      const k = r(body.x + i * (w + 40), top.y + 22, w, 44);
      const from = { x: k.x + k.w / 2, y: k.y + k.h };
      c.beginPath(); c.moveTo(from.x, from.y); c.lineTo(from.x, join.y); c.lineTo(join.x, join.y); c.lineTo(join.x, q.y);
      c.setLineDash([5, 5]); c.lineWidth = 2; c.strokeStyle = '#d9b64a'; c.stroke(); c.setLineDash([]);
      box(c, k, '#2c2342', 10, 3);
      outlined(c, o.nickname, k.x + k.w / 2, k.y + 14, 13, '#fff', k.w - 10);
      outlined(c, `${tierName(o.tier)} · ${o.power}`, k.x + k.w / 2, k.y + 31, FONT.label, tierDef(o.tier).color, k.w - 10);
    });
  }

  // the way up: from the player's node to this opponent
  const you = r(cx - 70, q.y + q.h + 34, 140, 30);
  ui.region('cup-path', r(body.x, q.y + q.h + 4, body.w, botH));
  const lit = champion ? 1 : cup.alive ? (view.grow >= 0 ? Math.min(1, view.grow / GROW_SEC) : 1) : 0;
  connector(c, { x: cx, y: you.y }, { x: cx, y: q.y + q.h }, lit);
  if (view.grow >= 0 && view.grow < GROW_SEC) sparks(c, cx, you.y + (q.y + q.h - you.y) * lit, view.grow);
  box(c, you, cup.alive ? '#7a5318' : '#332b48', 10, 3);
  outlined(c, `${TEXT.youTag} · ${app.nickname}`, cx, you.y + 15, FONT.body, cup.alive ? '#fff6a8' : '#9a92b0', you.w - 12);
  const names = Array.from({ length: cup.wins }, (_, i) => cup.bracket.opponents[championIndex(i)].nickname);
  if (names.length) outlined(c, fitted(c, TEXT.cupBeaten(names.join(', ')), body.w - 16, FONT.label), cx, you.y + you.h + 12, FONT.label, '#b9ffd8');

  ui.region('cup-card', q);
  // the next opponent pops in once the line has reached the card
  const since = view.grow < 0 ? 1 : view.grow - GROW_SEC;
  if (since < 0) { box(c, q, '#241c38', 16, 5); outlined(c, '?', cx, q.y + q.h / 2, 44, '#8a78b8'); return; }
  const pop = view.grow < 0 ? 1 : 1 + Math.sin(Math.min(1, since / 0.3) * Math.PI) * 0.045;
  c.save();
  c.translate(cx, q.y + q.h / 2); c.scale(pop, pop); c.translate(-cx, -(q.y + q.h / 2));
  stateCard(c, q, cup, t);
  c.restore();
}

/* ---------- the screen ---------- */

function rentalRow(c: C, ui: Ui, q: Rect, app: App): void {
  const s = app.save;
  const b: PresetParts = s.cup!.rental ?? s;
  const slots = ['base', 'weapon1', 'weapon2', 'aura', 'wall'] as const;
  const w = (q.w - 16) / 5;
  slots.forEach((slot, i) => {
    const k = r(q.x + i * (w + 4), q.y, w, q.h);
    ui.button(c, `cup-rent-${slot}`, k, '', () => app.cupRent(slot), { fill: s.cup!.rental ? '#2f8a6a' : '#463a6c' });
    const id = b[slot];
    if (id) drawPartIcon(c, id, k.x + k.w / 2, k.y + k.h / 2 - 2, 11);
    else outlined(c, '–', k.x + k.w / 2, k.y + k.h / 2 - 2, 18, '#b9aed8');
  });
}

function buttons(c: C, ui: Ui, L: CupLayout, cup: CupState, app: App, landscape: boolean): void {
  const p = L.primary;
  if (isChampion(cup)) ui.button(c, 'cup-restart', p, TEXT.cupReplay, () => app.cupRestart(), { size: 18, sub: TEXT.cupReplaySub, fill: '#d0662c' });
  else if (cup.alive) ui.button(c, 'cup-challenge', p, TEXT.cupChallenge, () => app.cupChallenge(), { size: landscape ? 20 : 22, sub: TEXT.cupRounds[cup.round], fill: '#e2452f' });
  else {
    const ok = canRetry(cup, app.now);
    ui.button(c, 'cup-retry', p, TEXT.cupRetry, () => app.cupRetry(), { size: 18, sub: ok ? TEXT.cupRetrySub : TEXT.cupRetryUsed, fill: '#2f8a6a', disabled: !ok });
  }
  const list: [string, string, () => void, string][] = [['cup-home', TEXT.cupHome, () => app.closeCup(), '#43336b']];
  // portrait keeps the view switch at the top right; landscape has it in its own corner
  if (!cup.alive) {
    if (canRevive(cup, app.ads)) list.push(['cup-revive', TEXT.cupRevive, () => app.cupRevive(), '#3f6a9a']);
    list.push(['cup-restart', TEXT.cupRestart, () => app.cupRestart(), '#d0662c']);
  }
  const a = L.actions;
  const w = (a.w - (list.length - 1) * 6) / list.length;
  list.forEach(([id, label, tap, fill], i) => ui.button(c, id, r(a.x + i * (w + 6), a.y, w, a.h), label, tap, { size: landscape ? 13 : 15, fill }));
}

/** the light of the hall: gold for the final, cold for a lost cup */
function tone(c: C, v: View, cup: CupState, t: number): void {
  if (!cup.alive) { c.fillStyle = '#05081899'; c.fillRect(0, 0, v.W, v.H); return; }
  if (cup.round < CUP_ROUNDS - 1) return;
  const g = c.createRadialGradient(v.W / 2, 0, 20, v.W / 2, v.H * 0.2, Math.max(v.W, v.H) * 0.8);
  g.addColorStop(0, '#ffd23f66'); g.addColorStop(0.5, '#ffb34722'); g.addColorStop(1, '#00000066');
  c.fillStyle = g; c.fillRect(0, 0, v.W, v.H);
  roundPath(c, r(2, 2, v.W - 4, v.H - 4), 14);
  c.lineWidth = 4 + Math.sin(t * 3) * 1.5; c.strokeStyle = '#ffd23f99'; c.stroke();
}

export function drawCup(c: C, v: View, ui: Ui, app: App, t: number): void {
  const cup = app.save.cup!;
  const view = app.cupView;
  const L = cupLayout(v, view.mini);
  const theme = TEXT.cupThemes[cup.themeId];
  tone(c, v, cup, t);
  stepBar(c, ui, L.bar, cup);
  const title = isChampion(cup) ? TEXT.cupChampion : TEXT.cupHead(TEXT.cupRounds[cup.round]);
  const head = L.head;
  ui.region('cup-head', head);
  if (v.landscape && view.mini) outlined(c, title, head.x + 2, head.y + head.h / 2, 15, GOLD, head.w - 4, 'left');
  else outlined(c, title, head.x + head.w / 2, head.y + head.h / 2, v.landscape ? 15 : 18, GOLD, head.w - 4);
  ui.region('cup-theme', L.theme);
  if (v.landscape && view.mini) outlined(c, `${theme[0]} · ${theme[2]}`, L.theme.x + L.theme.w, L.theme.y + L.theme.h / 2, FONT.label, '#ffe9a8', L.theme.w, 'right');
  else {
    const cx = L.theme.x + L.theme.w / 2;
    outlined(c, theme[0], cx, L.theme.y + 9, 14, '#ff9a4d', L.theme.w);
    outlined(c, theme[2], cx, L.theme.y + 26, FONT.label, '#fff', L.theme.w);
  }

  // lab week: the row of lent parts takes the foot of the body
  const rent = cup.themeId === 'lab' && cup.alive && !isChampion(cup) && !view.mini;
  // landscape has no room under the card: there the parts take the trophy's place
  const body = rent && !v.landscape ? { ...L.body, h: L.body.h - 74 } : L.body;
  const nick = app.nickname;
  const key = `${cup.weekId}|${cup.seed}|${cup.wins}|${cup.alive}|${nick}`;
  if (view.mini) {
    ui.region('cup-minimap', L.body);
    box(c, L.body, '#241c38', 12, 3);
    const inner = r(L.body.x + 4, L.body.y + 8, L.body.w - 8, L.body.h - 16);
    cachedTree(c, 'mini', inner, `mini|${key}`, (k) => tree(k, inner, cup, { card: 0, nickname: nick }));
    drawTrophy(c, inner.x + inner.w / 2, inner.y + inner.h / 2 - 52, 20, isChampion(cup));
    treeLive(c, inner, cup, 0, view.grow, t);
    if (!isChampion(cup)) outlined(c, `VS ${nextOpponent(cup).nickname}`, inner.x + inner.w / 2, inner.y + inner.h / 2 + 22, FONT.body, '#ff9aa8', inner.w * 0.3);
  } else if (v.landscape) {
    const left = L.left!, right = L.right!;
    ui.region('cup-bracket', left);
    ui.region('cup-bracket-right', right);
    const all = r(left.x, left.y, right.x + right.w - left.x, left.h);
    cachedTree(c, 'full', all, `full|${key}`, (k) => tree(k, all, cup, { card: 136, nickname: nick }));
    treeLive(c, all, cup, 136, view.grow, t);
    const tq = L.trophy!;
    if (!rent) {
      ui.region('cup-final', tq);
      drawTrophy(c, tq.x + tq.w / 2, tq.y + tq.h / 2, 18, isChampion(cup));
    }
    ui.region('cup-card', body);
    if (view.grow >= 0 && view.grow < GROW_SEC) { box(c, body, '#241c38', 16, 5); outlined(c, '?', body.x + body.w / 2, body.y + body.h / 2, 44, '#8a78b8'); }
    else stateCard(c, body, cup, t);
  } else focus(c, ui, body, cup, view, app, t);
  if (rent) {
    const q = v.landscape ? L.trophy! : r(L.body.x, L.body.y + L.body.h - 54, L.body.w, 52);
    if (!v.landscape) outlined(c, TEXT.cupRent, q.x + q.w / 2, q.y - 9, FONT.label, '#b9ffd8', q.w);
    rentalRow(c, ui, q, app);
  }

  ui.button(c, 'cup-view', L.toggle, view.mini ? TEXT.cupFocus : TEXT.cupMinimap, () => app.cupToggle(), { size: 13, fill: '#3f6a9a' });
  buttons(c, ui, L, cup, app, v.landscape);
  if (view.ceremony >= 0) ceremony(c, v, ui, app, view.ceremony);
}

/** trophy rises, confetti falls for a second and a half, banner and the badge of the week */
function ceremony(c: C, v: View, ui: Ui, app: App, t: number): void {
  const cup = app.save.cup!;
  const cx = v.W / 2;
  c.fillStyle = '#0b0712e6'; c.fillRect(0, 0, v.W, v.H);
  ui.region('dim', r(0, 0, 0, 0), 1);
  const g = c.createRadialGradient(cx, v.H * 0.32, 10, cx, v.H * 0.32, v.H * 0.6);
  g.addColorStop(0, '#ffd23f77'); g.addColorStop(1, '#ffd23f00');
  c.fillStyle = g; c.fillRect(0, 0, v.W, v.H);
  const rise = 1 - (1 - Math.min(1, t / 0.8)) ** 3;
  const ty = v.landscape ? 78 : v.H * 0.24;
  drawTrophy(c, cx, ty + (1 - rise) * v.H * 0.4, v.landscape ? 48 : 70, true);
  const y = v.landscape ? 152 : v.H * 0.44;
  ui.region('cup-ceremony', r(16, y - 18, v.W - 32, 132), 1);
  box(c, r(20, y - 18, v.W - 40, 58), '#b8361f', 12, 4);
  outlined(c, TEXT.cupChampion, cx, y, 24, GOLD, v.W - 60);
  outlined(c, TEXT.cupThemes[cup.themeId][0], cx, y + 25, FONT.display, '#fff', v.W - 60);
  const pop = Math.max(0, Math.min(1, (t - 0.8) / 0.3));
  if (pop > 0) {
    c.save();
    c.translate(cx, y + 70);
    const k = pop + Math.sin(pop * Math.PI) * 0.25;
    c.scale(k, k);
    circle(c, 0, 0, 22); ink(c, '#ffb347', 4);
    circle(c, 0, 0, 15); ink(c, '#7a3040', 2);
    drawTrophy(c, 0, 0, 10, true);
    c.restore();
    outlined(c, `${TEXT.cupBadge} ${cup.weekId}`, cx, y + 104, FONT.body, '#b9ffd8', v.W - 40);
  }
  const done = Math.min(1, t / 1.5);
  if (done < 1) for (let i = 0; i < Math.min(CONFETTI, CONFETTI_MAX); i++) {
    const x = ((i * 137.5) % v.W) + Math.sin(t * 6 + i) * 10;
    const fall = -20 + (t * (0.55 + (i % 7) * 0.09) + (i % 11) * 0.03) * v.H * 0.8;
    c.save();
    c.translate(x, fall);
    c.rotate(t * (4 + (i % 5)) + i);
    c.fillStyle = [GOLD, '#ff9f1c', '#fff6a8', '#e2452f'][i % 4];
    c.globalAlpha = 1 - Math.max(0, done - 0.75) * 4;
    c.fillRect(-4, -2, 8, 4);
    c.restore();
  }
  ui.button(c, 'cup-ok', r(cx - 110, v.H - (v.landscape ? 60 : 110), 220, 54), TEXT.cupOk, () => app.cupCelebrated(), { size: 22, fill: '#d0662c' }, 1);
}
