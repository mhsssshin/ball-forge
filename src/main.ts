import { DT, GAME_ID, MANUAL, TEST_HOOK } from './config';
import { cued, play, setMuted, setVolume, unlockAudio, type Sound } from './game/audio/sfx';
import { HordeMode } from './game/hordeMode';
import { drawHorde, type HordeActions } from './game/render/hordeArt';
import { CAP_DESKTOP, CAP_MOBILE, runSeconds, spawnFoe, upgradeCost, techCost } from './game/sim/horde';
import { selectPreset as choosePresetSlot } from './game/sim/presets';
import { drawBackdrop } from './game/render/arena';
import { ABILITY_SLOTS, Fx, POP_SEC, outlined } from './game/render/fx';
import { CARD_GAP, CARD_H, abilityCells, battleLayout,computeView, forgeLayout, type View } from './game/render/layout';
import { drawScene } from './game/render/scene';
import { circle, ink, poly } from './game/render/shapes';
import { tierFrame } from './game/render/pvpArt';
import { drawIntro } from './game/render/homeArt';
import { TEXT, rewardText } from './game/render/strings';
import { AUTO_FIGHT_SECONDS, CLAIM_SECONDS, SPIN_SECONDS, drawBattleHud, drawForge, drawModal, idsFor, reelPos, type App, type Modal } from './game/render/screens';
import { Ui, box } from './game/render/ui';
import { categoryOf } from './game/sim/data';
import { detectLang, pageText, partName, setLang, type Lang } from './game/i18n';
import { volumeAt } from './game/render/settingsArt';
import { settingsLayout } from './game/render/layout';
import { applyCupResult, cupMatch, cycleRental, ensureCup, nextOpponent, restartCup, retryCheckpoint, revive } from './game/sim/cup';
import { GROW_SEC, drawCup } from './game/render/cupArt';
import { pickGhost, type Ghost } from './game/sim/ghost';
import { AIM_TICKS, choosePreset, intervene, launch, stepMatch } from './game/sim/match';
import { addPreset, deletePreset, renamePreset, selectPreset, swapLineup } from './game/sim/presets';
import { drawPresetStrip, stripShown } from './game/render/presetArt';
import { applyDailyResult, dailyCleared, dailyGhost, dateKey, rollSeason } from './game/sim/season';
import { applyMatchResult, applyPvpResult, campaignMatch, claimOffline, equip, ghostMatch, openBox, slotFor, unequip, upgrade } from './game/sim/meta';
import { ARENA, cooldown01, hashSim } from './game/sim/physics';
import { canCheckin, claimCheckin, claimMilestone, nextReturnTeaser, rollSession, type MilestoneReward } from './game/sim/retention';
import { canRescue, rescueMatch, revertDefeat, type Defeat } from './game/sim/rescue';
import { makeRng } from './game/sim/rng';
import type { MatchState, PartId, SimEvent, SlotId } from './game/sim/types';
import { platform } from './platform/crazygames';
import { createGhostService } from './platform/ghosts';
import { runOffline } from './platform/offline';
import { hasLocalSave, loadSave, recoverSave, writeSave } from './platform/storage';

/** cards that scroll past before the reel stops */
const REEL_LENGTH = 26;

const canvas = document.getElementById('game') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;
let view: View = computeView(innerWidth, innerHeight);
let dpr = 1;

/**
 * Device pixels per CSS pixel, at most. The running horde redraws a crowd every frame: where that is too slow
 * it gives up sharpness in steps (2, 1.5, 1) until the frames are on time again; everywhere else it stays 2.
 */
let dprCap = 2;
let hordeCapDpr = 2;
let frames = 0;
let lateFrames = 0;
/** looks at the fight in windows of 45 frames; a quarter of them late takes one step down */
function pace(ms: number): void {
  if (screen !== 'horde' || !horde.fighting || app.modal) { frames = lateFrames = 0; return; }
  if (ms > 22) lateFrames++;
  if (++frames < 45) return;
  if (lateFrames > 11 && hordeCapDpr > 1) hordeCapDpr = Math.max(1, Math.min(hordeCapDpr, window.devicePixelRatio || 1) - 0.5);
  frames = lateFrames = 0;
}
function resize(): void {
  dpr = Math.min(dprCap, window.devicePixelRatio || 1);
  const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  view = computeView(w, h);
}

const save = loadSave(Date.now());
/** nothing usable in localStorage, and not because the player has just reset the save */
const wantsCloud = !hasLocalSave() && !(window as unknown as { __bfReset?: boolean }).__bfReset;
/** until the SDK has answered, writing the new save would replace the CrazyGames copy it may still find */
let holdWrites = wantsCloud;
const ghosts = createGhostService();
const fx = new Fx();
const ui = new Ui();
let screen: 'battle' | 'forge' | 'cup' | 'horde' = 'battle';
/** what the cup screen still has to show off when it is next opened */
let cupNews: 'grow' | 'champion' | null = null;
let confettiDue = false;
let aim: number | null = null;
let endTimer = -1;
let settled = false;
let resultModal: Modal | null = null;
let banner = { text: '', t: 0 };
/** one second chance per page session; `pendingDefeat` is the loss the running replay may take back */
let rescueUsed = false;
let lastDefeat: Defeat | null = null;
let pendingDefeat: Defeat | null = null;
let clock = 0;
const firstSeed = (): number => (save.seed + save.wins * 31 + save.losses * 17) >>> 0;
let matchSeed = firstSeed();
let paused = false;
/** true until the offline defence is settled: lastSeen must survive until then */
let holdLastSeen = true;
let checkingOffline = false;
let claiming = false;
const aiming = { on: false };
/** the finger is on the volume slider */
let sliding = false;
/** a press inside the part list: it becomes a tap on release unless the finger moved */
const drag = { on: false, moved: false, x: 0, y: 0, from: 0 };

/** brings the equipped card of the current slot into view */
function showEquipped(): void {
  const L = forgeLayout(view);
  const id = app.save[app.slot];
  const i = id ? idsFor(app.slot).indexOf(id) : 0;
  const rowTop = Math.floor(Math.max(0, i) / L.cols) * (CARD_H + CARD_GAP);
  app.scroll = Math.max(0, rowTop - (L.grid.h - CARD_H) / 2);
}

