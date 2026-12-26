// Cutting a film: any stretch of a scene can become a scene of its own that shows exactly the same pictures.
// A piece begins inside the performance (`from`, in seconds); everything on the film's clock moves with the cut.
import { rawStory } from './cinema.js';

const Z = 1e-3, r4 = (x) => +x.toFixed(4), clone = (x) => JSON.parse(JSON.stringify(x)), uid = (p) => p + Math.random().toString(36).slice(2, 9);
const byTime = (l) => [...l].sort((x, y) => x.t - y.t);
/** Shortest piece that can exist, in seconds. */
export const LEAST = 0.2;

export const offsets = (scenes) => { let t = 0; return scenes.map((s) => { const a = t; t = r4(t + s.dur); return a; }); };

/** Sounds that run on past their scene (`over`) are heard in the scenes after it: each of those gets a copy (`of`) that is already playing. */
export function relay(scenes) {
  if (!scenes.some((s) => s.sounds?.some((x) => x.over || x.of))) return scenes; const at = offsets(scenes);
  for (const s of scenes) if (s.sounds?.some((x) => x.of)) s.sounds = s.sounds.filter((x) => !x.of);
  scenes.forEach((s, i) => { for (const x of [...(s.sounds || [])]) if (x.over && !x.of) { if (x.t + x.dur <= s.dur + Z) { delete x.over; continue; } for (let j = i + 1; j < scenes.length && at[i] + x.t + x.dur > at[j] + Z; j++) scenes[j].sounds.push({ ...x, id: `${x.id}~${i}.${j}`, of: x.id, t: r4(at[i] + x.t - at[j]) }); } }); return scenes;
}

/** Seconds a..b of scene d. `a` may be below zero, down to -d.from: the piece then begins earlier. */
export function part(d, a, b) {
  const n = clone(d), mv = (l) => { for (const x of l || []) x.t = r4(x.t - a); };
  const cuts = byTime(n.cuts); let i = 0; while (cuts[i + 1] && cuts[i + 1].t <= a + Z) i++;
  n.cuts = cuts.filter((c, k) => k >= i && (k === i || c.t < b - Z)); mv(n.cuts); n.cuts[0].t = 0; if (a > Z) delete n.cuts[0].tr;
  for (const k of ['titles', 'sounds', 'time']) if (n[k]) { n[k] = n[k].filter((x) => x.t + (x.dur || 0) > a + Z && x.t < b - Z); mv(n[k]); }
  if (!n.time?.length) delete n.time;
  // Keys and moves outside the piece stay: they decide how the camera stands and travels inside it.
  n.cams = n.cams.filter((c) => n.cuts.some((x) => x.cam === c.id)); for (const c of n.cams) for (const k of ['keys', 'moves', 'racks', 'jolts']) mv(c[k]);
  delete n.from; const from = r4(rawStory(d, a) - rawStory(n, 0)); if (from > 1e-4) n.from = from;
  if (a > Z) delete n.fadeIn; if (b < d.dur - Z) delete n.fadeOut; n.dur = r4(b - a); return n;
}

/** Every scene as one piece, or several where `at(i)` names moments to cut at. */
const chop = (scenes, at) => scenes.flatMap((d, i) => { const T = [0, ...[...new Set(at(i) || [])].filter((t) => t > Z && t < d.dur - Z).sort((x, y) => x - y), d.dur]; return T.slice(1).map((b, k) => ({ i, a: T[k], b })); });
const same = (x, y) => Math.abs(x - y) < Z * 2, len = (p) => p.b - p.a;
const take = (list, i, a, b) => list.findIndex((p) => p.i === i && same(p.a, a) && same(p.b, b));
const start = (list, n) => list.slice(0, n).reduce((t, p) => t + len(p), 0);

/**
 * Makes scenes of the pieces `after` that came from `before`. Neighbours that were one scene become one again unless `solo`.
 * Sounds that cross a cut are not cut with the picture: `heard(t, end)` says where one goes that began at t of the film (null: it goes away).
 * `kept(old, new)` reports renamed cuts.
 */
function join(scenes, before, after, heard, kept) {
  const at = offsets(scenes), free = [];
  const src = scenes.map((d, i) => { const own = [], P = before.filter((p) => p.i === i); for (const x of d.sounds || []) { if (x.of) continue; const e = x.over ? x.t + x.dur : Math.min(x.t + x.dur, d.dur); if (x.over || !P.some((p) => p.a <= x.t + Z && e <= p.b + Z)) free.push({ x: { ...x, dur: r4(e - x.t) }, g: at[i] + x.t, e: at[i] + e }); else own.push(x); } return own.length === (d.sounds || []).length ? d : { ...d, sounds: own }; });
  const L = []; for (const p of after) { const q = L[L.length - 1]; if (q && q.i === p.i && same(q.b, p.a) && !p.solo && !p.d && !q.d) q.b = p.b; else L.push({ ...p }); }
  const used = new Set(), names = new Set(scenes.map((s) => s.name)); const out = L.map((p) => {
    const d = p.d || src[p.i], again = used.has(p.i); used.add(p.i); const n = !p.d && p.a < Z && p.b > d.dur - Z ? (again ? clone(d) : d) : part(d, p.a, p.b);
    if (again) { n.id = uid('s'); for (const c of n.cuts) { const was = c.id; c.id = uid('x'); kept?.(was, c.id); } const base = d.name.replace(/ · \d+$/, ''); let k = 2; while (names.has(`${base} · ${k}`)) k++; n.name = `${base} · ${k}`; names.add(n.name); } return n;
  });
  const to = offsets(out); for (const { x, g, e } of free) { const t = heard ? heard(g, e) : g; if (t == null) continue; const k = Math.max(0, to.findLastIndex((o) => o <= t + Z)); if (t > to[k] + out[k].dur - Z) continue; out[k] = { ...out[k], sounds: [...(out[k].sounds || []), { ...x, t: Math.max(0, r4(t - to[k])), over: true }] }; }
  return out.some((s) => s.sounds?.some((x) => x.over || x.of)) ? relay(out.map((s) => ({ ...s, sounds: (s.sounds || []).map((x) => ({ ...x })) }))) : out;
}

