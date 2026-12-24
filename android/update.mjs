// Builds one small update for the installed app into android/out: node android/update.mjs <base-files.json>
//   studio04-update-<version>.pack   only the files that differ from the installed app, signed with the same key
// It is an APK inside, so the phone can check the signature, but it is opened by the studio, never installed by hand.
import { execFileSync } from 'node:child_process'; import { createHash } from 'node:crypto'; import fs from 'node:fs'; import path from 'node:path';
import { here, out, version, code, link, sign } from './tools.mjs';
const root = path.join(here, '..'), dist = path.join(root, 'dist'), www = path.join(out, 'piece/www'), base = JSON.parse(fs.readFileSync(process.argv[2])), raw = path.join(out, 'piece.apk'), to = path.join(out, `studio04-update-${version}.pack`);
if (code(version) <= base.code) throw new Error(`version ${version} is not newer than the app ${base.version}`);
const sha = (f) => createHash('sha256').update(fs.readFileSync(f)).digest('hex');

fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(www, { recursive: true }); execFileSync('npm', ['run', 'build'], { cwd: root, stdio: 'inherit' });
let n = 0; for (const f of fs.readdirSync(dist, { recursive: true })) { const p = path.join(dist, f); if (!fs.statSync(p).isFile() || ['sw.js', 'media.json'].includes(f) || (f !== 'index.html' && base.files[f] === sha(p))) continue; fs.mkdirSync(path.dirname(path.join(www, f)), { recursive: true }); fs.copyFileSync(p, path.join(www, f)); n++; }
link(raw, { manifest: path.join(here, 'update.xml'), assets: path.join(out, 'piece'), code: code(version), name: version }); sign(raw, to);
console.log(to, (fs.statSync(to).size / 1e6).toFixed(2) + ' MB', `${n} files changed since ${base.version}`);
