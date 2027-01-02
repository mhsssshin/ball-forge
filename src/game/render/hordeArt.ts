/** Horde Challenge screens: the preset sheet, the cross shaped forge yard, the swarm, the HUD and the stamp card */
import { partName } from '../i18n';
import type { HordeMode } from '../hordeMode';
import { WEAPONS } from '../sim/data';
import {
  FOE_KINDS, FOE_STATS, GATES, LANE_MAX, LANE_MIN, PLAZA_MAX, PLAZA_MIN, TECHS, TIER_STATS, WORLD, canAfford, runSeconds, techCost, techOffer,
  upgradeCost, upgradeTarget, type FoeKind, type HordeRun, type TechId,
} from '../sim/horde';
import { presetParts } from '../sim/presets';
import type { Projectile, SaveData, Zone } from '../sim/types';
import { IDLE_AURA, drawAura, type AuraState } from './auraArt';
import { drawBall } from './balls';
import { FONT, outlined } from './fx';
import { drawPartIcon } from './icons';
import { hordeLayout, hordeSheetLayout, modalLayout, type Rect, type View } from './layout';
import { INK, circle, ink, poly } from './shapes';
import { TEXT } from './strings';
import { box, roundPath, type Ui } from './ui';
import { drawProjectile, drawZone } from './wallArt';
import { TIER_COLORS, drawWeapon } from './weaponArt';

type C = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

/** what the screens can do */
export interface HordeActions {
  choose(i: number): void;
  toggleEndless(): void;
  start(): void;
  back(): void;
  settings(): void;
  giveUp(): void;
  upgrade(): void;
  tech(): void;
  carryOn(): void;
  retry(): void;
  edit(): void;
  share(): void;
}

/** the camera never moves: this square of the world, centred on the plaza, fills the arena */
export const VIEW_SIZE = 600;
const VIEW_MIN = (WORLD - VIEW_SIZE) / 2;

const clock = (sec: number): string => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
const num = (n: number): string => n.toLocaleString('en-US');

// ---------- cached pictures ----------
interface Sprite { canvas: HTMLCanvasElement; half: number }

let cacheKey = '';
let sprites: Record<FoeKind, [Sprite, Sprite]> | null = null;
let floor: HTMLCanvasElement | null = null;

function canvasOf(w: number, h: number): [HTMLCanvasElement, C] {
  const el = document.createElement('canvas');
  el.width = Math.max(1, Math.ceil(w));
  el.height = Math.max(1, Math.ceil(h));
  return [el, el.getContext('2d')!];
}