/** moves into a new month; waits until the time away has been settled in the season it started in */
const syncSeason = (): void => { if (!holdLastSeen) rollSeason(save, Date.now()); };

const persist = (): void => {
  syncSeason();
  // an uncollected defence report keeps the old timestamp
  if (!save.pending && !holdLastSeen) save.lastSeen = Date.now();
  if (!holdWrites) writeSave(save);
  ghosts.sync(save);
};

function newMatch(): MatchState {
  matchSeed = (Math.imul(matchSeed, 1664525) + 1013904223) >>> 0;
  return campaignMatch(save, matchSeed);
}

/** a small or touch screen gets the lower foe cap */
const hordeCap = (): number => (matchMedia('(pointer: coarse)').matches || Math.min(innerWidth, innerHeight) < 600 ? CAP_MOBILE : CAP_DESKTOP);
const horde = new HordeMode({
  save, persist: () => persist(), now: () => Date.now(), cap: hordeCap,
  gameplay: (on) => { if (on) platform.gameplayStart(); else platform.gameplayStop(); },
  happy: () => { platform.happytime(); },
});

/** back to the home screen from the horde */
function leaveHorde(): void {
  horde.close();
  shareBox.hidden = true;
  screen = 'battle';
  app.intro = true;
  app.modal = app.foe = app.dailyDate = null;
  resultModal = null;
  endTimer = -1;
  reset(demoMatch());
  persist();
  play('tap');
}

const hordeActions: HordeActions = {
  choose: (i) => horde.choose(i),
  toggleEndless: () => horde.toggleEndless(),
  start: () => horde.start(),
  back: leaveHorde,
  settings: () => app.openSettings(),
  giveUp: () => horde.giveUp(),
  upgrade: () => horde.upgrade(),
  tech: () => horde.tech(),
  carryOn: () => horde.carryOn(),
  retry: () => horde.retry(),
  edit() {
    const i = horde.presetIndex();
    horde.close();
    screen = 'battle';
    if (i >= 0 && choosePresetSlot(save, i)) persist();
    app.openForge();
  },
  share() {
    const { code, record } = horde.shareText();
    shareText.value = `${record}\n${code}`;
    shareNote.textContent = TEXT.shareSelect;
    shareBox.hidden = false;
    shareText.select();
    copyShare();
    play('tap');
  },
};

/** the attract fight shown behind the FIGHT! button */
function demoMatch(): MatchState {
  const m = campaignMatch(save, matchSeed++);
  launch(m, -Math.PI / 2);
  return m;
}

function reset(m: MatchState): void {
  app.match = m;
  app.cupRound = null;
  fx.reset();
  aim = null;
  endTimer = -1;
  settled = false;
  resultModal = null;
  banner = { text: '', t: 0 };
  lastDefeat = pendingDefeat = null;
}

