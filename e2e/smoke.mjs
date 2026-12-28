// Browser smoke test of the production build: node e2e/smoke.mjs (after npm run build)
// Plays the first-minute flow by real pointer input at four viewport sizes and fails on any overlap,
// clipped widget or console error. Screenshots go to e2e/out/.
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import { preview } from 'vite';

const PORT = 4317;
const server = await preview({ preview: { port: PORT, strictPort: true }, logLevel: 'error' });
const browser = await chromium.launch();
mkdirSync('e2e/out', { recursive: true });
const failures = [];
const summary = [];

const sizes = [[390, 844, true], [844, 390, true], [1280, 720, false], [370, 208, false]];
for (const [w, h, touch] of sizes) {
  const tag = `${w}x${h}`;
  const context = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch });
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

  await check('1-intro');
  const t0 = Date.now();
  await tap('fight');
  await check('2-aim');
  await dragAim();
  const phase = await page.evaluate(() => window.__bf.match.phase);
  if (phase !== 'clash') failures.push(`${tag} drag did not launch (${phase})`);
  await page.waitForTimeout(1800);
  await page.screenshot({ path: `e2e/out/${tag}-3-clash.png` });
  await page.waitForFunction(() => window.__bf.modal === 'result', null, { timeout: 45000 });
  const firstSec = (Date.now() - t0) / 1000;
  const won = await page.evaluate(() => window.__bf.save.wins);
  if (won !== 1) failures.push(`${tag} first fight was not won`);
  await check('4-result');
  await tap('result-box');
  await check('5-box');
  await tap('equip-fight');
  const gimmick = await page.evaluate(() => window.__bf.save.gimmick);
  if (gimmick !== 'shards') failures.push(`${tag} shards not equipped (${gimmick})`);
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
  await tap('tab-base');
  await tap('part-glass');
  await tap('tab-gimmick');
  await check('8-forge-gimmick');
  if ((await page.evaluate(() => window.__bf.save.base)) !== 'glass') failures.push(`${tag} base not equipped`);
  await tap('back');
  await check('9-battle');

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
  const before = await page.evaluate(() => window.__bf.save.coins);
  await tap('claim');
  const after = await page.evaluate(() => window.__bf.save.coins);
  if (!(after > before)) failures.push(`${tag} offline claim paid nothing`);
  summary.push(`${tag}: first win ${firstSec.toFixed(1)}s after FIGHT, retry ${retry.toFixed(2)}s`);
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
