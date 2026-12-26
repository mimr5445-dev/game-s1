// A performer: evaluates walking marks, layered clips, face, gaze, hand/foot contact and manual pose keys at any time t.
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { analyzeRig, FINGERS } from './rig.js';
import { clipFor, clipReady, sample, wrap, Pose, solveLimb } from './clips.js';
import { CLIP, EXPRESSIONS } from './catalog.js';
import { visemesAt } from './lipsync.js';
import { packs } from './packs.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
const clamp = THREE.MathUtils.clamp, smooth = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
export const wrapAngle = (a) => { a = (a + Math.PI) % (2 * Math.PI); return (a < 0 ? a + 2 * Math.PI : a) - Math.PI; };
const LEG = /^(thigh|calf|foot|toe)/;

/** ARKit / Rocketbox / Oculus / VRM morph names to one key: "AK_25_JawOpen" and "jawOpen" are both "jawopen"; visemes become "v_aa". */
export function morphKey(n) {
  let m = n.match(/^AK_\d+_(.+)$/); if (m) return m[1].toLowerCase();
  m = n.match(/^AA_VI_\d+_(.+)$/) || n.match(/^viseme_(.+)$/i) || n.match(/^V_(.+)$/); if (m) return 'v_' + m[1].toLowerCase();
  const vrm = { fcl_mth_a: 'v_aa', fcl_mth_i: 'v_i', fcl_mth_u: 'v_u', fcl_mth_e: 'v_e', fcl_mth_o: 'v_o', fcl_eye_close: 'blink', fcl_all_joy: 'happy', fcl_all_angry: 'angry', fcl_all_sorrow: 'sad' }; const k = n.toLowerCase();
  return vrm[k] || k.replace(/^.*(blendshape\d*|bs)[._]/, '').replace(/_l$/, 'left').replace(/_r$/, 'right').replace(/[^a-z0-9_]/g, '');
}

