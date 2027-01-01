// npm run preview_video (step 1 of 2): records store scenes from the real game in dist/ with Playwright.
//   node scripts/record_store.mjs [segment …]   → store_assets/.frames/<segment>/f0000.jpg, p0000.jpg … at 30 fps
// Every video frame is exactly 2 ticks (`?test=1&manual=1`, __bf.stepExact). The wall clock and Math.random of the page
// are fixed as well, so a scene comes out the same however long a screenshot takes. Each segment runs in a browser of
// its own and replays what leads up to it without taking pictures, so any one can be recorded alone.
// Two shots of the same tick: the full 16:9 game (f) and a 1152x1080 close-up (p) that the portrait video stacks under it.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { preview } from 'vite';

export const FRAMES = 'store_assets/.frames';
/** the order in the videos; scripts/encode_preview.mjs reads it */
export const SEGMENT_ORDER = ['fight', 'forge', 'pvp', 'final'];
export const CROP_W = 1152;

const NOW = Date.UTC(2026, 11, 12, 3); // noon in Korea: the daily keys cannot roll over
const PROFILE = { playerId: '00000000-0000-4000-8000-000000000001', nickname: 'IronForge42', snapshot: null, pool: [] };
const START = ['heavy', 'speed', 'iron', 'glass', 'vamp', 'blade', 'spike', 'turret', 'shield', 'regen'];
const common = { v: 2, onboarded: true, lastSeen: NOW, scrap: 24, season: { id: '2026-12', peakRating: 1385, peakTier: 'gold', last: null }, daily: { date: '', cleared: false }, pending: null, muted: false };
/** the seeds were picked headlessly for short fights with many clashes; the scene checks below fail if the game changes them */
const SAVES = {
  // first win still ahead: one round against Glass Pea, then the free crate
  rookie: {
    ...common, season: { id: '2026-12', peakRating: 1000, peakTier: 'bronze', last: null }, seed: 206, coins: 300, base: 'heavy', weapon1: 'saw', weapon2: 'turret', aura: 'shield', wall: null,
    owned: [...START, 'saw', 'fireball', 'lance', 'hammer', 'laser', 'shock', 'flamecloak', 'coil', 'thorns', 'lightning', 'bombwall'], levels: {},
    unlocked: 1, stage: 1, wins: 0, losses: 0, firstBox: false, checkin: { date: '', streak: 0 }, winStreak: 0, pvp: { rating: 1000, wins: 0, losses: 0, tier: 'bronze' },
  },
  // one ranked win short of Platinum
  ranked: {
    ...common, seed: 176, coins: 180, base: 'heavy', weapon1: 'saw', weapon2: 'fireball', aura: 'flamecloak', wall: 'lightning',
    owned: [...START, 'saw', 'fireball', 'flamecloak', 'lightning'], levels: { heavy: 3, saw: 3, fireball: 3, flamecloak: 3, lightning: 3 },
    unlocked: 6, stage: 5, wins: 0, losses: 0, firstBox: true, checkin: { date: '2026-12-12', streak: 4 }, winStreak: 2, pvp: { rating: 1385, wins: 15, losses: 9, tier: 'gold' },
  },
};

