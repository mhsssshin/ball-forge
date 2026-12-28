import { DT, GAME_ID, TEST_HOOK } from './config';
import { play, setMuted, unlockAudio, type Sound } from './game/audio/sfx';
import { drawBackdrop } from './game/render/arena';
import { Fx, outlined } from './game/render/fx';
import { CARD_GAP, CARD_H, battleLayout, computeView, forgeLayout, type View } from './game/render/layout';
import { drawScene } from './game/render/scene';
import { circle, ink, poly } from './game/render/shapes';
import { drawBattleHud, drawForge, drawModal, idsFor, type App, type Modal } from './game/render/screens';
import { Ui } from './game/render/ui';
import { categoryOf, champion, partDef } from './game/sim/data';
import { AIM_TICKS, createMatch, launch, stepMatch } from './game/sim/match';
import { applyMatchResult, claimOffline, computeOffline, equip, openBox, playerLoadout, slotFor, unequip, upgrade } from './game/sim/meta';
import { ARENA, hashSim } from './game/sim/physics';
import type { MatchState, PartId, SimEvent, SlotId } from './game/sim/types';
import { platform } from './platform/crazygames';
import { loadSave, writeSave } from './platform/storage';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;
let view: View = computeView(innerWidth, innerHeight);
let dpr = 1;

function resize(): void {
  dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  view = computeView(w, h);
}

const save = loadSave(Date.now());
const fx = new Fx();
const ui = new Ui();
let screen: 'battle' | 'forge' = 'battle';
let aim: number | null = null;
let endTimer = -1;
let settled = false;
let resultModal: Modal | null = null;
let banner = { text: '', t: 0 };
let clock = 0;
let matchSeed = (save.seed + save.wins * 31 + save.losses * 17) >>> 0;
let paused = false;
const aiming = { on: false };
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

const persist = (): void => { save.lastSeen = Date.now(); writeSave(save); };

function newMatch(): MatchState {
  matchSeed = (Math.imul(matchSeed, 1664525) + 1013904223) >>> 0;
  return createMatch(playerLoadout(save), champion(save.stage).loadout, matchSeed, save.quick ? 1 : 3);
}

/** the attract fight shown behind the FIGHT! button */
function demoMatch(): MatchState {
  const m = createMatch(playerLoadout(save), champion(save.stage).loadout, matchSeed++);
  launch(m, -Math.PI / 2);
  return m;
}

