// Camera craft: moves layered over a shot, mounts that ride with a performer, time ramps, lenses, film stocks and transitions.
import * as THREE from 'three';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), D2R = Math.PI / 180;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));

// ---------- pace ----------
export const EASES = {
  smooth: ['ناعمة', (u) => u * u * u * (u * (u * 6 - 15) + 10)], linear: ['سرعة ثابتة', (u) => u], in: ['تتسارع', (u) => u ** 2.4], out: ['تتباطأ', (u) => 1 - (1 - u) ** 2.4],
  expo: ['خاطفة', (u) => (u < 0.5 ? 0.5 * (2 * u) ** 5 : 1 - 0.5 * (2 - 2 * u) ** 5)], over: ['تتجاوز ثم تستقر', (u) => 1 + 2.4 * (u - 1) ** 3 + 1.4 * (u - 1) ** 2],
};
export const ease = (k, u) => (EASES[k] || EASES.smooth)[1](clamp(u));

// ---------- moves ----------
// s: {p, to, f, roll} framing to change. u: eased progress 0..1. a: strength. d: direction. k: {D, off, r, tall} of the framing before the move.
const turn = (s, ang, axis = UP) => { const o = s.p.clone().sub(s.to).applyAxisAngle(axis, ang); s.p.copy(s.to).add(o); };
const back = (s, m) => { const o = s.p.clone().sub(s.to).multiplyScalar(Math.max(0.12, m)); s.p.copy(s.to).add(o); };
const aim = (s, ang, axis = UP) => { const o = s.to.clone().sub(s.p).applyAxisAngle(axis, ang); s.to.copy(s.p).add(o); };
/** group, Arabic name, English term, what it does to the viewer, function, defaults. `side`: has a direction. */
const M = (g, name, en, about, f, o = {}) => ({ g, name, en, about, f, ...o });
export const MOVES = {
  push: M('dolly', 'اقتراب', 'Dolly in', 'يشدّ الانتباه إلى الشخصية', (s, u, a) => back(s, 1 - 0.38 * a * u)),
  pull: M('dolly', 'ابتعاد', 'Dolly out', 'يعزل الشخصية أو يختم المشهد', (s, u, a) => back(s, 1 + 0.65 * a * u)),
  creep: M('dolly', 'زحف خفي', 'Creep in', 'توتر يتصاعد دون أن يُلاحظ', (s, u, a) => back(s, 1 - 0.13 * a * u), { ease: 'linear' }),
  rush: M('dolly', 'اندفاع', 'Rush in', 'صدمة أو اكتشاف مفاجئ', (s, u, a) => back(s, 1 - 0.58 * a * u), { ease: 'expo', dur: 0.9, blur: 1 }),
  reveal: M('dolly', 'كشف المكان', 'Pull-back reveal', 'يبدأ بالشخصية ثم يظهر العالم حولها', (s, u, a, d, k) => { back(s, 1 + 1.7 * a * u); s.p.y += k.D * 0.55 * a * u; }),
  zoomin: M('lens', 'زوم للداخل', 'Zoom in', 'تقريب بالعدسة بأسلوب السبعينيات', (s, u, a) => { s.f *= 1 + 0.9 * a * u; }),
  zoomout: M('lens', 'زوم للخارج', 'Zoom out', 'يكشف السياق دون تحريك الكاميرا', (s, u, a) => { s.f /= 1 + 0.8 * a * u; }),
  crash: M('lens', 'زوم خاطف', 'Crash zoom', 'مفاجأة بأسلوب أفلام القتال', (s, u, a) => { s.f *= 1 + 1.6 * a * u; }, { ease: 'expo', dur: 0.4, zoomblur: 1 }),
  dollyzoom: M('lens', 'زوم الدوار', 'Dolly zoom (Vertigo)', 'تبقى الشخصية بحجمها وينهار المكان خلفها', (s, u, a, d, k) => { const r = d > 0 ? 1 - 0.55 * Math.min(1.5, a) * u : 1 + 1.2 * a * u; back(s, r); s.f *= Math.max(0.12, r); }, { side: ['الخلفية تبتعد', 'الخلفية تقترب'] }),
  truck: M('track', 'انزلاق جانبي', 'Truck', 'عمق وحركة هادئة على سكة', (s, u, a, d, k) => { const x = (u - 0.5) * 0.85 * k.D * a * d; s.p.addScaledVector(k.r, x); s.to.addScaledVector(k.r, x * 0.4); }, { side: ['يميناً', 'يساراً'], centred: 1 }),
  slide: M('track', 'انزلاق موازٍ', 'Parallel track', 'يمر الإطار على المكان كله', (s, u, a, d, k) => { const x = (u - 0.5) * 1.5 * k.D * a * d; s.p.addScaledVector(k.r, x); s.to.addScaledVector(k.r, x); }, { side: ['يميناً', 'يساراً'], centred: 1 }),
  passby: M('track', 'مرور أمامه', 'Pass-by', 'تمر الكاميرا بجانبه وعينها عليه', (s, u, a, d, k) => { const x = (0.5 - u) * 1.9 * k.D * a * d; s.p.addScaledVector(k.r, x); }, { side: ['يميناً', 'يساراً'], centred: 1, ease: 'linear' }),
  craneup: M('crane', 'رافعة للأعلى', 'Crane up', 'يصغّر الشخصية أمام مصيرها', (s, u, a, d, k) => { s.p.y += k.D * 0.75 * a * u; back(s, 1 + 0.15 * a * u); }),
  cranedown: M('crane', 'رافعة للأسفل', 'Crane down', 'ينزل من العام إلى الشخصية', (s, u, a, d, k) => { const v = 1 - u; s.p.y += k.D * 0.95 * a * v; back(s, 1 + 0.35 * a * v); }),
  pedestal: M('crane', 'رفع مستقيم', 'Pedestal', 'ترتفع الكاميرا والنظرة معاً', (s, u, a, d, k) => { const y = (u - 0.5) * 0.45 * k.D * a * d; s.p.y += y; s.to.y += y; }, { side: ['للأعلى', 'للأسفل'], centred: 1 }),
  boom: M('crane', 'من الأرض إلى الوجه', 'Boom-up reveal', 'دخول البطل: القدمان ثم الوجه', (s, u, a, d, k) => { const v = (1 - u) * Math.min(1.2, a); s.p.y -= k.tall * 0.86 * v; s.to.y -= k.tall * 0.84 * v; }),
  jib: M('crane', 'قوس عمودي', 'Jib arc', 'قوس فوق الشخصية ينزل إلى عينيها', (s, u, a, d, k) => turn(s, -48 * D2R * a * (1 - u), k.r)),
  pan: M('head', 'بانوراما', 'Pan', 'تلتفت الكاميرا من مكانها', (s, u, a, d) => aim(s, (0.5 - u) * 46 * D2R * a * d), { side: ['يميناً', 'يساراً'], centred: 1 }),
  panto: M('head', 'التفات إليه', 'Pan to subject', 'تبدأ بالمكان وتنتهي بالشخصية', (s, u, a, d) => aim(s, (1 - u) * 62 * D2R * a * d), { side: ['من اليسار', 'من اليمين'] }),
  whip: M('head', 'التفاتة خاطفة', 'Whip pan', 'سرعة تطمس الصورة ثم تثبت عليه', (s, u, a, d) => aim(s, (1 - u) * 118 * D2R * Math.min(1.4, a) * d), { side: ['من اليسار', 'من اليمين'], ease: 'out', dur: 0.5, blur: 1 }),
  tiltup: M('head', 'إمالة للأعلى', 'Tilt up', 'تصعد النظرة من القدمين إلى الوجه', (s, u, a, d, k) => { s.to.y -= k.tall * 0.9 * a * (1 - u); }),
  tiltdown: M('head', 'إمالة للأسفل', 'Tilt down', 'من السماء أو السقف إلى الشخصية', (s, u, a, d, k) => aim(s, 40 * D2R * a * (1 - u), k.r)),
  orbit: M('arc', 'دوران حوله', 'Arc shot', 'يلتف حول الشخصية في لحظة قرار', (s, u, a, d) => turn(s, (u - 0.5) * 72 * D2R * a * d), { side: ['يميناً', 'يساراً'], centred: 1 }),
  orbit180: M('arc', 'نصف دورة', '180° arc', 'من أمامه إلى خلفه', (s, u, a, d) => turn(s, u * Math.PI * a * d), { side: ['يميناً', 'يساراً'] }),
  orbit360: M('arc', 'دورة كاملة', '360° shot', 'نشوة أو ضياع أو حصار', (s, u, a, d) => turn(s, u * 2 * Math.PI * a * d), { side: ['يميناً', 'يساراً'], ease: 'linear' }),
  helix: M('arc', 'حلزون صاعد', 'Helix rise', 'يدور ويرتفع معاً', (s, u, a, d, k) => { turn(s, u * 1.5 * Math.PI * a * d); s.p.y += k.D * 0.9 * a * u; }, { side: ['يميناً', 'يساراً'] }),
  dutch: M('roll', 'ميل تدريجي', 'Dutch roll', 'يختلّ العالم مع الشخصية', (s, u, a, d) => { s.roll += 16 * a * u * d; }, { side: ['يميناً', 'يساراً'] }),
  upright: M('roll', 'من المقلوب إلى المعتدل', 'Inverted to upright', 'إفاقة أو انقلاب الموازين', (s, u, a, d) => { s.roll += 180 * (1 - u) * d; }, { side: ['يميناً', 'يساراً'] }),
  barrel: M('roll', 'لفة كاملة', 'Barrel roll', 'فقدان السيطرة', (s, u, a, d) => { s.roll += 360 * u * d; }, { side: ['يميناً', 'يساراً'] }),
  dronein: M('drone', 'وصول الدرون', 'Drone approach', 'تأتي من بعيد وعالٍ حتى الشخصية', (s, u, a, d, k) => { const v = (1 - u) * a; back(s, 1 + 3.6 * v); s.p.y += (4 + k.D * 0.9) * v; }),
  droneout: M('drone', 'رحيل الدرون', 'Drone departure', 'لقطة ختام: يبتلعه المكان', (s, u, a, d, k) => { back(s, 1 + 3.6 * a * u); s.p.y += (4 + k.D * 0.9) * a * u; }),
  droneorbit: M('drone', 'درون حول المكان', 'Aerial orbit', 'دوران مرتفع يعرّف بالموقع', (s, u, a, d, k) => { back(s, 2.2); s.p.y += 2.4 + k.D * 0.5; turn(s, (u - 0.5) * 110 * D2R * a * d); }, { side: ['يميناً', 'يساراً'], ease: 'linear' }),
  topdown: M('drone', 'عين الطائر', "God's-eye descent", 'من فوقه تماماً، تنزل وتدور', (s, u, a, d, k) => { const o = s.p.clone().sub(s.to).setY(0).normalize(), y = s.to.y + (5.6 - 2.2 * u) * a; s.p.copy(s.to).addScaledVector(o, 0.06).setY(y); s.roll += 50 * u * d; }, { side: ['يميناً', 'يساراً'] }),
};
export const GROUPS = [['dolly', 'اقتراب وابتعاد'], ['lens', 'بالعدسة'], ['track', 'على سكة'], ['crane', 'رافعة وارتفاع'], ['head', 'التفات وإمالة'], ['arc', 'دوران'], ['drone', 'جوية'], ['roll', 'ميل وانقلاب']];

