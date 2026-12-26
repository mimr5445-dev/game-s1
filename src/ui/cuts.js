// Cutting the film: what can be done to the shot, scene or item at the playhead, and the bar of tools that offers it.
import { h, put, icon, btn, toast, modal, F } from './dom.js';
import { newScene, uid, clone } from '../store.js';
import { split, cutOut, again, move, trim, offsets, LEAST } from '../engine/pieces.js';
import { TRANSITIONS, ripple, stretch, story, film } from '../engine/cinema.js';
import { QUALITY } from '../engine/scene.js';
import { choose } from './library.js';
import { camState } from './camera.js';

const n3 = (x) => +x.toFixed(3), PERF = ['clip', 'line', 'face', 'look', 'reach', 'phys'];
/** Things on the timeline that have a beginning and an end of their own. */
const FILM = ['title', 'sound'], LONG = ['title', 'sound', 'clip', 'face', 'look', 'reach', 'move', 'rack', 'time', 'line', 'jolt', 'phys'], CUTS = ['title', 'sound', 'clip', 'face', 'look', 'reach'];
const RATES = [[0.25, '0.25'], [0.5, '0.5'], [0.75, '0.75'], [1, '1'], [1.5, '1.5'], [2, '2'], [4, '4']];

export class Cuts {
  constructor(ed) { this.ed = ed; this.el = h('div.tools', { role: 'toolbar', 'aria-label': 'أدوات التحرير' }); }
  get p() { return this.ed.s.p; }
  /** 'cut': dragging the edge of a shot changes the length of the film. 'roll': it moves the moment of the cut, and the length stays. */
  get edge() { return localStorage.getItem('edge') || 'cut'; } set edge(v) { localStorage.setItem('edge', v); }

  /** Every shot of the film in order. a..b in its scene, A..B in the film. */
  shots() { const at = offsets(this.p.scenes); return this.p.scenes.flatMap((d, i) => { const l = [...d.cuts].sort((x, y) => x.t - y.t); return l.map((c, k) => { const a = k ? c.t : 0, b = l[k + 1]?.t ?? d.dur; return { i, k, c, d, a, b, A: at[i] + a, B: at[i] + b, first: !k, last: k === l.length - 1, cam: d.cams.find((x) => x.id === c.cam) }; }); }); }
  /** The selected shot, or the one under the playhead. */
  shot() { const { sel, s, ft } = this.ed, L = this.shots(); return (sel?.k === 'cut' && L.find((x) => x.i === s.i && x.c.id === sel.id)) || L.findLast((x) => x.A <= ft + 1e-3) || L[0]; }

  /** Puts a new arrangement of scenes in place; the playhead goes to moment T of the film. */
  arrange(scenes, T, sel) { const ed = this.ed, p = this.p; ed.vp.pause(); p.scenes = scenes; const { i, t } = ed.locate(T); ed.s.i = i; ed.sel = sel && this.has(i, sel) ? sel : null; ed.landing = t; ed.s.commit(); }
  has(i, s) { return s.k !== 'cut' || this.p.scenes[i].cuts.some((c) => c.id === s.id); }
  /** Selects the shot that begins at or runs over T. */
  at(T) { const { i, t } = this.ed.locate(T), c = [...this.p.scenes[i].cuts].sort((x, y) => x.t - y.t).findLast((x) => x.t <= t + 1e-3); return c && { k: 'cut', id: c.id }; }

