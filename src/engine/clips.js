// Motion: loads the clip packs, retargets any humanoid clip to any humanoid rig, and samples poses at an exact time.
import * as THREE from 'three';
import { analyzeRig } from './rig.js';
import { BASE, CLIP } from './catalog.js';
import { loadGLB } from './loaders.js';

const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
const packs = {};
const loadPack = (file) => (packs[file] ||= loadGLB(BASE + 'anims/' + file).then((g) => {
  const root = g.scene; const rig = analyzeRig(root); const clips = new Map(g.animations.map((a) => [a.name, a])); return { root, rig, clips, id: file };
}));
/** Loads the built-in motions ahead of time. */
export const primeMotions = () => Promise.all(['rocketbox-anims-male.glb', 'rocketbox-anims-female.glb', 'motion-pack.glb'].map(loadPack));
/** Clip packs the user imported: id -> {root, rig, clips}. */
export const userPacks = new Map();

export async function sourceFor(id, sex, native) {
  const meta = CLIP[id];
  if (!meta) { for (const p of userPacks.values()) if (p.clips.has(id)) return { pack: p, clip: p.clips.get(id), meta: p.meta?.[id] || { id, name: id, cat: 'mine', loop: true } }; return null; }
  const pack = await loadPack(meta.pack === 'motion' ? 'motion-pack.glb' : `rocketbox-anims-${native || (sex === 'f' ? 'female' : 'male')}.glb`);
  const clip = pack.clips.get(id); return clip ? { pack, clip, meta } : null;
}

const FPS = 30, ARMS = ['upperArm', 'foreArm', 'hand'], DELTA = ['hips', 'spine', 'chest', 'upperChest', 'neck', 'head', 'shoulderL', 'shoulderR', 'footL', 'footR', 'toeL', 'toeR'];

/** The hip bone's parent in root space, at rest. */
function parentMatrix(rig) { const p = rig.roles.hips.parent, r = rig.rest.get(p); return r && p !== rig.root ? new THREE.Matrix4().compose(r.p, r.q, V().setScalar(r.s)) : new THREE.Matrix4(); }

