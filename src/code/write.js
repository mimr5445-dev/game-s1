// Writes a film, or one scene of it, as a script: the same words the director's guide teaches, so it can be edited and run again.
import { PLACE, CHARACTERS, CLIP } from '../engine/catalog.js';

const DEG = 180 / Math.PI, n = (x, d = 3) => +(+x).toFixed(d), deg = (x) => n(x * DEG, 3);
const q = (s) => "'" + String(s ?? '').replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n').replace(/[\u2028\u2029]/g, ' ') + "'";
const raw = (k) => ({ raw: k });
/** A value as code. */
function v(x) {
  if (x && x.raw) return x.raw; if (typeof x === 'number') return String(n(x, 5)); if (typeof x === 'string') return q(x); if (x == null || typeof x === 'boolean') return String(x);
  if (Array.isArray(x)) return '[' + x.map(v).join(', ') + ']'; const e = Object.entries(x).filter(([, y]) => y !== undefined); return e.length ? '{ ' + e.map(([k, y]) => `${/^[A-Za-z_$][\w$]*$/.test(k) ? k : q(k)}: ${v(y)}`).join(', ') + ' }' : '{}';
}
/** `, { … }` or nothing when there is nothing to say. */
const opt = (o) => { const s = v(o); return s === '{}' ? '' : ', ' + s; };
const rest = (o, known) => { const r = {}; for (const [k, x] of Object.entries(o)) if (!known.includes(k) && x !== undefined && x !== null) r[k] = x; return Object.keys(r).length ? r : null; };

