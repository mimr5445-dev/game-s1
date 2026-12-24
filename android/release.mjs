// Publishes what is not published yet; run by .github/workflows/release.yml. Each version becomes one GitHub release.
//   the full app   the version named in android/base.json, built from the commit written there (none written: this commit)
//   an update      the version in package.json, when it is newer than the full app
// Every release carries index.json, the list the phone reads: versions, notes, sizes, fingerprints.
import { execFileSync } from 'node:child_process'; import { createHash } from 'node:crypto'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { here, out, version, code, signerOf } from './tools.mjs';
const root = path.join(here, '..'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rel')), sh = (c, a, o = {}) => execFileSync(c, a, { cwd: root, stdio: ['ignore', 'pipe', 'inherit'], maxBuffer: 1 << 26, ...o }), text = (...a) => sh(...a).toString().trim();
const repo = process.env.GITHUB_REPOSITORY, note = (m) => console.log(`::notice title=release::${m}`), base = JSON.parse(fs.readFileSync(path.join(here, 'base.json'))), NOTES = JSON.parse(fs.readFileSync(path.join(root, 'updates/notes.json')));
const live = JSON.parse(text('gh', ['api', '--paginate', '--slurp', `repos/${repo}/releases?per_page=100`])).flat().filter((r) => !r.draft).map((r) => r.tag_name), has = (v) => live.includes('v' + v);
const get = (v, f) => { sh('gh', ['release', 'download', 'v' + v, '-R', repo, '-p', f, '-D', tmp, '--clobber']); return JSON.parse(fs.readFileSync(path.join(tmp, f))); };
const newest = live.filter((t) => /^v\d+\.\d+\.\d+$/.test(t)).map((t) => t.slice(1)).sort((a, b) => code(b) - code(a))[0]; let index = newest ? get(newest, 'index.json') : { cert: '', versions: [] };

function publish(v, kind, file, extra, commit) {
  const n = NOTES[v]; if (!n) throw new Error(`updates/notes.json has no entry for ${v}`);
  const cert = signerOf(file); if (index.cert && index.cert !== cert) throw new Error(`the signing key changed (${cert}); phones would refuse this version. Published versions use ${index.cert}`);
  const b = fs.readFileSync(file), name = path.basename(file);
  index = { cert, versions: [{ version: v, code: code(v), kind, base: code(base.version), size: b.length, sha256: createHash('sha256').update(b).digest('hex'), url: `https://github.com/${repo}/releases/download/v${v}/${name}`, ...n }, ...index.versions.filter((x) => x.version !== v)] };
  const list = path.join(tmp, 'index.json'), body = path.join(tmp, 'body.md'); fs.writeFileSync(list, JSON.stringify(index, null, 1) + '\n');
  fs.writeFileSync(body, [kind === 'full' ? `**التطبيق كاملاً (${(b.length / 1e6).toFixed(0)} ميغابايت).** يُثبَّت مرة واحدة، ثم تصل التحديثات الصغيرة من الإعدادات داخل التطبيق.` : `**تحديث (${(b.length / 1e6).toFixed(2)} ميغابايت).** حمّله من داخل التطبيق: الإعدادات، ثم التحديثات. لا يُفتح هذا الملف يدوياً.`, ...[['added', 'إضافات'], ['improved', 'تحسينات'], ['fixed', 'إصلاحات']].flatMap(([k, t]) => n[k]?.length ? [`### ${t}`, n[k].map((x) => '- ' + x).join('\n')] : [])].join('\n\n') + '\n');
  // published in one step only when every file is there, so phones never see half a release
  const make = (target) => sh('gh', ['release', 'create', 'v' + v, '-R', repo, '--title', `${kind === 'full' ? 'التطبيق' : 'تحديث'} ${v}`, '--notes-file', body, '--latest', ...target, file, list, ...extra]);
  try { make(['--target', commit]); } catch (e) { note(`tag on ${commit.slice(0, 7)} refused, using the default branch`); try { sh('gh', ['release', 'delete', 'v' + v, '-R', repo, '--yes']); } catch { /* there is none */ } make([]); }
  note(`v${v} ${kind} ${name} ${b.length} bytes, sha256 ${index.versions[0].sha256}, certificate ${cert}`);
}

const head = text('git', ['rev-parse', 'HEAD']);
if (!has(base.version)) {
  const commit = base.commit || head, tree = commit === head ? root : path.join(tmp, 'tree'); if (tree !== root) { sh('git', ['worktree', 'add', '--detach', tree, commit]); sh('npm', ['ci'], { cwd: tree, stdio: 'inherit' }); }
  const v = JSON.parse(fs.readFileSync(path.join(tree, 'package.json'))).version; if (v !== base.version) throw new Error(`${commit} is version ${v}, android/base.json says ${base.version}`);
  sh('node', ['android/build.mjs'], { cwd: tree, stdio: 'inherit' }); const o = path.join(tree, 'android/out'); fs.copyFileSync(path.join(o, 'base-files.json'), path.join(tmp, 'base-files.json'));
  publish(v, 'full', path.join(o, `studio04-${v}.apk`), [path.join(o, 'base-files.json')], commit); if (tree !== root) sh('git', ['worktree', 'remove', '--force', tree]);
}
if (code(version) > code(base.version) && !has(version)) {
  if (!fs.existsSync(path.join(tmp, 'base-files.json'))) get(base.version, 'base-files.json');
  sh('node', ['android/update.mjs', path.join(tmp, 'base-files.json')], { stdio: 'inherit' }); publish(version, 'update', path.join(out, `studio04-update-${version}.pack`), [], head);
}
note('done: ' + index.versions.map((x) => `${x.version} (${x.kind}, ${(x.size / 1e6).toFixed(2)} MB)`).join(', '));
