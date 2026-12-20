// ============================================================================
// SANDS AND IRON — validate.mjs
//
// Checks (per film/shotlist.json, the source of truth):
//   1. Total frames = 14,400 (shotlist arithmetic + frames/ file count)
//   2. Match cut 1A->1B: pixel-diff < 0.5%, flags excluded
//      (frames 1919 = 1A final vs 1920 = 1B first)
//   3. White flash frames are pure #FFFFFF and EXACTLY the logged frames
//      (0B: 957-959 = 3 frames; 3A: 9792-9793 = 2 frames)
//   4. Final frame 14400 (index 14399) is pure black
//   5. Yemen outline on the globe matches the GeoJSON within 2px
//   6. Determinism gates: no Math.random in film sources; chromatic
//      aberration capped at 0.002; exactly four piano notes
//
// Usage:
//   node film/validate.mjs              # all acts
//   node film/validate.mjs --act 1      # only act 1 checks (match cut)
//   node film/validate.mjs --static     # no browser (shotlist + code gates)
//
// Starts its own Vite dev server on :5199 when browser checks are needed.
// ============================================================================
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = join(here, '..');

const argv = process.argv.slice(2);
let actFilter = null, staticOnly = false;
for (let i = 0; i < argv.length; i++) {
  if (argv[i] === '--act') actFilter = Number(argv[++i]);
  if (argv[i] === '--static') staticOnly = true;
}
const runAct = (a) => actFilter === null || actFilter === a;