/** Applies the moves of camera `c` at film time t to the framing `s`. `tall`: height of the person in frame. */
export function applyMoves(c, t, s, tall = 1.7) {
  for (const m of c.moves || []) { const M = MOVES[m.k]; if (!M) continue; const o = s.p.clone().sub(s.to), k = { D: o.length() || 1, r: V(o.z, 0, -o.x), tall }; if (k.r.lengthSq() < 1e-6) k.r.set(1, 0, 0); k.r.normalize(); M.f(s, ease(m.ease || M.ease, (t - m.t) / Math.max(0.02, m.dur)), m.amt ?? 1, m.dir || 1, k); }
  s.f = clamp(s.f, 8, 400); return s;
}
/** Smearing of the picture by a fast move at t: [sideways, up, zoom] as a share of the frame. */
export function smearOf(c, t) { const o = [0, 0, 0]; for (const m of c?.moves || []) { const M = MOVES[m.k]; if (!(M?.blur || M?.zoomblur) || t < m.t || t > m.t + m.dur) continue; const e = m.ease || M.ease, h = 0.004, v = (ease(e, (t + h - m.t) / m.dur) - ease(e, (t - h - m.t) / m.dur)) / (2 * h) * (m.amt ?? 1); if (m.k === 'whip') o[0] += clamp(v * 0.035, 0, 0.3) * (m.dir || 1); else o[2] += clamp(v * (M.zoomblur ? 0.022 : 0.03), 0, 0.2); } return o; }

