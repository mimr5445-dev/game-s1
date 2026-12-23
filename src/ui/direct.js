// Directing helpers shared by the film editor and the character lab.
import * as THREE from 'three';
import { uid } from '../store.js';
import { GAIT_SPEED } from '../engine/actor.js';
import { smoothKeyTime } from './util.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
const r3 = (v) => v.toArray().map((x) => +x.toFixed(4));
export { r3 };

// ---------- framing ----------
export const SHOTS = [
  ['closeup', 'قريبة', 'الوجه يملأ الإطار'], ['medium', 'متوسطة', 'من الخصر'], ['full', 'كاملة', 'الجسم كاملاً'], ['wide', 'واسعة', 'المكان والشخصية'], ['ots', 'فوق الكتف', 'من خلف الشخص الآخر'], ['two', 'ثنائية', 'الشخصان معاً'], ['profile', 'جانبية', 'من الجنب'], ['low', 'منخفضة', 'من الأسفل، تعطي قوة'], ['high', 'علوية', 'من الأعلى'], ['back', 'من الخلف', 'خلف الشخصية'],
];
export const MOVES = [['none', 'ثابتة'], ['push', 'تقترب ببطء'], ['pull', 'تبتعد ببطء'], ['orbit', 'تدور حوله'], ['truck', 'تنزلق جانبياً'], ['crane', 'ترتفع'], ['follow', 'ترافق حركته'], ['hand', 'محمولة باليد']];
/** Builds a camera for performer `a` at time t (and `b` for shots of two). */
export function shotFor(rt, a, b, kind, move, t, dur, aspect = 16 / 9) {
  rt.evaluate(t); const A = rt.actors.get(a.id); if (!A) return null; const head = A.world('head') || A.group.position.clone().setY(A.h); const s = A.doc.scale || 1, foot = A.group.position.y, H = head.y - foot + 0.18 * s; const fwd = V(0, 0, 1).applyAxisAngle(V(0, 1, 0), A.group.rotation.y); const right = V(-fwd.z, 0, fwd.x); // camera's right when it faces the performer
  const B = b && rt.actors.get(b.id); const bh = B?.world('head'); let p, to, f = 50, fstop = 2.8; const face = head.clone().add(V(0, 0.06 * s, 0)); const at = (d, side, up, target) => { to = target; p = target.clone().addScaledVector(fwd, d).addScaledVector(right, side * d).add(V(0, up, 0)); };
  // distance that makes `h` metres fill the frame height at focal length f
  const fit = (h, lens) => h * lens / (36 / aspect);
  switch (kind) {
    case 'closeup': f = 85; fstop = 2; at(fit(0.42 * s, f), 0.28, 0.02, face.clone().add(V(0, -0.045 * s, 0))); break;
    case 'medium': f = 50; at(fit(0.95 * s, f), 0.3, 0.05, face.clone().add(V(0, -0.27 * s, 0))); break;
    case 'full': f = 35; fstop = 4; at(fit(H * 1.22, f), 0.25, 0.15, V(head.x, foot + H * 0.5, head.z)); break;
    case 'wide': f = 24; fstop = 5.6; at(fit(H * 2.6, f), 0.45, 0.4, V(head.x, foot + H * 0.62, head.z)); break;
    case 'profile': f = 50; to = face.clone().add(V(0, -0.2 * s, 0)); p = to.clone().addScaledVector(right, fit(0.85 * s, f)).addScaledVector(fwd, 0.12); break;
    case 'low': f = 28; fstop = 4; at(fit(H * 0.95, f), 0.2, 0, V(head.x, foot + H * 0.72, head.z)); p.y = foot + 0.35; break;
    case 'high': f = 35; fstop = 4; at(fit(H * 1.1, f), 0.2, 0, V(head.x, foot + H * 0.6, head.z)); p.y = foot + H * 1.9; break;
    case 'back': f = 35; to = face.clone(); p = to.clone().addScaledVector(fwd, -1.7 * s).addScaledVector(right, 0.5).add(V(0, 0.12, 0)); to.addScaledVector(fwd, 3); break;
    case 'ots': if (bh) { f = 50; const d = face.clone().sub(bh).setY(0).normalize(), sd = V(-d.z, 0, d.x); const side = sd.dot(right) >= 0 ? 1 : -1; p = bh.clone().addScaledVector(d, -0.75).addScaledVector(sd, 0.42 * side).add(V(0, 0.12, 0)); to = face.clone().addScaledVector(sd, 0.12 * side).add(V(0, -0.06, 0)); } else return shotFor(rt, a, null, 'medium', move, t, dur, aspect); break;
    case 'two': if (bh) { f = 35; fstop = 4; const mid = face.clone().add(bh).multiplyScalar(0.5), d = bh.clone().sub(face).setY(0), gap = d.length(); let n = V(-d.z, 0, d.x).normalize(); const cur = rt.cam.position.clone().sub(mid); if (n.dot(cur) < 0) n.negate(); to = mid.add(V(0, -0.3 * s, 0)); p = to.clone().addScaledVector(n, Math.max(fit(1.15 * s, f), fit((gap + 0.9) / aspect, f))).add(V(0, 0.12, 0)); } else return shotFor(rt, a, null, 'full', move, t, dur, aspect); break;
    default: return null;
  }
  // stay in front of walls: pull the camera in to where the view is clear
  p = clearView(rt, to, p);
  const id = uid('c'); const cam = { id, name: SHOTS.find((x) => x[0] === kind)[1] + ' · ' + a.name, f, fstop, focusOn: kind === 'two' || kind === 'wide' ? null : a.id, keys: [{ id: uid('k'), t, p: r3(p), to: r3(to) }] };
  const k2 = (P, T) => { cam.keys[0].ease = 'linear'; cam.keys.push({ id: uid('k'), t: +(t + dur).toFixed(3), p: r3(P), to: r3(T) }); }; const d = p.clone().sub(to);
  if (move === 'push') k2(to.clone().addScaledVector(d, 0.68), to); else if (move === 'pull') k2(clearView(rt, to, to.clone().addScaledVector(d, 1.5)), to); else if (move === 'orbit') { const n = 4; cam.keys = []; for (let i = 0; i <= n; i++) cam.keys.push({ id: uid('k'), t: +(t + dur * i / n).toFixed(3), p: r3(to.clone().add(d.clone().applyAxisAngle(V(0, 1, 0), i / n * 1.3))), to: r3(to), ease: 'linear' }); } else if (move === 'truck') { const sd = V(-d.z, 0, d.x).normalize(); const w = d.length() * 0.35; cam.keys[0].p = r3(p.clone().addScaledVector(sd, -w)); cam.keys[0].to = r3(to.clone().addScaledVector(sd, -w * 0.4)); k2(p.clone().addScaledVector(sd, w), to.clone().addScaledVector(sd, w * 0.4)); } else if (move === 'crane') { k2(p.clone().add(V(0, 1.5, 0)).addScaledVector(d, 0.25), to); } else if (move === 'follow') { cam.follow = a.id; } else if (move === 'hand') { cam.shake = 0.8; }
  return cam;
}
function clearView(rt, to, p) {
  const P = rt.place; const d = p.clone().sub(to), L = d.length(); if (L < 0.2) return p; d.divideScalar(L); let far = L;
  if (P?.solid.length) { const r = new THREE.Raycaster(to, d, 0.15, L + 0.3); r.firstHitOnly = true; const h = r.intersectObjects(P.solid, false)[0]; if (h) far = Math.max(0.5, h.distance - 0.25); }
  const room = P?.def.room; if (room) for (const [c, half] of [['x', room.w / 2 - 0.2], ['z', room.d / 2 - 0.2]]) if (Math.abs(p[c]) > half && Math.abs(d[c]) > 1e-4) far = Math.min(far, Math.max(0.5, (Math.sign(d[c]) * half - to[c]) / d[c]));
  return far < L ? to.clone().addScaledVector(d, far) : p;
}

