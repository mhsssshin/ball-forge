/** tier badge, tier gauge, ghost ball miniature and the slot-machine reel */
import type { Ghost, GhostBuild } from '../sim/ghost';
import { tierDef, tierGap, type RankState, type TierId } from '../sim/rank';
import { IDLE_AURA, drawAura } from './auraArt';
import { drawBall } from './balls';
import { FONT, outlined } from './fx';
import type { Rect } from './layout';
import { INK, ink, poly, star } from './shapes';
import { tierName } from '../i18n';
import { TEXT, gapText } from './strings';
import { box, roundPath } from './ui';
import { drawWeapon } from './weaponArt';

type C = CanvasRenderingContext2D;

/** a shield in the tier colour with its initial; master wears a star */
export function drawTierBadge(c: C, tier: TierId, x: number, y: number, r: number): void {
  const t = tierDef(tier);
  c.save();
  c.translate(x, y);
  poly(c, [-r * 0.85, -r * 0.8, r * 0.85, -r * 0.8, r * 0.85, r * 0.15, 0, r, -r * 0.85, r * 0.15]);
  ink(c, t.color, Math.max(2, r * 0.18));
  poly(c, [-r * 0.55, -r * 0.55, r * 0.55, -r * 0.55, r * 0.55, r * 0.05, 0, r * 0.62, -r * 0.55, r * 0.05]);
  c.fillStyle = '#00000038';
  c.fill();
  outlined(c, t.name[0], 0, -r * 0.08, r, '#fff');
  if (tier === 'master') { star(c, 0, -r * 0.95, 5, r * 0.45, r * 0.2, -Math.PI / 2); ink(c, '#ffe34d', 2); }
  c.restore();
}

/** tier-coloured inner frame for cards and the arena */
export function tierFrame(c: C, r: Rect, tier: TierId, width = 3, inset = 3): void {
  c.save();
  const q = { x: r.x + inset, y: r.y + inset, w: r.w - inset * 2, h: r.h - inset * 2 };
  roundPath(c, q, 9);
  c.lineWidth = width;
  c.strokeStyle = tierDef(tier).color;
  c.stroke();
  // a thin lit line inside the tier colour reads as a metal edge
  roundPath(c, { x: q.x + width / 2 + 0.5, y: q.y + width / 2 + 0.5, w: q.w - width - 1, h: q.h - width - 1 }, 7);
  c.lineWidth = 1;
  c.strokeStyle = '#ffffff38';
  c.stroke();
  c.restore();
}

/** progress bar toward the next tier with what is missing written on it */
export function drawRankGauge(c: C, r: Rect, rank: RankState): void {
  const g = tierGap(rank);
  box(c, r, INK, r.h / 2, 3);
  c.fillStyle = (g.next ?? tierDef(rank.tier)).color + '88';
  c.fillRect(r.x + 4, r.y + 3, (r.w - 8) * g.progress, r.h - 6);
  outlined(c, gapText(rank), r.x + r.w / 2, r.y + r.h / 2 + 1, FONT.label, '#fff', r.w - 14);
}

/** the whole build as it looks in the arena */
export function drawMiniBall(c: C, b: GhostBuild, x: number, y: number, R: number, t: number): void {
  c.save();
  c.translate(x, y);
  c.scale(R / 56, R / 56);
  const state = { ...IDLE_AURA, calm: (t * 3) % 10 };
  if (b.aura) drawAura(c, b.aura, 0, 0, 56, t, 'under', state, false);
  drawBall(c, 0, 0, 56, { base: b.base, look: 0 });
  if (b.aura) drawAura(c, b.aura, 0, 0, 56, t, 'over', state, false);
  [b.weapon1, b.weapon2].forEach((id, i) => {
    if (id) drawWeapon(c, id, 0, 0, 56, { angle: i ? Math.PI - 0.5 : -0.5, timer: 0.4, slot: i });
  });
  c.restore();
}

function ghostCard(c: C, r: Rect, g: Ghost, t: number): void {
  box(c, r, '#2c2342', 12, 4);
  tierFrame(c, r, g.tier, 3, 5);
  const R = Math.min(r.h * 0.22, 28);
  drawMiniBall(c, g.build, r.x + r.w * 0.2, r.y + r.h / 2, R, t);
  const x = r.x + r.w * 0.4, w = r.w * 0.56;
  outlined(c, g.nickname, x, r.y + r.h * 0.22, 17, '#fff', w, 'left');
  drawTierBadge(c, g.tier, x + 11, r.y + r.h * 0.5, 12);
  outlined(c, tierName(g.tier), x + 27, r.y + r.h * 0.5, 14, tierDef(g.tier).color, w - 27, 'left');
  outlined(c, `R ${g.rating} · ${TEXT.record(g.wins, g.losses)}`, x, r.y + r.h * 0.71, FONT.body, '#ffe9a8', w, 'left');
  outlined(c, g.source === 'online' ? TEXT.userGhost : TEXT.practiceGhost, r.x + r.w - 10, r.y + r.h - 12, FONT.label, '#b9aed8', w, 'right');
}

/** one window; candidates scroll upward through it. `pos` is a fractional index into the reel */
export function drawReel(c: C, win: Rect, reel: Ghost[], pos: number, t: number, locked: boolean): void {
  box(c, win, INK, 14, 4);
  const card = { x: win.x + 8, w: win.w - 16, h: win.h - 36 };
  const step = card.h + 8;
  const mid = win.y + (win.h - card.h) / 2;
  c.save();
  c.beginPath(); c.rect(win.x + 3, win.y + 3, win.w - 6, win.h - 6); c.clip();
  const at = Math.floor(pos);
  for (let i = at - 1; i <= at + 2; i++) {
    if (reel[i]) ghostCard(c, { ...card, y: mid + (i - pos) * step }, reel[i], t);
  }
  c.fillStyle = '#0b071266';
  c.fillRect(win.x, win.y, win.w, mid - win.y - 4);
  c.fillRect(win.x, mid + card.h + 4, win.w, win.y + win.h - mid - card.h - 4);
  c.restore();
  c.save();
  c.lineWidth = 4;
  c.strokeStyle = locked ? '#ffd23f' : '#8a78b8';
  c.strokeRect(win.x + 1, win.y + 1, win.w - 2, win.h - 2);
  for (const [x, dir] of [[win.x, 1], [win.x + win.w, -1]]) {
    poly(c, [x - dir * 6, win.y + win.h / 2 - 11, x + dir * 8, win.y + win.h / 2, x - dir * 6, win.y + win.h / 2 + 11]);
    ink(c, '#ffd23f', 3);
  }
  c.restore();
}
