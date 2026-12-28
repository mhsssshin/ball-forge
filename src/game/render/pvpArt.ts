/** tier badge, tier gauge, ghost ball miniature and the slot-machine reel */
import type { Ghost, GhostBuild } from '../sim/ghost';
import { tierDef, tierGap, type RankState, type TierId } from '../sim/rank';
import { IDLE_AURA, drawAura } from './auraArt';
import { drawBall } from './balls';
import { outlined } from './fx';
import type { Rect } from './layout';
import { INK, ink, poly, star } from './shapes';
import { box } from './ui';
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
  c.lineWidth = width;
  c.strokeStyle = tierDef(tier).color;
  c.strokeRect(r.x + inset, r.y + inset, r.w - inset * 2, r.h - inset * 2);
  c.restore();
}

export function gapText(rank: RankState): string {
  const g = tierGap(rank);
  if (!g.next) return '최고 티어 유지 중';
  const need = [g.rating ? `레이팅 ${g.rating}` : '', g.wins ? `${g.wins}승` : '', g.winRate ? `승률 ${Math.round(g.winRate * 100)}%` : ''].filter(Boolean);
  return need.length ? `${g.next.name}까지 ${need.join(' · ')}` : `${g.next.name} 승급 조건 충족`;
}

/** progress bar toward the next tier with what is missing written on it */
export function drawRankGauge(c: C, r: Rect, rank: RankState): void {
  const g = tierGap(rank);
  box(c, r, INK, r.h / 2, 3);
  c.fillStyle = (g.next ?? tierDef(rank.tier)).color + '88';
  c.fillRect(r.x + 4, r.y + 3, (r.w - 8) * g.progress, r.h - 6);
  outlined(c, gapText(rank), r.x + r.w / 2, r.y + r.h / 2 + 1, Math.min(13, r.h * 0.65), '#fff', r.w - 14);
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
  outlined(c, g.nickname, x, r.y + r.h * 0.23, 17, '#fff', w, 'left');
  drawTierBadge(c, g.tier, x + 11, r.y + r.h * 0.5, 12);
  outlined(c, tierDef(g.tier).name, x + 27, r.y + r.h * 0.5, 14, tierDef(g.tier).color, w - 27, 'left');
  outlined(c, `R ${g.rating} · ${g.wins}승 ${g.losses}패`, x, r.y + r.h * 0.74, 12, '#ffe9a8', w, 'left');
  outlined(c, g.source === 'online' ? '유저 고스트' : '연습 고스트', r.x + r.w - 10, r.y + r.h - 12, 9, '#b9aed8', w, 'right');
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
