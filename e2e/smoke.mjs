// Browser smoke test of the production build: node e2e/smoke.mjs (after npm run build)
// Plays the first-minute flow by real pointer input at four viewport sizes and fails on any overlap,
// clipped widget or console error. Screenshots go to e2e/out/.
// It also fails on Korean anywhere on the page or canvas, and on canvas lettering that is too small
// or squeezed sideways.
// The first pass switches online ghosts on; Supabase is always intercepted, tests must never write to the
// live table. The daily pass runs the game as shipped and fails on any request to another host.
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import { preview } from 'vite';

const sizes = [[390, 844, true], [844, 390, true], [907, 510, false], [1280, 720, false], [370, 208, false]];
// `node e2e/smoke.mjs 390x844` checks one size, on a port of its own so that sizes can run side by side
// a second argument, `main`, `daily`, `cup` or `horde`, runs only that pass (`all` as the size keeps every size)
const only = process.argv[2] === 'all' ? undefined : process.argv[2];
const pass = process.argv[3];
if (pass && !['main', 'daily', 'cup', 'horde'].includes(pass)) throw new Error(`unknown pass ${pass}`);
const picked = sizes.filter(([w, h]) => !only || only === `${w}x${h}`);
if (!picked.length) throw new Error(`unknown size ${only}`);
const PORT = only ? 4330 + sizes.indexOf(picked[0]) + (pass === 'daily' ? 10 : pass === 'cup' ? 20 : pass === 'horde' ? 50 : 0) : 4317;
const server = await preview({ preview: { port: PORT, strictPort: true }, logLevel: 'error' });
const browser = await chromium.launch();
mkdirSync('e2e/out', { recursive: true });
const failures = [];
const summary = [];

const HANGUL = /[\u1100-\u11ff\u3130-\u318f\uac00-\ud7a3]/;
/** typed into the nickname form by this test: a player's own name may be in any language */
const TYPED = '대장 냥이';
/** smallest lettering in virtual px (FONT.label), and how far a line may be squeezed to fit */
const MIN_TEXT = 12;
const MIN_FIT = 0.85;

/** records every string drawn on the canvas with its size in css px and how much it was squeezed */
const watchCanvas = () => {
  window.__texts = {};
  const draw = CanvasRenderingContext2D.prototype.fillText;
  CanvasRenderingContext2D.prototype.fillText = function (text, x, y, maxWidth) {
    const size = Number(/([\d.]+)px/.exec(this.font)[1]);
    const css = (size * Math.hypot(this.getTransform().a, this.getTransform().b)) / Math.min(2, window.devicePixelRatio || 1);
    const fit = maxWidth === undefined ? 1 : Math.min(1, maxWidth / this.measureText(text).width);
    const seen = (window.__texts[text] ??= { css, fit });
    seen.css = Math.min(seen.css, css);
    seen.fit = Math.min(seen.fit, fit);
    return maxWidth === undefined ? draw.call(this, text, x, y) : draw.call(this, text, x, y, maxWidth);
  };
};

/** checks what was drawn so far on this page and returns the smallest lettering in virtual px */
async function checkText(page, tag) {
  const { texts, scale, dom } = await page.evaluate(() => ({
    texts: window.__texts,
    scale: window.__bf.view.scale,
    dom: [document.title, document.body.textContent, ...[...document.querySelectorAll('[placeholder], [aria-label]')].map((e) => `${e.getAttribute('placeholder') ?? ''} ${e.getAttribute('aria-label') ?? ''}`)].join(' '),
  }));
  if (HANGUL.test(dom)) failures.push(`${tag}: Korean in the page ${dom}`);
  if (!Object.keys(texts).length) failures.push(`${tag}: no canvas text recorded`);
  let smallest = Infinity;
  for (const [text, t] of Object.entries(texts)) {
    if (HANGUL.test(text.replaceAll(TYPED, ''))) failures.push(`${tag}: Korean on the canvas "${text}"`);
    // the single initial on a tier badge is art, sized to the badge
    if (text.length < 2) continue;
    const size = t.css / scale;
    smallest = Math.min(smallest, size);
    if (size < MIN_TEXT - 0.05) failures.push(`${tag}: "${text}" is ${size.toFixed(1)}px`);
    if (t.fit < MIN_FIT) failures.push(`${tag}: "${text}" squeezed to ${Math.round(t.fit * 100)}%`);
  }
  return smallest;
}

/** nothing on the top layer may be clipped or overlap, and result text keeps 4 px off the chip and the buttons */
async function checkLayout(page, tag) {
  const { widgets, view } = await page.evaluate(() => ({ widgets: window.__bf.widgets, view: window.__bf.view }));
  const top = Math.max(...widgets.map((x) => x.layer));
  const live = widgets.filter((x) => x.layer === top && x.w > 0);
  for (let i = 0; i < live.length; i++) {
    const a = live[i];
    if (a.x < -0.5 || a.y < -0.5 || a.x + a.w > view.W + 0.5 || a.y + a.h > view.H + 0.5) failures.push(`${tag}: ${a.id} clipped`);
    // FIGHT! sits on the arena by design, on its own layer
    for (let k = i + 1; k < live.length; k++) {
      const b = live[k];
      if (a.x < b.x + b.w - 0.5 && b.x < a.x + a.w - 0.5 && a.y < b.y + b.h - 0.5 && b.y < a.y + a.h - 0.5) failures.push(`${tag}: ${a.id} overlaps ${b.id}`);
    }
  }
  const chip = live.find((x) => x.id === 'milestone');
  if (!chip || !top) return;
  for (const r of live.filter((x) => x.id.startsWith('result-') && x.y < chip.y)) if (chip.y - (r.y + r.h) < 4) failures.push(`${tag}: ${r.id} is ${(chip.y - r.y - r.h).toFixed(1)}px from the chip`);
  for (const b of live.filter((x) => x.enabled && x.y > chip.y)) if (b.y - (chip.y + chip.h) < 4) failures.push(`${tag}: chip is ${(b.y - chip.y - chip.h).toFixed(1)}px from ${b.id}`);
}