/** runs in the page before the game: a clock that only moves with the recording, seeded randomness, a log of drawn text */
const CONTROL = ({ now, save, profile }) => {
  localStorage.setItem('ball_forge_save_v1', JSON.stringify(save));
  localStorage.setItem('ball_forge_ghost_v1', JSON.stringify(profile));
  let ms = 0, s = 1;
  Date.now = () => now + ms;
  performance.now = () => 1000 + ms;
  window.__seed = (v) => { s = v >>> 0; };
  Math.random = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  window.AudioContext = undefined; // silent: the game copes with a browser without sound
  let texts = new Set();
  const draw = CanvasRenderingContext2D.prototype.fillText;
  CanvasRenderingContext2D.prototype.fillText = function (...a) { texts.add(String(a[0])); return draw.apply(this, a); };
  const shown = (e) => { const r = e.getBoundingClientRect(), c = getComputedStyle(e); return r.width > 0 && r.height > 0 && c.display !== 'none' && c.visibility !== 'hidden'; };

  /** one video frame: 2 ticks, one picture each so the last one is on the canvas; dashes when the fight reaches `dashAt` */
  window.__frame = (dashAt) => {
    const g = window.__bf;
    for (let i = 0; i < 2; i++) {
      const m = g.match;
      if (m.phase === 'clash' && m.tick === dashAt && !m.dashUsed && !g.modal) window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyD' }));
      texts = new Set();
      ms += 1000 / 60;
      g.stepExact(1);
    }
    const m = g.match, all = [...texts], dom = [...document.body.querySelectorAll('div, button, input')].filter(shown).map((e) => e.textContent);
    // what must never be on a recorded frame
    const bad = [...all, ...dom].filter((t) => /\bADS?\b|WATCH|\(TRIAL\)|DEFENSE REPORT|sponsor|debug|could not load/i.test(t) || /[\u1100-\u11ff\u3040-\u30ff\u3130-\u318f\u4e00-\u9fff\uac00-\ud7a3]/.test(t));
    bad.push(...g.widgets.filter((w) => /^ad-|^claim/.test(w.id)).map((w) => `widget ${w.id}`));
    if (g.modal === 'offline') bad.push('offline report');
    if (dom.length) bad.push(`page element over the game: ${dom.join(' | ')}`);
    return { screen: g.screen, modal: g.modal, phase: m.phase, round: m.round, tick: m.tick, wins: m.wins, hp: m.hp, hash: m.hash, texts: all, bad };
  };
};

const check = (cond, what) => { if (!cond) throw new Error(`scene check failed: ${what}`); };

async function open(browser, port, save) {
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1, locale: 'en-US' });
  const errors = [];
  // nothing leaves this machine; a request that tries to is a failure
  await ctx.route((url) => url.hostname !== 'localhost', (r) => { errors.push(`request to ${r.request().url()}`); return r.abort(); });
  await ctx.addInitScript(CONTROL, { now: NOW, save, profile: PROFILE });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`http://localhost:${port}/?test=1&manual=1`);
  await page.waitForFunction(() => window.__bf?.settled?.() && !document.getElementById('load'), null, { timeout: 30000 });
  await page.evaluate(() => window.__seed(7));
  return { page, errors };
}

/** `on` false: the same steps without pictures */
function camera(page, seg, on, dashAt) {
  const dir = `${FRAMES}/${seg}`;
  if (on) { rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true }); }
  const seen = new Set(), sha = createHash('sha256');
  let n = 0;
  const cam = {
    seen,
    get n() { return n; },
    get sha() { return sha.copy().digest('hex').slice(0, 16); },
    /** one frame; `x`: left edge of the close-up (default: centred on the arena) */
    async shot(x = (1920 - CROP_W) / 2) {
      const s = await page.evaluate((d) => window.__frame(d), dashAt);
      if (!on) return s;
      if (s.bad.length) throw new Error(`${seg} frame ${n}: ${s.bad.join(', ')}`);
      for (const t of s.texts) seen.add(t);
      const name = String(n++).padStart(4, '0');
      const full = await page.screenshot({ path: `${dir}/f${name}.jpg`, type: 'jpeg', quality: 94 });
      const close = await page.screenshot({ path: `${dir}/p${name}.jpg`, type: 'jpeg', quality: 94, clip: { x, y: 0, width: CROP_W, height: 1080 } });
      sha.update(full).update(close);
      return s;
    },
    async shots(count, x) { let s; for (let i = 0; i < count; i++) s = await cam.shot(x); return s; },
    async until(done, x, max = 1500) {
      for (let i = 0; i < max; i++) { const s = await cam.shot(x); if (await done(s)) return s; }
      throw new Error(`${seg}: scene never reached`);
    },
    /** every text that has to have been on screen in this segment */
    expect(...want) { for (const w of want) check([...seen].some((t) => (w instanceof RegExp ? w.test(t) : t === w)), `${seg} never showed ${w}`); },
  };
  return cam;
}

