import { phone, phoneSave } from '../device.js';
const icons = import.meta.glob(['/node_modules/lucide-static/icons/{plus,play,pause,skip-back,skip-forward,undo-2,redo-2,download,upload,trash-2,copy,user-round,user-round-plus,users-round,video,clapperboard,film,map-pin,lamp-desk,lightbulb,box,armchair,type,music,mic,square,eye,smile,footprints,person-standing,zap,bone,move-3d,rotate-3d,scale-3d,camera,scissors,settings-2,sun,x,search,chevron-down,chevron-left,chevron-right,layers,maximize,maximize-2,hand,message-square-text,sparkles,target,aperture,image,arrow-right,arrow-left,check,flask-conical,library,folder-open,circle-help,mountain,drama,crosshair,refresh-cw,ellipsis,panel-right,sliders-horizontal,file-up,magnet,activity,scan-face,grip,triangle-alert,save,gauge,axis-3d,move,repeat,focus,link,code-xml,file-code,book-open,clipboard-paste,clipboard-copy,rotate-cw-square,square-split-horizontal,arrow-left-to-line,arrow-right-to-line,blend,merge,step-back,step-forward,fold-horizontal,between-vertical-start,chevrons-down-up,chevrons-up-down,minimize-2,grab,keyboard,atom,power}.svg'], { query: '?raw', import: 'default', eager: true });
const I = Object.fromEntries(Object.entries(icons).map(([k, v]) => [k.split('/').pop().slice(0, -4), v.replace(/<!--.*?-->/s, '').replace(/class="[^"]*"/, 'class="ic" aria-hidden="true"').replace('width="24"', '').replace('height="24"', '').replace('stroke-width="2"', 'stroke-width="1.75"')]));
export const icon = (n) => { const s = document.createElement('span'); s.className = 'icw'; s.innerHTML = I[n] || ''; if (!I[n]) console.warn('icon', n); return s; };

export function h(tag, props = {}, ...kids) {
  const [t, ...cls] = tag.split('.'); const e = document.createElement(t || 'div'); if (cls.length) e.className = cls.join(' ');
  if (props && (props instanceof Node || typeof props !== 'object' || Array.isArray(props))) { kids.unshift(props); props = {}; }
  for (const [k, v] of Object.entries(props || {})) { if (v == null || v === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'style' && typeof v === 'object') { for (const [a, b] of Object.entries(v)) a.startsWith('--') ? e.style.setProperty(a, b) : (e.style[a] = b); } else if (k === 'class') e.className += ' ' + v; else if (k === 'data') Object.assign(e.dataset, v); else if (k in e && k !== 'list' && k !== 'form') e[k] = v; else e.setAttribute(k, v === true ? '' : v); }
  add(e, kids); return e;
}
export function add(e, kids) { for (const k of kids.flat(9)) if (k != null && k !== false) e.append(k instanceof Node ? k : document.createTextNode(k)); return e; }
export const put = (e, ...kids) => { e.replaceChildren(); return add(e, kids); };
export const btn = (label, ic, on, o = {}) => h('button' + (o.cls ? '.' + o.cls : ''), { type: 'button', onclick: on, title: o.title || (label ? null : o.tip), 'aria-label': label ? null : o.tip || o.title, disabled: !!o.off, 'aria-pressed': o.on == null ? null : String(!!o.on) }, ic && icon(ic), label && h('span', label));
export const ib = (ic, tip, on, o = {}) => btn('', ic, on, { cls: 'ib', tip, title: tip, ...o });

let tt = null;
export function toast(msg, kind = '') { let e = document.getElementById('toast'); if (!e) { e = h('div', { id: 'toast', role: 'status' }); document.body.append(e); } e.className = 'show ' + kind; e.textContent = msg; clearTimeout(tt); tt = setTimeout(() => { e.className = ''; }, kind === 'bad' ? 6000 : 3000); }
export function modal(title, body, { wide = false, actions = [], onclose } = {}) {
  const d = h('dialog.modal' + (wide ? '.wide' : '')); const close = () => { d.close(); }; put(d, h('header', h('h2', title), ib('x', 'إغلاق', close)), h('div.mbody', body), actions.length > 0 && h('footer', actions)); d.addEventListener('close', () => { d.remove(); onclose?.(); }); d.addEventListener('pointerdown', (e) => { if (e.target === d) { const r = d.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) close(); } }); document.body.append(d); d.showModal(); return { el: d, close };
}
export const ask = (title, text, yes = 'حذف') => new Promise((ok) => { let r = false; const m = modal(title, h('p', text), { actions: [btn('إلغاء', null, () => m.close(), { cls: 'btn' }), btn(yes, null, () => { r = true; m.close(); }, { cls: 'btn.danger' })], onclose: () => ok(r) }); });
export const pick = (accept, multiple = false) => new Promise((ok) => { const i = h('input', { type: 'file', accept, multiple }); i.onchange = () => ok([...i.files]); i.click(); });
/** Hands a file to the user: a download in the browser, the phone's folders inside the app. */
export async function save(blob, name) {
  if (phone) { try { toast('يحفظ الملف…'); const uri = await phoneSave(blob, name); toast(`حُفظ في ${/^video/.test(blob.type) ? 'المعرض، مجلد Movies' : /^image/.test(blob.type) ? 'المعرض، مجلد Pictures' : 'التنزيلات'}: ${name}`, 'ok'); return uri; } catch (e) { toast(e.message, 'bad'); return null; } }
  const a = h('a', { href: URL.createObjectURL(blob), download: name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

// Form rows. `live` runs while dragging, `done` when the value is settled.
export const F = {
  range: (label, v, min, max, step, live, done, fmt = (x) => +x.toFixed(2)) => { const out = h('output', fmt(v)); const i = h('input', { type: 'range', min, max, step, value: v, 'aria-label': label, oninput: () => { out.textContent = fmt(+i.value); live(+i.value); }, onchange: () => done?.(+i.value) }); return h('label.f.range', h('span', label), out, i); },
  num: (label, v, step, on, o = {}) => { const i = h('input', { type: 'number', value: +(+v).toFixed(3), step, min: o.min, max: o.max, onchange: () => { if (i.value !== '' && Number.isFinite(+i.value)) on(+i.value); } }); return h('label.f.num', h('span', label), i); },
  text: (label, v, on, o = {}) => { const i = h(o.area ? 'textarea' : 'input', { value: v || '', placeholder: o.ph, rows: 3, onchange: () => on(i.value), oninput: () => o.live?.(i.value) }); return h('label.f', h('span', label), i); },
  select: (label, v, opts, on) => { const s = h('select', { onchange: () => on(s.value) }, opts.map(([a, b]) => h('option', { value: a, selected: String(a) === String(v) }, b))); return h('label.f', h('span', label), s); },
  color: (label, v, live, done) => { const i = h('input', { type: 'color', value: v, oninput: () => live(i.value), onchange: () => done(i.value) }); return h('label.f.inline', h('span', label), i); },
  check: (label, v, on) => { const i = h('input', { type: 'checkbox', checked: !!v, onchange: () => on(i.checked) }); return h('label.f.inline', h('span', label), i); },
  seg: (v, opts, on, label) => h('div.seg', { role: 'group', 'aria-label': label }, opts.map(([a, b, ic]) => h('button', { type: 'button', 'aria-pressed': String(a === v), onclick: () => on(a) }, ic && icon(ic), b && h('span', b)))),
};
export const time = (t, fps = 24) => { const s = Math.floor(t + 1e-6), f = Math.floor((t - s) * fps + 1e-3); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}:${String(Math.max(0, f)).padStart(2, '0')}`; };
