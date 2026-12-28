// Fights with all 60 parts in the built game, so every renderer and effect runs in a real browser:
// node e2e/parts.mjs (after npm run build). 20 builds of one weapon pair, body part and wall part each.
// Also loads a v1 save and checks the migration. Fails on any page or console error.
import { mkdirSync, readFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { preview } from 'vite';

const PORT = 4319;
const server = await preview({ preview: { port: PORT, strictPort: true }, logLevel: 'error' });
const browser = await chromium.launch();
mkdirSync('e2e/out', { recursive: true });
const failures = [];

const source = readFileSync('src/game/sim/types.ts', 'utf8');
const idsOf = (name) => [...source.split(`export type ${name} =`)[1].split(';')[0].matchAll(/'(\w+)'/g)].map((m) => m[1]);
const [weapons, auras, walls] = ['WeaponId', 'AuraId', 'WallId'].map(idsOf);
const bases = idsOf('BaseId');
if (weapons.length !== 20 || auras.length !== 20 || walls.length !== 20) failures.push('expected 20 of each');

async function open(save, tag) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  // never touch the live ghost table from a test
  await context.route('https://*.supabase.co/**', (route) => route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, contentType: 'application/json', body: '[]' }));
  const page = await context.newPage();
  page.on('pageerror', (e) => failures.push(`${tag} ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') failures.push(`${tag} ${m.text()}`); });
  await context.addInitScript((s) => {
    localStorage.setItem('ball_forge_save_v1', JSON.stringify({ unlocked: 10, stage: 10, onboarded: true, quick: true, seed: 7, muted: false, ...s, lastSeen: Date.now() }));
  }, save);
  await page.goto(`http://localhost:${PORT}/`);
  await page.waitForFunction(() => window.__bf && window.__bf.widgets.length > 0);
  return { context, page };
}

const builds = weapons.map((w, i) => ({ v: 2, base: bases[i % 5], weapon1: w, weapon2: weapons[(i + 7) % 20], aura: auras[i], wall: walls[i] }));
for (let at = 0; at < builds.length; at += 5) {
  await Promise.all(builds.slice(at, at + 5).map(async (b) => {
    const { context, page } = await open({ ...b, owned: [b.weapon1, b.weapon2, b.aura, b.wall] }, b.weapon1);
    const f = await page.evaluate(() => { const v = window.__bf.view, r = window.__bf.widgets.find((x) => x.id === 'fight'); return [v.ox + (r.x + r.w / 2) * v.scale, v.oy + (r.y + r.h / 2) * v.scale]; });
    await page.mouse.click(...f);
    await page.keyboard.press('Space');
    for (let i = 1; i <= 6; i++) {
      await page.waitForTimeout(800);
      await page.screenshot({ path: `e2e/out/part-${b.weapon1}-${i}.png` });
    }
    const s = await page.evaluate(() => window.__bf.save);
    for (const k of ['weapon1', 'weapon2', 'aura', 'wall']) if (s[k] !== b[k]) failures.push(`${b.weapon1}: ${k} lost`);
    await context.close();
  }));
}

const { context, page } = await open({ v: 1, base: 'glass', weapon: 'axe', gimmick: 'web', owned: ['axe', 'web'], levels: { axe: 3 } }, 'v1');
const s = await page.evaluate(() => window.__bf.save);
if (s.v !== 2 || s.weapon1 !== 'axe' || s.weapon2 !== 'spike' || s.aura !== 'shield' || s.wall !== 'web' || s.levels.axe !== 3) failures.push(`v1 migration ${JSON.stringify(s)}`);
await context.close();

await browser.close();
await new Promise((ok) => server.httpServer.close(ok));
if (failures.length) {
  console.error(failures.join('\n'));
  process.exit(1);
}
console.log('parts: OK (60 parts, v1 migration)');
