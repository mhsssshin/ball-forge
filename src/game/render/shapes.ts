/** ink-outlined primitives shared by all the art */
type C = CanvasRenderingContext2D;
export const INK = '#150d1c';
const TAU = Math.PI * 2;

export function ink(c: C, fill: string | CanvasGradient, lw = 4): void {
  c.fillStyle = fill;
  c.fill();
  c.lineWidth = lw;
  c.strokeStyle = INK;
  c.lineJoin = 'round';
  c.stroke();
}

export function poly(c: C, pts: number[]): void {
  c.beginPath();
  c.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
  c.closePath();
}

export function circle(c: C, x: number, y: number, r: number): void {
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
}

/** star polygon used by impact bursts and spikes */
export function star(c: C, x: number, y: number, n: number, ro: number, ri: number, rot = 0): void {
  c.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const a = rot + (i * Math.PI) / n, r = i % 2 ? ri : ro;
    c[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  c.closePath();
}
