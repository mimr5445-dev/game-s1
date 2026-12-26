// Turns the film a script described into scenes of the studio: puts it on the ground of its place, times it, and frames its shots.
import * as THREE from 'three';
import { SceneRuntime } from '../engine/scene.js';
import { PLACE } from '../engine/catalog.js';
import { MOVES, film as filmTime, story } from '../engine/cinema.js';
import { FLOORS } from '../engine/audio.js';
import { shotFor, clearView, furniture } from '../ui/direct.js';
import { coverage, layMove } from '../ui/camera.js';
import { relay } from '../engine/pieces.js';
import { uid } from '../store.js';
import { mine } from '../ui/library.js';

const V = (a) => new THREE.Vector3(...a), n3 = (x) => +x.toFixed(3), clean = (o) => { for (const k of Object.keys(o)) if (o[k] === undefined) delete o[k]; return o; };
const BLANK = ['closeup', 'mcu', 'ecu', 'medium', 'cowboy', 'full', 'low', 'high', 'hands', 'profile', 'back', 'worm', 'dutch'], AFAR = ['wide', 'est', 'bird'];
const ARRIVES = ['whip', 'panto', 'tiltup', 'tiltdown', 'boom', 'jib', 'cranedown', 'dronein', 'upright'];

/** Moves everything of the scene that has a position from the middle of the stage to where the stage is. */
function settle(d, O) {
  const mv = (p) => { if (!p) return p; p[0] = n3(p[0] + O[0]); p[2] = n3(p[2] + O[2]); if (p[1] != null) p[1] = n3(p[1] + O[1]); return p; }, ref = (r) => { if (r?.k === 'pt') mv(r.p); };
  for (const a of d.actors) { for (const m of a.marks) mv(m.p); for (const l of [...a.look, ...a.reach]) ref(l.to); } for (const p of d.props) { mv(p.p); p.keys?.forEach((k) => mv(k.p)); } for (const l of d.lights) { mv(l.p); mv(l.to); } for (const c of d.cams) { for (const k of c.keys) { mv(k.p); mv(k.to); } c.racks?.forEach((r) => ref(r.to)); ref(c.split?.to); }
}
/** Finds the height of the ground under everything that was given without one. */
function ground(rt, d, O) {
  const y = (p) => { if (p[1] == null) p[1] = n3(rt.ground(p[0], p[2], O[1] + 0.4)); }; for (const a of d.actors) for (const m of a.marks) y(m.p); for (const p of d.props) { y(p.p); p.keys?.forEach((k) => y(k.p)); }
}
const covered = (F, r, ramp) => F - (1 - r) * (F - Math.min(ramp, F / 2.5)); // performance seconds shown by F film seconds
/** Lays slow motion, fast motion and freezes on the film's clock. */
function pace(d, S, note) {
  const list = S.speeds.sort((a, b) => a.t - b.t); if (!list.length) return; d.time = []; if (S.clock === 'film') { d.time = list.map((x) => clean({ ramp: x.ramp, ...x })); return; } let end = -1;
  for (const x of list) { if (x.t < end - 1e-3) { note(`سرعة متداخلة مع سابقتها عند ${x.t} ث في «${d.name}»؛ أُهملت الثانية`); continue; } const ramp = x.ramp ?? 0.25, t = filmTime(d, x.t); let F = x.dur; if (x.rate > 0) { let a = 0, b = x.dur / Math.min(1, x.rate) + 5; for (let i = 0; i < 50; i++) { const m = (a + b) / 2; if (covered(m, x.rate, ramp) < x.dur) a = m; else b = m; } F = b; end = x.t + x.dur; } else end = x.t + 0.01; d.time.push(clean({ id: x.id, t: n3(t), dur: n3(F), rate: x.rate, ramp: x.ramp })); }
  if (!d.time.length) delete d.time;
}

