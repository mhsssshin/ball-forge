/** mulberry32 with a plain serialisable state, so a match can be hashed and replayed. */
export interface Rng { s: number }

export const makeRng = (seed: number): Rng => ({ s: seed >>> 0 });

export function next(r: Rng): number {
  r.s = (r.s + 0x6d2b79f5) >>> 0;
  let t = r.s;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export const range = (r: Rng, lo: number, hi: number): number => lo + next(r) * (hi - lo);
export const int = (r: Rng, n: number): number => Math.floor(next(r) * n);