const app: App = {
  save,
  match: undefined as unknown as MatchState,
  get ads() { return platform.adsAvailable; },
  intro: true,
  slot: 'weapon1',
  pick: save.weapon1,
  scroll: 0,
  scrollMax: 0,
  modal: null,
  fight() {
    app.restart();
    persist();
  },
  foe: null,
  get nickname() { return ghosts.nickname; },
  get online() { return ghosts.status === 'online'; },
  get now() { return Date.now(); },
  dailyDate: null,
  keys: matchMedia('(hover: hover) and (pointer: fine)').matches,
  get dashReady() {
    const m = app.match;
    return screen === 'battle' && !app.intro && !app.modal && m.phase === 'clash' && !m.dashUsed && m.sim.balls[0].hp > 0;
  },
  dash() {
    if (!app.dashReady || !intervene(app.match)) return;
    onEvents(app.match.sim.events.splice(0), false);
    play('launch');
  },
  openDaily() {
    if (app.modal?.kind === 'offline') return;
    const date = dateKey(Date.now());
    const foe = dailyGhost(date);
    screen = 'battle';
    app.intro = false;
    app.modal = null;
    app.foe = foe;
    app.dailyDate = date;
    aiming.on = false;
    save.onboarded = true;
    matchSeed = (Math.imul(matchSeed, 1664525) + 1013904223) >>> 0;
    reset(ghostMatch(save, foe, matchSeed));
    banner = { text: TEXT.versus(foe.nickname, dailyCleared(save, date) ? TEXT.dailyDone : TEXT.daily), t: 1.8 };
    persist();
    platform.gameplayStart();
    play('launch');
  },
  claim: null,
  claimCheckin() {
    const r = claimCheckin(save, Date.now());
    if (!r) return;
    persist();
    app.claim = { coins: r.coins, scrap: r.scrap, t: CLAIM_SECONDS };
    play('box');
    if (r.milestone) platform.happytime();
  },
  openPvp() {
    if (app.modal?.kind === 'offline') return;
    syncSeason();
    screen = 'battle';
    app.intro = false;
    endTimer = -1;
    resultModal = null;
    aiming.on = false;
    const pool = ghosts.pool();
    const rng = makeRng((Math.random() * 4294967296) >>> 0);
    const target = pickGhost(pool, save.pvp.rating, save.pvp.tier, rng);
    const reel: Ghost[] = [];
    while (reel.length < REEL_LENGTH - 1) {
      const g = pool[Math.floor(Math.random() * pool.length)];
      if (g !== reel[reel.length - 1]) reel.push(g);
    }
    reel.push(target);
    app.modal = { kind: 'roulette', reel, t: 0, lock: -1 };
    platform.gameplayStop();
    play('tap');
    void ghosts.refresh();
  },
  startPvp() {
    const m = app.modal;
    if (m?.kind !== 'roulette') return;
    const foe = m.reel[m.reel.length - 1];
    app.foe = foe;
    app.dailyDate = null;
    app.modal = null;
    save.onboarded = true;
    matchSeed = (Math.imul(matchSeed, 1664525) + 1013904223) >>> 0;
    // a ranked ghost match is always best of five, whatever the test switch says
    reset(ghostMatch(save, foe, matchSeed));
    banner = { text: TEXT.versus(foe.nickname, TEXT.bestOf5), t: 1.4 };
    persist();
    platform.gameplayStart();
    play('launch');
  },
  openSeason() {
    app.modal = { kind: 'season' };
    play('tap');
  },
  openProfile() {
    app.modal = { kind: 'profile' };
    play('tap');
  },
  editNickname() {
    nickInput.value = ghosts.nickname;
    nickBox.hidden = false;
    nickInput.select();
  },
  rerollNickname() {
    ghosts.reroll();
    play('tap');
  },
  restart() {
    screen = 'battle';
    app.foe = null;
    app.dailyDate = null;
    app.modal = null;
    app.intro = false;
    save.onboarded = true;
    reset(newMatch());
    platform.gameplayStart();
    play('tap');
  },
  openForge() {
    screen = 'forge';
    app.selectSlot(app.slot);
    app.modal = null;
    app.intro = false;
    platform.gameplayStop();
    play('tap');
  },
  closeForge() { app.restart(); },
  stage(delta) {
    save.stage = Math.min(save.unlocked, Math.max(1, save.stage + delta));
    persist();
    app.foe = null;
    app.dailyDate = null;
    if (app.intro) reset(demoMatch()); else app.restart();
  },
  toggleMode() {
    save.quick = !save.quick;
    persist();
    // a champion match that has not started yet takes the new rule at once; a running one keeps its own
    const m = app.match;
    if (screen === 'battle' && !app.intro && !app.foe && m.phase === 'aim' && m.round === 1) reset(newMatch());
    play('tap');
  },
  tapPreset(i) {
    if (i === save.activePreset) return app.openPreset();
    if (!selectPreset(save, i)) return;
    persist();
    app.pick = save[app.slot] ?? idsFor(app.slot)[0];
    showEquipped();
    play('swap');
  },
  openPreset() {
    app.modal = { kind: 'preset', swap: null, sure: false };
    play('tap');
  },
  openPresetNew() {
    app.modal = { kind: 'preset-new' };
    play('tap');
  },
  addPreset(copy) {
    if (!addPreset(save, copy)) return;
    persist();
    app.modal = null;
    app.pick = save[app.slot] ?? idsFor(app.slot)[0];
    showEquipped();
    play('swap');
  },
  editPresetName() {
    presetInput.value = save.presets[save.activePreset].name;
    presetBox.hidden = false;
    presetInput.select();
  },
  deletePreset() {
    const m = app.modal;
    if (m?.kind !== 'preset' || save.presets.length <= 1) return;
    play('tap');
    // the first tap only asks
    if (!m.sure) { m.sure = true; return; }
    if (!deletePreset(save, save.activePreset)) return;
    persist();
    app.modal = null;
    app.pick = save[app.slot] ?? idsFor(app.slot)[0];
    showEquipped();
  },
  swapTap(i) {
    const m = app.modal;
    if (m?.kind !== 'preset') return;
    m.sure = false;
    if (m.swap === null) m.swap = i;
    else {
      if (swapLineup(save, m.swap, i)) persist();
      m.swap = null;
    }
    play('swap');
  },
  pickRound(i) {
    if (!app.match.roster || app.match.presetIndex === i || !choosePreset(app.match, i)) return;
    fx.reset();
    play('swap');
  },
  cupView: { mini: false, grow: -1, ceremony: -1 },
  cupRound: null,
  openCup() {
    if (app.modal?.kind === 'offline') return;
    ensureCup(save, Date.now(), ghosts.pool());
    screen = 'cup';
    app.intro = false;
    app.modal = app.dailyDate = null;
    resultModal = null;
    endTimer = -1;
    aiming.on = false;
    save.onboarded = true;
    const news = cupNews;
    cupNews = null;
    app.cupView.grow = news === 'grow' ? 0 : -1;
    app.cupView.ceremony = news === 'champion' ? 0 : -1;
    confettiDue = news === 'champion';
    persist();
    platform.gameplayStop();
    play(news === 'grow' ? 'cupAdvance' : news === 'champion' ? 'trophy' : save.cup!.alive ? 'tap' : 'cupOut');
    if (news === 'champion') platform.happytime();
  },
  closeCup() {
    screen = 'battle';
    app.intro = true;
    app.modal = app.foe = app.dailyDate = null;
    resultModal = null;
    endTimer = -1;
    reset(demoMatch());
    play('tap');
  },
  cupToggle() {
    app.cupView.mini = !app.cupView.mini;
    play('tap');
  },
  cupChallenge() {
    // a tab left open over Monday: the new cup is shown before anything is fought
    const before = save.cup?.weekId;
    const cup = ensureCup(save, Date.now(), ghosts.pool());
    if (cup.weekId !== before) return persist();
    if (!cup.alive || cup.wins >= 5) return;
    const o = nextOpponent(cup);
    matchSeed = (Math.imul(matchSeed, 1664525) + 1013904223) >>> 0;
    screen = 'battle';
    app.modal = app.dailyDate = null;
    app.intro = false;
    // only for the name and tier of the enemy panel: cup matches never touch the ranking
    app.foe = { playerId: `cup-${cup.round}`, nickname: o.nickname, build: o.lineup[0], rating: o.power, wins: 0, losses: 0, tier: o.tier, source: 'seed' };
    reset(cupMatch(save, matchSeed));
    app.cupRound = cup.round;
    banner = { text: TEXT.versus(o.nickname, TEXT.cupShort[cup.round]), t: 1.6 };
    persist();
    platform.gameplayStart();
    play('launch');
  },
  cupRetry() {
    if (!save.cup || !retryCheckpoint(save.cup, Date.now())) return;
    persist();
    play('upgrade');
  },
  cupRevive() {
    const cup = save.cup;
    if (!cup || !platform.adsAvailable || cup.alive || cup.revived) return;
    void platform.rewarded(() => { paused = true; setMuted(true); }).then((ok) => {
      paused = false;
      setMuted(save.muted);
      if (ok && save.cup === cup && revive(cup)) { persist(); play('upgrade'); }
    });
  },
  cupRestart() {
    if (!save.cup) return;
    restartCup(save.cup);
    persist();
    play('swap');
  },
  cupRent(slot) {
    cycleRental(save, slot);
    persist();
    play('swap');
  },
  cupCelebrated() {
    app.cupView.ceremony = -1;
    play('tap');
  },
  openHorde() {
    if (app.modal?.kind === 'offline') return;
    screen = 'horde';
    app.intro = false;
    app.modal = app.foe = app.dailyDate = null;
    resultModal = null;
    endTimer = -1;
    aiming.on = false;
    save.onboarded = true;
    horde.open();
    persist();
    platform.gameplayStop();
  },
  openSettings() {
    app.modal = { kind: 'settings' };
    aiming.on = false;
    play('tap');
  },
  closeSettings() {
    // a finished match still owes its result
    app.modal = screen === 'battle' && !app.intro && app.match.phase === 'matchEnd' && endTimer < 0 ? resultModal : null;
    persist();
    play('tap');
  },
  setLanguage(lang) {
    save.lang = lang;
    applyLanguage(lang);
    banner.t = 0;
    persist();
    play('tap');
  },
  toggleMute() {
    save.muted = !save.muted;
    setMuted(save.muted);
    persist();
    play('tap');
  },
  selectSlot(slot: SlotId) {
    app.slot = slot;
    app.pick = save[slot] ?? idsFor(slot)[0];
    showEquipped();
    play('tap');
  },
  choose(id: PartId) {
    app.pick = id;
    // tapping the part already in an optional slot takes it off
    if (save[app.slot] === id ? unequip(save, app.slot) : equip(save, id, app.slot)) persist();
    play('tap');
  },
  upgrade(pay) {
    if (upgrade(save, app.pick, pay)) { persist(); play('upgrade'); }
  },
  openBox() {
    const result = openBox(save);
    if (!result) return;
    persist();
    app.modal = { kind: 'box', result };
    play('box');
  },
  closeModal() {
    app.modal = null;
    // behind a box dialog opened from a result there is a finished match: start the next one
    if (screen === 'battle' && !app.intro && app.match.phase === 'matchEnd') app.restart();
    play('tap');
  },
  equipAndFight(id: PartId) {
    // a new weapon fills the empty second slot first
    const slot = slotFor(id, categoryOf(id) === 'weapon' && !save.weapon2 ? 'weapon2' : undefined);
    equip(save, id, slot);
    app.slot = slot;
    app.pick = id;
    persist();
    app.restart();
    // the new part is shown off right away, whatever the lineup order says
    choosePreset(app.match, save.activePreset);
    banner = { text: TEXT.equipped(partName(id)), t: 1.6 };
  },
  claimOffline(double) {
    const m = app.modal;
    if (m?.kind !== 'offline') return;
    const give = (x2: boolean): void => {
      // already collected, e.g. the report came back while an ad was playing
      claiming = false;
      if (!save.pending) return;
      claimOffline(save, m.report, Date.now(), x2);
      persist();
      app.modal = null;
      play('box');
    };
    // without an ad SDK the doubled claim is a free trial
    if (!double || !platform.adsAvailable) return give(double);
    app.modal = null;
    claiming = true;
    void platform.rewarded(() => { paused = true; setMuted(true); }).then((ok) => { paused = false; setMuted(save.muted); give(ok); });
  },
  secondChance() {
    const m = app.modal;
    if (m?.kind !== 'result' || !m.rescue || !lastDefeat || !rescueMatch(app.match)) return;
    rescueUsed = true;
    save.rescue = { date: dateKey(Date.now()) };
    pendingDefeat = lastDefeat;
    app.modal = resultModal = null;
    settled = false;
    endTimer = -1;
    aim = null;
    fx.reset();
    persist();
    platform.gameplayStart();
    play('launch');
  },
  doubleCoins() {
    const m = app.modal;
    if (m?.kind !== 'result' || m.doubled) return;
    m.doubled = true;
    void platform.rewarded(() => { paused = true; setMuted(true); }).then((ok) => {
      paused = false;
      setMuted(save.muted);
      if (!ok) return;
      save.coins += m.coins;
      m.coins *= 2;
      persist();
    });
  },
};