async function scene(engine, S, F, note, tick) {
  const O0 = PLACE[S.place]?.spawn, O = O0 ? [O0[0], O0[2], O0[1]] : [0, 0, 0]; S = structuredClone(S); settle(S, O); const list = await Promise.resolve(mine);
  for (const a of S.actors) for (const l of a.lines) if (l.voice) { const v = list.find((x) => x.kind === 'audio' && [x.id, x.title, x.name].includes(l.voice)); if (v) l.audio = v.id; else note(`تسجيل الصوت «${l.voice}» غير موجود في مكتبتك، فبقيت الجملة نصاً`); delete l.voice; }
  const { sun, env, exposure } = S.light0 || {}, o = clean({ sun, env, exposure }); if (sun) o.sun = { ...PLACE[S.place]?.sun, ...sun }; // a sun given in part keeps the rest of the place's own
  const d = clean({ id: uid('s'), name: S.name, dur: S.dur, from: S.from, place: { id: S.place, ...(Object.keys(o).length ? { o } : {}), ...(S.placeSet || {}) }, actors: S.actors, props: S.props, lights: S.lights, titles: [], sounds: [], cams: [{ id: 'own', name: '', f: 35, fstop: 4, keys: [{ id: 'k0', t: 0, p: [O[0] + 0.6, O[1] + 1.55, O[2] + 4.2], to: [O[0], O[1] + 1.05, O[2]] }] }], cuts: [], grade: { look: 'cinema', ...S.grade }, bars: S.bars || '', fadeIn: S.fadeIn, fadeOut: S.fadeOut, subs: S.subs, steps: S.steps && FLOORS[S.steps.s] ? S.steps : undefined }); d.titles = S.titles; d.sounds = S.sounds;
  if (S.steps && !FLOORS[S.steps.s]) note(`أرضية الخطوات «${S.steps.s}» غير معروفة. المتاح: ${Object.keys(FLOORS).join('، ')}`);
  for (const l of [d.actors.flatMap((a) => a.marks), d.props]) for (const m of l) if (m.p[1] == null) (m.lift = true, m.p[1] = O[1]); // a height until the ground is known
  for (const p of d.props) p.keys?.forEach((k) => { if (k.p[1] == null) (k.lift = true, k.p[1] = O[1]); });
  const own = S.clock === 'film', T = (t) => (own ? t : n3(filmTime(d, t))); pace(d, S, note); if (!own) d.dur = n3(filmTime(d, S.dur));
  const rt = new SceneRuntime(engine, d);
  try {
    tick(0.05); await rt.sync((e) => { if (e?.total) tick(0.05 + 0.4 * Math.min(1, e.loaded / e.total)); }); await rt.settle(); tick(0.5); for (const e of rt.errors) note('لم يُحمَّل: ' + e);
    for (const l of [d.actors.flatMap((a) => a.marks), d.props, d.props.flatMap((p) => p.keys || [])]) for (const m of l) if (m.lift) { delete m.lift; m.p[1] = null; } ground(rt, d, O); seats(rt, d, note); await rt.sync();
    if (!own && crossing(rt, d, O, note)) await rt.sync();
    // sounds, titles and shakes follow the performance through slow motion
    for (const x of d.titles) x.t = T(x.t); for (const x of d.sounds) { const e = x.dur && x.loop && !own ? T(x.t + x.dur) : null; x.t = T(x.t); if (e) x.dur = n3(e - x.t); if (x.dur == null) x.dur = n3(Math.max(0.1, d.dur - x.t)); }
    for (const c of S.cams) { for (const k of c.keys) k.t = T(k.t); for (const l of [c.racks, c.jolts]) l?.forEach((x) => { x.t = T(x.t); }); }
    const cuts = S.cuts.map((x) => ({ ...x, t: T(x.t) })).sort((a, b) => a.t - b.t).filter((x, i, L) => { if (x.t >= d.dur - 0.02) { note(`لقطة عند ${x.t} ث بعد نهاية «${d.name}» (${d.dur} ث)، فحُذفت`); return false; } if (L[i + 1] && L[i + 1].t - x.t < 0.03) { note(`لقطتان في اللحظة نفسها (${x.t} ث) في «${d.name}»؛ بقيت الأخيرة`); return false; } return true; }); if (cuts[0]) cuts[0].t = 0;
    const lines = d.actors.flatMap((a) => a.lines.map((l) => [T(l.t), T(l.t + l.dur)])).sort((a, b) => a[0] - b[0]);
    if (rt.key()) { tick(0.55); await rt.ensurePhysics((f) => tick(0.55 + 0.2 * f)); } tick(0.75);
    const asp = F.aspect; let i = 0;
    for (const x of cuts) {
      const t = x.t, end = cuts[i + 1]?.t ?? d.dur, L = end - t, src = S.cams.find((c) => c.id === x.cam); if (!src) { i++; continue; } let cam = d.cams.find((c) => c.id === src.id);
      if (!cam) {
        cam = src.shot ? frame(rt, d, src, t, L, asp, note) : { ...src, name: src.name || `لقطة ${i + 1}` }; const moves = cam.moves || []; cam.moves = []; d.cams.push(cam);
        for (const m of moves) { const M = MOVES[m.k], arr = ARRIVES.includes(m.k), quick = !!M.dur; const dur = m.dur ?? (quick ? Math.min(M.dur, L) : arr ? Math.min(L, Math.max(1.6, L * 0.75)) : L), at = m.t !== undefined ? T(m.t) : quick && !arr ? t + Math.max(0, L - dur) * 0.35 : t; if (!src.shot) { cam.moves.push(clean({ ...m, t: n3(at), dur: n3(dur), dir: m.dir || (M.side ? 1 : undefined) })); continue; }
          const amt = Math.min(1.8, Math.max(0.05, m.amt)), r = layMove(rt, cam, m.k, at, dur, clean({ amt, dir: m.dir, ease: m.ease })); if (r.m.amt < amt * 0.4) note(`المكان ضيق على «${M.name}» عند ${n3(t)} ث في «${d.name}»، فصُغّرت الحركة`); }
        if (!cam.moves.length) delete cam.moves;
      }
      d.cuts.push(clean({ id: x.id, t, cam: cam.id, tr: i ? x.tr : undefined })); if (!i && x.tr) d.fadeIn ||= x.tr.k === 'black' || x.tr.k === 'dissolve' ? x.tr.d : 0; i++; tick(0.75 + 0.25 * i / (cuts.length + 1)); await new Promise((r) => setTimeout(r));
    }
    // dialogue nobody placed a camera for is covered by itself
    const style = S.cover || (!cuts.length && lines.length > 1 ? 'classic' : null); if (style) {
      const c = lines.length > 1 && coverage(rt, d, style, asp); if (!c) note(`cover يحتاج جملتين على الأقل في «${d.name}»`); else if (!d.cuts.length) { d.cams = c.cams; d.cuts = c.cuts; } else { const a = Math.max(0, lines[0][0] - 0.15), b = lines[lines.length - 1][1] + 0.3, keep = d.cuts.filter((x) => x.t < a - 0.6 || x.t > b); if (keep[0]?.t > 0) keep.length = 0; const on = [...c.cuts].reverse().find((x) => x.t <= a + 0.2) || c.cuts[0]; const mid = keep.length ? [{ ...on, id: uid('x'), t: n3(a) }, ...c.cuts.filter((x) => x.t > a + 0.2 && x.t < (keep.find((k) => k.t > b)?.t ?? 1e9) - 0.7)] : c.cuts; d.cuts = [...keep, ...mid].sort((p, q) => p.t - q.t); d.cams.push(...c.cams); }
    }
    if (!d.cuts.length) { const a = d.actors[0], b = d.actors[1], cam = (a && shotFor(rt, a, b, b ? 'two' : 'full', 'none', 0, d.dur, asp)) || { ...d.cams[0], id: uid('c'), name: 'كاميرا ١' }; d.cams.push(cam); d.cuts = [{ id: uid('x'), t: 0, cam: cam.id }]; if (a) note(`لا توجد لقطات في «${d.name}»، فوُضعت لقطة عامة`, 'info'); }
    for (const j of S.jolts) { const t = T(j.t), c = [...d.cuts].reverse().find((x) => x.t <= t + 1e-3), cam = c && d.cams.find((x) => x.id === c.cam); if (cam) (cam.jolts ||= []).push(clean({ ...j, t })); }
    d.cams = d.cams.filter((c) => c.id !== 'own' && d.cuts.some((x) => x.cam === c.id)).concat(S.cams.filter((c) => !c.shot && !cuts.some((x) => x.cam === c.id)).map((c) => ({ ...c, moves: undefined }))); const first = (c) => { const i = d.cuts.findIndex((x) => x.cam === c.id); return i < 0 ? 1e9 : i; }; d.cams.sort((p, q) => first(p) - first(q)); for (const [k, c] of d.cams.entries()) { c.name ||= `لقطة ${k + 1}`; delete c.shot; delete c.noFollow; delete c.doFollow; delete c.blank; clean(c); if (!c.moves?.length) delete c.moves; }
    for (const a of d.actors) if (d.steps === undefined) delete a.quiet; tick(1); return JSON.parse(JSON.stringify(d));
  } finally { rt.dispose(); }
}

