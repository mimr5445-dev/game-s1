// Films from code: paste or open a script, run it, and get a finished film. Any film or scene can be read back as code.
import { h, put, btn, ib, icon, modal, toast, pick, save, F } from './dom.js';
import { runScript, script, ScriptError } from '../code/run.js';
import { buildFilm } from '../code/build.js';
import { writeFilm } from '../code/write.js';
import { guide, GUIDE_NAME } from '../code/guide.js';
import { store, uid } from '../store.js';
import { openProject } from './export.js';
import { registerMotions } from './library.js';
import { awake, touch } from '../device.js';
import { up } from '../update.js';
import suitcase from '../code/examples/suitcase.js?raw';
import homeScene from '../code/examples/home.js?raw';

const EXAMPLES = [['suitcase', 'الحقيبة: ثلاثة مشاهد', suitcase], ['home', 'المكالمة: حوار جالس', homeScene]];
const copy = async (text, done) => { try { await navigator.clipboard.writeText(text); } catch { const a = h('textarea', { value: text }); (document.querySelector('dialog[open]') || document.body).append(a); a.select(); const ok = document.execCommand('copy'); a.remove(); if (!ok) return toast('تعذّر النسخ. حدّد النص وانسخه يدوياً.', 'bad'); } toast(done, 'ok'); };
const named = (s) => String(s).replace(/[\\/:*?"<>|\n]+/g, ' ').trim() || 'فيلم';
export const saveGuide = () => save(new Blob([guide(up.version || '')], { type: 'text/markdown' }), GUIDE_NAME);
export const copyGuide = () => copy(guide(up.version || ''), 'نُسخ الدليل. الصقه في محادثة النموذج ثم اطلب فيلمك.');
const ISCODE = /\b(Film\s*\(|film\s*\.\s*scene|\.scene\s*\()/;

/** Opens a file as code; a project file opens as a film instead. */
export async function codeFile(app, file, ed) { if (/\.film$/i.test(file.name)) return app.open(await openProject(file)); if (file.size > 3e6) throw new Error('الملف أكبر من أن يكون كود فيلم'); const t = await file.text(); if (/\u0000/.test(t.slice(0, 2000))) throw new Error('هذا ليس ملف كود. اختر ملف نصي مثل js أو txt أو md'); return codeDialog(app, { ed, text: t }); }

/** `ed`: the open editor, when the code is about its film. */
export function codeDialog(app, { ed = null, text = '' } = {}) {
  const st = { scope: ed ? (text ? 'new' : 'film') : 'new', into: 'new', busy: null }; let m = null;
  const area = h('textarea.src', { dir: 'ltr', spellcheck: false, autocapitalize: 'off', autocomplete: 'off', wrap: 'off', 'aria-label': 'كود الفيلم', placeholder: "الصق هنا الكود الذي أعطاك إياه النموذج، ثم اضغط «شغّل»" }), nums = h('pre.nums', { 'aria-hidden': 'true' }), out = h('div.cout', { role: 'status' }), top = h('div.cbar'), foot = h('div.cfoot');
  const lines = (bad) => { const n = area.value.split('\n').length; if (n !== st.n || bad !== st.bad) { st.n = n; st.bad = bad; put(nums, bad ? [Array.from({ length: bad - 1 }, (_, i) => i + 1).join('\n') + (bad > 1 ? '\n' : ''), h('b', String(bad)), (bad < n ? '\n' : '') + Array.from({ length: Math.max(0, n - bad) }, (_, i) => bad + i + 1).join('\n')] : Array.from({ length: n }, (_, i) => i + 1).join('\n')); } nums.scrollTop = area.scrollTop; };
  const set = (t) => { area.value = t; area.scrollTop = 0; st.bad = 0; st.n = 0; lines(); put(out); if (st.scope === 'new') localStorage.filmcode = t.length < 5e5 ? t : ''; bars(); };
  const jump = (n) => { const L = area.value.split('\n'), a = L.slice(0, n - 1).join('\n').length + (n > 1 ? 1 : 0); area.focus(); area.setSelectionRange(a, a + (L[n - 1]?.length || 0)); area.scrollTop = Math.max(0, (n - 5) * parseFloat(getComputedStyle(area).lineHeight)); area.scrollLeft = 0; lines(n); };
  area.addEventListener('scroll', () => { nums.scrollTop = area.scrollTop; }); area.addEventListener('input', () => { lines(); if (st.scope === 'new') localStorage.filmcode = area.value.length < 5e5 ? area.value : ''; bars(); }); area.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); run(); } else if (e.key === 'Tab' && !e.shiftKey) { e.preventDefault(); area.setRangeText('  ', area.selectionStart, area.selectionEnd, 'end'); area.dispatchEvent(new Event('input')); } });
  const load = () => { const p = ed?.s.p; set(st.scope === 'film' ? writeFilm(p) : st.scope === 'scene' ? writeFilm(p, [ed.scene]) : st.scope === 'first' ? p.code : text || localStorage.filmcode || ''); };
  const paste = async () => { try { const t = await navigator.clipboard.readText(); if (!t.trim()) throw 0; st.scope = 'new'; set(t); } catch { area.focus(); toast('اضغط مطولاً داخل المربع واختر «لصق»'); } };
  const file = async () => { const [f] = await pick(''); if (!f) return; try { if (/\.film$/i.test(f.name)) { m.close(); return app.open(await openProject(f)); } if (f.size > 3e6) throw new Error('الملف أكبر من أن يكون كود فيلم'); const t = await f.text(); if (/\u0000/.test(t.slice(0, 2000))) throw new Error('هذا ليس ملف كود. اختر ملفاً نصياً مثل js أو txt'); st.scope = 'new'; set(t); toast('فُتح ' + f.name, 'ok'); } catch (e) { toast(e.message, 'bad'); } };
  const own = () => st.scope !== 'new';
  function bars() {
    const has = !!area.value.trim(), p = ed?.s.p; area.dir = area.value ? 'ltr' : 'rtl';
    put(top, ed && h('div.cscope', F.seg(st.scope, [['film', 'كود الفيلم'], ['scene', 'كود هذا المشهد'], ...(p.code ? [['first', 'الكود الأصلي']] : []), ['new', 'كود جديد']], (k) => { st.scope = k; st.into = 'new'; text = ''; load(); }, 'أي كود')), h('div.grow'), btn('ملف', 'folder-open', file, { cls: 'btn.quiet', title: 'افتح ملف كود' }), btn('لصق', 'clipboard-paste', paste, { cls: 'btn.quiet' }), has && btn('نسخ', 'copy', () => copy(area.value, 'نُسخ الكود'), { cls: 'btn.quiet' }), has && btn('حفظ', 'download', () => save(new Blob([area.value], { type: 'text/javascript' }), named(ed && own() ? p.title + (st.scope === 'scene' ? ' - ' + ed.scene.name : '') : area.value.match(/Film\(\s*(['"`])(.+?)\1/)?.[2] || 'فيلم') + '.js'), { cls: 'btn.quiet', title: 'احفظ ملف الكود' }));
    const into = ed && [['new', 'فيلم جديد'], ['add', 'أضف المشاهد إلى هذا الفيلم'], ['film', 'استبدل هذا الفيلم'], ['scene', 'استبدل هذا المشهد']]; if (ed && own() && st.into === 'new' && !st.kept) st.into = st.scope === 'scene' ? 'scene' : 'film';
    put(foot, st.busy ? btn('إلغاء', 'x', () => st.busy.abort(), { cls: 'btn' }) : [into && F.select('النتيجة', st.into, into, (v) => { st.into = v; st.kept = v === 'new'; }), btn('شغّل', 'play', run, { cls: 'btn.primary.big', off: !has, title: 'Ctrl+Enter' })]);
    if (!has && !st.busy) put(out, h('div.cempty', h('p', 'ليس لديك كود بعد؟ حمّل دليل المخرج وأعطه لأي نموذج ذكاء، ثم صف له فيلمك. سيعيد لك كوداً تلصقه هنا.'), h('div.acts', btn('حمّل دليل المخرج', 'book-open', saveGuide, { cls: 'btn' }), btn('انسخ الدليل', 'clipboard-copy', copyGuide, { cls: 'btn.quiet' }), EXAMPLES.map(([, n, c]) => btn(n, 'clapperboard', () => { st.scope = 'new'; set(c); }, { cls: 'btn.quiet', title: 'افتح كود المثال' }))))); else if (has && out.querySelector('.cempty')) put(out);
  }
  /** What to send back to the model so it can correct its code. */
  const report = (head, list) => copy(`${head}\n${list.map((x) => '- ' + (x.line ? `السطر ${x.line}: \`${(script(area.value).split('\n')[x.line - 1] || '').trim().slice(0, 160)}\`\n  ` : '') + x.msg).join('\n')}\n\nصحّح ذلك حسب دليل المخرج وأعد الكود كاملاً.`, 'نُسخت الرسالة. الصقها للنموذج الذي كتب الكود.');
  const row = (x, bad) => h('li' + (bad ? '.bad' : ''), icon('triangle-alert'), h('span', x.msg), x.line ? btn('السطر ' + x.line, null, () => jump(x.line), { cls: 'btn.sm' }) : null);
  async function run() {
    if (st.busy) return; const src = area.value; if (!src.trim()) return; const ctl = st.busy = new AbortController(), bar = h('progress', { max: 1 }), txt = h('p.meta', 'يقرأ الكود…'); put(out, bar, txt); bars(); area.readOnly = true; lines(0); ed?.vp.pause(); awake(true); let lock = null; try { lock = await navigator.wakeLock?.request('screen'); } catch { /* optional */ } let end = null;
    try {
      app.gl(); await registerMotions(); const r = await runScript(src); const p = await buildFilm(app.engine, r.film, { notes: r.notes, signal: ctl.signal, onProgress: (x) => { bar.value = x.f; txt.textContent = `المشهد ${x.i + 1} من ${x.n}: ${x.name}`; } }); if (ctl.signal.aborted) throw new DOMException('', 'AbortError'); p.code = script(src);
      const notes = r.notes.filter((x) => x.kind !== 'info'), L = p.scenes.reduce((a, s) => a + s.dur, 0); const go = () => { m.close(); show(p); }; if (!notes.length) { st.busy = null; return go(); }
      end = () => put(out, h('p.cok', icon('check'), h('span', `الفيلم جاهز: ${p.scenes.length === 1 ? 'مشهد واحد' : p.scenes.length + ' مشاهد'}، ${Math.round(L)} ثانية. ${notes.length === 1 ? 'وهناك ملاحظة' : `وهناك ${notes.length} ملاحظات`}:`)), h('ul.cnotes', notes.map((x) => row(x))), h('div.acts', btn('افتح الفيلم', 'film', go, { cls: 'btn.primary' }), btn('انسخ الملاحظات للنموذج', 'clipboard-copy', () => report('شغّلت الكود في ستوديو ٠٤ فعمل، مع هذه الملاحظات:', notes), { cls: 'btn' })));
    } catch (e) {
      if (e.name === 'AbortError') end = () => put(out, h('p.meta', 'أُلغي التشغيل.')); else { if (!(e instanceof ScriptError)) console.error(e); const x = { msg: e instanceof ScriptError ? e.message : 'تعذّر بناء الفيلم: ' + e.message, line: e.line || 0 }; end = () => { put(out, h('ul.cnotes', row(x, true)), h('div.acts', btn('انسخ الخطأ للنموذج', 'clipboard-copy', () => report('شغّلت الكود في ستوديو ٠٤ فظهر هذا الخطأ:', [x]), { cls: 'btn' }), !ISCODE.test(src) && h('p.hint', 'لا يبدو هذا كود فيلم. أعطِ النموذج دليل المخرج أولاً.'))); if (x.line) lines(x.line); }; }
    } finally { st.busy = null; awake(false); lock?.release?.(); area.readOnly = false; bars(); end?.(); if (ed) ed.vp.dirty = 3; }
  }
  /** Puts the result where it was asked for and plays it. */
  async function show(p) {
    let e = ed, at = 0; if (!ed || st.into === 'new' || app.view !== ed) e = await app.create(p); else { const q = ed.s.p; if (st.into === 'film') { Object.assign(q, { title: p.title, fps: p.fps, aspect: p.aspect, scenes: p.scenes, code: p.code }); ed.titleIn.value = q.title; } else if (st.into === 'add') { at = q.scenes.length; q.scenes.push(...p.scenes); } else { at = ed.s.i; q.scenes.splice(at, 1, ...p.scenes); } ed.s.i = at; ed.s.commit(); ed.opening = ed.open(at); }
    await e.opening; if (app.view !== e) return; e.filmPlay = p.scenes.length > 1; if (touch) e.watch(true); e.vp.seek(0); e.vp.play();
  }
  m = modal('فيلم من كود', [top, h('div.ced', { dir: 'ltr' }, nums, area), out, foot], { wide: true, onclose: () => { st.busy?.abort(); } }); m.el.classList.add('code'); load(); return m;
}