  // ---------- at the playhead ----------
  split() {
    const ed = this.ed, s = ed.sel, o = ed.find(); if (o && CUTS.includes(s.k)) return this.splitItem(s, o); if (o && LONG.includes(s.k) && s.k !== 'move') return toast('هذا العنصر لا يُقسم. اضغط على فراغ لإلغاء تحديده، ثم قسّم اللقطة.', 'warn');
    const S = this.shots().findLast((x) => x.A <= ed.ft + 1e-3), t = n3(ed.ft - (S.A - S.a)); if (t < S.a + LEAST / 2 || t > S.b - LEAST / 2) return toast('حرّك المؤشر إلى داخل اللقطة ثم قسّم', 'warn');
    // both halves keep the whole path of the camera, so the picture does not jump at the cut
    const cam = clone(S.cam); cam.id = uid('c'); for (const l of ['keys', 'moves', 'racks', 'jolts']) cam[l]?.forEach((k) => { k.id = uid('k'); }); const base = cam.name.replace(/ · \d+$/, ''); let n = 2; while (S.d.cams.some((c) => c.name === `${base} · ${n}`)) n++; cam.name = `${base} · ${n}`;
    S.d.cams.push(cam); const c = { id: uid('x'), t, cam: cam.id }; S.d.cuts.push(c); ed.sortTimes(); ed.sel = { k: 'cut', id: c.id }; ed.s.commit();
  }
  /** Film time in the scene of an item's beginning and end. */
  span(k, o) { const d = this.ed.scene, by = FILM.includes(k) ? this.ed.away(this.ed.home({ k, id: o.id })) : 0, w = PERF.includes(k) ? (t) => film(d, t) : (t) => t + by; return [w(o.t), w(o.t + (o.dur || 0))]; }
  listOf(s) { const d = this.ed.home(s), a = d.actors.find((x) => x.id === s.a), c = d.cams.find((x) => x.id === s.a); return { title: d.titles, sound: d.sounds, time: d.time, clip: a?.clips, line: a?.lines, face: a?.face, look: a?.look, reach: a?.reach, phys: a?.phys, move: c?.moves, rack: c?.racks, jolt: c?.jolts }[s.k]; }
  /** Moves an edge of an item to t of the scene; clips and sounds stay in step with themselves. */
  edgeTo(s, o, side, t) { const d = this.ed.scene, w = PERF.includes(s.k) ? story(d, t) : FILM.includes(s.k) ? t - this.ed.away(this.ed.home(s)) : t, end = o.t + o.dur; if (side === 'l') { const by = w - o.t; o.t = n3(w); o.dur = n3(end - w); if (s.k === 'clip') o.off = Math.max(0, n3((o.off || 0) + by * (o.spd || 1))); if (s.k === 'sound') o.off = Math.max(0, n3((o.off || 0) + by * (o.rate || 1))); } else o.dur = n3(w - o.t); }
  splitItem(s, o) {
    const ed = this.ed, [a, b] = this.span(s.k, o); if (ed.t < a + 0.08 || ed.t > b - 0.08) return toast('ضع المؤشر فوق العنصر المحدد ثم قسّم', 'warn'); const c = clone(o); c.id = uid(o.id[0]); this.edgeTo(s, o, 'r', ed.t); this.edgeTo(s, c, 'l', ed.t);
    if (['clip', 'sound', 'title'].includes(s.k)) { o.fo = 0; c.fi = 0; } if (FILM.includes(s.k)) { const h = ed.home(s); c.t = n3(c.t + ed.away(h)); if (s.k === 'sound' && c.t + c.dur > ed.scene.dur + 0.01) c.over = true; else delete c.over; (ed.scene[s.k + 's'] ||= []).push(c); } else this.listOf(s).push(c); ed.sel = { ...s, id: c.id }; ed.s.commit();
  }
  /** Drops what is before (l) or after (r) the playhead. */
  crop(side) {
    const ed = this.ed, s = ed.sel, o = ed.find();
    if (o && LONG.includes(s.k)) { if (['time', 'line', 'jolt'].includes(s.k) && side === 'l') return toast('يُقص هذا العنصر من نهايته فقط', 'warn'); const [a, b] = this.span(s.k, o); if (ed.t < a + 0.08 || ed.t > b - 0.08) return toast('ضع المؤشر فوق العنصر المحدد أولاً', 'warn'); this.edgeTo(s, o, side, ed.t); return ed.s.commit(); }
    const S = this.shot(), t = ed.ft - (S.A - S.a); if (t < S.a + LEAST || t > S.b - LEAST) return toast('ضع المؤشر داخل اللقطة أولاً', 'warn'); this.trim(S, side, t);
  }
  /** Moves an edge of shot S to `t` of its scene. */
  trim(S, side, t) {
    const ed = this.ed, d = S.d, T = ed.ft; t = n3(t); const ids = new Map(), kept = (a, b) => ids.set(a, b);
    if (this.edge === 'roll' && !(side === 'r' && S.last)) { const c = side === 'l' ? S.c : this.shots().find((x) => x.i === S.i && x.k === S.k + 1).c; if (!(side === 'l' && S.first)) { const was = c.t, L = this.shots().filter((x) => x.i === S.i), k = L.findIndex((x) => x.c === c); c.t = n3(Math.max(L[k - 1].a + LEAST, Math.min(L[k].b - LEAST, t))); ed.tl.carry(c, was, d); ed.sortTimes(); return ed.s.commit(); } }
    const n = trim(this.p.scenes, S.i, S.a, S.b, side, t, kept); if (n === this.p.scenes) return ed.tl.draw(); const len = side === 'l' ? S.b - Math.min(t, S.b - LEAST) : Math.max(t, S.a + LEAST) - S.a; const at = Math.max(S.A, Math.min(S.A + len - 0.05, side === 'l' ? S.A + Math.max(0, T - S.A - Math.max(0, t - S.a)) : T)); this.arrange(n, at, null); ed.select(this.at(S.A + len / 2));
  }
  remove() {
    const ed = this.ed, s = ed.sel; if (s && s.k !== 'cut' && s.k !== 'scene') return ed.remove(); if (s?.k === 'scene') return this.scene('del'); const S = this.shot(), all = this.shots(); if (all.length < 2) return toast('هذه اللقطة الوحيدة في الفيلم', 'warn');
    const n = cutOut(this.p.scenes, S.i, S.a, S.b); this.arrange(n, Math.min(S.A, all[all.length - 1].B - (S.B - S.A) - 0.01), null); ed.select(this.at(ed.ft)); }
  /** The shot before goes on over this one; the film keeps its length. */
  merge() { const ed = this.ed, S = this.shot(); if (S.first) return toast('لا توجد لقطة قبلها في المشهد', 'warn'); ed.sel = { k: 'cut', id: S.c.id }; ed.remove(); }
  copy() { const ed = this.ed, s = ed.sel; if (s?.k === 'scene') return this.scene('dup'); if (s && s.k !== 'cut') return ed.duplicate(); const S = this.shot(); this.arrange(again(this.p.scenes, S.i, S.a, S.b, (a, b) => ed.thumbs.has(a) && ed.thumbs.set(b, ed.thumbs.get(a))), S.B, null); ed.select(this.at(S.B)); }
  /** Puts shot S at a place between two shots, given as a moment u of scene j. */
  put(S, j, u) { const r = move(this.p.scenes, S.i, S.a, S.b, j, u, (a, b) => this.ed.thumbs.has(a) && this.ed.thumbs.set(b, this.ed.thumbs.get(a))); if (!r) return this.ed.tl.draw(); this.arrange(r.scenes, r.at, null); this.ed.select(this.at(r.at)); }
  shift(by) { if (this.ed.sel?.k === 'scene') return this.scene(by < 0 ? 'prev' : 'next'); const L = this.shots(), S = this.shot(), k = L.findIndex((x) => x.i === S.i && x.k === S.k), o = L[k + by]; if (!o) return toast(by < 0 ? 'هي اللقطة الأولى' : 'هي اللقطة الأخيرة', 'warn'); this.put(S, o.i, by < 0 ? o.a : o.b); }