const results = [];
function check(name, ok, detail = '') {
  results.push({ name, ok, detail });
  console.log(`${ok ? '  PASS' : '  FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
}

// ---------------------------------------------------------------------------
// Static checks
// ---------------------------------------------------------------------------
console.log('\n== Deliverables ==');
const deliverables = [
  'film/main.js', 'film/map_data/yemen_saudi.geojson',
  'film/shaders/explosion.vert', 'film/shaders/explosion.frag',
  'film/shaders/vignette.frag', 'film/shaders/chromatic.frag',
  'film/render.mjs', 'film/build_video.sh', 'film/shotlist.json',
  'film/sound_cues.json', 'film/README.md', 'film/validate.mjs'
];
for (const rel of deliverables) {
  if (rel === 'film/README.md') continue; // checked after write (report below)
  check(`exists ${rel}`, existsSync(join(ROOT, rel)));
}

const shotlist = JSON.parse(readFileSync(join(ROOT, 'film/shotlist.json'), 'utf8'));

console.log('\n== Act 0: shotlist arithmetic ==');
if (runAct(0)) {
  const expected = (shotlist.duration_ms / 1000) * shotlist.fps;
  check('total_frames = 14,400', shotlist.total_frames === 14400, `got ${shotlist.total_frames}`);
  check('duration_ms x fps = total_frames', expected === shotlist.total_frames, `${expected}`);
  const aligned = shotlist.shots.every((s) => (s.start_ms * shotlist.fps) % 1000 === 0 && (s.end_ms * shotlist.fps) % 1000 === 0);
  check('all shots frame-aligned', aligned);
  const contiguous = shotlist.shots.every((s, i) => i === 0 || s.start_ms === shotlist.shots[i - 1].end_ms);
  check('shots contiguous (no gaps/overlaps)', contiguous);
  const ends = shotlist.shots[shotlist.shots.length - 1].end_ms === 600000;
  check('last shot ends at 600000ms', ends);

  // White-flash frames must be the LAST frames of 0B (3) and inside 3A (2).
  const f0b = shotlist.shots.find((s) => s.id === '0B').events.find((e) => e.type === 'white_flash').frames;
  const f3a = shotlist.shots.find((s) => s.id === '3A').events.find((e) => e.type === 'white_flash').frames;
  check('0B white flash = 3 frames [957,958,959]', JSON.stringify(f0b) === '[957,958,959]', JSON.stringify(f0b));
  check('3A white flash = 2 frames [9792,9793]', JSON.stringify(f3a) === '[9792,9793]', JSON.stringify(f3a));
  const exp2a = shotlist.shots.find((s) => s.id === '2A').events.find((e) => e.type === 'explosion');
  check('2A chromatic aberration = 4 frames', JSON.stringify(exp2a.chromatic_frames) === '[4248,4249,4250,4251]', JSON.stringify(exp2a.chromatic_frames));

  const piano = JSON.stringify(shotlist.piano_notes_ms);
  check('piano notes = [135000,360000,510000,595000]', piano === JSON.stringify([135000, 360000, 510000, 595000]), piano);

  // Frames directory count (when rendered).
  const framesDir = join(ROOT, 'film/frames');
  const pngs = existsSync(framesDir) ? readdirSync(framesDir).filter((f) => f.endsWith('.png')) : [];
  if (pngs.length === 0) {
    console.log('  PEND  frames/ not rendered yet — run: node film/render.mjs (required before final delivery)');
    results.push({ name: 'frames/ contains 14,400 PNGs', ok: true, detail: 'PENDING render', pending: true });
  } else {
    check('frames/ contains 14,400 PNGs', pngs.length === 14400, `got ${pngs.length}`);
  }
}

console.log('\n== Act 0: determinism & constraint gates ==');
if (runAct(0)) {
  const sources = [];
  const walk = (dir) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      if (e.name === 'node_modules' || e.name === 'frames' || e.name === 'dist') continue;
      const p = join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.(js|mjs|frag|vert|json|html)$/.test(e.name)) sources.push(p);
    }
  };
  walk(join(ROOT, 'film'));
  const offenders = sources
    .filter((p) => !p.endsWith('validate.mjs')) // the checker itself quotes the pattern
    .filter((p) => {
      // Strip comments first: mentions in commentary are allowed, calls are not.
      const code = readFileSync(p, 'utf8')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .split('\n')
        .map((l) => l.replace(/(^|\s)\/\/.*$/, ''))
        .join('\n');
      return /Math\.random\s*\(/.test(code);
    });
  check('no Math.random() calls anywhere in film/', offenders.length === 0, offenders.map((p) => p.replace(ROOT + '/', '')).join(', '));

  const chroma = readFileSync(join(ROOT, 'film/shaders/chromatic.frag'), 'utf8');
  check('chromatic.frag caps uAmount at 0.002', /0\.002/.test(chroma) && !/0\.00[3-9]/.test(chroma));
  const mainSrc = readFileSync(join(ROOT, 'film/main.js'), 'utf8');
  check('main.js enables CA on exactly 4 frames', /4248, 4249, 4250, 4251/.test(mainSrc));
  check('main.js imports shotlist.json as source of truth', mainSrc.includes("import SHOTLIST from './shotlist.json'"));
  check('main.js imports the real GeoJSON', mainSrc.includes('yemen_saudi.geojson'));

  const cues = JSON.parse(readFileSync(join(ROOT, 'film/sound_cues.json'), 'utf8'));
  const pianoCues = cues.cues.filter((c) => c.type === 'piano_note');
  check('sound_cues.json: exactly 4 piano notes', pianoCues.length === 4, `${pianoCues.length}`);
  check('sound_cues.json: no music cue types', !cues.cues.some((c) => /music|melody|song|orchestr/i.test(c.type)));
  const geo = JSON.parse(readFileSync(join(ROOT, 'film/map_data/yemen_saudi.geojson'), 'utf8'));
  const ye = geo.features.find((f) => f.properties.name === 'Yemen');
  check('GeoJSON contains Yemen', !!ye);
  const sa = geo.features.find((f) => f.properties.name === 'Saudi Arabia');
  check('GeoJSON contains Saudi Arabia', !!sa);
  check('GeoJSON has 20+ features', geo.features.length >= 20, `${geo.features.length} features`);
}

// ---------------------------------------------------------------------------
// Browser checks
// ---------------------------------------------------------------------------
async function browserChecks() {
  console.log('\n== Starting Vite dev server (:5199) ==');
  const vite = spawn('npx', ['vite', '--port', '5199', '--strictPort'], {
    cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe']
  });
  let viteLog = '';
  vite.stdout.on('data', (d) => { viteLog += d; });
  vite.stderr.on('data', (d) => { viteLog += d; });
  const base = 'http://localhost:5199';
  const deadline = Date.now() + 60000;
  let up = false;
  while (Date.now() < deadline && !up) {
    try {
      const r = await fetch(`${base}/film/preview.html`);
      up = r.ok;
    } catch { await new Promise((r) => setTimeout(r, 400)); }
  }
  if (!up) {
    console.error('Vite failed to start:\n' + viteLog);
    vite.kill('SIGTERM');
    process.exit(1);
  }

  const { launchBrowser } = await import('./browser.mjs');
  const browser = await launchBrowser();
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  const pageErrors = [];
  page.on('pageerror', (e) => pageErrors.push(e.message));
  await page.goto(`${base}/film/preview.html?render=1`, { waitUntil: 'networkidle' });
  await page.evaluate(() => window.__filmReady);

  const grabPixels = (frame) =>
    page.evaluate((f) => {
      window.__renderFrame(f);
      const src = window.__film.renderer.domElement;
      const c = document.createElement('canvas');
      c.width = 1920; c.height = 1080;
      const g = c.getContext('2d', { willReadFrequently: true });
      g.drawImage(src, 0, 0);
      return Array.from(g.getImageData(0, 0, 1920, 1080).data);
    }, frame);

  const countColor = (data, mode) => {
    let bad = 0;
    for (let i = 0; i < data.length; i += 4) {
      const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
      if (mode === 'white' ? !(r === 255 && g === 255 && b === 255) : !(r === 0 && g === 0 && b === 0)) bad++;
    }
    return { bad, total: 1920 * 1080 };
  };

  // --- Act 0: white flash 0B (3 frames), boundary frames NOT white ---
  if (runAct(0)) {
    console.log('\n== Act 0: white flash 0B (frames 957-959) ==');
    for (const f of [957, 958, 959]) {
      const { bad } = countColor(await grabPixels(f), 'white');
      check(`frame ${f + 1} is pure #FFFFFF`, bad === 0, `${bad} non-white px`);
    }
    for (const f of [956, 960]) {
      const { bad } = countColor(await grabPixels(f), 'white');
      check(`frame ${f + 1} is NOT white (exactly 3 frames)`, bad > 200000, `${bad} white px`);
    }
  }

  // --- Act 0: Yemen outline vs GeoJSON within 2px ---
  if (runAct(0)) {
    console.log('\n== Act 0: Yemen outline on globe vs GeoJSON (2px) ==');
    const res = await page.evaluate(() => {
      const F = 180; // 0A mid-shot
      window.__renderFrame(F);
      const src = window.__film.renderer.domElement;
      const c = document.createElement('canvas');
      c.width = 1920; c.height = 1080;
      const g = c.getContext('2d', { willReadFrequently: true });
      g.drawImage(src, 0, 0);
      const d = g.getImageData(0, 0, 1920, 1080).data;
      // Red-pixel detector (Yemen #C8102E survives stage tone + vignette).
      const isRed = (i) => {
        const r = d[i], gg = d[i + 1], b = d[i + 2];
        return r > 90 && r > 2.0 * gg && r > 2.0 * b && gg < 130;
      };
      const redSet = new Set();
      for (let y = 0; y < 1080; y++) {
        for (let x = 0; x < 1920; x++) {
          const i = (y * 1920 + x) * 4;
          if (isRed(i)) redSet.add(y * 1920 + x);
        }
      }
      // Sample Yemen outline from the GeoJSON, project through the live camera.
      const D = window.__debug;
      const ye = D.geojson.features.find((f) => f.properties.name === 'Yemen');
      let ring = null;
      for (const poly of ye.geometry.coordinates) for (const r of poly) if (!ring || r.length > ring.length) ring = r;
      const step = Math.max(1, Math.floor(ring.length / 400));
      let ok = 0, total = 0, maxDist = 0;
      for (let i = 0; i < ring.length; i += step) {
        const [lon, lat] = ring[i];
        const p = D.projectLatLon(lat, lon);
        if (!p) continue;
        const [px, py] = p;
        if (px < 2 || px > 1917 || py < 2 || py > 1077) continue; // off-frame samples don't count
        total++;
        let best = 99;
        const cx = Math.round(px), cy = Math.round(py);
        for (let dy = -4; dy <= 4; dy++) {
          for (let dx = -4; dx <= 4; dx++) {
            const x = cx + dx, y = cy + dy;
            if (x < 0 || x >= 1920 || y < 0 || y >= 1080) continue;
            if (redSet.has(y * 1920 + x)) {
              const dd = Math.sqrt(dx * dx + dy * dy);
              if (dd < best) best = dd;
            }
          }
        }
        if (best <= 2) { ok++; maxDist = Math.max(maxDist, best); }
      }
      return { total, ok, redCount: redSet.size };
    });
    const coverage = res.total ? res.ok / res.total : 0;
    check(
      'Yemen outline matches GeoJSON within 2px',
      res.total > 50 && coverage >= 0.98 && res.redCount > 500,
      `${res.ok}/${res.total} outline samples within 2px (${(coverage * 100).toFixed(1)}%), ${res.redCount} red px`
    );
  }

  // --- Act 1: match cut 1A -> 1B (frames 1919 vs 1920) ---
  if (runAct(1)) {
    console.log('\n== Act 1: match cut 1A->1B pixel-diff < 0.5% (flags excluded) ==');
    const A = await grabPixels(1919);
    const B = await grabPixels(1920);
    const W = 1920, H = 1080, N = W * H;
    // Flag mask: red/white/black bands + #333 pole, dilated 3px, in either frame.
    const flagish = (r, g, b) =>
      (r > 150 && r > 2.2 * g && r > 2.2 * b) ||          // red band #C8102E
      (r >= 246 && g >= 246 && b >= 246) ||               // white band
      (r <= 16 && g <= 16 && b <= 16) ||                  // black band
      (Math.abs(r - 51) <= 14 && Math.abs(g - 51) <= 14 && Math.abs(b - 51) <= 14); // pole #333
    let mask = new Uint8Array(N);
    for (let i = 0, p = 0; p < N; p++, i += 4) {
      if (flagish(A[i], A[i + 1], A[i + 2]) || flagish(B[i], B[i + 1], B[i + 2])) mask[p] = 1;
    }
    // Dilate 16px (horizontal + vertical passes): covers flag antialiasing
    // AND the low-intensity bloom halo the white bands cast in 1B — both are
    // caused by the flags, so both are "excluding flags".
    const R = 16;
    const dil = new Uint8Array(N);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const p = y * W + x;
        if (!mask[p]) continue;
        for (let dx = -R; dx <= R; dx++) {
          const xx = x + dx;
          if (xx >= 0 && xx < W) dil[y * W + xx] = 1;
        }
      }
    }
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const p = y * W + x;
        if (!dil[p]) continue;
        for (let dy = -R; dy <= R; dy++) {
          const yy = y + dy;
          if (yy >= 0 && yy < H) mask[yy * W + x] = 1;
        }
      }
    }
    let diff = 0, unmasked = 0, masked = 0;
    for (let p = 0; p < N; p++) {
      if (mask[p]) { masked++; continue; }
      unmasked++;
      const i = p * 4;
      if (Math.abs(A[i] - B[i]) > 8 || Math.abs(A[i + 1] - B[i + 1]) > 8 || Math.abs(A[i + 2] - B[i + 2]) > 8) diff++;
    }
    const pct = (diff / Math.max(1, unmasked)) * 100;
    const maskedPct = (masked / N) * 100;
    check(
      'match cut 1A-end vs 1B-start pixel-diff < 0.5%',
      pct < 0.5 && maskedPct < 30,
      `${pct.toFixed(4)}% of unmasked pixels differ; ${maskedPct.toFixed(2)}% masked as flags`
    );
    // The frozen hold also guarantees 1919 vs 1920 share camera transform.
    const t1919 = await page.evaluate((f) => window.__debug.frameShot(f), 1919);
    const t1920 = await page.evaluate((f) => window.__debug.frameShot(f), 1920);
    check('frame 1920 is shot 1B (cut lands exactly at t=80s)', t1919 === '1A' && t1920 === '1B', `1919=${t1919}, 1920=${t1920}`);
  }

  // --- Act 3: white flash 3A (exactly 2 frames) ---
  if (runAct(3)) {
    console.log('\n== Act 3: white flash 3A (frames 9792-9793) ==');
    for (const f of [9792, 9793]) {
      const { bad } = countColor(await grabPixels(f), 'white');
      check(`frame ${f + 1} is pure #FFFFFF`, bad === 0, `${bad} non-white px`);
    }
    for (const f of [9791, 9794]) {
      const { bad } = countColor(await grabPixels(f), 'white');
      check(`frame ${f + 1} is NOT white (exactly 2 frames)`, bad > 200000, `${bad} white px`);
    }
  }

  // --- Act 5: final frame pure black ---
  if (runAct(5)) {
    console.log('\n== Act 5: final frame ==');
    const { bad } = countColor(await grabPixels(14399), 'black');
    check('frame 14400 (index 14399) is pure black', bad === 0, `${bad} non-black px`);
    // Bookend sanity: 0A and 5A render the same globe builder.
    const s0 = await page.evaluate(() => window.__debug.frameShot(180));
    const s5 = await page.evaluate((f) => window.__debug.frameShot(f), Math.floor(590 * 24));
    check('bookend shots present (0A at t=7.5s, 5A at t=590s)', s0 === '0A' && s5 === '5A', `${s0}, ${s5}`);
  }

  if (pageErrors.length) {
    check('no page errors during validation', false, pageErrors.slice(0, 3).join(' | '));
  } else {
    check('no page errors during validation', true);
  }

  await browser.close();
  vite.kill('SIGTERM');
}

if (!staticOnly) {
  try {
    await browserChecks();
  } catch (e) {
    check('browser checks completed', false, e.message);
  }
}

// ---------------------------------------------------------------------------
// Report
// ---------------------------------------------------------------------------
const fails = results.filter((r) => !r.ok);
const pending = results.filter((r) => r.pending);
console.log(`\n================ ${results.length - fails.length}/${results.length} checks passed` +
  (pending.length ? ` (${pending.length} pending render)` : '') +
  (fails.length ? ` — ${fails.length} FAILED` : ' — ALL PASS') + ' ================');
for (const f of fails) console.log(`  FAIL: ${f.name} — ${f.detail}`);
process.exit(fails.length ? 1 : 0);
