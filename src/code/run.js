// Runs a film script in an isolated worker and returns the film it describes. The catalogue below is all the script can see.
import api from './api.js?raw';
import { CHARACTERS, CLIPS, PLACES, PROPS, EXPRESSIONS, LOOKS } from '../engine/catalog.js';
import { MOVES, MOUNTS, RIGS, LENSES, STOCKS, FORMATS, TRANSITIONS, EASES } from '../engine/cinema.js';
import { SOUNDS } from '../engine/sounds.js';
import { FACTS, SIZES, HEIGHTS } from '../engine/facts.js';
import { GAIT_SPEED } from '../engine/actor.js';
import { MOUTH } from '../engine/lipsync.js';
import { userPacks } from '../engine/clips.js';
import { SHOTS } from '../ui/direct.js';
import { mine } from '../ui/library.js';

/** What each place sounds like underfoot, how it can be used, and its named seats and stands: x, z in metres from the middle, `face` in degrees. */
export const GROUND = {
  'bistro-day': ['stone', 'ميدان وسط المدينة ومقاهٍ. الفراغ حول المنتصف نحو 6 م في كل اتجاه، والشارع يمتد يميناً (x حتى +7) وبالقُطر أكثر من 20 م'], 'bistro-sunset': ['stone', 'الموقع نفسه عند الغروب'], 'bistro-night': ['stone', 'الموقع نفسه ليلاً بمصابيح مضاءة'],
  'wide-street': ['concrete', 'شارع مفتوح في كل اتجاه'], 'open-sky': ['sand', 'حقل مفتوح تحت سماء صافية. الفراغ حول المنتصف واسع في كل اتجاه'], 'open-sunset': ['sand', 'حقل مفتوح وقت الغروب، ضوء دافئ منخفض'], 'open-night': ['concrete', 'حقل مفتوح في الليل، إضاءة زرقاء خافتة'], amphitheatre_zanzibar_fort: ['stone', 'ساحة حجرية قديمة، نصف قطرها نحو 20 م'], hamburg_hbf: ['stone', 'بهو محطة واسع'], narrow_moonlit_road: ['concrete', 'طريق بين الحقول'], goegap_road: ['sand', 'طريق رملي مفتوح والشمس منخفضة'], dry_cracked_lake: ['sand', 'أرض مستوية بلا نهاية'],
  phalzer_forest_01: ['grass', 'غابة، ابقَ ضمن 10 م'], comfy_cafe: ['wood', 'داخل مقهى، ابقَ ضمن 3 م'], 'empty-room': ['wood', 'صالة فارغة، ابقَ ضمن 3 م'], hospital_room: ['concrete', 'غرفة عمليات، ابقَ ضمن 2.5 م'], large_corridor: ['stone', 'بهو طويل، ابقَ ضمن 4 م'],
  'set-living': ['wood', 'غرفة 7×6 م: الأريكة خلف الطاولة، والنافذة جهة اليسار', { sofa: { name: 'الأريكة', x: 0, z: -2.2, face: 0 }, sofaLeft: { name: 'يسار الأريكة', x: -0.6, z: -2.2, face: 0 }, sofaRight: { name: 'يمين الأريكة', x: 0.6, z: -2.2, face: 0 }, lounge: { name: 'كرسي الاسترخاء', x: -2.3, z: -0.9, face: 63 } }],
  'set-office': ['concrete', 'غرفة 6×5 م: مكتب في المنتصف وكرسي خلفه وكرسي أمامه', { desk: { name: 'كرسي المكتب', x: 0, z: -1, face: 0 }, visitor: { name: 'كرسي الزائر', x: 0.1, z: 1, face: 180 } }],
  'set-warehouse': ['concrete', 'مستودع 14×12 م. المنتصف خالٍ: x من -4 إلى 3، وz من -3 إلى 5'], studio: ['none', 'أرضية وخلفية محايدة بلا حدود'],
};
const PARTS = ['head', 'neck', 'upperChest', 'spine', 'hips', ...['L', 'R'].flatMap((s) => ['shoulder', 'upperArm', 'foreArm', 'hand', 'middle1', 'thigh', 'calf', 'foot', 'toe'].map((x) => x + s))];
const sexes = (a) => [a.m, a.f], named = (o, f = (v) => [v[0], v[1]]) => Object.entries(o).map(([id, v]) => ({ id, names: [].concat(f(v)).filter((x) => typeof x === 'string') }));
export const speedOf = (id) => { const F = FACTS[id]; return GAIT_SPEED[id] ? [GAIT_SPEED[id], GAIT_SPEED[id]] : F?.stride ? [F.stride[0] / F.m, (F.stride[1] ?? F.stride[0]) / F.f] : null; };
/** Everything a script may name, including what the user imported. */
export function catalogue() {
  const my = (k) => mine.filter((a) => a.kind === k).map((a) => ({ id: a.id, names: [a.title, a.name].filter(Boolean), a }));
  return {
    mouth: MOUTH,
    char: [...CHARACTERS.map((c) => ({ id: c.id, names: [c.name], sex: c.sex, h: HEIGHTS[c.id] || HEIGHTS[c.sex] })), ...my('character').map(({ a, ...x }) => ({ ...x, sex: a.sex || 'm', h: 1.72 }))],
    clip: [...CLIPS.map((c) => { const F = FACTS[c.id] || { m: 3, f: 3, at: 1, reach: 0.5 }; return { id: c.id, names: [c.name], cat: c.cat, loop: c.loop, dur: sexes(F), at: F.at, reach: F.reach, speed: c.move ? speedOf(c.id) : null }; }), ...[...userPacks.values()].flatMap((p) => Object.values(p.meta).map((m) => { const d = p.clips.get(m.id)?.duration || 3; return { id: m.id, names: [m.name], cat: 'mine', loop: false, dur: [d, d], at: d / 2, reach: 0.6, speed: null }; }))],
    place: [...PLACES.map((p) => ({ id: p.id, names: [p.name], steps: GROUND[p.id]?.[0], spots: GROUND[p.id]?.[2] })), ...['place', 'pano'].flatMap(my).map(({ a, ...x }) => x)],
    prop: [...PROPS.map((p) => ({ id: p.id, names: [p.name], size: SIZES[p.id] })), ...my('prop').map(({ a, ...x }) => x)],
    sound: [...SOUNDS.map((s) => ({ id: s.id, names: [s.name], dur: s.dur, loop: s.loop, cat: s.cat })), ...my('audio').map(({ a, ...x }) => ({ ...x, dur: a.dur || 3, loop: false, cat: 'mine' }))],
    face: named(EXPRESSIONS, (v) => [v.name]), look: named(LOOKS, (v) => [v.name]), move: [{ id: 'none', names: ['ثابتة'] }, ...named(MOVES, (v) => [v.name, v.en])], mount: named(MOUNTS), rig: named(RIGS, (v) => [v[0]]), lens: named(LENSES, (v) => [v[0]]), stock: named(STOCKS, (v) => [v[0]]), fmt: named(FORMATS, (v) => [v[0]]), tr: named(TRANSITIONS, (v) => [v]), ease: named(EASES, (v) => [v[0]]), shot: SHOTS.map(([id, a]) => ({ id, names: [a] })), part: PARTS.map((id) => ({ id, names: [] })),
  };
}

