// Runs one scene document: loads its cast and place, and shows it exactly as it is at time t.
import * as THREE from 'three';
import { Actor, CharacterModel } from './actor.js';
import { CHARACTERS, PROP } from './catalog.js';
import { initLoaders, loadShared, parseFile, unload, forget, fitTextures } from './loaders.js';
import { buildPlace, cutaway, forgetEnvironments } from './stage.js';
import { Post } from './post.js';
import { applyDoll, bake, propFrame, solveContacts } from './physics.js';
import { packs } from './packs.js';
import { tier } from '../device.js';
import { applyMoves, smearOf, mount, sway, story, ease, optics, transitionAt, TWO_INDEX, FORMATS } from './cinema.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(); const smooth = THREE.MathUtils.smoothstep;
export const QUALITY = { draft: { name: 'مسودة سريعة', scale: 0.6, shadow: 1024, samples: 0, taps: 14, ao: false }, good: { name: 'متوازن', scale: 1, shadow: 2048, samples: 4, taps: 28, ao: true }, final: { name: 'نهائي', scale: 1, shadow: 4096, samples: 4, taps: 72, ao: true } };

export class Engine {
  constructor(canvas, store) {
    this.store = store; const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: true }); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.outputColorSpace = THREE.LinearSRGBColorSpace; r.autoClear = false; initLoaders(r); this.post = new Post(r); this.models = new Map(); this.held = new Map(); this.idle = []; this.quality = QUALITY.good;
    this.tc = document.createElement('canvas'); this.tt = new THREE.CanvasTexture(this.tc); this.tt.colorSpace = THREE.NoColorSpace; this.tq = new FullScreenQuad(new THREE.MeshBasicMaterial({ map: this.tt, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, premultipliedAlpha: false })); this.tkey = '';
  }
  /** Counts the performers on stage per model; models nobody uses are freed, except the last few. */
  hold(id, n) { const k = (this.held.get(id) || 0) + n; this.held.set(id, k); this.idle = this.idle.filter((x) => x !== id); if (k > 0) return; this.held.delete(id); this.idle.push(id); }
  trim() { while (this.idle.length > tier.ready) { const old = this.idle.shift(), m = this.models.get(old); this.models.delete(old); forget(CHARACTERS.find((c) => c.id === old)?.url); m?.then((x) => unload(x.wrapper)).catch(() => {}); } }
  /** Loads a person ahead of time and keeps them until others are needed more. */
  async ready(id) { const m = await this.character(id); if (!this.held.has(id) && !this.idle.includes(id)) this.idle.push(id); return m; }
  /** Sends a person's pictures to the graphics processor one at a time, so the first look at them does not stall. */
  async upload(id, pause) { const m = await this.models.get(id); if (!m) return; const seen = new Set(); m.wrapper.traverse((o) => { if (o.isMesh) for (const x of [o.material].flat()) for (const v of Object.values(x)) if (v?.isTexture) seen.add(v); }); for (const t of seen) { await pause(); if (!this.models.has(id)) return; this.renderer.initTexture(t); } }
  async character(id) {
    this.idle = this.idle.filter((x) => x !== id);
    if (!this.models.has(id)) this.models.set(id, (async () => { const c = CHARACTERS.find((x) => x.id === id); if (c) { const g = await loadShared(c.url); if (tier.texture) await fitTextures(g.scene, tier.texture); return new CharacterModel(id, g.scene, { sex: c.sex }); } const a = await this.store.asset(id); if (!a) throw new Error('شخصية مفقودة'); const f = await parseFile(a.name, await a.blob.arrayBuffer()); if (tier.texture) await fitTextures(f.scene, tier.texture); const m = new CharacterModel(id, f.scene, { sex: a.sex || 'm', overrides: a.map || {}, yaw: a.yaw || 0, scale: a.scale || 0 }); m.animations = f.animations; m.hide = a.hide || m.spare(); return m; })().catch((e) => { this.models.delete(id); throw e; })); return this.models.get(id);
  }
  /** Draws text over the finished picture (titles, subtitles). */
  titles(list, w, h, target, bars = 0) {
    if (!list.length) return; const key = JSON.stringify(list) + w + h + bars; if (key !== this.tkey) { this.tkey = key; const c = this.tc; if (c.width !== w || c.height !== h) { c.width = w; c.height = h; this.tt.dispose(); } const g = c.getContext('2d'); g.clearRect(0, 0, w, h); g.textAlign = 'center'; g.textBaseline = 'middle'; g.direction = 'rtl';
      for (const l of list) { const s = { title: [0.105, 0.47, 700], card: [0.06, 0.5, 500], lower: [0.05, 0.78, 600], sub: [0.044, 0.885, 500] }[l.style] || [0.05, 0.85, 500]; const px = Math.round(h * s[0] * (l.size || 1)); g.font = `${s[2]} ${px}px "IBM Plex Sans Arabic", "Noto Sans Arabic", sans-serif`; g.globalAlpha = l.a; const lines = []; for (const para of l.text.split('\n')) { let cur = ''; for (const wd of para.split(' ')) { const n = cur ? cur + ' ' + wd : wd; if (g.measureText(n).width > w * 0.78 && cur) { lines.push(cur); cur = wd; } else cur = n; } lines.push(cur); } const y0 = h * s[1] - (l.style === 'sub' ? h * bars * 0.9 : 0); lines.forEach((x, i) => { const y = y0 + (i - (l.style === 'sub' ? lines.length - 1 : (lines.length - 1) / 2)) * px * 1.35; g.shadowColor = 'rgba(0,0,0,.75)'; g.shadowBlur = px * 0.22; if (l.style === 'sub') { g.lineJoin = 'round'; g.lineWidth = px * 0.16; g.strokeStyle = 'rgba(8,10,12,.82)'; g.strokeText(x, w / 2, y); g.shadowBlur = 0; } g.fillStyle = l.color || '#fff'; g.fillText(x, w / 2, y); }); }
      g.globalAlpha = 1; this.tt.needsUpdate = true; }
    this.renderer.setRenderTarget(target); this.tq.render(this.renderer); this.renderer.setRenderTarget(null);
  }
  dispose() { this.renderer.dispose(); }
}

