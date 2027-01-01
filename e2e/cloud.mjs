// Save recovery on a CrazyGames host: node e2e/cloud.mjs (after npm run build)
// The host name and the SDK are both faked inside the browser; nothing reaches CrazyGames.
import { chromium } from 'playwright';
import { preview } from 'vite';

const PORT = 4322;
const HOST = 'https://ball-forge.crazygames.com';
const KEY = 'ball_forge_save_v1';
const server = await preview({ preview: { port: PORT, strictPort: true }, logLevel: 'error' });
const browser = await chromium.launch();
const failures = [];
const saveOf = (coins) => JSON.stringify({ v: 2, onboarded: true, coins, wins: 9, unlocked: 4, stage: 4, seed: 5, quick: true, lastSeen: Date.now() });

// window.__cloud is the account storage; every value written to it is kept in __writes
const sdk = ({ cloud, initMs, broken }) => `
  window.__cloud = ${JSON.stringify(cloud ? { [KEY]: cloud } : {})};
  window.__writes = [];
  const no = () => { throw new Error('data is off'); };
  const nop = () => {};
  window.CrazyGames = { SDK: {
    init: () => new Promise((ok) => setTimeout(ok, ${initMs})),
    game: { loadingStart: nop, loadingStop: nop, gameplayStart: nop, gameplayStop: nop, happytime: nop },
    ad: { requestAd: (type, cb) => cb.adError('none') },
    data: ${broken} ? { getItem: no, setItem: no, removeItem: no, clear: no } : {
      getItem: (k) => window.__cloud[k] ?? null,
      setItem: (k, v) => { window.__cloud[k] = v; if (k === '${KEY}') window.__writes.push(JSON.parse(v).coins); },
      removeItem: (k) => { delete window.__cloud[k]; },
      clear: () => { window.__cloud = {}; },
    },
  } };`;

async function run(name, { local = null, cloud = null, initMs = 50, broken = false, query = '', waitMs = 1500, hideDuringLoad = false, coins, writes = true }) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await context.route('**/*', async (r) => {
    const url = r.request().url();
    if (url.startsWith('https://sdk.crazygames.com/')) return r.fulfill({ contentType: 'text/javascript', body: sdk({ cloud, initMs, broken }) });
    if (!url.startsWith(HOST)) return r.abort();
    return r.fulfill({ response: await r.fetch({ url: url.replace(HOST, `http://localhost:${PORT}`) }) });
  });
  await context.addInitScript(([key, local]) => { if (local) localStorage.setItem(key, local); }, [KEY, local]);
  const page = await context.newPage();
  page.on('pageerror', (e) => failures.push(`${name}: ${e.message}`));
  await page.goto(`${HOST}/${query}`);
  if (hideDuringLoad) {
    // leaving while the SDK is still starting must not store the empty save
    const early = await page.evaluate((key) => { dispatchEvent(new Event('pagehide')); return [!!document.getElementById('load'), localStorage.getItem(key)]; }, KEY);
    if (!early[0] || early[1] !== null) failures.push(`${name}: wrote during loading ${JSON.stringify(early)}`);
  }
  await page.waitForFunction(() => window.__bf, null, { timeout: 15_000 });
  await page.waitForTimeout(waitMs);
  const r = await page.evaluate((key) => ({
    game: window.__bf.save.coins,
    local: JSON.parse(localStorage.getItem(key) ?? 'null')?.coins ?? null,
    cloud: JSON.parse(window.__cloud[key] ?? 'null')?.coins ?? null,
    writes: window.__writes,
    fail: !!document.getElementById('fail'),
  }), KEY);
  console.log(name.padEnd(20), JSON.stringify(r));
  if (r.fail) failures.push(`${name}: recovery panel`);
  if (r.game !== coins || r.local !== coins) failures.push(`${name}: expected ${coins} coins, game ${r.game}, local ${r.local}`);
  if (writes && (r.cloud !== coins || r.writes.some((c) => c !== coins) || !r.writes.length)) failures.push(`${name}: cloud ${r.cloud}, writes ${r.writes}`);
  await context.close();
}

await run('cloud only', { cloud: saveOf(777), coins: 777 });
await run('hidden while loading', { cloud: saveOf(777), initMs: 2500, hideDuringLoad: true, coins: 777 });
await run('slow SDK', { cloud: saveOf(777), initMs: 7000, waitMs: 4000, coins: 777 });
await run('broken local', { local: '{"v":2,"co', cloud: saveOf(777), coins: 777 });
await run('local wins', { local: saveOf(55), cloud: saveOf(777), coins: 55 });
await run('reset', { cloud: saveOf(777), query: '?reset=1', coins: 0 });
await run('nothing stored', { coins: 0 });
await run('data throws', { local: saveOf(55), broken: true, coins: 55, writes: false });
await browser.close();
await new Promise((ok) => server.httpServer.close(ok));
if (failures.length) {
  console.error(failures.join('\n'));
  process.exit(1);
}
console.log('cloud: OK');
