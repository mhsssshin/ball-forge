import { SAVE_KEY } from '../config';
import { sanitizeSave } from '../game/sim/meta';
import type { SaveData } from '../game/sim/types';
import { platform, type CloudData } from './crazygames';

export const BACKUP_KEY = `${SAVE_KEY}_bak`;

export interface SaveHost {
  local: Pick<Storage, 'getItem' | 'setItem'>;
  /** the CrazyGames copy; never touched while `dataAvailable` is false */
  cloud: CloudData;
}

/** null for anything that is not a save: missing, broken JSON, or JSON that is not an object */
function parseSave(read: () => string | null, now: number): SaveData | null {
  try {
    const raw = read();
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    return parsed && typeof parsed === 'object' ? sanitizeSave(parsed, now) : null;
  } catch { return null; }
}

export function createSaveStore({ local, cloud }: SaveHost) {
  const readLocal = (now: number): SaveData | null =>
    parseSave(() => local.getItem(SAVE_KEY), now) ?? parseSave(() => local.getItem(BACKUP_KEY), now);

  /** the CrazyGames copy alone */
  const recoverSave = (now: number): SaveData | null =>
    (cloud.dataAvailable ? parseSave(() => cloud.dataGet(SAVE_KEY), now) : null);

  return {
    recoverSave,
    hasLocalSave: (): boolean => readLocal(0) !== null,
    /** localStorage, its backup, the CrazyGames copy, then a new save */
    loadSave: (now: number): SaveData => readLocal(now) ?? recoverSave(now) ?? sanitizeSave(null, now),
    writeSave(s: SaveData): void {
      const json = JSON.stringify(s);
      try {
        const prev = local.getItem(SAVE_KEY);
        if (prev) local.setItem(BACKUP_KEY, prev);
        local.setItem(SAVE_KEY, json);
      } catch { /* private mode or quota: keep playing without saving */ }
      try { if (cloud.dataAvailable) cloud.dataSet(SAVE_KEY, json); } catch { /* best effort */ }
    },
  };
}

// localStorage is looked up on every call: merely reading the property can throw when storage is blocked
export const { loadSave, writeSave, recoverSave, hasLocalSave } = createSaveStore({
  local: { getItem: (k) => localStorage.getItem(k), setItem: (k, v) => localStorage.setItem(k, v) },
  cloud: platform,
});
