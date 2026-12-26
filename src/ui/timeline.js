// The timeline: the whole film from left to right. Scenes and shots on the main track, titles and sound under them, and below, folded away
// when not needed, everything the performers and the camera do in the open scene.
// With a finger the film moves under a playhead that stays in the middle; with a mouse the playhead moves.
import { h, put, icon, ib, time } from './dom.js';
import { motionName, soundName } from './library.js';
import { EXPRESSIONS } from '../engine/catalog.js';
import { MOVES, story, film } from '../engine/cinema.js';
import { offsets, LEAST } from '../engine/pieces.js';
import { camState, setTime } from './camera.js';
import { touch } from '../device.js';

const small = matchMedia('(max-width: 860px), (max-height: 520px)'), WARP = ['seg', 'mark', 'clip', 'line', 'face', 'look', 'reach', 'pose', 'phys', 'grab', 'attach', 'dyn', 'pkey'];
export class Timeline {
  constructor(ed) {
    this.ed = ed; this.fixed = touch; this.z = +localStorage.getItem('tl:z') || 0; this.el = h('div.tl', { dir: 'ltr', class: this.fixed ? 'fixed' : '' }); this.rows = h('div.tl-rows'); this.ruler = h('canvas.tl-ruler'); this.head = h('div.tl-head'); this.tag = h('div.tl-tag', { hidden: true, dir: 'rtl' }); this.drop = h('div.tl-drop', { hidden: true });
    this.body = h('div.tl-body', h('div.tl-top', h('div.tl-corner', ib('fold-horizontal', 'الفيلم كله', () => this.fit())), this.ruler), this.rows, this.fixed ? null : this.head); this.el.append(this.body, this.fixed ? this.head : '', this.tag); this.edgeTimer = 0; this.want = 0; this.handAt = 0;
    this.body.addEventListener('scroll', () => this.scrolled(), { passive: true }); this.el.addEventListener('contextmenu', (e) => e.preventDefault());
    this.ruler.addEventListener('pointerdown', (e) => { if (this.fixed) return; this.ruler.setPointerCapture(e.pointerId); const go = (x) => ed.scrub(this.snap(this.T(x.clientX))); go(e); this.ruler.addEventListener('pointermove', go); this.ruler.addEventListener('pointerup', () => this.ruler.removeEventListener('pointermove', go), { once: true }); });
    this.body.addEventListener('wheel', (e) => { if (e.ctrlKey || e.metaKey) { e.preventDefault(); this.zoomAt(this.z * Math.exp(-e.deltaY * 0.002), e.clientX); } }, { passive: false });
    // two fingers: closer or farther; a held item follows the finger instead of scrolling the page
    const gap = (e) => Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY); let pinch = null;
    // redrawing takes the touched item out of the page, and its touches then reach nobody but itself: so listen on the item
    const move = (e) => { if (this.holding) return e.cancelable && e.preventDefault(); if (!pinch || e.touches.length !== 2) return; if (e.cancelable) e.preventDefault(); pinch.to = pinch.z * gap(e) / Math.max(20, pinch.d); if (!this.zf) this.zf = requestAnimationFrame(() => { this.zf = 0; if (pinch) this.zoomAt(pinch.to); }); };
    const end = (e) => { if (!e.touches.length) for (const t of ['touchmove', 'touchend', 'touchcancel']) for (const q of held) q.removeEventListener(t, t === 'touchmove' ? move : end); if (!e.touches.length) held.clear(); if (e.touches.length < 2 && pinch) { if (pinch.to) this.zoomAt(pinch.to); pinch = null; setTimeout(() => { this.pinching = false; }, 80); } }, held = new Set();
    this.body.addEventListener('touchstart', (e) => { for (const t of e.changedTouches) if (!held.has(t.target)) { held.add(t.target); t.target.addEventListener('touchmove', move, { passive: false }); t.target.addEventListener('touchend', end); t.target.addEventListener('touchcancel', end); } if (e.touches.length === 2 && !this.holding) { pinch = { d: gap(e), z: this.z }; this.pinching = true; } }, { passive: true }); this.body.addEventListener('touchmove', () => {}, { passive: false });
    this.body.addEventListener('pointerdown', () => { if (this.fixed && ed.vp.playing) ed.vp.pause(); }, true);
    this.ro = new ResizeObserver(() => { const w = this.el.clientWidth; if (w && w !== this.w) { this.w = w; this.draw(); } else this.drawRuler(); }); this.ro.observe(this.el);
  }
  dispose() { this.ro.disconnect(); clearInterval(this.edgeTimer); }

  // ---------- time and place ----------
  get fps() { return this.ed.s.p.fps; } get lw() { return small.matches ? 44 : 150; } get wide() { return Math.max(60, (this.el.clientWidth || 360) - this.lw); }
  /** Room before the first frame, so that it can stand under the playhead. */
  get pad() { return this.fixed ? Math.round(this.wide / 2) : 14; }
  get total() { return this.ed.s.p.scenes.reduce((a, s) => a + s.dur, 0); }
  X(T) { return this.pad + T * this.z; }
  T(x) { return (x - this.body.getBoundingClientRect().left + this.body.scrollLeft - this.lw - this.pad) / this.z; }
  snap(T) { return Math.max(0, Math.min(this.total, Math.round(T * this.fps) / this.fps)); }
  setTime(T) {
    this.now = T; if (!this.z) return; if (this.fixed) { if (this.byHand || this.holding || performance.now() - this.handAt < 160) return; this.want = T * this.z; this.body.scrollLeft = this.want; this.want = this.body.scrollLeft; return; }
    this.head.style.transform = `translateX(${this.lw + this.X(T)}px)`; if (this.ed.vp.playing) { const x = this.X(T) - this.body.scrollLeft; if (x > this.wide - 40) this.body.scrollLeft += this.wide * 0.7; else if (x < 0) this.body.scrollLeft = Math.max(0, this.X(T) - 40); }
  }
  /** Brings moment T into view. */
  show(T) { if (this.fixed) { this.handAt = 0; return this.setTime(T); } const x = this.X(T) - this.body.scrollLeft; if (x < 20 || x > this.wide - 60) this.body.scrollLeft = Math.max(0, this.X(T) - this.wide * 0.3); }
  scrolled() { this.drawRuler(); if (!this.fixed || this.holding || this.pinching || Math.abs(this.body.scrollLeft - this.want) < 1.5) return; this.want = this.body.scrollLeft; this.handAt = performance.now(); this.byHand = true; this.ed.scrub(this.snap(this.body.scrollLeft / this.z)); this.byHand = false; }
  get whole() { return (this.wide - (this.fixed ? 24 : 70)) / Math.max(0.5, this.total); }
  /** The whole film in view; pressed again, close enough to cut. */
  fit() { const near = Math.abs(this.z - Math.min(400, this.whole)) < 0.5; this.zoom(near ? Math.max(60, this.whole) : this.whole); this.show(this.now || 0); }
  zoom(z) { this.z = Math.min(400, Math.max(Math.min(8, this.whole * 0.5), z)); localStorage.setItem('tl:z', this.z.toFixed(2)); this.draw(); this.ed.onzoom?.(); }
  zoomAt(z, x) { if (this.fixed || x == null) return this.zoom(z); const T = this.T(x); this.zoom(z); this.body.scrollLeft += this.X(T) - (x - this.body.getBoundingClientRect().left + this.body.scrollLeft - this.lw); }
  drawRuler() {
    const w = this.wide, c = this.ruler, pr = Math.min(2, devicePixelRatio || 1), H = 24; if (c.width !== Math.round(w * pr)) { c.width = Math.round(w * pr); c.height = H * pr; c.style.width = w + 'px'; } const g = c.getContext('2d'); g.setTransform(pr, 0, 0, pr, 0, 0); g.clearRect(0, 0, w, H); if (!this.z) return; g.fillStyle = '#9aa5aa'; g.strokeStyle = '#46525a'; g.font = '11px "IBM Plex Sans Arabic", sans-serif'; g.textBaseline = 'middle';
    const L = this.body.scrollLeft - this.pad, step = [0.5, 1, 2, 5, 10, 30, 60, 120].find((s) => s * this.z > 58) || 300, sub = step / 5; for (let k = Math.max(0, Math.floor(L / this.z / sub)); k * sub <= Math.min(this.total + 1e-6, (L + w) / this.z); k++) { const x = Math.round(k * sub * this.z - L) + 0.5, big = k % 5 === 0, t = k * sub; g.beginPath(); g.moveTo(x, big ? 15 : 20); g.lineTo(x, 24); g.stroke(); if (big) g.fillText(t < 60 ? `${+t.toFixed(1)}` : time(t, 24).slice(0, 5), x + 4, 9); }
  }

  // ---------- drawing ----------
  draw() {
    if (this.holding || !this.el.clientWidth) return; const ed = this.ed, { sel } = ed, p = ed.s.p, cur = ed.s.i, scene = ed.scene; if (!this.z) this.z = Math.max(this.fixed ? 34 : 20, Math.min(90, this.whole)); this.off = offsets(p.scenes); const top = this.body.scrollTop, total = this.total, W = this.pad + total * this.z + (this.fixed ? this.wide - this.pad : 120), R = []; this.el.style.setProperty('--lw', this.lw + 'px'); this.drawRuler();
    const row = (label, ic, items, o = {}) => { const lane = h('div.tl-lane', { style: { width: W + 'px' } }, items); let on = 0; lane.addEventListener('pointerdown', (e) => { on = e.target === lane ? e.timeStamp : 0; }); lane.addEventListener('click', (e) => { if (e.target !== lane || !on) return; if (!this.fixed) ed.scrub(this.snap(this.T(e.clientX))); o.pick ? o.pick() : ed.select(null); }); const name = h('div.tl-label', { dir: 'rtl', title: label, onclick: o.fold || o.pick || (small.matches && o.add) || null }, icon(ic), h('span', label), o.add && ib('plus', o.addTip || 'إضافة', (e) => { e.stopPropagation(); o.add(); })); R.push(h('div.tl-row', { class: o.cls || '' }, name, h('span.tl-ghost', { dir: 'rtl' }, label), lane)); return lane; };

    // scenes and shots
    row('المشاهد', 'film', p.scenes.map((s, i) => h('button.tl-scene', { type: 'button', 'aria-pressed': String(sel?.k === 'scene' && sel.id === s.id), class: i === cur ? 'cur' : '', style: { left: this.X(this.off[i]) + 'px', width: Math.max(6, s.dur * this.z - 2) + 'px' }, onclick: () => { if (this.pinching) return; ed.jump(i); ed.select({ k: 'scene', id: s.id }); } }, h('span', { dir: 'auto' }, `${i + 1}. ${s.name}`))), { cls: 'sband' });
    const S = this.shots = ed.cuts.shots(); const main = row('اللقطات', 'clapperboard', S.map((x, n) => this.shotEl(x, n)), { cls: 'main', add: () => ed.addShot(), addTip: 'لقطة جديدة من المنظر الحالي' });
    S.forEach((x, n) => { if (n) main.append(h('button.tl-joint', { type: 'button', class: (S[n - 1].i === x.i ? x.c.tr : x.d.fadeIn || S[n - 1].d.fadeOut) ? 'on' : '', 'aria-label': 'الانتقال بين اللقطتين', style: { left: this.X(x.A) + 'px' }, onclick: () => ed.cuts.joint(n) }, h('i'))); }); main.append(h('button.tl-more', { type: 'button', 'aria-label': 'مشهد جديد في النهاية', style: { left: this.X(total) + 10 + 'px' }, onclick: () => ed.cuts.add(p.scenes.length - 1) }, icon('plus')), this.drop); this.main = main;

    // titles and sounds of the whole film; what overlaps goes on a line of its own
    const all = (k) => p.scenes.flatMap((s, i) => (s[k] || []).filter((o) => !o.of).map((o) => ({ i, o, t: o.t, dur: o.over ? o.dur : Math.min(o.dur, s.dur - o.t) }))).sort((a, b) => a.t + this.off[a.i] - b.t - this.off[b.i]); const lanes = (l) => { const out = []; for (const x of l) { const a = this.off[x.i] + x.t, q = out.find((y) => { const z = y[y.length - 1]; return this.off[z.i] + z.t + z.dur <= a + 0.02; }); q ? q.push(x) : out.push([x]); } return out; };
    lanes(all('titles')).forEach((l, n) => row(n ? '' : 'النصوص', 'type', l.map((x) => this.item({ ...x, k: 'title', label: x.o.text, cls: 'title', l: 1, r: 1 })), { cls: 'over', add: n ? null : () => ed.addTitle() })); lanes(all('sounds')).forEach((l, n) => row(n ? '' : 'الصوت', 'music', l.map((x) => this.item({ ...x, k: 'sound', label: soundName(x.o.audio), cls: 'sound', l: 1, r: 1 })), { cls: 'over', add: n ? null : () => ed.addSound() }));

    // the performance in the open scene
    const open = localStorage.getItem('tl:perf') !== '0', count = scene.actors.length; row(`الأداء في «${scene.name}»`, open ? 'chevron-down' : 'chevron-left', [], { cls: 'group', fold: () => { localStorage.setItem('tl:perf', open ? '0' : '1'); this.draw(); }, pick: () => { localStorage.setItem('tl:perf', open ? '0' : '1'); this.draw(); } }); if (open) this.performance(row, scene, sel, cur);
    if (open && !count && !scene.props.length) R.push(h('div.tl-empty', { dir: 'rtl' }, h('button', { type: 'button', onclick: () => ed.openTab('character') }, icon('user-round-plus'), 'أضف ممثلاً إلى هذا المشهد')));
    put(this.rows, R); this.rows.style.width = this.lw + W + 'px'; this.body.scrollTop = top; this.setTime(ed.ft);
  }
  shotEl(x, n) {
    const { ed } = this, on = ed.sel?.k === 'cut' && ed.s.i === x.i && ed.sel.id === x.c.id, w = Math.max(3, (x.B - x.A) * this.z - 2), rate = ed.cuts.rate(x), pic = ed.thumbs.get(x.c.id); const e = h('div.tl-item.cut', { class: (on ? 'sel ' : '') + (x.i === ed.s.i ? '' : 'far'), tabIndex: 0, role: 'button', 'aria-label': `لقطة ${n + 1}، ${x.cam?.name || ''}`, style: { left: this.X(x.A) + 'px', width: w + 'px', backgroundImage: pic ? `url(${pic})` : '' } }, w > 26 && h('span', { dir: 'auto' }, x.cam?.name || ''), w > 60 && h('em', { dir: 'ltr' }, `${(x.B - x.A).toFixed(1)}s`), rate !== 1 && w > 30 && h('b.spd', { dir: 'ltr' }, rate === 0 ? '❄' : rate + '×'), on && [h('i.l'), h('i.r')]); e.dataset.n = n; x.el = e;
    e.addEventListener('keydown', (k) => { if (k.key === 'Enter') this.pickShot(x); }); this.grab(e, { tap: (ev, slow) => this.pickShot(x, slow), start: (side, ev) => (side === 'm' ? this.carryStart(x, n, e) : this.edgeStart(x, n, e, side)), move: (dx, ev, side) => (side === 'm' ? this.carryMove(ev) : this.edgeMove(dx)), end: (ok, side) => (side === 'm' ? this.carryEnd(ok) : this.edgeEnd(ok)) }); return e;
  }
  /** A new small picture of a shot, without rebuilding what a finger may be holding. */
  picture(id, pic) { const x = this.shots?.find((q) => q.c.id === id); if (x?.el) x.el.style.backgroundImage = pic ? `url(${pic})` : ''; }
  pickShot(x, keep) { const ed = this.ed; if (!keep && ed.sel?.k === 'cut' && ed.sel.id === x.c.id && ed.s.i === x.i) return ed.select(null); if (ed.ft < x.A - 1e-3 || ed.ft > x.B - 0.02) ed.go(x.A); ed.select({ k: 'cut', id: x.c.id }); }

  performance(row, scene, sel, cur) {
    const ed = this.ed, it = (l) => l.map((x) => this.item({ i: cur, ...x })), cam = ed.camNow(), moves = [...(cam?.moves || [])].sort((a, b) => a.t - b.t), tab = (t) => () => { camState.tab = t; ed.openTab('camera'); };
    const focus = [...(cam?.racks || []).map((r) => ({ k: 'rack', o: r, a: cam.id, t: r.t, dur: r.dur, label: 'تركيز: ' + (r.to ? ed.refName(r.to) : 'وسط الإطار'), cls: 'rack', l: 1, r: 1 })), ...(cam?.jolts || []).map((r) => ({ k: 'jolt', o: r, a: cam.id, t: r.t, dur: r.dur, label: 'هزّة', cls: 'jolt', r: 1 }))];
    if (cam && (cam.keys.length > 1 || moves.length || ['cam', 'key', 'move', 'rack', 'jolt', 'cut'].includes(sel?.k))) { const lanes = []; for (const m of moves) { const l = lanes.find((x) => x[x.length - 1].t + x[x.length - 1].dur <= m.t + 1e-3); if (l) l.push(m); else lanes.push([m]); } if (!lanes.length) lanes.push([]); const keys = cam.keys.map((k) => ({ k: 'key', o: k, a: cam.id, t: k.t, label: 'مفتاح', cls: 'pt cam' })); lanes.forEach((l, i) => row(i ? '' : 'حركة الكاميرا', 'video', it([...l.map((m) => ({ k: 'move', o: m, a: cam.id, t: m.t, dur: m.dur, label: MOVES[m.k]?.name, cls: 'move', l: 1, r: 1 })), ...(i || (cam.keys.length < 2 && moves.length) ? [] : keys)]), { cls: 'sub', add: i ? null : tab('moves'), addTip: 'إضافة حركة كاميرا' })); }
    if (focus.length) row('تركيز وهزّات', 'focus', it(focus), { cls: 'sub', add: tab('tech'), addTip: 'إضافة نقل تركيز أو هزّة' });
    if (scene.time?.length) row('سرعة الزمن', 'gauge', it(scene.time.map((x) => ({ k: 'time', o: x, t: x.t, dur: x.dur, label: x.rate === 0 ? 'تجميد' : Math.round(x.rate * 100) + '٪', cls: 'time', r: 1 }))), { cls: 'sub', add: tab('tech'), addTip: 'إضافة سرعة' });
    for (const a of scene.actors) {
      const open = ed.selActor === a.id, pick = () => ed.select({ k: 'actor', id: a.id }), marks = [...a.marks].sort((x, y) => x.t - y.t), act = ed.rt?.actors.get(a.id), segs = (act?.walk.seg || []).filter((s) => s.go);
      const mk = [...segs.map((s) => ({ k: 'seg', o: { id: 's' + s.t }, t: s.t, dur: s.T, label: `${motionName(act.gaitOf(s))} · ${s.v.toFixed(1)} م/ث`, cls: 'seg', fixed: true, on: () => ed.select({ k: 'mark', id: a.marks.find((m) => Math.abs(m.t - s.t) < 1e-4)?.id, a: a.id }) })), ...marks.map((m) => ({ k: 'mark', o: m, a: a.id, t: m.t, label: 'علامة وقوف', cls: 'pt mark' }))];
      row(a.name, 'person-standing', it(a.clips.map((c) => ({ k: 'clip', o: c, a: a.id, t: c.t, dur: c.dur, label: motionName(c.clip), cls: 'clip' + (c.mask === 'upper' ? ' up' : ''), l: 1, r: 1 }))), { cls: 'actor' + (open ? ' open' : ''), pick, add: () => ed.addClip(a), addTip: 'إضافة حركة' }); if (!open && !segs.length && !(a.lines || []).length) continue;
      if (open || segs.length) row('المسار', 'footprints', it(mk), { cls: 'sub', pick, add: () => ed.walkTool(a), addTip: 'امشِ إلى…' });
      if (open || (a.lines || []).length) row('الحوار', 'message-square-text', it((a.lines || []).map((l) => ({ k: 'line', o: l, a: a.id, t: l.t, dur: l.dur, label: (l.audio ? '● ' : '') + (l.text || 'تسجيل'), cls: 'line', r: !l.audio, env: l.env }))), { cls: 'sub', pick, add: () => ed.addLine(a), addTip: 'إضافة جملة' }); if (!open) continue;
      row('الوجه', 'smile', it((a.face || []).map((f) => ({ k: 'face', o: f, a: a.id, t: f.t, dur: f.dur, label: EXPRESSIONS[f.e]?.name, cls: 'face', l: 1, r: 1 }))), { cls: 'sub', pick, add: () => ed.addFace(a), addTip: 'إضافة تعبير' });
      row('النظر واليد', 'eye', it([...(a.look || []).map((l) => ({ k: 'look', o: l, a: a.id, t: l.t, dur: l.dur, label: 'ينظر: ' + ed.refName(l.to), cls: 'look', l: 1, r: 1 })), ...(a.reach || []).map((l) => ({ k: 'reach', o: l, a: a.id, t: l.t, dur: l.dur, label: 'يلمس: ' + ed.refName(l.to), cls: 'look low', l: 1, r: 1 }))]), { cls: 'sub', pick, add: () => ed.addLook(a), addTip: 'إضافة نظرة' });
      row('وضعيات العظام', 'bone', it((a.pose || []).map((p) => ({ k: 'pose', o: p, a: a.id, t: p.t, label: 'وضعية', cls: 'pt pose' }))), { cls: 'sub', pick, add: () => ed.boneMode(a), addTip: 'تعديل العظام يدوياً' });
      row('فيزياء', 'zap', it((a.phys || []).map((p) => ({ k: 'phys', o: p, a: a.id, t: p.t, dur: p.dur, label: 'سقوط حر الجسم', cls: 'phys', l: 1, r: 1 }))), { cls: 'sub', pick, add: () => ed.addPhys(a), addTip: 'إصابة وسقوط فيزيائي' });
      row('إمساك', 'grab', it((a.grabs || []).map((g) => ({ k: 'grab', o: g, a: a.id, t: g.t, dur: g.dur, label: 'يمسك ' + (scene.actors.find((x) => x.id === g.by)?.name || '…'), cls: 'look low', l: 1, r: 1 }))), { cls: 'sub', pick, add: () => ed.addGrab(a), addTip: 'إمساك بممثل آخر' });
    }
    for (const p of scene.props.filter((p) => p.dyn || p.attach || p.keys?.length)) row(p.name, 'box', it([...(p.attach ? [{ k: 'attach', o: { id: 'at' + p.id }, t: p.attach.from || 0, dur: Math.min(p.attach.to ?? 1e9, p.dyn?.t ?? 1e9, story(scene, scene.dur)) - (p.attach.from || 0), label: 'في اليد', cls: 'look', fixed: true, on: () => ed.select({ k: 'prop', id: p.id }) }] : []), ...(p.dyn ? [{ k: 'dyn', o: p.dyn, t: p.dyn.t, label: 'يبدأ السقوط', cls: 'pt phys', own: p }] : []), ...(p.keys || []).map((k) => ({ k: 'pkey', o: k, a: p.id, t: k.t, label: 'مفتاح', cls: 'pt cam' }))]), { cls: 'sub', pick: () => ed.select({ k: 'prop', id: p.id }) });
  }

  // ---------- items ----------
  /** One press on an item: a tap selects, an edge drags at once, a mouse drags at once, a finger drags after holding (moving at once scrolls). */
  grab(e, on) {
    e.addEventListener('pointerdown', (ev) => {
      if (ev.button || this.holding) return; ev.stopPropagation(); const mouse = ev.pointerType === 'mouse', cl = ev.target.classList, side = cl.contains('l') && ev.target.tagName === 'I' ? 'l' : cl.contains('r') && ev.target.tagName === 'I' ? 'r' : 'm', x0 = ev.clientX, y0 = ev.clientY, s0 = this.body.scrollLeft; let live = false, last = ev, moved = false;
      const begin = () => { clearTimeout(hold); if (this.pinching || this.holding) return off(); if (on.start(side, ev) === false) return off(); live = this.holding = true; try { e.setPointerCapture(ev.pointerId); } catch { /* the finger is gone */ } if (!mouse && side === 'm') navigator.vibrate?.(15); this.el.classList.add('holding'); this.edgeTimer = setInterval(() => { const r = this.body.getBoundingClientRect(), x = last.clientX, v = x > r.right - 36 ? (x - r.right + 36) / 4 : x < r.left + this.lw + 36 ? (x - r.left - this.lw - 36) / 4 : 0; if (v && live) { const was = this.body.scrollLeft; this.body.scrollLeft += Math.max(-9, Math.min(9, v)); if (this.body.scrollLeft !== was) on.move(last.clientX - x0 + this.body.scrollLeft - s0, last, side); } }, 16); };
      const hold = !mouse && side === 'm' && on.start ? setTimeout(begin, 280) : 0;
      const move = (m) => { if (m.pointerId !== ev.pointerId) return; last = m; if (this.pinching && !live) return off(); const far = Math.hypot(m.clientX - x0, m.clientY - y0) > (mouse ? 4 : side === 'm' ? 9 : 3); if (!live) { if (!far) return; if (mouse || side !== 'm') begin(); else return off(); if (!live) return; } m.preventDefault(); if (Math.hypot(m.clientX - x0, m.clientY - y0) > 6) moved = true; if (moved || side !== 'm') on.move(m.clientX - x0 + this.body.scrollLeft - s0, m, side); };
      const off = () => { clearTimeout(hold); clearInterval(this.edgeTimer); removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', cancel); this.el.classList.remove('holding'); this.tag.hidden = true; };
      const up = (m) => { if (m.pointerId !== ev.pointerId) return; const quick = m.timeStamp - ev.timeStamp < 280, was = live; off(); this.holding = live = false; if (was) { on.end(moved || side !== 'm', side); if (!moved && side === 'm') on.tap(m, !quick); } else if (Math.hypot(m.clientX - x0, m.clientY - y0) < 10 && !this.pinching) on.tap(m); }, cancel = (m) => { if (m.pointerId !== ev.pointerId) return; const was = live; off(); this.holding = live = false; if (was) on.end(false, side); };
      addEventListener('pointermove', move, { passive: false }); addEventListener('pointerup', up); addEventListener('pointercancel', cancel);
    });
  }
  say(t, x) { this.tag.hidden = false; this.tag.textContent = t; const r = this.el.getBoundingClientRect(); this.tag.style.left = Math.max(50, Math.min(r.width - 50, x - r.left)) + 'px'; }
  /** Moments worth stopping at: ends of shots and items, and the playhead. */
  near(T, pts, reach = 8) { let b = this.snap(T), d = reach / this.z; for (const p of pts) if (Math.abs(p - T) < d) { d = Math.abs(p - T); b = p; } return b; }
  points(me) { const o = [0, this.total, this.ed.ft]; this.ed.s.p.scenes.forEach((s, i) => { const A = this.off[i], add = (l, w = (t) => t) => l?.forEach((x) => { if (x !== me && !x.of) { o.push(A + w(x.t)); if (x.dur) o.push(A + w(x.t + x.dur)); } }); add(s.cuts); add(s.titles); add(s.sounds); if (i === this.ed.s.i) { add(s.time); const W = (t) => film(s, t); for (const a of s.actors) for (const k of ['marks', 'clips', 'lines', 'face', 'phys', 'grabs']) add(a[k], W); } }); return o; }

  // the edge of a shot
  edgeStart(x, n, e, side) { const S = this.shots; this.ed.vp.pause(); this.drag = { x, n, e, side, roll: this.ed.cuts.edge === 'roll' && !(side === 'r' && x.last) && !(side === 'l' && x.first), pts: this.points(side === 'l' ? x.c : S[n + 1]?.c).filter((t) => Math.abs(t - (side === 'l' ? x.A : x.B)) > 1e-3), at: this.ed.ft, after: [...this.rows.querySelectorAll('.tl-item, .tl-scene, .tl-joint, .tl-more')].filter((q) => parseFloat(q.style.left) >= this.X(x.B) - 3 && q !== e), t: side === 'l' ? x.a : x.b }; }
  edgeMove(dx) {
    const D = this.drag, { x, side } = D, e0 = side === 'l' ? x.A : x.B; let T = this.near(e0 + dx / this.z, D.pts), lo, hi; const from = -(x.d.from || 0); if (side === 'l') { lo = D.roll ? this.shots[D.n - 1].A + LEAST : x.A - x.a + from; hi = x.B - LEAST; } else { lo = x.A + LEAST; hi = D.roll ? this.shots[D.n + 1].B - LEAST : x.B + 120; } T = Math.max(lo, Math.min(hi, T)); const by = T - e0; D.t = (side === 'l' ? x.a : x.b) + by;
    const A = side === 'l' ? T : x.A, B = side === 'r' ? T : x.B; D.e.style.left = this.X(A) + 'px'; D.e.style.width = Math.max(4, (B - A) * this.z - 2) + 'px'; if (D.roll) { const o = this.shots[D.n + (side === 'l' ? -1 : 1)]; const [a, b] = side === 'l' ? [o.A, T] : [T, o.B]; o.el.style.left = this.X(a) + 'px'; o.el.style.width = Math.max(4, (b - a) * this.z - 2) + 'px'; } else if (side === 'r') for (const q of D.after) q.style.translate = by * this.z + 'px 0';
    const len = B - A, was = x.B - x.A; const r = D.e.getBoundingClientRect(); this.say(`${len.toFixed(2)} ث${Math.abs(len - was) > 0.01 ? `  (${len > was ? '+' : '−'}${Math.abs(len - was).toFixed(2)})` : ''}`, side === 'l' ? r.left : r.right); this.ed.peek(x.i, Math.max(0, Math.min(x.d.dur, side === 'l' ? D.t + 0.01 : D.t - 1 / this.fps)));
  }
  edgeEnd(ok) { const D = this.drag; this.drag = null; this.ed.unpeek(); if (!ok || Math.abs(D.t - (D.side === 'l' ? D.x.a : D.x.b)) < 0.01) return this.draw(); this.ed.cuts.trim(D.x, D.side, D.t); }

  // a shot lifted to another place
  carryStart(x, n, e) { if (this.shots.length < 2) return false; this.ed.vp.pause(); e.classList.add('lift'); this.drag = { x, n, e, to: null }; this.say('اسحبها إلى مكانها الجديد', e.getBoundingClientRect().left + 40); }
  carryMove(ev) { const D = this.drag, S = this.shots, T = this.T(ev.clientX); let to = 0; for (let k = 0; k < S.length; k++) if (T > (S[k].A + S[k].B) / 2) to = k + 1; D.to = to === D.n || to === D.n + 1 ? null : to; this.drop.hidden = D.to == null; if (D.to != null) this.drop.style.left = this.X(to < S.length ? S[to].A : this.total) + 'px'; D.e.style.translate = ev.clientX - (D.x0 ??= ev.clientX) + 'px 0'; this.say(D.to == null ? 'مكانها الحالي' : `تصبح اللقطة ${D.to > D.n ? D.to : D.to + 1}`, ev.clientX); }
  carryEnd(ok) { const D = this.drag, S = this.shots; this.drag = null; this.drop.hidden = true; if (!ok || D.to == null) return this.draw(); const o = S[D.to] || null; if (o && !(o.first && D.to > 0 && S[D.to - 1].i === D.x.i)) this.ed.cuts.put(D.x, o.i, o.a); else { const q = S[D.to - 1]; this.ed.cuts.put(D.x, q.i, q.b); } }

  /** People and objects are timed by the performance; the timeline shows film time, so slow motion stretches them. */
  item(x) {
    const { ed } = this, S = ed.s.p.scenes[x.i], off = this.off[x.i], o = x.o, warp = (S.time?.length || S.from) && WARP.includes(x.k), toF = warp ? (s) => film(S, s) : (s) => s, toS = warp ? (t) => +story(S, t).toFixed(3) : (t) => t, pt = x.dur == null, over = ['title', 'sound'].includes(x.k), here = over || ed.s.i === x.i, sel = here && ed.sel?.k === x.k && ed.sel.id === o.id; let a = toF(x.t), b = pt ? a : toF(x.t + x.dur); if (!over) { if (b < -0.01 || a > S.dur + 0.01) return null; if (!pt) { a = Math.max(0, a); b = Math.min(S.dur, b); } } x.T = off + a;
    const e = h('div.tl-item', { class: `${x.cls}${sel ? ' sel' : ''}${here ? '' : ' far'}`, title: x.label, role: 'button', 'aria-label': x.label, tabIndex: 0, style: { left: this.X(off + a) + 'px', width: pt ? null : Math.max(5, (b - a) * this.z - 1) + 'px' } }, !pt && h('span', { dir: 'auto' }, x.label), sel && !pt && !x.fixed && x.l && h('i.l'), sel && !pt && !x.fixed && x.r && h('i.r'));
    if (x.env) { const c = h('canvas', { width: 200, height: 20 }), g = c.getContext('2d'); g.fillStyle = 'rgba(255,255,255,.35)'; x.env.forEach((v, i) => { const X = i / x.env.length * 200, H = v * 18; g.fillRect(X, 10 - H / 2, Math.max(1, 160 / x.env.length), H + 0.5); }); e.prepend(c); }
    e.addEventListener('keydown', (k) => { if (k.key === 'Enter') this.pick(x); }); let D = null;
    this.grab(e, {
      tap: () => this.pick(x), start: x.fixed || !here ? () => false : () => { ed.vp.pause(); D = { t: o.t, dur: o.dur, off: o.off, a: toF(o.t), b: o.dur == null ? null : toF(o.t + o.dur), pts: this.points(o), moved: false }; },
      move: (dx, ev, side) => {
        const by = dx / this.z, near = (t) => this.near(off + t, D.pts) - off; if (!D.moved && Math.abs(dx) < 3) return; D.moved = true; const len = D.b == null ? 0 : D.b - D.a, free = over ? [-off, this.total - off] : [0, S.dur];
        if (side === 'm') { let t = near(D.a + by); if (len) { const u = near(D.a + by + len) - len; if (Math.abs(u - D.a - by) < Math.abs(t - D.a - by)) t = u; } t = Math.max(free[0], Math.min(free[1] - (over ? 0.1 : 0.05), t)); if (x.k === 'time') { const L = S.time.filter((y) => y !== o); t = Math.max(0, ...L.filter((y) => y.t < D.t).map((y) => y.t + y.dur), Math.min(t, S.dur - len, ...L.filter((y) => y.t > D.t).map((y) => y.t - len))); } o.t = toS(t); }
        else if (side === 'l') { let t = Math.max(over ? -off : 0, Math.min(D.b - 0.1, near(D.a + by))); const rate = x.k === 'sound' ? o.rate || 1 : x.k === 'clip' ? o.spd || 1 : 0; o.t = toS(t); if (rate) { const f = (D.off || 0) + (o.t - D.t) * rate; if (f < 0 && !(x.k === 'sound' && o.loop)) { o.t = +(D.t - (D.off || 0) / rate).toFixed(3); o.off = 0; } else o.off = Math.max(0, +f.toFixed(3)); } o.dur = +(D.t + D.dur - o.t).toFixed(3); }
        else { let t = Math.max(D.a + 0.1, near(D.b + by)); if (x.k === 'sound') { const m = ed.soundLength(o); t = Math.min(t, D.a + m, this.total - off); } else if (over) t = Math.min(t, S.dur); if (x.k === 'time') t = Math.max(D.a + 0.2, Math.min(t, ...S.time.filter((y) => y !== o && y.t > D.t).map((y) => y.t))); o.dur = warp ? Math.max(0.1, +(toS(t) - D.t).toFixed(3)) : +(t - D.a).toFixed(3); if (x.k === 'sound') { if (o.t + o.dur > S.dur + 0.01) o.over = true; else delete o.over; } }
        if (x.k !== 'time' || side === 'm') ed.s.commit(true); const A = toF(o.t), B = o.dur == null ? A : toF(o.t + o.dur); e.style.left = this.X(off + A) + 'px'; if (o.dur != null) e.style.width = Math.max(5, (B - A) * this.z - 1) + 'px'; this.say(side === 'm' ? `عند ${(off + A).toFixed(2)} ث` : `${(B - A).toFixed(2)} ث`, ev.clientX);
      },
      end: (ok, side) => {
        const q = D; D = null; if (!q.moved) return this.pick(x); if (!ok) { Object.assign(o, { t: q.t, dur: q.dur, off: q.off }); if (q.dur == null) delete o.dur; if (q.off == null) delete o.off; ed.s.commit(true); return this.draw(); } if (['mark', 'time', 'key'].includes(x.k)) ed.sortTimes();
        if (x.k === 'time' && side === 'r') { const v = o.dur; o.dur = q.dur; setTime(ed, o, { dur: v }); return this.pick(x, true); }
        // a title or sound dropped in another scene belongs to that scene
        if (over && (o.t < 0 || o.t >= S.dur)) { const T = off + o.t, j = this.off.findLastIndex((y) => y <= T + 1e-3), key = x.k + 's'; S[key] = S[key].filter((y) => y !== o); o.t = Math.max(0, +(T - this.off[j]).toFixed(3)); (ed.s.p.scenes[j][key] ||= []).push(o); if (x.k === 'title') o.dur = Math.min(o.dur, Math.max(0.3, +(ed.s.p.scenes[j].dur - o.t).toFixed(3))); else if (o.t + o.dur > ed.s.p.scenes[j].dur) o.over = true; ed.s.commit(); ed.select({ k: x.k, id: o.id }); return; }
        if (x.k === 'sound' && side === 'm') { if (o.t + o.dur > S.dur + 0.01) o.over = true; else delete o.over; } ed.s.commit(); this.pick(x, true);
      },
    }); return e;
  }
  /** Moves that filled a shot keep filling it when its beginning is dragged. */
  carry(cut, was, S = this.ed.scene) { const l = [...S.cuts].sort((a, b) => a.t - b.t), i = l.indexOf(cut); const cam = (c) => S.cams.find((x) => x.id === c?.cam), by = cut.t - was; for (const m of cam(cut)?.moves || []) if (Math.abs(m.t - was) < 0.03) { m.t = cut.t; m.dur = +Math.max(0.15, m.dur - by).toFixed(3); } for (const m of cam(l[i - 1])?.moves || []) if (Math.abs(m.t + m.dur - was) < 0.03) m.dur = +Math.max(0.15, m.dur + by).toFixed(3); }
  pick(x, moved) {
    const ed = this.ed, me = { k: x.k, id: x.o.id, a: x.a }; if (!moved && x.i !== ed.s.i && !['title', 'sound'].includes(x.k)) return ed.go(Math.max(x.T, this.off[x.i])).then(() => ed.select(me)); if (x.on) return x.on(); if (x.k === 'dyn') return ed.select({ k: 'prop', id: x.own.id }); if (!moved && ed.sel?.k === x.k && ed.sel.id === x.o.id) return ed.select(x.a && x.k !== 'pkey' && !['key', 'move', 'rack', 'jolt'].includes(x.k) ? { k: 'actor', id: x.a } : null);
    if (!moved && x.dur == null) ed.scrub(Math.max(0, x.T)); ed.select(me);
  }
}