/** One loaded character file, shared by all its performers. `wrapper` is upright, in metres, feet at 0, facing +Z. */
export class CharacterModel {
  constructor(id, scene, { overrides = {}, sex = 'm', yaw = 0, scale = 0 } = {}) {
    this.id = id; this.sex = sex; this.overrides = overrides; const w = this.wrapper = new THREE.Group(); const inner = new THREE.Group(); inner.name = '__fit'; inner.add(scene); w.add(inner);
    const biped = !!scene.getObjectByName('Bip01_Pelvis') && !!scene.getObjectByName('Bip01_L_Toe0'); this.biped = biped;
    if (!biped) this.fit(inner, scale, yaw);
    this.tune(w);
  }
  fit(inner, scale, yaw) {
    const w = this.wrapper; w.updateMatrixWorld(true); let rig = analyzeRig(w, this.overrides); const P = (r) => rig.rest.get(rig.roles[r])?.p; const bb = new THREE.Box3();
    if (rig.nodes.length) rig.nodes.forEach((n) => bb.expandByPoint(rig.rest.get(n).p)); else bb.setFromObject(w);
    // height: skeleton span, a head taller than the head joint
    let h = bb.max.y - bb.min.y; const head = P('head'); if (head) h = (head.y - Math.min(P('toeL')?.y ?? 1e9, P('footL')?.y ?? 1e9, bb.min.y)) * 1.13;
    // Degenerate rigs (no recognisable roles, collapsed spans) fall back to the geometry box,
    // so the fit scale can never explode or vanish on odd imported files.
    if (!isFinite(h) || h < 1e-4) { const gb = new THREE.Box3().setFromObject(w); const gh = gb.max.y - gb.min.y; if (isFinite(gh) && gh > 1e-4) h = gh; }
    let k = scale || 1; if (!scale) { if (h > 10) k = h > 60 && h < 400 ? 0.01 : 1.75 / h; else if (h < 0.4 || h > 3.2) k = 1.75 / Math.max(1e-6, h); }
    if (!isFinite(k) || k <= 0) k = 1; else if (k > 1000) k = 1000;
    inner.scale.setScalar(k); const a = P('thighL'), b = P('thighR'); let turn = yaw; if (a && b) { const d = a.clone().sub(b); if (Math.hypot(d.x, d.z) > 1e-6) turn += -Math.atan2(-d.z, d.x); } inner.rotation.y = turn; w.updateMatrixWorld(true);
    rig = analyzeRig(w, this.overrides); const y = Math.min(...['toeL', 'toeR', 'footL', 'footR'].map((r) => rig.roles[r] ? rig.rest.get(rig.roles[r]).p.y : 1e9)); const box = new THREE.Box3(); w.traverse((o) => { if (o.isMesh) { o.geometry.computeBoundingBox(); box.expandByObject(o, false); } });
    const low = Number.isFinite(box.min.y) && y < 1e8 && Math.abs(box.min.y - y) < 0.25 ? box.min.y : y < 1e8 ? y - 0.02 : box.min.y; const hips = rig.roles.hips ? rig.rest.get(rig.roles.hips).p : V(); inner.position.set(-hips.x, -(Number.isFinite(low) ? low : 0), -hips.z); w.updateMatrixWorld(true); this.scale = k;
  }
  tune(w) {
    w.traverse((o) => { if (!o.isMesh) return; o.castShadow = o.receiveShadow = true; o.frustumCulled = false; for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (this.biped) { const skin = /head|body/i.test(m.name); m.roughness = Math.max(0.55, m.roughness ?? 1); m.metalness = Math.min(m.metalness ?? 0, 0.3); m.envMapIntensity = 1; if (skin && /head/i.test(m.name)) skinShading(m); if (/opacity|hair|lash/i.test(m.name)) { m.alphaTest = Math.max(m.alphaTest, 0.35); m.transparent = false; m.side = THREE.DoubleSide; m.depthWrite = true; } }
      if (m.map) m.map.anisotropy = 8; if (m.normalMap) m.normalMap.anisotropy = 4;
    } });
  }
  /** Meshes of the model by a readable name, so clothes and parts can be switched off. */
  parts() { const out = []; this.wrapper.traverse((o) => { if (o.isMesh) { const m = [].concat(o.material)[0]?.name || ''; const n = /^(mesh|object|node)?[._\d\s]*$/i.test(o.name) ? m || o.name : o.name; out.push({ key: `${o.name}|${m}`, name: n.replace(/_/g, ' ') }); } }); return out; }
  /**
   * Files that carry several outfits at once (Outfit_formal + Skin_formal, Top_tee + Skin_tee…): wear the first, hide the rest.
   * An outfit is a word shared by two or more pieces, where some piece also exists for another outfit.
   */
  spare() {
    const by = new Map();
    for (const p of this.parts()) for (const src of [p.name, p.key.split('|')[1]]) { const m = src.match(/^(.+?)[_ ]([a-z]{2,})[._\d]*$/i); if (!m || /^(left|right|lt|rt|front|back|upper|lower|inner|outer|mat|material|mesh|geo|skin)$/i.test(m[2])) continue; const k = m[2].toLowerCase(); if (!by.has(k)) by.set(k, []); by.get(k).push([m[1].toLowerCase(), p]); break; }
    const bases = (x) => new Set(x.map((y) => y[0])), sets = [...by.values()].filter((x) => bases(x).size > 1); const kin = sets.filter((x) => sets.some((y) => y !== x && [...bases(y)].some((b) => bases(x).has(b)))); if (kin.length < 2) return [];
    const whole = kin.find((x) => x.some((y) => /outfit|suit|dress/.test(y[0]))), worn = whole || kin[0]; const out = kin.filter((x) => x !== worn).flatMap((x) => x.map((y) => y[1].key));
    if (whole) for (const p of this.parts()) if (/trouser|pants|jeans|skirt/i.test(p.name) && !worn.some((y) => y[1].key === p.key)) out.push(p.key);
    return [...new Set(out)];
  }
  rig() { this._r ||= analyzeRig(this.wrapper, this.overrides); return this._r; }
  spawn() { const root = cloneSkinned(this.wrapper); root.traverse((o) => { if (o.isMesh) { if (this.hide?.includes(`${o.name}|${[].concat(o.material)[0]?.name || ''}`)) o.visible = false; o.castShadow = o.receiveShadow = true; o.frustumCulled = false; } }); return root; }
}

/** Light bleeding through skin: red wraps further round the terminator than green and blue. */
function skinShading(m) {
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n#undef RE_Direct\n#define RE_Direct RE_Direct_Skin\nvoid RE_Direct_Skin( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) { RE_Direct_Physical( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight ); float nl = dot( geometryNormal, directLight.direction ); vec3 w = vec3( 0.28, 0.1, 0.06 ); vec3 wrapd = clamp( ( nl + w ) / ( ( 1.0 + w ) * ( 1.0 + w ) ), 0.0, 1.0 ) - saturate( nl ); reflectedLight.directDiffuse += max( wrapd, 0.0 ) * directLight.color * BRDF_Lambert( material.diffuseColor ); }');
  };
  m.customProgramCacheKey = () => 'skin1';
}