/** Nobody sits in the air: without a real seat surface under the hips, the chair sit becomes a ground sit (and the rise to go with it). */
function seats(rt, d, note) {
  const surf = (x, z) => { let h = rt.place ? rt.place.ground(x, z, 0) : 0; for (const b of rt.place?.boxes || []) { const top = b.p[1] + b.h[1]; if (top < 0.18 || top > 1.15) continue; if (x >= b.p[0] - b.h[0] - 0.3 && x <= b.p[0] + b.h[0] + 0.3 && z >= b.p[2] - b.h[2] - 0.3 && z <= b.p[2] + b.h[2] + 0.3) h = Math.max(h, top); } return h; };
  for (const a of d.actors) { const ea = rt.actors.get(a.id); if (!ea) continue;
    for (const c of a.clips) { if (c.clip !== 'sit_down_chair') continue; const at = ea.walk.at(c.t), h = surf(at.p.x, at.p.z); if (h >= 0.18 && h <= 1.15) continue;
      const stand = a.clips.find((x) => x.clip === 'stand_up_chair' && x.t >= c.t), to = stand ? stand.t : 1e9;
      c.clip = 'sit-ground-idle'; c.fi = 0.4; delete c.mask; delete c.spd; delete c.off; // keep the duration: the long ground sit follows it seamlessly
      for (const x of a.clips) if (x.t > c.t && x.t < to && ['sit_chair_idle', 'sit_thoughtful', 'sitting-idle', 'sitting-talking', 'sitting-writing'].includes(x.clip)) x.clip = 'sit-ground-idle';
      if (stand) { stand.clip = 'sitting-exit'; stand.dur = Math.min(stand.dur || 1.3, 1.3); }
      if (!a._sat) note(`لا مقعد تحت «${a.name}» عند ${n3(c.t)} ث، فجلس على الأرض بدلاً من الهواء`, 'info'); a._sat = true; }
    delete a._sat; }
}