  /** How fast the performance runs in shot S. */
  rate(S) { const x = S.d.time?.find((y) => Math.abs(y.t - S.a) < 0.05 && y.t + y.dur >= S.b - 0.05); return x ? x.rate : 1; }
  setRate(S, r) {
    const ed = this.ed, d = S.d; const inside = (d.time || []).filter((x) => x.t >= S.a - 0.02 && x.t < S.b - 0.02), alone = d.cuts.filter((c) => c.cam === S.c.cam).length === 1; let b = S.b;
    const scale = (from, to) => { if (!alone) return; const k = (to - S.a) / (from - S.a); for (const l of ['keys', 'moves', 'racks', 'jolts']) for (const m of S.cam[l] || []) if (m.t >= S.a - 1e-3 && m.t <= Math.max(from, to) + 1e-3) { m.t = n3(S.a + (m.t - S.a) * k); if (m.dur && l !== 'jolts') m.dur = n3(m.dur * k); } };
    const cam = S.cam, hold = clone(cam); for (const x of inside) { d.time = d.time.filter((y) => y !== x); const by = -stretch(x); ripple(d, x.t + x.dur, by); b += by; } if (alone) Object.assign(cam, clone(hold)); scale(S.b, b); const mid = clone(cam);
    if (r !== 1) { const F2 = n3((b - S.a) / r), x = { id: uid('w'), t: n3(S.a), dur: F2, rate: r, ramp: 0 }; ripple(d, b, F2 - (b - S.a)); (d.time ||= []).push(x); d.time.sort((p, q) => p.t - q.t); if (alone) { Object.assign(cam, mid); scale(b, S.a + F2); } }
    if (!d.time?.length) delete d.time; ed.s.commit();
  }
  speed() {
    const ed = this.ed, S = this.shot(); if (ed.sel?.k !== 'cut') ed.select({ k: 'cut', id: S.c.id }); const draw = () => { const Q = this.shot(), now = this.rate(Q); put(body, h('div.speeds', RATES.map(([r, n]) => h('button', { type: 'button', 'aria-pressed': String(Math.abs(now - r) < 0.01), onclick: () => { this.setRate(this.shot(), r); draw(); } }, h('b', { dir: 'ltr' }, n + '×'), h('small', { dir: 'ltr' }, `${((Q.b - Q.a) * now / r).toFixed(1)}s`)))), h('p.hint', 'يتغير طول اللقطة ويتحرك ما بعدها معها. الصوت لا يتباطأ.')); }; const body = h('div'); draw();
    modal('سرعة اللقطة', body, { actions: [btn('تجميد أو سرعة لجزء منها', 'gauge', (e) => { e.target.closest('dialog').close(); camState.tab = 'tech'; ed.openTab('camera'); }, { cls: 'btn' })] });
  }
  /** The passage between shot n and the one before it. */
  joint(n) {
    const ed = this.ed, L = this.shots(), S = L[n], P = L[n - 1]; if (!P) return; ed.vp.pause(); const body = h('div'); let m;
    if (P.i === S.i) { ed.select({ k: 'cut', id: S.c.id }); const find = () => this.shots().find((x) => x.c.id === S.c.id); const see = () => { const q = find(); if (q) ed.preview(Math.max(0, q.a - 0.8), Math.min(q.d.dur, q.a + 1.4)); };
      const draw = () => { const c = find()?.c || S.c, T = c.tr || {}; put(body, h('div.speeds.trs', Object.entries(TRANSITIONS).map(([k, t]) => h('button', { type: 'button', 'aria-pressed': String((T.k || '') === k), onclick: () => { c.tr = k ? { d: { whip: 0.4, zoom: 0.4, white: 0.5, glitch: 0.4 }[k] || 0.8, ...c.tr, k } : undefined; ed.s.commit(); draw(); if (k) see(); } }, t))), T.k && F.range('المدة', T.d || 0.6, 0.15, 3, 0.05, () => {}, (v) => { c.tr.d = v; ed.s.commit(); see(); }, (v) => v.toFixed(2) + ' ث')); }; draw(); m = modal('الانتقال بين اللقطتين', body);
    } else { const draw = () => { const v = Math.max(P.d.fadeOut || 0, S.d.fadeIn || 0); put(body, h('div.speeds.trs', [[0, 'قطع مباشر'], [0.4, 'عبر الأسود، سريع'], [0.9, 'عبر الأسود، هادئ']].map(([t, n]) => h('button', { type: 'button', 'aria-pressed': String(Math.abs(v - t) < 0.05), onclick: () => { P.d.fadeOut = S.d.fadeIn = t; ed.s.commit(); draw(); } }, n)))); }; draw(); m = modal('الانتقال بين المشهدين', body); } m.el.classList.add('low');
  }