/** shadow, body, eyes: drawn once per size, then only stamped */
function foeShape(c: C, kind: FoeKind, r: number, flash: boolean): void {
  const body = flash ? '#fff0f6' : kind === 'grunt' ? '#c2266b' : kind === 'runner' ? '#e0572f' : kind === 'brute' ? '#8e3b2a' : '#9b1d8f';
  const dark = flash ? '#ffc2dc' : kind === 'grunt' ? '#6d0f3f' : kind === 'runner' ? '#8a2a12' : kind === 'brute' ? '#4a1a12' : '#4c0a52';
  c.beginPath(); c.ellipse(0, r * 0.62, r * 0.95, r * 0.42, 0, 0, TAU); c.fillStyle = '#00000066'; c.fill();
  if (kind === 'grunt') {
    for (const s of [-1, 1]) { poly(c, [s * r * 0.25, -r * 0.7, s * r * 0.95, -r * 1.15, s * r * 0.85, -r * 0.35]); ink(c, '#ff8a5c', 3); }
    circle(c, 0, 0, r);
  } else if (kind === 'runner') {
    poly(c, [0, -r * 1.35, r * 0.6, -r * 0.5, r * 1.25, r * 0.15, r * 0.6, r * 0.9, -r * 0.6, r * 0.9, -r * 1.25, r * 0.15, -r * 0.6, -r * 0.5]);
  } else if (kind === 'brute') {
    poly(c, [-r * 0.55, -r, r * 0.55, -r, r * 1.1, 0, r * 0.55, r, -r * 0.55, r, -r * 1.1, 0]);
  } else {
    for (let i = -2; i <= 2; i++) { poly(c, [i * r * 0.34 - r * 0.18, -r * 0.8, i * r * 0.44, -r * (1.35 - Math.abs(i) * 0.1), i * r * 0.34 + r * 0.18, -r * 0.8]); ink(c, '#ffd23f', 3); }
    circle(c, 0, 0, r);
  }
  ink(c, dark, kind === 'mini-boss' ? 5 : 4);
  c.save();
  c.clip();
  circle(c, -r * 0.15, -r * 0.22, r * 0.86); c.fillStyle = body; c.fill();
  circle(c, -r * 0.38, -r * 0.45, r * 0.24); c.fillStyle = '#ffffff4d'; c.fill();
  if (kind === 'brute') {
    c.fillStyle = '#c98a4a'; c.fillRect(-r, -r * 0.08, r * 2, r * 0.26);
    c.fillStyle = INK; for (const x of [-0.65, 0, 0.65]) { circle(c, x * r, r * 0.05, r * 0.07); c.fill(); }
  }
  c.restore();
  for (const s of [-1, 1]) {
    poly(c, [s * r * 0.08, -r * 0.2, s * r * 0.58, -r * 0.46, s * r * 0.46, -r * 0.04]);
    c.fillStyle = '#ffe27a'; c.fill(); c.lineWidth = 2; c.strokeStyle = INK; c.stroke();
  }
  c.beginPath(); c.moveTo(-r * 0.32, r * 0.4); c.lineTo(-r * 0.1, r * 0.28); c.lineTo(r * 0.1, r * 0.42); c.lineTo(r * 0.32, r * 0.28); c.lineWidth = 2.5; c.strokeStyle = INK; c.stroke();
}

function makeSprite(kind: FoeKind, px: number, flash: boolean): Sprite {
  const r = FOE_STATS[kind].r;
  const half = r * 1.55;
  const [el, c] = canvasOf(half * 2 * px, half * 2 * px);
  c.scale(px, px);
  c.translate(half, half);
  foeShape(c, kind, r, flash);
  return { canvas: el, half };
}