/** canvas text follows on the next frame; the words of index.html are rewritten here */
function applyLanguage(lang: Lang): void {
  setLang(lang);
  document.documentElement.lang = lang;
  for (const el of Array.from(document.querySelectorAll('[data-i18n]'))) {
    const words = pageText(el.getAttribute('data-i18n')!);
    if (words === undefined) continue;
    if (el instanceof HTMLInputElement) el.placeholder = words;
    else el.textContent = words;
  }
}

function setSfxVolume(vol: number): void {
  if (vol === save.sfxVol) return;
  save.sfxVol = vol;
  setVolume(vol / 100);
  persist();
  play('tap');
}

const nickBox = document.getElementById('nick') as HTMLDivElement;
const nickInput = document.getElementById('nick-input') as HTMLInputElement;
nickBox.querySelector('form')!.addEventListener('submit', (e) => {
  e.preventDefault();
  if (ghosts.rename(nickInput.value)) nickBox.hidden = true;
  else nickInput.focus();
});
document.getElementById('nick-cancel')!.addEventListener('click', () => { nickBox.hidden = true; });

const presetBox = document.getElementById('preset') as HTMLDivElement;
const presetInput = document.getElementById('preset-input') as HTMLInputElement;
presetBox.querySelector('form')!.addEventListener('submit', (e) => {
  e.preventDefault();
  // an empty or banned name keeps the form open
  if (!renamePreset(save, save.activePreset, presetInput.value)) return presetInput.focus();
  presetBox.hidden = true;
  persist();
});
document.getElementById('preset-cancel')!.addEventListener('click', () => { presetBox.hidden = true; });

const shareBox = document.getElementById('share') as HTMLDivElement;
const shareText = document.getElementById('share-text') as HTMLTextAreaElement;
const shareNote = document.getElementById('share-note') as HTMLParagraphElement;
/** where the clipboard is refused the text stays selected for a manual copy */
function copyShare(): void {
  void Promise.resolve()
    .then(() => navigator.clipboard.writeText(shareText.value))
    .then(() => { shareNote.textContent = TEXT.shareCopied; }, () => { shareNote.textContent = TEXT.shareSelect; shareText.select(); });
}
document.getElementById('share-copy')!.addEventListener('click', () => { shareText.select(); copyShare(); });
document.getElementById('share-close')!.addEventListener('click', () => { shareBox.hidden = true; });

/** opens a waiting report as soon as nothing else is on screen */
function showReport(): void {
  if (save.pending && !app.modal && !claiming && !aiming.on && screen !== 'horde') app.modal = { kind: 'offline', report: save.pending };
}