// ---------- mounts ----------
/** Rigs that stay with a performer and turn with them. `F` forward, `R` their left side on screen. */
export const MOUNTS = {
  behind: ['من خلفه', 'Steadicam follow', (b, k) => [b.at(-2.3 * k, 1.62, 0.38), b.at(1.8, 1.42, 0)]], lead: ['أمامه تتراجع', 'Leading shot', (b, k) => [b.at(2.4 * k, 1.5, 0.35), b.at(0, 1.46, 0)]],
  side: ['بجانبه', 'Side tracking', (b, k, d) => [b.at(0.25, 1.35, 2.9 * k * d), b.at(0.25, 1.12, 0)]], low: ['منخفضة خلف القدمين', 'Low follow', (b, k) => [b.at(-2.8 * k, 0.28, 0.3), b.at(0.9, 1.07, 0)]],
  top: ['فوقه مباشرة', 'Overhead follow', (b, k) => [b.at(-0.35, 5.2 * k, 0), b.at(0.25, 0.6, 0)]], shoulder: ['فوق كتفه', 'Over-the-shoulder ride', (b, k) => [b.at(-0.72 * k, 1.66, 0.36), b.at(4, 1.4, -0.2)]],
  snorri: ['مثبتة على صدره', 'SnorriCam', (b, k) => [b.eye(0.85 * k, -0.16), b.eye(0, -0.07)]], pov: ['من عينيه', 'POV', (b) => [b.eye(0.1, 0), b.eye(5, -0.25)]],
};
export function mount(m, body) { const f = MOUNTS[m.k]?.[2]; if (!f) return null; const F = V(Math.sin(body.yaw), 0, Math.cos(body.yaw)), R = V(F.z, 0, -F.x), s = body.h / 1.72, E = body.head ?? body.p.y + 1.6 * s; const at = (f1, y, r) => body.p.clone().addScaledVector(F, f1 * s).addScaledVector(R, r * s).add(V(0, y * s, 0)); return f({ at, eye: (f1, dy) => body.p.clone().addScaledVector(F, f1 * s).setY(E + dy * s) }, m.d || 1, m.dir || 1); }