for (const [w, h, touch] of pass && pass !== 'main' ? [] : picked) {
  const tag = `${w}x${h}`;
  // the language follows the browser: this pass expects the English screens
  const context = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, locale: 'en-US' });
  const uploads = [];
  await context.route('https://*.supabase.co/**', (route) => {
    const req = route.request();
    if (req.method() === 'POST') uploads.push(JSON.parse(req.postData()));
    const row = { player_id: '99999999-9999-4999-8999-999999999999', nickname: 'OnlineRival', build_json: { base: 'iron', weapon1: 'axe', weapon2: 'turret', aura: 'shield' }, rating: 1000, wins: 2, losses: 2, tier: 'bronze' };
    return route.fulfill({ status: req.method() === 'POST' ? 201 : 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, contentType: 'application/json', body: req.method() === 'GET' ? JSON.stringify([row]) : '' });
  });
  await context.addInitScript(watchCanvas);
  const page = await context.newPage();
  page.on('pageerror', (e) => failures.push(`${tag} pageerror ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') failures.push(`${tag} console ${m.text()}`); });
  await page.goto(`http://localhost:${PORT}/?ghostsRemote=1`);
  await page.waitForFunction(() => window.__bf && window.__bf.widgets.length > 0);
  let smallest = Infinity;
  const lettering = async (name) => { smallest = Math.min(smallest, await checkText(page, `${tag} ${name}`)); };

  const check = async (name) => {
    await page.waitForTimeout(150);
    await checkLayout(page, `${tag} ${name}`);
    await page.screenshot({ path: `e2e/out/${tag}-${name}.png` });
  };
  /** blocks that must be registered, or the overlap check above would not see them */
  const expectWidgets = async (name, ids) => {
    const have = await page.evaluate(() => window.__bf.widgets.map((x) => x.id));
    for (const id of ids) if (!have.includes(id)) failures.push(`${tag} ${name}: ${id} not registered`);
  };
  const point = async (vx, vy) => page.evaluate(([x, y]) => { const v = window.__bf.view; return [v.ox + x * v.scale, v.oy + y * v.scale]; }, [vx, vy]);
  const tap = async (id) => {
    await page.waitForFunction((i) => window.__bf.widgets.some((x) => x.id === i && x.enabled && x.layer === Math.max(...window.__bf.widgets.map((w) => w.layer))), id, { timeout: 5000 });
    const r = await page.evaluate((i) => window.__bf.widgets.find((x) => x.id === i), id);
    const [x, y] = await point(r.x + r.w / 2, r.y + r.h / 2);
    if (touch) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y);
  };
  const dragAim = async () => {
    const a = await page.evaluate(() => window.__bf.widgets.find((x) => x.id === 'arena'));
    const [x0, y0] = await point(a.x + a.w * 0.5, a.y + a.h * 0.7);
    const [x1, y1] = await point(a.x + a.w * 0.55, a.y + a.h * 0.2);
    await page.mouse.move(x0, y0);
    await page.mouse.down();
    await page.mouse.move(x1, y1, { steps: 4 });
    await page.mouse.up();
  };

  // the ability cells lie inside the player panel, apart from each other
  const checkAbilities = async (name) => {
    const { cells, panel } = await page.evaluate(() => ({ cells: window.__bf.abilities.player.map((a) => a.rect), panel: window.__bf.widgets.find((x) => x.id === 'player') }));
    cells.forEach((c, i) => {
      if (c.x < panel.x || c.y < panel.y || c.x + c.w > panel.x + panel.w + 0.5 || c.y + c.h > panel.y + panel.h + 0.5) failures.push(`${tag} ${name}: ability ${i} leaves the panel`);
      for (const d of cells.slice(i + 1)) if (c.x < d.x + d.w - 0.5 && d.x < c.x + c.w - 0.5 && c.y < d.y + d.h - 0.5 && d.y < c.y + c.h - 0.5) failures.push(`${tag} ${name}: ability ${i} overlaps another`);
    });
  };

  // the dash button: centre tap even while greyed out, and its state
  const dashState = () => page.evaluate(() => ({ used: window.__bf.match.dashUsed, on: window.__bf.widgets.find((x) => x.id === 'dash').enabled }));
  const pressDash = async () => {
    const r = await page.evaluate(() => window.__bf.widgets.find((x) => x.id === 'dash'));
    const [x, y] = await point(r.x + r.w / 2, r.y + r.h / 2);
    if (touch) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y);
  };
  const useDashOnce = async (name) => {
    await page.waitForFunction(() => window.__bf.widgets.some((x) => x.id === 'dash' && x.enabled), null, { timeout: 8000 });
    await tap('dash');
    // widgets are rebuilt once per drawn frame: wait for the one after the tap
    await page.waitForFunction(() => !window.__bf.widgets.find((x) => x.id === 'dash').enabled, null, { timeout: 2000 }).catch(() => {});
    const used = await dashState();
    if (!used.used || used.on) failures.push(`${tag} ${name}: dash not spent ${JSON.stringify(used)}`);
    await pressDash();
    await page.waitForTimeout(150);
    if ((await dashState()).on) failures.push(`${tag} ${name}: dash usable twice`);
  };

  await check('1-intro');
  await expectWidgets('1-intro', ['rank-badge', 'fight', 'mode-daily', 'mode-checkin', 'mode-milestone', 'mode-cup', 'gear']);
  const extra = await page.evaluate(() => window.__bf.widgets.filter((x) => ['tier', 'daily', 'daily-card', 'gear-home', 'notice', 'milestone'].includes(x.id)).map((x) => x.id));
  if (extra.length) failures.push(`${tag} the intro still shows ${extra}`);
  // the season dialog of the rank line, and the upload notice inside the settings
  await tap('rank-badge');
  await check('1-season');
  await expectWidgets('1-season', ['season-info', 'season-close']);
  await tap('season-close');
  await tap('gear');
  await check('1-settings');
  await expectWidgets('1-settings', ['notice', 'settings-close']);
  await tap('settings-close');
  // the check-in: one tap pays day 1, a second tap on the same chip pays nothing
  await tap('mode-checkin');
  const card = await page.evaluate(() => window.__bf.widgets.find((x) => x.id === 'mode-checkin'));
  const [cardX, cardY] = await point(card.x + card.w / 2, card.y + card.h / 2);
  await check('1a-claiming');
  if (touch) await page.touchscreen.tap(cardX, cardY); else await page.mouse.click(cardX, cardY);
  await page.waitForTimeout(1700);
  await check('1b-claimed');
  const paid = await page.evaluate(() => ({ coins: window.__bf.save.coins, checkin: window.__bf.save.checkin, claimed: window.__bf.checkin.claimed, screen: window.__bf.screen }));
  if (paid.coins !== 25 || paid.checkin.streak !== 1 || !paid.claimed || paid.screen !== 'intro') failures.push(`${tag} check-in wrong ${JSON.stringify(paid)}`);
  if (!(await page.evaluate(() => window.__bf.widgets.some((x) => x.id === 'mode-daily' && x.enabled)))) failures.push(`${tag} no daily chip on the intro`);
  if ((await dashState()).on) failures.push(`${tag} dash usable on the intro`);
  const t0 = Date.now();
  await tap('fight');
  // the first opponent is weaker: 55 of the usual 79 hp (read while aiming; the attract fight behind FIGHT! is already hurt)
  const foeHp = await page.evaluate(() => window.__bf.match.hp[1]);
  if (foeHp !== 55) failures.push(`${tag} first opponent has ${foeHp} hp`);
  await check('2-aim');
  await dragAim();
  const phase = await page.evaluate(() => window.__bf.match.phase);
  if (phase !== 'clash') failures.push(`${tag} drag did not launch (${phase})`);
  await useDashOnce('first fight');
  // the starter weapons must report going off, and a gauge must be seen part way
  const seen = await page.evaluate(() => new Promise((ok) => {
    const out = { last: null, popped: false, partial: false };
    const t = setInterval(() => {
      const a = window.__bf.abilities;
      out.last ??= a.last;
      out.popped ||= a.player.some((p) => p.pop > 0);
      out.partial ||= a.player.some((p) => p.cd01 > 0 && p.cd01 < 1);
    }, 30);
    setTimeout(() => { clearInterval(t); ok(out); }, 1800);
  }));
  if (!seen.last || !seen.popped || !seen.partial) failures.push(`${tag} ability bar not alive ${JSON.stringify(seen)}`);
  await checkAbilities('3-clash');
  await page.screenshot({ path: `e2e/out/${tag}-3-clash.png` });
  await page.waitForFunction(() => window.__bf.modal === 'result', null, { timeout: 45000 });
  const firstSec = (Date.now() - t0) / 1000;
  const won = await page.evaluate(() => window.__bf.save.wins);
  if (won !== 1) failures.push(`${tag} first fight was not won`);
  await check('4-result');
  await expectWidgets('4-result', ['result-reward', 'result-note', 'milestone']);
  await tap('result-box');
  await page.waitForFunction(() => window.__bf.modal === 'box');
  const boxSec = (Date.now() - t0) / 1000;
  if (boxSec > 30) failures.push(`${tag} first box opened after ${boxSec}s`);
  await check('5-box');
  await tap('equip-fight');
  const wall = await page.evaluate(() => window.__bf.save.wall);
  if (wall !== 'shards') failures.push(`${tag} shards not equipped (${wall})`);
  // no input: the 3 s countdown must launch by itself
  await page.waitForFunction(() => window.__bf.match.phase === 'clash', null, { timeout: 5000 });
  // the campaign is best of five by default once the first fight is won
  if ((await page.evaluate(() => window.__bf.match.roundsToWin)) !== 3) failures.push(`${tag} campaign is not best of five`);
  if (touch) await useDashOnce('round 1');
  else {
    await page.keyboard.press('d');
    if (!(await dashState()).used) failures.push(`${tag} D key did not dash`);
  }
  await page.screenshot({ path: `e2e/out/${tag}-6-dash.png` });
  // the next round charges it again
  await page.waitForFunction(() => window.__bf.match.round === 2 && window.__bf.match.phase === 'clash', null, { timeout: 60000 });
  if ((await dashState()).used) failures.push(`${tag} dash not recharged in round 2`);
  await useDashOnce('round 2');
  await check('6-round2');
  await page.waitForFunction(() => window.__bf.modal === 'result', null, { timeout: 240000 });
  await check('6b-result');
  await expectWidgets('6b-result', ['round-strip']);
  const t1 = Date.now();
  await tap('retry');
  await page.waitForFunction(() => window.__bf.match.phase === 'aim' && !window.__bf.modal);
  const retry = (Date.now() - t1) / 1000;
  if (retry > 2) failures.push(`${tag} retry took ${retry}s`);
  await tap('forge');
  await check('7-forge');
  await expectWidgets('7-forge', ['title', 'profile', 'preview', 'wallet', 'info', 'box', 'pvp', 'back']);
  const widgetIds = await page.evaluate(() => window.__bf.widgets.map((x) => x.id));
  for (const s of ['base', 'wall', 'aura', 'weapon1', 'weapon2']) if (!widgetIds.includes(`slot-${s}`)) failures.push(`${tag} slot ${s} missing`);
  const save = () => page.evaluate(() => window.__bf.save);
  const forge = () => page.evaluate(() => window.__bf.forge);
  // wheel the list until the card is fully tappable, then tap it
  const tapPart = async (id) => {
    for (let i = 0; i < 40; i++) {
      await page.waitForTimeout(60);
      const w = await page.evaluate(() => window.__bf.widgets.filter((x) => x.id.startsWith('part-')));
      const hit = w.find((x) => x.id === `part-${id}`);
      if (hit && hit.h >= 60) return tap(`part-${id}`);
      const [x, y] = await point(w[0].x + 20, w[Math.floor(w.length / 2)].y + 20);
      await page.mouse.move(x, y);
      const last = w.at(-1).id;
      await page.mouse.wheel(0, i < 20 ? 60 : -60);
      void last;
    }
    failures.push(`${tag} could not reach part ${id}`);
  };
  await tap('slot-base');
  await tapPart('glass');
  if ((await save()).base !== 'glass') failures.push(`${tag} base not equipped`);
  await tap('slot-weapon2');
  await tapPart('turret');
  let now = await save();
  if (now.weapon2 !== 'turret' || now.weapon1 !== 'blade') failures.push(`${tag} weapon2 equip wrong ${now.weapon1}/${now.weapon2}`);
  await tapPart('blade');
  now = await save();
  if (now.weapon2 !== 'blade' || now.weapon1 !== 'blade') failures.push(`${tag} duplicate weapon not allowed`);
  await tapPart('blade');
  if ((await save()).weapon2 !== null) failures.push(`${tag} weapon2 not removed`);
  await tapPart('turret');
  // drag scroll: the list moves and the drag is not read as a tap
  const before2 = await forge();
  const cards = await page.evaluate(() => window.__bf.widgets.filter((x) => x.id.startsWith('part-') && x.h > 20));
  const [gx, gy] = await point(cards[0].x + cards[0].w / 2, cards.at(-1).y + 10);
  await page.mouse.move(gx, gy);
  await page.mouse.down();
  await page.mouse.move(gx, gy + (before2.scroll > 20 ? 60 : -60) * (await page.evaluate(() => window.__bf.view.scale)), { steps: 6 });
  await page.mouse.up();
  await page.waitForTimeout(100);
  if (before2.scrollMax > 0 && (await forge()).scroll === before2.scroll) failures.push(`${tag} drag did not scroll`);
  if ((await save()).weapon2 !== 'turret') failures.push(`${tag} drag was read as a tap`);
  await check('8-forge-weapons');
  await tap('tab-aura');
  await tapPart('shield');
  await tapPart('shield');
  if ((await save()).aura !== 'shield') failures.push(`${tag} body part toggle wrong`);
  await check('8-forge-body');
  await tap('tab-wall');
  // the last wall part is locked: it can be looked at, not equipped
  await tapPart('lasersweep');
  if ((await save()).wall !== 'shards' || (await forge()).pick !== 'lasersweep') failures.push(`${tag} locked part handling wrong`);
  await check('8-forge-wall');
  // presets: a copy and a fresh one, then the dialog: send order and name
  await tap('preset-add');
  await check('8a-preset-new');
  await tap('preset-copy');
  await tap('preset-add');
  await tap('preset-fresh');
  await check('8b-presets');
  await expectWidgets('8b-presets', ['preset-0', 'preset-1', 'preset-2', 'preset-add', 'preset-edit']);
  await tap('preset-edit');
  await check('8c-preset-dialog');
  await tap('order-0');
  await tap('order-2');
  await tap('preset-rename');
  await lettering('preset name form');
  await page.fill('#preset-input', 'Frost rush');
  await page.keyboard.press('Enter');
  await tap('preset-close');
  now = await save();
  if (now.presets.length !== 3 || now.lineup.join() !== '2,1,0' || now.presets[2].name !== 'Frost rush') failures.push(`${tag} presets wrong ${JSON.stringify([now.presets, now.lineup])}`);
  await tap('back');
  await check('9-battle');
  await expectWidgets('9-battle', ['gear', 'round-2', 'round-1', 'round-0']);
  // the choice during the countdown takes effect at once
  await tap('round-0');
  if ((await page.evaluate(() => window.__bf.match.presetIndex)) !== 0) failures.push(`${tag} round choice not applied`);

  // settings: a volume step on the slider, mute and back, then close (the language switch is not
  // exercised here because this test forbids Korean on the canvas)
  await tap('gear');
  await check('9-settings');
  await expectWidgets('9-settings', ['lang-en', 'lang-ko', 'volume', 'mute', 'round-test', 'settings-close']);
  // the slider is a drag area, not a button: press its middle
  const slider = await page.evaluate(() => window.__bf.widgets.find((x) => x.id === 'volume'));
  const [sx, sy] = await point(slider.x + slider.w / 2, slider.y + slider.h / 2);
  if (touch) await page.touchscreen.tap(sx, sy); else await page.mouse.click(sx, sy);
  await page.waitForTimeout(100);
  if ((await page.evaluate(() => window.__bf.save.sfxVol)) !== 50) failures.push(`${tag} volume slider did not set 50`);
  await tap('settings-close');

  // profile and nickname, from the workshop
  await tap('forge');
  await tap('profile');
  await check('9a-profile');
  await expectWidgets('9a-profile', ['notice']);
  const nick = () => page.evaluate(() => window.__bf.pvp.nickname);
  const first = await nick();
  await tap('nick-random');
  if ((await nick()) === first) failures.push(`${tag} random nickname did not change`);
  await tap('nick-edit');
  await lettering('nickname form');
  await page.screenshot({ path: `e2e/out/${tag}-9a-nick.png` });
  const form = await page.evaluate(() => {
    const r = document.querySelector('#nick form').getBoundingClientRect();
    return { top: r.top, left: r.left, right: innerWidth - r.right, bottom: innerHeight - r.bottom, note: document.getElementById('nick-note').getBoundingClientRect().height };
  });
  if (Object.values(form).some((n) => n < 0) || !form.note) failures.push(`${tag} nickname form clipped ${JSON.stringify(form)}`);
  await page.fill('#nick-input','대장 냥이');
  await page.keyboard.press('Enter');
  if ((await nick()) !== '대장 냥이') failures.push(`${tag} nickname not saved`);
  await tap('profile-close');

  // PvP: the reel spins, locks and starts by itself
  await tap('pvp');
  await page.waitForTimeout(500);
  await check('9b-reel');
  await expectWidgets('9b-reel', ['reel', 'notice']);
  await page.waitForFunction(() => window.__bf.pvp.locked, null, { timeout: 8000 });
  const target = await page.evaluate(() => window.__bf.pvp.target);
  await check('9c-lock');
  await page.waitForFunction(() => window.__bf.pvp.foe && !window.__bf.modal, null, { timeout: 4000 });
  const foe = await page.evaluate(() => window.__bf.pvp.foe);
  if (foe !== target) failures.push(`${tag} fought ${foe}, reel stopped on ${target}`);
  await page.waitForTimeout(3800);
  await check('9d-pvp');
  const locked = await page.evaluate(() => window.__bf.widgets.filter((x) => ['forge', 'pvp', 'prev', 'next', 'mode'].includes(x.id) && x.enabled).map((x) => x.id));
  if (locked.length) failures.push(`${tag} ${locked} usable during a ghost match`);
  // ghost matches are best of five although the campaign has a one-round test switch
  if ((await page.evaluate(() => window.__bf.match.roundsToWin)) !== 3) failures.push(`${tag} ghost match is not best of five`);
  await page.waitForFunction(() => window.__bf.modal === 'result', null, { timeout: 240000 });
  await check('9e-pvp-result');
  await expectWidgets('9e-pvp-result', ['round-strip', 'result-reward', 'result-rating', 'result-gauge', 'milestone']);
  const log = await page.evaluate(() => window.__bf.match.roundLog);
  if (log.length < 3 || log.some((e, i) => i > 1 && e.presetIndex === log[i - 1].presetIndex && e.presetIndex === log[i - 2].presetIndex)) failures.push(`${tag} round log wrong ${JSON.stringify(log)}`);
  const ranked = await page.evaluate(() => window.__bf.save.pvp);
  if (ranked.wins + ranked.losses !== 1 || ranked.rating === 1000) failures.push(`${tag} ranking not updated ${JSON.stringify(ranked)}`);
  // skip goes straight to the fight
  await tap('pvp-again');
  await tap('pvp-skip');
  await page.waitForFunction(() => window.__bf.pvp.foe && !window.__bf.modal, null, { timeout: 2000 });
  // one size plays the second best-of-three out; the others have seen enough and reload
  const full = w === sizes[0][0];
  if (full) {
    await page.waitForFunction(() => window.__bf.modal === 'result', null, { timeout: 240000 });
    await tap('retry');
    if (await page.evaluate(() => window.__bf.pvp.foe)) failures.push(`${tag} still in PvP after leaving`);
  }
  // usually 1.5 s after the last change; the 20 s autosave may restart that delay once
  const uploaded = () => { const u = uploads.at(-1); return u?.nickname === TYPED && u.wins + u.losses === (full ? 2 : 1) && !!u.build_json?.weapon1; };
  for (let i = 0; i < 50 && !uploaded(); i++) await page.waitForTimeout(100);
  const up = uploads.at(-1);
  if (!uploaded()) failures.push(`${tag} upload wrong ${JSON.stringify(up)}`);
  const season = await page.evaluate(() => window.__bf.save.season);
  if (!/^\d{4}-\d{2}$/.test(season.id) || season.peakRating < 1000) failures.push(`${tag} season not tracked ${JSON.stringify(season)}`);
  await lettering('first visit');
  if (!full) {
    await page.reload();
    await page.waitForFunction(() => window.__bf && window.__bf.widgets.length > 0);
  }

  // today's ghost from the HUD button: straight into a single round, no reel
  if (!full) await tap('fight');
  await tap('daily');
  const daily = await page.evaluate(() => ({ ...window.__bf.daily, foe: window.__bf.pvp.foe, modal: window.__bf.modal, rounds: window.__bf.match.roundsToWin }));
  if (daily.foe !== daily.nickname || daily.playing !== daily.date || daily.modal || daily.rounds !== 3) failures.push(`${tag} daily did not start ${JSON.stringify(daily)}`);
  await check('9f-daily');
  await lettering('daily');

  // offline report after five hours away
  await page.evaluate(() => {
    const k = 'ball_forge_save_v1';
    const s = JSON.parse(localStorage.getItem(k));
    s.lastSeen = Date.now() - 5 * 3600_000;
    // the page writes its own state on unload, so the edit is applied on the next load
    sessionStorage.setItem('old', JSON.stringify(s));
  });
  await context.addInitScript(() => {
    const old = sessionStorage.getItem('old');
    if (old) { localStorage.setItem('ball_forge_save_v1', old); sessionStorage.removeItem('old'); }
  });
  await page.reload();
  await page.waitForFunction(() => window.__bf && window.__bf.modal === 'offline', null, { timeout: 8000 });
  await check('10-offline');
  await lettering('offline report');
  const before = await page.evaluate(() => window.__bf.save);
  const report = before.pending;
  await page.reload();
  await page.waitForFunction(() => window.__bf && window.__bf.modal === 'offline', null, { timeout: 8000 });
  if (JSON.stringify((await page.evaluate(() => window.__bf.save.pending))) !== JSON.stringify(report)) failures.push(`${tag} report changed on reload`);
  await tap(touch ? 'claim' : 'claim-double');
  const after = await page.evaluate(() => window.__bf.save);
  const times = touch ? 1 : 2;
  if (after.coins - before.coins !== report.coins * times) failures.push(`${tag} offline claim paid ${after.coins - before.coins}, report ${report.coins}x${times}`);
  if (after.pending || after.pvp.wins !== before.pvp.wins + report.wins) failures.push(`${tag} report not applied`);
  summary.push(`${tag}: first win ${firstSec.toFixed(1)}s / box ${boxSec.toFixed(1)}s after FIGHT, retry ${retry.toFixed(2)}s, smallest lettering ${smallest.toFixed(1)}px`);
  await context.close();
}