async function offlineCheck(): Promise<void> {
  if (checkingOffline) return;
  checkingOffline = holdLastSeen = true;
  try {
    const report = await runOffline(save, Date.now(), ghosts.pool());
    // stored before it is shown: a reload brings back the same report
    if (report) save.pending = report;
  } catch (e) {
    console.error('[ball-forge] offline check failed', e);
  }
  checkingOffline = holdLastSeen = false;
  persist();
  showReport();
}

/**
 * Runs once the SDK is ready. Normally that is before the first match; an SDK slower than the boot limit still
 * brings the old progress back, in place of the minutes played on the new save.
 */
function recoverFromCloud(): void {
  if (!wantsCloud) return;
  const late = !holdWrites;
  holdWrites = false;
  const found = recoverSave(Date.now());
  if (!found) return;
  Object.assign(save, found);
  matchSeed = firstSeed();
  app.pick = save[app.slot] ?? idsFor(app.slot)[0];
  if (!late) return;
  setMuted(save.muted);
  setVolume(save.sfxVol / 100);
  save.lang = detectLang(location.search, save.lang, navigator.language);
  applyLanguage(save.lang);
  void offlineCheck();
}

/** the day the home screen was last shown */
let homeDate = dateKey(Date.now());

/**
 * A tab kept open overnight never reloads, so coming back to it on a new day leads to the home screen and its
 * check-in. A running match, an open dialog with something to decide, and the nickname form are left alone.
 */
function homeOnNewDay(): void {
  const today = dateKey(Date.now());
  if (today <= homeDate || app.intro || paused || claiming || !nickBox.hidden || screen === 'horde' || !canCheckin(save, Date.now())) return;
  if (screen === 'battle' && app.match.phase !== 'matchEnd' && (app.match.phase !== 'aim' || app.foe)) return;
  if (app.modal && app.modal.kind !== 'result' && app.modal.kind !== 'box') return;
  homeDate = today;
  screen = 'battle';
  app.intro = true;
  app.modal = app.foe = app.dailyDate = null;
  aiming.on = false;
  reset(demoMatch());
  platform.gameplayStop();
}

/** turns the slot machine: a tick per card, the lock, then the automatic start */
function spin(dt: number): void {
  const m = app.modal;
  if (m?.kind !== 'roulette') return;
  if (m.lock < 0) {
    const before = Math.round(reelPos(m.reel.length, m.t));
    m.t += dt;
    if (Math.round(reelPos(m.reel.length, m.t)) !== before) play('tick');
    if (m.t >= SPIN_SECONDS) { m.lock = 0; play('lock'); }
  } else {
    m.lock += dt;
    if (m.lock >= AUTO_FIGHT_SECONDS) app.startPvp();
  }
}

const SOUNDS: Partial<Record<SimEvent['type'], Sound>> = { collide: 'clang', wall: 'wall', explode: 'boom', pulse: 'zap', shot: 'shot', beam: 'zap', arc: 'zap', zone: 'splat', split: 'splat', ko: 'boom', launch: 'launch', charge: 'zap', gold: 'tap' };

function onEvents(events: SimEvent[], demo: boolean): void {
  const m = app.match;
  fx.consume(events, m.sim);
  if (demo) return;
  for (const e of events) {
    const s = SOUNDS[e.type];
    if (s) play(s);
    else if (e.type === 'hit' && e.amount >= 4) play('slash');
    if (e.type === 'roundEnd' && m.phase === 'roundEnd') {
      banner = { text: e.team === 0 ? TEXT.roundWon : TEXT.roundLost, t: 1 };
      play(e.team === 0 ? 'roundWin' : 'roundLose');
    }
    if (e.type === 'matchEnd' && !settled) {
      settled = true;
      const won = e.team === 0;
      syncSeason();
      const many = m.roundsToWin > 1;
      const rounds = many ? { rounds: [...m.roundLog], wins: [...m.wins] as [number, number] } : {};
      if (app.cupRound !== null) {
        const beat = [0, 1, 2].map((i) => m.roundLog.filter((x) => x.winner === 1 && x.foeIndex === i).length);
        const p = applyCupResult(save, won, [m.wins[0], m.wins[1]], beat.indexOf(Math.max(...beat)));
        cupNews = p.champion ? 'champion' : p.won ? 'grow' : null;
        resultModal = { kind: 'result', won, coins: p.coins, unlocked: null, doubled: false, cup: p, ...rounds };
      } else if (app.dailyDate) {
        const d = applyDailyResult(save, app.dailyDate, won);
        resultModal = { kind: 'result', won, coins: d.coins, unlocked: null, doubled: false, daily: d, ...rounds };
      } else if (app.foe) {
        const p = applyPvpResult(save, app.foe, won, m.sparks, m.sim.loadouts[0].aura);
        resultModal = { kind: 'result', won, coins: p.coins, unlocked: null, doubled: false, streak: p.streak, pvp: p, ...rounds };
      } else {
        if (pendingDefeat) revertDefeat(save, pendingDefeat);
        pendingDefeat = null;
        const streakBefore = save.winStreak;
        const r = applyMatchResult(save, save.stage, won, m.sparks, m.sim.loadouts[0].aura);
        const rescue = canRescue({ used: rescueUsed, won, pvpOrDaily: false });
        lastDefeat = rescue ? { coins: r.coins, winStreak: streakBefore } : null;
        resultModal = { kind: 'result', won, coins: r.coins, unlocked: r.unlockedStage, doubled: false, streak: r.streak, rescue, ...rounds };
      }
      persist();
      endTimer = 0.6;
      platform.gameplayStop();
      if (won) platform.happytime();
      play(won ? (many ? 'matchWin' : 'win') : many ? 'matchLose' : 'lose');
    }
  }
}

