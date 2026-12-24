// Builds the whole Android app into android/out: node android/build.mjs
//   studio04-<version>.apk   everything inside, nothing compressed, so characters open straight from it
import { execFileSync } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path';
import { here, out, version, code, link, code2dex, sign } from './tools.mjs';
const www = path.join(out, 'assets/www'), raw = path.join(out, 'raw.apk'), apk = path.join(out, `studio04-${version}.apk`);

fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(path.join(out, 'assets'), { recursive: true });
execFileSync('npm', ['run', 'build'], { cwd: path.join(here, '..'), stdio: 'inherit' });
fs.cpSync(path.join(here, '../dist'), www, { recursive: true }); for (const f of ['sw.js', 'media.json']) fs.rmSync(path.join(www, f), { force: true }); // only browsers need these
link(raw, { manifest: path.join(here, 'AndroidManifest.xml'), res: path.join(here, 'res'), assets: path.join(out, 'assets'), code: code(version), name: version, stored: ['webp', 'woff2', 'woff', 'glb', 'wasm'] });
code2dex(raw, path.join(here, 'src')); sign(raw, apk);
console.log(apk, (fs.statSync(apk).size / 1e6).toFixed(1) + ' MB');
