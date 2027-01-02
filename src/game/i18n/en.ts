/**
 * English dictionary, the reference shape for every other language (see ko.ts).
 * Part numbers stay in sim/data.ts; their English names and traits are taken from there.
 */
import { ALL_IDS, CHAMPIONS, partDef, type Category } from '../sim/data';
import { TIERS, type TierId } from '../sim/rank';
import { DAILY_COINS, DAILY_SCRAP } from '../sim/season';
import type { PartId, SlotId } from '../sim/types';

export const PARTS = Object.fromEntries(ALL_IDS.map((id) => [id, [partDef(id).name, partDef(id).trait]])) as Record<PartId, string[]>;
export const CHAMPION_NAMES: string[] = CHAMPIONS.map((c) => c.name);
export const TIER_NAMES = Object.fromEntries(TIERS.map((t) => [t.id, t.name])) as Record<TierId, string>;

/** words of index.html, by data-i18n key */
export const PAGE = {
  nickPlaceholder: 'Nickname (2–16)',
  save: 'Save',
  cancel: 'Cancel',
  failTitle: 'The game could not load',
  reload: 'Reload',
  reset: 'Reset save and start',
  presetPlaceholder: 'Preset name (1–12)',
  presetNote: 'Up to 12 characters. Some words are not allowed.',
};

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
  quick: '1 ROUND',
  bestOf5: 'BEST OF 5',
  roundNo: (n: number): string => `ROUND ${n}`,
  roundTest: (on: boolean): string => `1-ROUND TEST: ${on ? 'ON' : 'OFF'}`,

  // presets, the round strip and the per-round result
  presetTitle: (label: string): string => `PRESET ${label}`,
  presetNew: 'NEW PRESET',
  presetCopy: 'COPY CURRENT BUILD',
  presetFresh: 'START FRESH',
  presetRename: 'RENAME',
  presetDelete: 'DELETE',
  presetDeleteSure: 'TAP AGAIN: DELETE',
  presetOrder: 'SEND ORDER · tap two to swap',
  presetSpent: 'SPENT',
  presetUses: (used: number): string => `used ${used}`,
  winMark: 'W',
  lossMark: 'L',
  presetRecord: (label: string, wins: number, losses: number): string => `${label} ${wins}W${losses}L`,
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

  // home chips and season dialog
  chipGhost: 'GHOST',
  chipDone: 'DONE',
  chipCheckin: (streak: number): string => `DAY ${streak}`,
  chipTomorrow: (coins: number): string => `NEXT +${coins}`,
  chipPlay: (min: number): string => `PLAY ${min} MIN`,
  chipPlayAll: 'PLAY GOALS',
  seasonTitle: 'SEASON',
  noLastSeason: 'No last season record',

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

  // weekly cup
  cupChip: 'WEEKLY CUP',
  cupHud: 'CUP',
  cupThemes: {
    lightweight: ['LIGHTWEIGHT CUP', 'LIGHT', 'Heavy balls fight as Speed, Iron as Glass'],
    heavy: ['HEAVY CRUSH CUP', 'HEAVY', 'Only Heavy and Iron balls fight'],
    synergy: ['HIDDEN SYNERGY CUP', 'SYNERGY', 'Weapon + body/wall match: power up'],
    lab: ['NO-COST LAB CUP', 'LAB', 'All parts Lv1 · any part can be rented'],
    walls: ['WALL MASTERS CUP', 'WALLS', 'Walls +1 Lv · none equipped: Shards lent'],
    oneweapon: ['ONE WEAPON CUP', '1 WEAPON', 'Only the first weapon slot fights'],
  } as Record<string, string[]>,
  cupRounds: ['ROUND OF 32', 'ROUND OF 16', 'QUARTER-FINAL', 'SEMI-FINAL', 'FINAL'],
  cupShort: ['R32', 'R16', 'QF', 'SF', 'FINAL'],
  cupSteps: ['32', '16', '8', '4', 'FINAL'],
  cupHead: (round: string): string => `${round} · BO5`,
  cupChampShort: 'CHAMPION',
  cupOutShort: 'OUT',
  cupMinimap: 'MINIMAP',
  cupFocus: 'FOCUS',
  cupChallenge: 'CHALLENGE',
  cupHome: 'HOME',
  cupBracket: 'BRACKET',
  cupNext: 'NEXT ROUND: ONE OF',
  cupLast: 'THE LAST MATCH',
  cupPower: (n: number): string => `POWER ${n}`,
  cupLineup: (names: string): string => `LINEUP: ${names}`,
  cupSynergy: (tag: string): string => `SYNERGY: ${tag}`,
  cupTags: { poison: 'POISON', electric: 'ELECTRIC', burn: 'BURN', slow: 'FROST', pull: 'PULL', ranged: 'RANGED', heal: 'LIFE', return: 'RETURN' } as Record<string, string>,
  cupBeaten: (names: string): string => `Beaten: ${names}`,
  cupChampion: 'WEEKLY CHAMPION',
  cupBadge: 'WEEKLY BADGE!',
  cupBadges: (n: number): string => `CUP BADGES ×${n}`,
  cupWon: 'ROUND CLEARED!',
  cupLost: 'ELIMINATED',
  cupPrize: (coins: number, scrap: number): string => `+${coins} coins${scrap ? ` · +${scrap} scrap` : ''}`,
  cupNoPrize: 'Prize already collected this week',
  cupUpNext: (round: string): string => `Next: ${round}`,
  cupOutAt: (round: string, wins: number, losses: number): string => `${round} · ${wins}–${losses}`,
  cupKiller: (name: string, weapon: string): string => `${name}'s ${weapon} build decided it.`,
  cupHints: { ranged: 'Try the Mirror body to bounce shots.', melee: 'Try Thorns to punish close hits.', status: 'Try Sanctuary to cleanse it.', area: 'Try Stone Skin to soften blasts.' } as Record<string, string>,
  cupRetry: 'CHECKPOINT RETRY',
  cupRetrySub: 'Replay this round · once a day',
  cupRetryUsed: 'Used today · back tomorrow',
  cupRevive: 'AD: REVIVE',
  cupRestart: 'FROM R32',
  cupReplay: 'PLAY AGAIN FROM R32',
  cupReplaySub: 'Practice · no second prize',
  cupOk: 'AWESOME!',
  cupRent: 'RENT ANY PART · tap a slot',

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
  needRating: (n: number): string => `+${n} rating`,
  needWins: (n: number): string => `${n} wins`,
  needWinRate: (pct: number): string => `${pct}% win rate`,
  stageName: (n: number): string => `Stage ${n}`,
  lvShort: (n: number): string => `Lv${n}`,
  vs: (name: string): string => `vs ${name}`,

  // settings
  settings: 'SETTINGS',
  language: 'LANGUAGE',
  sfxVolume: (pct: number): string => `SOUND VOLUME ${pct}%`,
  mute: 'MUTE',
  unmute: 'UNMUTE',
};
