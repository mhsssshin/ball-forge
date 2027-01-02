/** preset chips of the forge, the round choice over the arena, the preset dialogs and the per-round result */
import { TEXT, partName } from '../i18n';
import { PRESET_USES, canChoosePreset, summarizeRounds } from '../sim/match';
import type { RoundEntry } from '../sim/types';
import { presetParts } from '../sim/presets';
import { FONT, outlined } from './fx';
import { drawPartIcon } from './icons';
import { modalLayout, presetChips, presetStrip, type Rect, type View } from './layout';
import type { App, Modal } from './screens';
import { box, type Ui } from './ui';

type C = CanvasRenderingContext2D;

const label = (i: number): string => `P${i + 1}`;

/** "P2 Frost…": the name is cut to what fits, and left out where not even a piece of it does */
function chipText(c: C, i: number, name: string, width: number, size: number): string {
  c.font = `bold ${size}px Arial, system-ui, sans-serif`;
  const fits = (s: string): boolean => c.measureText(s).width <= width;
  const chars = Array.from(name);
  for (let n = chars.length; n > 0; n--) {
    const text = `${label(i)} ${chars.slice(0, n).join('').trim()}${n < chars.length ? '…' : ''}`;
    if (fits(text)) return n < Math.min(2, chars.length) ? label(i) : text;
  }
  return label(i);
}

/** a small pencil for the edit button */
function pencil(c: C, x: number, y: number): void {
  c.save();
  c.translate(x, y);
  c.rotate(-Math.PI / 4);
  box(c, { x: -10, y: -4, w: 15, h: 8 }, '#ffd23f', 2, 2);
  c.beginPath(); c.moveTo(5, -4); c.lineTo(12, 0); c.lineTo(5, 4); c.closePath();
  c.fillStyle = '#ffe9c4'; c.fill(); c.lineWidth = 2; c.strokeStyle = '#150d1c'; c.stroke();
  c.restore();
}

/** in send order; a tap edits that preset, a second tap (or the pencil) opens its dialog */
/** the horde record under a preset name: with the word, the bare number, or nothing where neither fits unsqueezed */
function chipBest(c: C, foes: number | undefined, width: number): string | undefined {
  if (!foes) return undefined;
  const n = foes.toLocaleString('en-US');
  c.font = `bold ${FONT.label}px Arial, system-ui, sans-serif`;
  return [TEXT.hordeBest(n), n].find((text) => c.measureText(text).width <= width);
}

export function drawPresetChips(c: C, ui: Ui, bar: Rect, app: App): void {
  const s = app.save;
  const L = presetChips(bar, s.presets.length);
  s.lineup.forEach((p, at) => {
    const r = L.chips[at];
    const active = p === s.activePreset;
    ui.button(c, `preset-${p}`, r, chipText(c, p, s.presets[p].name, r.w - 14, 13), () => app.tapPreset(p), { size: 13, sub: chipBest(c, s.horde.best[s.presets[p].id]?.foes, r.w - 14), selected: active, fill: active ? '#d0662c' : '#463a6c' });
  });
  if (L.add) ui.button(c, 'preset-add', L.add, '+', () => app.openPresetNew(), { size: 20, fill: '#2f8a6a' });
  ui.button(c, 'preset-edit', L.edit, '', () => app.openPreset(), { fill: '#3f6a9a' });
  pencil(c, L.edit.x + L.edit.w / 2, L.edit.y + L.edit.h / 2 - 2);
}

/** true while the round choice is on screen */
export const stripShown = (app: App): boolean => !app.intro && app.match.phase === 'aim' && (app.match.roster?.order.length ?? 0) > 1;

export function drawPresetStrip(c: C, ui: Ui, arena: Rect, app: App): void {
  const m = app.match;
  const order = m.roster!.order;
  presetStrip(arena, order.length).forEach((r, at) => {
    const p = order[at];
    const now = p === m.presetIndex;
    const used = m.roundLog.filter((e) => e.presetIndex === p).length;
    const open = now || canChoosePreset(m, p);
    const name = app.save.presets[p]?.name ?? '';
    const sub = !open && used >= PRESET_USES ? TEXT.presetSpent : TEXT.presetUses(used);
    ui.button(c, `round-${p}`, r, chipText(c, p, name, r.w - 14, 14), () => app.pickRound(p), { size: 14, sub, selected: now, disabled: !open, fill: now ? '#d0662c' : '#463a6cee' });
  });
}