// ---------- how the operator carries it ----------
const noise = (t, s) => Math.sin(t * 1.7 + s) * 0.5 + Math.sin(t * 3.1 + s * 2.3) * 0.3 + Math.sin(t * 5.3 + s * 4.1) * 0.14 + Math.sin(t * 9.7 + s * 7.7) * 0.06;
/** name, body sway (m), aim sway (per metre), speed, roll (degrees), step bounce (m) */
export const RIGS = { hand: ['محمولة باليد', 0.018, 0.012, 1, 0, 0], shoulder: ['على الكتف', 0.014, 0.007, 0.7, 0.5, 0.004], steadi: ['ستيديكام عائمة', 0.03, 0.004, 0.32, 0.3, 0], run: ['ركض مع الحدث', 0.045, 0.026, 2.1, 1.6, 0.05], drone: ['درون في الريح', 0.09, 0.004, 0.24, 1.2, 0], car: ['من سيارة', 0.004, 0.0035, 7, 0.25, 0.003], doc: ['وثائقية متوترة', 0.03, 0.024, 1.5, 0.8, 0.008] };
export function sway(c, t, s) {
  if (c.shake) { const [, p, l, v, roll, step] = RIGS[c.rig] || RIGS.hand, a = c.shake, d = s.p.distanceTo(s.to), T = t * v; s.p.add(V(noise(T, 1), noise(T, 5), noise(T, 9)).multiplyScalar(p * a)); if (step) s.p.y += Math.abs(Math.sin(t * Math.PI * 2.7)) * step * a; s.to.add(V(noise(T * 1.1, 13), noise(T * 0.9, 17), 0).multiplyScalar(l * a * d)); if (roll) s.roll += noise(T * 0.8, 23) * roll * a; }
  for (const j of c.jolts || []) { const x = t - j.t; if (x < 0 || x > (j.dur || 0.7) * 1.6) continue; const w = (j.w ?? 1) * Math.exp(-4.2 * x / (j.dur || 0.7)), d = s.p.distanceTo(s.to); s.p.add(V(Math.sin(x * 61), Math.sin(x * 73 + 1), Math.sin(x * 53 + 2)).multiplyScalar(0.05 * w)); s.to.add(V(Math.sin(x * 57 + 1), Math.sin(x * 67) * 1.3, 0).multiplyScalar(0.03 * w * d)); s.roll += Math.sin(x * 47) * 2.2 * w; }
  return s;
}

