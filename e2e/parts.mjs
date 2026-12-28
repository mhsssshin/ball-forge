// Plays every weapon / gimmick / base once in the built game, so each renderer and effect runs in a
// real browser: node e2e/parts.mjs (after npm run build). Fails on any page or console error.
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import { preview } from 'vite';

const PORT = 4319;
const server = await preview({ preview: { port: PORT, strictPort: true }, logLevel: 'error' });
const browser = await chromium.launch();
mkdirSync('e2e/out', { recursive: true });
const failures = [];
const builds = [
  ['heavy', 'blade', 'shards'], ['speed', 'axe', 'venom'], ['iron', 'spike', 'charge'],
  ['glass', 'turret', 'web'], ['vamp', 'shock', 'split'], ['iron', 'bomb', 'split'],
];
await Promise.all(builds.map(async ([base, weapon, gimmick]) => {
  const context = await browser.newContext({ viewport: { width: 844, height: 390 } });
  const page = await context.newPage();
  page.on('pageerror', (e) => failures.push(`${weapon} ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') failures.push(`${weapon} ${m.text()}`); });
  await context.addInitScript(([b, w, g]) => {
    localStorage.setItem('ball_forge_save_v1', JSON.stringify({ v: 1, base: b, weapon: w, gimmick: g, owned: [w, g], unlocked: 10, stage: 10, onboarded: true, quick: true, seed: 7, muted: false, lastSeen: Date.now() }));
  }, [base, weapon, gimmick]);
  await page.goto(`http://localhost:${PORT}/`);
  await page.waitForFunction(() => window.__bf && window.__bf.widgets.length > 0);
  const f = await page.evaluate(() => { const v = window.__bf.view, r = window.__bf.widgets.find((x) => x.id === 'fight'); return [v.ox + (r.x + r.w / 2) * v.scale, v.oy + (r.y + r.h / 2) * v.scale]; });
  await page.mouse.click(...f);
  await page.keyboard.press('Space');
  for (let i = 1; i <= 8; i++) {
    await page.waitForTimeout(900);
    await page.screenshot({ path: `e2e/out/part-${weapon}-${i}.png` });
  }
  await context.close();
}));
await browser.close();
await new Promise((ok) => server.httpServer.close(ok));
if (failures.length) {
  console.error(failures.join('\n'));
  process.exit(1);
}
console.log('parts: OK');