function tick(): void {
  if (screen === 'horde') {
    if (!app.modal && !paused && shareBox.hidden) horde.step();
    return;
  }
  if (screen !== 'battle' || (app.modal && !app.intro) || paused) return;
  const m = app.match;
  // the pause between rounds is not stretched by a hit stop: it stays within a second
  if (fx.hitstop > 0) { fx.hitstop--; if (m.phase !== 'roundEnd') return; }
  // a drag still held when the countdown ends launches along the drag, not automatically
  if (aiming.on && aim !== null && m.phase === 'aim' && m.phaseTicks >= (m.aimTicks ?? AIM_TICKS) - 1 && launch(m, aim)) onEvents(m.sim.events.splice(0), app.intro);
  const round = m.round;
  stepMatch(m);
  if (m.round !== round && !app.intro) play('round');
  if (m.phase === 'clash') for (const b of m.sim.balls) if (!b.decoy) fx.trail(b.team, b.x, b.y);
  onEvents(m.sim.events, app.intro);
  m.sim.events.length = 0;
  if (app.intro && m.phase === 'matchEnd') reset(demoMatch());
}

function pointerWorld(px: number, py: number): { x: number; y: number } {
  const a = battleLayout(view).arena;
  const k = a.w / (ARENA + 28);
  return { x: (px - a.x) / k - 14, y: (py - a.y) / k - 14 };
}

function drawAim(c: CanvasRenderingContext2D): void {
  const m = app.match;
  const a = battleLayout(view).arena;
  const k = a.w / (ARENA + 28);
  const b = m.sim.balls[0];
  const x = a.x + (b.x + 14) * k, y = a.y + (b.y + 14) * k;
  const ang = aim ?? -Math.PI / 2 + Math.sin(clock * 2.4) * 0.5;
  c.save();
  c.translate(x, y);
  c.rotate(ang);
  c.globalAlpha = aim === null ? 0.55 : 1;
  for (let i = 0; i < 6; i++) { circle(c, (62 + i * 24 + ((clock * 40) % 24)) * k, 0, (8 - i * 0.6) * k); ink(c, '#fff', 2); }
  poly(c, [210 * k, -22 * k, 256 * k, 0, 210 * k, 22 * k, 222 * k, 0]);
  ink(c, '#ffd23f', 3);
  c.restore();
  const left = ((m.aimTicks ?? AIM_TICKS) - m.phaseTicks) / 60;
  outlined(c, String(Math.max(1, Math.ceil(left))), a.x + a.w / 2, a.y + a.h * 0.46, 56 * (1 + (left % 1) * 0.25), '#ffd23f');
  outlined(c, TEXT.aimHint, a.x + a.w / 2, a.y + a.h * 0.59, 15, '#fff', a.w - 20);
}

function render(): void {
  const cap = screen === 'horde' && horde.run ? hordeCapDpr : 2;
  if (cap !== dprCap) { dprCap = cap; resize(); }
  const c = ctx;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.fillStyle = '#110c1c';
  c.fillRect(0, 0, canvas.width, canvas.height);
  c.setTransform(dpr * view.scale, 0, 0, dpr * view.scale, dpr * view.ox, dpr * view.oy);
  c.save();
  c.beginPath(); c.rect(0, 0, view.W, view.H); c.clip();
  // the running horde covers most of the screen with its own floor: the animated backdrop is not worth its frame time
  if (screen !== 'horde' || !horde.run) drawBackdrop(c, view.W, view.H, clock);
  ui.begin();
  if (screen === 'horde') drawHorde(c, view, ui, horde, save, hordeActions, dpr * view.scale, clock);
  else if (screen === 'forge') drawForge(c, view, ui, app, clock);
  else if (screen === 'cup') drawCup(c, view, ui, app, clock);
  else {
    const a = battleLayout(view).arena;
    drawScene(c, app.match.sim, fx, a, clock);
    drawBattleHud(c, view, ui, app, fx);
    if (app.intro || app.foe) tierFrame(c, a, save.pvp.tier, 4, 1);
    if (app.intro) {
      drawIntro(c, ui, a, app, clock);
    } else if (app.match.phase === 'aim' && !app.modal) drawAim(c);
    if (stripShown(app)) drawPresetStrip(c, ui, a, app);
    if (banner.t > 0) outlined(c, banner.text, a.x + a.w / 2, a.y + a.h * 0.28, 30, '#ffd23f', a.w - 16);
  }
  drawModal(c, view, ui, app, clock);
  drawPop(c);
  c.restore();
}

let lastTime = 0;
let acc = 0;
let sinceSave = 0;

/** milestones waiting to be announced, one after another */
const pops: { r: MilestoneReward; t: number }[] = [];
const POP_SHOW_SEC = 2.4;

/** play time: the fight itself and the result and crate dialogs; waiting and hidden tabs do not count */
function accrue(dt: number): void {
  if (paused || document.hidden) return;
  const kind = app.modal?.kind;
  const fighting = screen === 'horde' ? horde.fighting && !app.modal : screen === 'battle' && !app.intro && !app.modal && app.match.phase === 'clash';
  if (!fighting && kind !== 'result' && kind !== 'box') return;
  const now = Date.now();
  rollSession(save, now);
  const paid = claimMilestone(save, now, save.session.playSec + dt);
  if (!paid.length) return;
  for (const r of paid) pops.push({ r, t: POP_SHOW_SEC });
  persist();
  play('upgrade');
  platform.happytime();
}

function drawPop(c: CanvasRenderingContext2D): void {
  const p = pops[0];
  if (!p) return;
  const w = Math.min(300, view.W - 24), x = (view.W - w) / 2;
  const y = -64 + 72 * Math.min(1, (POP_SHOW_SEC - p.t) * 6, p.t * 4);
  box(c, { x, y, w, h: 56 }, '#2f8a6a', 14, 4);
  outlined(c, TEXT.milestonePop(p.r.min), view.W / 2, y + 18, 18, '#ffd23f', w - 16);
  outlined(c, p.r.box ? `${rewardText(p.r)} · ${partName(p.r.box.id)}` : rewardText(p.r), view.W / 2, y + 40, 14, '#fff', w - 16);
}

