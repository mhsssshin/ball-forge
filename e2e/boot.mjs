// The loading screen must never stay: node e2e/boot.mjs (after npm run build)
// Old saves after 9 h on a 390x844 phone with a 6x slower CPU, plus the ways loading used to hang.
// Supabase is always blocked here: tests must never write to the live table.
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import { preview } from 'vite';

const PORT = 4318;
const server = await preview({ preview: { port: PORT, strictPort: true }, logLevel: 'error' });
const browser = await chromium.launch();
mkdirSync('e2e/out', { recursive: true });
const failures = [];
const common = { onboarded: true, firstBox: true, wins: 12, losses: 5, unlocked: 6, stage: 6, seed: 12345, owned: ['glass', 'laser', 'shards', 'turret', 'meteors'] };
const v01 = { ...common, v: 1, base: 'glass', weapon: 'turret', gimmick: 'shards' };
const v02 = { ...common, v: 2, base: 'glass', weapon1: 'laser', weapon2: 'turret', aura: 'shield', wall: 'meteors' };

async function run(name, { save = null, iframe = false, noRaf = false, block = '', want = null } = {}) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await context.route('https://*.supabase.co/**', (r) => r.abort());
  await context.route('**/wrap', (r) => r.fulfill({ contentType: 'text/html', body: '<body style="margin:0"><iframe src="/" style="width:390px;height:844px;border:0"></iframe>' }));
  let blocked = 0;
  // 'once': the cached page asks for a file that is gone; 'always': the bundle cannot be loaded at all
  if (block) await context.route('**/assets/*.js', (r) => (block === 'always' || blocked++ === 0 ? r.fulfill({ status: 404, body: '' }) : r.continue()));
  await context.addInitScript(([raw, noRaf]) => {
    if (raw && !localStorage.getItem('ball_forge_save_v1')) localStorage.setItem('ball_forge_save_v1', JSON.stringify({ ...raw, lastSeen: Date.now() - 9 * 3600_000 }));
    if (noRaf) window.requestAnimationFrame = () => 0;
    window.__long = 0;
    const poll = setInterval(() => { if (window.__bf?.modal === 'offline') { window.__report = performance.now(); clearInterval(poll); } }, 50);
    new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__long = Math.max(window.__long, e.duration); }).observe({ type: 'longtask', buffered: true });
    new MutationObserver(() => { if (document.getElementById('load')) window.__seen = true; else if (window.__seen) window.__gone ||= performance.now(); }).observe(document, { childList: true, subtree: true });
  }, [save, noRaf]);
  const page = await context.newPage();
  page.on('pageerror', (e) => failures.push(`${name}: ${e.message}`));
  const cdp = await context.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
  await page.goto(`http://localhost:${PORT}/${iframe ? 'wrap' : ''}`);
  await page.waitForTimeout(4000);
  const frame = iframe ? page.frames()[1] : page.mainFrame();
  // the report is worked out after the start, so it is waited for and timed
  if (want === 'offline') {
    // polled by timer: the default polling uses requestAnimationFrame, which one case switches off
    await frame.waitForFunction(() => window.__bf?.modal === 'offline', null, { timeout: 60_000, polling: 100 }).catch(() => {});
    console.log(`${name}: report shown at ${Math.round(await frame.evaluate(() => window.__report ?? -1))}ms`);
  }
  const r = await frame.evaluate(() => ({ load: !!document.getElementById('load'), fail: !!document.getElementById('fail'), loadGoneMs: Math.round(window.__gone || -1), longestTaskMs: Math.round(window.__long), modal: window.__bf?.modal ?? null, pending: window.__bf?.save.pending ?? null }));
  const { pending, ...shown } = r;
  console.log(name.padEnd(22), JSON.stringify(shown), pending ? `battles=${pending.wins + pending.losses}` : '');
  if (block === 'always') {
    if (!r.fail) failures.push(`${name}: no recovery panel`);
  } else {
    if (r.load || r.fail) failures.push(`${name}: still loading`);
    if (r.modal !== want) failures.push(`${name}: modal ${r.modal}, expected ${want}`);
    if (want === 'offline' && pending?.wins + pending?.losses !== 48) failures.push(`${name}: short report`);
  }
  await page.screenshot({ path: `e2e/out/boot-${name.replaceAll(' ', '-')}.png` });
  if (block === 'always') {
    // the panel names the actual cause
    const diag = await page.textContent('#fail .diag');
    console.log(`${name}: ${diag}`);
    if (!diag.includes('bundle failed to load')) failures.push(`${name}: diagnostic line says "${diag}"`);
    // the reset button needs two presses, keeps a copy and removes the save
    await page.evaluate(() => localStorage.setItem('ball_forge_save_v1', '{"v":2}'));
    await page.click('#fail button:nth-of-type(2)');
    await Promise.all([page.waitForURL(/reset=1|ball|\/$/), page.click('#fail button:nth-of-type(2)')]);
    await page.waitForTimeout(1500);
    const kept = await page.evaluate(() => [localStorage.getItem('ball_forge_save_v1'), localStorage.getItem('ball_forge_save_v1_broken')]);
    if (kept[0] !== null || kept[1] !== '{"v":2}') failures.push(`${name}: reset left ${JSON.stringify(kept)}`);
  }
  await context.close();
}

await run('new');
await run('v01 9h', { save: v01, want: 'offline' });
await run('v02 9h', { save: v02, want: 'offline' });
await run('v02 9h iframe', { save: v02, iframe: true, want: 'offline' });
await run('v02 9h no rAF', { save: v02, noRaf: true, want: 'offline' });
await run('stale asset', { save: v02, block: 'once', want: 'offline' });
await run('bundle unavailable', { block: 'always' });
await browser.close();
await new Promise((ok) => server.httpServer.close(ok));
if (failures.length) {
  console.error(failures.join('\n'));
  process.exit(1);
}
console.log('boot: OK');
