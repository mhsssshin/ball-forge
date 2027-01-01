// npm run preview_video (step 2 of 2): store_assets/.frames/<segment>/ (scripts/record_store.mjs) → the two store videos,
// each followed by the same checks that `npm run store:check` runs.
//   preview_landscape_1920x1080.mp4: one frame of the landscape cover, then the game
//   preview_portrait_1080x1620.mp4:  one frame of the portrait cover, then the whole game (1080x608) over a close-up of the
//                                    same tick (1080x1012); no bars and no still backdrop
// node scripts/encode_preview.mjs [landscape|portrait]
// ffmpeg: $FFMPEG, else `ffmpeg` on PATH, else the npm package ffmpeg-static if it is installed.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { FRAMES, SEGMENT_ORDER } from './record_store.mjs';

const OUT = 'store_assets';
const FPS = 30;
/** cuts are a 3-frame dissolve */
const FADE = 0.1;

export const VIDEOS = {
  landscape: { file: `${OUT}/preview_landscape_1920x1080.mp4`, cover: `${OUT}/cover_landscape_1920x1080.png`, w: 1920, h: 1080 },
  portrait: { file: `${OUT}/preview_portrait_1080x1620.mp4`, cover: `${OUT}/src/cover_portrait_1080x1620.png`, w: 1080, h: 1620 },
};
export const SSIM_MIN = 0.9;

export async function findFfmpeg() {
  const works = (bin) => !!bin && spawnSync(bin, ['-version']).status === 0;
  if (process.env.FFMPEG) {
    if (works(process.env.FFMPEG)) return process.env.FFMPEG;
    throw new Error(`FFMPEG does not run: ${process.env.FFMPEG}`);
  }
  if (works('ffmpeg')) return 'ffmpeg';
  try { const bin = (await import('ffmpeg-static')).default; if (works(bin)) return bin; } catch { /* not installed */ }
  throw new Error('ffmpeg not found: set FFMPEG to its path, or put ffmpeg on PATH');
}

/** runs ffmpeg and returns what it wrote to stderr */
function run(ff, args) {
  return new Promise((ok, fail) => {
    const p = spawn(ff, ['-hide_banner', '-nostdin', ...args]);
    let err = '';
    p.stderr.on('data', (d) => { err += d; });
    p.on('error', fail);
    p.on('close', (code) => (code === 0 ? ok(err) : fail(new Error(`ffmpeg exit ${code}: ${err.slice(-1500)}`))));
  });
}

