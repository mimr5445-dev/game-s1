// Versions of the studio: what each one brought, and, in the Android app, downloading them and switching between them.
// The phone does the work (android/src/Phone.kt) and reports through window.studioUpdate.
import NOTES from '../updates/notes.json';
import { version } from '../package.json';
import { phone } from './device.js';

export const RELEASES = 'https://github.com/mimr5445-dev/game-s1/releases';
export const app = !!phone?.updates;
const num = (v) => v.split('.').reduce((a, x) => a * 1000 + +x, 0);
export const newer = (a, b) => num(a) > num(b);
export const auto = { get on() { return localStorage.getItem('updates:auto') !== '0'; }, set on(v) { localStorage.setItem('updates:auto', v ? '1' : '0'); } };

export const up = { version, base: version, code: 0, active: '', failed: '', have: [], index: [], checking: false, error: '', job: null, on: null };
function load() { if (!app) return; const s = JSON.parse(phone.updates()); Object.assign(up, { base: s.base, code: s.code, active: s.active, failed: s.failed, have: s.have }); parse(s.index); }
function parse(t) { try { if (t) up.index = JSON.parse(t).versions; } catch (e) { console.warn(e); } }
const tell = (what) => up.on?.(what);

/** Every version, newest first. `do`: what can be done with it on this phone. */
export function versions() {
  const all = new Map(Object.entries(NOTES).map(([v, n]) => [v, { version: v, ...n }])); for (const x of up.index) all.set(x.version, { ...all.get(x.version), ...x });
  return [...all.values()].sort((a, b) => num(b.version) - num(a.version)).map((x) => ({ ...x, do: !app ? '' : x.version === version ? 'now' : x.version === up.base ? 'base' : x.kind === 'update' && x.base === up.code ? (up.have.includes(x.version) ? 'use' : 'get') : x.kind === 'full' && x.code > up.code ? 'full' : 'past' }));
}
/** The newest version this phone can move to, if there is one. */
export const next = () => versions().find((x) => newer(x.version, version) && ['get', 'use', 'full'].includes(x.do));

const WHY = { incomplete: 'وصل الملف ناقصاً. حاول مرة أخرى.', signature: 'توقيع الملف لا يطابق توقيع التطبيق، فلم يُقبل.', storage: 'لا توجد مساحة كافية على الهاتف.', stopped: '' };
const why = (e) => WHY[e] ?? (/HTTP 404/.test(e) ? 'لم يُنشر هذا الملف بعد.' : /ENOSPC/.test(e) ? WHY.storage : 'انقطع الاتصال. تحقق من الإنترنت وحاول مرة أخرى.');
window.studioUpdate = (e) => {
  if (e.k === 'index') { up.checking = false; up.error = !e.error ? '' : /HTTP 404/.test(e.error) ? 'لم تُنشر أي إصدارات بعد.' : 'تعذر الوصول إلى صفحة الإصدارات. تحقق من الإنترنت.'; parse(e.index); up.checked = !e.error; return tell('list'); }
  if (!up.job || e.version !== up.job.version) return;
  if (e.k === 'got') { Object.assign(up.job, { n: e.n, all: e.all }); return tell('tube'); }
  if (e.k === 'ready') { Object.assign(up.job, { n: up.job.all, state: 'ready' }); up.have.push(e.version); return tell('done'); }
  if (e.k === 'error') { const t = why(e.error); up.job = t ? { ...up.job, state: 'error', error: t } : null; tell('list'); }
};
export function check() { if (!app || up.checking) return; up.checking = true; up.error = ''; tell('list'); phone.checkUpdates(); }
export function get(x) { if (up.job?.state === 'down') return; up.job = { version: x.version, state: 'down', n: 0, all: x.size }; tell('list'); phone.getUpdate(JSON.stringify({ version: x.version, url: x.url, sha256: x.sha256, size: x.size })); }
export const stop = () => phone.stopUpdate();
export const use = (v) => phone.useUpdate(v);
export function drop(v) { phone.dropUpdate(v); up.have = up.have.filter((x) => x !== v); if (up.job?.version === v) up.job = null; tell('list'); }

/** After the first screen is up: this version works. Returns a message worth showing, if any. */
export function arrived() {
  if (!app) return null; load(); phone.alive(); const was = localStorage.getItem('updates:last'); localStorage.setItem('updates:last', version); if (auto.on) setTimeout(check, 1500);
  if (up.failed) return [`لم يعمل الإصدار ${up.failed} على هذا الهاتف، فعاد التطبيق إلى ${version}.`, 'warn']; return was && was !== version ? [`أنت الآن على الإصدار ${version}`, 'ok'] : null;
}