/** Bakes `clip` (made on `src`) onto `dst`. Returns a compiled clip. */
function retarget(srcPack, clip, dst) {
  const src = srcPack.rig, frames = Math.max(2, Math.round(clip.duration * FPS) + 1), times = new Float32Array(frames);
  const mixer = new THREE.AnimationMixer(src.root); const act = mixer.clipAction(clip); act.setLoop(THREE.LoopOnce, 1); act.clampWhenFinished = true; act.play();
  const list = dst.nodes.filter((n) => n !== dst.root); const mapped = list.filter((n) => { const r = dst.byNode.get(n); return r && (src.roles[r] || (/chest|spine|shoulder/i.test(r))); });
  const out = new Map(mapped.map((n) => [n, new Float32Array(frames * 4)])); const hips = new Float32Array(frames * 3);
  const ratio = (dst.hipsY - dst.footY) / Math.max(0.1, src.hipsY - src.footY);
  const Ws = new Map(), W = new Map(), PW = new Map(), invRoot = new THREE.Matrix4(), M = new THREE.Matrix4(), s = V(); const last = new Map();
  const srcRole = (r) => src.roles[r] ? r : r === 'chest' ? (src.roles.upperChest ? 'upperChest' : 'spine') : r === 'upperChest' ? (src.roles.chest ? 'chest' : 'spine') : null;
  // rest(target) seen in the anatomical frame, and the same for the source
  const kT = {}, kS = {}; for (const n of mapped) { const r = dst.byNode.get(n); if (!DELTA.includes(r) && dst.canon[r] && src.canon[r]) { kT[r] = dst.canon[r].clone().invert().multiply(dst.rest.get(n).q); kS[r] = src.rest.get(src.roles[r]).q.clone().invert().multiply(src.canon[r]); } }
  const hipsParentInv = parentMatrix(dst).invert();
  src.root.updateWorldMatrix(true, true); invRoot.copy(src.root.matrixWorld).invert();
  const footPins = ['L', 'R'].map((S) => ({ S, ok: src.roles['foot' + S] && dst.roles['foot' + S] && dst.roles['calf' + S] && dst.roles['thigh' + S] }));
  for (let f = 0; f < frames; f++) {
    const t = Math.min(clip.duration, f / FPS); times[f] = f / FPS; mixer.setTime(t); src.root.updateMatrixWorld(true);
    for (const [r, n] of Object.entries(src.roles)) { const e = Ws.get(r) || { p: V(), q: Q() }; M.multiplyMatrices(invRoot, n.matrixWorld).decompose(e.p, e.q, s); Ws.set(r, e); }
    const hp = Ws.get('hips').p.clone(); hp.y = (hp.y - src.footY) * ratio + dst.footY; hp.x *= ratio; hp.z *= ratio;
    const solve = () => {
      for (const n of list) {
        const R = dst.rest.get(n), r = dst.byNode.get(n), parent = n.parent, pq = W.get(parent) || (parent === dst.root ? Q() : dst.rest.get(parent)?.q) || Q();
        let q = W.get(n) || Q(); W.set(n, q); const sr = r && srcRole(r);
        if (n._pin) q.copy(n._pin); else if (sr && out.has(n)) {
          if (kT[r]) q.copy(Ws.get(r).q).multiply(kS[r]).multiply(kT[r]); else q.copy(Ws.get(sr).q).multiply(Q().copy(src.rest.get(src.roles[sr]).q).invert()).multiply(R.q);
        } else q.copy(pq).multiply(R.lq);
        // positions
        const pp = PW.get(parent) || (parent === dst.root ? V() : dst.rest.get(parent)?.p.clone()) || V(); const pos = PW.get(n) || V(); PW.set(n, pos);
        if (r === 'hips') pos.copy(hp); else { const ps = parent === dst.root ? 1 : dst.rest.get(parent)?.s ?? 1; pos.copy(R.lp).multiplyScalar(ps).applyQuaternion(pq).add(pp); }
      }
    };
    solve();
    // Keep the soles where the performer had them: legs of another length are re-solved to the scaled ankle position.
    let redo = false;
    for (const { S, ok } of footPins) if (ok) {
      const a = Ws.get('foot' + S).p, h0 = Ws.get('hips').p, sr = src.rest.get(src.roles['foot' + S]).p, tr = dst.rest.get(dst.roles['foot' + S]).p;
      const tgt = V().set(hp.x + (a.x - h0.x) * ratio, (a.y - sr.y) * ratio + tr.y, hp.z + (a.z - h0.z) * ratio);
      const th = dst.roles['thigh' + S], ca = dst.roles['calf' + S], ft = dst.roles['foot' + S]; const r = solveLimb(PW.get(th), PW.get(ca), PW.get(ft), tgt); if (!r) continue;
      th._pin = r.a.multiply(W.get(th)).normalize().clone(); ca._pin = r.b.multiply(W.get(ca)).normalize().clone(); redo = true;
    }
    if (redo) { solve(); dst.nodes.forEach((n) => { delete n._pin; }); }
    for (const n of mapped) {
      const pq = W.get(n.parent) || (n.parent === dst.root ? Q() : dst.rest.get(n.parent)?.q) || Q(); const l = pq.clone().invert().multiply(W.get(n)).normalize(); const p = last.get(n); if (p && p.dot(l) < 0) l.set(-l.x, -l.y, -l.z, -l.w); last.set(n, l); l.toArray(out.get(n), f * 4);
    }
    hp.applyMatrix4(hipsParentInv).toArray(hips, f * 3);
  }
  mixer.stopAllAction(); mixer.uncacheRoot(src.root);
  for (const n of src.nodes) { const R = src.rest.get(n); n.position.copy(R.lp); n.quaternion.copy(R.lq); n.scale.copy(R.ls); }
  const tracks = mapped.map((n) => ({ k: dst.nodes.indexOf(n), i: new THREE.QuaternionLinearInterpolant(times, out.get(n), 4) }));
  return { tracks, hips: new THREE.LinearInterpolant(times, hips, 3) };
}

/** Rotations (as pre-multiplied world deltas) that put joint c of the chain a-b-c at `t`. */
export function solveLimb(a, b, c, t, pole) {
  const l1 = a.distanceTo(b), l2 = b.distanceTo(c); if (l1 < 1e-4 || l2 < 1e-4) return null;
  const ac = c.clone().sub(a), at = t.clone().sub(a); let d = at.length(); if (d < 1e-4) return null; d = Math.min(d, (l1 + l2) * 0.9995); d = Math.max(d, Math.abs(l1 - l2) + 1e-3);
  let ax = pole ? pole.clone() : b.clone().sub(a).cross(c.clone().sub(b)); if (ax.lengthSq() < 1e-9) ax.set(1, 0, 0); ax.normalize();
  const cur = b.clone().sub(a).angleTo(c.clone().sub(b)), want = Math.PI - Math.acos(THREE.MathUtils.clamp((l1 * l1 + l2 * l2 - d * d) / (2 * l1 * l2), -1, 1));
  const knee = Q().setFromAxisAngle(ax, want - cur); const c2 = c.clone().sub(b).applyQuaternion(knee).add(b).sub(a);
  const swing = Q().setFromUnitVectors(c2.normalize(), at.normalize());
  return { a: swing, b: swing.clone().multiply(knee) };
}

