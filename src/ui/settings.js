// Settings: versions of the studio with what each one brought, their size, and downloading them.
import { h, put, btn, ib, icon, ask, F } from './dom.js';
import { up, app, RELEASES, auto, versions, next, check, get, stop, install, drop } from '../update.js';
import { HERE, canTurn, turn, turned } from '../device.js';
import { physicsGuideDialog } from './physguide.js';

const mb = (n) => n >= 1e6 ? (n / 1e6).toFixed(n >= 1e7 ? 0 : 1) + ' م.ب' : Math.max(1, Math.round(n / 1e3)) + ' ك.ب';
const day = (d) => d ? new Date(d + 'T00:00').toLocaleDateString('ar-u-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
const PARTS = [['added', 'إضافات'], ['improved', 'تحسينات'], ['fixed', 'إصلاحات']];
export const KEYS = [['مسافة', 'تشغيل وإيقاف الفيلم'], ['→ ←', 'إطار للأمام والخلف (مع Shift ×10)'], ['Home / End', 'بداية الفيلم ونهايته'], ['S أو Ctrl+B', 'تقسيم اللقطة عند المؤشر'], ['Q / W', 'قصّ بداية اللقطة ونهايتها'], ['Ctrl+D', 'نسخ اللقطة الحالية'], ['Ctrl+Z / Ctrl+Shift+Z', 'تراجع وإعادة'], ['V', 'تبديل المنظر الحر وعدسة الكاميرا'], ['G / R', 'مقبض التحريك ومقبض التدوير'], ['K', 'مفتاح كاميرا عند المؤشر'], ['F', 'ملء الشاشة'], ['Del', 'حذف المحدد'], ['Esc', 'إلغاء أو إغلاق'], ['?', 'هذه القائمة داخل المحرر']];

/** The green tube: fills as the bytes arrive. */
function tube() {
  const fill = h('i'), pct = h('b', '0٪'), size = h('small'); const bar = h('div.tube', { role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-label': 'تحميل الإصدار' }, fill, pct);
  const set = () => { const j = up.job; if (!j) return; const f = j.all ? Math.min(1, j.n / j.all) : 0, p = Math.floor(f * 100); fill.style.width = f * 100 + '%'; pct.textContent = p + '٪'; bar.setAttribute('aria-valuenow', p); bar.classList.toggle('full', j.state === 'ready'); size.textContent = j.state === 'ready' ? `اكتمل التحميل، ${mb(j.all)}` : `${mb(j.n)} من ${mb(j.all)}`; };
  return { el: h('div.tubebox', bar, size), set };
}

export class Settings {
  constructor(a) { this.a = a; this.list = h('div.versions'); this.top = h('div.vtop'); up.on = (w) => { if (w === 'tube') this.t?.set(); else this.draw(w); };
    a.show(this.el = h('div.home.settings', h('header.hometop', ib('arrow-right', 'رجوع', () => a.home()), h('b.brand', 'الإعدادات')),
      h('main', canTurn && h('section', h('h2', 'اتجاه الشاشة'), h('p.hint', 'الثابت لا يدور مهما حرّكت الهاتف.'), h('div.acts', this.way = h('div'))), h('section', h('h2', 'التحديثات'), app && h('p.hint', 'كل تحديث يُثبَّت في التطبيق نفسه، فلا يمسه مسح الملفات المؤقتة.'), this.top), h('section', this.list),
        h('section', h('h2', 'فيزياء قابلة للبرمجة'), h('p.hint', 'استورد حزم فيزياء (.js) من قسم «حزم الفيزياء» في المكتبة لتعديل حركة العظام والسقوط والارتطام، أو حمّل الدليل وأعطه لأي نموذج ذكاء اصطناعي فيكتب لك حزمة جاهزة تماماً كما تريد.'), h('div.acts', btn('دليل تحسين الفيزياء للنماذج', 'book-open', () => physicsGuideDialog(), { cls: 'btn' }))),
        h('section', h('h2', 'اختصارات لوحة المفاتيح'), h('div.keyslist', KEYS.map(([k, d]) => h('div.krow', h('kbd', k), h('span', d))))),
        h('section.about', h('h2', 'عن التطبيق'), h('p', `الأفلام والملفات المستوردة محفوظة ${HERE} فقط، ولا يمسها تغيير الإصدار.`), h('p', h('a', { href: `${import.meta.env.BASE_URL}assets/CREDITS.txt`, target: '_blank' }, 'مصادر الشخصيات والأماكن ورخصها')))))); this.drawWay(); this.draw(); if (app && !up.checked) check(); }
  drawWay() { if (this.way) put(this.way, F.seg(turned(), [['lock', 'ثابت'], ['port', 'عمودي'], ['land', 'أفقي'], ['auto', 'يدور مع الهاتف']], (m) => { turn(m); this.drawWay(); }, 'اتجاه الشاشة')); }
  dispose() { up.on = null; }
  head() { const n = next();
    return [h('div.vnow', h('p', 'الإصدار المستخدم'), h('b', up.version), h('small', !app ? 'تعمل النسخة الأحدث دائماً في المتصفح' : up.checking ? 'يبحث عن إصدارات أحدث…' : up.error || (n ? `يتوفر الإصدار ${n.version}` : up.checked ? 'لديك أحدث إصدار' : ''))),
      app ? h('div.vacts', btn('ابحث عن تحديثات', 'refresh-cw', check, { cls: 'btn', off: up.checking }), F.check('البحث تلقائياً عند فتح التطبيق', auto.on, (v) => { auto.on = v; })) : h('a.btn.primary', { href: RELEASES, target: '_blank' }, icon('download'), 'تطبيق أندرويد')]; }
  draw(what) {
    // when a download ends, let the tube be seen reaching the end before the buttons change
    if (what === 'done') { this.t?.set(); const j = up.job; setTimeout(() => { if (up.job !== j || !up.on) return; this.draw(); this.go(j); }, 450); return; }
    this.t = null; put(this.top, this.head()); put(this.list, versions().map((x) => this.card(x)));
  }
  card(x) {
    const j = up.job?.version === x.version ? up.job : null, first = x.version === next()?.version; let act = null;
    if (j && j.state !== 'error') { this.t = tube(); this.t.set(); act = [this.t.el, j.state === 'ready' ? btn('ثبّت الآن', 'check', () => this.go(x), { cls: 'btn.primary' }) : btn('إيقاف', 'x', stop, { cls: 'btn' })]; }
    else if (x.do === 'get') act = btn(j ? 'أعد المحاولة' : `حدّث الآن · ${mb(x.load)}`, 'download', () => get(x), { cls: first ? 'btn.primary' : 'btn' });
    else if (x.do === 'use') act = [btn(`ثبّت ${x.version}`, 'check', () => this.go(x), { cls: first ? 'btn.primary' : 'btn' }), ib('trash-2', 'احذف الملف المحمّل', () => drop(x.version))];
    return h('article.ver', { class: first ? 'new' : '' }, h('header', h('h3', 'الإصدار ' + x.version), x.do === 'now' && h('span.tag', 'المستخدم الآن'), first && h('span.tag.new', 'جديد')),
      h('small', [day(x.date), x.do === 'past' && 'موجود في تطبيقك'].filter(Boolean).join(' · ')),
      act && h('div.vdo', act), (x.do === 'use' || j?.state === 'ready') && h('p.hint', 'سيسألك أندرويد عن التثبيت، وقد يطلب السماح لهذا التطبيق بتثبيت التحديثات أول مرة. اضغط «تحديث» ثم افتح التطبيق من جديد. أفلامك تبقى.'), j?.error && h('p.verr', { role: 'alert' }, j.error),
      PARTS.map(([k, n]) => x[k]?.length ? [h('h4', n), h('ul', x[k].map((t) => h('li', t)))] : null));
  }
  go(x) { if (!install(x.version)) { up.job = { version: x.version, state: 'error', error: 'تعذر فتح مثبّت أندرويد. احذف الملف المحمّل وحمّله من جديد.' }; this.draw(); } }
}
