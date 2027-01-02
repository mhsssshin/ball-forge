/**
 * Minimal export half of the `BF1.` preset code (P1-10 adds import and its checks):
 * `BF1.<base64url of {v:1,p:[{b,w1,w2,a,wl,n}]}>`, part ids only, no levels or coins. Pure, no I/O.
 */
import type { PresetParts } from './types';

export const SHARE_PREFIX = 'BF1.';

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

function base64url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    const chars = Math.min(4, Math.ceil(((bytes.length - i) * 8) / 6));
    for (let k = 0; k < chars; k++) out += B64[(n >> (18 - 6 * k)) & 63];
  }
  return out;
}

export function exportCode(presets: readonly (PresetParts & { name?: string })[]): string {
  const p = presets.slice(0, 5).map((x) => ({ b: x.base, w1: x.weapon1, w2: x.weapon2, a: x.aura, wl: x.wall, ...(x.name ? { n: x.name } : {}) }));
  return SHARE_PREFIX + base64url(JSON.stringify({ v: 1, p }));
}