/** Path through the marks: when, where, how fast. */
export class Walk {
  constructor(marks) {
    const m = this.m = [...marks].sort((a, b) => a.t - b.t); this.seg = []; let cyc = 0;
    const P = m.map((k) => V(k.p[0], 0, k.p[2])); const moves = m.map((_, i) => i < m.length - 1 && P[i].distanceTo(P[i + 1]) > 0.08 && m[i + 1].t - m[i].t > 0.02);
    for (let i = 0; i < m.length - 1; i++) {
      const a = P[i], b = P[i + 1], T = m[i + 1].t - m[i].t; const s = { t: m[i].t, T, a, b, go: moves[i], len: 0 }; this.seg.push(s); if (!s.go) continue;
      const d = a.distanceTo(b); s.pre = i > 0 && moves[i - 1]; s.post = i + 1 < moves.length && moves[i + 1];
      const ta = s.pre ? b.clone().sub(P[i - 1]).normalize() : b.clone().sub(a).normalize(), tb = s.post ? P[i + 2].clone().sub(a).normalize() : b.clone().sub(a).normalize();
      s.c1 = a.clone().addScaledVector(ta, d / 3); s.c2 = b.clone().addScaledVector(tb, -d / 3); const N = 32; s.lut = [0]; let last = a, L = 0; for (let k = 1; k <= N; k++) { const p = this.bez(s, k / N); L += p.distanceTo(last); s.lut.push(L); last = p; } s.len = L;
      // accelerate / brake only where the performer stands still before / after
      s.ta = s.pre ? 0 : Math.min(0.45, T * 0.3); s.tb = s.post ? 0 : Math.min(0.5, T * 0.3); s.v = L / (T - s.ta / 2 - s.tb / 2); s.gait = m[i].gait || 'auto';
    }
  }
  bez(s, u, o = V()) { const k = 1 - u; return o.set(0, 0, 0).addScaledVector(s.a, k * k * k).addScaledVector(s.c1, 3 * k * k * u).addScaledVector(s.c2, 3 * k * u * u).addScaledVector(s.b, u * u * u); }
  dist(s, x) { const { ta, tb, v, T } = s; if (x <= 0) return 0; if (x >= T) return s.len; if (x < ta) return v * x * x / (2 * ta); const d = v * (x - ta / 2); if (x <= T - tb) return d; const y = T - x; return s.len - v * y * y / (2 * tb); }
  tan(s, u) { const e = 0.01, a = this.bez(s, clamp(u - e, 0, 1)), b = this.bez(s, clamp(u + e, 0, 1)); return Math.atan2(b.x - a.x, b.z - a.z); }
  at(t) {
    const m = this.m; if (!m.length) return { p: V(), y: 0, yaw: 0, w: 0, i: -1, d: 0 };
    const pick = (i) => ({ p: V(m[i].p[0], 0, m[i].p[2]), y: m[i].p[1] || 0, yaw: m[i].yaw ?? this.arrive(i), w: 0, i: -1, d: 0 });
    if (t <= m[0].t) return pick(0); if (t >= m[m.length - 1].t) return pick(m.length - 1);
    let i = 0; while (i < this.seg.length - 1 && t >= this.seg[i + 1].t) i++; const s = this.seg[i], x = t - s.t, f = x / s.T; const y = THREE.MathUtils.lerp(m[i].p[1] || 0, m[i + 1].p[1] || 0, f);
    if (!s.go) { const a = m[i].yaw ?? this.arrive(i), b = m[i + 1].yaw ?? a, k = smooth(x / Math.min(s.T, Math.max(0.5, Math.abs(wrapAngle(b - a)) / 2.6))); return { p: V(m[i].p[0], 0, m[i].p[2]).lerp(s.b, f), y, yaw: a + wrapAngle(b - a) * k, w: 0, i: -1, d: 0, turn: Math.abs(wrapAngle(b - a)) * (k > 0.02 && k < 0.98 ? 1 : 0) }; }
    const d = this.dist(s, x); let k = 1; while (k < s.lut.length - 1 && s.lut[k] < d) k++; const u = (k - 1 + (d - s.lut[k - 1]) / Math.max(1e-6, s.lut[k] - s.lut[k - 1])) / (s.lut.length - 1);
    const heading = this.tan(s, u) + (m[i].face || 0); let yaw = heading; const nose = 0.45;
    if (!s.pre) { const a = m[i].yaw ?? heading; yaw = a + wrapAngle(yaw - a) * smooth((x + 0.12) / nose); }
    if (!s.post && m[i + 1].yaw != null) { const r = smooth((x - (s.T - nose)) / nose); yaw += wrapAngle(m[i + 1].yaw - yaw) * r; }
    const w = Math.min(s.pre ? 1 : smooth(x / 0.3), s.post ? 1 : smooth((s.T - x) / 0.4)); return { p: this.bez(s, u), y, yaw, w, i, d, v: s.v, s };
  }
  arrive(i) { for (let k = i - 1; k >= 0; k--) if (this.seg[k].go) return this.tan(this.seg[k], 1); else if (this.m[k].yaw != null) return this.m[k].yaw; return 0; }
}
export const autoGait = (v) => (v < 0.75 ? 'stroll' : v < 1.3 ? 'walk' : v < 1.95 ? 'walk_fast' : v < 2.6 ? 'run_slow' : v < 4.2 ? 'run' : 'run_fast');
export const GAIT_SPEED = { stroll: 0.75, walk_slow: 0.8, walk: 1.15, walk_fast: 1.55, run_slow: 2.4, run: 2.9, run_fast: 5.6, jog: 2.6, sprint: 5 };