// ---------- blocking ----------
/** Adds a walk to `p`, starting at time t. Returns the new mark. */
export function walkTo(a, p, t, gait = 'walk') {
  const m = a.marks; m.sort((x, y) => x.t - y.t); const prev = [...m].reverse().find((x) => x.t <= t + 1e-4) || m[0]; for (let i = m.length - 1; i >= 0; i--) if (m[i].t > t + 1e-4) m.splice(i, 1);
  let from = prev; if (t - prev.t > 0.05) { from = { id: uid('m'), t: +t.toFixed(3), p: [...prev.p], yaw: prev.yaw }; if (prev.yaw == null && m.length > 1) delete from.yaw; m.push(from); }
  const d = Math.hypot(p.x - from.p[0], p.z - from.p[2]); const v = (GAIT_SPEED[gait] || (/run|sprint|jog/.test(gait) ? 3 : 1)) * (a.scale || 1); if (d < 0.1) return null; from.gait = gait; const e = { id: uid('m'), t: +(from.t + Math.max(0.5, d / v + 0.35)).toFixed(3), p: r3(p) }; m.push(e); return e;
}
export const GAITS = [['stroll', 'تمشٍّ'], ['walk', 'مشي عادي'], ['walk_fast', 'مشي سريع'], ['walk_cool', 'مشي واثق'], ['run', 'جري'], ['run_fast', 'جري سريع'], ['walk-stealth', 'تسلل'], ['walk_bruised', 'مشي مصاب'], ['walk_drunk', 'مشي مترنح'], ['crouch-walk', 'مشي منخفض'], ['crawl', 'زحف'], ['zombie-walk', 'مشي زومبي'], ['auto', 'حسب السرعة']];

