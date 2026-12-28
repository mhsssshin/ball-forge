/** virtual-pixel layouts: portrait (390 wide) and landscape (390 tall), letterboxed into any viewport */
export interface Rect { x: number; y: number; w: number; h: number }
export interface View { W: number; H: number; scale: number; ox: number; oy: number; landscape: boolean }

export function computeView(vw: number, vh: number): View {
  const aspect = vw / Math.max(1, vh);
  let W: number, H: number;
  const landscape = aspect >= 1.4;
  if (landscape) { H = 390; W = Math.min(880, Math.round(390 * aspect)); }
  else if (aspect <= 0.62) { W = 390; H = Math.min(900, Math.round(390 / aspect)); }
  else { W = 390; H = 660; }
  const scale = Math.min(vw / W, vh / H);
  return { W, H, scale, ox: (vw - W * scale) / 2, oy: (vh - H * scale) / 2, landscape };
}

const r = (x: number, y: number, w: number, h: number): Rect => ({ x, y, w, h });

export interface BattleLayout { arena: Rect; player: Rect; enemy: Rect; forge: Rect; sound: Rect; mode: Rect; prev: Rect; stage: Rect; next: Rect }

export function battleLayout(v: View): BattleLayout {
  const { W, H } = v;
  if (v.landscape) {
    const size = H - 16;
    const ax = (W - size) / 2;
    const side = ax - 16;
    const rx = ax + size + 8;
    return {
      arena: r(ax, 8, size, size),
      player: r(8, 8, side, 112),
      enemy: r(rx, 8, side, 112),
      prev: r(8, 130, 44, 48), stage: r(56, 130, side - 96, 48), next: r(side - 36, 130, 44, 48),
      mode: r(8, H - 60, side, 52),
      forge: r(rx, H - 118, side, 52),
      sound: r(rx, H - 60, side, 52),
    };
  }
  const size = Math.min(W - 16, H - 298);
  const ay = 136 + Math.max(0, (H - 298 - size) / 2);
  return {
    enemy: r(8, 8, W - 16, 68),
    prev: r(8, 82, 48, 48), stage: r(62, 82, W - 124, 48), next: r(W - 56, 82, 48, 48),
    arena: r((W - size) / 2, ay, size, size),
    player: r(8, H - 154, W - 16, 74),
    mode: r(8, H - 70, 130, 60),
    forge: r(144, H - 70, W - 214, 60),
    sound: r(W - 64, H - 70, 56, 60),
  };
}

export interface ForgeLayout { title: Rect; wallet: Rect; preview: Rect; tabs: Rect[]; cards: Rect[]; info: Rect; upScrap: Rect; upCoins: Rect; box: Rect; back: Rect }

export function forgeLayout(v: View): ForgeLayout {
  const { W, H } = v;
  const grid = (x: number, y: number, w: number, h: number): Rect[] => {
    const cw = (w - 12) / 3, ch = (h - 6) / 2;
    return [0, 1, 2, 3, 4, 5].map((i) => r(x + (i % 3) * (cw + 6), y + Math.floor(i / 3) * (ch + 6), cw, ch));
  };
  const tabs = (x: number, y: number, w: number, h: number): Rect[] => {
    const tw = (w - 12) / 3;
    return [0, 1, 2].map((i) => r(x + i * (tw + 6), y, tw, h));
  };
  if (v.landscape) {
    const left = Math.min(250, Math.round(W * 0.31));
    const x = left + 16, w = W - x - 8;
    return {
      title: r(8, 8, left, 30),
      preview: r(8, 44, left, H - 112),
      wallet: r(8, H - 60, left, 52),
      tabs: tabs(x, 8, w, 46),
      cards: grid(x, 60, w, 182),
      info: r(x, 248, w, 68),
      upScrap: r(x, 322, w * 0.25 - 4, 60),
      upCoins: r(x + w * 0.25, 322, w * 0.25 - 4, 60),
      box: r(x + w * 0.5, 322, w * 0.3 - 4, 60),
      back: r(x + w * 0.8, 322, w * 0.2, 60),
    };
  }
  const ph = Math.max(130, H - 520);
  const y = 82 + ph + 6;
  return {
    title: r(8, 8, W - 16, 30),
    wallet: r(8, 40, W - 16, 36),
    preview: r(8, 82, W - 16, ph),
    tabs: tabs(8, y, W - 16, 46),
    cards: grid(8, y + 52, W - 16, 186),
    info: r(8, y + 244, W - 16, 66),
    upScrap: r(8, H - 112, (W - 22) / 2, 48),
    upCoins: r(14 + (W - 22) / 2, H - 112, (W - 22) / 2, 48),
    box: r(8, H - 58, W * 0.62, 50),
    back: r(14 + W * 0.62, H - 58, W - 22 - W * 0.62, 50),
  };
}

/** centred dialog used by results, box reveal and the offline report */
export function modalLayout(v: View): { panel: Rect; buttons: Rect[] } {
  const w = Math.min(350, v.W - 24), h = 300;
  const x = (v.W - w) / 2, y = (v.H - h) / 2;
  return { panel: r(x, y, w, h), buttons: [r(x + 16, y + h - 124, w - 32, 54), r(x + 16, y + h - 64, (w - 40) / 2, 48), r(x + 24 + (w - 40) / 2, y + h - 64, (w - 40) / 2, 48)] };
}

export const overlaps = (a: Rect, b: Rect): boolean => a.x < b.x + b.w - 0.5 && b.x < a.x + a.w - 0.5 && a.y < b.y + b.h - 0.5 && b.y < a.y + a.h - 0.5;
