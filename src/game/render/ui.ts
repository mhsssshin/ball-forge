/** immediate-mode canvas widgets: every frame re-registers its rects, which are also the touch targets */
import { FONT, outlined } from './fx';
import type { Rect } from './layout';
import { INK } from './shapes';

type C = CanvasRenderingContext2D;
export interface Widget { id: string; rect: Rect; layer: number; tap?: () => void }

/** a rounded rectangle as the current path */
export function roundPath(c: C, r: Rect, radius: number): void {
  const k = Math.max(0, Math.min(radius, r.w / 2, r.h / 2));
  c.beginPath();
  c.moveTo(r.x + k, r.y);
  c.arcTo(r.x + r.w, r.y, r.x + r.w, r.y + r.h, k);
  c.arcTo(r.x + r.w, r.y + r.h, r.x, r.y + r.h, k);
  c.arcTo(r.x, r.y + r.h, r.x, r.y, k);
  c.arcTo(r.x, r.y, r.x + r.w, r.y, k);
  c.closePath();
}

/** vertical light to shade over the current path: gives a flat fill its volume */
function shade(c: C, r: Rect, top: string, bottom: string): void {
  const g = c.createLinearGradient(0, r.y, 0, r.y + r.h);
  g.addColorStop(0, top);
  g.addColorStop(0.5, '#ffffff00');
  g.addColorStop(1, bottom);
  c.fillStyle = g;
  c.fill();
}

export function box(c: C, r: Rect, fill: string, radius = 12, lw = 4): void {
  roundPath(c, r, radius);
  c.fillStyle = fill;
  c.fill();
  // panels tall enough get a soft gradient and a lit inner edge
  const panel = r.h >= 24 && r.w >= 24 && fill !== INK;
  if (panel) {
    shade(c, r, '#ffffff14', '#00000038');
    const i = lw / 2 + 1;
    const inner = { x: r.x + i, y: r.y + i, w: r.w - i * 2, h: r.h - i * 2 };
    const g = c.createLinearGradient(0, inner.y, 0, inner.y + inner.h);
    g.addColorStop(0, '#ffffff42');
    g.addColorStop(0.35, '#ffffff08');
    g.addColorStop(1, '#ffffff10');
    roundPath(c, inner, radius - i);
    c.lineWidth = 1.2;
    c.strokeStyle = g;
    c.stroke();
  }
  roundPath(c, r, radius);
  c.lineWidth = lw;
  c.strokeStyle = INK;
  c.lineJoin = 'round';
  c.stroke();
}

export interface ButtonStyle {
  fill?: string; size?: number; disabled?: boolean; sub?: string; selected?: boolean;
  /** touch area when it differs from the drawn rect (a card half scrolled out of its list) */
  hit?: Rect;
}

export class Ui {
  widgets: Widget[] = [];
  private pressed = '';
  private pressedAt = 0;

  begin(): void { this.widgets = []; }

  /** a non-interactive block that must not overlap anything on its layer */
  region(id: string, rect: Rect, layer = 0): void {
    this.widgets.push({ id, rect, layer });
  }

  button(c: C, id: string, r: Rect, label: string, tap: () => void, o: ButtonStyle = {}, layer = 0): void {
    this.widgets.push({ id, rect: o.hit ?? r, layer, tap: o.disabled ? undefined : tap });
    const down = this.pressed === id && performance.now() - this.pressedAt < 120 ? 3 : 0;
    const q = { x: r.x + 2, y: r.y + 2 + down, w: r.w - 4, h: r.h - 8 };
    c.save();
    if (o.disabled) c.globalAlpha = 0.5;
    box(c, { ...q, y: r.y + 6, h: r.h - 8 }, INK);
    box(c, q, o.fill ?? '#6a58a0');
    // gloss that follows the rounded corners, and a darker lip at the foot
    const gloss = { x: q.x + 4, y: q.y + 3.5, w: q.w - 8, h: Math.max(4, q.h * 0.36) };
    const g = c.createLinearGradient(0, gloss.y, 0, gloss.y + gloss.h);
    g.addColorStop(0, '#ffffff55');
    g.addColorStop(1, '#ffffff0c');
    roundPath(c, gloss, 8);
    c.fillStyle = g;
    c.fill();
    roundPath(c, { x: q.x + 4, y: q.y + q.h - 8, w: q.w - 8, h: 5 }, 3);
    c.fillStyle = '#00000030';
    c.fill();
    if (o.selected) {
      roundPath(c, { x: q.x + 3.5, y: q.y + 3.5, w: q.w - 7, h: q.h - 7 }, 9);
      c.strokeStyle = '#ffd23f66'; c.lineWidth = 5; c.stroke();
      c.strokeStyle = '#fff6a8'; c.lineWidth = 2; c.stroke();
    }
    const size = o.size ?? 18;
    const cx = q.x + q.w / 2, cy = q.y + q.h / 2;
    if (label) outlined(c, label, cx, o.sub ? cy - size * 0.45 : cy, size, '#fff', q.w - 10);
    if (o.sub) outlined(c, o.sub, cx, cy + size * 0.65, Math.max(FONT.label, size * 0.66), '#ffe9a8', q.w - 10);
    c.restore();
  }

  /** topmost layer wins; lower layers are blocked while a dialog is open */
  hit(x: number, y: number): boolean {
    const top = Math.max(0, ...this.widgets.map((w) => w.layer));
    for (let i = this.widgets.length - 1; i >= 0; i--) {
      const { rect: r, layer, tap, id } = this.widgets[i];
      if (layer === top && tap && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) {
        this.pressed = id;
        this.pressedAt = performance.now();
        tap();
        return true;
      }
    }
    return false;
  }

  get modalOpen(): boolean { return this.widgets.some((w) => w.layer > 0); }
}