// ---------- hitting ----------
export const PARTS = [['head', 'الرأس'], ['upperChest', 'الصدر'], ['spine', 'البطن'], ['hips', 'الحوض'], ['upperArmL', 'العضد الأيسر'], ['upperArmR', 'العضد الأيمن'], ['foreArmL', 'الساعد الأيسر'], ['foreArmR', 'الساعد الأيمن'], ['thighL', 'الفخذ الأيسر'], ['thighR', 'الفخذ الأيمن'], ['calfL', 'الساق اليسرى'], ['calfR', 'الساق اليمنى']];
const END = { head: 'head', upperChest: 'neck', spine: 'upperChest', hips: 'spine', ...Object.fromEntries(['L', 'R'].flatMap((S) => [['upperArm' + S, 'foreArm' + S], ['foreArm' + S, 'hand' + S], ['thigh' + S, 'calf' + S], ['calf' + S, 'foot' + S]])) };
/** The body part nearest to a point on the skin. */
export function partAt(actor, point) { let b = 'upperChest', bd = 1e9; for (const [r] of PARTS) { const p = actor.world(r); if (!p) continue; const d = new THREE.Line3(p, actor.world(END[r]) || p).closestPointToPoint(point, true, V()).distanceTo(point); if (d < bd) { bd = d; b = r; } } return b; }

