// Directing helpers shared by the film editor and the character lab.
import * as THREE from 'three';
import { uid } from '../store.js';
import { GAIT_SPEED } from '../engine/actor.js';
import { smoothKeyTime } from './util.js';
import { MOVES } from '../engine/cinema.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
const r3 = (v) => v.toArray().map((x) => +x.toFixed(4));
export { r3 };

// ---------- framing ----------
export const SHOTS = [
  ['ecu', 'العينان', 'قريبة جداً: العينان فقط'], ['closeup', 'قريبة', 'الوجه يملأ الإطار'], ['mcu', 'قريبة متوسطة', 'من الصدر'], ['medium', 'متوسطة', 'من الخصر'], ['cowboy', 'أمريكية', 'من منتصف الفخذ'], ['full', 'كاملة', 'الجسم كاملاً'], ['wide', 'واسعة', 'المكان والشخصية'], ['ots', 'فوق الكتف', 'من خلف الشخص الآخر'], ['two', 'ثنائية', 'الشخصان معاً'], ['profile', 'جانبية', 'من الجنب'], ['low', 'منخفضة', 'من الأسفل، تعطي قوة'], ['high', 'علوية', 'من الأعلى'], ['back', 'من الخلف', 'خلف الشخصية'], ['worm', 'عين النملة', 'من الأرض، تجعله عملاقاً'], ['bird', 'عين الطائر', 'من فوقه تماماً'], ['est', 'تأسيسية', 'المكان كله والشخصية صغيرة'], ['hands', 'اليدان', 'تفصيل: ماذا تفعل اليد'], ['dutch', 'مائلة', 'قلق واختلال'],
];
export const QUICK = [['none', 'ثابتة'], ['push', 'تقترب'], ['pull', 'تبتعد'], ['orbit', 'تدور حوله'], ['truck', 'تنزلق جانبياً'], ['craneup', 'ترتفع'], ['boom', 'من القدمين إلى الوجه'], ['dollyzoom', 'زوم الدوار'], ['follow', 'ترافق حركته'], ['hand', 'محمولة باليد']];
/** Builds a camera for performer `a` at time t (and `b` for shots of two). */
export function shotFor(rt, a, b, kind, move, t, dur, aspect = 16 / 9) {
  aspect = Math.max(aspect, +rt.doc.bars || 0); // black bars hide the top and bottom: frame for what stays visible
  rt.evaluate(t); const A = rt.actors.get(a.id); if (!A) return null; const head = A.world('head') || A.group.position.clone().setY(A.h); const s = A.doc.scale || 1, foot = A.group.position.y, H = head.y - foot + 0.18 * s; const fwd = V(0, 0, 1).applyAxisAngle(V(0, 1, 0), A.group.rotation.y); // somebody who looks aside is filmed from between body and gaze, so the face is seen and not the ear
  const now = rt.story(t), eyes = !['back', 'ots', 'two', 'profile', 'bird'].includes(kind) && [...(A.doc.look || [])].reverse().find((l) => now >= l.t && now < l.t + l.dur && l.to?.k !== 'cam' && (l.w ?? 1) > 0.4), at0 = eyes && rt.target(eyes.to); if (at0) { const g = at0.sub(head).setY(0); if (g.lengthSq() > 0.04) { const y = Math.atan2(g.x, g.z) - Math.atan2(fwd.x, fwd.z), w = Math.atan2(Math.sin(y), Math.cos(y)); if (Math.abs(w) > 0.5) fwd.applyAxisAngle(V(0, 1, 0), Math.sign(w) * Math.min(1.3, Math.abs(w)) * 0.6); } }
  const right = V(-fwd.z, 0, fwd.x); // camera's right when it faces the performer
  const B = b && rt.actors.get(b.id); const bh = B?.world('head'); const K = rt.gate * 1000 / 36; let roll = 0; let p, to, f = 50, fstop = 2.8; const face = head.clone().add(V(0, 0.06 * s, 0));
  // 180° rule: with two people every camera stays on the side of the line between them where the present camera is
  let keep = 1; if (bh) { const l = bh.clone().sub(head).setY(0), n = V(-l.z, 0, l.x), cur = rt.shoot(rt.activeCam(t) || { keys: [{ t: 0, p: [0, 1, 9], to: [0, 1, 0] }] }, t, new THREE.PerspectiveCamera()).position.clone().sub(head.clone().add(bh).multiplyScalar(0.5)); if (n.dot(cur) < 0) n.negate(); keep = right.dot(n) >= 0 ? 1 : -1; if (Math.abs(right.dot(n.normalize())) < 0.25) keep = 1; }
  const at = (d, side, up, target) => { to = target; p = target.clone().addScaledVector(fwd, d).addScaledVector(right, keep * side * d).add(V(0, up, 0)); };
  // somebody lying down is filmed from the side, with the whole length of the body in the frame
  const hip = A.world('hips'); let cx = head.x, cz = head.z, F0 = 1; if (hip && H < 0.75 * s && ['full', 'cowboy', 'wide', 'est', 'low', 'high'].includes(kind)) { const l = head.clone().sub(hip).setY(0); if (l.length() > 0.35 * s) { l.normalize(); const n = V(-l.z, 0, l.x); if (n.dot(fwd) < 0) n.negate(); fwd.copy(n); right.set(-n.z, 0, n.x); cx = hip.x; cz = hip.z; F0 = Math.max(1, 1.95 * s / aspect / (H * 1.22)); } }
  // distance that makes `h` metres fill the frame height at focal length f
  const fit = (h, lens) => h * lens / (36 / aspect);
  switch (kind) {
    case 'ecu': f = 100; fstop = 2.8; at(fit(0.17 * s, f), 0.2, 0, face.clone().add(V(0, 0.02 * s, 0))); break;
    case 'mcu': f = 65; fstop = 2.2; at(fit(0.62 * s, f), 0.3, 0.03, face.clone().add(V(0, -0.13 * s, 0))); break;
    case 'cowboy': f = 40; fstop = 3.2; at(fit(H * F0 * 0.72, f), 0.28, 0.02, V(cx, foot + H * 0.7, cz)); break;
    case 'worm': f = 20; fstop = 5.6; at(1.35 * s, 0.25, 0, V(head.x, foot + H * 0.72, head.z)); p.y = foot + 0.12; break;
    case 'bird': f = 28; fstop = 5.6; to = V(head.x, foot + 0.9 * s, head.z); p = to.clone().addScaledVector(fwd, 0.08).setY(foot + 5.4); break;
    case 'est': f = 21; fstop = 8; at(fit(H * F0 * 5, f), 0.5, 2.2, V(cx, foot + H * 0.8, cz)); break;
    case 'dutch': f = 32; fstop = 2.8; roll = 14; at(fit(0.95 * s, f), 0.35, -0.12, face.clone().add(V(0, -0.2 * s, 0))); break;
    case 'hands': { f = 85; const L = A.world('handL'), R = A.world('handR'); to = !L || !R ? face.clone().add(V(0, -0.6 * s, 0)) : L.y > R.y + 0.12 ? L : R; const d = fit(0.42 * s, f); p = to.clone().addScaledVector(fwd, d).addScaledVector(right, keep * 0.35 * d).add(V(0, 0.18, 0)); break; }
    case 'closeup': f = 85; fstop = 2; at(fit(0.42 * s, f), 0.28, 0.02, face.clone().add(V(0, -0.045 * s, 0))); break;
    case 'medium': f = 50; at(fit(0.95 * s, f), 0.3, 0.05, face.clone().add(V(0, -0.27 * s, 0))); break;
    case 'full': f = 35; fstop = 4; at(fit(H * F0 * 1.22, f), 0.25, 0.15, V(cx, foot + H * 0.5, cz)); break;
    case 'wide': f = 24; fstop = 5.6; at(fit(H * F0 * 2.6, f), 0.45, 0.4, V(cx, foot + H * 0.62, cz)); break;
    case 'profile': f = 50; to = face.clone().add(V(0, -0.2 * s, 0)); p = to.clone().addScaledVector(right, keep * fit(0.85 * s, f)).addScaledVector(fwd, 0.12); break;
    case 'low': f = 28; fstop = 4; at(fit(H * F0 * 0.95, f), 0.2, 0, V(cx, foot + H * 0.72, cz)); p.y = foot + 0.35; break;
    case 'high': f = 35; fstop = 4; at(fit(H * F0 * 1.1, f), 0.2, 0, V(cx, foot + H * 0.6, cz)); p.y = foot + H * 1.9; break;
    case 'back': f = 35; to = face.clone(); p = to.clone().addScaledVector(fwd, -1.7 * s).addScaledVector(right, 0.5).add(V(0, 0.12, 0)); to.addScaledVector(fwd, 3); break;
    case 'ots': if (bh) { f = 50; const d = face.clone().sub(bh).setY(0).normalize(), sd = V(-d.z, 0, d.x); const side = sd.dot(right) * keep >= 0 ? 1 : -1; p = bh.clone().addScaledVector(d, -0.75).addScaledVector(sd, 0.42 * side).add(V(0, 0.12, 0)); to = face.clone().addScaledVector(sd, 0.12 * side).add(V(0, -0.06, 0)); } else return shotFor(rt, a, null, 'medium', move, t, dur, aspect); break;
    case 'two': if (bh) { f = 35; fstop = 4; const mid = face.clone().add(bh).multiplyScalar(0.5), d = bh.clone().sub(face).setY(0), gap = d.length(); let n = V(-d.z, 0, d.x).normalize(); const cur = rt.cam.position.clone().sub(mid); if (n.dot(cur) < 0) n.negate(); to = mid.add(V(0, -0.3 * s, 0)); p = to.clone().addScaledVector(n, Math.max(fit(1.15 * s, f), fit((gap + 0.9) / aspect, f))).add(V(0, 0.12, 0)); } else return shotFor(rt, a, null, 'full', move, t, dur, aspect); break;
    default: return null;
  }
  // nobody stands between the lens and the performer: walk round until the view is open
  if (!['ots', 'two', 'back', 'bird', 'est'].includes(kind)) { const others = [...rt.actors.values()].filter((x) => x !== A).map((x) => x.world('head')).filter(Boolean); const hidden = (q) => others.some((o) => { const d = q.clone().sub(to).setY(0), L = d.length(), k = o.clone().sub(to).setY(0); const u = k.dot(d) / (L * L); return u > 0.05 && u < 1.05 && k.sub(d.multiplyScalar(u)).length() < 0.42 + 0.12 * L * u; }); const things = furniture(rt).filter((b) => !b.containsPoint(to)); const behind = (q) => { const d = q.clone().sub(to), L = d.length(), R = new THREE.Ray(to.clone(), d.divideScalar(L)), v = V(); let n = 0; for (const b of things) if (b.distanceToPoint(q) < 0.12) n += 40; else if (R.intersectBox(b, v) && v.distanceTo(to) < L) { const z = b.getSize(V()); n += 6 + 14 * Math.min(2, z.x * z.y * z.z); } return n; }; const o0 = p.clone().sub(to); let best = 1e9, pick = p; for (const g of [0, 12, -12, 24, -24, 36, -36, 48, -48, 62, -62]) { const q = to.clone().add(o0.clone().applyAxisAngle(V(0, 1, 0), g * keep * Math.PI / 180)); const n = (hidden(q) ? 100 : 0) + (clearView(rt, to, q).distanceTo(q) < 0.05 ? 0 : 60) + behind(q) + Math.abs(g) * 0.12; if (n < best) { best = n; pick = q; } } p = pick; rt.shotCost = best; }
  // stay in front of walls: pull the camera in to where the view is clear
  const far = p.distanceTo(to); p = clearView(rt, to, p);
  // a room too small for the distance: a wider lens from nearer shows the same part of the performer
  if (!['ots', 'back', 'bird', 'ecu', 'hands'].includes(kind) && p.distanceTo(to) < far * 0.98) f = Math.max(18, +(f * p.distanceTo(to) / far).toFixed(1));
  // room above the hair or the hat
  if (['mcu', 'medium', 'cowboy', 'full', 'two', 'dutch', 'profile'].includes(kind)) { const half = p.distanceTo(to) * 18 / aspect / f, top = Math.max(...[A, kind === 'two' && B].filter(Boolean).map((x) => (x.world('head')?.y ?? 0) + 0.25 * (x.doc.scale || 1))), up = Math.min(top - to.y - half * 0.88, half * 0.25); if (up > 0) { to.y += up; p.y += up * 0.6; } }
  const id = uid('c'); if (K !== 1) f = +(f * K).toFixed(1); const cam = { id, name: SHOTS.find((x) => x[0] === kind)[1] + ' · ' + a.name, f, fstop, focusOn: kind === 'two' || kind === 'wide' ? null : a.id, keys: [{ id: uid('k'), t, p: r3(p), to: r3(to), ...(roll ? { roll } : {}) }] };
  if (move === 'follow') cam.follow = a.id; else if (move === 'hand') cam.shake = 0.8; else if (move !== 'none') { const M = MOVES[move]; cam.moves = [{ id: uid('v'), k: move, t: +t.toFixed(3), dur: +Math.min(dur, M?.dur || dur).toFixed(3), amt: 1, ...(M?.side ? { dir: 1 } : {}) }]; }
  return cam;
}
/** Boxes around everything a camera can bump into or be hidden by, besides people and buildings. */
export const furniture = (rt, only = () => true) => [...(rt.place?.group.children || []).filter((x) => rt.place.room && !x.userData.wall && (x.isMesh || x.isGroup)), ...[...rt.props.values()].filter((x) => only(x.doc)).map((x) => x.group)].map((x) => new THREE.Box3().setFromObject(x)).filter((b) => !b.isEmpty());
export function clearView(rt, to, p) {
  const P = rt.place; const d = p.clone().sub(to), L = d.length(); if (L < 0.2) return p; d.divideScalar(L); let far = L;
  if (P?.solid.length) { const r = new THREE.Raycaster(to, d, 0.15, L + 0.3); r.firstHitOnly = true; const h = r.intersectObjects(P.solid, false)[0]; if (h) far = Math.max(0.5, h.distance - 0.25); }
  const room = P?.def.room; if (room) for (const [c, half] of [['x', room.w / 2 + 0.9], ['z', room.d / 2 + 0.9]] /* the wall behind the camera is taken away */) if (Math.abs(p[c]) > half && Math.abs(d[c]) > 1e-4) far = Math.min(far, Math.max(0.5, (Math.sign(d[c]) * half - to[c]) / d[c]));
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
  get now() { return this.vp.rt ? this.vp.rt.story(this.vp.t) : this.vp.t; }
  delta(role, t = this.now) { const keys = [...(this.getDoc().pose || [])].sort((a, b) => a.t - b.t); if (!keys.length) return Q(); let i = -1; while (i < keys.length - 1 && keys[i + 1].t <= t) i++; const a = keys[Math.max(0, i)], b = keys[Math.min(keys.length - 1, i + 1)]; return Q().fromArray(a.b[role] || [0, 0, 0, 1]).slerp(Q().fromArray(b.b[role] || [0, 0, 0, 1]), smoothKeyTime(a, b, t)); }
  lift(t = this.now) { const keys = [...(this.getDoc().pose || [])].sort((a, b) => a.t - b.t); if (!keys.length) return V(); let i = -1; while (i < keys.length - 1 && keys[i + 1].t <= t) i++; const a = keys[Math.max(0, i)], b = keys[Math.min(keys.length - 1, i + 1)]; return V().fromArray(a.h || [0, 0, 0]).lerp(V().fromArray(b.h || [0, 0, 0]), smoothKeyTime(a, b, t)); }
  /** Key at this moment, created with the pose as it is now. */
  key() { const d = this.getDoc(), t = this.now; d.pose ||= []; let k = d.pose.find((x) => Math.abs(x.t - t) < 0.02); if (k) return k; const roles = new Set(d.pose.flatMap((x) => Object.keys(x.b))); k = { id: uid('b'), t: +t.toFixed(3), b: {} }; for (const r of roles) k.b[r] = this.delta(r).toArray().map((x) => +x.toFixed(5)); const h = this.lift(); if (h.lengthSq() > 1e-8) k.h = r3(h); if (!d.pose.length && t > 0.35) d.pose.push({ id: uid('b'), t: +(t - 0.35).toFixed(3), b: {} }); d.pose.push(k); d.pose.sort((a, b) => a.t - b.t); return k; }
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