/** Smooth value through timed keys; stops gently at the first and last. */
export function track(keys, t, get, out) {
  if (keys.length === 1 || t <= keys[0].t) return out.copy(get(keys[0])); const L = keys[keys.length - 1]; if (t >= L.t) return out.copy(get(L)); let i = 0; while (keys[i + 1].t <= t) i++; const a = keys[i], b = keys[i + 1], h = b.t - a.t, u = (t - a.t) / h; const A = get(a), B = get(b); if (a.ease === 'cut') return out.copy(A); if (a.ease === 'linear') return out.copy(A).lerp(B, u); if (a.ease && a.ease !== 'stop') return out.copy(A).lerp(B, ease(a.ease, u));
  const m = (k) => { const p = keys[k - 1], n = keys[k + 1]; if (!p || !n || keys[k].ease === 'stop') return V(); return get(n).clone().sub(get(p)).divideScalar(n.t - p.t); }; const u2 = u * u, u3 = u2 * u; const m0 = m(i), m1 = m(i + 1); return out.set(0, 0, 0).addScaledVector(A, 2 * u3 - 3 * u2 + 1).addScaledVector(m0, (u3 - 2 * u2 + u) * h).addScaledVector(B, -2 * u3 + 3 * u2).addScaledVector(m1, (u3 - u2) * h);
}

// Whip and zoom transitions swing the last and the first moments of the two shots, so the cut hides in the movement.
const extraSwing = (tr, c) => tr && (tr.k === 'whip' || tr.k === 'zoom') && c;
function swing(tr, s) { const k = tr.u < 0.5 ? (tr.u * 2) ** 2.6 : -((2 - tr.u * 2) ** 2.6); if (tr.k === 'zoom') s.f *= tr.u < 0.5 ? 1 + 1.3 * k : 1 + 0.5 * k; else { const o = s.to.clone().sub(s.p).applyAxisAngle(V(0, 1, 0), -k * 1.05 * tr.dir); s.to.copy(s.p).add(o); } }