// the daily challenge over two days on a fixed clock, with a build strong enough to win it
const day1 = Date.parse('2026-12-31T12:00:00+09:00');
const strong = { v: 2, base: 'iron', weapon1: 'scythe', weapon2: 'plasma', aura: 'resonance', wall: 'shards', owned: ['scythe', 'plasma', 'resonance', 'shards'], levels: { iron: 5, scythe: 5, plasma: 5, resonance: 5, shards: 5 }, onboarded: true, firstBox: true, wins: 5, unlocked: 5, stage: 5, seed: 7, quick: true, checkin: { date: '2026-12-30', streak: 2 }, winStreak: 2 };
for (const [w, h, touch] of pass && pass !== 'daily' ? [] : picked) {
  const tag = `daily ${w}x${h}`;
  const context = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, locale: 'en-US' });
  await context.route('https://*.supabase.co/**', (route) => route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, contentType: 'application/json', body: route.request().method() === 'GET' ? '[]' : '' }));
  context.on('request', (r) => { if (/^https?:/.test(r.url()) && new URL(r.url()).hostname !== 'localhost') failures.push(`${tag}: request to ${r.url()}`); });
  // added once: a reload keeps what the game wrote
  await context.addInitScript(([s, now]) => { if (!localStorage.getItem('ball_forge_save_v1')) localStorage.setItem('ball_forge_save_v1', JSON.stringify({ ...s, lastSeen: now })); }, [strong, day1]);
  await context.addInitScript(watchCanvas);
  const page = await context.newPage();
  page.on('pageerror', (e) => failures.push(`${tag} pageerror ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') failures.push(`${tag} console ${m.text()}`); });
  await page.clock.setFixedTime(day1);
  await page.goto(`http://localhost:${PORT}/`);
  await page.waitForFunction(() => window.__bf && window.__bf.widgets.length > 0);
  const tap = async (id) => {
    await page.waitForFunction((i) => window.__bf.widgets.some((x) => x.id === i && x.enabled), id, { timeout: 8000 });
    const [x, y] = await page.evaluate((i) => { const v = window.__bf.view, r = window.__bf.widgets.find((x) => x.id === i); return [v.ox + (r.x + r.w / 2) * v.scale, v.oy + (r.y + r.h / 2) * v.scale]; }, id);
    if (touch) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y);
  };
  const state = () => page.evaluate(() => ({ ...window.__bf.daily, coins: window.__bf.save.coins, scrap: window.__bf.save.scrap }));
  const finish = () => page.waitForFunction(() => window.__bf.modal === 'result', null, { timeout: 240000 });
  // day 3 in a row pays the milestone, and the card then announces day 4
  const claim = async (streak, coins, scrap) => {
    const a = await state();
    await tap('mode-checkin');
    const b = await state();
    const t = await page.evaluate(() => window.__bf.checkin);
    if (b.coins - a.coins !== coins || b.scrap - a.scrap !== scrap || t.today.streak !== streak || !t.claimed) failures.push(`${tag}: check-in day ${streak} wrong ${JSON.stringify([a, b, t])}`);
  };
  await page.screenshot({ path: `e2e/out/${w}x${h}-11-daily-intro.png` });
  await claim(3, 40, 5);
  await page.waitForTimeout(1800);
  await page.screenshot({ path: `e2e/out/${w}x${h}-11b-day3-claimed.png` });
  const before = await state();
  await tap('mode-daily');
  await finish();
  await page.waitForTimeout(150);
  await checkLayout(page, `${tag} daily result`);
  await page.screenshot({ path: `e2e/out/${w}x${h}-12-daily-result.png` });
  const won = await state();
  if (!won.cleared || won.coins - before.coins !== 60 || won.scrap - before.scrap !== 10) failures.push(`${tag}: reward wrong ${JSON.stringify([before, won])}`);
  await tap('daily-again');
  await finish();
  const again = await state();
  if (again.coins !== won.coins || again.scrap !== won.scrap) failures.push(`${tag}: paid twice ${JSON.stringify([won, again])}`);
  // a champion fight after two wins in a row: the third pays 20 on top, a loss ends the streak
  const streakBefore = await page.evaluate(() => window.__bf.save.winStreak);
  if (streakBefore !== 2) failures.push(`${tag}: the daily ghost changed the win streak to ${streakBefore}`);
  await tap('retry');
  await page.waitForFunction(() => !window.__bf.modal);
  await finish();
  await page.waitForTimeout(150);
  await checkLayout(page, `${tag} win streak`);
  await page.screenshot({ path: `e2e/out/${w}x${h}-12b-win-streak.png` });
  const champ = await page.evaluate(() => ({ won: window.__bf.match.winner === 0, streak: window.__bf.save.winStreak, coins: window.__bf.save.coins }));
  const gain = champ.coins - again.coins;
  if (champ.streak !== (champ.won ? 3 : 0) || gain !== (champ.won ? 135 + 20 : 15)) failures.push(`${tag}: win streak wrong ${JSON.stringify({ ...champ, gain })}`);
  await checkText(page, tag);
  await page.clock.setFixedTime(day1 + 86400_000);
  // a tab left open overnight: coming back leads to the home screen, where day 4 is waiting
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await page.waitForFunction(() => window.__bf.screen === 'intro', null, { timeout: 3000 }).catch(() => failures.push(`${tag}: not home on the new day`));
  // the night away also brings a defence report, which is collected first
  await page.waitForFunction(() => window.__bf.modal === 'offline', null, { timeout: 30000 });
  await tap('claim');
  await page.waitForFunction(() => !window.__bf.modal);
  await page.reload();
  await page.waitForFunction(() => window.__bf && window.__bf.widgets.length > 0);
  await claim(4, 45, 5);
  await page.waitForTimeout(1800);
  // the page being left saves with the new time, so there is no time away here (the report path is above)
  await page.waitForFunction(() => window.__bf.save.season.id === '2027-01', null, { timeout: 8000 }).catch(() => {});
  const season = await page.evaluate(() => window.__bf.save.season);
  if (season.id !== '2027-01' || season.last?.id !== '2026-12') failures.push(`${tag}: season did not roll ${JSON.stringify(season)}`);
  await page.screenshot({ path: `e2e/out/${w}x${h}-13-new-season.png` });
  const next = await state();
  if (next.cleared || next.date !== '2027-01-01' || next.nickname === again.nickname) failures.push(`${tag}: not reset the next day ${JSON.stringify(next)}`);
  // the profile now also shows last season's best
  await tap('forge');
  await tap('profile');
  await page.waitForTimeout(150);
  await page.screenshot({ path: `e2e/out/${w}x${h}-14-season-profile.png` });
  await checkText(page, `${tag} new season`);
  summary.push(`${tag}: ${before.date} ${before.nickname} won +60/+10 once, ${next.date} ${next.nickname}`);
  await context.close();
  // a lost best of five offers the second chance: the tallest campaign result
  const loser = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, locale: 'en-US' });
  await loser.addInitScript((s) => localStorage.setItem('ball_forge_save_v1', JSON.stringify({ ...s, lastSeen: Date.now() })), { v: 2, onboarded: true, firstBox: true, wins: 5, unlocked: 10, stage: 10, seed: 7 });
  await loser.addInitScript(watchCanvas);
  const lost = await loser.newPage();
  lost.on('pageerror', (e) => failures.push(`${tag} pageerror ${e.message}`));
  await lost.goto(`http://localhost:${PORT}/`);
  await lost.waitForFunction(() => window.__bf && window.__bf.widgets.some((x) => x.id === 'fight'));
  const [fx, fy] = await lost.evaluate(() => { const v = window.__bf.view, r = window.__bf.widgets.find((x) => x.id === 'fight'); return [v.ox + (r.x + r.w / 2) * v.scale, v.oy + (r.y + r.h / 2) * v.scale]; });
  if (touch) await lost.touchscreen.tap(fx, fy); else await lost.mouse.click(fx, fy);
  await lost.waitForFunction(() => window.__bf.modal === 'result', null, { timeout: 240000 });
  await lost.waitForTimeout(150);
  await checkLayout(lost, `${tag} loss`);
  if (!(await lost.evaluate(() => window.__bf.widgets.some((x) => x.id === 'second-chance')))) failures.push(`${tag}: no second chance after the loss`);
  await lost.screenshot({ path: `e2e/out/${w}x${h}-15-loss.png` });
  await checkText(lost, `${tag} loss`);
  await loser.close();
}