/** everything that moves with time, without drawing it */
function advance(dt: number): void {
  clock += dt;
  acc += dt;
  for (let n = 0; acc >= DT && n < 6; n++) { tick(); acc -= DT; }
  if (acc > DT) acc = 0;
  if (fx.hitstop <= 0) fx.update(dt);
  if (screen === 'horde' && !app.modal) horde.update(dt);
  banner.t = Math.max(0, banner.t - dt);
  accrue(dt);
  if (pops[0] && (pops[0].t -= dt) <= 0) pops.shift();
  if (app.claim && (app.claim.t -= dt) <= 0) app.claim = null;
  spin(dt);
  if (screen === 'cup') {
    const v = app.cupView;
    // the line grows, then the next card bounces in; after that nothing moves
    if (v.grow >= 0 && (v.grow += dt) > GROW_SEC + 0.35) v.grow = -1;
    if (v.ceremony >= 0) {
      v.ceremony = Math.min(10, v.ceremony + dt);
      if (confettiDue && v.ceremony > 0.75) { confettiDue = false; play('confetti'); }
    }
  }
  showReport();
  if (endTimer >= 0 && screen === 'battle') {
    endTimer -= dt;
    if (endTimer < 0 && resultModal) {
      app.modal = resultModal;
      void platform.midgame(() => { paused = true; setMuted(true); }).then(() => { paused = false; setMuted(save.muted); });
    }
  }
  sinceSave += dt;
  if (sinceSave > 20) { sinceSave = 0; persist(); }
}

function frame(now: number): void {
  const dt = Math.min(0.1, lastTime ? (now - lastTime) / 1000 : DT);
  if (lastTime) pace(now - lastTime);
  lastTime = now;
  advance(dt);
  render();
  requestAnimationFrame(frame);
}

/** manual mode: n steps of exactly one tick each, then one picture; finished when it returns */
function stepExact(n: number): void {
  for (let i = 0; i < n; i++) advance(DT);
  render();
}

function toView(e: PointerEvent): { x: number; y: number } {
  const b = canvas.getBoundingClientRect();
  return { x: (e.clientX - b.left - view.ox) / view.scale, y: (e.clientY - b.top - view.oy) / view.scale };
}

const aimAt = (x: number, y: number): void => {
  const w = pointerWorld(x, y), b = app.match.sim.balls[0];
  if (Math.hypot(w.x - b.x, w.y - b.y) > 14) aim = Math.atan2(w.y - b.y, w.x - b.x);
};

canvas.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  unlockAudio();
  const p = toView(e);
  if (screen === 'forge' && !app.modal) {
    const g = forgeLayout(view).grid;
    if (p.x >= g.x && p.x <= g.x + g.w && p.y >= g.y && p.y <= g.y + g.h) {
      Object.assign(drag, { on: true, moved: false, x: p.x, y: p.y, from: app.scroll });
      canvas.setPointerCapture(e.pointerId);
      return;
    }
  }
  if (app.modal?.kind === 'settings') {
    const s = settingsLayout(view).slider;
    if (p.x >= s.x && p.x <= s.x + s.w && p.y >= s.y && p.y <= s.y + s.h) {
      sliding = true;
      canvas.setPointerCapture(e.pointerId);
      setSfxVolume(volumeAt(s, p.x));
      return;
    }
  }
  if (ui.hit(p.x, p.y)) return;
  if (screen !== 'battle' || app.intro || app.modal || app.match.phase !== 'aim') return;
  const a = battleLayout(view).arena;
  if (p.x < a.x || p.x > a.x + a.w || p.y < a.y || p.y > a.y + a.h) return;
  aiming.on = true;
  canvas.setPointerCapture(e.pointerId);
  aimAt(p.x, p.y);
});
canvas.addEventListener('pointermove', (e) => {
  if (sliding) setSfxVolume(volumeAt(settingsLayout(view).slider, toView(e).x));
  else if (drag.on) {
    const p = toView(e);
    if (Math.hypot(p.x - drag.x, p.y - drag.y) > 8) drag.moved = true;
    if (drag.moved) app.scroll = Math.min(app.scrollMax, Math.max(0, drag.from - (p.y - drag.y)));
  } else if (aiming.on) { const p = toView(e); aimAt(p.x, p.y); }
});
canvas.addEventListener('wheel', (e) => {
  if (screen !== 'forge' || app.modal) return;
  e.preventDefault();
  app.scroll = Math.min(app.scrollMax, Math.max(0, app.scroll + (e.deltaY * (e.deltaMode === 1 ? 32 : 1)) / view.scale));
}, { passive: false });
canvas.addEventListener('pointerup', (e) => {
  if (sliding) { sliding = false; return; }
  if (drag.on) {
    drag.on = false;
    const p = toView(e);
    if (!drag.moved) ui.hit(p.x, p.y);
    return;
  }
  if (!aiming.on) return;
  aiming.on = false;
  const p = toView(e);
  aimAt(p.x, p.y);
  // the countdown may already have launched the ball
  if (aim !== null && launch(app.match, aim)) onEvents(app.match.sim.events.splice(0), false);
});
canvas.addEventListener('pointercancel', () => { aiming.on = false; drag.on = false; sliding = false; });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

window.addEventListener('keydown', (e) => {
  // the name forms keep their own keys
  if (!nickBox.hidden || !presetBox.hidden || !shareBox.hidden) return;
  if (screen === 'horde' && !app.modal) {
    // 1 / 2 buy, Space or Enter starts and retries
    if (horde.fighting && (e.code === 'Digit1' || e.code === 'Digit2')) { unlockAudio(); if (e.code === 'Digit1') horde.upgrade(); else horde.tech(); }
    else if ((e.code === 'Space' || e.code === 'Enter') && !e.repeat && !horde.fighting) {
      e.preventDefault();
      unlockAudio();
      if (!horde.run) horde.start(); else if (horde.card) horde.retry();
    }
    return;
  }
  const digit = /^(?:Digit|Numpad)([1-5])$/.exec(e.code);
  if (digit && stripShown(app) && !app.modal) return app.pickRound(Number(digit[1]) - 1);
  if (e.code === 'KeyD' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
    if (!e.repeat) { unlockAudio(); app.dash(); }
    return;
  }
  if (e.code !== 'Space' && e.code !== 'Enter') return;
  e.preventDefault();
  if (e.repeat) return;
  unlockAudio();
  if (app.intro && !app.modal) app.fight();
  else if (app.modal?.kind === 'result') {
    if (app.modal.cup) app.openCup();
    else if (app.modal.pvp) app.openPvp();
    else if (app.modal.daily && !dailyCleared(save, dateKey(Date.now()))) app.openDaily();
    else app.restart();
  }
  else if (app.modal?.kind === 'roulette') app.startPvp();
  else if (screen === 'cup' && !app.modal) {
    if (app.cupView.ceremony >= 0) app.cupCelebrated();
    else app.cupChallenge();
  }
  else if (screen === 'battle' && !app.modal && app.match.phase === 'aim' && launch(app.match, aim ?? -Math.PI / 2)) onEvents(app.match.sim.events.splice(0), false);
});