/** Leads walks round furniture, and warns where that is impossible or somebody leaves the room: the script was written without seeing the place. */
function crossing(rt, d, O, note) {
  const R = rt.place?.def.room, B = furniture(rt, (p) => !p.attach && !p.keys?.length && !p.phys).filter((b) => b.min.y < O[1] + 1 && b.max.y > O[1] + 0.25); let changed = false;
  const inside = (x, z, m) => B.some((b) => x > b.min.x - m && x < b.max.x + m && z > b.min.z - m && z < b.max.z + m);
  // `free` ends may touch furniture: people sit on it and stand next to it
  const blocked = (p, q, m, f0, f1) => { const L = Math.hypot(q[0] - p[0], q[2] - p[2]), N = Math.max(1, Math.ceil(L / 0.12)); for (let k = 0; k <= N; k++) { const s = L * k / N; if (s < f0 || L - s < f1) continue; const x = p[0] + (q[0] - p[0]) * k / N, z = p[2] + (q[2] - p[2]) * k / N; if (inside(x, z, m)) return [x - O[0], z - O[2]]; } return null; };
  const len = (P) => P.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - P[i][0], p[2] - P[i][2]), 0);
  const round = (p, q) => { const C = []; for (const b of B) for (const x of [b.min.x - 0.32, b.max.x + 0.32]) for (const z of [b.min.z - 0.32, b.max.z + 0.32]) if (!inside(x, z, 0.18) && (!R || Math.abs(x) < R.w / 2 - 0.3 && Math.abs(z) < R.d / 2 - 0.3) && Math.hypot(x - p[0], z - p[2]) + Math.hypot(x - q[0], z - q[2]) < len([p, q]) * 1.7 + 1) C.push([x, p[1], z]);
    const go = C.filter((c) => !blocked(p, c, 0.12, 0.45, 0)), end = C.filter((c) => !blocked(c, q, 0.12, 0, 0.45)); let best = null, bl = len([p, q]) * 1.6 + 0.8; const take = (P) => { const l = len(P); if (l < bl) { bl = l; best = P; } };
    for (const c of go) { if (end.includes(c)) take([p, c, q]); for (const e of end) if (e !== c && len([p, c, e, q]) < bl && !blocked(c, e, 0.12, 0, 0)) take([p, c, e, q]); } return best; };
  for (const a of d.actors) { let told = false; for (let i = 0; i < a.marks.length - 1; i++) { const A = a.marks[i], Z = a.marks[i + 1], L = len([A.p, Z.p]); if (L < 0.9 || Z.t - A.t < 0.2) continue; const x = blocked(A.p, Z.p, 0, 0.45, 0.45); if (!x) continue; const P = round(A.p, Z.p);
      if (!P) { if (!told) note(`«${a.name}» يمر عبر غرض أو أثاث قرب [${x[0].toFixed(1)}, ${x[1].toFixed(1)}] في مشيه عند ${A.t} ث في «${d.name}». أضف نقطة تلتف حوله: walk(t, [[…], […]])`); told = true; continue; }
      const T = len(P); let s = 0; const via = P.slice(1, -1).map((p, k) => { s += len([P[k], p]); return clean({ id: uid('m'), t: n3(A.t + (Z.t - A.t) * s / T), p: [n3(p[0]), n3(rt.ground(p[0], p[2], p[1] + 0.3) ?? p[1]), n3(p[2])], gait: A.gait, face: A.face }); }); a.marks.splice(i + 1, 0, ...via); i += via.length; changed = true; }
    if (R) { const m = a.marks.find((m) => Math.abs(m.p[0]) > R.w / 2 - 0.15 || Math.abs(m.p[2]) > R.d / 2 - 0.15); if (m) note(`«${a.name}» يقف خارج جدران «${d.name}» عند [${m.p[0]}, ${m.p[2]}]. حدود الغرفة: x حتى ±${R.w / 2}، وz حتى ±${R.d / 2}`); } }
  return changed;
}
/** The camera of an automatic shot, with everything the script asked of it. */
function frame(rt, d, c, t, L, asp, note) {
  const q = c.shot, a = d.actors.find((x) => x.id === q.a), b = d.actors.find((x) => x.id === q.b) || (['ots', 'two'].includes(q.k) ? nearest(rt, d, a, t) : null) || undefined; const prev = rt.activeCam(t); if (prev) rt.shoot(prev, t, rt.cam, asp);
  if (q.k === 'ots' && !b) note(`لقطة فوق الكتف عند ${n3(t)} ث تحتاج شخصاً ثانياً: { with: ممثل }`);
  const cam = shotFor(rt, a, b || (d.actors.length === 2 ? d.actors.find((x) => x !== a) : undefined), q.k, 'none', t, L, asp); if (!cam) { note(`تعذر تأطير «${a?.name}» عند ${n3(t)} ث`); return { ...c, f: c.f || 35, fstop: 4, keys: rt.doc.cams[0].keys.map((k) => ({ ...k })) }; }
  cam.id = c.id; if (c.name) cam.name = c.name; const k = cam.keys[0], to = V(k.to); let p = V(k.p), moved = false;
  if (q.angle) { p.sub(to).applyAxisAngle(V([0, 1, 0]), q.angle * Math.PI / 180).add(to); moved = true; } if (q.raise) { p.y += q.raise; moved = true; } if (q.tight !== 1) { p.sub(to).divideScalar(Math.max(0.2, q.tight)).add(to); moved = true; } if (c.f) { p.sub(to).multiplyScalar(c.f / cam.f).add(to); cam.f = c.f; moved = true; } if (moved) { p = clearView(rt, to, p); k.p = p.toArray().map(n3); } if (q.roll !== undefined) k.roll = q.roll;
  for (const f of ['fstop', 'lens', 'rig', 'shake', 'aim', 'aimH', 'free', 'follow', 'mount', 'racks', 'jolts', 'split']) if (c[f] !== undefined) cam[f] = c[f]; if (c.focusOn !== undefined) cam.focusOn = c.focusOn; cam.moves = c.moves;
  if (cam.mount) { cam.follow = cam.aim = null; const own = cam.mount.id; if (c.focusOn === undefined) cam.focusOn = cam.mount.k === 'pov' ? null : own; if (!c.f) cam.f = { snorri: 24, pov: 24, top: 28, low: 24 }[cam.mount.k] || 32; if (cam.shake === undefined) { cam.rig ||= 'steadi'; cam.shake = 0.6; } return cam; }
  // somebody who walks out of the frame is followed, or watched from where the camera stands
  if (!cam.follow && !cam.aim && !c.noFollow && a) { const s0 = story(d, t), at = (u) => rt.steady(a.id, story(d, t + L * u)), p0 = rt.steady(a.id, s0); let far = 0; for (const u of [0.25, 0.5, 0.75, 1]) far = Math.max(far, at(u).distanceTo(p0)); const falls = (a.phys || []).some((x) => x.t < story(d, t + L) && x.t + x.dur > s0); if (c.doFollow || far > 0.5) { if (BLANK.includes(q.k) && !falls || c.doFollow) { cam.follow = a.id; const tight = [0.25, 0.5, 0.75, 1].some((u) => { const v = rt.shoot(cam, t + L * u, rt.tmpM ||= new THREE.PerspectiveCamera(), asp), look = v.userData.look; return clearView(rt, look.clone(), v.position.clone()).distanceTo(v.position) > 0.1; }); if (tight) { cam.follow = null; cam.aim = a.id; cam.aimH = c.aimH ?? 0.8;
          // somebody coming close to a camera that cannot move back: it waits where they will arrive
          const q0 = V(k.p), away = (u) => at(u).distanceTo(q0), d0 = p0.distanceTo(q0); if (!moved && Math.min(...[0.25, 0.5, 0.75, 1].map(away)) < d0 * 0.6) { const e = shotFor(rt, a, null, q.k, 'none', t + L * 0.96, 1, asp), v = e && V(e.keys[0].p), h = p0.clone().add(V([0, 1.3, 0])); if (v && clearView(rt, h, v.clone()).distanceTo(v) < 0.1 && Math.min(...[0, 0.25, 0.5, 0.75, 1].map((u) => at(u).distanceTo(v))) > d0 * 0.6) { k.p = e.keys[0].p; cam.f = e.f; } rt.evaluate(t); } } } else if (AFAR.includes(q.k) || falls) { cam.aim = a.id; cam.aimH = c.aimH ?? (falls ? 0.75 : 0.6); } } }
  // the head sinks or rises during the shot (sitting down, bending, kneeling): the framing goes with it
  const share = { full: 0.45, two: 0.4, wide: 0, est: 0, bird: 0, ots: 0.8, hands: 0 }[q.k] ?? 1; if (a && share && !cam.aim && !c.keys.length) { const N = Math.max(4, Math.min(24, Math.ceil(L / 0.25))), S0 = story(d, t), h0 = rt.headAt(a.id, S0), g0 = rt.steady(a.id, S0); if (h0) { const D = []; for (let i = 0; i <= N; i++) { const x = story(d, t + L * i / N), v = rt.headAt(a.id, x).sub(h0); if (cam.follow) v.sub(rt.steady(a.id, x).sub(g0)); D.push(v); } const last = D[N]; if (last.length() > 0.2 && last.length() < 1.6 && !(a.phys || []).some((x) => x.t < story(d, t + L))) { let u = 0, w = N; while (u < N && D[u + 1].length() < 0.06) u++; while (w > u + 1 && D[w - 1].distanceTo(last) < 0.06) w--; const low = q.k === 'low' || q.k === 'worm', whole = q.k === 'full' || q.k === 'cowboy', key = (i, v) => { const r = whole ? Math.max(0.6, (h0.y + v.y - g0.y) / (h0.y - g0.y)) : 1, m = whole ? V([v.x, v.y * 0.5, v.z]) : v.clone().multiplyScalar(share), l = V(k.to).add(m), p = low ? V(k.p) : l.clone().addScaledVector(V(k.p).sub(V(k.to)), r); return { id: uid('k'), t: n3(t + L * i / N), p: clearView(rt, l, p).toArray().map(n3), to: l.toArray().map(n3), ...(k.roll ? { roll: k.roll } : {}) }; }, zero = V([0, 0, 0]); if (u) cam.keys.push(key(u, zero)); const mid = Math.round((u + w) / 2); if (w - u > 3) cam.keys.push(key(mid, D[mid])); cam.keys.push(key(w, last)); } } rt.evaluate(t); }
  return cam;
}
const nearest = (rt, d, a, t) => { const p = rt.steady(a.id, story(d, t)); let b = null, bd = 1e9; for (const x of d.actors) { if (x === a) continue; const r = rt.steady(x.id, story(d, t)); if (r && r.distanceTo(p) < bd) { bd = r.distanceTo(p); b = x; } } return b; };