/** The script inside whatever was pasted: a whole answer of an assistant, a code block, or plain code. Line numbers stay as they are. */
export function script(text) {
  text = text.replace(/^\ufeff/, '').replace(/\r\n?/g, '\n'); const L = text.split('\n'); if (!L.some((l) => /^\s*(```|~~~)/.test(l))) return text; let on = false, any = false; const o = L.map((l) => { if (/^\s*(```|~~~)/.test(l)) { on = !on; return ''; } if (on && l.trim()) any = true; return on ? l : ''; }); return any ? o.join('\n') : text;
}
/** Words of the module system mean nothing here: `Film` is already there. */
const plain = (s) => s.replace(/^[ \t]*import\s[^\n;]*(;|$)/gm, '').replace(/^([ \t]*)export\s+default\s+/gm, '$1').replace(/^([ \t]*)export\s+(?=(const|let|var|function|class|async)\b)/gm, '$1').replace(/^[ \t]*module\.exports\s*=\s*/gm, '');
// The script gets no way to the network, to stored films or to other workers.
const LOCK = `(() => { const load = self.importScripts.bind(self), send = self.postMessage.bind(self); for (const k of ['fetch','XMLHttpRequest','WebSocket','WebSocketStream','WebTransport','EventSource','indexedDB','caches','Worker','SharedWorker','BroadcastChannel','importScripts','navigator','Notification','webkitRequestFileSystem','webkitRequestFileSystemSync','webkitResolveLocalFileSystemURL','webkitResolveLocalFileSystemSyncURL','postMessage','location','origin','cookieStore']) { for (let o = self; o; o = Object.getPrototypeOf(o)) try { delete o[k]; } catch { /* fixed */ } try { Object.defineProperty(self, k, { value: undefined, configurable: false }); } catch { /* fixed */ } } self.__go = async (url) => { try { load(url); } catch (e) { return send({ err: { msg: e.message, name: e.name, line: self.__line(e) } }); } try { await self.__run(); send({ out: self.__finish() }); } catch (e) { send({ err: { msg: String(e?.message ?? e), name: e?.name, line: e ? self.__line(e) : 0 } }); } }; const say = (...a) => send({ log: a.map((x) => { try { return typeof x === 'string' ? x : JSON.stringify(x); } catch { return String(x); } }).join(' ').slice(0, 300) }); self.console = { log: say, info: say, warn: say, error: say, debug: say, table: say, group() {}, groupEnd() {}, time() {}, timeEnd() {}, assert() {} }; })();`;