/** dark slabs inside the cross, iron outside, a brazier at every gate */
function makeFloor(px: number): HTMLCanvasElement {
  const [el, c] = canvasOf(VIEW_SIZE * px, VIEW_SIZE * px);
  c.scale(px, px);
  c.translate(-VIEW_MIN, -VIEW_MIN);
  c.fillStyle = '#130d1d';
  c.fillRect(VIEW_MIN, VIEW_MIN, VIEW_SIZE, VIEW_SIZE);
  // bolted iron plates behind the walls
  for (let y = VIEW_MIN; y < VIEW_MIN + VIEW_SIZE; y += 100) {
    for (let x = VIEW_MIN; x < VIEW_MIN + VIEW_SIZE; x += 100) {
      c.fillStyle = '#1c1429'; c.fillRect(x + 3, y + 3, 94, 94);
      c.fillStyle = '#3a2c58'; for (const [dx, dy] of [[12, 12], [88, 12], [12, 88], [88, 88]]) { circle(c, x + dx, y + dy, 3.5); c.fill(); }
    }
  }
  const cross = (): void => {
    const a = LANE_MIN, b = LANE_MAX, p = PLAZA_MIN, q = PLAZA_MAX;
    poly(c, [a, 0, b, 0, b, p, q, p, q, a, WORLD, a, WORLD, b, q, b, q, q, b, q, b, WORLD, a, WORLD, a, q, p, q, p, b, 0, b, 0, a, p, a, p, p, a, p]);
  };
  cross();
  c.lineJoin = 'round';
  c.strokeStyle = INK; c.lineWidth = 22; c.stroke();
  c.strokeStyle = '#8a6a45'; c.lineWidth = 12; c.stroke();
  c.strokeStyle = '#d9a066'; c.lineWidth = 3; c.stroke();
  c.save();
  cross();
  c.clip();
  c.fillStyle = '#2a2038'; c.fillRect(0, 0, WORLD, WORLD);
  for (let i = 0, y = 0; y < WORLD; y += 50, i++) {
    for (let x = (i % 2) * -25; x < WORLD; x += 50) {
      c.fillStyle = (x * 7 + y * 13) % 150 < 50 ? '#312643' : '#2d223d';
      c.fillRect(x + 2, y + 2, 46, 46);
      c.fillStyle = '#ffffff0d'; c.fillRect(x + 2, y + 2, 46, 3);
    }
  }
  const glow = c.createRadialGradient(450, 450, 40, 450, 450, 330);
  glow.addColorStop(0, '#ffb34726'); glow.addColorStop(1, '#ffb34700');
  c.fillStyle = glow; c.fillRect(0, 0, WORLD, WORLD);
  // the anvil seal in the middle of the plaza
  c.strokeStyle = '#ffb34740'; c.lineWidth = 5;
  circle(c, 450, 450, 118); c.stroke();
  circle(c, 450, 450, 96); c.stroke();
  for (let i = 0; i < 8; i++) { const a = (i * TAU) / 8; c.beginPath(); c.moveTo(450 + Math.cos(a) * 96, 450 + Math.sin(a) * 96); c.lineTo(450 + Math.cos(a) * 118, 450 + Math.sin(a) * 118); c.stroke(); }
  // heat from the gates down every lane
  for (const g of GATES) {
    const heat = c.createRadialGradient(g.x, g.y, 30, g.x, g.y, 300);
    heat.addColorStop(0, '#ff3d6a66'); heat.addColorStop(1, '#ff3d6a00');
    c.fillStyle = heat; c.fillRect(0, 0, WORLD, WORLD);
  }
  c.restore();
  return el;
}

function ensureCache(px: number): void {
  const key = px.toFixed(3);
  if (key === cacheKey && sprites) return;
  cacheKey = key;
  sprites = Object.fromEntries(FOE_KINDS.map((k) => [k, [makeSprite(k, px, false), makeSprite(k, px, true)]])) as Record<FoeKind, [Sprite, Sprite]>;
  floor = makeFloor(px);
}

// ---------- the fight ----------
const shot: Projectile = { team: 0, kind: 'turret', x: 0, y: 0, vx: 0, vy: 0, r: 0, dmg: 0, life: 0, age: 0, pierce: false, spent: false, bounce: 0, turnAt: 0 };
const zone: Zone = { team: 0, kind: 'venom', x: 0, y: 0, r: 0, life: 0, maxLife: 0, tick: 0, fuse: 0, angle: 0 };
const auraState: AuraState = { ...IDLE_AURA };

function drawSwarm(c: C, h: HordeRun): void {
  const s = sprites!;
  for (let i = 0; i < h.foes.length; i++) {
    const f = h.foes[i];
    if (f.state !== 'alive') continue;
    const sprite = s[f.kind][f.flash > 0 ? 1 : 0];
    c.drawImage(sprite.canvas, f.x - sprite.half, f.y - sprite.half, sprite.half * 2, sprite.half * 2);
    if (f.poisonT > 0 || f.burnT > 0 || f.slowT > 0) {
      c.fillStyle = f.burnT > 0 ? '#ff9a3d' : f.poisonT > 0 ? '#a6ff4d' : '#a8e6ff';
      c.fillRect(f.x - 4, f.y - f.r - 14, 8, 8);
    }
    // hp pip: the big ones always, the small ones once hurt
    if (f.kind === 'brute' || f.kind === 'mini-boss' || f.hp < f.maxHp) {
      const w = f.r * 1.5, y = f.y + f.r + 3;
      c.fillStyle = INK; c.fillRect(f.x - w / 2 - 1.5, y - 1.5, w + 3, 8);
      c.fillStyle = '#ff4fa3'; c.fillRect(f.x - w / 2, y, w * Math.max(0, f.hp / f.maxHp), 5);
    }
  }
}