const seedOf = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return (h >>> 0) / 4294967296; };

export class Actor {
  constructor(model, doc) {
    this.model = model; this.doc = doc; this.root = model.spawn(); this.root.name = doc.name; this.group = new THREE.Group(); this.group.add(this.root); this.root.updateMatrixWorld(true);
    const names = Object.fromEntries(Object.entries(model.rig().roles).map(([r, n]) => [r, n.name])); this.rig = analyzeRig(this.root, { ...names }); this.rig.biped = model.biped; this.rig.key = model.id;
    if (model.biped) { const a = this.rig.rest.get(this.rig.roles.thighL).p, b = this.rig.rest.get(this.rig.roles.calfL).p, c = this.rig.rest.get(this.rig.roles.footL).p; const leg = a.distanceTo(b) + b.distanceTo(c); this.rig.native = model.sex === 'f' && Math.abs(leg - 0.7963) > 0.004 ? 'female' : 'male'; }
    this.pose = new Pose(this.rig); this.tmp = new Pose(this.rig); this.seed = seedOf(doc.id); this.morphs = new Map(); this.meshes = [];
    this.root.traverse((o) => { if (o.isMesh) { this.meshes.push(o); o.userData.actor = doc.id; if (o.morphTargetDictionary) for (const [n, i] of Object.entries(o.morphTargetDictionary)) { const k = morphKey(n); if (!this.morphs.has(k)) this.morphs.set(k, []); this.morphs.get(k).push([o, i]); } } });
    this.lower = Float32Array.from(this.rig.nodes, (n) => (LEG.test(this.rig.byNode.get(n) || '') || this.rig.byNode.get(n) === 'hips' ? 1 : 0)); this.upper = Float32Array.from(this.lower, (v) => 1 - v);
    this.h = (this.rig.roles.head ? this.rig.rest.get(this.rig.roles.head).p.y : 1.5) * 1.1; this.state = {}; this.sync(doc);
  }
  get human() { return this.rig.human; }
  /** Rebuilds what depends on the document. */
  sync(doc) { this.doc = doc; this.walk = new Walk(doc.marks || []); this.group.scale.setScalar(doc.scale || 1); this.cl = [...(doc.clips || [])].sort((a, b) => a.t - b.t); if (this.human) return Promise.all(this.wanted().map((c) => clipFor(this.rig, c, this.model.sex))); return Promise.resolve(); }
  wanted() { const s = new Set([this.doc.idle || 'idle_breathe', ...this.cl.map((c) => c.clip)]); for (const g of this.walk.seg) if (g.go) s.add(this.gaitOf(g)); return [...s]; }
  gaitOf(g) { return g.gait && g.gait !== 'auto' ? g.gait : autoGait(g.v / (this.doc.scale || 1) / clamp(this.rig.hipsY / 0.91, 0.5, 1.4)); }
  clip(id) { return clipReady(this.rig, id); }

