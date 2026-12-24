// Builds the whole Android app: node android/build.mjs   ->  release/studio04.apk
// Only for people who do not have the app yet. Everybody else gets small updates: see android/update.mjs.
import { execFileSync } from 'node:child_process'; import { createHash } from 'node:crypto'; import fs from 'node:fs'; import path from 'node:path';
import { here, version, code, link, code2dex, sign } from './tools.mjs';
const out = path.join(here, 'out'), www = path.join(out, 'assets/www'), raw = path.join(out, 'raw.apk'), apk = path.join(here, '../release/studio04.apk');

fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(path.join(out, 'assets'), { recursive: true });
execFileSync('npm', ['run', 'build'], { cwd: path.join(here, '..'), stdio: 'inherit' });
fs.cpSync(path.join(here, '../dist'), www, { recursive: true }); for (const f of ['sw.js', 'media.json']) fs.rmSync(path.join(www, f), { force: true }); // only browsers need these
link(raw, { manifest: path.join(here, 'AndroidManifest.xml'), res: path.join(here, 'res'), assets: path.join(out, 'assets'), code: code(version), name: version });
code2dex(raw, path.join(here, 'src')); sign(raw, apk, true);
// Fingerprints of what this app contains, so updates carry only the difference.
const files = {}; for (const f of fs.readdirSync(www, { recursive: true }).sort()) { const p = path.join(www, f); if (fs.statSync(p).isFile()) files[f] = createHash('sha256').update(fs.readFileSync(p)).digest('hex').slice(0, 20); }
fs.writeFileSync(path.join(here, 'base.json'), JSON.stringify({ version, code: code(version), files }, null, 0) + '\n');
fs.rmSync(out, { recursive: true, force: true }); console.log(apk, (fs.statSync(apk).size / 1e6).toFixed(1) + ' MB');