function drawPlayer(c: C, h: HordeRun, t: number): void {
  const l = h.loadout;
  const dir = Math.atan2(h.vy, h.vx);
  auraState.shield = h.shield; auraState.hp = h.hp / h.maxHp; auraState.calm = h.calm; auraState.dir = dir;
  if (h.decoy.life > 0) drawBall(c, h.decoy.x, h.decoy.y, 33, { base: l.base, look: Math.atan2(h.decoy.vy, h.decoy.vx) });
  if (l.aura) drawAura(c, l.aura, h.x, h.y, h.r, t, 'under', auraState);
  drawBall(c, h.x, h.y, h.r, { base: l.base, look: dir, hurt: 1 - h.hp / h.maxHp, flash: h.hurtT > 0.25 ? 0.5 : 0 });
  if (l.aura) drawAura(c, l.aura, h.x, h.y, h.r, t, 'over', auraState);
  for (const i of [0, 1] as const) {
    const id = i === 0 ? l.weapon1 : l.weapon2;
    if (!id) continue;
    const tier = h.tiers[i];
    drawWeapon(c, id, h.x, h.y, h.r, { angle: h.angle[i], timer: h.timer[i], slot: i, bumps: h.bumps[i], tier: tier || undefined, stretch: TIER_STATS[tier].reach });
  }
}

function drawEffects(c: C, mode: HordeMode, h: HordeRun): void {
  const fx = mode.fx;
  for (const q of fx.rings) {
    if (q.life <= 0) continue;
    const a = Math.min(1, q.life * 4);
    c.globalAlpha = a;
    circle(c, q.x, q.y, q.r * (1 - q.life * 0.8));
    if (q.fill) { c.fillStyle = q.color + '44'; c.fill(); }
    c.lineWidth = 7; c.strokeStyle = q.color; c.stroke();
  }
  for (const q of fx.beams) {
    if (q.life <= 0) continue;
    c.globalAlpha = Math.min(1, q.life * 8);
    c.lineCap = 'round';
    c.beginPath(); c.moveTo(q.x, q.y);
    if (q.jagged) for (let i = 1; i < 5; i++) { const k = i / 5, j = i % 2 ? 18 : -18; c.lineTo(q.x + (q.x2 - q.x) * k + j, q.y + (q.y2 - q.y) * k - j); }
    c.lineTo(q.x2, q.y2);
    c.lineWidth = q.width * 2 + 6; c.strokeStyle = q.color; c.stroke();
    c.lineWidth = Math.max(3, q.width * 0.7); c.strokeStyle = '#fff'; c.stroke();
  }
  c.globalAlpha = 1;
  for (const p of fx.particles) {
    if (p.life <= 0) continue;
    c.fillStyle = p.color;
    c.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
  }
  // run coins on their way to the ball
  c.fillStyle = '#ffd23f';
  c.strokeStyle = '#7a4a10';
  c.lineWidth = 2;
  c.beginPath();
  for (let i = 0; i < h.coins.length; i++) {
    const k = h.coins[i];
    if (!k.live) continue;
    c.moveTo(k.x + 6, k.y);
    c.arc(k.x, k.y, 6, 0, TAU);
  }
  c.fill();
  c.stroke();
}

