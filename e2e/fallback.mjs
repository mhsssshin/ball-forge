// Ghost PvP with online ghosts switched on and a broken Supabase: node e2e/fallback.mjs (after npm run build).
// Missing table, rejected key, blocked request and a server that never answers must all play the same:
// built-in ghosts, one request, no page error and at most the browser's own line for the failed request.
import { chromium } from 'playwright';
import { preview } from 'vite';

const PORT = 4320;
const server = await preview({ preview: { port: PORT, strictPort: true }, logLevel: 'error' });
const browser = await chromium.launch();
const failures = [];
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
const cases = {
  'missing-table': (route) => route.fulfill({ status: 404, headers: cors, contentType: 'application/json', body: '{"code":"PGRST205"}' }),
  unauthorised: (route) => route.fulfill({ status: 401, headers: cors, contentType: 'application/json', body: '{}' }),
  blocked: (route) => route.abort('blockedbyclient'),
  silent: () => {},
};

// one context per case, all at once
await Promise.all(Object.entries(cases).map(async ([name, handler]) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  let requests = 0;
  await context.route('https://*.supabase.co/**', (route) => { if (route.request().method() !== 'OPTIONS') requests++; return handler(route); });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => failures.push(`${name} pageerror ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.text()); });
  const t0 = Date.now();
  await page.goto(`http://localhost:${PORT}/?ghostsRemote=1`);
  await page.waitForFunction(() => window.__bf && window.__bf.widgets.length > 0);
  const boot = Date.now() - t0;
  const click = async (id) => {
    await page.waitForFunction((i) => window.__bf.widgets.some((x) => x.id === i && x.enabled), id);
    const p = await page.evaluate((i) => { const v = window.__bf.view, r = window.__bf.widgets.find((x) => x.id === i); return [v.ox + (r.x + r.w / 2) * v.scale, v.oy + (r.y + r.h / 2) * v.scale]; }, id);
    await page.mouse.click(...p);
  };
  for (let round = 0; round < 2; round++) {
    await click(round ? 'pvp-again' : 'pvp');
    await click('pvp-skip');
    // a ghost match is best of three
    await page.waitForFunction(() => window.__bf.modal === 'result', null, { timeout: 150000 });
  }
  await page.waitForTimeout(2000);
  const state = await page.evaluate(() => ({ pvp: window.__bf.pvp, rank: window.__bf.save.pvp, stored: JSON.parse(localStorage.getItem('ball_forge_ghost_v1')) }));
  if (state.pvp.net !== 'offline') failures.push(`${name} status ${state.pvp.net}`);
  if (state.pvp.pool !== 30) failures.push(`${name} pool ${state.pvp.pool}`);
  if (state.rank.wins + state.rank.losses !== 2) failures.push(`${name} matches not recorded`);
  if (!state.stored?.playerId || !state.stored.snapshot?.build_json) failures.push(`${name} build not stored locally`);
  if (requests !== 1) failures.push(`${name} ${requests} requests`);
  if (errors.length > 1 || errors.some((e) => !e.startsWith('Failed to load resource'))) failures.push(`${name} console: ${errors.join(' | ')}`);
  console.log(`${name}: boot ${boot}ms, requests ${requests}, console lines ${errors.length}, pool ${state.pvp.pool}, record ${state.rank.wins}-${state.rank.losses}`);
  await context.close();
}));

await browser.close();
await new Promise((ok) => server.httpServer.close(ok));
if (failures.length) {
  console.error(failures.join('\n'));
  process.exit(1);
}
console.log('fallback: OK');
