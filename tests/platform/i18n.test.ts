/// <reference types="vite/client" />
// both dictionaries carry the same keys, nothing is empty, and switching changes what the screens read
import { afterEach, describe, expect, it } from 'vitest';
import html from '../../index.html?raw';
import { DICTS, TEXT, champName, detectLang, pageText, partName, setLang, t, tierName } from '../../src/game/i18n';
import { gapText, unlockText } from '../../src/game/render/strings';
import { defaultSave, sanitizeSave } from '../../src/game/sim/meta';

/** dotted paths of every leaf */
const keys = (v: unknown, at = ''): string[] => (v && typeof v === 'object'
  ? Object.entries(v).flatMap(([k, x]) => keys(x, at ? `${at}.${k}` : k))
  : [at]);
const leaves = (v: unknown): unknown[] => (v && typeof v === 'object' ? Object.values(v).flatMap(leaves) : [v]);

afterEach(() => setLang('en'));

describe('i18n', () => {
  it('has the same keys in English and Korean', () => {
    expect(keys(DICTS.ko).sort()).toEqual(keys(DICTS.en).sort());
  });

  it('has no empty value', () => {
    for (const d of [DICTS.en, DICTS.ko]) {
      for (const v of leaves(d)) if (typeof v === 'string') expect(v.length).toBeGreaterThan(0);
    }
  });

  it('covers every data-i18n key of the page', () => {
    const used = [...html.matchAll(/data-i18n="(\w+)"/g)].map((m) => m[1]);
    expect(used.length).toBeGreaterThanOrEqual(7);
    for (const lang of ['en', 'ko'] as const) {
      setLang(lang);
      for (const k of used) expect(pageText(k), k).toBeTruthy();
    }
  });

  it('switches names, labels and built sentences at once', () => {
    setLang('ko');
    expect([TEXT.fight, t('lvShort', 3), partName('blade'), champName(1), tierName('gold')]).toEqual(['전투 시작!', 'Lv3', '칼날', '유리 콩알', '골드']);
    expect(unlockText({ kind: 'stage', stage: 2, wins: 1 })).toContain('스테이지 2');
    expect(gapText({ rating: 1000, wins: 0, losses: 0, tier: 'bronze' })).toContain('실버');
    setLang('en');
    expect([TEXT.fight, partName('blade'), tierName('gold')]).toEqual(['FIGHT!', 'Blade', 'Gold']);
  });

  it('picks the language: query, then the save, then the browser', () => {
    expect(detectLang('?lang=ko', 'en', 'en-US')).toBe('ko');
    expect(detectLang('?lang=en', 'ko', 'ko-KR')).toBe('en');
    expect(detectLang('', 'ko', 'en-US')).toBe('ko');
    expect(detectLang('', null, 'ko-KR')).toBe('ko');
    expect(detectLang('', null, 'ja-JP')).toBe('en');
  });

  it('keeps language and volume in the save', () => {
    const s = { ...defaultSave(0), lang: 'ko' as const, sfxVol: 30, muted: true };
    expect(sanitizeSave(JSON.parse(JSON.stringify(s)), 0)).toMatchObject({ lang: 'ko', sfxVol: 30, muted: true });
    expect(sanitizeSave({ v: 2, lang: 'fr', sfxVol: 999 }, 0)).toMatchObject({ lang: null, sfxVol: 100 });
    expect(sanitizeSave({ v: 2 }, 0)).toMatchObject({ lang: null, sfxVol: 60 });
  });
});
