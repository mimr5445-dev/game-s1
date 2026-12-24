// Scene physics: articulated bodies with joint limits and muscle tone, plus rigid props. The whole take is simulated once
// and stored, so scrubbing, playback and export all show exactly the same fall.
import * as THREE from 'three';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
let R = null; export const loadPhysics = async () => { if (!R) { const m = await import('@dimforge/rapier3d-compat'); R = m.default || m; await R.init(); } return R; };
const HZ = 120, REC = 60;

// role, end of the bone, radius, share of body mass, parent, how far the joint opens (rad), hinge limits
const PARTS = [
  ['hips', null, 0.115, 0.15, null], ['spine', 'upperChest', 0.115, 0.13, 'hips', 0.4], ['upperChest', 'neck', 0.13, 0.2, 'spine', 0.4], ['head', null, 0.1, 0.08, 'upperChest', 0.75],
  ...['L', 'R'].flatMap((S) => [['upperArm' + S, 'foreArm' + S, 0.047, 0.028, 'upperChest', 1.75], ['foreArm' + S, 'hand' + S, 0.038, 0.018, 'upperArm' + S, 0, [0.02, 2.5]], ['hand' + S, 'middle1' + S, 0.032, 0.008, 'foreArm' + S, 0.8],
    ['thigh' + S, 'calf' + S, 0.072, 0.105, 'hips', 1.35], ['calf' + S, 'foot' + S, 0.05, 0.048, 'thigh' + S, 0, [-2.4, -0.02]], ['foot' + S, 'toe' + S, 0.036, 0.015, 'calf' + S, 0.6]]),
];