// ---------- time ----------
const edge = (x) => Math.min(x.ramp ?? 0.25, x.dur / 2.5), half = (k) => k * k * k - k * k * k * k / 2;
const span = (x, t) => { const u = t - x.t, e = edge(x); if (u <= 0) return 0; if (u >= x.dur) return x.dur - e; if (u < e) return e * half(u / e); if (u <= x.dur - e) return u - e / 2; return x.dur - e - e * half((x.dur - u) / e); };
/** Where the performance is when the film is at t. Slow motion and freezes change this; cameras, cuts and titles keep film time. */
export const rawStory = (d, t) => { let s = t + (d?.from || 0); if (d?.time?.length) for (const x of d.time) s += (x.rate - 1) * span(x, t); return s; };
/** `from`: where in the performance the scene begins, when its beginning was cut off. */
export const story = (d, t) => (d?.from || d?.time?.length ? Math.max(0, rawStory(d, t)) : t);
/** The film time at which the performance reaches s; below zero when that was before the scene begins. */
export const film = (d, s) => { const f = d?.from || 0; if (!d?.time?.length) return f ? +(s - f).toFixed(4) : s; const s0 = rawStory(d, 0); if (s <= s0) return +(s - s0).toFixed(4); let a = 0, b = Math.max(0, s - f) + d.time.reduce((n, x) => n + Math.max(0, 1 - x.rate) * x.dur, 0) + 0.01; for (let i = 0; i < 44; i++) { const m = (a + b) / 2; if (rawStory(d, m) < s) a = m; else b = m; } return +b.toFixed(4); };
/** Seconds the film gets longer because of a ramp. */
export const stretch = (x) => (1 - x.rate) * (x.dur - edge(x));
/** Moves the later cuts, camera work, titles and sounds of a scene by `by` seconds, so they stay with the performance. */
export function ripple(d, from, by) { if (Math.abs(by) < 1e-4) return; const mv = (l) => l?.forEach((x) => { if (x.t >= from - 1e-3 && x.t > 0) x.t = +Math.max(0, x.t + by).toFixed(3); }); mv(d.cuts); mv(d.titles); mv(d.sounds); for (const c of d.cams) { mv(c.keys); mv(c.moves); mv(c.racks); mv(c.jolts); } mv(d.time?.filter((x) => x.t > from + 1e-3)); d.dur = +Math.max(0.5, d.dur + by).toFixed(3); }