/** Makes the studio's project from the film of a script. `onProgress({ i, n, name, f })`. */
export async function buildFilm(engine, F, { onProgress, signal, notes = [] } = {}) {
  const scenes = []; for (const [i, S] of F.scenes.entries()) { if (signal?.aborted) throw new DOMException('', 'AbortError'); const note = (msg, kind = 'warn') => { if (notes.length < 300) notes.push({ msg, line: 0, kind }); }; if (S.actors.length > 10) note(`«${S.name}» فيه ${S.actors.length} ممثلين؛ قد يبطؤ التشغيل على الهاتف`); scenes.push(await scene(engine, S, F, note, (f) => onProgress?.({ i, n: F.scenes.length, name: S.name, f: (i + f) / F.scenes.length }))); }
  const starts = [0]; for (const s of scenes) starts.push(starts[starts.length - 1] + s.dur);
  for (const m of F.music) { const a = Math.max(1, Math.round(m.from)) - 1, b = Math.min(scenes.length, Math.round(m.to)) - 1; for (let i = a; i <= b; i++) scenes[i].sounds.push(clean({ id: uid('z'), t: 0, audio: m.audio, vol: m.vol, dur: scenes[i].dur, off: n3((starts[i] - starts[a]) % m.len) || undefined, loop: true, fi: i === a ? m.fi : 0, fo: i === b ? m.fo : 0 })); }
  return { id: uid('f'), title: F.title, created: Date.now(), updated: Date.now(), fps: F.fps, aspect: F.aspect, scenes: relay(scenes) };
}
