// ============================================================================
// SANDS AND IRON — render.mjs (Option A pipeline: Playwright -> PNG -> ffmpeg)
//
// Walks frames 0 -> 14,400 deterministically and writes frames/00001.png ...
// frames/14400.png. Each frame is rendered by calling window.__renderFrame(f)
// in the page (film/main.js, ?render=1 mode), which sets the active shot by
// absolute time f/24 and renders one composer pass. No dt, no randomness.
//
// Usage:
//   npm run dev                      # terminal 1: Vite on :5173
//   node film/render.mjs             # full 14,400 frames
//   node film/render.mjs 0 240       # test range (frames 0..240)
//   node film/render.mjs --url http://localhost:5173/film/preview.html
//
// Requires: npm i -D playwright (a Playwright Chromium, or the bundled
// @sparticuz/chromium fallback used automatically by film/browser.mjs).
// ============================================================================
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchBrowser } from './browser.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const FRAMES_DIR = join(here, 'frames');
const TOTAL = 14400;

const args = process.argv.slice(2);
let url = 'http://localhost:5173/film/preview.html?render=1';
let start = 0, end = TOTAL;
const positional = [];
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--url') url = args[++i] + (args[i].includes('?') ? '&render=1' : '?render=1');
  else positional.push(Number(args[i]));
}
if (positional.length >= 1) start = positional[0];
if (positional.length >= 2) end = positional[1];

mkdirSync(FRAMES_DIR, { recursive: true });

const browser = await launchBrowser();
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
page.on('console', (m) => { if (m.type() === 'error') console.error('[page]', m.text()); });
page.on('pageerror', (e) => console.error('[pageerror]', e.message));

await page.goto(url, { waitUntil: 'networkidle' });
await page.evaluate(() => window.__filmReady);

const t0 = Date.now();
for (let f = start; f < end; f++) {
  // Direct canvas readback (preserveDrawingBuffer is on) instead of CDP
  // Page.captureScreenshot: the compositor can serve a STALE frame under
  // CPU load, which would break frame N determinism. Readback is pure.
  const dataUrl = await page.evaluate((frame) => {
    window.__renderFrame(frame);
    return window.__film.renderer.domElement.toDataURL('image/png');
  }, f);
  const name = String(f + 1).padStart(5, '0') + '.png';
  writeFileSync(join(FRAMES_DIR, name), Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64'));
  if ((f - start + 1) % 240 === 0) {
    const done = f - start + 1, total = end - start;
    const eta = ((Date.now() - t0) / done) * (total - done) / 1000;
    console.log(`frame ${f + 1}/${end} (${((done / total) * 100).toFixed(1)}%) — ETA ${eta.toFixed(0)}s`);
  }
}
await browser.close();
console.log(`Done. ${end - start} frames in ${((Date.now() - t0) / 1000).toFixed(1)}s -> ${FRAMES_DIR}`);
console.log('Next: bash film/build_video.sh');