// ---------- posing ----------
/** Bones that can be dragged like a puppet: the limb follows. */
export const DRAG = { handL: ['upperArmL', 'foreArmL', 'handL'], handR: ['upperArmR', 'foreArmR', 'handR'], footL: ['thighL', 'calfL', 'footL'], footR: ['thighR', 'calfR', 'footR'] };
export class PoseTool {
  constructor({ vp, doc, commit }) { this.vp = vp; this.getDoc = doc; this.commit = commit; this.role = null; this.mode = 'rotate'; }
  get actor() { return this.vp.rt?.actors.get(this.getDoc()?.id); }
  node(role = this.role) { const a = this.actor; return a?.rig.roles[role] || a?.rig.nodes.find((n) => n.name === role); }
  /** Correction currently applied to a bone. */
  delta(role, t = this.vp.t) { const keys = [...(this.getDoc().pose || [])].sort((a, b) => a.t - b.t); if (!keys.length) return Q(); let i = -1; while (i < keys.length - 1 && keys[i + 1].t <= t) i++; const a = keys[Math.max(0, i)], b = keys[Math.min(keys.length - 1, i + 1)]; return Q().fromArray(a.b[role] || [0, 0, 0, 1]).slerp(Q().fromArray(b.b[role] || [0, 0, 0, 1]), smoothKeyTime(a, b, t)); }
  lift(t = this.vp.t) { const keys = [...(this.getDoc().pose || [])].sort((a, b) => a.t - b.t); if (!keys.length) return V(); let i = -1; while (i < keys.length - 1 && keys[i + 1].t <= t) i++; const a = keys[Math.max(0, i)], b = keys[Math.min(keys.length - 1, i + 1)]; return V().fromArray(a.h || [0, 0, 0]).lerp(V().fromArray(b.h || [0, 0, 0]), smoothKeyTime(a, b, t)); }
  /** Key at this moment, created with the pose as it is now. */
  key() { const d = this.getDoc(), t = this.vp.t; d.pose ||= []; let k = d.pose.find((x) => Math.abs(x.t - t) < 0.02); if (k) return k; const roles = new Set(d.pose.flatMap((x) => Object.keys(x.b))); k = { id: uid('b'), t: +t.toFixed(3), b: {} }; for (const r of roles) k.b[r] = this.delta(r).toArray().map((x) => +x.toFixed(5)); const h = this.lift(); if (h.lengthSq() > 1e-8) k.h = r3(h); if (!d.pose.length && t > 0.35) d.pose.push({ id: uid('b'), t: +(t - 0.35).toFixed(3), b: {} }); d.pose.push(k); d.pose.sort((a, b) => a.t - b.t); return k; }
  begin(roles) { this.k = this.key(); this.b0 = {}; for (const r of roles) { const n = this.node(r); this.b0[r] = { L: n.quaternion.clone(), base: n.quaternion.clone().multiply(this.delta(r).invert()) }; } this.h0 = this.lift(); this.p0 = this.node(roles[0]).getWorldPosition(V()); }
  put(r) { const n = this.node(r); this.k.b[r] = this.b0[r].base.clone().invert().multiply(n.quaternion).normalize().toArray().map((x) => +x.toFixed(5)); }
  select(role) { this.role = role; const drag = DRAG[role], n = this.node(); if (!n) { this.vp.gizmo(null); return; } if (this.mode === 'drag' && !drag && role !== 'hips') this.mode = 'rotate'; this.show(); }
  show() {
    const n = this.node(); if (!n) { this.vp.gizmo(null); return; } const vp = this.vp; let on = false; const p = n.getWorldPosition(V()), q = n.getWorldQuaternion(Q());
    if (this.mode === 'drag') { const limb = DRAG[this.role]; vp.gizmo({ p, q: Q(), mode: 'translate', always: true, live: (x) => { if (!on) { on = true; this.begin(limb || ['hips']); } if (limb) { for (const r of limb) this.node(r).quaternion.copy(this.b0[r].L); this.actor.group.updateMatrixWorld(true); this.actor.ik(...limb, x.position.clone()); limb.forEach((r) => this.put(r)); } else this.k.h = r3(this.h0.clone().add(x.position.clone().sub(this.p0).applyAxisAngle(V(0, 1, 0), -this.actor.group.rotation.y).divideScalar(this.actor.group.scale.y))); this.commit(true); }, done: () => { on = false; this.commit(); } }); } else vp.gizmo({ p, q, mode: 'rotate', space: 'local', always: true, live: (x) => { if (!on) { on = true; this.begin([this.role]); } const pq = n.parent.getWorldQuaternion(Q()); n.quaternion.copy(pq.invert().multiply(x.quaternion)).normalize(); this.put(this.role); this.commit(true); }, done: () => { on = false; this.commit(); } });
  }
  reset(all) { const d = this.getDoc(); if (!d.pose) return; if (all) d.pose = []; else { const k = this.key(); delete k.b[this.role]; if (this.role === 'hips') delete k.h; } this.commit(); }
  /** Copies the pose of one side to the other. */
  mirror() { const k = this.key(), a = this.actor; const out = {}; const mir = (q) => Q().set(q.x, -q.y, -q.z, q.w); for (const [r, d] of Object.entries(k.b)) { const o = /[LR]$/.test(r) ? r.slice(0, -1) + (r.endsWith('L') ? 'R' : 'L') : r; const n = a.rig.roles[r], m = a.rig.roles[o]; if (!n || !m) continue; const rn = a.rig.rest.get(n).q, rm = a.rig.rest.get(m).q; const w = rn.clone().multiply(Q().fromArray(d)).multiply(rn.clone().invert()); out[o] = rm.clone().invert().multiply(mir(w)).multiply(rm).normalize().toArray().map((x) => +x.toFixed(5)); } k.b = out; if (k.h) k.h[0] *= -1; this.commit(); }
}
