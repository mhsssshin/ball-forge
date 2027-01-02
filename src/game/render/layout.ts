/** virtual-pixel layouts: portrait (390 wide) and landscape (390 tall), letterboxed into any viewport */
export interface Rect { x: number; y: number; w: number; h: number }
export interface View { W: number; H: number; scale: number; ox: number; oy: number; landscape: boolean }

export function computeView(vw: number, vh: number): View {
  const aspect = vw / Math.max(1, vh);
  let W: number, H: number;
  const landscape = aspect >= 1.4;
  if (landscape) { H = 390; W = Math.min(880, Math.round(390 * aspect)); }
  else if (aspect <= 390 / 660) { W = 390; H = Math.min(900, Math.round(390 / aspect)); }
  else { W = 390; H = 660; }
  const scale = Math.min(vw / W, vh / H);
  return { W, H, scale, ox: (vw - W * scale) / 2, oy: (vh - H * scale) / 2, landscape };
}

const r = (x: number, y: number, w: number, h: number): Rect => ({ x, y, w, h });

export interface BattleLayout { arena: Rect; player: Rect; enemy: Rect; forge: Rect; pvp: Rect; sound: Rect; mode: Rect; prev: Rect; stage: Rect; next: Rect; dash: Rect; daily: Rect }

/** over the attract fight: title and rank line from the top, the mode chips and FIGHT! from the bottom; FIGHT! breathes by 4% */
export function introCards(a: Rect): { title: Rect; rank: Rect; fight: Rect; slots: Rect } {
  const x = a.x + a.w * 0.04, w = a.w * 0.92;
  // two rows of chips
  const slots = r(x, a.y + a.h - 130, w, 122);
  const fight = r(a.x + a.w * 0.19, slots.y - 76, a.w * 0.62, 64);
  const title = r(x, a.y + a.h * 0.08, w, 52);
  const rank = r(a.x + (a.w - 220) / 2, title.y + title.h + 10, 220, 40);
  return { title, rank, fight, slots };
}

/** the chips, each row centred: one row of up to four, or two rows (3 + 2 for five) */
export function modeSlotRects(area: Rect, count: number): Rect[] {
  const gap = 6;
  const rows = count > 4 ? 2 : 1;
  const per = Math.ceil(count / rows);
  const w = Math.min(104, (area.w - (per - 1) * gap) / per);
  const h = (area.h - (rows - 1) * gap) / rows;
  return Array.from({ length: count }, (_, i) => {
    const row = Math.floor(i / per), n = Math.min(per, count - row * per);
    const x = area.x + (area.w - n * w - (n - 1) * gap) / 2;
    return r(x + (i % per) * (w + gap), area.y + row * (h + gap), w, h);
  });
}

export interface HordeLayout { arena: Rect; exit: Rect; gear: Rect; hud: Rect; hp: Rect; name: Rect | null; upgrade: Rect; coins: Rect; tech: Rect }

/** the running fight: the square arena, the counter above it (or beside it) and the two buttons at the foot */
export function hordeLayout(v: View): HordeLayout {
  const { W, H } = v;
  if (v.landscape) {
    const size = Math.min(H - 16, W - 236);
    const ax = (W - size) / 2;
    const side = Math.min(200, ax - 16);
    const rx = W - side - 8;
    return {
      arena: r(ax, (H - size) / 2, size, size),
      exit: r(8, 8, 44, 40), gear: r(W - 52, 8, 44, 40),
      hud: r(8, 56, side, 92), hp: r(8, 154, side, 20), name: r(8, 180, side, 18),
      upgrade: r(8, H - 108, side, 100), coins: r(rx, H - 178, side, 62), tech: r(rx, H - 108, side, 100),
    };
  }
  const size = Math.min(W - 16, H - 232);
  const bw = Math.floor((W - 16 - 94) / 2);
  return {
    arena: r((W - size) / 2, 128 + Math.max(0, (H - 232 - size) / 2), size, size),
    exit: r(8, 8, 44, 44), gear: r(W - 52, 8, 44, 44),
    hud: r(58, 8, W - 116, 88), hp: r(8, 102, W - 16, 20), name: null,
    upgrade: r(8, H - 98, bw, 90), coins: r(14 + bw, H - 98, W - 28 - bw * 2, 90), tech: r(W - 8 - bw, H - 98, bw, 90),
  };
}

export interface HordeSheetLayout { title: Rect; cards: Rect[]; endless: Rect; start: Rect; back: Rect }

