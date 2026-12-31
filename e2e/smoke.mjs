// Browser smoke test of the production build: node e2e/smoke.mjs (after npm run build)
// Plays the first-minute flow by real pointer input at four viewport sizes and fails on any overlap,
// clipped widget or console error. Screenshots go to e2e/out/.
// Supabase is always intercepted here: tests must never write to the live table.
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import { preview } from 'vite';

const PORT = 4317;
const server = await preview({ preview: { port: PORT, strictPort: true }, logLevel: 'error' });
const browser = await chromium.launch();
mkdirSync('e2e/out', { recursive: true });
const failures = [];
const summary = [];

const sizes = [[390, 844, true], [844, 390, true], [907, 510, false], [1280, 720, false], [370, 208, false]];
for (const [w, h, touch] of sizes) {
  const tag = `${w}x${h}`;
  const context = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch });
  const uploads = [];
  await context.route('https://*.supabase.co/**', (route) => {
    const req = route.request();
    if (req.method() === 'POST') uploads.push(JSON.parse(req.postData()));
    const row = { player_id: '99999999-9999-4999-8999-999999999999', nickname: 'OnlineRival', build_json: { base: 'iron', weapon1: 'axe', weapon2: 'turret', aura: 'shield' }, rating: 1000, wins: 2, losses: 2, tier: 'bronze' };
    return route.fulfill({ status: req.method() === 'POST' ? 201 : 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, contentType: 'application/json', body: req.method() === 'GET' ? JSON.stringify([row]) : '' });
  });
  const page = await context.newPage();
  page.on('pageerror', (e) => failures.push(`${tag} pageerror ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') failures.push(`${tag} console ${m.text()}`); });
  await page.goto(`http://localhost:${PORT}/`);
  await page.waitForFunction(() => window.__bf && window.__bf.widgets.length > 0);

  const check = async (name) => {
    await page.waitForTimeout(150);
    const { widgets, view } = await page.evaluate(() => ({ widgets: window.__bf.widgets, view: window.__bf.view }));
    const top = Math.max(...widgets.map((x) => x.layer));
    const live = widgets.filter((x) => x.layer === top && x.w > 0);
    for (let i = 0; i < live.length; i++) {
      const a = live[i];
      if (a.x < -0.5 || a.y < -0.5 || a.x + a.w > view.W + 0.5 || a.y + a.h > view.H + 0.5) failures.push(`${tag} ${name}: ${a.id} clipped`);
      // FIGHT! sits on the arena by design, on its own layer
      for (let k = i + 1; k < live.length; k++) {
        const b = live[k];
        if (a.x < b.x + b.w - 0.5 && b.x < a.x + a.w - 0.5 && a.y < b.y + b.h - 0.5 && b.y < a.y + a.h - 0.5) failures.push(`${tag} ${name}: ${a.id} overlaps ${b.id}`);
      }
    }
    await page.screenshot({ path: `e2e/out/${tag}-${name}.png` });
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

  await check('1-intro');
  const t0 = Date.now();
  await tap('fight');
  // the first opponent is weaker: 55 of the usual 79 hp (read while aiming; the attract fight behind FIGHT! is already hurt)
  const foeHp = await page.evaluate(() => window.__bf.match.hp[1]);
  if (foeHp !== 55) failures.push(`${tag} first opponent has ${foeHp} hp`);
  await check('2-aim');
  await dragAim();
  const phase = await page.evaluate(() => window.__bf.match.phase);
  if (phase !== 'clash') failures.push(`${tag} drag did not launch (${phase})`);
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
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `e2e/out/${tag}-6-round2.png` });
  await page.waitForFunction(() => window.__bf.modal === 'result', null, { timeout: 45000 });
  const t1 = Date.now();
  await tap('retry');
  await page.waitForFunction(() => window.__bf.match.phase === 'aim' && !window.__bf.modal);
  const retry = (Date.now() - t1) / 1000;
  if (retry > 2) failures.push(`${tag} retry took ${retry}s`);
  await tap('forge');
  await check('7-forge');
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
  await tap('back');
  await check('9-battle');

  // profile and nickname, from the workshop
  await tap('forge');
  await tap('profile');
  await check('9a-profile');
  const nick = () => page.evaluate(() => window.__bf.pvp.nickname);
  const first = await nick();
  await tap('nick-random');
  if ((await nick()) === first) failures.push(`${tag} random nickname did not change`);
  await tap('nick-edit');
  await page.fill('#nick-input', '대장 냥이');
  await page.keyboard.press('Enter');
  if ((await nick()) !== '대장 냥이') failures.push(`${tag} nickname not saved`);
  await tap('profile-close');

  // PvP: the reel spins, locks and starts by itself
  await tap('pvp');
  await page.waitForTimeout(500);
  await check('9b-reel');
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
  await page.waitForFunction(() => window.__bf.modal === 'result', null, { timeout: 45000 });
  await check('9e-pvp-result');
  const ranked = await page.evaluate(() => window.__bf.save.pvp);
  if (ranked.wins + ranked.losses !== 1 || ranked.rating === 1000) failures.push(`${tag} ranking not updated ${JSON.stringify(ranked)}`);
  // skip goes straight to the fight
  await tap('pvp-again');
  await tap('pvp-skip');
  await page.waitForFunction(() => window.__bf.pvp.foe && !window.__bf.modal, null, { timeout: 2000 });
  await page.waitForFunction(() => window.__bf.modal === 'result', null, { timeout: 45000 });
  await tap('retry');
  if (await page.evaluate(() => window.__bf.pvp.foe)) failures.push(`${tag} still in PvP after leaving`);
  await page.waitForTimeout(1800);
  const up = uploads.at(-1);
  if (!up || up.nickname !== '대장 냥이' || up.wins + up.losses !== 2 || !up.build_json?.weapon1) failures.push(`${tag} upload wrong ${JSON.stringify(up)}`);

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
  summary.push(`${tag}: first win ${firstSec.toFixed(1)}s / box ${boxSec.toFixed(1)}s after FIGHT, retry ${retry.toFixed(2)}s`);
  await context.close();
}

await browser.close();
await new Promise((ok) => server.httpServer.close(ok));
console.log(summary.join('\n'));
if (failures.length) {
  console.error(failures.join('\n'));
  process.exit(1);
}
console.log('smoke: OK');
