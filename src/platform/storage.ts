import { SAVE_KEY } from '../config';
import { sanitizeSave } from '../game/sim/meta';
import type { SaveData } from '../game/sim/types';

const BACKUP = `${SAVE_KEY}_bak`;

export function loadSave(now: number): SaveData {
  for (const key of [SAVE_KEY, BACKUP]) {
    try {
      const raw = localStorage.getItem(key);
      if (raw) return sanitizeSave(JSON.parse(raw), now);
    } catch { /* broken or blocked storage: try the backup, then start fresh */ }
  }
  return sanitizeSave(null, now);
}

export function writeSave(s: SaveData): void {
  try {
    const prev = localStorage.getItem(SAVE_KEY);
    if (prev) localStorage.setItem(BACKUP, prev);
    localStorage.setItem(SAVE_KEY, JSON.stringify(s));
  } catch { /* private mode or quota: keep playing without saving */ }
}