function drawWorld(c: C, mode: HordeMode, h: HordeRun, a: Rect, px: number, t: number): void {
  const k = a.w / VIEW_SIZE;
  ensureCache(k * px);
  c.save();
  roundPath(c, a, 14);
  c.clip();
  c.drawImage(floor!, a.x, a.y, a.w, a.h);
  c.translate(a.x, a.y);
  c.scale(k, k);
  c.translate(-VIEW_MIN, -VIEW_MIN);
  for (let i = 0; i < h.zones.length; i++) {
    const z = h.zones[i];
    if (!z.live) continue;
    zone.kind = z.kind; zone.x = z.x; zone.y = z.y; zone.r = z.r; zone.life = z.life; zone.maxLife = z.maxLife; zone.tick = z.tick; zone.fuse = z.fuse; zone.angle = z.angle;
    drawZone(c, zone, t);
  }
  drawSwarm(c, h);
  drawPlayer(c, h, t);
  for (let i = 0; i < h.shots.length; i++) {
    const p = h.shots[i];
    if (!p.live) continue;
    shot.kind = p.kind; shot.x = p.x; shot.y = p.y; shot.vx = p.vx; shot.vy = p.vy; shot.r = p.r; shot.age = p.age;
    drawProjectile(c, shot, t);
  }
  drawEffects(c, mode, h);
  c.restore();
  roundPath(c, a, 14);
  if (mode.fx.hurt > 0) { c.lineWidth = 12; c.strokeStyle = `rgba(255,60,90,${mode.fx.hurt * 2.5})`; c.stroke(); }
  c.lineWidth = 5; c.strokeStyle = INK; c.stroke();
  // floating damage, in screen space so that it is never smaller than the smallest lettering
  for (const n of mode.fx.numbers) {
    if (n.life <= 0) continue;
    const x = a.x + (n.x - VIEW_MIN) * k, y = a.y + (n.y - VIEW_MIN) * k;
    if (x > a.x + 14 && x < a.x + a.w - 14 && y > a.y + 10 && y < a.y + a.h - 10) outlined(c, String(n.value), x, y, FONT.body, '#fff2a8');
  }
}

/** an arrow on each edge pointing at the gate beyond it; red and beating while a wave is coming */
function gateMarkers(c: C, ui: Ui, a: Rect, warn: number, t: number): void {
  const s = 14;
  const spots: [number, number, number][] = [[a.x + a.w / 2, a.y + 16, -Math.PI / 2], [a.x + a.w / 2, a.y + a.h - 16, Math.PI / 2], [a.x + 16, a.y + a.h / 2, Math.PI], [a.x + a.w - 16, a.y + a.h / 2, 0]];
  spots.forEach(([x, y, angle], i) => {
    ui.region(`horde-gate-${i}`, { x: x - s, y: y - s, w: s * 2, h: s * 2 });
    const hot = warn > 0 && Math.sin(t * 16) > -0.3;
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    const k = hot ? 1.1 : 0.85;
    c.scale(k, k);
    poly(c, [12, 0, -8, -11, -3, 0, -8, 11]);
    ink(c, hot ? '#ff2e63' : '#a8456a', 3);
    c.restore();
  });
}

const TECH_TEXT: Record<TechId, 'techSpin' | 'techPierce' | 'techLeech' | 'techRadius'> = { spin: 'techSpin', pierce: 'techPierce', leech: 'techLeech', radius: 'techRadius' };

function coinMark(c: C, x: number, y: number, r: number): void {
  circle(c, x, y, r); ink(c, '#ffd23f', 2.5);
  circle(c, x, y, r * 0.45); c.fillStyle = '#fff3b0'; c.fill();
}

/** UPGRADE and TECH: name, what it does next and the price */
function buyButton(c: C, ui: Ui, id: string, r: Rect, title: string, what: string, cost: number | null, enabled: boolean, fill: string, tap: () => void): void {
  ui.button(c, id, r, '', tap, { fill: enabled ? fill : '#3a3050', disabled: !enabled });
  const x = r.x + r.w / 2, w = r.w - 12;
  outlined(c, title, x, r.y + 20, 17, '#fff', w);
  outlined(c, what, x, r.y + r.h / 2 + 1, FONT.label, '#ffe9a8', w);
  const y = r.y + r.h - 24;
  if (cost === null) outlined(c, TEXT.hordeMax, x, y, 15, '#b9aed8', w);
  else {
    coinMark(c, x - 24, y, 7);
    outlined(c, num(cost), x + 8, y, 15, enabled ? '#ffd23f' : '#b9aed8', w - 40);
  }
}