// the weekly cup: bracket, minimap, a round won, the final, the ceremony and a knockout, with no request outside
for (const [w, h, touch] of pass && pass !== 'cup' ? [] : picked) {
  const tag = `cup ${w}x${h}`;
  const open = async (save, lang = 'en') => {
    const context = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, locale: 'en-US' });
    context.on('request', (r) => { if (/^https?:/.test(r.url()) && new URL(r.url()).hostname !== 'localhost') failures.push(`${tag}: request to ${r.url()}`); });
    await context.addInitScript(([s, now]) => { if (!localStorage.getItem('ball_forge_save_v1')) localStorage.setItem('ball_forge_save_v1', JSON.stringify({ ...s, lastSeen: now })); }, [save, day1]);
    await context.addInitScript(watchCanvas);
    const page = await context.newPage();
    page.on('pageerror', (e) => failures.push(`${tag} pageerror ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') failures.push(`${tag} console ${m.text()}`); });
    await page.clock.setFixedTime(day1);
    await page.goto(`http://localhost:${PORT}/?lang=${lang}`);
    await page.waitForFunction(() => window.__bf && window.__bf.widgets.length > 0);
    const tap = async (id) => {
      // widgets are those of the last drawn frame: a tap that moved them needs one more frame first
      await page.waitForTimeout(100);
      await page.waitForFunction((i) => window.__bf.widgets.some((x) => x.id === i && x.enabled && x.layer === Math.max(...window.__bf.widgets.map((q) => q.layer))), id, { timeout: 8000 });
      const [x, y] = await page.evaluate((i) => { const v = window.__bf.view, r = window.__bf.widgets.find((x) => x.id === i); return [v.ox + (r.x + r.w / 2) * v.scale, v.oy + (r.y + r.h / 2) * v.scale]; }, id);
      if (touch) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y);
    };
    const shot = async (name, ids = []) => {
      await page.waitForTimeout(200);
      await checkLayout(page, `${tag} ${name}`);
      const have = await page.evaluate(() => window.__bf.widgets.map((x) => x.id));
      for (const id of ids) if (!have.includes(id)) failures.push(`${tag} ${name}: ${id} not registered`);
      await page.screenshot({ path: `e2e/out/${w}x${h}-cup-${name}.png` });
    };
    const finish = () => page.waitForFunction(() => window.__bf.modal === 'result', null, { timeout: 240000 });
    return { context, page, tap, shot, finish };
  };
  const cupOf = (p) => p.evaluate(() => window.__bf.save.cup);
  const board = ['cup-stepbar', 'cup-bracket', 'cup-card', 'cup-view', 'cup-challenge', 'cup-home'];

  const a = await open(strong);
  await a.tap('mode-cup');
  await a.shot('1-focus', board);
  await a.tap('cup-view');
  await a.shot('2-minimap', ['cup-stepbar', 'cup-minimap', 'cup-view']);
  await a.tap('cup-view');
  await a.tap('cup-challenge');
  await a.finish();
  await a.shot('3-result', ['cup-continue', 'round-strip']);
  await a.tap('cup-continue');
  await a.page.waitForTimeout(100);
  await a.page.screenshot({ path: `e2e/out/${w}x${h}-cup-4-growing.png` });
  await a.page.waitForFunction(() => window.__bf.cup.grow < 0, null, { timeout: 5000 });
  await a.shot('5-round16', board);
  const after = await cupOf(a.page);
  const rank = await a.page.evaluate(() => ({ p: window.__bf.save.pvp, wins: window.__bf.save.wins }));
  if (after.wins !== 1 || after.round !== 1 || rank.p.wins + rank.p.losses !== 0 || rank.wins !== strong.wins) failures.push(`${tag}: round not counted ${JSON.stringify([after.wins, after.round, rank])}`);
  await a.page.reload();
  await a.page.waitForFunction(() => window.__bf && window.__bf.widgets.length > 0);
  if ((await cupOf(a.page)).round !== 1) failures.push(`${tag}: progress lost on reload`);
  await checkText(a.page, `${tag} board`);
  const saved = await a.page.evaluate(() => window.__bf.save);
  await a.context.close();

  // the final, and the ceremony
  const b = await open({ ...saved, cup: { ...saved.cup, wins: 4, paid: 4 } });
  await b.tap('mode-cup');
  await b.shot('6-final', board);
  await b.tap('cup-view');
  await b.shot('6b-final-minimap', ['cup-minimap']);
  await b.tap('cup-view');
  await b.tap('cup-challenge');
  await b.finish();
  await b.tap('cup-continue');
  await b.page.waitForTimeout(1000);
  await b.shot('7-champion', ['cup-ceremony', 'cup-ok']);
  await b.tap('cup-ok');
  await b.shot('8-champion-board', ['cup-stepbar', 'cup-card', 'cup-restart']);
  const champ = await cupOf(b.page);
  if (champ.wins !== 5 || champ.badges.length !== 1) failures.push(`${tag}: no champion ${JSON.stringify([champ.wins, champ.badges])}`);
  await checkText(b.page, `${tag} champion`);
  await b.context.close();

  // a starter build against the final of the top tier goes out
  const weak = { v: 2, onboarded: true, firstBox: true, wins: 5, seed: 7 };
  const c = await open({ ...weak, cup: { ...saved.cup, tier: 'master', wins: 4, paid: 4, bracket: { opponents: [] } } });
  await c.tap('mode-cup');
  await c.tap('cup-challenge');
  await c.finish();
  await c.tap('cup-continue');
  await c.shot('9-out', ['cup-stepbar', 'cup-card', 'cup-retry', 'cup-restart', 'cup-home']);
  if ((await cupOf(c.page)).alive) failures.push(`${tag}: the starter build won the master final`);
  await c.tap('cup-retry');
  await c.shot('9b-retried', board);
  await c.tap('cup-home');
  await c.shot('9c-home', ['mode-cup', 'fight']);
  await checkText(c.page, `${tag} knockout`);
  await c.context.close();

  // lab week in Korean: the rent row, and no lettering squeezed (Korean is the point here)
  const k = await open({ ...weak, cup: { ...saved.cup, themeId: 'lab', wins: 0, paid: 0, round: 0 } }, 'ko');
  await k.tap('mode-cup');
  await k.tap('cup-rent-wall');
  await k.shot('10-lab-ko', ['cup-stepbar', 'cup-card', 'cup-rent-base', 'cup-rent-wall', 'cup-challenge']);
  const squeezed = await k.page.evaluate(() => Object.entries(window.__texts).filter(([t, s]) => t.length > 1 && s.fit < 0.85).map(([t, s]) => `${t} ${Math.round(s.fit * 100)}%`));
  if (squeezed.length) failures.push(`${tag} ko squeezed: ${squeezed.join(', ')}`);
  await k.context.close();
  summary.push(`${tag}: bracket, minimap, round, final, ceremony, knockout, retry, lab OK-checked`);
}

