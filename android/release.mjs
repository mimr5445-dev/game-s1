// Publishes the version in package.json when it is not published yet; run by .github/workflows/release.yml.
// Each version is one GitHub release with
//   studio04-<version>.apk    the complete app
//   from-<older>.patch        for each of the last complete apps: what turns it into this one, so phones download little
//   index.json                the list the phone reads: versions, notes, sizes, fingerprints
import { execFileSync } from 'node:child_process'; import { createHash } from 'node:crypto'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { here, out, version, code, signerOf } from './tools.mjs'; import { make, apply } from './patch.mjs';
const FIRST = code('1.5.0'), KEEP = 5; // the first app that understands patches, and how many older apps get one
const root = path.join(here, '..'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rel')), sh = (c, a, o = {}) => execFileSync(c, a, { cwd: root, stdio: ['ignore', 'pipe', 'inherit'], maxBuffer: 1 << 26, ...o }), text = (...a) => sh(...a).toString().trim();
const repo = process.env.GITHUB_REPOSITORY, note = (m) => console.log(`::notice title=release::${m}`), n = JSON.parse(fs.readFileSync(path.join(root, 'updates/notes.json')))[version]; if (!n) throw new Error(`updates/notes.json has no entry for ${version}`);
const live = JSON.parse(text('gh', ['api', '--paginate', '--slurp', `repos/${repo}/releases?per_page=100`])).flat().filter((r) => !r.draft).map((r) => r.tag_name);
const get = (v, f) => { sh('gh', ['release', 'download', 'v' + v, '-R', repo, '-p', f, '-D', tmp, '--clobber']); return fs.readFileSync(path.join(tmp, f)); }, mb = (x) => (x / 1e6).toFixed(x > 1e7 ? 0 : 2), print = (b) => createHash('sha256').update(b).digest('hex');
if (live.includes('v' + version)) { note(`v${version} is already published`); process.exit(0); }

const newest = live.filter((t) => /^v\d+\.\d+\.\d+$/.test(t)).map((t) => t.slice(1)).sort((a, b) => code(b) - code(a))[0], index = newest ? JSON.parse(get(newest, 'index.json')) : { cert: '', versions: [] };
if (newest && code(newest) > code(version)) throw new Error(`v${newest} is newer than ${version}`);
sh('node', ['android/build.mjs'], { stdio: 'inherit' });
const name = `studio04-${version}.apk`, apk = path.join(out, name), now = fs.readFileSync(apk), cert = signerOf(apk); if (index.cert && index.cert !== cert) throw new Error(`the signing key changed (${cert}); phones would refuse this version. Published versions use ${index.cert}`);
const url = (f) => `https://github.com/${repo}/releases/download/v${version}/${f}`, patches = {}, files = [apk];
for (const x of index.versions.filter((x) => x.kind === 'full' && x.code >= FIRST).slice(0, KEEP)) {
  const old = get(x.version, path.basename(x.url)); if (print(old) !== x.sha256) throw new Error(`the published app ${x.version} is not the one in index.json`);
  const p = make(old, now); if (!apply(old, p).equals(now)) throw new Error('bad patch from ' + x.version); if (p.length > now.length * 0.8) continue;
  const f = `from-${x.version}.patch`; fs.writeFileSync(path.join(out, f), p); files.push(path.join(out, f)); patches[x.code] = { url: url(f), size: p.length, sha256: print(p) };
}
const me = { version, code: code(version), kind: 'full', size: now.length, sha256: print(now), url: url(name), patches, ...n }, list = path.join(tmp, 'index.json'), body = path.join(tmp, 'body.md');
fs.writeFileSync(list, JSON.stringify({ cert, versions: [me, ...index.versions.filter((x) => x.version !== version)] }, null, 1) + '\n');
fs.writeFileSync(body, [`**للتثبيت أول مرة حمّل \`${name}\` (${mb(now.length)} ميغابايت).** ثبّته فوق التطبيق الموجود دون حذفه لتبقى أفلامك.`, 'من لديه 1.5.0 أو أحدث يحدّث من داخل التطبيق: الإعدادات، ثم التحديثات. ملفات `patch` للتطبيق نفسه ولا تُفتح يدوياً.', ...[['added', 'إضافات'], ['improved', 'تحسينات'], ['fixed', 'إصلاحات']].flatMap(([k, t]) => n[k]?.length ? [`### ${t}`, n[k].map((x) => `- ${x}`).join('\n')] : [])].join('\n\n') + '\n');
// published in one step only when every file is there, so phones never see half a release
const create = (target) => sh('gh', ['release', 'create', 'v' + version, '-R', repo, '--title', `الإصدار ${version}`, '--notes-file', body, '--latest', ...target, ...files, list]), head = text('git', ['rev-parse', 'HEAD']);
try { create(['--target', head]); } catch { note(`tag on ${head.slice(0, 7)} refused, using the default branch`); try { sh('gh', ['release', 'delete', 'v' + version, '-R', repo, '--yes']); } catch { /* there is none */ } create([]); }
note(`v${version} ${name} ${now.length} bytes, sha256 ${me.sha256}, certificate ${cert}; patches: ${Object.entries(patches).map(([c, p]) => `${c} ${mb(p.size)} MB`).join(', ') || 'none'}`);