function scene(s, first) {
  const O0 = PLACE[s.place.id]?.spawn, O = O0 ? [O0[0], O0[2], O0[1]] : [0, 0, 0], P = (p) => [n(p[0] - O[0]), n((p[1] ?? 0) - O[1]), n(p[2] - O[2])], used = new Set(['s', 'film', 'Film', 'rand']), names = new Map(), out = [], w = (l) => out.push(l && '  ' + l);
  const name = (d, base) => { const m = CHARACTERS.find((c) => c.id === d.asset); let b = base; if (/^[A-Za-z][\w$]*$/.test(d.name || '')) b = d.name[0].toLowerCase() + d.name.slice(1); void m; let k = b, i = 1; if (used.has(k) || base === b) while (used.has(k = b + i)) i++; used.add(k); names.set(d.id, k); return k; };
  const ref = (r) => { if (!r) return raw('null'); if (r.k === 'cam') return 'camera'; if (r.k === 'pt') return P(r.p); const k = names.get(r.id); if (!k) return P([0, 1.5, 0]); return r.k === 'actor' && r.b && r.b !== 'head' ? { actor: raw(k), part: r.b } : raw(k); };
  const g = s.grade || {}, o = s.place.o || {}; const sun = o.sun && { power: o.sun.i, color: o.sun.color, dir: o.sun.dir };
  w(`const s = film.scene(${q(s.name)}, ${v({ clock: 'film', place: s.place.id, dur: n(s.dur), start: s.from || undefined, look: g.look || 'cinema', brightness: g.exp, warmth: g.temp, vignette: g.vig, grain: g.grain, bloom: g.bloom, shutter: g.shutter || undefined, stock: g.stock || undefined, sensor: g.fmt || undefined, streak: g.streak, leak: g.leak, bars: s.bars || undefined, fadeIn: s.fadeIn || undefined, fadeOut: s.fadeOut || undefined, subtitles: s.subs === false ? false : undefined, footsteps: s.steps ? { floor: s.steps.s, vol: s.steps.v ?? 0.35 } : false, env: o.env, exposure: o.exposure, sun: sun || undefined })});`); const more = rest(g, ['look', 'exp', 'temp', 'vig', 'grain', 'bloom', 'shutter', 'stock', 'fmt', 'streak', 'leak']); void more;
  if (s.actors.length || s.props.length) w('');
  for (const a of s.actors) {
    const k = name(a, 'actor'); w(`const ${k} = s.actor(${q(a.name)}, ${q(a.asset)}${opt({ idle: a.idle && a.idle !== 'idle_breathe' ? a.idle : undefined, scale: a.scale && a.scale !== 1 ? a.scale : undefined, mass: a.mass, fly: a.fly || undefined, feet: a.feet === false ? false : undefined, blink: a.noBlink ? false : undefined, footsteps: a.quiet ? false : undefined, grip: a.grip, morph: a.morph })});`);
  }
  for (const p of s.props) { const r = p.r || [0, 0, 0]; w(`const ${name(p, 'prop')} = s.prop(${q(p.name)}, ${q(p.asset)}, ${v({ at: P(p.p), rot: r[0] || r[2] ? r.map(deg) : r[1] ? deg(r[1]) : undefined, scale: p.s && p.s !== 1 ? p.s : undefined })});`); }
  for (const p of s.props) {
    const k = names.get(p.id); for (const x of p.keys || []) w(`${k}.key(${n(x.t)}, ${v(P(x.p))}, ${v((x.r || [0, 0, 0]).map(deg))}${opt({ ease: x.ease })});`);
    const h = p.attach; if (h && names.get(h.id)) w(`${k}.hold(${names.get(h.id)}, ${v({ hand: h.hand || 'R', from: h.from, to: h.to, offset: h.p, rot: h.r?.map(deg), grip: 0 })});`); if (p.dyn) w(h ? `${k}.set(${v({ dyn: p.dyn })});` : `${k}.release(${n(p.dyn.t || 0)}, ${v({ velocity: p.dyn.v, mass: p.dyn.mass })});`);
  }
  for (const l of s.lights || []) w(`s.light(${q(l.name)}, ${v({ kind: l.kind, on: l.on === false ? false : undefined, at: P(l.p), to: l.kind === 'spot' ? P(l.to || [O[0], O[1] + 1, O[2]]) : undefined, power: l.i ?? 20, color: l.color || '#ffffff', angle: l.kind === 'spot' ? l.angle ?? 35 : undefined, soft: l.kind === 'spot' ? l.soft ?? 0.7 : undefined })});`);
  for (const a of s.actors) {
    const k = names.get(a.id); w(''); w(`${k}.marks([${(a.marks || []).map((m) => `[${n(m.t)}, ${v(P(m.p))}${opt({ yaw: m.yaw != null ? deg(m.yaw) : undefined, gait: m.gait, body: m.face ? deg(m.face) : undefined })}]`).join(', ')}]);`);
    for (const c of a.clips || []) w(`${k}.play(${n(c.t)}, ${q(c.clip)}, ${v({ dur: n(c.dur), fadeIn: c.fi ?? 0.25, fadeOut: c.fo ?? 0.3, speed: c.spd && c.spd !== 1 ? c.spd : undefined, from: c.off || undefined, weight: c.w, mask: c.mask || undefined })});${CLIP[c.clip] ? ` // ${CLIP[c.clip].name}` : ''}`);
    for (const l of a.lines || []) w(`${k}.say(${n(l.t)}, ${q(l.text)}, ${v({ dur: n(l.dur), audio: l.audio || undefined, vol: l.vol, gesture: false })});`);
    for (const f of a.face || []) w(`${k}.feel(${n(f.t)}, ${q(f.e)}, ${n(f.dur)}, ${n(f.w ?? 1)});`);
    for (const l of a.look || []) w(`${k}.look(${n(l.t)}, ${v(ref(l.to))}, ${n(l.dur)}${l.w != null && l.w !== 1 ? ', ' + n(l.w) : ''});`);
    for (const r of a.reach || []) w(`${k}.reach(${n(r.t)}, ${v(ref(r.to))}, ${n(r.dur)}, ${q(r.hand || 'R')});`);
    for (const p of a.phys || []) w(`${k}.hit(${n(p.t)}, ${v({ part: p.part, force: p.force, dir: p.dir, world: p.local === false || undefined, tone: p.tone, recover: p.dur < 999 ? n(p.dur) : undefined })});`);
    for (const b of a.pose || []) w(`${k}.pose(${n(b.t)}, ${v(b.b)}, ${v({ lift: b.h, exact: true })});`);
  }
  const cam = new Map(); w(''); (s.cams || []).forEach((c, i) => {
    const k = 'cam' + (i + 1); cam.set(c.id, k); const who = (id) => (names.get(id) ? raw(names.get(id)) : undefined);
    w(`const ${k} = s.camera(${q(c.name)}, ${v({ f: c.f, fstop: c.fstop, lens: c.lens || undefined, rig: c.rig, shake: c.shake || (c.rig ? 0 : undefined), focus: who(c.focusOn), follow: who(c.follow), aim: who(c.aim), aimHeight: c.aimH, free: c.free || undefined })});`);
    for (const x of c.keys) w(`${k}.key(${n(x.t)}, ${v({ from: P(x.p), to: P(x.to), f: x.f, roll: x.roll || undefined, focus: x.focus || undefined, ease: x.ease })});`);
    if (c.mount?.id && who(c.mount.id)) w(`${k}.mount(${q(c.mount.k)}, ${names.get(c.mount.id)}, ${v({ distance: c.mount.d ?? 1, side: c.mount.dir ?? 1 })});`); for (const m of c.moves || []) w(`${k}.move(${q(m.k)}, ${v({ t: n(m.t), dur: n(m.dur), amount: m.amt ?? 1, dir: m.dir, ease: m.ease })});`); for (const r of c.racks || []) w(`${k}.focus(${n(r.t)}, ${r.to ? v(ref(r.to)) : n(r.m)}, ${n(r.dur)});`); for (const j of c.jolts || []) w(`${k}.shake(${n(j.t)}, ${n(j.w ?? 1)}, ${n(j.dur ?? 0.7)});`); if (c.split?.to) w(`${k}.split(${v(ref(c.split.to))}, ${v({ x: c.split.x ?? 0.5, side: c.split.side ?? 1 })});`);
  });
  for (const c of s.cuts || []) if (cam.has(c.cam)) w(`s.cut(${n(c.t)}, ${cam.get(c.cam)}${c.tr?.k ? ', ' + v({ k: c.tr.k, d: c.tr.d ?? 0.6, dir: c.tr.dir }) : ''});`);
  if ((s.titles || []).length + (s.sounds || []).length + (s.time || []).length) w('');
  for (const t of s.titles || []) w(`s.title(${n(t.t)}, ${q(t.text)}, ${v({ dur: n(t.dur), style: t.style, size: t.size, color: t.color, joinIn: t.fi === 0 || undefined, joinOut: t.fo === 0 || undefined })});`);
  for (const z of s.sounds || []) if (!z.of) w(`s.sound(${n(z.t)}, ${q(z.audio)}, ${v({ vol: z.vol ?? 0.6, dur: n(z.dur), loop: !!z.loop, from: z.off || undefined, fadeIn: z.fi ?? 0.2, fadeOut: z.fo ?? 0.6, speed: z.rate && z.rate !== 1 ? z.rate : undefined, pan: z.pan || undefined, over: z.over || undefined })});`);
  for (const x of s.time || []) w(`s.speed(${n(x.t)}, ${n(x.dur)}, ${n(x.rate)}${opt({ ramp: x.ramp })});`); return (first ? '' : '\n') + `// ---------- ${String(s.name).replace(/\s+/g, ' ')} ----------\n{\n${out.join('\n')}\n}\n`;
}
/** The script of a project; `list` are the scenes to write. */
export function writeFilm(p, list = p.scenes) {
  const mine = new Set(); for (const s of list) for (const id of [s.place.id, ...s.actors.map((a) => a.asset), ...s.actors.flatMap((a) => (a.clips || []).map((c) => c.clip.split('#')[0])), ...s.props.map((x) => x.asset), ...s.sounds.map((x) => x.audio), ...s.actors.flatMap((a) => (a.lines || []).map((l) => l.audio))]) if (/^(ch|mo|pr|pl|au)[a-z0-9]{6,9}$/.test(id || '')) mine.add(id);
  return `// ${String(p.title).replace(/\s+/g, ' ')} — كود فيلم من ستوديو ٠٤. عدّله أو أعطه لأي نموذج ذكاء مع دليل المخرج، ثم شغّله في «فيلم من كود».\n// الأزمنة هنا بزمن الفيلم (clock: 'film')، والمسافات بالأمتار من منتصف المكان، والزوايا بالدرجات.\n${mine.size ? '// يستخدم هذا الفيلم ملفات مستوردة موجودة على هذا الجهاز فقط. لنقلها معه احفظ ملف المشروع (.film).\n' : ''}const film = Film(${q(p.title)}, ${v({ fps: p.fps || 24, aspect: p.aspect || 16 / 9 })});\n\n${list.map((s, i) => scene(s, !i)).join('')}`;
}