function drawHud(c: C, v: View, ui: Ui, mode: HordeMode, h: HordeRun, save: SaveData, act: HordeActions, t: number): void {
  const L = hordeLayout(v);
  const live = h.phase === 'run';
  ui.button(c, 'horde-exit', L.exit, '✕', () => act.giveUp(), { size: 20, fill: '#6a2f45', disabled: !live });
  ui.button(c, 'horde-gear', L.gear, '⚙', () => act.settings(), { size: 20, fill: '#463a6c' });
  ui.region('horde-count', L.hud);
  box(c, L.hud, '#2c2342');
  const cx = L.hud.x + L.hud.w / 2, w = L.hud.w - 14;
  outlined(c, TEXT.foesDown, cx, L.hud.y + 17, FONT.display, '#ff8fc4', w);
  outlined(c, num(h.kills), cx, L.hud.y + 46, 34, '#ffd23f', w);
  outlined(c, TEXT.hordeStat(h.wave, clock(runSeconds(h))), cx, L.hud.y + L.hud.h - 14, FONT.label, '#fff', w);

  ui.region('horde-hp', L.hp);
  box(c, L.hp, '#1a1228', 8, 3);
  const f = Math.max(0, h.hp / h.maxHp);
  if (f > 0) {
    roundPath(c, { x: L.hp.x + 3, y: L.hp.y + 3, w: (L.hp.w - 6) * f, h: L.hp.h - 6 }, 5);
    c.fillStyle = f > 0.5 ? '#3fd37a' : f > 0.25 ? '#ffb347' : '#ff4f6a';
    c.fill();
  }
  outlined(c, `HP ${Math.ceil(h.hp)}`, L.hp.x + L.hp.w / 2, L.hp.y + L.hp.h / 2, FONT.label, '#fff', L.hp.w - 8);
  if (L.name) {
    ui.region('horde-name', L.name);
    const i = mode.presetIndex();
    outlined(c, save.presets[i]?.name ?? '', L.name.x + L.name.w / 2, L.name.y + L.name.h / 2, FONT.label, '#d9cff2', L.name.w);
  }

  const slot = upgradeTarget(h);
  const weapon = slot === null ? null : slot === 0 ? h.loadout.weapon1 : h.loadout.weapon2;
  const next = slot === null ? '' : `${partName(weapon!)} → ${h.tiers[slot] === 0 ? TEXT.tierRare : TEXT.tierEpic}`;
  buyButton(c, ui, 'horde-upgrade', L.upgrade, TEXT.hordeUpgrade, next, slot === null ? null : upgradeCost(h), slot !== null && canAfford(h, upgradeCost(h)), slot !== null && h.tiers[slot] === 1 ? '#7a44b0' : '#2f8a5a', () => act.upgrade());
  buyButton(c, ui, 'horde-tech', L.tech, TEXT.hordeTech, TEXT[TECH_TEXT[techOffer(h)]], techCost(h), canAfford(h, techCost(h)), '#2c6f9a', () => act.tech());

  ui.region('horde-coins', L.coins);
  box(c, L.coins, '#2c2342');
  const mx = L.coins.x + L.coins.w / 2;
  coinMark(c, mx, L.coins.y + 18, 10);
  outlined(c, num(Math.floor(h.purse)), mx, L.coins.y + L.coins.h / 2 + 5, 20, '#ffd23f', L.coins.w - 10);
  if (L.coins.h > 70) outlined(c, TEXT.hordeCoins, mx, L.coins.y + L.coins.h - 16, FONT.label, '#b9aed8', L.coins.w - 8);

  const a = L.arena;
  gateMarkers(c, ui, a, mode.fx.warn, t);
  const ax = a.x + a.w / 2;
  if (mode.fx.bannerT > 0 && live) {
    const b = mode.fx.banner;
    const text = b === 'wave' ? TEXT.hordeMilestone(num(Math.floor(h.kills / 25) * 25), h.wave) : b === 'boss' ? TEXT.hordeBoss : b === 'clear' ? (mode.fx.reached > 1000 ? TEXT.hordeReached(num(mode.fx.reached)) : TEXT.hordeClear) :TEXT[TECH_TEXT[TECHS[(h.seed + h.techs - 1) % TECHS.length]]];
    outlined(c, text, ax, a.y + a.h * 0.16, b === 'wave' ? 20 : 28, b === 'boss' ? '#ff4fa3' : b === 'tech' ? '#5ad1ff' : '#ffd23f', a.w - 24);
  }
  // the upgrade pop is the biggest thing on the screen
  if (mode.fx.tierT > 0) {
    const tier = mode.fx.tier;
    const pop = Math.min(1, (1.3 - mode.fx.tierT) * 7);
    const size = 30 + 26 * pop + Math.sin(t * 20) * 2;
    const slotId = mode.fx.tierSlot === 0 ? h.loadout.weapon1 : h.loadout.weapon2;
    c.save();
    c.globalAlpha = Math.min(1, mode.fx.tierT * 3);
    outlined(c, tier >= 2 ? TEXT.tierEpic : TEXT.tierRare, ax, a.y + a.h * 0.34, size, TIER_COLORS[tier] || '#fff', a.w - 20);
    if (slotId) outlined(c, `${partName(slotId)} ▲ ${WEAPONS[slotId].arms && WEAPONS[slotId].arms! > 1 ? '×' + WEAPONS[slotId].arms : ''}`.trim(), ax, a.y + a.h * 0.34 + 38, 18, '#fff', a.w - 20);
    c.restore();
  }
}

