// Pictures of the horde screens for a visual check: node e2e/hordeshot.mjs [390x844] [ko] (after npm run build)
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import { preview } from 'vite';

const [w, h] = (process.argv[2] || '390x844').split('x').map(Number);
const lang = process.argv[3] || 'en';
const server = await preview({ preview: { port: 4370, strictPort: true }, logLevel: 'error' });
const browser = await chromium.launch();
mkdirSync('e2e/out', { recursive: true });
const errors = [];
const save = { v: 2, base: 'iron', weapon1: 'saw', weapon2: 'shock', aura: 'thorns', wall: 'venom', owned: ['saw', 'shock', 'thorns', 'venom'], levels: { iron: 4, saw: 4, shock: 4, thorns: 4, venom: 4 }, onboarded: true, firstBox: true, seed: 7, lastSeen: Date.now(), horde: { best: { p1: { foes: 1204, wave: 49, sec: 200, at: 1 } }, runs: 3, cleared: 1 } };

const context = await browser.newContext({ viewport: { width: w, height: h } });
await context.addInitScript((s) => { if (!localStorage.getItem('ball_forge_save_v1')) localStorage.setItem('ball_forge_save_v1', JSON.stringify(s)); }, save);
const page = await context.newPage();
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(`http://localhost:4370/?test=1&manual=1&lang=${lang}`);
await page.waitForFunction(() => window.__bf && window.__bf.widgets.some((x) => x.id === 'mode-horde'));
const step = (n) => page.evaluate((n) => window.__bf.stepExact(n), n);
const tap = async (id) => {
  await step(1);
  const [x, y] = await page.evaluate((i) => { const v = window.__bf.view, r = window.__bf.widgets.find((x) => x.id === i); if (!r) throw new Error(`no widget ${i}`); return [v.ox + (r.x + r.w / 2) * v.scale, v.oy + (r.y + r.h / 2) * v.scale]; }, id);
  await page.mouse.click(x, y);
  await step(1);
};
const shot = (name) => page.screenshot({ path: `e2e/out/horde-${w}x${h}-${lang}-${name}.png` });

await step(2); await shot('1-home');
await tap('mode-horde'); await shot('2-sheet');
await tap('horde-start');
await step(60 * 14); await shot('3-fight');
await page.evaluate(() => window.__bf.hordeGrant(1000));
await tap('horde-upgrade'); await step(8); await shot('4-rare');
await tap('horde-upgrade'); await tap('horde-upgrade'); await step(8); await shot('5-epic');
await tap('horde-tech');
await step(60 * 20); await shot('6-later');
console.log(await page.evaluate(() => JSON.stringify(window.__bf.horde)));
await tap('horde-exit'); await step(60); await shot('7-card');
await tap('horde-share'); await page.waitForTimeout(300); await shot('8-share');
console.log(await page.evaluate(() => document.getElementById('share-text').value + ' | ' + document.getElementById('share-note').textContent));
console.log('errors', errors);
await browser.close();
await new Promise((ok) => server.httpServer.close(ok));