// the horde: home chip, preset sheet, HUD and buttons, the stamp card, the clear at 1,000 and the share panel.
// The game stands still between steps (manual mode), so the whole 1,000 takes seconds.
const five = ['iron', 'vamp', 'speed', 'glass', 'heavy'].map((base, i) => ({ id: `p${i + 1}`, name: `SET ${i + 1}`, base, weapon1: 'scythe', weapon2: 'bomb', aura: 'flamecloak', wall: 'shockwave' }));
const hordeSave = { v: 2, presets: five, activePreset: 1, lineup: [0, 1, 2, 3, 4], base: 'vamp', weapon1: 'scythe', weapon2: 'bomb', aura: 'flamecloak', wall: 'shockwave', owned: ['scythe', 'bomb', 'flamecloak', 'shockwave'], levels: { iron: 5, vamp: 5, speed: 5, glass: 5, heavy: 5, scythe: 5, bomb: 5, flamecloak: 5, shockwave: 5 }, onboarded: true, firstBox: true, wins: 5, seed: 7 };
for (const [w, h, touch] of pass && pass !== 'horde' ? [] : picked) {
  const tag = `horde ${w}x${h}`;
  const open = async (save, lang) => {
    const context = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, locale: 'en-US' });
    context.on('request', (r) => { if (/^https?:/.test(r.url()) && new URL(r.url()).hostname !== 'localhost') failures.push(`${tag}: request to ${r.url()}`); });
    await context.addInitScript((s) => { if (!localStorage.getItem('ball_forge_save_v1')) localStorage.setItem('ball_forge_save_v1', JSON.stringify({ ...s, lastSeen: Date.now() })); }, save);
    await context.addInitScript(watchCanvas);
    const page = await context.newPage();
    page.on('pageerror', (e) => failures.push(`${tag} pageerror ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') failures.push(`${tag} console ${m.text()}`); });
    await page.goto(`http://localhost:${PORT}/?test=1&manual=1&lang=${lang}`);
    await page.waitForFunction(() => window.__bf && window.__bf.widgets.length > 0);
    const step = (n = 1) => page.evaluate((n) => window.__bf.stepExact(n), n);
    const tap = async (id) => {
      await step();
      const at = await page.evaluate((i) => { const v = window.__bf.view, r = window.__bf.widgets.find((x) => x.id === i && x.enabled); return r && [v.ox + (r.x + r.w / 2) * v.scale, v.oy + (r.y + r.h / 2) * v.scale]; }, id);
      if (!at) return failures.push(`${tag}: ${id} cannot be tapped`);
      if (touch) await page.touchscreen.tap(...at); else await page.mouse.click(...at);
      await step();
    };
    const shot = async (name, ids = []) => {
      await step();
      await checkLayout(page, `${tag} ${name}`);
      const have = await page.evaluate(() => window.__bf.widgets.map((x) => x.id));
      for (const id of ids) if (!have.includes(id)) failures.push(`${tag} ${name}: ${id} not registered`);
      await page.screenshot({ path: `e2e/out/${w}x${h}-horde-${name}.png` });
    };
    const state = () => page.evaluate(() => window.__bf.horde);
    /** to the end of the run, a second of game time at a time */
    const finish = async () => {
      for (let i = 0; i < 900 && (await state()).phase === 'run'; i++) await step(60);
      await step(60);
    };
    return { context, page, step, tap, shot, state, finish };
  };
  const hud = ['horde-count', 'horde-hp', 'horde-coins', 'horde-upgrade', 'horde-tech', 'horde-exit', 'horde-gear', 'horde-gate-0', 'horde-gate-1', 'horde-gate-2', 'horde-gate-3'];
  const card = ['card-stamp', 'card-count', 'horde-retry', 'horde-edit', 'horde-share', 'horde-card-close'];

  const a = await open(hordeSave, 'en');
  await a.shot('1-home', ['fight', 'rank-badge', 'mode-daily', 'mode-checkin', 'mode-milestone', 'mode-cup', 'mode-horde']);
  await a.tap('mode-horde');
  await a.shot('2-sheet', ['horde-title', 'horde-preset-0', 'horde-preset-4', 'horde-start', 'horde-back']);
  if ((await a.state()).pick !== 1) failures.push(`${tag}: the active preset is not the default`);
  // two taps from home: the chip, then START
  await a.tap('horde-start');
  if ((await a.state()).phase !== 'run') failures.push(`${tag}: the run did not start`);
  await a.step(600);
  await a.shot('3-fight', hud);
  const poor = await a.page.evaluate(() => window.__bf.widgets.find((x) => x.id === 'horde-upgrade').enabled);
  const early = await a.state();
  if (poor !== early.purse >= early.upgradeCost) failures.push(`${tag}: UPGRADE enabled does not follow the coins`);
  await a.page.evaluate(() => window.__bf.hordeGrant(2000));
  await a.tap('horde-upgrade');
  await a.shot('4-rare');
  await a.tap('horde-upgrade');
  await a.tap('horde-upgrade');
  await a.tap('horde-tech');
  await a.shot('5-epic', hud);
  const bought = await a.state();
  if (bought.tiers.join() !== '2,1' || bought.techs !== 1 || bought.upgradeCost !== 440) failures.push(`${tag}: purchases wrong ${JSON.stringify(bought)}`);
  const sounds = await a.page.evaluate(() => window.__bf.sounds);
  for (const cue of ['rare', 'epic', 'gate', 'wave', 'coin']) if (!sounds[cue]) failures.push(`${tag}: no ${cue} cue ${JSON.stringify(sounds)}`);
  await a.finish();
  const done = await a.state();
  if (done.phase !== 'clear' || done.kills !== 1000 || done.spawned !== 1000) failures.push(`${tag}: no clear at 1,000 ${JSON.stringify(done)}`);
  await a.shot('6-clear', [...card, 'horde-endless-go']);
  const saved = await a.page.evaluate(() => window.__bf.save);
  // the run lasts long enough for the 2 minute play reward (40), which is paid beside the run's own 100
  const milestone = saved.session.claimed.includes(2) ? 40 : 0;
  if (saved.horde.best.p2?.foes !== 1000 || saved.horde.cleared !== 1 || saved.coins - milestone !== 100) failures.push(`${tag}: record or reward wrong ${JSON.stringify([saved.horde, saved.coins])}`);
  await a.tap('horde-share');
  await a.page.screenshot({ path: `e2e/out/${w}x${h}-horde-7-share.png` });
  const share = await a.page.evaluate(() => {
    const r = document.querySelector('#share .panel').getBoundingClientRect();
    return { text: document.getElementById('share-text').value, top: r.top, left: r.left, right: innerWidth - r.right, bottom: innerHeight - r.bottom };
  });
  if (!/FOES DOWN 1,000[^\n]*\nBF1\.[A-Za-z0-9_-]+$/.test(share.text)) failures.push(`${tag}: share text wrong ${share.text}`);
  if (share.top < 0 || share.left < 0 || share.right < 0 || share.bottom < 0) failures.push(`${tag}: share panel clipped ${JSON.stringify(share)}`);
  await a.page.click('#share-close');
  await a.tap('horde-endless-go');
  await a.step(60);
  const endless = await a.state();
  if (endless.phase !== 'run' || !endless.endless) failures.push(`${tag}: endless did not carry on ${JSON.stringify(endless)}`);
  await a.tap('horde-exit');
  await a.step(60);
  const t0 = Date.now();
  await a.tap('horde-retry');
  const retry = (Date.now() - t0) / 1000;
  const again = await a.state();
  if (again.phase !== 'run' || again.kills > 5 || again.tiers.join() !== '0,0' || retry > 1) failures.push(`${tag}: retry wrong ${retry}s ${JSON.stringify(again)}`);
  await a.tap('horde-exit');
  await a.step(60);
  await a.tap('horde-edit');
  await a.shot('8-forge', ['preset-1', 'back']);
  if ((await a.page.evaluate(() => [window.__bf.screen, window.__bf.save.activePreset].join())) !== 'forge,1') failures.push(`${tag}: EDIT PRESET did not open the forge`);
  await checkText(a.page, tag);
  await a.context.close();

  // Korean: nothing squeezed or too small (Korean is the point here)
  const k = await open({ ...hordeSave, horde: { best: { p2: { foes: 10000, wave: 401, sec: 3599, at: 1 } }, runs: 9, cleared: 2 } }, 'ko');
  await k.shot('9-home-ko', ['mode-horde']);
  await k.tap('mode-horde');
  await k.shot('9b-sheet-ko', ['horde-endless', 'horde-start']);
  await k.tap('horde-start');
  await k.step(600);
  await k.shot('9c-fight-ko', hud);
  await k.tap('horde-exit');
  await k.step(60);
  await k.shot('9d-card-ko', card);
  const bad = await k.page.evaluate(() => {
    const scale = window.__bf.view.scale;
    return Object.entries(window.__texts).filter(([t, s]) => t.length > 1 && (s.fit < 0.85 || s.css / scale < 11.95)).map(([t, s]) => `${t} ${Math.round(s.fit * 100)}% ${(s.css / scale).toFixed(1)}px`);
  });
  if (bad.length) failures.push(`${tag} ko lettering: ${bad.join(', ')}`);
  await k.context.close();
  summary.push(`${tag}: chip, sheet, HUD, upgrades, clear at 1,000, share, endless, retry ${retry.toFixed(2)}s, edit, KO OK-checked`);
}

await browser.close();
await new Promise((ok) => server.httpServer.close(ok));
console.log(summary.join('\n'));
if (failures.length) {
  console.error(failures.join('\n'));
  process.exit(1);
}
console.log('smoke: OK');