// ---------- the stamp card ----------
function drawCard(c: C, v: View, ui: Ui, mode: HordeMode, h: HordeRun, save: SaveData, act: HordeActions): void {
  const clear = h.phase === 'clear';
  const { panel } = modalLayout(v, clear ? 374 : 330);
  c.fillStyle = '#0b0712cc';
  c.fillRect(0, 0, v.W, v.H);
  ui.region('dim', { x: 0, y: 0, w: 0, h: 0 }, 1);
  box(c, panel, '#3a2c58', 20, 6);
  const cx = panel.x + panel.w / 2, w = panel.w - 32, y = panel.y;
  ui.button(c, 'horde-card-close', { x: panel.x + panel.w - 48, y: y + 8, w: 40, h: 40 }, '✕', () => act.back(), { size: 18, fill: '#6a58a0' }, 1);
  const line = (id: string, text: string, ly: number, size: number, color: string, width = w): void => {
    ui.region(id, { x: cx - width / 2, y: ly - size / 2 - 1, w: width, h: size + 2 }, 1);
    outlined(c, text, cx, ly, size, color, width);
  };
  // the stamp
  const stamp = { x: cx - 84, y: y + 14, w: 168, h: 30 };
  box(c, stamp, '#8d2250', 8, 3);
  line('card-stamp', TEXT.foesDown, y + 29, 20, '#fff', 156);
  line('card-count', num(h.kills), y + 74, 48, '#ffd23f');
  const i = mode.presetIndex();
  line('card-name', `${save.presets[i]?.name ?? ''}${mode.card!.newBest ? ` · ${TEXT.hordeNewBest}` : ''}`, y + 110, 15, mode.card!.newBest ? '#5dffb0' : '#fff');
  line('card-stat', TEXT.hordeStat(h.wave, clock(runSeconds(h))), y + 131, FONT.body, '#ffe9a8');
  const k = h.killsBy;
  const l = h.loadout;
  line('card-weapons', [`${partName(l.weapon1)} ${num(k.weapon1)}`, l.weapon2 ? `${partName(l.weapon2)} ${num(k.weapon2)}` : ''].filter(Boolean).join(' · '), y + 151, FONT.label, '#fff');
  line('card-others', `${TEXT.hordeRam} ${num(k.ram)} · ${TEXT.hordeStatus} ${num(k.status)} · ${TEXT.hordeWall} ${num(k.wall)} · ${TEXT.hordeBody} ${num(k.body)}`, y + 169, FONT.label, '#b9aed8');
  line('card-reward', TEXT.hordeReward(h.paid), y + 188, FONT.body, '#ffd23f');
  let top = y + 202;
  if (clear) {
    ui.button(c, 'horde-endless-go', { x: panel.x + 16, y: top, w, h: 46 }, TEXT.hordeCarryOn, () => act.carryOn(), { size: 18, fill: '#8d2250' }, 1);
    top += 48;
  }
  ui.button(c, 'horde-retry', { x: panel.x + 16, y: top, w, h: 58 }, TEXT.retry, () => act.retry(), { size: 22, fill: '#d0662c' }, 1);
  const half = (w - 8) / 2;
  ui.button(c, 'horde-edit', { x: panel.x + 16, y: top + 62, w: half, h: 52 }, TEXT.editPreset, () => act.edit(), { size: 14, fill: '#3f6a9a' }, 1);
  ui.button(c, 'horde-share', { x: panel.x + 24 + half, y: top + 62, w: half, h: 52 }, TEXT.shareBuild, () => act.share(), { size: 14, fill: '#2f8a6a' }, 1);
}

