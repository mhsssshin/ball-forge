// Horde load test: node e2e/hordeperf.mjs [390x844] [seconds] [scene] (after npm run build)
// Headless Chromium, CPU throttled 4x. The arena is kept at its foe cap and the ball cannot be hurt.
// `crowd` is a weak build (foes pile up, most drawing), `fireworks` a maxed one (most kills and effects).
import { chromium } from 'playwright';
import { preview } from 'vite';

const [w, h] = (process.argv[2] || '390x844').split('x').map(Number);
const SECONDS = Number(process.argv[3]) || 60;
const only = process.argv[4];
const builds = {
  crowd: { base: 'iron', weapon1: 'turret', weapon2: null, aura: 'regen', wall: null },
  fireworks: { base: 'vamp', weapon1: 'scythe', weapon2: 'bomb', aura: 'flamecloak', wall: 'shockwave' },
};
const server = await preview({ preview: { port: 4372, strictPort: true }, logLevel: 'error' });
const browser = await chromium.launch();

for (const [scene, parts] of Object.entries(builds).filter(([k]) => !only || only === k)) {
  const ids = Object.values(parts).filter(Boolean);
  const save = { v: 2, ...parts, owned: ids, levels: Object.fromEntries(ids.map((i) => [i, 5])), onboarded: true, firstBox: true, seed: 7, lastSeen: Date.now() };
  const context = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: Number(process.env.DPR) || 1 });
  await context.addInitScript((s) => { localStorage.setItem('ball_forge_save_v1', JSON.stringify(s)); }, save);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('http://localhost:4372/?test=1');
  const tap = async (id) => {
    await page.waitForFunction((i) => window.__bf?.widgets.some((x) => x.id === i && x.enabled), id);
    const [x, y] = await page.evaluate((i) => { const v = window.__bf.view, r = window.__bf.widgets.find((x) => x.id === i); return [v.ox + (r.x + r.w / 2) * v.scale, v.oy + (r.y + r.h / 2) * v.scale]; }, id);
    await page.mouse.click(x, y);
  };
  await tap('mode-horde');
  await tap('horde-start');
  const cdp = await context.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await page.evaluate(() => { window.__bf.hordeLoad(); });
  // warm up: on a slow renderer the game steps its resolution down during the first seconds
  await page.waitForTimeout(Number(process.env.WARM) || 2000);
  const r = await page.evaluate((ms) => new Promise((done) => {
    window.__bf.hordeTimings();
    const gaps = [], alive = [];
    let long = 0, longest = 0, last = 0;
    const watch = new PerformanceObserver((l) => { for (const e of l.getEntries()) { long++; longest = Math.max(longest, e.duration); } });
    watch.observe({ entryTypes: ['longtask'] });
    const start = performance.now();
    const step = (t) => {
      if (last) gaps.push(t - last);
      last = t;
      // refill what was killed, and buy upgrades as a player would
      window.__bf.hordeLoad();
      alive.push(window.__bf.horde.alive);
      if (t - start < ms) return requestAnimationFrame(step);
      watch.disconnect();
      const ticks = window.__bf.hordeTimings().sort((a, b) => a - b);
      gaps.sort((a, b) => a - b);
      const at = (list, q) => list[Math.floor((list.length - 1) * q)];
      done({
        frames: gaps.length, fps: gaps.length / (ms / 1000), p50: at(gaps, 0.5), p95: at(gaps, 0.95), p99: at(gaps, 0.99), max: gaps[gaps.length - 1], long, longest,
        ticks: ticks.length, tick50: at(ticks, 0.5), tick95: at(ticks, 0.95), tickMax: ticks[ticks.length - 1],
        aliveAvg: alive.reduce((a, b) => a + b, 0) / alive.length, cap: window.__bf.horde.cap, kills: window.__bf.horde.kills,
        heap: performance.memory ? performance.memory.usedJSHeapSize / 1e6 : null,
      });
    };
    requestAnimationFrame(step);
  }), SECONDS * 1000);
  const f = (n) => (typeof n === 'number' ? n.toFixed(2) : n);
  console.log(`${w}x${h} ${scene} ${SECONDS}s 4xCPU | cap ${r.cap}, alive avg ${f(r.aliveAvg)}, kills ${r.kills}`);
  console.log(`  frame ms p50 ${f(r.p50)} p95 ${f(r.p95)} p99 ${f(r.p99)} max ${f(r.max)} (${f(r.fps)} fps) | long tasks ${r.long} (longest ${f(r.longest)})`);
  console.log(`  sim tick ms p50 ${f(r.tick50)} p95 ${f(r.tick95)} max ${f(r.tickMax)} (${r.ticks} ticks) | heap ${f(r.heap)} MB | errors ${errors.length}`);
  await context.close();
}

await browser.close();
await new Promise((ok) => server.httpServer.close(ok));
