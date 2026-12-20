// ── Headless deterministic frame renderer (theatrical master) ─────────────
// Drives the REAL film page (Vite) in headless Chromium (SwiftShader WebGL2)
// and renders frames [from..to] frame-by-frame through window.__film — the
// exact code path a visitor's browser runs. PNG frames stream straight into
// FFmpeg (libx264); nothing accumulates on disk. Re-running a range is
// bit-identical (locked seed, analytic timeline).
// Usage: node scripts/render_frames.mjs <from> <to> <out.mp4> [previewDir]
// Env: FILM_URL (default http://127.0.0.1:5173), NSS_STUB_DIR (/tmp/xstub)
import puppeteer from 'puppeteer-core';
import chromium from '@sparticuz/chromium';
import { spawn, execFileSync } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';

const [from, to, out, previewDir] = [Number(process.argv[2]), Number(process.argv[3]), process.argv[4], process.argv[5]];
const url = process.env.FILM_URL || 'http://127.0.0.1:5173';
const stub = process.env.NSS_STUB_DIR || '/tmp/xstub';
const exe = await chromium.executablePath();
const browser = await puppeteer.launch({
  executablePath: exe, headless: 'shell',
  env: { ...process.env, LD_LIBRARY_PATH: stub },
  args: [...chromium.args, '--enable-unsafe-swiftshader', '--no-sandbox', '--disable-dev-shm-usage'],
});
const page = await browser.newPage();
await page.setViewport({ width: 1920, height: 1080 });
page.on('pageerror', e => console.error('PAGE ERROR:', e.message));
await page.goto(url, { waitUntil: 'networkidle0', timeout: 120000 });
await page.waitForFunction('window.__filmReady === true', { timeout: 120000 });

const ffmpegExe = process.env.FFMPEG || execFileSync('python3', ['-c', 'import imageio_ffmpeg;print(imageio_ffmpeg.get_ffmpeg_exe())']).toString().trim();
const ff = spawn(ffmpegExe, ['-y', '-f', 'image2pipe', '-framerate', '24', '-i', 'pipe:0',
  '-an', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', '-preset', 'veryfast', '-movflags', '+faststart', out],
  { stdio: ['pipe', 'ignore', 'inherit'] });
if (previewDir) mkdirSync(previewDir, { recursive: true });
const t0 = Date.now();
for (let f = from; f <= to; f++) {
  const b64 = await page.evaluate(fr => { window.__film.renderFrame(fr); return document.querySelector('#stageCanvas canvas').toDataURL('image/png').split(',')[1]; }, f);
  const buf = Buffer.from(b64, 'base64');
  if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
  if (previewDir && (f === from || f % 600 === 0)) writeFileSync(`${previewDir}/frame_${String(f).padStart(4, '0')}.png`, buf);
  if (f % 24 === 0) console.log(`frame ${f}/${to} · ${(1000 * (f - from + 1) / (Date.now() - t0)).toFixed(2)} fps`);
}
ff.stdin.end();
await new Promise((res, rej) => { ff.on('exit', c => c === 0 ? res() : rej(new Error('ffmpeg exit ' + c))); });
await browser.close();
console.log(`DONE ${from}-${to} -> ${out} in ${((Date.now() - t0) / 1000).toFixed(0)}s`);