/** the preset sheet in front of a run */
export function hordeSheetLayout(v: View, count: number): HordeSheetLayout {
  const { W, H } = v;
  if (v.landscape) {
    const left = Math.min(280, Math.round(W * 0.4));
    const x = left + 16, w = Math.min(420, W - x - 8);
    return {
      title: r(8, 24, left, 92),
      cards: Array.from({ length: count }, (_, i) => r(x, 12 + i * 74, w, 68)),
      endless: r(8, H - 176, left, 44), start: r(8, H - 124, left, 62), back: r(8, H - 56, left, 48),
    };
  }
  return {
    title: r(8, 12, W - 16, 92),
    cards: Array.from({ length: count }, (_, i) => r(16, 116 + i * 74, W - 32, 68)),
    endless: r(16, H - 176, W - 32, 44), start: r(16, H - 124, W - 32, 62), back: r(16, H - 56, W - 32, 48),
  };
}

export function battleLayout(v: View): BattleLayout {
  const { W, H } = v;
  if (v.landscape) {
    const size = H - 16;
    const ax = (W - size) / 2;
    const side = ax - 16;
    const rx = ax + size + 8;
    return {
      arena: r(ax, 8, size, size),
      player: r(8, 8, side, 120),
      enemy: r(rx, 8, side, 120),
      prev: r(8, 136, 40, 48), stage: r(50, 136, side - 84, 48), next: r(side - 32, 136, 40, 48),
      mode: r(8, H - 60, side, 52),
      daily: r(8, 192, side, 74),
      dash: r(rx, 134, side, 68),
      pvp: r(rx, H - 182, side, 58),
      forge: r(rx, H - 118, side, 52),
      sound: r(rx, H - 60, side, 52),
    };
  }
  const size = Math.min(W - 16, H - 298);
  const ay = 136 + Math.max(0, (H - 298 - size) / 2);
  return {
    enemy: r(8, 8, W - 16, 68),
    prev: r(8, 82, 44, 48), stage: r(56, 82, W - 220, 48), next: r(W - 160, 82, 44, 48), daily: r(W - 112, 82, 104, 48),
    arena: r((W - size) / 2, ay, size, size),
    player: r(8, H - 154, W - 108, 80), dash: r(W - 94, H - 154, 86, 80),
    mode: r(8, H - 70, 96, 60),
    pvp: r(110, H - 70, 108, 60),
    forge: r(224, H - 70, W - 294, 60),
    sound: r(W - 64, H - 70, 56, 60),
  };
}

/** the five ability icons inside a fighter panel, under the hp bar: base, wall, body, weapon 1, weapon 2 */
export function abilityCells(panel: Rect): Rect[] {
  const tall = panel.h > 90;
  const width = Math.min(panel.w - 12, 220);
  const step = width / 5;
  const size = Math.min(28, step, tall ? 28 : panel.h - 50);
  const y = tall ? panel.y + 60 : panel.y + 48;
  const x = panel.x + (panel.w - width) / 2;
  return Array.from({ length: 5 }, (_, i) => r(x + step * i + (step - size) / 2, y, size, size));
}

/** the settings dialog: language pair, volume track, mute, the one-round test switch, the upload notice and close */
export function settingsLayout(v: View): { panel: Rect; lang: Rect[]; slider: Rect; mute: Rect; test: Rect; notice: Rect; close: Rect } {
  // 384 is as tall as a landscape view (390) allows
  const { panel } = modalLayout(v, 384);
  const x = panel.x + 16, w = panel.w - 32, y = panel.y;
  return { panel, lang: row(2, x, y + 62, w, 44), slider: r(x, y + 130, w, 44), mute: r(x, y + 176, w, 46), test: r(x, y + 224, w, 46), notice: r(panel.x + 8, y + 274, panel.w - 16, 48), close: r(x, y + 326, w, 48) };
}

/** the preset chips of the forge: one per preset, then "+" while there is room, then the pencil */
export function presetChips(bar: Rect, count: number): { chips: Rect[]; add: Rect | null; edit: Rect } {
  const gap = 4, side = 34;
  const add = count < 5;
  const fixed = (add ? 2 : 1) * (side + gap);
  const w = Math.min(112, (bar.w - fixed - (count - 1) * gap) / count);
  const chips = Array.from({ length: count }, (_, i) => r(bar.x + i * (w + gap), bar.y, w, bar.h));
  const after = bar.x + count * (w + gap);
  return { chips, add: add ? r(after, bar.y, side, bar.h) : null, edit: r(bar.x + bar.w - side, bar.y, side, bar.h) };
}

/** the preset choice during the countdown, across the top of the arena */
export function presetStrip(a: Rect, count: number): Rect[] {
  const gap = 4;
  const w = Math.min(112, (a.w - 12 - (count - 1) * gap) / count);
  const x = a.x + (a.w - count * w - (count - 1) * gap) / 2;
  return Array.from({ length: count }, (_, i) => r(x + i * (w + gap), a.y + 4, w, 44));
}
/** height of the arena's top band that the strip takes; the opponent's ball starts below it */
export const STRIP_BAND = 52;

