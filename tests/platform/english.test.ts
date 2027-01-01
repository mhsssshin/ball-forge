/// <reference types="vite/client" />
import { describe, expect, it } from 'vitest';
import html from '../../index.html?raw';
import { CATEGORY_LABELS, SLOT_LABELS, TEXT, gapText } from '../../src/game/render/strings';
import { ALL_IDS, AURAS, BASES, CHAMPIONS, WALLS, WEAPONS, partDef } from '../../src/game/sim/data';
import { TIERS } from '../../src/game/sim/rank';

const HANGUL = /[\u1100-\u11ff\u3130-\u318f\uac00-\ud7a3]/;

/** every string in a value; text builders are called with stand-in arguments, both ways for flags */
function words(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (typeof value === 'function') return [...words(value(1, 2, 3)), ...words(value(0, 0, 0))];
  if (value && typeof value === 'object') return Object.values(value).flatMap(words);
  return [];
}

/** source without comments: Korean notes for developers are fine */
const code = (source: string): string => source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[\s;{}(),])\/\/.*$/gm, '$1');

describe('English only interface', () => {
  it('has no Korean in the wording module', () => {
    const all = words([TEXT, SLOT_LABELS, CATEGORY_LABELS]);
    expect(all.length).toBeGreaterThan(150);
    expect(all.filter((s) => HANGUL.test(s))).toEqual([]);
    for (const t of TIERS) expect(HANGUL.test(gapText({ rating: 1000, wins: 0, losses: 0, tier: t.id }))).toBe(false);
  });

  it('has no Korean in part and champion names, traits and tags', () => {
    const all = [...words([BASES, WEAPONS, AURAS, WALLS]), ...CHAMPIONS.map((c) => c.name)];
    expect(all.filter((s) => HANGUL.test(s))).toEqual([]);
    for (const id of ALL_IDS) {
      expect(partDef(id).name.length).toBeGreaterThan(0);
      expect(partDef(id).trait.length).toBeGreaterThan(0);
    }
  });

  it('has an English page: loading screen, nickname form and recovery panel', () => {
    expect(html).toContain('<html lang="en">');
    expect(html).toContain('<title>Ball Forge</title>');
    expect(HANGUL.test(html)).toBe(false);
    // the form says the same about uploads as the canvas
    expect(html).toContain(TEXT.ghostNotice);
  });

  it('has no Korean written into any source file but the Korean dictionary', () => {
    const sources = import.meta.glob('../../src/**/*.ts', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
    expect(Object.keys(sources).length).toBeGreaterThan(20);
    expect(Object.entries(sources).filter(([file, s]) => !file.endsWith('/i18n/ko.ts') && HANGUL.test(code(s))).map(([file]) => file)).toEqual([]);
  });
});
