// The stage window: playback, free look / through the lens, selection, gizmos and overlays.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { QUALITY } from '../engine/scene.js';
import { tier, touch } from '../device.js';
import { Player } from '../engine/audio.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const line = (color, w = 1) => new THREE.LineBasicMaterial({ color, depthTest: false, transparent: true, opacity: w });

export class Viewport {
  constructor(engine, host) {
    this.e = engine; this.host = host; this.canvas = engine.renderer.domElement; this.free = new THREE.PerspectiveCamera(38, 16 / 9, 0.05, 600); this.free.position.set(2.5, 1.7, 5); this.orbit = new OrbitControls(this.free, this.canvas); this.orbit.enableDamping = true; this.orbit.dampingFactor = 0.12; this.orbit.minDistance = 0.25; this.orbit.maxDistance = 140; this.orbit.target.set(0, 1, 0); this.orbit.addEventListener('change', () => { this.dirty = 2; }); this.orbit.addEventListener('start', () => { this.onorbit?.(); });
    this.over = new THREE.Scene(); this.gz = new TransformControls(this.free, this.canvas); this.gz.setSize(0.8); this.gz.addEventListener('dragging-changed', (e) => { this.orbit.enabled = !e.value && this.mode === 'free'; this.dragging = e.value; if (!e.value) { this.gzDone?.(); this.justDragged = performance.now(); } }); this.gz.addEventListener('objectChange', () => { this.gzLive?.(this.proxy); this.dirty = 2; }); this.gz.addEventListener('change', () => { this.dirty = 2; }); this.over.add(this.gz.getHelper()); this.proxy = new THREE.Object3D(); this.over.add(this.proxy);
    this.fx = new THREE.Group(); this.over.add(this.fx); this.mode = 'cam'; this.t = 0; this.playing = false; this.loop = false; this.speed = 1; this.dirty = 2; this.quality = tier.quality; this.dyn = 1; this.slow = null; this.aspect = 16 / 9; this.player = new Player(); this.bones = false; this.alive = true;
    this.canvas.addEventListener('pointerdown', this._d = (e) => { this.dn = [e.clientX, e.clientY, performance.now()]; }); this.canvas.addEventListener('pointerup', this._u = (e) => { if (!this.dn || this.dragging || performance.now() - (this.justDragged || 0) < 80) return; if (Math.hypot(e.clientX - this.dn[0], e.clientY - this.dn[1]) < 5) this.click(e); });
    this.canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; this.onlost?.(); }); this.canvas.addEventListener('webglcontextrestored', async () => { this.lost = false; try { await this.rt?.restore(); } catch (e) { console.error(e); } this.dirty = 2; this.onback?.(); }); this.ro = new ResizeObserver(() => this.fit()); this.attach(host); this.clock = performance.now(); const loop = () => { if (!this.alive) return; this.raf = requestAnimationFrame(loop); this.tick(); }; loop();
  }
  attach(host) { if (this.host) this.ro.unobserve(this.host); this.host = host; host.prepend(this.canvas); this.ro.observe(host); this.fit(); }
  fit() { let w = this.host.clientWidth, h = this.host.clientHeight; /* as laid out: the host may be turned on its side */ if (w < 4 || h < 4) return; if (this.mode === 'cam') { if (w / h > this.aspect) w = h * this.aspect; else h = w / this.aspect; } const pr = Math.min(devicePixelRatio || 1, 2) * QUALITY[this.quality].scale * (this.playing ? this.dyn : 1); this.cw = Math.round(w); this.ch = Math.round(h); this.canvas.style.width = this.cw + 'px'; this.canvas.style.height = this.ch + 'px'; const pw = Math.round(this.cw * pr), ph = Math.round(this.ch * pr); if (this.canvas.width !== pw || this.canvas.height !== ph) { this.e.renderer.setPixelRatio(1); this.e.renderer.setSize(pw, ph, false); } this.free.aspect = w / h; this.free.updateProjectionMatrix(); this.dirty = 2; this.onfit?.(); }
  setRuntime(rt) { this.rt = rt; this.dirty = 3; }
  setMode(m) { this.mode = m; this.orbit.enabled = m === 'free'; this.gz.getHelper().visible = m === 'free'; this.fit(); }
  setQuality(q) { this.quality = q; this.dyn = 1; this.fit(); }
  /** Free look starts from what the lens sees. */
  lookFrom(cam) { this.free.position.copy(cam.position); const d = cam.userData.look ? cam.position.distanceTo(cam.userData.look) : 4; this.orbit.target.copy(cam.position).add(V(0, 0, -1).applyQuaternion(cam.quaternion).multiplyScalar(Math.max(0.5, d))); this.free.fov = cam.fov; this.free.updateProjectionMatrix(); this.orbit.update(); this.dirty = 2; }
  frameOn(p, dist = 4, h = 1) { const d = this.free.position.clone().sub(this.orbit.target).normalize(); if (d.lengthSq() < 0.1) d.set(0.4, 0.2, 1).normalize(); this.orbit.target.copy(p).add(V(0, h, 0)); this.free.position.copy(this.orbit.target).addScaledVector(d, dist); this.orbit.update(); this.dirty = 2; }
  get dur() { return this.rt?.doc.dur || 1; }
  seek(t) { this.t = Math.max(0, Math.min(this.dur, t)); this.dirty = 2; this.until = null; if (this.playing) this.startAudio(); this.ontime?.(this.t); }
  async play() { if (!this.rt || this.playing) return; if (this.t >= this.dur - 0.03) this.t = 0; if (this.rt.want && this.rt.want !== this.rt.physKey) { this.onbusy?.('حساب الفيزياء'); await this.rt.ensurePhysics((f) => this.onbusy?.('حساب الفيزياء ' + Math.round(f * 100) + '٪')); this.onbusy?.(null); } this.playing = true; this.clock = performance.now(); this.slow = { n: 0, t: 0 }; if (this.dyn < 1) this.fit(); this.startAudio(); this.onplay?.(true); }
  startAudio() { if (this.speed === 1 && !this.mute) { const p = this.player.play(this.rt.doc, this.t); p?.catch?.(() => {}); } }
  pause() { this.until = null; if (!this.playing) return; this.playing = false; if (this.dyn < 1) this.fit(); this.player.stop(); this.dirty = 2; this.onplay?.(false); }
  toggle() { this.playing ? this.pause() : this.play(); }
  tick() {
    const now = performance.now(), dt = Math.min(0.2, (now - this.clock) / 1000); this.clock = now; if (this.hold || !this.rt?.place || !this.canvas.isConnected) return; if (this.mode === 'free' && this.orbit.enabled) this.orbit.update();
    if (this.playing) { this.t += dt * this.speed; if (this.until != null && this.t >= this.until) { this.t = this.until; this.pause(); } if (this.t >= this.dur) { if (this.loop) { this.t = 0; this.startAudio(); } else { this.t = this.dur; this.pause(); this.onend?.(); } } this.dirty = Math.max(this.dirty, 1); this.ontime?.(this.t); this.pace(dt); }
    if (!this.playing && !this.dragging && this.rt.want && this.rt.want !== this.rt.physKey && !this.rt.baking && now - (this.edited || 0) > 350) { this.onbusy?.('حساب الفيزياء'); this.rt.ensurePhysics().then(() => { this.dirty = 2; this.onbusy?.(null); }); }
    if (this.dirty <= 0 && this.blurAt && now > this.blurAt && !this.playing && !this.rt.baking) { this.blurAt = 0; this.draw(8); return; }
    if (this.dirty <= 0 || this.rt.baking) return; this.dirty--; this.draw(); this.blurAt = !this.playing && this.mode === 'cam' && this.rt.doc.grade?.shutter ? now + 300 : 0; this.fps = this.playing ? (this.fps || 30) * 0.9 + 0.1 / Math.max(0.004, dt) : this.fps;
  }
  /** Phones: fewer pixels while playing if the picture cannot keep up; full sharpness again on pause. */
  pace(dt) { const s = this.slow; if (!touch || !s || ++s.n < 12) return; s.t += dt; if (s.n < 36) return; const avg = s.t / 25; this.slow = { n: 0, t: 0 }; if (avg > 0.041 && this.dyn > 0.45) { this.dyn = Math.max(0.45, this.dyn * 0.8); this.fit(); } }
  /** `blur`: pictures per frame for motion blur; used once the picture stands still. */
  draw(blur = 0) {
    const rt = this.rt; const c = rt.activeCam(this.t); let cam; if (this.mode === 'cam' && c && !this.beforeDraw) { this.eye = rt.picture(this.t, this.canvas.width, this.canvas.height, { ...QUALITY[this.quality] }, null, { blur, fps: this.filmFps || 24 }); this.helpers(); if (this.bones) this.drawOver(this.eye); this.afterDraw?.(); return; }
    if (c) rt.shoot(c, this.t, rt.cam, this.mode === 'cam' ? this.canvas.width / this.canvas.height : this.aspect); rt.evaluate(this.t);
    if (this.mode === 'cam' && c) cam = rt.cam; else { cam = this.free; cam.updateMatrixWorld(true); cam.userData = { f: 35, fstop: 0 }; } this.eye = cam; this.beforeDraw?.(cam); const q = { ...QUALITY[this.quality] }; rt.render(cam, this.canvas.width, this.canvas.height, q, null, this.mode === 'cam' ? {} : { clean: true, dof: false });
    this.helpers(); if (this.mode === 'free' || this.bones) this.drawOver(cam); this.afterDraw?.();
  }
  drawOver(cam) { const r = this.e.renderer; r.setRenderTarget(null); r.toneMapping = THREE.NoToneMapping; r.clearDepth(); r.render(this.over, cam); }
  xy(p) { const v = p.clone().project(this.eye || this.free); return { x: (v.x + 1) / 2 * this.cw, y: (1 - v.y) / 2 * this.ch, z: v.z }; }
  ray(e) { const r = this.canvas.getBoundingClientRect(); const p = new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1); const c = new THREE.Raycaster(); c.setFromCamera(p, this.eye || this.free); c.firstHitOnly = true; return c; }
  groundHit(e) { const c = this.ray(e), P = this.rt.place; if (P.solid.length) { const h = c.intersectObjects(P.solid, false)[0]; if (h) return h.point; } const o = V(); return c.ray.intersectPlane(new THREE.Plane(V(0, 1, 0), 0), o) ? (o.setY(0).length() < 90 ? o : null) : null; }
  hit(e) {
    const c = this.ray(e), L = []; for (const a of this.rt.actors.values()) for (const m of a.meshes) { if (m.isSkinnedMesh) { m.boundingSphere = m.boundingBox = null; } L.push(m); } const h = c.intersectObjects(L, false)[0]; const P = [...this.rt.props.values()].map((p) => p.group); const g = c.intersectObjects(P, true)[0]; const best = h && (!g || h.distance < g.distance) ? { actor: h.object.userData.actor, point: h.point, dir: c.ray.direction } : g ? { prop: g.object.userData.prop, point: g.point, dir: c.ray.direction } : null; return best;
  }
  click(e) {
    const r = this.canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; if (this.tool) { const p = this.groundHit(e); if (p) this.tool(p, e); return; }
    let best = null, bd = 15; for (const d of this.dots || []) { const s = this.xy(d.p); if (s.z > 1) continue; const k = Math.hypot(s.x - x, s.y - y); if (k < bd) { bd = k; best = d; } } if (best) { this.ondot?.(best.data); return; } this.onpick?.(this.hit(e), e);
  }
  /** Handles at `pos`; `live(proxy)` while dragging, `done()` at the end. */
  gizmo(o) { if (!o) { this.gz.detach(); this.gzLive = this.gzDone = null; this.dirty = 2; return; } if (this.dragging) return; this.proxy.position.copy(o.p); this.proxy.quaternion.copy(o.q || new THREE.Quaternion()); this.proxy.scale.set(1, 1, 1); this.gz.setMode(o.mode || 'translate'); this.gz.setSpace(o.space || 'world'); const ax = o.axes || 'xyz'; this.gz.showX = ax.includes('x'); this.gz.showY = ax.includes('y'); this.gz.showZ = ax.includes('z'); this.gz.camera = this.mode === 'free' ? this.free : this.rt.cam; this.gzLive = o.live; this.gzDone = o.done; this.gz.attach(this.proxy); this.gz.getHelper().visible = this.mode === 'free' || !!o.always; this.dirty = 2; }
  helpers() {
    const g = this.fx; for (const c of [...g.children]) { g.remove(c); if (!c.userData.keep) { c.geometry?.dispose(); } } this.dots = []; if (!this.overlay) return; const dot = (p, color, data, size = 6, ring = false) => { this.dots.push({ p, data }); const s = new THREE.Sprite((this.sm ||= {})[color + size + ring] ||= new THREE.SpriteMaterial({ map: disc(ring), color, depthTest: false, transparent: true, sizeAttenuation: false })); const k = size * 2 / this.ch * 2 * Math.tan(((this.eye || this.free).fov * Math.PI) / 360) * (1); s.scale.set(k, k, 1); s.position.copy(p); s.userData.keep = 1; s.renderOrder = 10; g.add(s); }; const path = (pts, color, op = 0.9, dash) => { const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), (this.lm ||= {})[color + op] ||= line(color, op)); l.renderOrder = 9; g.add(l); }; this.overlay({ dot, path, V, rt: this.rt, cam: this.eye });
  }
  drawBones(o, actor, sel, onlyRoles = true) { const { rig } = actor; const P = new Map(); const w = (n) => { if (!P.has(n)) P.set(n, n.getWorldPosition(V())); return P.get(n); }; for (const n of rig.nodes) { const r = rig.byNode.get(n); if (!r && onlyRoles) continue; let p = n.parent; while (p && p !== rig.root && !rig.byNode.get(p)) p = p.parent; if (p && p !== rig.root && r !== 'jaw') o.path([w(p), w(n)], '#6fe3ff', 0.75); } for (const n of rig.nodes) { const r = rig.byNode.get(n); if (!r) continue; const fine = /\d/.test(r) || r === 'jaw' || r.startsWith('eye'); o.dot(w(n), r === sel ? '#ffd166' : fine ? '#8fd8e8' : '#ffffff', { bone: r, actor: actor.doc.id }, r === sel ? 7 : fine ? 2.6 : 5); } }
  dispose() { this.alive = false; cancelAnimationFrame(this.raf); this.player.stop(); this.orbit.dispose(); this.gz.dispose(); this.ro.disconnect(); this.canvas.removeEventListener('pointerdown', this._d); this.canvas.removeEventListener('pointerup', this._u); }
}
const T = {}; function disc(ring) { if (!T[ring]) { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.beginPath(); x.arc(32, 32, ring ? 24 : 27, 0, 7); if (ring) { x.lineWidth = 9; x.strokeStyle = '#fff'; x.stroke(); } else { x.fillStyle = '#fff'; x.fill(); x.lineWidth = 5; x.strokeStyle = 'rgba(0,0,0,.65)'; x.stroke(); } T[ring] = new THREE.CanvasTexture(c); } return T[ring]; }