/** Cuts scene i in two at t. */
export function split(scenes, i, t, kept) { const L = chop(scenes, (k) => k === i && [t]), p = L.find((x) => x.i === i && same(x.a, t)); if (p && t > Z) p.solo = true; return join(scenes, L, L, null, kept); }
/** Takes seconds a..b of scene i out; what follows moves up. */
export function cutOut(scenes, i, a, b, kept) {
  const L = chop(scenes, (k) => k === i && [a, b]), n = take(L, i, a, b); if (n < 0 || L.length < 2) return scenes; const A = start(L, n), B = A + b - a, after = L.filter((_, k) => k !== n);
  return join(scenes, L, after, (g, e) => (g < A + Z ? g : g >= B - Z ? g - (B - A) : e - B < (e - g) / 2 ? null : A), kept);
}
/** Shows seconds a..b of scene i once more, right after themselves. */
export function again(scenes, i, a, b, kept) { const L = chop(scenes, (k) => k === i && [a, b]), n = take(L, i, a, b); if (n < 0) return scenes; const B = start(L, n) + b - a, after = [...L]; after.splice(n + 1, 0, { ...L[n], solo: true }); if (after[n + 2]) after[n + 2] = { ...after[n + 2], solo: true }; return join(scenes, L, after, (g) => (g < B - Z ? g : g + b - a), kept); }
/** Moves seconds a..b of scene i to moment u of scene j. Returns the scenes and where in the film the piece went, or null. */
export function move(scenes, i, a, b, j, u, kept) {
  const L = chop(scenes, (k) => [...(k === i ? [a, b] : []), ...(k === j ? [u] : [])]), n = take(L, i, a, b); if (n < 0 || (j === i && u > a - Z && u < b + Z)) return null;
  let to = L.findIndex((p) => p.i === j && same(p.a, u)); if (to < 0) to = L.findLastIndex((p) => p.i === j) + 1; if (to === n || to === n + 1) return null;
  const after = L.map((p) => ({ ...p })), [m] = after.splice(n, 1); if (to > n) to--; m.solo = true; if (after[to]) after[to].solo = true; after.splice(to, 0, m); return { scenes: join(scenes, L, after, null, kept), at: r4(start(after, to)) };
}
/** Moves one edge of the shot a..b of scene i (`side` 'l' or 'r') to `to`: what follows moves with it. Beyond the shot, more of the performance is shown through its own camera. */
export function trim(scenes, i, a, b, side, to, kept) {
  if (side === 'l' ? to > a + Z : to < b - Z) return side === 'l' ? cutOut(scenes, i, a, Math.min(to, b - LEAST), kept) : cutOut(scenes, i, Math.max(to, a + LEAST), b, kept);
  const d = scenes[i]; if (side === 'l') to = Math.max(to, -(d.from || 0)); const by = side === 'l' ? a - to : to - b; if (by < Z) return scenes;
  if (side === 'r' && b > d.dur - Z) { const L = chop(scenes, () => null), out = join(scenes, L, L, (g) => (g < offsets(scenes)[i] + d.dur - Z ? g : g + by), kept), k = out.findIndex((s) => s.id === d.id); out[k] = { ...out[k], dur: r4(d.dur + by) }; return relay(out.map((s) => ({ ...s, sounds: (s.sounds || []).map((x) => ({ ...x })) }))); }
  const L = chop(scenes, (k) => k === i && [a, b]), n = take(L, i, a, b); if (n < 0) return scenes; const own = byTime(d.cuts).filter((c) => c.t < a + Z).pop(), at = start(L, n) + (side === 'l' ? 0 : b - a), inside = (l) => (l || []).filter((x) => x.t < b - Z && x.t + (x.dur || 0) > a + Z);
  const after = [...L]; after[n] = { i, a: side === 'l' ? to : a, b: side === 'r' ? to : b, solo: true, d: { ...d, cuts: [{ ...own, t: Math.min(a, to) }], titles: inside(d.titles), sounds: (d.sounds || []).filter((x) => !x.of && !x.over && x.t > a - Z && x.t + x.dur < b + Z) } };
  return join(scenes, L, after, (g) => (g < at - (side === 'r' ? Z : -Z) ? g : g + by), kept);
}