/** Clip as recorded on this very skeleton: only the hip height is fitted. */
function direct(srcPack, clip, dst) {
  const names = new Map(dst.nodes.map((n) => [n.name, n])); const tracks = []; let hips = null; const ratio = (dst.hipsY - dst.footY) / (srcPack.rig.hipsY - srcPack.rig.footY);
  for (const tr of clip.tracks) { const p = THREE.PropertyBinding.parseTrackName(tr.name); const n = names.get(p.nodeName); if (!n) continue;
    if (p.propertyName === 'quaternion') tracks.push({ k: dst.nodes.indexOf(n), i: tr.createInterpolant() });
    else if (p.propertyName === 'position' && n === dst.roles.hips) { const v = Float32Array.from(tr.values, (x) => x * ratio); const c = new tr.constructor(tr.name, tr.times, v, tr.getInterpolation()); if (tr.createInterpolant.isInterpolantFactoryMethodGLTFCubicSpline) c.createInterpolant = tr.createInterpolant; hips = c.createInterpolant(); } }
  if (!hips) { const a = dst.rest.get(dst.roles.hips).lp.toArray(); hips = { evaluate: () => a }; }
  return { tracks, hips };
}

const yawOf = (q) => { const f = new THREE.Vector3(0, 0, 1).applyQuaternion(q); return Math.atan2(f.x, f.z); };

/** Pose storage for one rig: local rotations of all nodes plus the hip position. */
export class Pose {
  constructor(rig) { this.nodes = rig.nodes; this.idx = new Map(rig.nodes.map((n, i) => [n, i])); this.q = new Float32Array(rig.nodes.length * 4); this.p = V(); this.reset(rig); }
  reset(rig) { rig.nodes.forEach((n, i) => rig.rest.get(n).lq.toArray(this.q, i * 4)); if (rig.roles.hips) this.p.copy(rig.rest.get(rig.roles.hips).lp); return this; }
  copy(o) { this.q.set(o.q); this.p.copy(o.p); return this; }
  /** Moves towards `o` by w; `mask` (Float32Array per node) scales w. */
  blend(o, w, mask, hipW = w) {
    if (w <= 0) return this; const a = this.q, b = o.q;
    for (let i = 0; i < this.nodes.length; i++) { const k = mask ? w * mask[i] : w; if (k <= 0) continue; const j = i * 4; if (k >= 1) { a[j] = b[j]; a[j + 1] = b[j + 1]; a[j + 2] = b[j + 2]; a[j + 3] = b[j + 3]; } else THREE.Quaternion.slerpFlat(a, j, a, j, b, j, k); }
    this.p.lerp(o.p, Math.min(1, hipW)); return this;
  }
}

const cache = new Map();
/** Compiled clip for a rig. `rig.key` identifies the skeleton; same key, same result. */
export function clipFor(rig, id, sex) {
  const key = rig.key + '|' + id; if (!cache.has(key)) cache.set(key, compile(rig, id, sex).catch((e) => { console.warn('clip', id, e); return null; })); return cache.get(key);
}
export const clipReady = (rig, id) => ready.get(rig.key + '|' + id); const ready = new Map();
export const dropClips = (id) => { for (const m of [cache, ready]) for (const k of m.keys()) if (k.endsWith('|' + id)) m.delete(k); };

