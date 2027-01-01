// npm run store:check: the files in store_assets/ against what CrazyGames asks for. Exit 1 on any failure.
// Covers: exact PNG sizes, and one title everywhere (listing.md, the page, the home screen).
// Videos: size, 30 fps, H.264 High, yuv420p limited range, no audio, 15–20 s, ≤ 50 MB, first frame = cover, no black frames.
// The lettering inside the cover pictures cannot be read here: look at it when a cover changes.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { VIDEOS, findFfmpeg, inspect } from './encode_preview.mjs';

const COVERS = [['cover_landscape_1920x1080.png', 1920, 1080], ['cover_portrait_800x1200.png', 800, 1200], ['cover_square_800x800.png', 800, 800], ['src/cover_portrait_1080x1620.png', 1080, 1620]];
const fails = [];

/** width and height from the header of a PNG */
function pngSize(buf) {
  if (buf.length < 24 || buf.readUInt32BE(0) !== 0x89504e47) return [0, 0];
  return [buf.readUInt32BE(16), buf.readUInt32BE(20)];
}

const read = (file, re) => re.exec(readFileSync(file, 'utf8'))?.[1]?.trim() ?? '';
const titles = { 'listing.md': read('store_assets/listing.md', /^## Title\r?\n(.+)$/m), 'index.html': read('index.html', /<title>([^<]+)<\/title>/), 'strings.ts': read('src/game/render/strings.ts', /title: '([^']+)'/) };
if (new Set(Object.values(titles).map((t) => t.toLowerCase())).size !== 1 || !titles['listing.md']) fails.push(`titles differ: ${JSON.stringify(titles)}`);
console.log(`title: ${Object.entries(titles).map(([f, t]) => `${t} (${f})`).join(', ')}`);

for (const [name, w, h] of COVERS) {
  const file = `store_assets/${name}`;
  if (!existsSync(file)) { fails.push(`${file} missing`); continue; }
  const [pw, ph] = pngSize(readFileSync(file));
  if (pw !== w || ph !== h) fails.push(`${file}: ${pw}x${ph}, not ${w}x${h}`);
  console.log(`cover ${name}: ${pw}x${ph}, ${Math.round(statSync(file).size / 1024)} KB`);
}

const ff = await findFfmpeg();
for (const r of await Promise.all(Object.values(VIDEOS).map((v) => inspect(ff, v)))) {
  fails.push(...r.fails);
  console.log(`video ${r.line} ${r.fails.length ? 'FAIL' : 'OK'}`);
}
if (fails.length) { console.error(`store FAILED:\n  ${fails.join('\n  ')}`); process.exit(1); }
console.log('store OK');
