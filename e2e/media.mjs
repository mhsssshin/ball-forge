// Hub tile art drawn with the game's own renderer: node e2e/media.mjs <outDir>
// Writes ball-forge.webp (480x480) and ball-forge-wide.webp (1200x675).
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const out = process.argv[2] ?? 'e2e/out';
mkdirSync(out, { recursive: true });
const server = await createServer({ server: { port: 4318, strictPort: true }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch();
const page = await browser.newPage();
await page.route('https://*.supabase.co/**', (route) => route.abort());
await page.goto('http://localhost:4318/');
await page.waitForFunction(() => window.__bf);

for (const [name, W, H] of [['ball-forge.webp', 480, 480], ['ball-forge-wide.webp', 1200, 675]]) {
  const url = await page.evaluate(async ([W, H]) => {
    const B = { ...(await import('/src/game/render/shapes.ts')), ...(await import('/src/game/render/balls.ts')), ...(await import('/src/game/render/weaponArt.ts')), ...(await import('/src/game/render/auraArt.ts')), ...(await import('/src/game/render/wallArt.ts')) };
    const F = await import('/src/game/render/fx.ts');
    const P = await import('/src/game/render/pvpArt.ts');
    const A = await import('/src/game/render/arena.ts');
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const c = cv.getContext('2d');
    A.drawBackdrop(c, W, H, 3);
    // the arena floor, zoomed in behind the fighters
    c.save();
    const k = Math.max(W, H) / 560;
    c.translate(W / 2 - 300 * k, H / 2 - 300 * k);
    c.scale(k, k);
    A.drawArena(c);
    c.restore();
    const s = H / 480;
    c.save();
    c.translate(W / 2, H * 0.57);
    c.scale(s, s);
    for (const [x, y, dir, color] of [[-132, 54, -0.35, '#ff6a3d'], [136, -24, Math.PI - 0.35, '#62dcf0']]) {
      for (let i = 8; i > 0; i--) {
        c.globalAlpha = 0.45 * (1 - i / 9);
        B.circle(c, x - Math.cos(dir) * i * 22, y - Math.sin(dir) * i * 22, 88 - i * 6);
        c.fillStyle = color; c.fill();
      }
    }
    c.globalAlpha = 1;
    B.star(c, 4, 6, 13, 122, 58, 0.2); B.ink(c, '#ffd23f', 7);
    B.star(c, 4, 6, 10, 74, 36, 0.6); c.fillStyle = '#fff7d6'; c.fill();
    // two big fighters, each with two weapons and a body part
    const st = { shield: 10, hp: 0.4, calm: 6, dir: -0.35 };
    const fighter = (x, y, r, look, base, aura, weapons, hurt) => {
      B.drawAura(c, aura, x, y, r, 1.2, 'under', st, false);
      B.drawBall(c, x, y, r, { base, look, hurt });
      B.drawAura(c, aura, x, y, r, 1.2, 'over', st, false);
      weapons.forEach(([id, angle], slot) => B.drawWeapon(c, id, x, y, r, { angle, timer: 0.45, slot }));
    };
    fighter(-112, 46, 86, -0.35, 'heavy', 'shield', [['blade', -0.6], ['axe', 2.75]], 0);
    fighter(116, -20, 80, Math.PI - 0.35, 'glass', 'flamecloak', [['lance', 2.7], ['turret', -0.9]], 0.7);
    B.drawWallIcon(c, 'lightning', -200, -92, 30);
    let seed = 5;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 16; i++) {
      const a = rnd() * 6.3, d = 110 + rnd() * 90, size = 7 + rnd() * 10;
      c.save(); c.translate(Math.cos(a) * d, Math.sin(a) * d * 0.8); c.rotate(rnd() * 6);
      B.poly(c, [size, 0, -size * 0.7, size * 0.6, -size * 0.5, -size * 0.7]);
      B.ink(c, i % 2 ? '#bff3ff' : '#ff9a4d', 3);
      c.restore();
    }
    F.outlined(c, 'VS', 6, -108, 66, '#ffffff');
    // the two sides wear their ranked badges
    P.drawTierBadge(c, 'gold', -176, 146, 30);
    P.drawTierBadge(c, 'master', 180, 82, 30);
    c.restore();
    F.outlined(c, 'GHOST PvP · 6 TIERS', W / 2, H * 0.94, H * 0.055, '#ffffff', W - 20);
    F.outlined(c, 'BALL FORGE', W / 2, H * 0.11, H * 0.12, '#ffd23f', W - 20);
    return cv.toDataURL('image/webp', 0.86);
  }, [W, H]);
  writeFileSync(join(out, name), Buffer.from(url.split(',')[1], 'base64'));
}
await browser.close();
await server.close();
console.log(`media written to ${out}`);