class Ragdoll {
  constructor(world, actor, bit, ev, prevPose) {
    this.actor = actor; this.parts = []; const { rig } = actor, k = actor.h / 1.75 * (actor.doc.scale || 1), M = (actor.doc.mass || 72) * k * k * k; const by = {}; this.world = world; this.ev = ev; this.t0 = ev.t;
    const groups = (((1 << bit) << 16) | (0xffff & ~(1 << bit))) >>> 0; const W = (r) => rig.roles[r].getWorldPosition(V());
    for (const [role, end, r, share, par, lim, hinge] of PARTS) {
      let node = rig.roles[role]; if (role === 'upperChest' && !node) node = rig.roles.chest; if (!node) continue; const rest = rig.rest.get(node), wq = node.getWorldQuaternion(Q()), wp = node.getWorldPosition(V());
      const C = rig.canon[role] || new THREE.Quaternion(); const toFrame = rest.q.clone().invert().multiply(C); const fq = wq.clone().multiply(toFrame).normalize(); // anatomical frame now
      const parent = by[par] || by.hips || null; const mass = Math.max(0.35, M * share);
      const b = world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(wp.x, wp.y, wp.z).setRotation(fq).setAngularDamping(1.1).setLinearDamping(0.04).setCanSleep(true).setCcdEnabled(role === 'head' || role === 'hips'));
      const local = (p) => p.clone().sub(wp).applyQuaternion(fq.clone().invert()); let desc, c = V(), len = 0.1 * k; const rr = r * k;
      if (role === 'hips') { const l = rig.roles.thighL ? local(W('thighL')) : V(0.09, 0, 0), g = rig.roles.thighR ? local(W('thighR')) : V(-0.09, 0, 0); c = l.clone().add(g).multiplyScalar(0.5).add(V(0, 0.02 * k, 0)); desc = R.ColliderDesc.capsule(0.065 * k, rr).setRotation(Q().setFromUnitVectors(V(0, 1, 0), l.sub(g).normalize())); len = 0.3 * k; }
      else if (role === 'head') { const u = V(0, 1, 0).applyQuaternion(wq.clone().multiply(rest.q.clone().invert())); c = local(wp.clone().addScaledVector(u, 0.085 * k)); desc = R.ColliderDesc.ball(rr); len = 0.2 * k; }
      else if (role === 'upperChest') { const nk = rig.roles.neck ? local(W('neck')) : V(0, 0.2 * k, 0); c = nk.clone().multiplyScalar(0.5); desc = R.ColliderDesc.capsule(0.07 * k, rr).setRotation(Q().setFromUnitVectors(V(0, 1, 0), V(1, 0, 0))); len = 0.3 * k; }
      else { const e = rig.roles[end] ? local(W(end)) : V(0, 0.12 * k, 0); len = Math.max(0.05, e.length()); c = e.clone().multiplyScalar(0.5); desc = R.ColliderDesc.capsule(Math.max(0.01, len / 2 - rr * 0.6), rr).setRotation(Q().setFromUnitVectors(V(0, 1, 0), e.normalize())); }
      world.createCollider(desc.setTranslation(c.x, c.y, c.z).setMass(mass).setFriction(0.9).setRestitution(0.02).setCollisionGroups(groups), b);
      const p = { role, node, b, back: toFrame.clone().invert(), parent, lim, hinge, I: ['hips', 'upperChest', 'head'].includes(role) ? V(1, 1, 1).multiplyScalar(mass * rr * rr * 0.45) : V(mass * (len * len / 12 + rr * rr * 0.3), mass * rr * rr * 0.5, mass * (len * len / 12 + rr * rr * 0.3)), mass };
      if (parent) {
        const pb = parent.b, a1 = wp.clone().sub(V().copy(pb.translation())).applyQuaternion(Q().copy(pb.rotation()).invert()); const j = world.createImpulseJoint(R.JointData.spherical(a1, V()), pb, b, true); j.setContactsEnabled(false);
        const rel = Q().copy(pb.rotation()).invert().multiply(fq); p.start = rel.clone(); const pr = rig.rest.get(parent.node), pf = pr.q.clone().multiply(parent.back.clone().invert()), cf = rest.q.clone().multiply(toFrame); p.neutral = pf.invert().multiply(cf); if (role.startsWith('upperArm')) p.neutral.premultiply(Q()); // arms open from the rest pose
        if (hinge) p.twist = Q().set(0, rel.y, 0, rel.w).normalize();
      }
      by[role] = p; this.parts.push(p);
    }
    // carry the momentum of the motion that was playing
    if (prevPose) for (const p of this.parts) { const o = prevPose.get(p.role); if (!o) continue; const now = V().copy(p.b.translation()), v = now.sub(o.p).multiplyScalar(REC); if (v.length() < 14) p.b.setLinvel(v, true); const dq = p.node.getWorldQuaternion(Q()).multiply(o.q.clone().invert()); if (dq.w < 0) dq.set(-dq.x, -dq.y, -dq.z, -dq.w); const a = 2 * Math.acos(Math.min(1, dq.w)), s = Math.sqrt(1 - dq.w * dq.w); if (s > 1e-4) p.b.setAngvel(V(dq.x, dq.y, dq.z).multiplyScalar(Math.min(12, a * REC) / s), true); }
    const hit = by[ev.part] || by.upperChest || by.hips; const f = ev.force ?? 90; if (f) { const d = V().fromArray(ev.dir || [0, 0.1, -1]).normalize(); if (ev.local !== false) d.applyAxisAngle(V(0, 1, 0), actor.group.rotation.y); for (const [q, k] of [[hit, 0.5], [by.hips, 0.3], [by.spine || by.hips, 0.2]]) q.b.applyImpulse(d.clone().multiplyScalar(f * k), true); }
    this.frames = []; this.by = by;
  }
  step(t) {
    const x = t - this.t0, tone = (this.ev.tone ?? 0.35), fade = Math.exp(-x * (3.2 - 2.4 * tone)); const iq = Q(), wq = Q(), pq = Q(), rel = Q(), err = Q(), v = V(), tgt = Q(), a = V(), b = V();
    for (const p of this.parts) {
      if (!p.parent) continue; const cb = p.b, pb = p.parent.b; wq.copy(cb.rotation()); pq.copy(pb.rotation()); rel.copy(pq).invert().multiply(wq); iq.copy(wq).invert(); a.copy(cb.angvel()); b.copy(pb.angvel()); a.sub(b); let w = 0;
      if (p.hinge) { const th = clampAngle(2 * Math.atan2(rel.x, rel.w)), c = Math.min(p.hinge[1], Math.max(p.hinge[0], th)); tgt.set(Math.sin(c / 2), 0, 0, Math.cos(c / 2)).multiply(p.twist); w = 30; }
      else { const dq = rel.clone().multiply(p.neutral.clone().invert()); if (dq.w < 0) dq.set(-dq.x, -dq.y, -dq.z, -dq.w); const an = 2 * Math.acos(Math.min(1, dq.w)); if (an > p.lim) { tgt.identity().slerp(dq, p.lim / an).multiply(p.neutral); w = 26; } }
      const apply = (target, W, zeta) => { err.copy(target).multiply(rel.clone().invert()); if (err.w < 0) err.set(-err.x, -err.y, -err.z, -err.w); const s = Math.sqrt(Math.max(0, 1 - err.w * err.w)); const an = 2 * Math.acos(Math.min(1, err.w)); v.set(err.x, err.y, err.z).multiplyScalar(s > 1e-5 ? an / s : 0).applyQuaternion(pq).multiplyScalar(W * W).addScaledVector(a, -2 * zeta * W).applyQuaternion(iq).multiply(p.I).applyQuaternion(wq).multiplyScalar(1 / HZ); cb.applyTorqueImpulse(v, true); pb.applyTorqueImpulse(v.negate(), true); };
      if (w) apply(tgt, w, 0.8); const m = 2.2 + 13 * tone * fade; apply(p.start, tone * fade > 0.02 ? m * Math.min(1, 0.2 + tone * fade * 2) : 0.4, 0.55 + 1.2 * (1 - fade));
    }
  }
  record() { const h = this.by.hips.b.translation(); const o = new Float32Array(3 + this.parts.length * 4); o[0] = h.x; o[1] = h.y; o[2] = h.z; this.parts.forEach((p, i) => { Q().copy(p.b.rotation()).multiply(p.back).normalize().toArray(o, 3 + i * 4); }); this.frames.push(o); }
}
const clampAngle = (a) => (a > Math.PI ? a - 2 * Math.PI : a < -Math.PI ? a + 2 * Math.PI : a);

