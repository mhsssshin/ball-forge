/** sentences put together from the dictionaries in ../i18n; no wording of their own */
import { TEXT, tierName } from '../i18n';
import { winStreakBonus, type WinStreak } from '../sim/meta';
import { tierGap, type RankState } from '../sim/rank';
import type { NextUnlock } from '../sim/retention';

export { CATEGORY_LABELS, SLOT_LABELS, TEXT } from '../i18n';

export function unlockText(u: NextUnlock): string {
  switch (u.kind) {
    case 'freeBox': return TEXT.unlockFreeCrate;
    case 'box': return TEXT.unlockCrate(u.coins);
    case 'boxReady': return TEXT.unlockReady;
    case 'stage': return TEXT.unlockIn(TEXT.stageName(u.stage), u.wins);
    case 'tier': return TEXT.unlockIn(tierName(u.tier), u.wins);
  }
}

/** the line under a result; empty for a single win or a loss */
export function winStreakText(w: WinStreak): string {
  if (w.bonus) return TEXT.winStreakPaid(w.count, w.bonus);
  if (w.count < 2) return '';
  const next = winStreakBonus(w.count + 1);
  return next ? TEXT.winStreakNext(w.count, next) : TEXT.winStreak(w.count);
}

export const rewardText = (m: { coins: number; scrap: number; boxes: number }): string =>
  m.boxes ? TEXT.rewardCrate : m.scrap ? TEXT.rewardScrap(m.scrap) : TEXT.rewardCoins(m.coins);

/** what is still missing for the next tier */
export function gapText(rank: RankState): string {
  const g = tierGap(rank);
  if (!g.next) return TEXT.topTier;
  const need = [g.rating ? TEXT.needRating(g.rating) : '', g.wins ? TEXT.needWins(g.wins) : '', g.winRate ? TEXT.needWinRate(Math.round(g.winRate * 100)) : ''].filter(Boolean);
  return need.length ? TEXT.toTier(tierName(g.next.id), need.join(' · ')) : TEXT.tierReady(tierName(g.next.id));
}