async function compile(rig, id, sex) {
  const s = await sourceFor(id, sex, rig.native); if (!s) return null;
  const same = rig.biped && s.meta.pack === 'rocketbox'; const c = same ? direct(s.pack, s.clip, rig) : retarget(s.pack, s.clip, rig);
  const out = { id, meta: s.meta, dur: s.clip.duration, loop: s.meta.loop, tracks: c.tracks, hips: c.hips, rest: Float32Array.from(rig.nodes.flatMap((n) => rig.rest.get(n).lq.toArray())) };
  // Where the hips start and end, in root space; and the ground speed of locomotion clips.
  const toRoot = parentMatrix(rig); const pq = Q().setFromRotationMatrix(toRoot).normalize(); const hr = rig.rest.get(rig.roles.hips);
  const ht = c.tracks.find((t) => t.k === rig.nodes.indexOf(rig.roles.hips));
  const at = (t) => { const pos = V().fromArray(c.hips.evaluate(t)).applyMatrix4(toRoot); const q = ht ? Q().fromArray(ht.i.evaluate(t)) : hr.lq.clone(); return { p: pos, yaw: yawOf(pq.clone().multiply(q).multiply(hr.q.clone().invert())) }; };
  out.start = at(0); out.end = at(out.dur); out.toRootInv = toRoot.clone().invert(); out.toRoot = toRoot;
  const dx = out.end.p.x - out.start.p.x, dz = out.end.p.z - out.start.p.z; out.travel = Math.hypot(dx, dz); out.drift = s.meta.move && out.travel > 0.15 ? [dx / out.dur, dz / out.dur] : null;
  out.root = !out.drift && (out.travel > 0.06 || Math.abs(out.end.yaw - out.start.yaw) > 0.2);
  if (s.meta.move) { out.speed = out.drift ? out.travel / out.dur : footSpeed(rig, out); out.stride = Math.max(0.15, out.speed * out.dur); }
  ready.set(rig.key + '|' + id, out); return out;
}

/** Ground speed of an in-place walk: how fast the planted foot slides back under the body. */
function footSpeed(rig, clip) {
  const pose = new Pose(rig), W = new Map(), PW = new Map(), N = 48; const pts = [];
  for (let k = 0; k <= N; k++) { const t = clip.dur * k / N; sample(clip, t, pose); for (const n of rig.nodes) { const R = rig.rest.get(n), par = n.parent, pq = W.get(par) || Q(), pp = PW.get(par) || V(); const i = pose.idx.get(n) * 4; const lq = Q().fromArray(pose.q, i); W.set(n, pq.clone().multiply(lq)); const lp = n === rig.roles.hips ? pose.p : R.lp; PW.set(n, lp.clone().multiplyScalar(rig.rest.get(par)?.s ?? 1).applyQuaternion(pq).add(pp)); }
    pts.push(['L', 'R'].map((S) => PW.get(rig.roles['toe' + S] || rig.roles['foot' + S]).clone())); }
  const v = []; for (let k = 1; k <= N; k++) { const f = pts[k][0].y < pts[k][1].y ? 0 : 1; const d = pts[k][f].clone().sub(pts[k - 1][f]); v.push(Math.hypot(d.x, d.z) / (clip.dur / N)); }
  v.sort((a, b) => a - b); const m = v.slice(N >> 2, N - (N >> 2)); return Math.max(0.25, m.reduce((a, b) => a + b, 0) / m.length);
}

/** Writes the pose of a compiled clip at time t (seconds, already wrapped/clamped) into `pose`. */
export function sample(clip, t, pose) {
  pose.q.set(clip.rest);
  for (const tr of clip.tracks) { const r = tr.i.evaluate(t), j = tr.k * 4; pose.q[j] = r[0]; pose.q[j + 1] = r[1]; pose.q[j + 2] = r[2]; pose.q[j + 3] = r[3]; }
  pose.p.fromArray(clip.hips.evaluate(t));
  if (clip.drift) { const w = pose.p.applyMatrix4(clip.toRoot); w.x -= clip.start.p.x + clip.drift[0] * t; w.z -= clip.start.p.z + clip.drift[1] * t; w.applyMatrix4(clip.toRootInv); }
  return pose;
}
export const wrap = (clip, t) => (clip.loop ? ((t % clip.dur) + clip.dur) % clip.dur : Math.max(0, Math.min(clip.dur, t)));

export async function addUserPack(id, root, animations, names = {}) {
  const rig = analyzeRig(root); if (!rig.human) return []; const clips = new Map(), meta = {};
  animations.forEach((a, i) => { if (a.duration < 0.05) return; const cid = `${id}#${i}`; clips.set(cid, a); meta[cid] = { id: cid, name: names[cid] || (a.name && !/^(mixamo\.com|take 001|armature.*|animation[_ ]?\d*)$/i.test(a.name) ? a.name : names.file || 'حركة') + (animations.length > 1 && /mixamo/i.test(a.name) ? ' ' + (i + 1) : ''), cat: 'mine', loop: true, pack: id }; });
  userPacks.set(id, { root, rig, clips, meta, id }); return Object.values(meta);
}