/** a real press in the middle of a canvas widget */
async function tap(page, id) {
  const at = await page.evaluate((i) => {
    const { widgets, view: v } = window.__bf, w = widgets.find((x) => x.id === i && x.enabled);
    return w ? { x: Math.round((w.x + w.w / 2) * v.scale + v.ox), y: Math.round((w.y + w.h / 2) * v.scale + v.oy) } : null;
  }, id);
  check(at, `${id} can be pressed`);
  await page.mouse.click(at.x, at.y);
}

/** the player's drag: from the ball (it always starts a round at 300, 468 of the 600 arena) out to `deg`, then release */
async function aim(page, cam, deg, frames) {
  await cam.shot(); // the arena takes its place on the first frame after the press that opened the fight
  const b = await page.evaluate(() => {
    const { widgets, view: v } = window.__bf, a = widgets.find((w) => w.id === 'arena'), k = a.w / 628;
    return { x: (a.x + 314 * k) * v.scale + v.ox, y: (a.y + 482 * k) * v.scale + v.oy };
  });
  const r = (deg * Math.PI) / 180;
  await page.mouse.move(Math.round(b.x), Math.round(b.y));
  await page.mouse.down();
  for (let i = 1; i <= frames; i++) {
    const t = i / frames, ease = 1 - (1 - t) ** 3, turn = r + (1 - ease) * 1.1;
    const end = i === frames;
    await page.mouse.move(Math.round(b.x + 260 * ease * Math.cos(end ? r : turn)), Math.round(b.y + 260 * ease * Math.sin(end ? r : turn)));
    await cam.shot();
  }
  await page.mouse.up();
}

const tail = (s) => `hp ${s.hp.map(Math.round).join('/')}, wins ${s.wins.join('-')}, hash ${s.hash}`;

/** home and check-in → first fight → VICTORY! → free crate (`fight`), then the Forge (`forge`) */
async function rookie(browser, port, want) {
  const { page, errors } = await open(browser, port, SAVES.rookie);
  const cam = camera(page, 'fight', want === 'fight', 44);
  await cam.shots(13);
  await tap(page, 'checkin');
  await cam.shots(25);
  await tap(page, 'fight');
  await aim(page, cam, -60, 14);
  const over = await cam.until((s) => s.modal === 'result');
  check(over.wins[0] === 1, 'the first fight is won');
  await cam.shots(28);
  await tap(page, 'result-box');
  await cam.shots(22);
  if (want === 'fight') {
    cam.expect('DAY 1 STREAK · TAP TO CLAIM', 'FIGHT!', 'Drag to aim · release to fire', 'DASH!', 'RAM!', 'K.O!', 'VICTORY!', /^\+\d+ coins {2}·/, 'NEW PART!');
    check(!errors.length, errors.join());
    return [cam, tail(over)];
  }

  const forge = camera(page, 'forge', true, -1);
  const right = 560; // the close-up covers the cards and both UPGRADE buttons
  const level = () => page.evaluate(() => ({ saw: window.__bf.save.levels.saw ?? 1, wall: window.__bf.save.wall, coins: window.__bf.save.coins }));
  await tap(page, 'result-forge');
  await page.evaluate(() => window.__frame(-1)); // lays the Forge out before its first picture
  await tap(page, 'tab-wall');
  await forge.shots(10, right);
  await tap(page, 'part-shards');
  await forge.shots(15, right);
  await tap(page, 'slot-weapon1');
  await forge.shots(11, right);
  const before = await level();
  await tap(page, 'up-coins');
  await forge.shots(14, right);
  await tap(page, 'up-coins');
  await forge.shots(18, right);
  const after = await level();
  check(before.wall === 'shards', 'the crate part was equipped');
  check(before.saw === 1 && after.saw === 3 && after.coins < before.coins, `two upgrades were bought (${JSON.stringify([before, after])})`);
  forge.expect('FORGE', 'UPGRADE', 'PART CRATE', /Lv 1\/5/, /Lv 2\/5/, /Lv 3\/5/, 'Shards');
  check(!errors.length, errors.join());
  return [forge, `saw Lv ${before.saw} → ${after.saw}, coins ${before.coins} → ${after.coins}`];
}

