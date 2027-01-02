// Frame pacing of the cup screen: node e2e/cupperf.mjs (after npm run build)
// Measures p95 frame interval and long tasks while the bracket idles, the path grows and the champion is
// celebrated, three runs each, and checks that no sim tick passes on the cup screen.
import { chromium } from 'playwright';
import { preview } from 'vite';

const server = await preview({ preview: { port: 4360, strictPort: true }, logLevel: 'error' });
const browser = await chromium.launch();
const now = Date.parse('2026-12-31T12:00:00+09:00');
const strong = { v: 2, base: 'iron', weapon1: 'scythe', weapon2: 'plasma', aura: 'resonance', wall: 'shards', owned: ['scythe', 'plasma', 'resonance', 'shards'], levels: { iron: 5, scythe: 5, plasma: 5, resonance: 5, shards: 5 }, onboarded: true, firstBox: true, wins: 5, seed: 7, lastSeen: now };

const sample = (page, ms) => page.evaluate((ms) => new Promise((done) => {
  const gaps = [];
  let long = 0, last = 0;
  const watch = new PerformanceObserver((l) => { long += l.getEntries().length; });
  watch.observe({ entryTypes: ['longtask'] });
  const start = performance.now();
  const step = (t) => {
    if (last) gaps.push(t - last);
    last = t;
    if (t - start < ms) return requestAnimationFrame(step);
    watch.disconnect();
    gaps.sort((a, b) => a - b);
    done({ p95: gaps[Math.floor(gaps.length * 0.95)], long });
  };
  requestAnimationFrame(step);
}), ms);

// `node e2e/cupperf.mjs 390x844 1` measures one size with one run instead of three
const only = process.argv[2];
const RUNS = Number(process.argv[3]) || 3;
for (const [w, h] of [[1280, 720], [390, 844]].filter(([a, b]) => !only || only === `${a}x${b}`)) {
  const runs = { idle: [], grow: [], champion: [] };
  let ticked = 0;
  for (let run = 0; run < RUNS; run++) {
    const context = await browser.newContext({ viewport: { width: w, height: h } });
    await context.addInitScript((s) => { if (!localStorage.getItem('ball_forge_save_v1')) localStorage.setItem('ball_forge_save_v1', JSON.stringify(s)); }, strong);
    const page = await context.newPage();
    await page.clock.setFixedTime(now);
    await page.goto('http://localhost:4360/');
    await page.waitForFunction(() => window.__bf && window.__bf.widgets.some((x) => x.id === 'mode-cup'));
    const tap = async (id) => {
      await page.waitForTimeout(100);
      await page.waitForFunction((i) => window.__bf.widgets.some((x) => x.id === i && x.enabled), id);
      const [x, y] = await page.evaluate((i) => { const v = window.__bf.view, r = window.__bf.widgets.find((x) => x.id === i); return [v.ox + (r.x + r.w / 2) * v.scale, v.oy + (r.y + r.h / 2) * v.scale]; }, id);
      await page.mouse.click(x, y);
    };
    const fight = async () => {
      await tap('cup-challenge');
      await page.waitForFunction(() => window.__bf.modal === 'result', null, { timeout: 240000 });
    };
    await tap('mode-cup');
    const before = await page.evaluate(() => window.__bf.match.tick);
    runs.idle.push(await sample(page, 2000));
    ticked += (await page.evaluate(() => window.__bf.match.tick)) - before;
    await fight();
    await tap('cup-continue');
    runs.grow.push(await sample(page, 1300));
    // on to the final: the rounds between are set in storage, through a reload
    await page.evaluate(() => {
      const s = window.__bf.save;
      s.cup.wins = s.cup.round = s.cup.paid = 4;
      sessionStorage.setItem('jump', JSON.stringify(s));
    });
    await context.addInitScript(() => {
      const s = sessionStorage.getItem('jump');
      if (s) { localStorage.setItem('ball_forge_save_v1', s); sessionStorage.removeItem('jump'); }
    });
    await page.reload();
    await page.waitForFunction(() => window.__bf && window.__bf.widgets.some((x) => x.id === 'mode-cup'));
    await tap('mode-cup');
    await fight();
    await tap('cup-continue');
    runs.champion.push(await sample(page, 2000));
    await context.close();
  }
  for (const [name, list] of Object.entries(runs)) {
    const median = list.map((r) => r.p95).sort((a, b) => a - b)[Math.floor(list.length / 2)];
    console.log(`${w}x${h} ${name}: p95 ${median.toFixed(2)} ms (runs ${list.map((r) => r.p95.toFixed(2)).join(', ')}), long tasks ${list.reduce((a, r) => a + r.long, 0)}`);
  }
  console.log(`${w}x${h} sim ticks on the bracket: ${ticked}`);
}

await browser.close();
await new Promise((ok) => server.httpServer.close(ok));