/** reads the stream line that ffmpeg prints, so no ffprobe is needed */
export function parseProbe(text) {
  const video = text.split('\n').filter((l) => /Stream #0:\d.*Video:/.test(l));
  const v = video[0] ?? '';
  const d = /Duration: (\d+):(\d+):([\d.]+)/.exec(text), size = /, (\d{2,5})x(\d{2,5})/.exec(v), fmt = /, (yuv\w+)\(([^)]*)\)/.exec(v), codec = /Video: (\w+) \(([^)]*)\)/.exec(v);
  return {
    duration: d ? d[1] * 3600 + d[2] * 60 + Number(d[3]) : NaN,
    width: Number(size?.[1] ?? 0), height: Number(size?.[2] ?? 0),
    fps: Number(/, ([\d.]+) fps/.exec(v)?.[1] ?? 0),
    codec: codec?.[1] ?? '', profile: codec?.[2] ?? '',
    pixFmt: fmt?.[1] ?? '', range: fmt?.[2].split(',')[0] ?? '',
    videos: video.length, audios: (text.match(/Stream #0:\d.*Audio:/g) ?? []).length,
  };
}

/** everything the portal asks of a preview; `fails` is empty when the file can be uploaded */
export async function inspect(ff, { file, cover, w, h }) {
  if (!existsSync(file)) return { fails: [`${file} missing`], line: `${file}: missing` };
  const [decoded, similar] = await Promise.all([
    // decodes the whole file once: stream facts, the real frame count and black passages
    run(ff, ['-i', file, '-vf', 'blackdetect=d=0.03:pic_th=0.97:pix_th=0.08', '-an', '-f', 'null', '-']),
    // first frame against the cover, in RGB so that a range or matrix mistake would count
    run(ff, ['-i', file, '-i', cover, '-filter_complex', '[0:v]trim=end_frame=1,setpts=PTS-STARTPTS,format=rgb24[a];[1:v]format=rgb24[b];[a][b]ssim', '-frames:v', '1', '-f', 'null', '-']),
  ]);
  const p = parseProbe(decoded.split('Output #0')[0]);
  const frames = Number([...decoded.matchAll(/frame=\s*(\d+)/g)].at(-1)?.[1] ?? 0);
  const ssim = Number(/SSIM .*All:([\d.]+)/.exec(similar)?.[1] ?? 0);
  const mb = statSync(file).size / 1024 / 1024;
  const rules = [
    [p.width === w && p.height === h, `size ${p.width}x${p.height}`],
    [p.fps === FPS && Math.abs(frames / FPS - p.duration) < 0.05, `${p.fps} fps, ${frames} frames in ${p.duration} s`],
    [p.codec === 'h264' && p.profile === 'High', `codec ${p.codec} ${p.profile}`],
    [p.pixFmt === 'yuv420p' && p.range === 'tv', `format ${p.pixFmt}(${p.range})`],
    [p.videos === 1 && p.audios === 0, `${p.videos} video and ${p.audios} audio streams`],
    [p.duration >= 15 && p.duration <= 20, `length ${p.duration} s`],
    [mb <= 50, `${mb.toFixed(2)} MB`],
    [ssim >= SSIM_MIN, `first frame SSIM ${ssim}`],
    [!decoded.includes('black_start'), 'black frames'],
  ];
  const fails = rules.filter(([ok]) => !ok).map(([, what]) => `${file}: ${what}`);
  return { fails, line: `${file}: ${p.width}x${p.height}, ${p.fps} fps, ${p.codec} ${p.profile}, ${p.pixFmt}(${p.range}), ${frames} frames, ${p.duration.toFixed(2)} s, audio streams ${p.audios}, ${mb.toFixed(2)} MB, first frame SSIM ${ssim.toFixed(4)}` };
}

/** screenshots are full-range BT.601 JPEG; the videos are limited-range BT.709, and say so */
const TO_TV = 'scale=in_range=full:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p,setsar=1';

async function encode(ff, mode) {
  const v = VIDEOS[mode], kinds = mode === 'landscape' ? ['f'] : ['f', 'p'];
  const counts = SEGMENT_ORDER.map((s) => JSON.parse(readFileSync(`${FRAMES}/${s}/done.json`, 'utf8')).frames);
  const inputs = SEGMENT_ORDER.flatMap((s) => kinds.flatMap((k) => ['-framerate', String(FPS), '-i', `${FRAMES}/${s}/${k}%04d.jpg`]));
  const graph = ['[0:v]scale=out_range=tv:out_color_matrix=bt709,format=yuv420p,setsar=1,settb=AVTB,fps=30[cover]'];
  SEGMENT_ORDER.forEach((_, i) => {
    if (mode === 'landscape') return graph.push(`[${1 + i}:v]${TO_TV},settb=AVTB,fps=30[s${i}]`);
    const top = 1 + 2 * i;
    graph.push(`[${top}:v]scale=1080:608:flags=lanczos[a${i}]`, `[${top + 1}:v]scale=1080:1012:flags=lanczos[b${i}]`, `[a${i}][b${i}]vstack,${TO_TV},settb=AVTB,fps=30[s${i}]`);
  });
  let last = 's0', end = counts[0] / FPS;
  for (let i = 1; i < counts.length; i++) {
    graph.push(`[${last}][s${i}]xfade=transition=fade:duration=${FADE}:offset=${(end - FADE).toFixed(4)}[x${i}]`);
    last = `x${i}`;
    end += counts[i] / FPS - FADE;
  }
  graph.push(`[cover][${last}]concat=n=2:v=1:a=0[v]`);
  await run(ff, ['-loglevel', 'error', '-y', '-framerate', String(FPS), '-i', v.cover, ...inputs, '-filter_complex', graph.join(';'), '-map', '[v]',
    '-c:v', 'libx264', '-profile:v', 'high', '-preset', 'slow', '-crf', '17', '-pix_fmt', 'yuv420p',
    '-color_range', 'tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
    '-r', String(FPS), '-an', '-map_metadata', '-1', '-movflags', '+faststart', v.file]);
  return inspect(ff, v);
}

if (process.argv[1]?.endsWith('encode_preview.mjs')) {
  const only = process.argv[2];
  if (only && !VIDEOS[only]) { console.error('usage: node scripts/encode_preview.mjs [landscape|portrait]'); process.exit(2); }
  const missing = SEGMENT_ORDER.filter((s) => !existsSync(`${FRAMES}/${s}/done.json`));
  if (missing.length) { console.error(`frames missing: node scripts/record_store.mjs ${missing.join(' ')}`); process.exit(1); }
  const ff = await findFfmpeg();
  const results = await Promise.all(Object.keys(VIDEOS).filter((m) => !only || m === only).map((m) => encode(ff, m)));
  for (const r of results) console.log(`${r.fails.length ? 'FAIL' : 'OK  '} ${r.line}`);
  const fails = results.flatMap((r) => r.fails);
  if (fails.length) { console.error(fails.join('\n')); process.exit(1); }
}