/** score, one cell per round and the record of each preset; fills `r` (70 high) */
export function drawRoundResult(c: C, ui: Ui, r: Rect, rounds: readonly RoundEntry[], wins: readonly [number, number]): void {
  ui.region('round-strip', r, 1);
  const cx = r.x + r.w / 2;
  outlined(c, `${wins[0]}–${wins[1]}`, cx, r.y + 10, 20, wins[0] > wins[1] ? '#ffd23f' : '#9fb4ff', r.w);
  const gap = 4;
  const w = (r.w - 4 * gap) / 5;
  const x0 = cx - (rounds.length * (w + gap) - gap) / 2;
  rounds.forEach((e, i) => {
    const cell = { x: x0 + i * (w + gap), y: r.y + 22, w, h: 34 };
    const won = e.winner === 0;
    box(c, cell, won ? '#2f8a6a' : '#9a3f58', 8, 3);
    outlined(c, `R${e.round}`, cell.x + w / 2, cell.y + 10, FONT.label, '#e8e0ff', w - 4);
    outlined(c, `${label(e.presetIndex)} ${won ? TEXT.winMark : TEXT.lossMark}`, cell.x + w / 2, cell.y + 25, 13, '#fff', w - 4);
  });
  outlined(c, summarizeRounds(rounds).map((x) => TEXT.presetRecord(label(x.preset), x.wins, x.losses)).join(' · '), cx, r.y + 64, FONT.label, '#ffe9a8', r.w);
}

export function drawPresetModal(c: C, v: View, ui: Ui, app: App, m: Extract<Modal, { kind: 'preset' | 'preset-new' }>): void {
  const fresh = m.kind === 'preset-new';
  const { panel: p } = modalLayout(v, fresh ? 244 : 330);
  const s = app.save;
  c.fillStyle = '#0b0712bb';
  c.fillRect(0, 0, v.W, v.H);
  ui.region('dim', { x: 0, y: 0, w: 0, h: 0 }, 1);
  box(c, p, '#3a2c58', 20, 6);
  const cx = p.x + p.w / 2, x = p.x + 16, w = p.w - 32;
  if (fresh) {
    outlined(c, TEXT.presetNew, cx, p.y + 28, 22, '#ffd23f', w);
    ui.button(c, 'preset-copy', { x, y: p.y + 54, w, h: 56 }, TEXT.presetCopy, () => app.addPreset(true), { size: 18, fill: '#d0662c' }, 1);
    ui.button(c, 'preset-fresh', { x, y: p.y + 116, w, h: 56 }, TEXT.presetFresh, () => app.addPreset(false), { size: 18, fill: '#3f6a9a' }, 1);
    ui.button(c, 'preset-close', { x, y: p.y + 182, w, h: 48 }, TEXT.cancel, () => app.closeModal(), { size: 16 }, 1);
    return;
  }
  const active = s.activePreset;
  const build = presetParts(s, active);
  outlined(c, `${TEXT.presetTitle(label(active))} · ${s.presets[active].name}`, cx, p.y + 25, 20, '#ffd23f', w);
  const parts = [build.base, build.wall, build.aura, build.weapon1, build.weapon2].filter((id) => !!id);
  parts.forEach((id, i) => drawPartIcon(c, id!, cx + (i - (parts.length - 1) / 2) * 34, p.y + 55, 13));
  outlined(c, partName(build.base), cx, p.y + 78, FONT.label, '#d9cff2', w);
  outlined(c, TEXT.presetOrder, cx, p.y + 97, FONT.label, '#b9aed8', w);
  const gap = 4;
  const cw = Math.min(112, (w - (s.lineup.length - 1) * gap) / s.lineup.length);
  const left = cx - (s.lineup.length * (cw + gap) - gap) / 2;
  s.lineup.forEach((q, at) => {
    const r = { x: left + at * (cw + gap), y: p.y + 110, w: cw, h: 52 };
    const picked = m.swap === q;
    ui.button(c, `order-${q}`, r, chipText(c, q, s.presets[q].name, cw - 14, 13), () => app.swapTap(q), { size: 13, sub: String(at + 1), selected: picked, fill: picked ? '#d0662c' : '#463a6c' }, 1);
  });
  ui.button(c, 'preset-rename', { x, y: p.y + 170, w, h: 50 }, TEXT.presetRename, () => app.editPresetName(), { size: 17, fill: '#3f6a9a' }, 1);
  ui.button(c, 'preset-delete', { x, y: p.y + 224, w, h: 46 }, m.sure ? TEXT.presetDeleteSure : TEXT.presetDelete, () => app.deletePreset(), { size: 15, disabled: s.presets.length <= 1, fill: m.sure ? '#c0303c' : '#8a4a5c' }, 1);
  ui.button(c, 'preset-close', { x, y: p.y + 272, w, h: 50 }, TEXT.close, () => app.closeModal(), { size: 18, fill: '#d0662c' }, 1);
}