function hull(prop) { // convex points of a prop in its own frame, scaled
  const pts = []; const inv = prop.group.matrixWorld.clone().invert(), s = prop.group.getWorldScale(V()), v = V(), M = new THREE.Matrix4();
  prop.group.traverse((o) => { if (!o.isMesh) return; M.multiplyMatrices(inv, o.matrixWorld); const a = o.geometry.attributes.position, st = Math.max(1, Math.floor(a.count / 500)); for (let i = 0; i < a.count; i += st) { v.fromBufferAttribute(a, i).applyMatrix4(M).multiply(s); pts.push(v.x, v.y, v.z); } });
  return new Float32Array(pts);
}

/** Simulates the take. Returns {t0, actors:Map(id->{t0,parts,frames}), props:Map(id->{t0,frames})} */
export async function bake(rt, onProgress) {
  const doc = rt.doc; const evs = []; for (const a of rt.actors.values()) for (const e of a.doc.phys || []) if (a.human && e.t < rt.storyEnd) evs.push({ t: e.t, a, e }); const dyn = [...rt.props.values()].filter((p) => p.doc.dyn);
  if (!evs.length && !dyn.length) return null; await loadPhysics(); const t0 = Math.max(0, Math.min(...evs.map((e) => e.t), ...dyn.map((p) => p.doc.dyn.t || 0)));
  const world = new R.World({ x: 0, y: -9.81, z: 0 }); world.timestep = 1 / HZ; world.numSolverIterations = 8; const props = new Map(), actors = new Map();
  for (const a of rt.actors.values()) a.evaluate(t0, rt.env(true)); for (const p of rt.props.values()) rt.poseProp(p, t0, true);
  const spots = [...evs.map((e) => { e.a.evaluate(e.t, rt.env(true)); return e.a.group.position.clone(); }), ...dyn.map((p) => p.group.position.clone())]; rt.place.colliders(spots, 9, (kind, d) => {
    const c = kind === 'mesh' ? R.ColliderDesc.trimesh(d.v, d.i, R.TriMeshFlags?.FIX_INTERNAL_EDGES) : R.ColliderDesc.cuboid(d.h[0], d.h[1], d.h[2]).setTranslation(d.p[0], d.p[1], d.p[2]); if (c) world.createCollider(c.setFriction(0.9)); });
  for (const p of rt.props.values()) { if (p.doc.attach && !p.doc.dyn) continue; const d = p.doc.dyn, g = p.group; g.updateWorldMatrix(true, true); const q = g.getWorldQuaternion(Q()), w = g.getWorldPosition(V()); const pts = hull(p); if (pts.length < 12) continue; let c = p.meta.ball ? R.ColliderDesc.ball(Math.max(0.05, p.size.y / 2 * g.scale.y)).setTranslation(0, p.size.y / 2 * g.scale.y, 0) : R.ColliderDesc.convexHull(pts); if (!c) continue;
    const b = world.createRigidBody((d ? R.RigidBodyDesc.dynamic() : R.RigidBodyDesc.fixed()).setTranslation(w.x, w.y + (d ? 0.004 : 0), w.z).setRotation(q).setCcdEnabled(!!d)); c.setFriction(0.7).setRestitution(p.meta.ball ? 0.6 : 0.12); if (d) c.setMass(d.mass || p.meta.mass || 5); world.createCollider(c, b); if (d) { props.set(p.doc.id, { t0: d.t || 0, frames: [], b, p, on: false }); b.setEnabled(false); } }
  // everybody still acting pushes with solid limbs
  const kin = []; const near = [...rt.actors.values()].filter((a) => a.human && spots.some((s) => s.distanceTo(a.group.position) < 12)); let bit = 1;
  for (const a of near) { const bodies = []; const gr = (((1 << (bit % 15)) << 16) | (0xffff & ~(1 << (bit % 15)))) >>> 0; for (const [ro, end, r] of [['spine', 'neck', 0.15], ['thighL', 'calfL', 0.08], ['calfL', 'footL', 0.06], ['thighR', 'calfR', 0.08], ['calfR', 'footR', 0.06], ['foreArmL', 'handL', 0.05], ['foreArmR', 'handR', 0.05], ['footL', 'toeL', 0.045], ['footR', 'toeR', 0.045]]) { if (!a.rig.roles[ro] || !a.rig.roles[end]) continue; const p = a.world(ro), q = a.world(end); const b = world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation((p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2)); world.createCollider(R.ColliderDesc.capsule(p.distanceTo(q) / 2, r).setCollisionGroups(gr).setFriction(0.6), b); bodies.push([b, ro, end]); } kin.push({ a, bodies, bit: bit % 15, prev: new Map(), dead: false }); bit++; }
  const end = Math.min(rt.storyEnd, t0 + 40), steps = Math.ceil((end - t0) * HZ); const dolls = []; const ratio = HZ / REC; let clock = performance.now();
  for (let i = 0; i <= steps; i++) {
    const t = t0 + i / HZ;
    if (i % ratio === 0) {
      for (const k of kin) { if (k.dead) continue; const { a } = k; a.evaluate(t, rt.env(true)); const ev = evs.find((e) => e.a === a && t >= e.t - 1e-6 && !e.done);
        if (ev) { ev.done = k.dead = true; k.bodies.forEach(([b]) => world.removeRigidBody(b)); const d = new Ragdoll(world, a, k.bit, ev.e, k.prev); dolls.push(d); actors.set(a.doc.id, { t0: ev.e.t, dur: ev.e.dur, frames: d.frames, roles: d.parts.map((p) => p.node) }); continue; }
        for (const [b, r, e2] of k.bodies) { const p = a.world(r), q = a.world(e2); const m = p.clone().add(q).multiplyScalar(0.5), rot = Q().setFromUnitVectors(V(0, 1, 0), q.sub(p).normalize()); if (i === 0) { b.setTranslation(m, true); b.setRotation(rot, true); } b.setNextKinematicTranslation(m); b.setNextKinematicRotation(rot); }
        for (const [ro] of PARTS) { const n = a.rig.roles[ro]; if (n) k.prev.set(ro, { p: n.getWorldPosition(V()), q: n.getWorldQuaternion(Q()) }); } }
      for (const d of dolls) d.record(); for (const o of props.values()) { if (!o.on && t >= o.t0 - 1e-6) { o.on = true; const dd = o.p.doc.dyn, g = o.p.group, v = V().fromArray(dd.v || [0, 0, 0]); const at = (x) => { const a = o.p.doc.attach && rt.actors.get(o.p.doc.attach.id); if (a) a.evaluate(x, rt.env(true)); rt.poseProp(o.p, x, true); g.updateWorldMatrix(true, false); return g.getWorldPosition(V()); };
          const was = at(t - 1 / REC), now = at(t); if (o.p.doc.attach) v.add(now.clone().sub(was).multiplyScalar(REC * 0.8)); o.b.setTranslation(now, true); o.b.setRotation(g.getWorldQuaternion(Q()), true); o.b.setEnabled(true); o.b.setLinvel(v, true); if (dd.spin) o.b.setAngvel(V().fromArray(dd.spin), true); } if (o.on) { const p = o.b.translation(), q = o.b.rotation(); o.frames.push([p.x, p.y, p.z, q.x, q.y, q.z, q.w]); } }
      if (performance.now() - clock > 24) { onProgress?.(i / steps); await new Promise((r) => setTimeout(r)); clock = performance.now(); if (rt.disposed) break; }
    }
    for (const d of dolls) d.step(t); world.step();
  }
  world.free(); for (const o of props.values()) { delete o.b; delete o.p; } return { t0, actors, props };
}