  // ---------- scenes ----------
  scene(op, i = this.ed.s.i) {
    const ed = this.ed, p = this.p, L = [...p.scenes], at = offsets(L), d = L[i], me = { k: 'scene', id: d.id };
    if (op === 'dup') { const c = clone(d); c.id = uid('s'); for (const x of c.cuts) { const w = x.id; x.id = uid('x'); if (ed.thumbs.has(w)) ed.thumbs.set(x.id, ed.thumbs.get(w)); } c.name += ' (نسخة)'; L.splice(i + 1, 0, c); return this.arrange(L, at[i] + d.dur, { k: 'scene', id: c.id }); }
    if (op === 'prev' || op === 'next') { const j = i + (op === 'prev' ? -1 : 1); if (j < 0 || j >= L.length) return toast(j < 0 ? 'هو المشهد الأول' : 'هو المشهد الأخير', 'warn'); [L[i], L[j]] = [L[j], L[i]]; return this.arrange(L, offsets(L)[j] + (i === ed.s.i ? ed.t : 0), me); }
    if (op === 'del') { if (L.length < 2) return toast('يحتاج الفيلم إلى مشهد واحد على الأقل', 'warn'); L.splice(i, 1); this.arrange(L, Math.min(at[i], offsets(L)[L.length - 1] + L[L.length - 1].dur - 0.01), null); ed.undoToast(`حُذف «${d.name}»`); }
  }
  add(i = this.ed.s.i) {
    const ed = this.ed, p = this.p, d = p.scenes[i], put2 = (s) => { const L = [...p.scenes]; L.splice(i + 1, 0, s); const T = offsets(L)[i + 1]; this.arrange(L, T, null); ed.tl.show(T); }; const name = () => { let n = p.scenes.length + 1; while (p.scenes.some((s) => s.name === 'المشهد ' + n)) n++; return 'المشهد ' + n; }; let m;
    const row = (ic, t, s, f) => h('button.choice', { type: 'button', onclick: () => { m.close(); f(); } }, icon(ic), h('span', h('b', t), h('small', s)));
    m = modal('مشهد جديد', h('div.choices', row('map-pin', 'في المكان نفسه', 'مشهد فارغ يبدأ بعد هذا مباشرة', () => put2(newScene(name(), d.place.id))), row('users-round', 'بالممثلين أنفسهم', 'يكمل من حيث انتهى هذا المشهد', () => put2(this.goOn(d, name()))), row('mountain', 'في مكان آخر', 'تختار المكان الآن', async () => { const it = await choose('place', 'مكان المشهد الجديد'); if (it) put2(newScene(name(), it.id)); }), row('copy', 'نسخة من هذا المشهد', 'بكل ما فيه', () => this.scene('dup', i))));
  }
  /** A scene where everybody stands as they did at the end of d. */
  goOn(d, name) {
    const s = newScene(name, d.place.id), end = story(d, d.dur), rt = this.ed.rtOwn, here = rt?.doc === d; s.place = clone(d.place); s.grade = clone(d.grade || {}); s.lights = clone(d.lights); s.bars = d.bars || ''; if (d.steps) s.steps = clone(d.steps); if (here) rt.evaluate(d.dur);
    s.actors = d.actors.map((a) => { const act = here && rt.actors.get(a.id), w = act?.walk.at(end), last = [...a.marks].sort((x, y) => x.t - y.t).findLast((m) => m.t <= end + 0.02) || a.marks[0], p = w && [w.p.x, w.y || 0, w.p.z].map(n3); return { ...clone(a), marks: [{ id: uid('m'), t: 0, p: p || [...last.p], yaw: n3(w?.yaw ?? last.yaw ?? 0) }], clips: [], lines: [], face: [], look: [], reach: [], phys: [], pose: [] }; });
    s.props = d.props.map((o) => { const c = clone(o), g = here && rt.props.get(o.id)?.group; delete c.dyn; if (c.keys?.length) delete c.keys; if (g && !c.attach) { c.p = g.position.toArray().map(n3); c.r = [g.rotation.x, g.rotation.y, g.rotation.z].map(n3); } if (c.attach) { c.attach.from = 0; delete c.attach.to; } return c; });
    const c = [...d.cuts].sort((x, y) => x.t - y.t).pop(), cam = clone(d.cams.find((x) => x.id === c.cam)), k = [...cam.keys].sort((x, y) => x.t - y.t).pop(); cam.keys = [{ ...k, t: 0 }]; for (const l of ['moves', 'racks', 'jolts']) delete cam[l]; s.cams = [cam]; s.cuts = [{ id: uid('x'), t: 0, cam: cam.id }]; if (here) this.ed.vp.dirty = 2; return s;
  }

