/** the language in use. TEXT and the label tables are updated in place, so every next frame is in the new one. */
import type { PartId } from '../sim/types';
import type { TierId } from '../sim/rank';
import * as en from './en';
import * as ko from './ko';

export type Lang = 'en' | 'ko';
export const DICTS = { en, ko } as const;

export const TEXT: typeof en.TEXT = { ...en.TEXT };
export const SLOT_LABELS = { ...en.SLOT_LABELS };
export const CATEGORY_LABELS = { ...en.CATEGORY_LABELS };

let lang: Lang = 'en';
export const getLang = (): Lang => lang;

export function setLang(next: Lang): void {
  lang = next;
  const d = DICTS[next];
  Object.assign(TEXT, d.TEXT);
  Object.assign(SLOT_LABELS, d.SLOT_LABELS);
  Object.assign(CATEGORY_LABELS, d.CATEGORY_LABELS);
}

/** `?lang=` first, then the saved choice, then the browser; English otherwise */
export function detectLang(query: string, saved: Lang | null, browser: string): Lang {
  const asked = new URLSearchParams(query).get('lang');
  if (asked === 'en' || asked === 'ko') return asked;
  return saved ?? (browser.toLowerCase().startsWith('ko') ? 'ko' : 'en');
}

type Key = keyof typeof en.TEXT;
/** a string of the current language by key, with the arguments of the keys that are built from numbers or names */
export function t(key: Key, ...params: unknown[]): string {
  const v: unknown = TEXT[key];
  return typeof v === 'function' ? String((v as (...a: unknown[]) => unknown)(...params)) : String(v);
}

export const partName = (id: PartId): string => DICTS[lang].PARTS[id][0];
export const partTrait = (id: PartId): string => DICTS[lang].PARTS[id][1];
export const champName = (stage: number): string => DICTS[lang].CHAMPION_NAMES[stage - 1];
export const tierName = (id: TierId): string => DICTS[lang].TIER_NAMES[id];
export const pageText = (key: string): string | undefined => {
  const d = DICTS[lang];
  return key === 'ghostNotice' ? d.TEXT.ghostNotice : (d.PAGE as Record<string, string>)[key];
};