/** Puts a performer in the simulated pose. */
export function applyDoll(actor, rec, t) {
  const x = (t - rec.t0) * REC, n = rec.frames.length; if (x < 0 || !n) return; const i = Math.min(n - 1, Math.floor(x)), j = Math.min(n - 1, i + 1), f = Math.min(1, x - i), A = rec.frames[i], B = rec.frames[j]; const out = rec.dur ? THREE.MathUtils.smoothstep(t, rec.t0 + rec.dur, rec.t0 + rec.dur + 0.8) : 0; if (out >= 1) return;
  const q = Q(), pq = Q(), hips = actor.rig.roles.hips; const h = V(A[0], A[1], A[2]).lerp(V(B[0], B[1], B[2]), f); hips.parent.updateWorldMatrix(true, false); hips.position.lerp(hips.parent.worldToLocal(h), 1 - out);
  rec.roles.forEach((node, k) => { const o = 3 + k * 4; THREE.Quaternion.slerpFlat(tmp, 0, A, o, B, o, f); q.fromArray(tmp); node.parent.updateWorldMatrix(true, false); node.parent.getWorldQuaternion(pq); const l = pq.invert().multiply(q).normalize(); if (out) node.quaternion.slerp(l, 1 - out); else node.quaternion.copy(l); node.updateMatrix(); }); actor.group.updateMatrixWorld(true);
}
const tmp = [0, 0, 0, 1];
export function propFrame(rec, t) { const x = (t - rec.t0) * REC, n = rec.frames.length; if (x < 0 || !n) return null; const i = Math.min(n - 1, Math.floor(x)), j = Math.min(n - 1, i + 1), f = Math.min(1, x - i), a = rec.frames[i], b = rec.frames[j]; return { p: V(a[0], a[1], a[2]).lerp(V(b[0], b[1], b[2]), f), q: Q().set(a[3], a[4], a[5], a[6]).slerp(Q().set(b[3], b[4], b[5], b[6]), f) }; }
