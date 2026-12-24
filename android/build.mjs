// Builds the whole Android app into android/out: node android/build.mjs
//   studio04-<version>.apk   everything inside, nothing compressed, so characters open straight from it
//   base-files.json          fingerprints of its files; updates carry only what differs from them
// People install this once; everything later is a small update (android/update.mjs). The workflow runs both.
import { execFileSync } from 'node:child_process'; import { createHash } from 'node:crypto'; import fs from 'node:fs'; import path from 'node:path';
import { here, out, version, code, link, code2dex, sign } from './tools.mjs';
const www = path.join(out, 'assets/www'), raw = path.join(out, 'raw.apk'), apk = path.join(out, `studio04-${version}.apk`);

fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(path.join(out, 'assets'), { recursive: true });
execFileSync('npm', ['run', 'build'], { cwd: path.join(here, '..'), stdio: 'inherit' });
fs.cpSync(path.join(here, '../dist'), www, { recursive: true }); for (const f of ['sw.js', 'media.json']) fs.rmSync(path.join(www, f), { force: true }); // only browsers need these
link(raw, { manifest: path.join(here, 'AndroidManifest.xml'), res: path.join(here, 'res'), assets: path.join(out, 'assets'), code: code(version), name: version, stored: ['webp', 'woff2', 'woff', 'glb', 'wasm'] });
code2dex(raw, path.join(here, 'src')); sign(raw, apk);
const files = {}; for (const f of fs.readdirSync(www, { recursive: true }).sort()) { const p = path.join(www, f); if (fs.statSync(p).isFile()) files[f] = createHash('sha256').update(fs.readFileSync(p)).digest('hex'); }
fs.writeFileSync(path.join(out, 'base-files.json'), JSON.stringify({ version, code: code(version), files }) + '\n'); console.log(apk, (fs.statSync(apk).size / 1e6).toFixed(1) + ' MB');