export interface ForgeLayout { chips: Rect; title: Rect; profile: Rect; gear: Rect; wallet: Rect; preview: Rect; slots: Rect[]; tabs: Rect[]; grid: Rect; cols: number; info: Rect; upScrap: Rect; upCoins: Rect; box: Rect; pvp: Rect; back: Rect }

export const CARD_H = 76;
export const CARD_GAP = 6;

const row = (n: number, x: number, y: number, w: number, h: number): Rect[] => {
  const cw = (w - (n - 1) * CARD_GAP) / n;
  return Array.from({ length: n }, (_, i) => r(x + i * (cw + CARD_GAP), y, cw, h));
};

export function forgeLayout(v: View): ForgeLayout {
  const { W, H } = v;
  if (v.landscape) {
    const left = Math.min(230, Math.round(W * 0.29));
    const x = left + 16, w = W - x - 8;
    return {
      title: r(8, 8, left * 0.3, 30),
      profile: r(8 + left * 0.3 + 2, 8, left * 0.7 - 34, 30),
      gear: r(left + 8 - 30, 8, 30, 30),
      chips: r(8, 42, left, 36),
      preview: r(8, 80, left, H - 192),
      wallet: r(8, H - 106, left, 42),
      box: r(8, H - 58, left * 0.6 - 3, 50),
      pvp: r(8 + left * 0.6 + 3, H - 58, left * 0.4 - 3, 50),
      slots: row(5, x, 8, w, 62),
      tabs: row(3, x, 76, w, 40),
      grid: r(x, 122, w, H - 252),
      cols: 5,
      info: r(x, H - 124, w, 62),
      upScrap: r(x, H - 56, w * 0.36 - 4, 50),
      upCoins: r(x + w * 0.36, H - 56, w * 0.36 - 4, 50),
      back: r(x + w * 0.72, H - 56, w * 0.28, 50),
    };
  }
  // the preview and, on a line of its own under it, the wallet
  const band = Math.max(112, Math.round((H - 660) * 0.4) + 80);
  const ph = band - 34;
  const sy = 76 + band + 6;
  const gy = sy + 62 + 44;
  return {
    title: r(8, 4, W - 186, 30),
    profile: r(W - 172, 4, 124, 30),
    gear: r(W - 44, 4, 36, 30),
    chips: r(8, 38, W - 16, 36),
    preview: r(8, 76, W - 16, ph),
    wallet: r(8, 76 + ph + 7, W - 16, 26),
    slots: row(5, 8, sy, W - 16, 62),
    tabs: row(3, 8, sy + 66, W - 16, 40),
    grid: r(8, gy + 4, W - 16, H - gy - 4 - 176),
    cols: 4,
    info: r(8, H - 170, W - 16, 62),
    upScrap: r(8, H - 102, (W - 22) / 2, 46),
    upCoins: r(14 + (W - 22) / 2, H - 102, (W - 22) / 2, 46),
    box: r(8, H - 54, W * 0.44, 48),
    pvp: r(14 + W * 0.44, H - 54, W * 0.24, 48),
    back: r(20 + W * 0.68, H - 54, W * 0.32 - 28, 48),
  };
}

/** card rects of a scrolled list of `count` parts inside the forge grid */
export function gridCards(L: ForgeLayout, count: number, scroll: number): { cards: Rect[]; max: number } {
  const g = L.grid;
  const cw = (g.w - 10 - (L.cols - 1) * CARD_GAP) / L.cols;
  const rows = Math.ceil(count / L.cols);
  const max = Math.max(0, rows * (CARD_H + CARD_GAP) - CARD_GAP - g.h);
  const off = Math.min(max, Math.max(0, scroll));
  return {
    max,
    cards: Array.from({ length: count }, (_, i) => r(g.x + (i % L.cols) * (cw + CARD_GAP), g.y + Math.floor(i / L.cols) * (CARD_H + CARD_GAP) - off, cw, CARD_H)),
  };
}

/** centred dialog used by results, box reveal, matchmaking, profile and the offline report */
export function modalLayout(v: View, h = 300): { panel: Rect; buttons: Rect[] } {
  const w = Math.min(350, v.W - 24);
  const x = (v.W - w) / 2, y = (v.H - h) / 2;
  return { panel: r(x, y, w, h), buttons: [r(x + 16, y + h - 124, w - 32, 54), r(x + 16, y + h - 64, (w - 40) / 2, 48), r(x + 24 + (w - 40) / 2, y + h - 64, (w - 40) / 2, 48)] };
}

export const overlaps = (a: Rect, b: Rect): boolean => a.x < b.x + b.w - 0.5 && b.x < a.x + a.w - 0.5 && a.y < b.y + b.h - 0.5 && b.y < a.y + a.h - 0.5;