window.addEventListener('resize', resize);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return persist();
  homeOnNewDay();
  if (!app.modal) void offlineCheck();
});
window.addEventListener('pagehide', () => { horde.leavePage(); persist(); });

/** continuous bar: eases toward the real progress and never jumps */
function loadingBar(): { set(v: number): void; done: Promise<void> } {
  const fill = document.getElementById('fill')!;
  let target = 0, shown = 0;
  const done = new Promise<void>((ok) => {
    // requestAnimationFrame can be throttled or stopped (hidden tab, off-screen iframe, power saving)
    setTimeout(() => { fill.style.transform = 'scaleX(1)'; ok(); }, 800);
    const step = (): void => {
      shown = Math.min(target, shown + 0.035);
      fill.style.transform = `scaleX(${shown})`;
      if (shown >= 1) ok(); else requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
  return { set: (v) => { target = v; }, done };
}

/** index.html owns the recovery panel so that it also works when this bundle does not load */
const recovery = window as unknown as { __bfFail?: () => void; __bfOk?: () => void };

async function boot(): Promise<void> {
  let broken = false;
  const failed = (name: string, e: unknown): void => { console.error(`[ball-forge] boot ${name} failed`, e); };
  const step = (name: string, f: () => void): void => { try { f(); } catch (e) { broken = true; failed(name, e); } };
  try {
    const bar = loadingBar();
    bar.set(0.3);
    // an SDK that never answers must not hold the game
    try { await Promise.race([platform.init().then(recoverFromCloud), new Promise<void>((ok) => setTimeout(ok, 5000))]); } catch (e) { failed('platform', e); }
    holdWrites = false;
    platform.loadingStart();
    bar.set(0.7);
    step('resize', resize);
    step('sound', () => { setMuted(save.muted); setVolume(save.sfxVol / 100); });
    step('language', () => { save.lang = detectLang(location.search, save.lang, navigator.language); applyLanguage(save.lang); });
    step('match', () => reset(demoMatch()));
    step('render', render);
    bar.set(1);
    await bar.done;
  } catch (e) {
    broken = true;
    failed('loading', e);
  } finally {
    document.getElementById('load')?.remove();
    if (broken) recovery.__bfFail?.();
    else recovery.__bfOk?.();
  }
  platform.loadingStop();
  if (!MANUAL) requestAnimationFrame(frame);
  // after the first frame, in slices: the report never delays the start
  setTimeout(() => void offlineCheck(), 0);
  // never awaited: the built-in ghosts cover a slow or missing server
  void ghosts.refresh();

  (window as unknown as Record<string, unknown>)[TEST_HOOK] = {
    gameId: GAME_ID,
    get screen() { return app.intro ? 'intro' : screen; },
    get sounds() { return { ...cued }; },
    get horde() {
      const h = horde.run;
      return h ? { phase: h.phase, kills: h.kills, wave: h.wave, alive: h.alive, spawned: h.spawned, cap: h.cap, hp: h.hp, sec: runSeconds(h), tick: h.tick, purse: h.purse, upgradeCost: upgradeCost(h), techCost: techCost(h), tiers: [...h.tiers], techs: h.techs, card: !!horde.card, pick: horde.pick, endless: h.endless } : { phase: null, pick: horde.pick, card: false };
    },
    // load test, only with ?test=1: an unhurtable ball and the arena filled to its cap
    ...(/[?&]test=1(&|$)/.test(location.search) ? {
      hordeLoad: () => { horde.invincible = true; if (horde.run) { horde.run.invincible = horde.run.endless = true; while (spawnFoe(horde.run)) { /* to the cap */ } } },
      hordeGrant: (coins: number) => { if (horde.run) horde.run.purse += coins; },
      hordeTimings: () => { const t = horde.timings; horde.timings = []; return t ?? []; },
    } : {}),
    get cup() { return { ...app.cupView, round: app.cupRound }; },
    get modal() { return app.modal?.kind ?? null; },
    get save() { return structuredClone(save); },
    get forge() { return { slot: app.slot, pick: app.pick, scroll: app.scroll, scrollMax: app.scrollMax }; },
    get match() {
      const m = app.match;
      return { phase: m.phase, winner: m.winner, wins: [...m.wins], round: m.round, presetIndex: m.presetIndex, roundLog: m.roundLog.map((e) => ({ ...e })), roundsToWin: m.roundsToWin, dashUsed: m.dashUsed, tick: m.sim.tick, hp: [m.sim.balls[0].hp, m.sim.balls[1].hp], hash: hashSim(m.sim) };
    },
    get view() { return { ...view }; },
    get daily() {
      const date = dateKey(Date.now());
      return { date, nickname: dailyGhost(date).nickname, cleared: dailyCleared(save, date), playing: app.dailyDate };
    },
    get checkin() { return nextReturnTeaser(save, Date.now()); },
    /** the player's ability bar: real cooldown 0..1, pop 0..1, the cell on screen and the last part that went off */
    get abilities() {
      const s = app.match.sim;
      const cells = abilityCells(battleLayout(view).player);
      return { last: fx.lastProc[0], player: ABILITY_SLOTS.map((slot, i) => ({ slot, part: s.loadouts[0][slot], cd01: cooldown01(s, 0, slot), pop: fx.pops[0][slot] / POP_SEC, rect: cells[i] })) };
    },
    get pvp() { return { foe: app.foe?.nickname ?? null, target: app.modal?.kind === 'roulette' ? app.modal.reel[app.modal.reel.length - 1].nickname : null, locked: app.modal?.kind === 'roulette' && app.modal.lock >= 0, nickname: ghosts.nickname, net: ghosts.status, pool: ghosts.pool().length }; },
    get widgets() { return ui.widgets.map((w) => ({ id: w.id, layer: w.layer, enabled: !!w.tap, ...w.rect })); },
    launch: (angle: number) => launch(app.match, angle),
    // `settled`: the offline check is over, so nothing asynchronous is left to change the scene
    ...(MANUAL ? { stepExact, settled: () => !holdLastSeen } : {}),
  };
}

void boot();
