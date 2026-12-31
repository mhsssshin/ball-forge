/** immediate-mode canvas widgets: every frame re-registers its rects, which are also the touch targets */
import { FONT, outlined } from './fx';
import type { Rect } from './layout';
import { INK, ink } from './shapes';

type C = CanvasRenderingContext2D;
export interface Widget { id: string; rect: Rect; layer: number; tap?: () => void }

export function box(c: C, r: Rect, fill: string, radius = 12, lw = 4): void {
  const k = Math.min(radius, r.w / 2, r.h / 2);
  c.beginPath();
  c.moveTo(r.x + k, r.y);
  c.arcTo(r.x + r.w, r.y, r.x + r.w, r.y + r.h, k);
  c.arcTo(r.x + r.w, r.y + r.h, r.x, r.y + r.h, k);
  c.arcTo(r.x, r.y + r.h, r.x, r.y, k);
  c.arcTo(r.x, r.y, r.x + r.w, r.y, k);
  c.closePath();
  ink(c, fill, lw);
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
    c.fillStyle = '#ffffff30';
    c.fillRect(q.x + 8, q.y + 4, q.w - 16, Math.max(3, q.h * 0.18));
    if (o.selected) { c.strokeStyle = '#fff6a8'; c.lineWidth = 3; c.strokeRect(q.x + 4, q.y + 4, q.w - 8, q.h - 8); }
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