  /** Poses the performer at t. `env`: {ground(x,z,y), target(ref)->Vector3, physics(actor,t)}. */
  evaluate(t, env = {}) {
    const { rig, doc, pose, tmp } = this; const at = this.walk.at(t); const st = this.state; st.at = at;
    const g = this.group; let gy = at.y; if (env.ground && !doc.fly) gy = env.ground(at.p.x, at.p.z, at.y); g.position.set(at.p.x, gy, at.p.z); g.rotation.set(0, at.yaw, 0);
    if (!this.human) { g.updateMatrixWorld(true); return; }
    const scale = doc.scale || 1; const idle = this.clip(doc.idle || 'idle_breathe'); if (idle) sample(idle, wrap(idle, t + this.seed * idle.dur), pose); else pose.reset(rig);
    // walking: the step cycle follows the distance covered, so feet do not slide
    let loco = 0; if (at.i >= 0) {
      let cycles = 0, cur = null; for (let i = 0; i <= at.i; i++) { const s = this.walk.seg[i]; if (!s.go) { cycles = 0; continue; } const c = this.clip(this.gaitOf(s)); if (!c) continue; if (!s.pre) cycles = 0; cycles += (i === at.i ? at.d : s.len) / (c.stride * scale); cur = c; }
      if (cur) { const c = cur; sample(c, wrap({ ...c, loop: true }, cycles * c.dur), tmp); if (at.s.pre) { const ps = this.walk.seg[at.i - 1], pc = this.clip(this.gaitOf(ps)); const k = smooth((t - at.s.t) / 0.35); if (pc && pc !== c && k < 1) { pose2(this, pc, cycles).blend(tmp, k); tmp.copy(this._p2); } } loco = at.w; pose.blend(tmp, loco); }
    }
    // clips, in order; root travel (sitting down, turning) is carried into whatever follows
    let O = { p: V(), yaw: 0 }, prevEnd = -1e9, prev = null, tailW = 1; const rel = V();
    for (const c of this.cl) {
      if (t < c.t) break; const cc = this.clip(c.clip); if (!cc) continue; const full = c.mask !== 'upper';
      if (full) { const joined = c.t - prevEnd < 0.7; if (!joined || !prev) O = { p: V(), yaw: 0 }; else if (prev.root) O = this.chain(O, prev, cc); }
      const spd = c.spd || 1, lt = (c.off || 0) + (t - c.t) * spd, end = c.t + c.dur; const fi = Math.min(c.fi ?? 0.25, c.dur / 2), fo = Math.min(c.fo ?? 0.3, c.dur / 2); const hold = full && cc.root && !cc.loop;
      let w = Math.min(fi > 0 ? smooth((t - c.t) / fi) : 1, fo > 0 && !hold ? smooth((end - t) / fo) : t < end ? 1 : 0); const next = full && this.cl.find((n) => n !== c && n.mask !== 'upper' && n.t >= c.t + 0.01 && n.t - end < 0.7);
      if (t >= end) { if (next && t < next.t + (next.fi ?? 0.25)) w = 1; else if (hold && !next) w = 1 - smooth((t - end) / 0.4); else w = 0; }
      else if (next && t > end - fo) w = Math.max(w, 1);
      w *= c.w ?? 1; if (full) { prevEnd = end; prev = cc; }
      if (w > 0) {
        sample(cc, wrap(cc, lt), tmp); if (full && (O.yaw || O.p.lengthSq() > 1e-8)) this.offsetPose(tmp, O, cc);
        if (!full) pose.blend(tmp, w, this.upper, 0); else if (c.mask === 'full' || !loco) pose.blend(tmp, w); else { pose.blend(tmp, w, this.upper, 0); pose.blend(tmp, w * (1 - loco), this.lower, w * (1 - loco)); }
      }
      if (t >= end && full && cc.root) { // keep the travelled place while standing afterwards
        const nx = this.cl.find((n) => n !== c && n.mask !== 'upper' && n.t >= c.t + 0.01); const moved = this.walk.seg.some((s) => s.go && s.t >= c.t && s.t <= t); if ((!nx || t < nx.t) && !moved && idle) { const o2 = this.chain(O, cc, idle); sample(idle, wrap(idle, t + this.seed * idle.dur), tmp); this.offsetPose(tmp, o2, idle); pose.blend(tmp, smooth((t - end) / 0.4)); }
      }
    }
    // manual pose keys (added on top, interpolated)
    const keys = doc.pose; if (keys?.length) this.manual(keys, t);
    this.write(pose); this.fingers(doc, t); g.updateMatrixWorld(true);
    if (!st.noIK) { if (doc.feet !== false && env.ground) this.plant(env.ground, loco); this.gaze(t, env); this.reach(t, env); }
    this.face(t); if (this.human) packs.poseAll(this, t, env); env.physics?.(this, t); return pose;
  }
  chain(O, a, b) { const y = O.yaw + a.end.yaw - b.start.yaw; const e = V(a.end.p.x, 0, a.end.p.z).applyAxisAngle(UP, O.yaw).add(O.p), s = V(b.start.p.x, 0, b.start.p.z).applyAxisAngle(UP, y); return { p: e.sub(s), yaw: y }; }
  offsetPose(pose, O, clip) { const i = pose.idx.get(this.rig.roles.hips) * 4; pose.p.applyMatrix4(clip.toRoot).applyAxisAngle(UP, O.yaw).add(O.p).applyMatrix4(clip.toRootInv); const pq = Q().setFromRotationMatrix(clip.toRoot).normalize(); const q = Q().fromArray(pose.q, i).premultiply(pq).premultiply(Q().setFromAxisAngle(UP, O.yaw)).premultiply(pq.invert()); q.normalize().toArray(pose.q, i); }
  manual(keys, t) {
    const s = [...keys].sort((a, b) => a.t - b.t); let i = -1; while (i < s.length - 1 && s[i + 1].t <= t) i++; const a = s[Math.max(0, i)], b = s[Math.min(s.length - 1, i + 1)]; const k = a === b ? 1 : smooth((t - a.t) / Math.max(1e-3, b.t - a.t)); const names = new Set([...Object.keys(a.b), ...Object.keys(b.b)]);
    for (const n of names) { const node = this.rig.roles[n] || this.rig.nodes.find((x) => x.name === n); const j = this.pose.idx.get(node); if (j == null) continue; const q = Q().fromArray(a.b[n] || [0, 0, 0, 1]).slerp(Q().fromArray(b.b[n] || [0, 0, 0, 1]), k); Q().fromArray(this.pose.q, j * 4).multiply(q).toArray(this.pose.q, j * 4); if (n === 'hips' && (a.h || b.h)) { const h = V().fromArray(a.h || [0, 0, 0]).lerp(V().fromArray(b.h || [0, 0, 0]), k); const r = this.rig; const p = r.rest.get(r.roles.hips.parent); if (p) h.applyQuaternion(p.q.clone().invert()).divideScalar(p.s); this.pose.p.add(h); } }
  }
  write(pose) { const n = pose.nodes; for (let i = 0; i < n.length; i++) n[i].quaternion.fromArray(pose.q, i * 4); this.rig.roles.hips.position.copy(pose.p); }
  world(role, o = V()) { const n = this.rig.roles[role]; return n ? n.getWorldPosition(o) : null; }
  /** Turns bone `role` by a world-space delta. */
  turn(role, dq) { const n = this.rig.roles[role]; if (!n) return; const pq = n.parent.getWorldQuaternion(Q()), wq = n.getWorldQuaternion(Q()).premultiply(dq); n.quaternion.copy(pq.invert().multiply(wq)).normalize(); n.updateWorldMatrix(false, true); }
  ik(a, b, c, target, w = 1, pole) { const A = this.world(a), B = this.world(b), C = this.world(c); if (!A || !B || !C) return; const cq = this.rig.roles[c].getWorldQuaternion(Q()); const r = solveLimb(A, B, C, C.clone().lerp(target, w), pole); if (!r) return; this.turn(a, r.a); const Bq = r.b.multiply(r.a.clone().invert()); this.turn(b, Bq); const n = this.rig.roles[c]; n.quaternion.copy(n.parent.getWorldQuaternion(Q()).invert().multiply(cq)).normalize(); n.updateWorldMatrix(false, true); }
  /** Feet follow kerbs and slopes; hips drop to the lower foot. */
  plant(ground, loco) {
    const base = this.group.position.y, k = this.group.scale.y; const f = ['L', 'R'].map((S) => { const p = this.world('foot' + S), t = this.world('toe' + S) || p; const m = p.clone().lerp(t, 0.6); return { S, p, dy: clamp(ground(m.x, m.z, base) - base, -0.45, 0.45), lift: p.y - base }; });
    if (Math.abs(f[0].dy) < 0.004 && Math.abs(f[1].dy) < 0.004) return; const drop = Math.min(0, f[0].dy, f[1].dy); const hips = this.rig.roles.hips; if (this.world('hips').y - base < 0.35 * k) return;
    if (drop) { const w = hips.getWorldPosition(V()); w.y += drop; hips.position.copy(hips.parent.worldToLocal(w)); hips.updateWorldMatrix(false, true); }
    for (const e of f) { const w = 1 - smooth((e.lift - 0.35 * k) / (0.3 * k)); e.p.y += e.dy * w; this.ik('thigh' + e.S, 'calf' + e.S, 'foot' + e.S, e.p); }
  }
  gaze(t, env) {
    let w = 0, tgt = null; for (const l of this.doc.look || []) { if (t < l.t || t > l.t + l.dur) continue; const p = env.target?.(l.to, this); if (!p) continue; const k = Math.min(smooth((t - l.t) / 0.45), smooth((l.t + l.dur - t) / 0.45)) * (l.w ?? 1); if (k > w) { w = k; tgt = p; } }
    this.state.gaze = tgt; if (!tgt || w <= 0 || !this.rig.roles.head) return; const head = this.rig.roles.head, hq = head.getWorldQuaternion(Q()), rq = this.rig.rest.get(head).q; const gq = this.group.getWorldQuaternion(Q()); const chest = this.rig.roles.upperChest || this.rig.roles.spine; const cq = chest.getWorldQuaternion(Q()).multiply(this.rig.rest.get(chest).q.clone().invert());
    const eye = this.world('eyeL')?.lerp(this.world('eyeR') || V(), 0.5) || head.getWorldPosition(V()).add(V(0, 0.08, 0)); const cur = V(0, 0, 1).applyQuaternion(hq.clone().multiply(rq.clone().invert())); const dir = tgt.clone().sub(eye).normalize();
    const loc = dir.clone().applyQuaternion(cq.clone().invert()); let yaw = Math.atan2(loc.x, loc.z), pit = Math.asin(clamp(loc.y, -1, 1)); const reach = 1 - smooth((Math.abs(yaw) - 1.9) / 0.7); w *= reach; const cy = clamp(yaw, -1.15, 1.15), cp = clamp(pit, -0.6, 0.55); const lim = V(Math.sin(cy) * Math.cos(cp), Math.sin(cp), Math.cos(cy) * Math.cos(cp)).applyQuaternion(cq);
    const d = Q().setFromUnitVectors(cur, lim); const part = (k) => Q().slerp(d, k * w * 0.92); if (this.rig.roles.neck) { this.turn('neck', part(0.38)); const c2 = V(0, 0, 1).applyQuaternion(head.getWorldQuaternion(Q()).multiply(rq.clone().invert())); const d2 = Q().setFromUnitVectors(c2, lim); this.turn('head', Q().slerp(d2, w * 0.9)); } else this.turn('head', part(1));
    // eyes finish the move
    for (const S of ['L', 'R']) { const e = this.rig.roles['eye' + S]; if (!e) continue; const eq = e.getWorldQuaternion(Q()).multiply(this.rig.rest.get(e).q.clone().invert()); const ec = V(0, 0, 1).applyQuaternion(eq), ed = tgt.clone().sub(e.getWorldPosition(V())).normalize(); const a = ec.angleTo(ed), k = a > 0.45 ? 0.45 / a : 1; this.turn('eye' + S, Q().slerp(Q().setFromUnitVectors(ec, ed), k * w)); } void gq;
  }
  /** Hand contact: doc.reach = [{t,dur,hand,to}] */
  reach(t, env) { for (const r of this.doc.reach || []) { if (t < r.t || t > r.t + r.dur) continue; const p = env.target?.(r.to, this); if (!p) continue; const k = Math.min(smooth((t - r.t) / 0.45), smooth((r.t + r.dur - t) / 0.45)); const S = r.hand || 'R'; const s = this.world('upperArm' + S), len = s.distanceTo(this.world('foreArm' + S)) + this.world('foreArm' + S).distanceTo(this.world('hand' + S)); const d = p.clone().sub(s); if (d.length() > len * 0.98) p.copy(s).addScaledVector(d.normalize(), len * 0.98); this.ik('upperArm' + S, 'foreArm' + S, 'hand' + S, p, k); }
    // a held limb: the hand rests on its surface and follows it as it moves
    for (const g of this.doc.grabs || []) { if (t < g.t || t > g.t + g.dur) continue; const p = env.target?.({ k: 'actor', id: g.by, b: g.part }, this); if (!p) continue; const S = g.hand || 'R', sh = this.world('upperArm' + S); if (!sh) continue; const part = g.part || ''; const rad = part.startsWith('thigh') ? 0.1 : part.startsWith('calf') ? 0.075 : part.startsWith('foreArm') ? 0.06 : part.startsWith('upperArm') ? 0.07 : part.startsWith('hand') || part.startsWith('foot') ? 0.055 : part === 'head' ? 0.13 : part === 'neck' ? 0.11 : 0.15; const dir = sh.clone().sub(p); if (dir.lengthSq() < 1e-6) continue; p.addScaledVector(dir.normalize(), rad); const len = sh.distanceTo(this.world('foreArm' + S)) + this.world('foreArm' + S).distanceTo(this.world('hand' + S)); const d = p.clone().sub(sh); if (d.length() > len * 0.98) p.copy(sh).addScaledVector(d.normalize(), len * 0.98); const k = Math.min(smooth((t - g.t) / 0.4), smooth((g.t + g.dur - t) / 0.4)); this.ik('upperArm' + S, 'foreArm' + S, 'hand' + S, p, k); } }
  /** Closes the hand round something: doc.grip = {L:0..1, R:0..1} */
  fingers(doc, t = 0) { for (const S of ['L', 'R']) { let g = doc.grip?.[S] || 0; for (const gr of doc.grabs || []) if (gr.hand === S && t >= gr.t && t <= gr.t + gr.dur) g = Math.max(g, (gr.grip ?? 0.85) * Math.min(smooth((t - gr.t) / 0.35), smooth((gr.t + gr.dur - t) / 0.35))); if (!g) continue; const hand = this.rig.roles['hand' + S]; if (!hand) continue; for (const f of FINGERS) for (let i = 1; i <= 3; i++) { const n = this.rig.roles[f + i + S], c = this.rig.canon[f + i + S]; if (!n || !c) continue; const ax = V(1, 0, 0).applyQuaternion(c).applyQuaternion(this.rig.rest.get(n).q.clone().invert()); const R = this.rig.rest.get(n).lq; const amt = (f === 'thumb' ? 0.35 : [0, 0.85, 1.15, 0.7][i]) * g; n.quaternion.slerp(R.clone().multiply(Q().setFromAxisAngle(ax, amt)), 0.92); } } }
  setMorph(k, v) { const l = this.morphs.get(k); if (l) for (const [m, i] of l) m.morphTargetInfluences[i] = v; }
  face(t) {
    const W = {}; const add = (k, v) => { W[k] = Math.max(W[k] || 0, v); };
    for (const e of this.doc.face || []) { if (t < e.t - 0.25 || t > e.t + e.dur + 0.25) continue; const k = smooth((t - e.t + 0.25) / 0.35) * smooth((e.t + e.dur + 0.25 - t) / 0.35) * (e.w ?? 1); for (const [n, v] of Object.entries(EXPRESSIONS[e.e]?.w || {})) add(n, v * k); }
    // blinks: every few seconds, never in step with other performers
    if (!this.doc.noBlink) { const P = 3.7 + this.seed * 1.6, n = Math.floor(t / P), r = seedOf(this.doc.id + n), x = t - (n + 0.15 + r * 0.7) * P; const b = x > 0 && x < 0.22 ? Math.sin(Math.PI * Math.min(1, x / 0.22)) : 0; if (b) { add('eyeblinkleft', Math.min(1, b * 1.25)); add('eyeblinkright', Math.min(1, b * 1.25)); add('blink', b); } }
    for (const l of this.doc.lines || []) if (t >= l.t && t <= l.t + l.dur + 0.1) for (const [k, v] of visemesAt(l, t - l.t)) add(k, v);
    for (const [k, v] of Object.entries(this.doc.morph || {})) add(k, v);
    if (!this.morphs.has('v_aa') && W.v_aa) W.jawopen = Math.max(W.jawopen || 0, W.v_aa * 0.6);
    for (const [k, l] of this.morphs) { const v = Math.min(1, W[k] || 0); for (const [m, i] of l) m.morphTargetInfluences[i] = v; }
    if (this.rig.roles.jaw && !this.morphs.size) { const o = Math.max(W.v_aa || 0, W.v_o || 0, W.v_e || 0) * 0.25; if (o) { const ax = V(1, 0, 0).applyQuaternion(this.rig.rest.get(this.rig.roles.jaw).q.clone().invert()); this.rig.roles.jaw.quaternion.multiply(Q().setFromAxisAngle(ax, o)); } }
  }
  dispose() { this.group.removeFromParent(); }
}
const UP = new THREE.Vector3(0, 1, 0);
function pose2(a, clip, cycles) { a._p2 ||= new Pose(a.rig); return sample(clip, wrap({ ...clip, loop: true }, cycles * clip.dur), a._p2); }
