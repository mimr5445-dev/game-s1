// The film language: what a film script can call. Runs inside an isolated worker that has no page, network or storage.
// It only describes the film; `build.js` turns the description into scenes. `__D` holds the catalogue, `__U` the address of the script.
'use strict';
(() => {
  const D = self.__D, notes = [], films = []; let n = 0;
  const id = (p) => p + (++n).toString(36), r3 = (x) => +(+x).toFixed(3), RAD = Math.PI / 180;
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), num = (x) => typeof x === 'number' && Number.isFinite(x);
  /** Line of the script that is being run. */
  const line = (e = new Error()) => { for (const l of String(e.stack || '').split('\n')) { const i = l.indexOf(self.__U); if (i >= 0) { const m = l.slice(i + self.__U.length).match(/^:(\d+)/); if (m) return +m[1]; } } return 0; };
  const note = (msg, kind = 'warn') => { if (notes.length < 200) notes.push({ msg, line: line(), kind }); };
  const fail = (msg) => { throw new Error(msg); };

  /** Seconds a line needs: the same table the lips are driven by. */
  const speak = (text) => { let n = 0, last = null; for (const c of text.toLowerCase()) { if (/\s/.test(c)) { n += 0.055; last = null; continue; } if (/[.!?؟،,;؛:…]/.test(c)) { n += /[,،:;؛]/.test(c) ? 0.22 : 0.42; last = null; continue; } const v = D.mouth[c]; if (!v) continue; const w = 'aeiou'.includes(v[0]) && v !== 'nn'; if (last === 0 && !w) n += 0.045; n += w ? 0.12 : 0.075; last = +w; } return Math.max(0.8, n); };
  // ---------- names ----------
  const norm = (s) => String(s).toLowerCase().replace(/[\u064b-\u0652\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[\s_\-—:()]+/g, '');
  const far = (a, b) => { let p = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const q = [i]; for (let j = 1; j <= b.length; j++) q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = q; } return p[b.length]; };
  const ALIAS = {
    clip: { idle_breath: 'idle_breathe', punch: 'punch-cross', kick: 'kick-front', sit: 'sit_chair_idle', stand: 'idle', fall: 'death-b', die: 'death-a', death: 'death-a', jump: 'jump-2', talking: 'talk', listening: 'listen', waving: 'wave', walking: 'walk', running: 'run', pickup: 'pick-up', phone: 'phone_talk', cry: 'sit-ground-crying', crying: 'sit-ground-crying', sneak: 'walk-stealth', dance1: 'dance', applaud: 'clap', nod: 'listen_accept', aim: 'pistol-aim-neutral', shoot: 'pistol-shoot' },
    face: { fear: 'afraid', scared: 'afraid', anger: 'angry', joy: 'happy', sadness: 'sad', shocked: 'surprised', surprise: 'surprised', disgust: 'disgusted', hurt: 'pain', none: 'neutral', calm: 'neutral', worried: 'afraid', nervous: 'afraid' },
    shot: { close: 'closeup', cu: 'closeup', closeup1: 'closeup', bcu: 'ecu', extremecloseup: 'ecu', eyes: 'ecu', mediumcloseup: 'mcu', ms: 'medium', mid: 'medium', fs: 'full', long: 'full', ls: 'full', ws: 'wide', ews: 'est', establishing: 'est', extremewide: 'est', overtheshoulder: 'ots', overshoulder: 'ots', twoshot: 'two', side: 'profile', behind: 'back', top: 'bird', overhead: 'bird', ground: 'worm', american: 'cowboy' },
    move: { static: 'none', dollyin: 'push', pushin: 'push', dollyout: 'pull', pullout: 'pull', pullback: 'pull', arc: 'orbit', vertigo: 'dollyzoom', crashzoom: 'crash', tracking: 'truck', crane: 'craneup', drone: 'droneout', handheld: 'hand' },
    tr: { cut: '', none: '', fade: 'dissolve', crossfade: 'dissolve', dip: 'black', fadeblack: 'black', flash: 'white' },
  };
  const KINDS = { char: 'الشخصية', clip: 'الحركة', place: 'المكان', prop: 'الغرض', sound: 'الصوت', face: 'التعبير', look: 'اللون', move: 'حركة الكاميرا', mount: 'التثبيت', rig: 'الحامل', lens: 'العدسة', stock: 'خامة الفيلم', fmt: 'الحساس', tr: 'الانتقال', ease: 'الإيقاع', shot: 'حجم اللقطة', part: 'جزء الجسم' };
  /** The entry of the catalogue somebody means: by id, by Arabic name, or the nearest spelling. */
  const find = (kind, key, quiet) => {
    const L = D[kind]; if (key == null) return null; let x = L.find((e) => e.id === key); if (x) return x; const k = norm(key); x = L.find((e) => e.names.some((m) => norm(m) === k)) || L.find((e) => norm(e.id) === k); if (x) return x; const al = ALIAS[kind] && Object.entries(ALIAS[kind]).find(([a]) => norm(a) === k); if (al) return L.find((e) => e.id === al[1]);
    let best = null, bd = 9; for (const e of L) for (const m of [e.id, ...e.names]) { const q = norm(m); if (!q) continue; const d = far(k, q) / Math.max(k.length, q.length) - (k.length > 2 && (q.startsWith(k) || k.startsWith(q)) ? 0.3 : 0); if (d < bd) { bd = d; best = e; } }
    const use = bd <= 0.4 ? best : null; if (!quiet) note(`${KINDS[kind]} «${key}» غير موجودة${use ? `، فاستُخدم «${use.id}»` : best ? `. أقرب اسم: «${best.id}»` : ''}`); return use;
  };

  // ---------- places in space ----------
  const isActor = (x) => x instanceof Actor, isProp = (x) => x instanceof Prop;
  /** [x, y or null, z] of a point, performer or object at time t, in metres from the middle of the stage. */
  const at = (v, t = 0) => { if (isActor(v)) return v.where(t); if (isProp(v)) return [...v.d.p]; if (Array.isArray(v) && v.length >= 2 && v.every((q) => q == null || num(q))) return v.length === 2 ? [r3(v[0]), null, r3(v[1])] : [r3(v[0]), v[1] == null ? null : r3(v[1]), r3(v[2])]; if (v && num(v.x) && num(v.z)) return [r3(v.x), num(v.y) ? r3(v.y) : null, r3(v.z)]; return fail(`نقطة غير مفهومة: ${show(v)}. اكتبها [x, z] أو [x, y, z] بالأمتار، أو مرّر ممثلاً أو غرضاً`); };
  const show = (v) => { try { return JSON.stringify(v)?.slice(0, 60) ?? String(v); } catch { return String(v); } };
  const ref = (v, t) => (v === 'camera' || v === 'cam' ? { k: 'cam' } : isActor(v) ? { k: 'actor', id: v.d.id } : isProp(v) ? { k: 'prop', id: v.d.id } : v && isActor(v.actor) ? { k: 'actor', id: v.actor.d.id, b: (find('part', v.part || 'head') || {}).id || 'head' } : (() => { const p = at(v, t); return { k: 'pt', p: [p[0], p[1] ?? 1.5, p[2]] }; })());
  const spot = (s, k) => { const L = s.place.spots || {}; if (L[k]) return L[k]; const n = norm(k), e = Object.entries(L).find(([a, x]) => norm(a) === n || norm(x.name) === n); return e ? e[1] : fail(`لا توجد نقطة «${k}» في «${s.place.id}». المتاح: ${Object.keys(L).join('، ') || 'لا شيء'}`); };
  const yawTo = (a, b) => Math.atan2(b[0] - a[0], b[2] - a[2]), dist = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);
  /** Direction somebody faces, in radians: degrees (0 = towards the audience, 90 = to the right of the picture) or something to face. */
  const facing = (f, p, t) => (num(f) ? +(f * RAD).toFixed(5) : f === 'camera' ? 0 : +yawTo(p, at(f, t)).toFixed(5));
  let early = false; const T = (t, who) => { if (num(t)) return Math.max(early ? -600 : 0, r3(t)); /* a scene cut out of a longer one has camera keys before its beginning */ return fail(`${who}: أول قيمة يجب أن تكون الزمن بالثواني، ووصلت ${show(t)}`); };
  const sideOf = (d) => (d === 'left' || d === 'down' || d === 'in' ? -1 : d === 'right' || d === 'up' || d === 'out' ? 1 : num(d) ? (d < 0 ? -1 : 1) : undefined);
  /** Calling something that does not exist explains what does. */
  const guard = (o, what) => new Proxy(o, { get(t, k, r) { if (k in t || typeof k === 'symbol' || k === 'then' || k === 'toJSON') return Reflect.get(t, k, r); const all = Object.getOwnPropertyNames(Object.getPrototypeOf(t)).filter((x) => x !== 'constructor' && !x.startsWith('_')); return () => fail(`لا توجد ${what}.${k}(). المتاح: ${all.join('، ')}`); } });
  const pick = (o, map) => { const r = {}; for (const [k, v] of Object.entries(map)) if (o[k] !== undefined) r[v] = o[k]; return r; };

  // ---------- performers ----------
  class Actor {
    constructor(s, name, model, o = {}) {
      const m = find('char', model ?? name) || D.char[s.d.actors.length % 6]; this.s = s; this.model = m; const k = m.sex === 'f' ? 1 : 0; this.k = k; this.scale = o.scale || 1; this.auto = []; this.sat = [];
      const d = this.d = { id: id('a'), name: String(name ?? m.names[0] ?? m.id), asset: m.id, idle: 'idle_breathe', marks: [], clips: [], lines: [], face: [], look: [], reach: [], phys: [], pose: [], grabs: [], strikes: [] }; if (o.idle) d.idle = find('clip', o.idle)?.id || d.idle;
      if (o.scale && o.scale !== 1) d.scale = o.scale; if (o.mass) d.mass = o.mass; if (o.hardness !== undefined) d.hardness = clamp(o.hardness, 0, 1); if (o.grip) d.grip = o.grip; if (o.fly) d.fly = true; if (o.feet === false) d.feet = false; if (o.blink === false) d.noBlink = true; if (o.morph) d.morph = o.morph; if (o.footsteps === false) d.quiet = true;
      const seat = o.seated && this._seat(o.seated, o.face); const p = seat ? seat.p : at(o.at || [0, 0]), f = seat ? seat.yaw : o.face !== undefined ? facing(o.face, p, 0) : undefined; d.marks.push({ id: id('m'), t: 0, p, ...(f !== undefined ? { yaw: f } : o.at === undefined || o.face === undefined ? { yaw: 0, soft: 1 } : {}) });
      if (seat) { const q = D.clip.find((c) => c.id === 'sit_down_chair'); d.clips.push({ id: id('k'), clip: q.id, t: 0, dur: 0.05, off: q.dur[k], fi: 0, fo: 0 }); this._sitting(0.05, o.clip, 0); }
    }
    get name() { return this.d.name; } get height() { return this.model.h * this.scale; }
    /** Where the performer is at t. */
    where(t = 0) { const m = this.d.marks; let i = m.length - 1; while (i > 0 && m[i].t > t) i--; const a = m[i], b = m[i + 1]; if (!b) return [...a.p]; const u = clamp((t - a.t) / Math.max(1e-3, b.t - a.t), 0, 1); return [r3(a.p[0] + (b.p[0] - a.p[0]) * u), a.p[1], r3(a.p[2] + (b.p[2] - a.p[2]) * u)]; }
    get last() { return this.d.marks[this.d.marks.length - 1]; }
    yawAt(t = 0) { const m = this.d.marks; let y = 0; for (let i = 0; i < m.length; i++) { if (m[i].t > t + 1e-3) break; if (i && dist(m[i - 1].p, m[i].p) > 0.08) y = yawTo(m[i - 1].p, m[i].p); if (m[i].yaw !== undefined) y = m[i].yaw; } return y; }
    _hold(t) { const L = this.last, s = Math.max(t, L.t); if (L.t - t > 0.5) note(`«${this.name}» ما زال يتحرك حتى ${L.t} ث، فبدأت الحركة المطلوبة عند ${t} ث بعد وصوله`); if (s - L.t < 0.04) return L; const m = { id: id('m'), t: r3(s), p: [...L.p] }; if (L.yaw !== undefined) m.yaw = L.yaw; this.d.marks.push(m); return m; }
    /** Exact mark: stand at `p` at time t. */
    mark(t, p, o = {}) { t = T(t, 'mark'); const q = at(p, t), y = o.yaw ?? o.face; const m = { id: id('m'), t, p: q }; if (y !== undefined) m.yaw = facing(y, q, t); if (o.gait) m.gait = o.gait === 'auto' ? 'auto' : find('clip', o.gait)?.id || 'auto'; if (o.body) m.face = +(o.body * RAD).toFixed(5); this.d.marks = this.d.marks.filter((x) => Math.abs(x.t - t) > 1e-3); this.d.marks.push(m); this.d.marks.sort((a, b) => a.t - b.t); this.s._to(t); return t; }
    /** All marks at once, replacing the ones there are: [[t, [x, y, z], { yaw, gait, body }], …] */
    marks(L) { this.d.marks = L.map(([t, p, o = {}]) => { const q = at(p, t), m = { id: id('m'), t: T(t, 'marks'), p: q }; if (o.yaw !== undefined) m.yaw = facing(o.yaw, q, t); if (o.gait) m.gait = o.gait === 'auto' ? 'auto' : find('clip', o.gait)?.id || 'auto'; if (o.body) m.face = +(o.body * RAD).toFixed(5); return m; }).sort((a, b) => a.t - b.t); return this; }
    walk(t, to, o = {}) {
      t = T(t, 'walk'); if (typeof o === 'string') o = { gait: o }; if (Array.isArray(to) && Array.isArray(to[0])) { let e = t; to.forEach((p, i) => { e = this.walk(e, p, { ...o, face: i === to.length - 1 ? o.face : undefined, dur: o.dur && o.dur / to.length, arrive: undefined }); }); return e; }
      this._rise(t); const g = find('clip', o.gait || 'walk') || find('clip', 'walk'); if (!g.speed) { note(`«${g.id}» ليست طريقة مشي، فاستُخدم المشي العادي`); return this.walk(t, to, { ...o, gait: 'walk' }); } const a = this._hold(t); let p = at(to, a.t);
      if (isActor(to) || isProp(to)) { const d = dist(a.p, p), z = isProp(to) ? to._r() + 0.35 : 0.95, gap = o.stop ?? z; if (d <= gap + 0.1) { if (o.face !== undefined || d > 0.05) this.turn(a.t, o.face ?? to, 0.4); return r3(a.t + 0.4); } const u = (d - gap) / d; p = [r3(a.p[0] + (p[0] - a.p[0]) * u), null, r3(a.p[2] + (p[2] - a.p[2]) * u)]; if (o.face === undefined) o = { ...o, face: to }; }
      const d = dist(a.p, p); if (d < 0.1) return a.t; const v = g.speed[this.k] * this.scale * clamp(this.model.h / 1.72, 0.7, 1.05) * (o.pace || 1); const T1 = Math.max(0.3, o.arrive ? o.arrive - a.t : o.dur || d / v + 0.35), real = d / T1 / v; if (real > 2.2) note(`«${this.name}» يقطع ${d.toFixed(1)} م في ${T1.toFixed(1)} ث: أسرع من طاقة «${g.id}». زد المدة أو استخدم run`);
      a.gait = g.id; if (a.soft) { delete a.yaw; delete a.soft; } delete a.face; if (/backwards/.test(g.id)) a.face = Math.PI; else if (g.id === 'strafe-left') a.face = -Math.PI / 2; else if (g.id === 'strafe-right') a.face = Math.PI / 2; const e = { id: id('m'), t: r3(a.t + T1), p }; if (o.face !== undefined) e.yaw = facing(o.face, p, e.t); this.d.marks.push(e); this.s._to(e.t); return e.t;
    }
    run(t, to, o = {}) { return this.walk(t, to, { gait: 'run', ...(typeof o === 'string' ? { gait: o } : o) }); }
    turn(t, to, dur = 0.7) { t = T(t, 'turn'); const a = this._hold(t); if (a.yaw === undefined) a.yaw = this.yawAt(a.t); delete a.soft; const y = facing(to, a.p, a.t); if (Math.abs(Math.atan2(Math.sin(y - a.yaw), Math.cos(y - a.yaw))) < 0.03) return a.t; const e = { id: id('m'), t: r3(a.t + Math.max(0.2, dur)), p: [...a.p], yaw: y }; this.d.marks.push(e); this.s._to(e.t); return e.t; }
    /** Is somewhere else at t, without walking there (hidden by a cut). */
    place(t, p, o = {}) { t = T(t, 'place'); this._rise(t, true); this.d.marks = this.d.marks.filter((m) => m.t < t - 0.015 || !m.t); const L = this.last, m = { id: id('m'), t: r3(Math.max(0, t - 0.01)), p: [...L.p] }; if (L.yaw !== undefined) m.yaw = L.yaw; if (t > 0.02) this.d.marks.push(m); else this.d.marks.length = 0; const q = at(p, t); this.d.marks.push({ id: id('m'), t, p: q, yaw: o.face !== undefined ? facing(o.face, q, t) : 0 }); return t; }
    play(t, clip, o = {}) {
      t = T(t, 'play'); if (num(o)) o = { dur: o }; const c = find('clip', clip); if (!c) return t; const spd = o.speed || 1, full = c.dur[this.k]; const dur = r3(o.until ? Math.max(0.1, o.until - t) : o.dur || (c.loop ? clamp(full / spd, 2, 5) : (full - (o.from || 0)) / spd)); const k = { id: id('k'), clip: c.id, t, dur };
      Object.assign(k, pick(o, { fadeIn: 'fi', fadeOut: 'fo', from: 'off', weight: 'w' })); if (spd !== 1) k.spd = spd; if (o.fadeIn === undefined) k.fi = c.cat === 'fight' || c.cat === 'weapon' ? 0.12 : 0.3; if (o.fadeOut === undefined) k.fo = 0.35; if (o.upper || o.mask === 'upper') k.mask = 'upper'; else if (o.mask === 'full') k.mask = 'full'; else if (o.upper !== false && o.mask !== 'auto' && this._seated(t) && c.cat !== 'sit') k.mask = 'upper'; this.d.clips.push(k); this.s._to(t + dur); return r3(t + dur);
    }
    /** Says a line: lips, subtitle, gesture. Returns the time it ends. */
    say(t, text, o = {}) {
      t = T(t, 'say'); if (num(o)) o = { dur: o }; text = String(text); const dur = r3(o.dur || speak(text)), l = { id: id('n'), t, dur, text }; if (o.audio) l.voice = String(o.audio); if (o.vol !== undefined) l.vol = o.vol; this.d.lines.push(l);
      if (o.feel) this.feel(t, o.feel, dur + 0.4, o.strength ?? 0.8); if (o.to) { const w = ref(o.to, t); if (!this._busy('look', t, t + dur)) this.d.look.push({ id: id('l'), t: r3(Math.max(0, t - 0.3)), dur: r3(dur + 0.8), to: w }); if (isActor(o.to) && !o.to._busy('look', t, t + dur)) o.to.d.look.push({ id: id('l'), t: r3(Math.max(0, t - 0.1)), dur: r3(dur + 0.6), to: { k: 'actor', id: this.d.id } }); }
      if (o.gesture !== false && o.clip !== false) this.auto.push({ t, dur, clip: o.gesture || o.clip, feel: o.feel, to: isActor(o.to) ? o.to : null }); this.s._to(t + dur); return r3(t + dur);
    }
    feel(t, e, dur = 3, w = 1) { t = T(t, 'feel'); const x = find('face', e); if (!x) return t; if (dur && typeof dur === 'object') { w = dur.strength ?? 1; dur = dur.dur ?? 3; } this.d.face.push({ id: id('f'), t, dur: r3(dur), e: x.id, w }); this.s._to(Math.min(t + dur, this.s._end)); return r3(t + dur); }
    look(t, to, dur = 3, w = 1) { t = T(t, 'look'); if (dur && typeof dur === 'object') { w = dur.strength ?? 1; dur = dur.dur ?? 3; } this.d.look.push({ id: id('l'), t, dur: r3(dur), to: ref(to, t), ...(w !== 1 ? { w } : {}) }); return r3(t + dur); }
    reach(t, to, dur = 1.5, hand = 'R') { t = T(t, 'reach'); if (dur && typeof dur === 'object') { hand = dur.hand || 'R'; dur = dur.dur || 1.5; } this.d.reach.push({ id: id('r'), t, dur: r3(dur), hand: /^l/i.test(hand) ? 'L' : 'R', to: ref(to, t) }); this.s._to(t + dur); return r3(t + dur); }
    _seat(seat, face) { if (typeof seat === 'string') seat = spot(this.s, seat); const c = at(seat), y = face !== undefined ? facing(face, c, 0) : isProp(seat) ? seat.d.r[1] : (seat.face || 0) * RAD; return { yaw: +y.toFixed(5), p: [r3(c[0] + Math.sin(y) * 0.44), c[1] ? c[1] : null, r3(c[2] + Math.cos(y) * 0.44)] }; }
    _sitting(t, clip, fi) { const c = clip && find('clip', clip) || D.clip.find((x) => x.id === 'sit_chair_idle'); const k = { id: id('k'), clip: c.id, t: r3(t), dur: 0, open: 1, fi: fi ?? 0.25, fo: 0.3 }; this.d.clips.push(k); this.sat.push({ from: t, to: 1e9, k }); }
    _seated(t) { return this.sat.some((x) => t >= x.from - 1e-3 && t < x.to); }
    _rise(t, jump) { const s = this.sat[this.sat.length - 1]; if (s && s.to > 1e8) { if (jump) { s.to = t; s.k.dur = r3(Math.max(0.1, t - s.k.t)); delete s.k.open; } else if (t > s.from) { note(`«${this.name}» كان جالساً، فأُضيف نهوضه قبل المشي عند ${t} ث`); this.stand(Math.max(s.from + 0.2, t - 1.8)); } } }
    /** Walks to the seat if needed, turns round and sits. Stays until stand(). */
    sit(t, seat, o = {}) { t = T(t, 'sit'); const q = this._seat(seat, o.face); let e = dist(this.where(1e9), q.p) > 0.2 ? this.walk(t, q.p, { gait: o.gait || 'walk', face: q.yaw / RAD }) : this.turn(t, q.yaw / RAD, 0.6); const c = D.clip.find((x) => x.id === 'sit_down_chair'), L = o.dur || 2.2; this.play(e, c.id, { speed: +(c.dur[this.k] / L).toFixed(3), dur: L, mask: 'auto', fadeIn: 0.25 }); e = r3(e + L); this._sitting(e, o.clip); if (o.until) return this.stand(o.until); return e; }
    stand(t, o = {}) { t = T(t, 'stand'); const s = this.sat[this.sat.length - 1]; if (!s || s.to < 1e8) { note(`«${this.name}» ليس جالساً عند ${t} ث`); return t; } t = Math.max(t, r3(s.from + 0.1)); s.to = t; s.k.dur = r3(t - s.k.t); delete s.k.open; const c = D.clip.find((x) => x.id === 'stand_up_chair'), L = o.dur || 1.9; this.play(t, c.id, { speed: +(c.dur[this.k] / L).toFixed(3), dur: L, mask: 'auto', fadeIn: 0.25 }); const e = r3(t + L), m = this._hold(e); void m; return e; }
    /** Takes an object: walks to it, bends or reaches, and carries it from then on. */
    take(t, prop, o = {}) { t = T(t, 'take'); if (!isProp(prop)) return fail('take: مرّر الغرض الذي أنشأته بـ scene.prop'); const p = at(prop); let e = dist(this.where(1e9), p) > prop._r() + 0.75 ? this.walk(t, prop, { gait: o.gait || 'walk', stop: prop._r() + 0.42 }) : this.turn(t, prop, 0.4); const low = (p[1] || 0) + prop.size[1] * 0.5 < 0.55, c = find('clip', o.clip || (low ? 'pick-up' : 'pickup-table')), hand = /^l/i.test(o.hand || (low ? 'L' : 'L')) ? 'L' : 'R', hit = r3(e + c.at); const end = this.play(e, c.id, { mask: this._seated(e) ? 'upper' : 'auto' }); this.reach(Math.max(0, hit - 0.4), prop, 0.75, hand); prop.hold(this, { hand, from: r3(hit + 0.05), offset: o.offset, rot: o.rot }); return end; }
    drop(t, prop, o = {}) { return prop.release(t, o); }
    /** Lays the object down at a point. */
    put(t, prop, p, o = {}) { t = T(t, 'put'); const q = at(p, t); this.reach(Math.max(0, t - 0.5), [q[0], (q[1] || 0) + prop.size[1] * 0.6, q[2]], 0.9, prop.d.attach?.hand || 'R'); prop.lay(t, q, o); return r3(t + 0.4); }
    throw(t, prop, to, o = {}) { t = T(t, 'throw'); const c = D.clip.find((x) => x.id === 'throw-ball'), go = r3(t + c.at), a = this.where(go), b = at(to, go), d = Math.max(0.5, dist(a, b)), v = o.speed || clamp(d * 1.6, 4, 15), time = d / v, up = ((b[1] ?? 1) - 1.6) / time + 4.9 * time; this.turn(t, to, 0.3); this.play(t, c.id); if (!prop.d.attach) prop.hold(this, { hand: 'R', from: 0 }); prop.d.attach.hand = 'R'; prop.release(go, { velocity: [(b[0] - a[0]) / time, up, (b[2] - a[2]) / time] }); return r3(go + time); }
    /** The body falls by physics from t on: struck, pushed or shot. */
    hit(t, o = {}) { t = T(t, 'hit'); if (num(o)) o = { force: o }; const p = { id: id('p'), t, dur: r3(o.recover || 1000), part: find('part', o.part || 'upperChest')?.id || 'upperChest', force: o.force ?? 160, tone: o.tone ?? 0.3 }; if (o.from) { const a = at(o.from, t), b = this.where(t), y = yawTo(a, b); p.dir = [r3(Math.sin(y)), o.up ?? 0.18, r3(Math.cos(y))]; p.local = false; } else { p.dir = o.dir ? at(o.dir).map((x) => x ?? 0) : [0, o.up ?? 0.18, -1]; if (o.world) p.local = false; } this.d.phys.push(p); this.s._to(t + (o.recover ? o.recover + 0.8 : 2.4)); return r3(t + (o.recover ? o.recover + 0.8 : 2.4)); }
    /** Attacks somebody: comes near, strikes, the other reacts, with sound. Returns the moment of contact. */
    strike(t, who, o = {}) {
      t = T(t, 'strike'); if (typeof o === 'string') o = { clip: o }; if (!isActor(who)) return fail('strike: مرّر الممثل الذي يتلقى الضربة'); const c = find('clip', o.clip || 'punch-cross') || find('clip', 'punch-cross'), want = c.reach * this.scale + 0.12, far = dist(this.where(1e9), who.where(t)); let e = t; if (far > want + 0.22) e = this.walk(t, who, { gait: o.gait || (far > 2.5 ? 'run' : 'walk_fast'), stop: want, face: who }); else e = this.turn(t, who, 0.25);
      const spd = o.speed || 1, hit = r3(e + c.at / spd); this.play(e, c.id, { speed: spd, fadeIn: 0.1 }); const legs = /kick/.test(c.id), high = o.part ? o.part === 'head' : /head|hook|cross|jab/.test(c.id); if (o.miss) { who.play(Math.max(0, hit - 0.35), o.react || 'dodge-back'); if (o.sound !== false) this.s.sound(Math.max(0, hit - 0.1), 'whoosh-1', { vol: 0.6 }); return hit; }
      const L0 = { c: who.d.clips.length, p: who.d.phys.length, f: who.d.face.length, s: this.s.d.sounds.length, j: this.s.d.jolts.length };
      if (o.ko) who.hit(hit, { from: this, force: o.force ?? 230, part: o.part || (high ? 'head' : 'upperChest'), tone: 0.22 }); else who.play(Math.max(0, hit - 0.06), o.react || (o.force > 150 ? 'hit-knockback' : high ? 'hit-head' : 'hit-chest'), { fadeIn: 0.06 }); who.feel(hit, 'pain', o.ko ? 6 : 1.2); if (o.sound !== false) { this.s.sound(Math.max(0, hit - 0.16), 'whoosh-1', { vol: 0.35 }); this.s.sound(hit, o.sound || (legs ? 'kick' : ['punch-1', 'punch-2', 'punch-3'][n % 3]), { vol: 0.9 }); if (o.ko) this.s.sound(hit + 0.75, 'body-fall', { vol: 0.8 }); } if (o.shake !== 0) this.s.shake(hit, o.shake ?? (o.ko ? 1.1 : 0.5));
      // the blow is answered by physics at the touch itself, not at this scheduled moment: remember everything it set off
      this.d.strikes.push({ id: id('s'), by: this.d.id, to: who.d.id, t: r3(e), hit, dur: r3(c.dur[this.k] / spd), clip: c.id, ko: !!o.ko, force: who.d.phys[L0.p]?.force ?? o.force ?? null, part: o.part || (high ? 'head' : 'upperChest'), vkId: who.d.clips[L0.c]?.id || null, physId: who.d.phys[L0.p]?.id || null, feelId: who.d.face[L0.f]?.id || null, sounds: this.s.d.sounds.slice(L0.s).map((x) => x.id), shakeId: this.s.d.jolts[L0.j]?.id || null });
      this.lastEnd = r3(e + c.dur[this.k] / spd); return hit;
    }
    /** Grabs somebody: comes near, takes hold of a limb with one hand and keeps hold as they move. Returns the end of the hold. */
    grab(t, who, o = {}) {
      t = T(t, 'grab'); if (typeof o === 'string') o = { part: o }; if (!isActor(who)) return fail('grab: مرّر الممثل الذي تريد إمساكه');
      const part = o.part ? find('part', o.part)?.id || 'foreArmR' : 'foreArmR', hand = /^l/i.test(o.hand || 'R') ? 'L' : 'R', gap = o.stop ?? 0.72;
      const far = dist(this.where(1e9), who.where(t)); const e = far > gap + 0.15 ? this.walk(t, who, { gait: o.gait || (far > 2.5 ? 'run' : 'walk_fast'), stop: gap, face: who }) : this.turn(t, who, 0.25);
      if (o.clip) this.play(e, o.clip);
      const dur = r3(o.until ? Math.max(0.3, o.until - e) : o.dur ?? 2.5);
      this.d.grabs.push({ id: id('g'), t: r3(e), dur, by: who.d.id, hand, part, grip: o.grip ?? 0.85 });
      this.s._to(e + dur); return r3(e + dur);
    }
    /** Lets go of whoever is being held. */
    ungrab(t) { t = T(t, 'ungrab'); const g = [...this.d.grabs].reverse().find((x) => t >= x.t && t < x.t + x.dur); if (g) g.dur = r3(Math.max(0.1, t - g.t)); return t; }
    /** Bends bones by hand: { headY: … } in degrees [x, y, z], added to whatever is playing. */
    pose(t, bones = {}, o = {}) { t = T(t, 'pose'); const b = {}; for (const [k, e] of Object.entries(bones || {})) { if (e.length === 4) { b[k] = e; continue; } const [x, y, z] = e.map((q) => q * RAD / 2), c1 = Math.cos(x), c2 = Math.cos(y), c3 = Math.cos(z), s1 = Math.sin(x), s2 = Math.sin(y), s3 = Math.sin(z); b[k] = [s1 * c2 * c3 + c1 * s2 * s3, c1 * s2 * c3 - s1 * c2 * s3, c1 * c2 * s3 + s1 * s2 * c3, c1 * c2 * c3 - s1 * s2 * s3].map((q) => +q.toFixed(5)); } if (!this.d.pose.length && t > 0.05 && !o.exact) this.d.pose.push({ id: id('b'), t: r3(Math.max(0, t - (o.ramp ?? 0.4))), b: {} }); this.d.pose.push({ id: id('b'), t, b, ...(o.lift ? { h: Array.isArray(o.lift) ? o.lift : [0, o.lift, 0] } : {}) }); this.s._to(t); return t; }
    _busy(k, a, b) { return this.d[k].some((x) => x.t < b - 0.25 && x.t + x.dur > a + 0.25); }
    _done(end) {
      for (const x of this.sat) if (x.k.open) { x.k.dur = r3(Math.max(0.2, end - x.k.t)); delete x.k.open; }
      const FEEL = { angry: 'talk_angry', sad: 'talk_sad', afraid: 'talk_nervous', happy: 'talk_excited', surprised: 'talk_excited', pain: 'talk_nervous' }; const own = this.d.clips.map((c) => [c.t, c.t + c.dur, c.mask]); const free = (a, b, L, seated) => !L.some((c) => (seated ? c[2] === 'upper' : true) && c[0] < b - 0.3 && c[1] > a + 0.3);
      this.auto.forEach((x, i) => { const seated = this._seated(x.t); if (free(x.t, x.t + x.dur, own, seated)) this.d.clips.push({ id: id('k'), clip: x.clip ? find('clip', x.clip)?.id || 'talk' : FEEL[find('face', x.feel, true)?.id] || ['talk_relaxed', 'talk', 'talk_2', 'present'][(i + this.s.d.actors.indexOf(this.d)) % 4], t: r3(Math.max(0, x.t - 0.1)), dur: r3(x.dur + 0.3), fi: 0.35, fo: 0.4, ...(seated || this.d.idle === 'fighting-idle' ? { mask: 'upper' } : {}) }); });
      this.d.clips.sort((a, b) => a.t - b.t);
    }
    /** Any field of the document that has no word of its own. */
    set(o) { Object.assign(this.d, o); return this; }
  }

  // ---------- objects and lamps ----------
  class Prop {
    constructor(s, name, asset, o = {}) { const m = find('prop', asset ?? name); this.s = s; this.size = (m?.size || [0.5, 0.5, 0.5]).map((x) => x * (o.scale || 1)); const r = o.rot ?? 0, on = isProp(o.on) && o.on; const p = o.at ? at(o.at) : on ? [on.d.p[0], null, on.d.p[2]] : [0, null, 0]; if (on) p[1] = on.top; this.d = { id: id('p'), name: String(name ?? m?.names[0] ?? asset), asset: m?.id, p, r: num(r) ? [0, +(r * RAD).toFixed(5), 0] : isActor(r) || isProp(r) ? [0, facing(r, p, 0), 0] : r.map((x) => +(x * RAD).toFixed(5)), s: o.scale || 1, ...(o.hardness !== undefined ? { hardness: clamp(o.hardness, 0, 1) } : {}) }; }
    _r() { return Math.min(this.size[0], this.size[2]) / 2; }
    /** Travels to a point in `dur` seconds. */
    move(t, to, dur = 1, o = {}) { t = T(t, 'prop.move'); const k = this.d.keys ||= [{ id: id('k'), t: 0, p: [...this.d.p], r: [...this.d.r] }], L = k[k.length - 1], q = at(to, t), r = o.rot === undefined ? [...L.r] : num(o.rot) ? [L.r[0], +(o.rot * RAD).toFixed(5), L.r[2]] : o.rot.map((x) => +(x * RAD).toFixed(5)); if (t - L.t > 0.02) k.push({ id: id('k'), t, p: [...L.p], r: [...L.r], ease: o.ease || 'smooth' }); else L.ease = o.ease || 'smooth'; k.push({ id: id('k'), t: r3(t + Math.max(0.02, dur)), p: q, r }); this.s._to(t + dur); return r3(t + dur); }
    /** Exact key. */
    key(t, p, r, o = {}) { (this.d.keys ||= []).push({ id: id('k'), t: T(t, 'prop.key'), p: at(p), r: (r || [0, 0, 0]).map((x) => +(x * RAD).toFixed(5)), ...(o.ease ? { ease: o.ease } : {}) }); return t; }
    hold(a, o = {}) { if (!isActor(a)) return fail('prop.hold: مرّر الممثل الذي يمسك الغرض'); if (this.d.attach) note(`«${this.d.name}» يمسكه شخص واحد في المشهد؛ استُبدل من يمسكه`); const S = /^l/i.test(o.hand || 'R') ? 'L' : 'R'; this.d.attach = { id: a.d.id, hand: S, from: r3(o.from ?? 0), ...(o.to !== undefined ? { to: r3(o.to) } : {}), ...(o.offset ? { p: o.offset } : {}), ...(o.rot ? { r: o.rot.map((x) => +(x * RAD).toFixed(5)) } : {}) }; if (o.grip !== 0) a.d.grip = { ...a.d.grip, [S]: o.grip ?? 0.6 }; return this; }
    lay(t, p, o = {}) { const at0 = this.d.attach; if (at0) at0.to = r3(t); const k = this.d.keys ||= [{ id: id('k'), t: 0, p: [...this.d.p], r: [...this.d.r], ease: 'cut' }]; k[k.length - 1].ease = 'cut'; k.push({ id: id('k'), t: r3(t), p: at(p), r: [0, num(o.rot) ? +(o.rot * RAD).toFixed(5) : this.d.r[1], 0] }); return this; }
    /** Falls and rolls by physics from t on. */
    release(t, o = {}) { t = T(t, 'prop.release'); if (this.d.attach) this.d.attach.to = t; this.d.dyn = { t, v: (o.velocity || [0, 0, 0]).map(r3), ...(o.mass ? { mass: o.mass } : {}) }; this.s._to(t + 1.5); return r3(t + 1.5); }
    physics(t, o) { return this.release(t, o); }
    get top() { return r3((this.d.p[1] || 0) + this.size[1]); }
    set(o) { Object.assign(this.d, o); return this; }
  }

  // ---------- cameras ----------
  class Cam {
    constructor(s, d) { this.s = s; this.d = d; }
    key(t, o = {}) { if (this.d.shot) return fail('اللقطات الآلية (shot) يؤطرها البرنامج. لمفاتيح يدوية استخدم scene.camera'); if (this.d.blank) { this.d.keys.length = 0; delete this.d.blank; } const k = { id: id('k'), t: T(t, 'camera.key') }, L = this.d.keys[this.d.keys.length - 1]; k.p = o.from ? cam3(o.from, 1.6, k.t) : [...(L?.p || [0, 1.6, 4])]; k.to = o.to ? cam3(o.to, isActor(o.to) ? o.to.height * 0.88 : 1.3, k.t) : [...(L?.to || [0, 1.2, 0])]; Object.assign(k, pick(o, { f: 'f', zoom: 'f', roll: 'roll', focus: 'focus', ease: 'ease' })); this.d.keys.push(k); this.d.keys.sort((a, b) => a.t - b.t); return this; }
    /** A camera move over the shot; without a time it lasts the whole shot. */
    move(k, o = {}) { const m = find('move', k); if (m && m.id !== 'none') this.d.moves.push({ id: id('v'), k: m.id, amt: o.amount ?? 1, ...(o.t !== undefined ? { t: r3(o.t) } : {}), ...(o.dur ? { dur: o.dur } : {}), ...(sideOf(o.dir) ? { dir: sideOf(o.dir) } : {}), ...(o.ease ? { ease: find('ease', o.ease)?.id } : {}) }); return this; }
    /** Rides with a performer. */
    mount(k, a, o = {}) { const m = find('mount', k); if (m && isActor(a)) this.d.mount = { k: m.id, id: a.d.id, d: o.distance || 1, dir: sideOf(o.side) || 1 }; return this; }
    follow(a) { this.d.follow = a ? a.d.id : null; return this; }
    aim(a, h) { this.d.aim = a ? a.d.id : null; if (h) this.d.aimH = h; return this; }
    focus(t, to, dur = 0.8) { if (isActor(t)) { this.d.focusOn = t.d.id; return this; } (this.d.racks ||= []).push({ id: id('r'), t: T(t, 'camera.focus'), dur, ...(num(to) ? { m: to } : { to: ref(to, t) }) }); return this; }
    shake(t, w = 1, dur = 0.7) { (this.d.jolts ||= []).push({ id: id('j'), t: T(t, 'camera.shake'), w, dur }); return this; }
    set(o) { Object.assign(this.d, o); return this; }
    split(to, o = {}) { this.d.split = { to: ref(to, 0), x: o.x ?? 0.5, side: sideOf(o.side) || 1 }; return this; }
  }
  const cam3 = (v, y, t) => { const p = at(v, t); return [p[0], isActor(v) || isProp(v) ? y : p[1] ?? y, p[2]]; };
  const camOpts = (o, d) => {
    Object.assign(d, pick(o, { f: 'f', zoom: 'f', mm: 'f', fstop: 'fstop', shake: 'shake', aimHeight: 'aimH' })); if (o.free) d.free = true; if (o.lens) d.lens = find('lens', o.lens)?.id || undefined; if (o.rig) { d.rig = find('rig', o.rig)?.id; d.shake ??= 0.8; } if (o.focus && isActor(o.focus)) d.focusOn = o.focus.d.id; if (o.focus === null) d.focusOn = null; if (isActor(o.follow)) d.follow = o.follow.d.id; else if (o.follow === false) d.noFollow = 1; else if (o.follow === true) d.doFollow = 1; if (isActor(o.aim)) d.aim = o.aim.d.id;
  };
  const trans = (o) => { const k = o.transition ?? o.cut; if (!k) return undefined; const x = typeof k === 'object' ? k : { k, d: o.transitionDur }; const e = find('tr', x.k); return e?.id ? { k: e.id, d: x.d || x.dur || 0.6, ...(sideOf(x.dir) ? { dir: sideOf(x.dir) } : {}) } : undefined; };

  // ---------- scene ----------
  class Scene {
    constructor(f, name, o) {
      this.f = f; o = this.o = { ...f.o, ...o }; const place = find('place', o.place || 'studio') || D.place.find((p) => p.id === 'studio'); this.place = place; this._end = 0; this.cast = []; const d = this.d = { name: String(name || `المشهد ${f.scenes.length + 1}`), place: place.id, actors: [], props: [], lights: [], cams: [], cuts: [], titles: [], sounds: [], speeds: [], jolts: [], clock: o.clock === 'film' ? 'film' : 'story' };
      early = d.clock === 'film'; if (num(o.start) && o.start > 0) d.from = r3(o.start); if (num(o.dur)) d.dur = clamp(o.dur, 0.2, 600); d.grade = {}; this.style(o); if (o.sun || o.env !== undefined || o.exposure !== undefined) this.light0(o); if (o.bars) d.bars = String(o.bars).replace(/:1$/, ''); d.fadeIn = o.fadeIn ?? 0; d.fadeOut = o.fadeOut ?? 0; if (o.subtitles === false || o.subs === false) d.subs = false; const st = o.footsteps ?? place.steps; if (st && st !== 'none') d.steps = typeof st === 'object' ? { s: st.floor, v: st.vol ?? 0.35 } : { s: st === true ? (place.steps && place.steps !== 'none' ? place.steps : 'concrete') : st, v: 0.35 }; if (o.cover) d.cover = o.cover;
    }
    _to(t) { if (t > this._end && t < 599) this._end = r3(t); }
    /** End of everything arranged so far. */
    get end() { return this._end; } get dur() { return this.d.dur ?? this._end; } set dur(v) { this.d.dur = clamp(v, 0.5, 600); }
    style(o = {}) { const g = this.d.grade; if (o.look) g.look = find('look', o.look)?.id || 'cinema'; Object.assign(g, pick(o, { warmth: 'temp', temp: 'temp', brightness: 'exp', exp: 'exp', vignette: 'vig', vig: 'vig', grain: 'grain', bloom: 'bloom', shutter: 'shutter', streak: 'streak', leak: 'leak' })); if (o.stock) g.stock = find('stock', o.stock)?.id || undefined; const m = o.sensor || o.fmt; if (m) { const x = find('fmt', m)?.id; g.fmt = x === 'ff' ? undefined : x; } return this; }
    light0(o) { const p = this.d.light0 ||= {}; if (o.env !== undefined) p.env = o.env; if (o.exposure !== undefined) p.exposure = o.exposure; const s = o.sun; if (s) { p.sun = { ...p.sun }; if (s.power !== undefined) p.sun.i = s.power; if (s.color) p.sun.color = s.color; if (s.dir) p.sun.dir = s.dir; if (s.height !== undefined || s.side !== undefined) { const e = (s.height ?? 45) * RAD, z = (s.side ?? 40) * RAD; p.sun.dir = [Math.sin(z) * Math.cos(e), Math.sin(e), Math.cos(z) * Math.cos(e)].map((x) => +x.toFixed(4)); } } return this; }
    actor(name, model, o) { if (model && typeof model === 'object') { o = model; model = undefined; } const a = guard(new Actor(this, name, model, o), 'actor'); this.d.actors.push(a.d); this.cast.push(a); return a; }
    prop(name, asset, o) { if (asset && typeof asset === 'object') { o = asset; asset = undefined; } const p = guard(new Prop(this, name, asset, o), 'prop'); if (p.d.asset) this.d.props.push(p.d); return p; }
    light(name, o = {}) { if (name && typeof name === 'object') { o = name; name = 'مصباح'; } const p = at(o.at || [1, 2.4, 1.5]), kind = o.kind === 'point' ? 'point' : 'spot'; const d = { id: id('l'), name: String(name || 'مصباح'), kind, on: o.on !== false, color: o.color || '#ffe2b8', i: o.power ?? (kind === 'point' ? 12 : 60), p: [p[0], p[1] ?? 2.4, p[2]] }; if (kind === 'spot') { const q = o.to ? at(o.to) : [0, 1.2, 0]; Object.assign(d, { to: [q[0], q[1] ?? 1.2, q[2]], angle: o.angle ?? 32, soft: o.soft ?? 0.7 }); } this.d.lights.push(d); return d; }
    /** A shot framed by the program: size, on whom, and how the camera behaves. Lasts until the next shot. */
    shot(t, size, who, o = {}) {
      t = T(t, 'shot'); if (who && !isActor(who) && !Array.isArray(who)) { if (typeof who === 'object' && !isProp(who)) { o = who; who = undefined; } else return fail('shot: مرّر الممثل بعد حجم اللقطة'); } let b = o.with; if (Array.isArray(who)) { b = who[1]; who = who[0]; } who ||= this.cast[0]; const k = find('shot', size)?.id || 'medium'; const d = { id: id('c'), name: o.name || '', keys: [], moves: [], shot: { t, k, a: who?.d.id, b: isActor(b) ? b.d.id : undefined, angle: o.angle || 0, raise: o.raise || 0, tight: o.tight || 1 } }; if (!who) d.shot = undefined, d.keys.push({ id: id('k'), t: 0, p: [0.6, 1.55, 4.2], to: [0, 1.05, 0] });
      camOpts(o, d); if (o.roll) d.shot && (d.shot.roll = o.roll); const c = guard(new Cam(this, d), 'camera'); if (o.mount) c.mount(o.mount, isActor(o.of) ? o.of : who, o); const mv = o.move ? [].concat(o.move) : []; for (const m of mv) { const [mk, mo] = typeof m === 'object' ? [m.k || m.kind, m] : [m, o]; if (norm(mk) === 'follow') d.doFollow = 1; else if (norm(mk) === 'hand' || norm(mk) === 'handheld') { d.shake ??= 0.8; d.rig ||= 'hand'; } else c.move(mk, { amount: mo.amount, dir: mo.dir, ease: mo.ease, dur: mo.moveDur ?? (mo === o ? undefined : mo.dur), t: mo === o ? o.moveAt : mo.t }); }
      this.d.cams.push(d); this.d.cuts.push({ id: id('x'), t, cam: d.id, tr: trans(o), line: line() }); this._to(t); return c;
    }
    /** A camera placed by hand. Shown only after cut(). */
    camera(name, o = {}) { if (name && typeof name === 'object') { o = name; name = ''; } const d = { id: id('c'), name: String(name || 'كاميرا'), f: 35, fstop: 2.8, keys: [], moves: [] }; camOpts(o, d); const c = guard(new Cam(this, d), 'camera'); if (o.from || o.to) c.key(0, { from: o.from, to: o.to, roll: o.roll }); for (const k of o.keys || []) c.key(k.t, k); if (!d.keys.length) { c.key(0, {}); d.blank = 1; } for (const m of o.moves || []) c.move(m.k || m.kind, m); if (o.mount) c.mount(o.mount, o.of, o); this.d.cams.push(d); return c; }
    cut(t, cam, tr, dur) { t = T(t, 'cut'); if (!(cam instanceof Cam)) return fail('cut: مرّر كاميرا أنشأتها بـ scene.camera أو scene.shot'); this.d.cuts.push({ id: id('x'), t, cam: cam.d.id, tr: tr ? trans({ transition: tr, transitionDur: dur }) : undefined }); this._to(t); return cam; }
    /** A named point of the place: { x, z, face }. */
    spot(k) { return spot(this, k); }
    set(o) { Object.assign(this.d, o); return this; }
    /** Films the whole dialogue by itself. */
    cover(style = 'classic') { this.d.cover = ['classic', 'intimate', 'tense', 'epic'].includes(style) ? style : 'classic'; return this; }
    title(t, text, o = {}) { t = T(t, 'title'); if (num(o)) o = { dur: o }; const d = { id: id('t'), t, dur: r3(o.dur || 3), text: String(text), style: ['title', 'card', 'lower', 'sub'].includes(o.style) ? o.style : 'title', ...(o.size ? { size: o.size } : {}), ...(o.color ? { color: o.color } : {}), ...(o.joinIn ? { fi: 0 } : {}), ...(o.joinOut ? { fo: 0 } : {}) }; this.d.titles.push(d); this._to(t + d.dur); return r3(t + d.dur); }
    subtitle(t, text, dur = 3) { return this.title(t, text, { style: 'sub', dur }); }
    /** One sound at t. Beds that repeat run to the end of the scene unless `dur` says otherwise. */
    sound(t, name, o = {}) { t = T(t, 'sound'); if (num(o)) o = { vol: o }; const s = find('sound', name); if (!s) return t; const rate = o.speed ?? o.rate ?? 1, bed = s.cat === 'amb' || s.cat === 'music', loop = o.loop ?? s.loop, len = (s.dur - (o.from || 0)) / rate; const d = { id: id('z'), t, audio: s.id, vol: o.vol ?? (s.cat === 'music' ? 0.35 : bed ? 0.5 : 0.8), dur: o.dur ? r3(o.dur) : loop ? null : r3(len), fi: o.fadeIn ?? (bed ? 0.8 : 0), fo: o.fadeOut ?? (bed ? 1.2 : 0.05), ...(loop ? { loop: true } : {}), ...(o.from ? { off: o.from } : {}), ...(rate !== 1 ? { rate } : {}), ...(o.pan ? { pan: clamp(o.pan, -1, 1) } : {}), ...(o.over ? { over: true } : {}) }; this.d.sounds.push(d); if (d.dur && !bed) this._to(Math.min(t + d.dur, Math.max(this._end, t + 1.5))); return r3(t + (d.dur || 0)); }
    music(name, o = {}) { const s = find('sound', name); if (!s) return this; this.sound(o.t || 0, s.id, { fadeIn: 1, fadeOut: 2, loop: true, ...o }); return this; }
    ambience(name, o = {}) { this.sound(o.t || 0, name, { loop: true, ...o }); return this; }
    shake(t, w = 1, dur) { this.d.jolts.push({ id: id('j'), t: T(t, 'shake'), w, dur: dur || (w > 2 ? 1.6 : 0.7) }); return this; }
    /** Changes the pace of everything from t for `dur` seconds of the performance: 0.25 = four times slower, 3 = three times faster. */
    speed(t, dur, rate, o = {}) { t = T(t, 'speed'); this.d.speeds.push({ id: id('w'), t, dur: Math.max(0.1, dur), rate: clamp(rate, 0, 20), ...(o.ramp !== undefined ? { ramp: o.ramp } : {}) }); return this; }
    slow(t, dur = 1, rate = 0.35, o) { return this.speed(t, dur, rate, o); }
    fast(t, dur = 3, rate = 3, o) { return this.speed(t, dur, rate, o); }
    /** Time stands still at t for `sec` seconds while the camera goes on. */
    freeze(t, sec = 2, o = {}) { this.d.speeds.push({ id: id('w'), t: T(t, 'freeze'), dur: sec, rate: 0, ramp: o.ramp ?? 0.15 }); return this; }
    _done() { const end = this.d.dur ?? r3(Math.max(1, this._end) + 0.8); this.cast.forEach((a) => a._done(end)); for (const a of this.cast) for (const m of a.d.marks) delete m.soft; this.d.dur = end; return this.d; }
  }

  class FilmBase {
    constructor(title, o = {}) { if (title && typeof title === 'object') { o = title; title = o.title; } this.o = o; this.scenes = []; this.d = { title: String(title || 'فيلم من الكود'), fps: [24, 25, 30, 60].includes(o.fps) ? o.fps : 24, aspect: ({ '16:9': 16 / 9, '9:16': 9 / 16, '1:1': 1, '4:5': 0.8, '4:3': 4 / 3, '2.39:1': 2.39, 2.39: 2.39, '21:9': 2.39 })[o.aspect] || (num(o.aspect) ? clamp(o.aspect, 0.4, 3) : 16 / 9), music: [] }; }
    scene(name, o = {}) { if (name && typeof name === 'object') { o = name; name = o.name; } const s = guard(new Scene(this, name, o), 'scene'); this.scenes.push(s); return s; }
    /** Music that runs on through the scenes without a break. */
    music(name, o = {}) { const s = find('sound', name); if (s) this.d.music.push({ audio: s.id, len: s.dur, vol: o.vol ?? 0.3, from: o.from ?? 1, to: o.to ?? 1e9, fi: o.fadeIn ?? 1, fo: o.fadeOut ?? 2.5 }); return this; }
  }
  function Film(title, o) { const f = guard(new FilmBase(title, o), 'film'); films.push(f); return f; }
  Object.assign(self, { Film, rand: (a = 0, b = 1) => a + Math.random() * (b - a) });
  self.__finish = () => { const f = films.reverse().find((x) => x.scenes.length); if (!f) return { notes, film: null }; return { notes, film: { ...f.d, scenes: f.scenes.map((s) => s._done()) } }; };
  self.__line = line;
})();