/** ranked ghost match, best of 3: lock-on and round one (`pvp`), then the end of the last round and the promotion (`final`) */
async function ranked(browser, port, want) {
  const { page, errors } = await open(browser, port, SAVES.ranked);
  const cam = camera(page, 'pvp', want === 'pvp', 50), lead = camera(page, 'pvp', false, 50);
  await lead.shot();
  await page.evaluate(() => window.__seed(3)); // the roulette then stops on NovaRivet8
  await tap(page, 'pvp');
  await lead.until(() => page.evaluate(() => window.__bf.pvp.locked));
  check((await page.evaluate(() => window.__bf.pvp.target)) === 'NovaRivet8', 'the rival is NovaRivet8');
  await cam.shots(12);
  await tap(page, 'pvp-fight');
  await aim(page, cam, -70, 12);
  const one = await cam.until((s) => s.phase === 'roundEnd');
  check(one.wins[0] === 1, 'round one is won');
  await cam.shots(20);
  if (want === 'pvp') {
    cam.expect('LOCK ON!', 'BEST OF 3', /^VS NovaRivet8/, 'DASH!', 'K.O!', 'ROUND WON!');
    check(!errors.length, errors.join());
    return [cam, tail(one)];
  }

  for (const round of [2, 3]) {
    await lead.until((s) => s.phase === 'aim' && s.round === round);
    await aim(page, lead, -70, 12);
    if (round === 2) await lead.until((s) => s.phase === 'roundEnd');
  }
  await lead.until((s) => s.tick >= 385);
  const end = camera(page, 'final', true, 50);
  const over = await end.until((s) => s.modal === 'result');
  check(over.wins.join() === '3,0', 'the match is won 3-0');
  await end.shots(34);
  end.expect('K.O!', 'PvP VICTORY!', 'PROMOTED! Platinum', /^Rating \+\d+/, /^Win streak ×3/);
  check(!errors.length, errors.join());
  return [end, tail(over)];
}

const SCENES = { fight: rookie, forge: rookie, pvp: ranked, final: ranked };

if (process.argv[1]?.endsWith('record_store.mjs')) {
  if (!existsSync('dist/index.html')) { console.error('dist/ missing: run npm run build first'); process.exit(1); }
  const segs = process.argv.length > 2 ? process.argv.slice(2) : SEGMENT_ORDER;
  const unknown = segs.filter((s) => !SCENES[s]);
  if (unknown.length) { console.error(`unknown segment ${unknown}; use ${SEGMENT_ORDER.join(' ')}`); process.exit(2); }
  const server = await preview({ preview: { port: 0, host: 'localhost' }, logLevel: 'error' });
  const { port } = server.httpServer.address();
  await Promise.all(segs.map(async (seg) => {
    const t0 = process.hrtime.bigint(), browser = await chromium.launch();
    try {
      const [cam, note] = await SCENES[seg](browser, port, seg);
      writeFileSync(`${FRAMES}/${seg}/done.json`, JSON.stringify({ frames: cam.n, sha: cam.sha, note }));
      console.log(`segment ${seg}: ${cam.n} frames (${(cam.n / 30).toFixed(1)} s), ${note}, pictures ${cam.sha}, took ${Number((process.hrtime.bigint() - t0) / 1000000000n)} s`);
    } catch (e) { process.exitCode = 1; console.error(`segment ${seg} FAILED:`, e); } finally { await browser.close(); }
  }));
  await new Promise((ok) => server.httpServer.close(ok));
}
