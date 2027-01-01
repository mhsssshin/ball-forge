// The game as shipped makes no network request: node e2e/local.mjs (after npm run build).
// Cold load -> intro -> one whole PvP match, counting every request that leaves the page's own host.
// Nothing should reach Supabase; if something tries, it is counted and blocked, never sent.
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import { preview } from 'vite';

const PORT = 4321;
const server = await preview({ preview: { port: PORT, strictPort: true }, logLevel: 'error' });
const browser = await chromium.launch();
mkdirSync('e2e/out', { recursive: true });
const failures = [];

// one context per size, all at once
await Promise.all([[390, 844], [844, 390], [907, 510], [1280, 720]].map(async ([w, h]) => {
  const tag = `${w}x${h}`;
  const context = await browser.newContext({ viewport: { width: w, height: h } });
  const local = [], remote = [], logs = [];
  context.on('request', (r) => { if (/^https?:/.test(r.url())) (new URL(r.url()).hostname === 'localhost' ? local : remote).push(r.url()); });
  await context.route((url) => url.hostname !== 'localhost', (route) => route.abort());
  const page = await context.newPage();
  page.on('pageerror', (e) => failures.push(`${tag} pageerror ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') logs.push(m.text()); });
  await page.goto(`http://localhost:${PORT}/`);
  await page.waitForFunction(() => window.__bf && window.__bf.widgets.length > 0);
  const click = async (id) => {
    await page.waitForFunction((i) => window.__bf.widgets.some((x) => x.id === i && x.enabled), id);
    const p = await page.evaluate((i) => { const v = window.__bf.view, r = window.__bf.widgets.find((x) => x.id === i); return [v.ox + (r.x + r.w / 2) * v.scale, v.oy + (r.y + r.h / 2) * v.scale]; }, id);
    await page.mouse.click(...p);
  };
  await page.waitForTimeout(500);
  await page.screenshot({ path: `e2e/out/${tag}-local-intro.png` });
  await click('pvp');
  await page.waitForFunction(() => window.__bf.pvp.foe && !window.__bf.modal, null, { timeout: 8000 });
  await page.waitForFunction(() => window.__bf.modal === 'result', null, { timeout: 150000 });
  // longer than the upload delay and the request time limit
  await page.waitForTimeout(3000);
  const s = await page.evaluate(() => ({ pvp: window.__bf.pvp, rank: window.__bf.save.pvp }));
  if (remote.length) failures.push(`${tag} ${remote.length} requests: ${remote.join(', ')}`);
  if (logs.length) failures.push(`${tag} console: ${logs.join(' | ')}`);
  if (s.pvp.net !== 'offline' || s.pvp.pool !== 30) failures.push(`${tag} net ${s.pvp.net}, pool ${s.pvp.pool}`);
  if (s.rank.wins + s.rank.losses !== 1) failures.push(`${tag} match not recorded`);
  console.log(`${tag}: ${remote.length} remote requests (${local.length} own files), ${logs.length} console lines, pool ${s.pvp.pool}, record ${s.rank.wins}-${s.rank.losses}`);
  await context.close();
}));

await browser.close();
await new Promise((ok) => server.httpServer.close(ok));
if (failures.length) {
  console.error(failures.join('\n'));
  process.exit(1);
}
console.log('local: OK');