export class SceneRuntime {
  constructor(engine, doc) {
    this.e = engine; this.doc = doc; this.scene = new THREE.Scene(); this.actors = new Map(); this.props = new Map(); this.lights = new Map(); this.place = null; this.cam = new THREE.PerspectiveCamera(40, 16 / 9, 0.06, 600); this.sun = new THREE.DirectionalLight('#fff', 1); this.sun.castShadow = true; this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.025; this.scene.add(this.sun, this.sun.target); this.lamps = []; this.focus = V(0, 1, 0); this.phys = null; this.physKey = ''; this.errors = [];
  }
  /** Turns to another scene of the same place: who is in both stays loaded, so a cut between them does not stop the film. */
  turnTo(doc) { this.doc = doc; this.phys = null; this.physKey = ''; this.tr = null; }
  /** Brings the 3D objects in line with the document; call after every edit. */
  async sync(onProgress) {
    const d = this.doc, ticket = this.ticket = (this.ticket || 0) + 1; const jobs = []; const pk = d.place.id; if (this.place && this.placeKey === pk) this.relight();
    if (this.placeKey !== pk) { this.placeKey = pk; jobs.push(buildPlace(this.e.renderer, { id: pk }, (id) => this.e.store.asset(id), onProgress).then((p) => { if (this.placeKey !== pk) return; this.place?.dispose(); this.place = p; this.scene.add(p.group); this.lightPlace(); this.relight(); })); }
    for (const [id, a] of this.actors) if (!d.actors.some((x) => x.id === id && x.asset === a.doc.asset && x.rev === a.rev)) { a.dispose(); this.e.hold(a.assetId, -1); this.actors.delete(id); }
    for (const a of d.actors) { const have = this.actors.get(a.id); if (have) jobs.push(have.sync(a)); else jobs.push(this.e.character(a.asset).then(async (m) => { if (this.actors.has(a.id) || !this.doc.actors.includes(a) && !this.doc.actors.some((x) => x.id === a.id)) return; if (this.disposed) return; const x = new Actor(m, a); x.rev = a.rev; x.assetId = a.asset; this.e.hold(a.asset, 1); this.actors.set(a.id, x); await x.sync(this.doc.actors.find((y) => y.id === a.id) || a); this.scene.add(x.group); }).catch((e) => { console.error(e); this.errors.push(`${a.name}: ${e.message}`); })); }
    for (const [id, p] of this.props) if (!d.props.some((x) => x.id === id && x.asset === p.doc.asset)) { p.group.removeFromParent(); this.props.delete(id); }
    for (const p of d.props) { const have = this.props.get(p.id); if (have) have.doc = p; else jobs.push(this.loadProp(p)); }
    this.syncLights(); await Promise.all(jobs); if (this.ticket === ticket) { this.key(); if (!this.disposed) this.e.trim(); } return this;
  }
  async loadProp(p) {
    try { let scene, meta = PROP[p.asset] || {}; if (PROP[p.asset]) { scene = (await loadShared(meta.url)).scene.clone(true); scene.scale.multiplyScalar(meta.scale || 1); } else { const a = await this.e.store.asset(p.asset); if (!a) return; meta = a; scene = (await parseFile(a.name, await a.blob.arrayBuffer())).scene; const z = new THREE.Box3().setFromObject(scene).getSize(V()), m = Math.max(z.x, z.y, z.z); scene.scale.multiplyScalar(a.scale || (m > 50 ? 0.01 : m < 0.02 ? 1 / m : 1)); }
      if (this.props.has(p.id) || !this.doc.props.some((x) => x.id === p.id)) return; const g = new THREE.Group(); g.add(scene); g.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(scene); g.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.userData.prop = p.id; } }); this.scene.add(g); this.props.set(p.id, { doc: p, group: g, size: b.getSize(V()), box: b, meta });
    } catch (e) { console.error(e); this.errors.push(`${p.name}: ${e.message}`); }
  }
  /** Daylight settings changed by the director, without rebuilding the place. */
  relight() { const p = this.place, k = JSON.stringify(this.doc.place.o || {}); if (p.okey === k) return; p.okey = k; p.base ||= p.def; const o = this.doc.place.o || {}; const d = p.def = { ...p.base, ...o, sun: { ...p.base.sun, ...(o.sun || {}) } }; this.scene.environmentIntensity = d.env ?? 1; this.sunDir = V().fromArray(d.sun.dir).normalize(); this.sun.color.set(d.sun.color); this.sun.intensity = d.sun.i; p.exposure = d.exposure ?? 1; }
  lightPlace() {
    const p = this.place, d = p.def, sc = this.scene; sc.environment = p.env; sc.environmentIntensity = d.env ?? 1; sc.background = p.background || p.bgColor || null; sc.backgroundIntensity = p.bg; this.sunDir = V().fromArray(d.sun.dir).normalize(); this.sun.color.set(d.sun.color); this.sun.intensity = d.sun.i; this.lamps.forEach((l) => l.removeFromParent()); this.lamps = [];
    if (p.lamps) { const c = this.center(); const near = [...p.lamps].sort((a, b) => a.p.distanceTo(c) / Math.sqrt(a.i) - b.p.distanceTo(c) / Math.sqrt(b.i)).slice(0, 16); for (const l of near) { const o = new THREE.PointLight(new THREE.Color(l.c).lerp(new THREE.Color('#ffd9ad'), l.c === '#ffffff' ? 0.7 : 0.25), l.i, l.r, 1.8); o.position.copy(l.p); sc.add(o); this.lamps.push(o); } }
    if (p.window) { const o = new THREE.SpotLight(d.sun.color, d.sun.i * 5, 14, 1.35, 1, 1.4); o.position.copy(p.window.p).addScaledVector(p.window.n, -0.4); o.target.position.copy(p.window.p).addScaledVector(p.window.n, 4).setY(0.4); sc.add(o, o.target); this.lamps.push(o, o.target); }
    this.dress = []; for (const pr of d.dress || []) { const id = 'dress:' + (d.dress.indexOf(pr)); this.dress.push(loadShared(PROP[pr[0]].url).then((g) => { if (this.place !== p) return; const o = g.scene.clone(true); o.position.set(pr[1], pr[2], pr[3]); o.rotation.y = pr[4] || 0; o.scale.setScalar((pr[5] || 1) * (PROP[pr[0]].scale || 1)); o.traverse((m) => { if (m.isMesh) { m.castShadow = m.receiveShadow = true; } }); p.group.add(o); o.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(o), s = b.getSize(V()), c = b.getCenter(V()); if (s.y > 0.1) p.boxes.push({ h: [s.x / 2, s.y / 2, s.z / 2], p: [c.x, c.y, c.z] }); o.userData.dress = id; if (/lamp|Chandelier/i.test(pr[0])) { const l = new THREE.PointLight('#ffd3a1', /desk/.test(pr[0]) ? 2.2 : 7, 8, 1.8); l.position.set(c.x, b.min.y + (/desk/.test(pr[0]) ? s.y * 0.8 : -0.05), c.z); if (d.spot && !/desk/.test(pr[0])) { l.castShadow = true; l.shadow.mapSize.set(1024, 1024); l.shadow.bias = -0.003; l.shadow.normalBias = 0.03; l.intensity = 11; } sc.add(l); this.lamps.push(l); } this.dressed?.(); }).catch((e) => console.error(e))); }
  }
  /** Resolves once the furniture of a built set is in. */
  settle() { return Promise.all(this.dress || []); }
  syncLights() {
    const d = this.doc.lights || []; for (const [id, l] of this.lights) if (!d.some((x) => x.id === id && x.kind === l.kind)) { l.o.removeFromParent(); l.o.target?.removeFromParent(); this.lights.delete(id); }
    for (const x of d) { let l = this.lights.get(x.id); if (!l) { const o = x.kind === 'point' ? new THREE.PointLight() : new THREE.SpotLight(); if (o.isSpotLight) { o.castShadow = true; o.shadow.mapSize.set(1024, 1024); o.shadow.bias = -0.0008; o.shadow.normalBias = 0.02; this.scene.add(o.target); } this.scene.add(o); l = { o, kind: x.kind }; this.lights.set(x.id, l); } const o = l.o; o.color.set(x.color || '#fff'); o.intensity = (x.on === false ? 0 : x.i ?? 20); o.distance = 0; o.decay = 2; o.position.fromArray(x.p); if (o.isSpotLight) { o.angle = (x.angle ?? 35) * Math.PI / 180; o.penumbra = x.soft ?? 0.7; o.target.position.fromArray(x.to || [0, 1, 0]); } }
  }
  center() { const c = V(); let n = 0; for (const a of this.doc.actors) for (const m of a.marks || []) { c.add(V().fromArray(m.p)); n++; } if (n) return c.divideScalar(n); const s = this.place?.def.spawn; return s ? V(s[0], s[2], s[1]) : c; }
  /** Time of the performance at film time t, and where the performance ends. */
  story(t) { return story(this.doc, t); }
  get storyEnd() { return this.doc.time?.length || this.doc.from ? +story(this.doc, this.doc.dur).toFixed(3) : this.doc.dur; }
  /** Width of the picture on the negative, in metres. */
  get gate() { return (FORMATS[this.doc.grade?.fmt] || FORMATS.ff)[1] / 1000; }
  /** Body of a performer for a camera mounted on them; turns are smoothed like an operator would. */
  body(id, s) { const a = this.actors.get(id), p = a && this.steady(id, s); if (!p) return null; let x = 0, z = 0; for (let i = -6; i <= 4; i++) { const y = a.walk.at(Math.max(0, s + i * 0.09)).yaw; x += Math.sin(y); z += Math.cos(y); } return { p, yaw: Math.atan2(x, z), h: a.h * (a.doc.scale || 1) }; }
  /** Where a performer's head really is at s, for cameras fixed to the body. The pose shown now is put back afterwards. */
  headAt(id, s) { const a = this.actors.get(id); if (!a) return null; const env = this.env(false), pose = (t) => { a.state.noIK = true; const f = this.freeze(a, t); a.evaluate(f, f === t ? env : { ...env, physics: null }); if (f !== t) env.physics(a, t); a.state.noIK = false; }; pose(s); const h = a.world('head'); if (this.t != null) { const n = this.story(this.t); if (Math.abs(n - s) > 1e-4) pose(n); } return h; }
  ground(x, z, y) { return this.place ? this.place.ground(x, z, y) : 0; }
  env(raw) { return { ground: (x, z, y) => this.ground(x, z, y), target: (ref, self) => this.target(ref, self), physics: raw ? null : (a, t) => { const r = this.phys?.actors.get(a.doc.id); if (r && t >= r.t0) applyDoll(a, r, t); } }; }
  target(ref) {
    if (!ref) return null; if (ref.k === 'cam') return this.cam.position.clone(); if (ref.k === 'pt') return V().fromArray(ref.p);
    if (ref.k === 'actor') { const a = this.actors.get(ref.id); if (!a) return null; const r = ref.b || 'head'; const p = a.world(r) || a.group.position.clone().add(V(0, a.h * 0.9, 0)); if (r === 'head') p.y += 0.07 * (a.doc.scale || 1); return p; }
    if (ref.k === 'prop') { const p = this.props.get(ref.id); return p ? p.group.localToWorld(p.box.getCenter(V())) : null; } return null;
  }
  key() { const strip = this.doc.actors.map((a) => [a.id, a.asset, a.marks, a.clips, a.idle, a.phys, a.scale, a.mass, a.hardness, a.pose, a.look, a.reach, a.grabs, a.strikes]); const pr = this.doc.props.map((p) => [p.id, p.p, p.r, p.s, p.hardness, p.dyn, p.attach, p.keys]); const has = this.doc.actors.some((a) => a.phys?.length || a.strikes?.length) || this.doc.props.some((p) => p.dyn); this.want = has ? JSON.stringify([strip, pr, this.doc.place, this.storyEnd, packs.signature()]) : ''; if (!has) { this.phys = null; this.physKey = ''; } return this.want; }
  /** Simulates again if anything that matters changed. */
  async ensurePhysics(onProgress) { if (!this.want || this.want === this.physKey) return false; if (this.baking) { await this.baking; return this.ensurePhysics(onProgress); } const k = this.want, had = this.baked?.find((x) => x[0] === k); if (had) { this.phys = had[1]; this.physKey = k; return true; } this.phys = null; this.baking = bake(this, onProgress).then((p) => { this.phys = p; this.physKey = k; this.baked = [[k, p], ...(this.baked || [])].slice(0, 3); }).catch((e) => { console.error('physics', e); this.physKey = k; }).finally(() => { this.baking = null; }); await this.baking; return true; }
  poseProp(p, t, raw) {
    const d = p.doc, g = p.group; const rec = !raw && this.phys?.props.get(d.id); if (rec && t >= rec.t0) { const f = propFrame(rec, t); if (f) { g.position.copy(f.p); g.quaternion.copy(f.q); g.scale.setScalar(d.s || 1); g.updateMatrixWorld(true); return; } }
    const at = d.attach; if (at && t >= (at.from ?? 0) && t <= (at.to ?? 1e9)) { const a = this.actors.get(at.id), S = at.hand || 'R', n = a?.rig.roles['hand' + S]; if (n) { const c = a.rig.canon['hand' + S]; const q = n.getWorldQuaternion(Q()).multiply(a.rig.rest.get(n).q.clone().invert()).multiply(c); const palm = a.world('hand' + S).lerp(a.world('middle1' + S) || a.world('hand' + S), 0.75); const off = V().fromArray(at.p || [0, 0.02, 0.05]).applyQuaternion(q); g.position.copy(palm).add(off); const e = at.r || [0, 0, 0]; g.quaternion.copy(q).multiply(Q().setFromEuler(new THREE.Euler(e[0], e[1], e[2]))); g.scale.setScalar(d.s || 1); g.updateMatrixWorld(true); return; } }
    if (d.keys?.length) { track(d.keys, t, (k) => V().fromArray(k.p), g.position); const e = track(d.keys, t, (k) => V().fromArray(k.r || [0, 0, 0]), V()); g.rotation.set(e.x, e.y, e.z); } else { g.position.fromArray(d.p); const r = d.r || [0, 0, 0]; g.rotation.set(r[0], r[1], r[2]); } g.scale.setScalar(d.s || 1); g.updateMatrixWorld(true);
  }
  /** Where a performer stands on average during the last moments: steady ground for a following camera. */
  steady(id, t) { const a = this.actors.get(id); if (!a) return null; const p = V(); let w = 0; for (let i = 0; i < 8; i++) { const k = 1 - i / 9; const m = a.walk.at(Math.max(0, t - i * 0.07)); p.x += m.p.x * k; p.z += m.p.z * k; p.y += m.y * k; w += k; } p.divideScalar(w); const m = a.walk.at(t); p.y = this.ground(m.p.x, m.p.z, m.y); const r = this.phys?.actors.get(id); if (r && t >= r.t0) { const f = r.frames[Math.min(r.frames.length - 1, Math.floor((t - r.t0) * 60))]; if (f) p.lerp(V(f[0], Math.max(p.y, f[1] - 0.6), f[2]), this.down(r, t, 0.6)); } return p; }
  /** How far a performer is given over to the fall, 0..1: they come back after a fall that ends. */
  down(r, t, d) { return smooth(t, r.t0, r.t0 + d) * (r.dur ? 1 - smooth(t, r.t0 + r.dur, r.t0 + r.dur + 0.8) : 1); }
  activeCam(t) { const cuts = [...(this.doc.cuts || [])].sort((a, b) => a.t - b.t); let c = cuts[0]; for (const x of cuts) if (x.t <= t + 1e-6) c = x; return this.doc.cams.find((x) => x.id === c?.cam) || this.doc.cams[0] || null; }
  /** Sets `cam` to what camera `c` sees at t. */
  shoot(c, t, cam = this.cam, aspect = 16 / 9) {
    const keys = c.keys, p = V(), look = V(), S = this.story(t); track(keys, t, (k) => V().fromArray(k.p), p); track(keys, t, (k) => V().fromArray(k.to), look); const m = track(keys, t, (k) => V(k.f || c.f || 35, k.roll || 0, k.focus || 0), V());
    const ride = c.mount?.id && this.body(c.mount.id, S); if (ride && ['snorri', 'pov'].includes(c.mount.k)) { const hd = this.headAt(c.mount.id, S); if (hd) { ride.p.x = hd.x; ride.p.z = hd.z; ride.head = hd.y + 0.07 * ride.h / 1.8; } } const on = ride && mount(c.mount, ride); if (on) { p.copy(on[0]); look.copy(on[1]); }
    if (c.follow && !on) { const now = this.steady(c.follow, S), then = this.steady(c.follow, this.story(keys[0].t)); if (now && then) { const d = now.sub(then); p.add(d); look.add(d); } }
    if (c.aim) { const s = this.steady(c.aim, S), a = this.actors.get(c.aim); if (s && a) { const r = this.phys?.actors.get(c.aim); const low = r ? this.down(r, S, 1) : 0; look.copy(s).setY(s.y + a.h * (a.doc.scale || 1) * THREE.MathUtils.lerp(c.aimH ?? 0.86, 0.3, low)); } }
    const s = { p, to: look, f: m.x * (c.lens === 'fish' ? 0.62 : 1), roll: m.y }; if (c.moves?.length) { const a = this.actors.get(c.focusOn || c.follow || c.mount?.id); applyMoves(c, t, s, a ? a.h * (a.doc.scale || 1) : 1.7); } if (c.shake || c.jolts?.length) sway(c, t, s); if (extraSwing(this.tr, c)) swing(this.tr, s);
    const g = c.free ? -1e9 : this.ground(p.x, p.z, p.y) + 0.08; if (p.y < g && this.place?.flat !== false) p.y = g; cam.position.copy(p); cam.up.set(0, 1, 0); cam.lookAt(look); if (s.roll) cam.rotateZ(s.roll * Math.PI / 180); cam.aspect = aspect; cam.fov = 2 * Math.atan(this.gate * 1000 / aspect / 2 / s.f) * 180 / Math.PI; cam.updateProjectionMatrix(); cam.updateMatrixWorld(true); cam.userData = { f: s.f, fstop: c.fstop ?? 2.8, focus: m.z, cam: c, look }; return cam;
  }
  /** Distance in focus: set by hand, on a chosen performer, or on whoever the lens is pointing at. */
  focusOf(cam) {
    const c = cam.userData.cam; let F = this.focusBase(cam); if (!c?.racks?.length) return F; const f = V(0, 0, -1).applyQuaternion(cam.quaternion);
    for (const r of [...c.racks].sort((a, b) => a.t - b.t)) { if (this.t <= r.t) break; const h = r.to && this.target(r.to); const T = h ? Math.max(0.2, h.sub(cam.position).dot(f)) : r.m || this.focusBase(cam); const u = ease('smooth', (this.t - r.t) / Math.max(0.05, r.dur)); F = 1 / ((1 - u) / F + u / T); } return F;
  }
  focusBase(cam) {
    const u = cam.userData, c = u.cam; if (u.focus) return u.focus; const list = [...this.actors.values()]; const f = V(0, 0, -1).applyQuaternion(cam.quaternion); if (c?.focusOn) { const h = this.target({ k: 'actor', id: c.focusOn }); if (h) return Math.max(0.2, h.sub(cam.position).dot(f)); }
    let s = 0, w = 0; for (const a of list) { const h = this.target({ k: 'actor', id: a.doc.id }).sub(cam.position); const z = h.dot(f); if (z < 0.2) continue; const an = h.angleTo(f); const k = Math.exp(-an * an * 60) / (1 + z * 0.12); s += z * k; w += k; } return w > 1e-3 ? s / w : u.look ? cam.position.distanceTo(u.look) : 5;
  }
  /** Everything at film time `at`. */
  evaluate(at) {
    this.t = at; const t = this.story(at); const env = this.env(false); const list = [...this.actors.values()]; if (list.some((a) => (a.doc.look || a.doc.reach || a.doc.grabs || []).length)) for (const a of list) { a.state.noIK = true; a.evaluate(this.freeze(a, t), env); a.state.noIK = false; }
    for (const a of list) { const ft = this.freeze(a, t); a.state.noIK = ft !== t; a.evaluate(ft, ft === t ? env : { ...env, physics: null }); if (ft !== t) { a.face(t); env.physics(a, t); } a.state.noIK = false; }
    solveContacts(this, t); // no hand or foot passes through a body, the furniture or the ground
    for (const p of this.props.values()) this.poseProp(p, t);
  }
  freeze(a, t) { const r = this.phys?.actors.get(a.doc.id); return r && t >= r.t0 && !(r.dur && t > r.t0 + r.dur) ? r.t0 : t; }
  fitSun(cam, size) {
    const s = this.sun, big = this.place?.def.type === 'model' || this.place?.def.type === 'user'; const f = V(0, 0, -1).applyQuaternion(cam.quaternion), R = big ? 26 : 13; const c = cam.position.clone().add(f.setY(0).multiplyScalar(R * 0.75)); c.y = big ? cam.position.y * 0.3 : 1; const L = this.sunDir || V(0.4, 0.8, 0.3); const sh = s.shadow; if (sh.mapSize.x !== size) { sh.mapSize.set(size, size); sh.map?.dispose(); sh.map = null; } const tx = 2 * R / size; const q = Q().setFromRotationMatrix(new THREE.Matrix4().lookAt(L, V(), V(0, 1, 0))); const l = c.clone().applyQuaternion(q.clone().invert()); l.x = Math.round(l.x / tx) * tx; l.y = Math.round(l.y / tx) * tx; c.copy(l.applyQuaternion(q)); s.target.position.copy(c); s.position.copy(c).addScaledVector(L, 90); s.target.updateMatrixWorld(); const k = sh.camera; if (k.right !== R) { k.left = k.bottom = -R; k.right = k.top = R; k.near = 1; k.far = 190; k.updateProjectionMatrix(); } sh.radius = 2.2;
  }
  texts(t) { const o = [], s = this.story(t); for (const x of this.doc.titles || []) if (t >= x.t && t <= x.t + x.dur) o.push({ text: x.text, style: x.style, size: x.size, color: x.color, a: Math.round(Math.max(0, Math.min(1, x.fi === 0 ? 1 : (t - x.t) / 0.5, x.fo === 0 ? 1 : (x.t + x.dur - t) / 0.5)) * 20) / 20 }); if (this.doc.subs !== false) for (const a of this.doc.actors) for (const l of a.lines || []) if (l.text && s >= l.t && s <= l.t + l.dur) o.push({ text: l.text, style: 'sub', a: 1 }); return o; }
  /** Final picture of `cam` at the current time, w x h pixels, into `target` (null = canvas). */
  render(cam, w, h, q = this.e.quality, target = null, extra = {}) { const g = extra.clean ? null : this.unseen(cam); if (g) g.visible = false; try { this.draw(cam, w, h, q, target, extra); } finally { if (g) g.visible = true; } }
  draw(cam, w, h, q, target, extra) {
    const d = this.doc, P = this.place; if (!P) return; const g = d.grade || {}; this.e.post.size(w, h, q.samples, q.taps); this.fitSun(cam, q.shadow); cutaway(P, cam); const u = cam.userData; const F = this.focusOf(cam), f = (u.f || 35) / 1000, N = u.fstop || 0; const x = extra.clean ? optics() : optics(u.cam, g); const sensorH = this.gate / cam.aspect; const cocAt = (F) => x.dofx * 0.5 * (f * f / (N * Math.max(0.05, F - f))) / sensorH; const coc = extra.dof === false || !N || N > 21 ? 0 : cocAt(F); const t = this.t || 0; const fi = d.fadeIn || 0, fo = d.fadeOut || 0; const fade = extra.clean ? 1 : Math.min(fi ? smooth(t, 0, fi) : 1, fo ? 1 - smooth(t, d.dur - fo, d.dur - 0.04) : 1);
    const wide = +d.bars || 0; const bars = wide && !extra.clean ? Math.max(0, (1 - cam.aspect / wide) / 2) : 0, sides = wide && !extra.clean ? Math.max(0, (1 - wide / cam.aspect) / 2) : 0;
    const sp = !extra.clean && u.cam?.split, sh = sp?.to && coc && this.target(sp.to); const F2 = sh ? Math.max(0.2, sh.sub(cam.position).dot(V(0, 0, -1).applyQuaternion(cam.quaternion))) : 0; const tr = extra.clean ? null : this.tr; const pic = (o) => ({ focus: F, tiltY: x.tilt ? this.levelOf(cam) : 0.46, coc, look: g.look, temp: g.temp, exposure: (g.exp ?? 1) * P.exposure, vignette: (g.vig ?? 0.25) + x.vig, grain: (g.grain ?? 0.03) + x.grain, bloom: (g.bloom ?? 0.35) + x.glow, ao: q.ao, seed: Math.floor(t * 24) % 997, fade: tr?.k === 'black' ? fade * Math.abs(tr.u * 2 - 1) ** 0.8 : fade, flash: tr?.k === 'white' ? (1 - Math.abs(tr.u * 2 - 1)) ** 1.5 : 0, glitch: tr?.k === 'glitch' ? 1 - Math.abs(tr.u * 2 - 1) : 0, bars, sides, time: t, x, split: F2 ? { F: F2, coc: cocAt(F2), at: sp.x ?? 0.5, side: sp.side || 1 } : null, smear: extra.clean ? null : this.smear(u.cam, t, tr), ...o });
    const o = pic(); if (extra.part) return this.e.post.expose(this.scene, cam, o, extra.part); if (!extra.developed) this.e.post.expose(this.scene, cam, o); this.e.post.develop(o, target, !!extra.developed); if (!extra.clean && !extra.bare) this.e.titles(this.texts(t), w, h, target, bars);
  }
  /** Height in the picture of the person in focus, for the sharp band of a tilted lens. */
  levelOf(cam) { const c = cam.userData.cam, h = c?.focusOn && this.target({ k: 'actor', id: c.focusOn }); if (!h) return 0.46; const y = (h.project(cam).y + 1) / 2; return Math.min(0.85, Math.max(0.15, y)); }
  /** The performer whose eyes the camera is looking through is not in the picture. */
  unseen(cam) { const m = cam.userData.cam?.mount, a = m?.k === 'pov' && this.actors.get(m.id); return a?.group || null; }
  smear(c, t, tr) { const o = smearOf(c, t); if (tr) { const v = 1 - Math.abs(tr.u * 2 - 1); if (tr.k === 'whip') o[0] += 0.3 * v * v; if (tr.k === 'zoom') o[2] += 0.3 * v * v; } return o[0] || o[2] ? o : null; }
  /** The finished film frame at t: active camera, transition and motion blur. `blur`: pictures per frame for a moving shutter (0 = none). */
  picture(t, w, h, q = this.e.quality, target = null, { blur = 0, fps = 24 } = {}) {
    const cuts = [...(this.doc.cuts || [])].sort((a, b) => a.t - b.t), asp = w / h, main = this.activeCam(t); if (!main) return null; this.tr = transitionAt(cuts, t); const tr = this.tr, post = this.e.post; const sh = (this.doc.grade?.shutter || 0) / 360 / fps;
    const take = (c, tg, bare) => { const at = (x) => { this.shoot(c, x, this.cam, asp); this.evaluate(x); }; let n = 1; if (blur > 1 && sh) n = this.steps(c, t, sh, asp, blur); if (n > 1) { let a = 0, b = this.doc.dur; if (!tr?.two) for (const x of cuts) { if (x.t <= t + 1e-6) a = x.t; else { b = x.t - 1e-4; break; } } for (let i = 0; i < n; i++) { at(Math.min(b, Math.max(a, t + ((i + 0.5) / n - 0.5) * sh))); this.render(this.cam, w, h, q, null, { part: { i, n } }); } at(t); this.render(this.cam, w, h, q, tg, { developed: true, bare }); } else { at(t); this.render(this.cam, w, h, q, tg, { bare }); } };
    if (tr?.two) { const from = this.doc.cams.find((c) => c.id === tr.from) || main; const [A, B] = post.pair(w, h); take(from, A, true); take(main, B, true); const wide = +this.doc.bars || 0; post.mixPair(TWO_INDEX[tr.k], ease('smooth', tr.u), tr.dir, target); this.e.titles(this.texts(t), w, h, target, wide ? Math.max(0, (1 - asp / wide) / 2) : 0); } else take(main, target, false); this.tr = null; return this.cam;
  }
  /** How many pictures a moving shutter needs so its trail has no gaps. */
  steps(c, t, sh, asp, max) { const A = this.tmpA ||= new THREE.PerspectiveCamera(), B = this.tmpB ||= new THREE.PerspectiveCamera(); this.shoot(c, t - sh / 2, A, asp); this.shoot(c, t + sh / 2, B, asp); let d = 0; for (const [x, y] of [[0, 0], [-0.8, -0.6], [0.8, 0.6]]) { const p = V(x, y, 0.5).unproject(A).sub(A.position).normalize().multiplyScalar(A.position.distanceTo(A.userData.look) || 4).add(A.position), q = p.clone().project(A), r = p.project(B); d = Math.max(d, Math.hypot(q.x - r.x, q.y - r.y)); } return Math.min(max, Math.max(Math.ceil(max / 2), Math.ceil(d / 0.012))); }
  /** Rebuilds what was lost when the graphics card reset. */
  async restore() { forgetEnvironments(); this.placeKey = ''; await this.sync(); await this.settle(); }
  dispose() { this.disposed = true; this.place?.dispose(); for (const a of this.actors.values()) { a.dispose(); this.e.hold(a.assetId, -1); } this.actors.clear(); this.scene.clear(); }
}