  // ---------- the bar ----------
  /** What the bar offers now. `cat`: opens a library, so wide screens, which show the libraries at the side, leave it out. */
  list() {
    const ed = this.ed, s = ed.sel, o = ed.find(), T = (ic, n, f, x = {}) => ({ ic, n, f, ...x }), cat = (k, ic, n) => T(ic, n, () => ed.openTab(k), { cat: 1, on: ed.tab === k }), props = T('sliders-horizontal', 'خصائص', () => ed.props(!ed.root.classList.contains('props')), { on: ed.root.classList.contains('props'), side: 1 }), del = T('trash-2', 'حذف', () => this.remove(), { bad: 1 }), dup = T('copy', 'تكرار', () => this.copy());
    const cut = [T('square-split-horizontal', 'قسّم', () => this.split()), T('arrow-left-to-line', 'قص ما قبله', () => this.crop('l')), T('arrow-right-to-line', 'قص ما بعده', () => this.crop('r'))];
    if (!s || !o) return [T('square-split-horizontal', 'قسّم', () => this.split()), T('clapperboard', 'لقطة', () => ed.shotDialog()), T('plus', 'مشهد', () => this.add()), cat('character', 'user-round-plus', 'شخصيات'), cat('place', 'map-pin', 'أماكن'), cat('prop', 'armchair', 'أغراض'), cat('motion', 'activity', 'حركات'), cat('camera', 'video', 'كاميرا'), cat('light', 'lamp-desk', 'إضاءة'), cat('audio', 'music', 'أصوات'), cat('title', 'type', 'نصوص'), T('film', 'المشهد', () => { ed.select({ k: 'scene', id: ed.scene.id }); }), T('image', 'صورة', () => ed.still(), { cat: 1 }), T('gauge', 'الجودة', () => this.quality(), { cat: 1 })];
    if (s.k === 'cut') { const S = this.shot(); return [...cut, del, dup, T('gauge', 'السرعة', () => this.speed()), T('blend', 'انتقال', () => { const L = this.shots(), n = L.findIndex((x) => x.c.id === S.c.id && x.i === S.i); n ? this.joint(n) : toast('هي بداية الفيلم', 'warn'); }), T('video', 'حركة الكاميرا', () => { camState.tab = 'moves'; ed.openTab('camera'); }), T('step-back', 'قدّمها', () => this.shift(-1)), T('step-forward', 'أخّرها', () => this.shift(1)), T('merge', 'ادمج بالسابقة', () => this.merge(), { off: S.first }), T(this.edge === 'cut' ? 'fold-horizontal' : 'between-vertical-start', this.edge === 'cut' ? 'الحافة تقصّ' : 'الحافة تزيح', () => { this.edge = this.edge === 'cut' ? 'roll' : 'cut'; toast(this.edge === 'cut' ? 'سحب حافة اللقطة يقصّها، وما بعدها يلتحم بها' : 'سحب حافة اللقطة ينقل لحظة القطع، وطول الفيلم ثابت'); this.draw(); ed.tl.draw(); }, { on: this.edge === 'roll' }), props]; }
    if (s.k === 'scene') return [dup, del, T('step-back', 'قدّمه', () => this.shift(-1)), T('step-forward', 'أخّره', () => this.shift(1)), T('plus', 'مشهد بعده', () => this.add()), cat('place', 'map-pin', 'المكان'), props];
    if (s.k === 'actor') return [T('activity', 'حركة', () => ed.addClip(o)), T('footprints', 'امشِ إلى', () => ed.walkTool(o)), T('message-square-text', 'جملة', () => ed.addLine(o)), T('smile', 'تعبير', () => ed.addFace(o)), T('eye', 'نظرة', () => ed.addLook(o)), T('bone', 'عظام', () => ed.boneMode(o)), T('zap', 'سقوط', () => ed.addPhys(o)), dup, del, props];
    const can = CUTS.includes(s.k), long = LONG.includes(s.k); return [...(can ? [cut[0]] : []), ...(long && !['time', 'line', 'jolt'].includes(s.k) ? [cut[1]] : []), ...(long ? [cut[2]] : []), del, ...(['cam', 'key', 'pkey', 'mark', 'pose', 'move', 'rack', 'jolt', 'time', 'phys'].includes(s.k) ? [] : [dup]), props];
  }
  quality() { const ed = this.ed, m = modal('جودة المعاينة', h('div.choices', Object.entries(QUALITY).map(([k, q]) => h('button.choice', { type: 'button', 'aria-pressed': String(ed.vp.quality === k), onclick: () => { ed.vp.setQuality(k); ed.drawBar(); m.close(); } }, icon('gauge'), h('span', h('b', q.name)))))); }
  draw() {
    const ed = this.ed, back = ed.sel && ed.find(), key = back ? ed.sel.k : ''; const x = this.key === key ? this.el.querySelector('.tstrip')?.scrollLeft || 0 : 0; this.key = key; const strip = h('div.tstrip', this.list().map((t) => h('button.tool', { type: 'button', class: [t.bad && 'bad', t.cat && 'cat', t.side && 'side'].filter(Boolean).join(' '), disabled: !!t.off, 'aria-pressed': t.on == null ? null : String(!!t.on), onclick: () => { if (ed.pose) ed.endPose(); t.f(); } }, icon(t.ic), h('span', t.n))));
    put(this.el, back && h('button.tool.tback', { type: 'button', 'aria-label': 'إلغاء التحديد', onclick: () => ed.select(null) }, icon('chevron-right')), strip); strip.scrollLeft = x;
  }
}