// ---------- glass and film ----------
/** Sensor or negative width in millimetres. */
export const FORMATS = { ff: ['كامل 35mm', 36], s35: ['سوبر 35 (السينما)', 24.9], 16: ['سوبر 16', 12.5], 65: ['65mm كبير', 52.6], imax: ['IMAX 70mm', 70.4] };
export const LENSES = {
  '': ['كروية نظيفة', {}], anam: ['أنامورفيك سينما سكوب', { sq: 0.55, streak: 1, dist: 0.055, ca: 0.0011 }], vintage: ['قديمة ناعمة', { ca: 0.0019, dist: 0.05, hal: 0.4, glow: 0.35, edge: 0.5 }],
  macro: ['ماكرو', { ca: 0.0007, dof: 2 }], mist: ['مرشّح ضباب Pro-Mist', { hal: 0.25, glow: 0.9 }], fish: ['عين السمكة', { dist: 0.55, ca: 0.0016 }], tilt: ['إمالة وإزاحة (مجسّم صغير)', { tilt: 0.03 }], probe: ['حلم: أطراف ضائعة', { edge: 1.4, ca: 0.003, glow: 0.4 }],
};
export const STOCKS = {
  '': ['رقمي نظيف', {}], 35: ['فيلم 35mm', { grain: 0.045, weave: 0.0006, hal: 0.45, soft: 0.25 }], 16: ['فيلم 16mm', { grain: 0.095, weave: 0.0016, hal: 0.55, soft: 0.95, vig: 0.12 }], 8: ['سوبر 8 منزلي', { grain: 0.1, weave: 0.0032, hal: 0.6, soft: 1.3, leak: 0.5, vig: 0.3, old: 0.25 }],
  vhs: ['شريط VHS', { soft: 1.1, ca: 0.0038, vhs: 1, grain: 0.03 }], silent: ['سينما صامتة', { grain: 0.09, weave: 0.004, old: 1, vig: 0.4, mono: 1, soft: 0.6 }],
};
/** Everything the lens and the stock do to the picture, as numbers for the shader. */
export function optics(c, g = {}) { const L = (LENSES[c?.lens || ''] || LENSES[''])[1], S = (STOCKS[g.stock || ''] || STOCKS[''])[1]; const add = (k) => (L[k] || 0) + (S[k] || 0); return { sq: L.sq || 1, dofx: L.dof || 1, streak: (L.streak || 0) * (g.streak ?? 1), dist: (L.dist || 0), tilt: L.tilt || 0, edge: L.edge || 0, glow: L.glow || 0, ca: add('ca'), hal: add('hal'), grain: S.grain || 0, weave: S.weave || 0, soft: S.soft || 0, leak: Math.max(S.leak || 0, g.leak || 0), old: S.old || 0, vhs: S.vhs || 0, mono: S.mono || 0, vig: S.vig || 0 }; }

// ---------- transitions ----------
export const TRANSITIONS = { '': 'قطع مباشر', dissolve: 'مزج تدريجي', black: 'عبر الأسود', white: 'وميض أبيض', whip: 'التفاتة خاطفة', zoom: 'اندفاع زوم', wipe: 'مسح جانبي', clock: 'مسح دائري كالساعة', iris: 'قزحية تتفتح', luma: 'تذوب من الأضواء', glitch: 'تشويش رقمي' };
const TWO = ['dissolve', 'wipe', 'clock', 'iris', 'luma'];
/** The transition in effect at t: {k, u 0..1, from (camera before), two (needs both pictures)}. */
export function transitionAt(cuts, t) { for (let i = 1; i < cuts.length; i++) { const c = cuts[i], k = c.tr?.k; if (!k) continue; const d = c.tr.d || 0.6, two = TWO.includes(k), a = two ? c.t : c.t - d / 2; if (t >= a && t < a + d) return { k, u: (t - a) / d, two, from: cuts[i - 1].cam, dir: c.tr.dir || 1 }; } return null; }
export const TWO_INDEX = { dissolve: 0, wipe: 1, clock: 2, iris: 3, luma: 4 };
