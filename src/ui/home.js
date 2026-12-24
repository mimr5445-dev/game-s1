// First screen: films in this browser, ready scenes, and the character lab.
import { h, put, btn, ib, icon, toast, pick, ask, modal, F } from './dom.js';
import { store, newProject, newScene, clone, uid } from '../store.js';
import { TEMPLATES } from './templates.js';
import { openProject, saveProject } from './export.js';
import { codeDialog, codeFile, saveGuide, copyGuide } from './code.js';
import { keep } from '../preload.js';
import { HERE } from '../device.js';
import { next, up } from '../update.js';
import { choose, refresh } from './library.js';
import { CHARACTERS, CLIPS, PLACES, PROPS, BASE } from '../engine/catalog.js';

export async function home(app) {
  const list = (await store.projects().catch(() => [])).sort((a, b) => b.updated - a.updated); const go = (f) => async () => { try { await f(); } catch (e) { console.error(e); toast(e.message, 'bad'); } };
  const poster = (p) => { const b = h('span.poster', icon('film')); store.asset('th:' + p.id).then((a) => { if (a) b.replaceChildren(h('img', { src: URL.createObjectURL(a.blob), alt: '' })); }).catch(() => {}); return b; }; const dur = (p) => { const s = p.scenes.reduce((a, x) => a + x.dur, 0); return `${p.scenes.length === 1 ? 'مشهد واحد' : p.scenes.length + ' مشاهد'} · ${s < 60 ? s.toFixed(0) + ' ث' : (s / 60).toFixed(1) + ' د'}`; };
  const films = h('div.films', list.map((p) => h('article', h('button.hit', { type: 'button', onclick: go(() => app.open(p)) }, poster(p), h('b', p.title), h('small', dur(p))), h('div.cacts', ib('download', 'احفظ ملف المشروع', () => saveProject(p)), ib('copy', 'تكرار', go(async () => { const c = clone(p); c.id = uid('f'); c.title += ' (نسخة)'; c.updated = Date.now(); await store.saveProject(c); app.home(); })), ib('trash-2', 'حذف', async () => { if (await ask('حذف الفيلم', `سيُحذف «${p.title}» نهائياً ${HERE.replace('على', 'من').replace('في', 'من')}.`)) { await store.removeProject(p.id); await store.removeAsset('th:' + p.id); app.home(); } })))));
  const kept = h('p.kept', { role: 'status' }); keep.on = () => { kept.textContent = keep.state === 'saving' ? `يحفظ الشخصيات والحركات على جهازك: ${Math.round(keep.f * 100)}٪` : keep.state === 'done' ? 'الشخصيات والحركات محفوظة على جهازك' : ''; }; keep.on();
  // shows that a new version is waiting, also when the answer arrives after the page
  const set = btn('الإعدادات', 'settings-2', () => app.settings(), { cls: 'btn.quiet' }), mark = () => { const n = next(); set.classList.toggle('fresh', !!n); set.lastChild.textContent = n ? 'تحديث ' + n.version : 'الإعدادات'; }; up.on = mark; mark();
  // the way from an idea to a film through any language model
  const ai = h('section.aiway', h('h2', 'فيلم من كود'), h('p.hint', 'يكتب لك أي نموذج ذكاء فيلماً كاملاً: الممثلون والحوار والكاميرات والأصوات والمونتاج.'), h('ol.steps3', h('li', h('b', 'أعطِ النموذج الدليل'), h('p', 'ملف واحد يشرح له كل ما يستطيع الاستوديو فعله.'), h('div.acts', btn('حمّل دليل المخرج', 'book-open', saveGuide, { cls: 'btn' }), btn('انسخه', 'clipboard-copy', copyGuide, { cls: 'btn.quiet' }))), h('li', h('b', 'صف له فيلمك'), h('p', '«فيلم من ثلاثة مشاهد عن رجل يفقد حقيبته في المدينة ليلاً، والنهاية حزينة.»')), h('li', h('b', 'شغّل الكود'), h('p', 'الصق ما أعطاك أو افتح الملف، فيتكوّن الفيلم ويبدأ العرض.'), h('div.acts', btn('الصق الكود', 'code-xml', () => codeDialog(app), { cls: 'btn' }), btn('افتح ملفاً', 'folder-open', go(async () => { const [f] = await pick(''); if (f) await codeFile(app, f); }), { cls: 'btn.quiet' })))));
  const drop = (e) => { if (![...(e.dataTransfer?.items || [])].some((x) => x.kind === 'file')) return; e.preventDefault(); if (e.type === 'drop') { const f = e.dataTransfer.files[0]; if (f) go(() => codeFile(app, f))(); } };
  return h('div.home', { ondragover: drop, ondrop: drop }, h('header.hometop', h('b.brand', 'ستوديو ٠٤'), h('div.grow'), btn('افتح ملف مشروع', 'folder-open', go(async () => { const [f] = await pick('.film'); if (f) app.open(await openProject(f)); }), { cls: 'btn.quiet' }), set, h('a.btn.quiet', { href: 'classic.html' }, 'الاستوديو القديم')),
    h('main', h('section.hero', h('img', { src: `${BASE}thumbs/hero.webp`, alt: '' }), h('div.herotext', h('h1', 'أخرج فيلمك'), h('p', `${CHARACTERS.length} شخصية واقعية بهياكل عظمية كاملة، و${CLIPS.length} حركة، ومدينة وأماكن تصوير. حرّك الممثلين والكاميرا كما تريد، ثم صدّر فيديو.`), h('div.acts', btn('فيلم جديد', 'plus', go(() => app.create(newProject())), { cls: 'btn.primary.big' }), btn('فيلم من كود', 'code-xml', () => codeDialog(app), { cls: 'btn.big' }), btn('مختبر الشخصيات', 'bone', go(() => app.lab()), { cls: 'btn.big' })), kept)),
      list.length ? h('section', h('h2', 'أفلامك'), films) : null,
      ai,
      h('section', h('h2', 'ابدأ من مشهد جاهز'), h('p.hint', 'مشاهد كاملة بحوار وكاميرات. افتحها وغيّر كل شيء فيها.'), h('div.films', TEMPLATES.map((t) => h('article', h('button.hit', { type: 'button', onclick: go(() => app.create(t.make())) }, h('span.poster', icon('clapperboard'), h('img', { src: `${BASE}thumbs/${t.id}.webp`, alt: '', onerror: (e) => e.target.remove() })), h('b', t.name), h('small', t.about)))))),
      h('footer', h('p', `الأفلام والملفات المستوردة محفوظة ${HERE} فقط. احفظ ملف المشروع لنقلها إلى جهاز آخر.`), h('a', { href: `${BASE}CREDITS.txt`, target: '_blank' }, 'مصادر الشخصيات والأماكن ورخصها'))));
}
