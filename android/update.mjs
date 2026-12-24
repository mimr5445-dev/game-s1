// Builds one small versioned update for the installed app: node android/update.mjs
//   updates/<version>.apk     the piece Android adds to the installed app: only files that differ from it (android/base.json)
//   updates/index.json        the list of versions the updater reads
//   release/studio04-<version>.apk   the updater app with this version inside
// The version comes from package.json, its notes from updates/notes.json. Publish with a push.
import { execFileSync } from 'node:child_process'; import { createHash } from 'node:crypto'; import fs from 'node:fs'; import path from 'node:path';
import { here, version, code, link, code2dex, sign, run } from './tools.mjs';
const root = path.join(here, '..'), out = path.join(here, 'out'), dist = path.join(root, 'dist'), www = path.join(out, 'piece/www'), box = path.join(out, 'box'), up = path.join(root, 'updates');
const sha = (f) => createHash('sha256').update(fs.readFileSync(f)).digest('hex'), base = JSON.parse(fs.readFileSync(path.join(here, 'base.json'))), notes = JSON.parse(fs.readFileSync(path.join(up, 'notes.json')))[version];
if (!notes) throw new Error(`updates/notes.json has no entry for ${version}`); if (code(version) <= base.code) throw new Error('raise the version in package.json first');

fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(www, { recursive: true }); fs.mkdirSync(box, { recursive: true });
execFileSync('npm', ['run', 'build'], { cwd: root, stdio: 'inherit' });
let n = 0; for (const f of fs.readdirSync(dist, { recursive: true })) { const p = path.join(dist, f); if (!fs.statSync(p).isFile() || ['sw.js', 'media.json'].includes(f) || base.files[f] === sha(p).slice(0, 20)) continue; fs.mkdirSync(path.dirname(path.join(www, f)), { recursive: true }); fs.copyFileSync(p, path.join(www, f)); n++; }
fs.writeFileSync(path.join(www, 'version.json'), JSON.stringify({ version }));
// Android adds a piece only when it carries the version number of the installed app itself.
const raw = path.join(out, 'piece.apk'), piece = path.join(up, version + '.apk'); link(raw, { manifest: path.join(here, 'updater/split.xml'), assets: path.join(out, 'piece'), code: base.code, name: base.version });
// Like Android's own asset packs, the piece has a manifest and files only, no resource table.
run('python3', '-c', 'import sys,zipfile\ns=zipfile.ZipFile(sys.argv[1]);d=zipfile.ZipFile(sys.argv[2],"w")\nfor i in s.infolist():\n  if i.filename!="resources.arsc": d.writestr(i,s.read(i))\nd.close()', raw, raw + '.zip'); sign(raw + '.zip', piece);

const list = path.join(up, 'index.json'), old = fs.existsSync(list) ? JSON.parse(fs.readFileSync(list)).versions.filter((v) => v.version !== version) : [];
const index = { versions: [{ version, date: notes.date, base: base.code, file: version + '.apk', size: fs.statSync(piece).size, sha256: sha(piece), notes: notes.notes }, ...old] };
fs.writeFileSync(list, JSON.stringify(index, null, 1) + '\n');

fs.copyFileSync(piece, path.join(box, version + '.apk')); fs.copyFileSync(list, path.join(box, 'index.json'));
const app = path.join(out, 'updater.apk'), to = path.join(root, `release/studio04-${version}.apk`); link(app, { manifest: path.join(here, 'updater/AndroidManifest.xml'), res: path.join(here, 'updater/res'), assets: box, code: code(version), name: version });
code2dex(app, path.join(here, 'updater/src')); sign(app, to);
fs.rmSync(out, { recursive: true, force: true }); for (const f of [piece, to]) console.log(f, (fs.statSync(f).size / 1e6).toFixed(2) + ' MB'); console.log(n + ' files changed since ' + base.version);