export class ScriptError extends Error { constructor(msg, line = 0) { super(msg); this.line = line; } }
/** Browser errors in words a director can use. */
function say(e) {
  const m = (e.msg || '').replace(/^.*?importScripts.*?: /, ''); let r; if ((r = m.match(/^(\w+) is not defined/))) return `الاسم «${r[1]}» غير معرّف. عرّفه قبل استخدامه (const ${r[1]} = …)`; if ((r = m.match(/^(.+) is not a function/))) return `«${r[1]}» ليس أمراً متاحاً. راجع دليل المخرج`; if ((r = m.match(/Cannot read propert(?:y|ies) of (undefined|null) \(reading '(.+)'\)/))) return `طُلب «${r[2]}» من شيء غير موجود`; if ((r = m.match(/Identifier '(.+)' has already been declared/))) return `الاسم «${r[1]}» معرّف مرتين. غيّر أحدهما`; if (/Unexpected end of input|missing \)/.test(m)) return `الكود ناقص: قوس لم يُغلق أو نُسخ جزء منه فقط (${m})`; if (e.name === 'SyntaxError') return `خطأ في كتابة الكود: ${m}`; return m;
}
/** Runs the script. Resolves to { film, notes, logs }. */
export function runScript(text, { timeout = 15000 } = {}) {
  const src = plain(script(text)); if (!src.trim()) return Promise.reject(new ScriptError('لا يوجد كود للتشغيل')); if (/\bimport\s*\(/.test(src)) return Promise.reject(new ScriptError('import() غير متاح. كل ما يحتاجه الفيلم موجود في Film', src.slice(0, src.search(/\bimport\s*\(/)).split('\n').length)); if (src.length > 3e6) return Promise.reject(new ScriptError('الكود أطول من المسموح (3 ميغابايت)'));
  const js = (s) => URL.createObjectURL(new Blob([s], { type: 'text/javascript' })); const code = js('self.__run = async () => {' + src + '\n};'); const boot = js(`self.__U = ${JSON.stringify(code)}; self.__D = ${JSON.stringify(catalogue())};\n${api}\n${LOCK}\nself.__go(self.__U);`);
  return new Promise((ok, no) => {
    const w = new Worker(boot), logs = []; const end = (f, x) => { clearTimeout(tm); w.terminate(); URL.revokeObjectURL(code); URL.revokeObjectURL(boot); f(x); }; const tm = setTimeout(() => end(no, new ScriptError('توقف الكود لأنه لم ينتهِ خلال 15 ثانية. تأكد من عدم وجود حلقة لا تنتهي')), timeout);
    let bad = null; w.onmessage = ({ data }) => { if (data.log) { if (logs.length < 100) logs.push(data.log); } else if (data.err) { bad = data.err; if (bad.line || bad.name !== 'SyntaxError') return end(no, new ScriptError(say(bad), bad.line)); place(src).then((line) => end(no, new ScriptError(say(bad), line))); } else if (data.out) { if (!data.out.film) return end(no, new ScriptError('انتهى الكود دون أن ينشئ أي مشهد. ابدأ بـ const film = Film("الاسم") ثم film.scene(…)')); end(ok, { film: data.out.film, notes: data.out.notes, logs }); } };
    w.onerror = (e) => { e.preventDefault(); end(no, new ScriptError(say({ msg: e.message, name: 'Error' }), 0)); };
  });
}
/** Line of a mistake in the writing: a worker started with the text itself reports it. The first word stops it, so nothing of the text runs. */
function place(src) {
  return new Promise((ok) => { const url = URL.createObjectURL(new Blob(['throw 0; async () => {' + src + '\n};'], { type: 'text/javascript' })), w = new Worker(url); const end = (n) => { clearTimeout(tm); w.terminate(); URL.revokeObjectURL(url); ok(n); }, tm = setTimeout(() => end(0), 1500); w.onerror = (e) => { e.preventDefault(); end(/SyntaxError/.test(e.message) ? Math.min(e.lineno || 0, src.split('\n').length) : 0); }; });
}