function reset(m: MatchState): void {
  app.match = m;
  fx.reset();
  aim = null;
  endTimer = -1;
  settled = false;
  resultModal = null;
  banner = { text: '', t: 0 };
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
  restart() {
    screen = 'battle';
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
    if (app.intro) reset(demoMatch()); else app.restart();
  },
  toggleMode() {
    save.quick = !save.quick;
    persist();
    if (!app.intro) app.restart();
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
    banner = { text: `${partDef(id).ko} 장착!`, t: 1.6 };
  },
  claimOffline(double) {
    const m = app.modal;
    if (m?.kind !== 'offline') return;
    const give = (x2: boolean): void => {
      claimOffline(save, m.report, Date.now(), x2);
      persist();
      app.modal = null;
      play('box');
    };
    if (!double) return give(false);
    app.modal = null;
    void platform.rewarded(() => { paused = true; setMuted(true); }).then((ok) => { paused = false; setMuted(save.muted); give(ok); });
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

function offlineCheck(): void {
  const report = computeOffline(save, Date.now());
  if (report) app.modal = { kind: 'offline', report };
  else persist();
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
    if (e.type === 'roundEnd' && m.phase === 'roundEnd') banner = { text: e.team === 0 ? '라운드 승리!' : '라운드 패배', t: 1 };
    if (e.type === 'matchEnd' && !settled) {
      settled = true;
      const won = e.team === 0;
      const r = applyMatchResult(save, save.stage, won, m.sparks);
      persist();
      resultModal = { kind: 'result', won, coins: r.coins, unlocked: r.unlockedStage, doubled: false };
      endTimer = 0.6;
      platform.gameplayStop();
      if (won) { platform.happytime(); play('win'); } else play('lose');
    }
  }
}

function tick(): void {
  if (screen !== 'battle' || (app.modal && !app.intro) || paused) return;
  const m = app.match;
  if (fx.hitstop > 0) { fx.hitstop--; return; }
  // a drag still held when the countdown ends launches along the drag, not automatically
  if (aiming.on && aim !== null && m.phase === 'aim' && m.phaseTicks >= AIM_TICKS - 1 && launch(m, aim)) onEvents(m.sim.events.splice(0), app.intro);
  stepMatch(m);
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
  const left = (AIM_TICKS - m.phaseTicks) / 60;
  outlined(c, String(Math.max(1, Math.ceil(left))), a.x + a.w / 2, a.y + a.h * 0.46, 56 * (1 + (left % 1) * 0.25), '#ffd23f');
  outlined(c, '드래그해서 조준 · 떼면 발사', a.x + a.w / 2, a.y + a.h * 0.59, 15, '#fff', a.w - 20);
}

function render(): void {
  const c = ctx;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.fillStyle = '#110c1c';
  c.fillRect(0, 0, canvas.width, canvas.height);
  c.setTransform(dpr * view.scale, 0, 0, dpr * view.scale, dpr * view.ox, dpr * view.oy);
  c.save();
  c.beginPath(); c.rect(0, 0, view.W, view.H); c.clip();
  drawBackdrop(c, view.W, view.H, clock);
  ui.begin();
  if (screen === 'forge') drawForge(c, view, ui, app, clock);
  else {
    const a = battleLayout(view).arena;
    drawScene(c, app.match.sim, fx, a, clock);
    drawBattleHud(c, view, ui, app);
    if (app.intro) {
      outlined(c, 'BALL FORGE', a.x + a.w / 2, a.y + a.h * 0.14, a.w * 0.12, '#ffd23f', a.w - 16);
      const pulse = 1 + Math.sin(clock * 6) * 0.04;
      const w = a.w * 0.62 * pulse, h = 74 * pulse;
      ui.button(c, 'fight', { x: a.x + (a.w - w) / 2, y: a.y + a.h * 0.62, w, h }, 'FIGHT!', () => app.fight(), { size: 34, fill: '#e2452f' });
    } else if (app.match.phase === 'aim' && !app.modal) drawAim(c);
    if (banner.t > 0) outlined(c, banner.text, a.x + a.w / 2, a.y + a.h * 0.28, 30, '#ffd23f', a.w - 16);
  }
  drawModal(c, view, ui, app, clock);
  c.restore();
}

let lastTime = 0;
let acc = 0;
let sinceSave = 0;

function frame(now: number): void {
  const dt = Math.min(0.1, lastTime ? (now - lastTime) / 1000 : DT);
  lastTime = now;
  clock += dt;
  acc += dt;
  for (let n = 0; acc >= DT && n < 6; n++) { tick(); acc -= DT; }
  if (acc > DT) acc = 0;
  if (fx.hitstop <= 0) fx.update(dt);
  banner.t = Math.max(0, banner.t - dt);
  if (endTimer >= 0 && screen === 'battle') {
    endTimer -= dt;
    if (endTimer < 0 && resultModal) {
      app.modal = resultModal;
      void platform.midgame(() => { paused = true; setMuted(true); }).then(() => { paused = false; setMuted(save.muted); });
    }
  }
  sinceSave += dt;
  // an unclaimed offline report keeps the old timestamp
  if (sinceSave > 20 && app.modal?.kind !== 'offline') { sinceSave = 0; persist(); }
  render();
  requestAnimationFrame(frame);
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
  if (ui.hit(p.x, p.y)) return;
  if (screen !== 'battle' || app.intro || app.modal || app.match.phase !== 'aim') return;
  const a = battleLayout(view).arena;
  if (p.x < a.x || p.x > a.x + a.w || p.y < a.y || p.y > a.y + a.h) return;
  aiming.on = true;
  canvas.setPointerCapture(e.pointerId);
  aimAt(p.x, p.y);
});
canvas.addEventListener('pointermove', (e) => {
  if (drag.on) {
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
canvas.addEventListener('pointercancel', () => { aiming.on = false; drag.on = false; });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

window.addEventListener('keydown', (e) => {
  if (e.code !== 'Space' && e.code !== 'Enter') return;
  e.preventDefault();
  if (e.repeat) return;
  unlockAudio();
  if (app.intro && !app.modal) app.fight();
  else if (app.modal?.kind === 'result') app.restart();
  else if (screen === 'battle' && !app.modal && app.match.phase === 'aim' && launch(app.match, aim ?? -Math.PI / 2)) onEvents(app.match.sim.events.splice(0), false);
});

window.addEventListener('resize', resize);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { if (app.modal?.kind !== 'offline') persist(); }
  else if (!app.modal) offlineCheck();
});
window.addEventListener('pagehide', () => { if (app.modal?.kind !== 'offline') persist(); });

/** continuous bar: eases toward the real progress and never jumps */
function loadingBar(): { set(v: number): void; done: Promise<void> } {
  const fill = document.getElementById('fill')!;
  let target = 0, shown = 0;
  const done = new Promise<void>((ok) => {
    const step = (): void => {
      shown = Math.min(target, shown + 0.035);
      fill.style.transform = `scaleX(${shown})`;
      if (shown >= 1) ok(); else requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
  return { set: (v) => { target = v; }, done };
}

async function boot(): Promise<void> {
  const bar = loadingBar();
  bar.set(0.3);
  await platform.init();
  platform.loadingStart();
  bar.set(0.7);
  resize();
  setMuted(save.muted);
  reset(demoMatch());
  offlineCheck();
  render();
  bar.set(1);
  await bar.done;
  document.getElementById('load')?.remove();
  platform.loadingStop();
  requestAnimationFrame(frame);

  (window as unknown as Record<string, unknown>)[TEST_HOOK] = {
    gameId: GAME_ID,
    get screen() { return app.intro ? 'intro' : screen; },
    get modal() { return app.modal?.kind ?? null; },
    get save() { return structuredClone(save); },
    get forge() { return { slot: app.slot, pick: app.pick, scroll: app.scroll, scrollMax: app.scrollMax }; },
    get match() {
      const m = app.match;
      return { phase: m.phase, winner: m.winner, wins: [...m.wins], tick: m.sim.tick, hp: [m.sim.balls[0].hp, m.sim.balls[1].hp], hash: hashSim(m.sim) };
    },
    get view() { return { ...view }; },
    get widgets() { return ui.widgets.map((w) => ({ id: w.id, layer: w.layer, enabled: !!w.tap, ...w.rect })); },
    launch: (angle: number) => launch(app.match, angle),
  };
}

void boot();
