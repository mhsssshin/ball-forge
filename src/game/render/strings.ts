/**
 * Every word the player reads on the canvas, in one place. The game is English only.
 * Part and champion names live with their numbers in sim/data.ts; the loading screen, the
 * nickname form and the recovery panel live in index.html.
 */
import type { Category } from '../sim/data';
import { winStreakBonus, type WinStreak } from '../sim/meta';
import { tierDef, tierGap, type RankState } from '../sim/rank';
import type { NextUnlock } from '../sim/retention';
import { DAILY_COINS, DAILY_SCRAP } from '../sim/season';
import type { SlotId } from '../sim/types';

const sign = (n: number): string => (n >= 0 ? `+${n}` : String(n));

export const SLOT_LABELS: Record<SlotId, string> = { base: 'BALL', wall: 'WALL', aura: 'BODY', weapon1: 'WEAPON 1', weapon2: 'WEAPON 2' };
export const CATEGORY_LABELS: Record<Category, string> = { base: 'Ball', weapon: 'Weapon', aura: 'Body', wall: 'Wall' };

export const TEXT = {
  title: 'BALL FORGE',
  fight: 'FIGHT!',

  // battle HUD
  you: (base: string): string => `You · ${base}`,
  youTag: 'YOU',
  wins: 'WINS',
  stage: 'STAGE',
  pvp: 'PvP',
  quick: 'QUICK 1 ROUND',
  bestOf3: 'BEST OF 3',
  forge: 'FORGE',
  crateReady: 'CRATE READY!',
  sound: 'SOUND',
  muted: 'MUTED',
  dash: 'DASH!',
  dashLeft: (n: number, keys: boolean): string => (keys ? `×${n} · D/Shift` : `×${n} left`),
  aimHint: 'Drag to aim · release to fire',

  // banners and floating words
  roundWon: 'ROUND WON!',
  roundLost: 'ROUND LOST',
  versus: (name: string, note: string): string => `VS ${name} · ${note}`,
  equipped: (part: string): string => `${part} equipped!`,
  fx: {
    bigHit: 'BAM!',
    blast: 'BOOM!',
    ram: 'RAM!',
    ko: 'K.O!',
    pull: 'PULL!',
    slow: 'SLOW!',
    split: 'SPLIT!',
    dodge: 'DODGE!',
    boost: 'BOOST!',
    coin: '+1 COIN',
    charge: (mult: string): string => `CHARGE x${mult}`,
  },

  // season and daily ghost
  season: (id: string, days: number): string => `SEASON ${id} · ${days}d left`,
  seasonBest: (tier: string, rating: number): string => `Season best ${tier} · R ${rating}`,
  lastSeason: (id: string, tier: string, rating: number): string => `${id} best ${tier} · R ${rating}`,
  settled: 'Counted in last season',
  daily: 'DAILY GHOST',
  dailyDone: 'DONE TODAY ✓',
  dailyPrize: `Win: +${DAILY_COINS} coins · +${DAILY_SCRAP} scrap`,
  dailyShort: `+${DAILY_COINS}`,
  dailyTitle: 'DAILY',
  dailyWon: 'DAILY CLEAR!',
  dailyLost: 'DEFEAT…',
  dailyPaid: (coins: number, scrap: number): string => `Daily reward: +${coins} coins · +${scrap} scrap`,
  dailyAlready: "Today's reward already claimed",
  dailyLocked: 'Win to unlock the reward',
  dailyAgain: 'PLAY AGAIN',

  // check-in, what comes next and win streak
  checkinOpen: (streak: number): string => `DAY ${streak} STREAK · TAP TO CLAIM`,
  checkinBonus: (streak: number): string => `DAY ${streak} BONUS · TAP TO CLAIM`,
  checkinDone: (streak: number): string => `Claimed — back tomorrow · Day ${streak} streak`,
  prize: (coins: number, scrap: number): string => `+${coins} coins${scrap ? ` · +${scrap} scrap` : ''}`,
  tomorrow: (coins: number, scrap: number, streak: number): string => `Tomorrow: +${coins} coins${scrap ? ` (+${scrap} scrap)` : ''} · Day ${streak} streak`,
  missed: (unlock: string): string => `Skip a day: back to Day 1 · ${unlock}`,
  next: (unlock: string): string => `Next: ${unlock}`,
  unlockFreeCrate: 'Free crate in 1 win',
  unlockCrate: (coins: number): string => `Crate in ${coins} coin${coins === 1 ? '' : 's'}`,
  unlockReady: 'Crate ready',
  unlockIn: (what: string, wins: number): string => `${what} in ${wins} win${wins === 1 ? '' : 's'}`,
  winStreak: (n: number): string => `Win streak ×${n}`,
  winStreakPaid: (n: number, coins: number): string => `Win streak ×${n} · +${coins} bonus coins!`,
  winStreakNext: (n: number, coins: number): string => `Win streak ×${n} · next win +${coins} coins`,

  // play time milestones
  milestone: (min: number, reward: string): string => `Play ${min} min · ${reward}`,
  milestoneDone: 'All play rewards claimed today',
  milestonePop: (min: number): string => `${min} MIN REWARD!`,
  rewardCoins: (n: number): string => `+${n} coins`,
  rewardScrap: (n: number): string => `+${n} scrap`,
  rewardCrate: '+1 crate',

  // forge
  forgeTitle: 'FORGE',
  wallet: (coins: number, scrap: number): string => `Coins ${coins} · Scrap ${scrap}`,
  emptySlot: 'Empty',
  tabs: (weapons: number, bodies: number, walls: number): [string, string, string] => [`WEAPONS ${weapons}`, `BODY ${bodies}`, `WALLS ${walls}`],
  equippedMark: (slots: string): string => (slots ? `ON ${slots}` : 'ON'),
  locked: 'LOCKED',
  level: (lv: number, max: number): string => `Lv ${lv}/${max}`,
  getFromCrate: 'Find it in a Part Crate',
  equippedIn: (slot: string, removable: boolean): string => (removable ? `In ${slot} · tap to remove` : `Equipped in ${slot}`),
  tapToEquip: (slot: string): string => `Tap card to equip in ${slot}`,
  maxLevel: 'MAX LEVEL',
  upgrade: 'UPGRADE',
  scrapCost: (n: number): string => `${n} scrap`,
  coinCost: (n: number): string => `${n} coins`,
  crate: 'PART CRATE',
  firstFree: 'FIRST ONE FREE!',
  battle: 'BATTLE',

  // matchmaking and profile
  locking: 'LOCK ON!',
  searching: 'Finding a rival…',
  fightNow: 'FIGHT!',
  skip: 'SKIP (FIGHT NOW)',
  cancel: 'CANCEL',
  profile: 'MY PROFILE',
  record: (wins: number, losses: number): string => `${wins}W ${losses}L`,
  online: 'Online ghosts connected',
  offline: 'Saved on this device · practice ghosts',
  /** shown before anything can be uploaded; the nickname form in index.html repeats it */
  ghostNotice: 'Online ghosts upload a random ID, your nickname, build, rating and win/loss record so others can face you. Only use a nickname you are happy to show.',
  editName: 'EDIT NICKNAME',
  randomName: 'RANDOM NAME',
  close: 'CLOSE',
  userGhost: 'PLAYER GHOST',
  practiceGhost: 'PRACTICE GHOST',

  // results
  victory: 'VICTORY!',
  defeat: 'DEFEAT…',
  pvpWon: 'PvP VICTORY!',
  pvpLost: 'PvP DEFEAT…',
  coins: (n: number, doubled: boolean): string => `+${n} coins${doubled ? ' (x2)' : ''}`,
  owned: (n: number): string => `Total ${n}`,
  rating: (delta: number, now: number): string => `Rating ${sign(delta)} → ${now}`,
  promoted: (tier: string): string => `PROMOTED! ${tier}`,
  demoted: (tier: string): string => `Demoted · ${tier}`,
  pvpAgain: 'PvP AGAIN',
  adDouble: 'AD: COINS x2',
  champion: 'CHAMPIONS',
  nextChallenger: (stage: number): string => `New champion unlocked: STAGE ${stage}`,
  championDown: 'Champion defeated!',
  tryAnother: 'Swap parts or upgrade and retry!',
  openFreeCrate: 'OPEN FREE CRATE',
  rescue: 'SECOND CHANCE',
  rescueSub: 'Replay the round · full HP',
  nextFight: 'NEXT CHALLENGER',
  retry: 'RETRY',
  fightAgain: 'FIGHT NOW',
  crateCost: (n: number): string => `CRATE ${n}`,
  freeCrate: 'FREE CRATE',

  // part crate
  duplicate: 'DUPLICATE',
  newPart: 'NEW PART!',
  scrapGain: (n: number): string => `+${n} scrap (used to upgrade)`,
  equipAndFight: 'EQUIP & FIGHT!',
  ok: 'OK',

  // offline defence report
  report: 'DEFENSE REPORT',
  defended: (hours: number, minutes: number): string => `Defended for ${hours}h ${minutes}m`,
  rivals: (names: string): string => `vs ${names}`,
  loot: (coins: number, scrap: number, crates: number): string => `+${coins} coins · +${scrap} scrap${crates ? ` · ${crates} crate${crates > 1 ? 's' : ''}` : ''}`,
  defenseBonus: (tier: string, bonus: number): string => `${tier} · defense reward ×${bonus}`,
  claim: 'CLAIM',
  claimAd: 'WATCH AD: CLAIM x2',
  claimTrial: 'CLAIM x2 (TRIAL)',

  // tier gauge
  topTier: 'Top tier reached',
  toTier: (tier: string, need: string): string => `${tier}: ${need}`,
  tierReady: (tier: string): string => `${tier} promotion ready`,
};

export function unlockText(u: NextUnlock): string {
  switch (u.kind) {
    case 'freeBox': return TEXT.unlockFreeCrate;
    case 'box': return TEXT.unlockCrate(u.coins);
    case 'boxReady': return TEXT.unlockReady;
    case 'stage': return TEXT.unlockIn(`Stage ${u.stage}`, u.wins);
    case 'tier': return TEXT.unlockIn(tierDef(u.tier).name, u.wins);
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
  const need = [g.rating ? `+${g.rating} rating` : '', g.wins ? `${g.wins} wins` : '', g.winRate ? `${Math.round(g.winRate * 100)}% win rate` : ''].filter(Boolean);
  return need.length ? TEXT.toTier(g.next.name, need.join(' · ')) : TEXT.tierReady(g.next.name);
}