// ---------- the preset sheet ----------
function drawSheet(c: C, v: View, ui: Ui, mode: HordeMode, save: SaveData, act: HordeActions, t: number): void {
  const L = hordeSheetLayout(v, save.presets.length);
  ui.region('horde-title', L.title);
  const tx = L.title.x + L.title.w / 2;
  outlined(c, TEXT.hordeName, tx, L.title.y + 24, 26, '#ffd23f', L.title.w);
  outlined(c, TEXT.hordeVs, tx, L.title.y + 60, 30, '#ff4fa3', L.title.w);
  save.presets.forEach((p, i) => {
    const r = L.cards[i];
    const picked = i === mode.pick;
    ui.button(c, `horde-preset-${i}`, r, '', () => act.choose(i), { fill: picked ? '#a8552a' : '#3a2f5c', selected: picked });
    const parts = presetParts(save, i);
    const cy = r.y + r.h / 2 - 3;
    drawBall(c, r.x + 32, cy + 2, 18, { base: parts.base, look: 0 });
    const ids = [parts.weapon1, parts.weapon2, parts.aura, parts.wall];
    ids.forEach((id, k) => { if (id) drawPartIcon(c, id, r.x + 74 + k * 30, cy + 12, 11); });
    const right = r.x + r.w - 14;
    outlined(c, p.name, r.x + 62, cy - 14, 15, '#fff', r.w * 0.42, 'left');
    const best = save.horde.best[p.id];
    outlined(c, best ? TEXT.hordeBest(num(best.foes)) : TEXT.hordeNoBest, right, cy - 14, FONT.label, best ? '#ffd23f' : '#b9aed8', r.w * 0.4, 'right');
  });
  if (save.horde.cleared > 0) ui.button(c, 'horde-endless', L.endless, TEXT.hordeEndlessOn(mode.endless), () => act.toggleEndless(), { size: 14, fill: mode.endless ? '#8d2250' : '#463a6c' });
  const pulse = 1 + Math.sin(t * 6) * 0.02;
  const s = L.start;
  ui.button(c, 'horde-start', { x: s.x - (s.w * (pulse - 1)) / 2, y: s.y, w: s.w * pulse, h: s.h }, TEXT.hordeStart, () => act.start(), { size: 30, fill: '#e2452f' });
  ui.button(c, 'horde-back', L.back, TEXT.hordeBack, () => act.back(), { size: 18, fill: '#6a58a0' });
}

/** `px` is device pixels per virtual pixel */
export function drawHorde(c: C, v: View, ui: Ui, mode: HordeMode, save: SaveData, act: HordeActions, px: number, t: number): void {
  const h = mode.run;
  if (!h) return drawSheet(c, v, ui, mode, save, act, t);
  drawWorld(c, mode, h, hordeLayout(v).arena, px, t);
  drawHud(c, v, ui, mode, h, save, act, t);
  if (mode.card) drawCard(c, v, ui, mode, h, save, act);
}
