// Places: image-lit panoramas, 3D sets, the city street, and the lights that match them.
import * as THREE from 'three';
import { GroundedSkybox } from 'three/addons/objects/GroundedSkybox.js';
import { MeshBVH, acceleratedRaycast } from 'three-mesh-bvh';
import { BASE, BISTRO_LAMPS, PLACE } from './catalog.js';
import { loadShared, loadPano, texture, parseFile } from './loaders.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
let pm = null; const envs = new Map();
/** After the graphics card resets, pictures rendered on it (environment light) must be made again. */
export function forgetEnvironments() { pm = null; envs.clear(); }
export async function environment(renderer, id, url) { const t = await loadPano(id, url || `${BASE}hdri/${id}.webp`); if (!envs.has(id)) { pm ||= new THREE.PMREMGenerator(renderer); envs.set(id, pm.fromEquirectangular(t).texture); } return { map: t, env: envs.get(id) }; }
export function surface(id, repeat, o = {}) { const u = (k) => `${BASE}textures/${id}_${k}.webp`; const arm = texture(u('arm'), { repeat }); return new THREE.MeshStandardMaterial({ map: texture(u('diff'), { repeat, srgb: true }), normalMap: texture(u('nor'), { repeat }), roughnessMap: arm, aoMap: arm, metalness: 0, ...o }); }

export class Place {
  constructor(def) { this.def = def; this.group = new THREE.Group(); this.solid = []; this.flat = true; this.boxes = []; this.cache = new Map(); this.disposables = []; }
  /** Height of the ground under x,z, looking down from just above `y`. */
  ground(x, z, y = 0) {
    if (!this.solid.length) return this.flat ? 0 : y; const k = `${Math.round(x * 25)},${Math.round(z * 25)},${Math.round(y * 2)}`; let h = this.cache.get(k); if (h !== undefined) return h;
    const ray = this._ray ||= new THREE.Raycaster(); ray.firstHitOnly = true; const down = (from, far) => { ray.set(V(x, from, z), V(0, -1, 0)); ray.far = far; return ray.intersectObjects(this.solid, false).filter((i) => i.face && Math.abs(i.face.normal.clone().transformDirection(i.object.matrixWorld).y) > 0.45); };
    let hits = down(y + 0.9, 6); if (!hits.length) hits = down(y + 2.4, 2.4).reverse(); /* the mark was under the street */ h = hits.length ? hits[0].point.y : this.flat ? 0 : y; if (this.cache.size > 40000) this.cache.clear(); this.cache.set(k, h); return h;
  }
  colliders(spots, r, cb) {
    cb('box', { h: [150, 0.5, 150], p: [0, (this.solid.length ? -60 : 0) - 0.5, 0] }); for (const b of this.boxes) cb('box', b); if (!this.solid.length) return; const v = [], idx = []; const seen = new Set(), a = V(), inv = new THREE.Matrix4();
    for (const s of spots) { const box = new THREE.Box3(s.clone().subScalar(r), s.clone().addScalar(r)); for (const m of this.solid) { const lb = box.clone().applyMatrix4(inv.copy(m.matrixWorld).invert()); m.geometry.boundsTree.shapecast({ intersectsBounds: (b) => b.intersectsBox(lb), intersectsTriangle: (t, i) => { const k = m.id + ':' + i; if (seen.has(k)) return false; seen.add(k); if (!t.intersectsBox(lb)) return false; const n = v.length / 3; for (const p of [t.a, t.b, t.c]) { a.copy(p).applyMatrix4(m.matrixWorld); v.push(a.x, a.y, a.z); } idx.push(n, n + 1, n + 2); return false; } }); } }
    if (idx.length) cb('mesh', { v: new Float32Array(v), i: new Uint32Array(idx) });
  }
  addSolid(root) { root.updateMatrixWorld(true); root.traverse((o) => { if (!o.isMesh || o.material?.transparent || o.userData.soft) return; if (!o.geometry.boundsTree) o.geometry.boundsTree = new MeshBVH(o.geometry, { maxLeafTris: 12, strategy: 0 }); o.raycast = acceleratedRaycast; this.solid.push(o); }); }
  /** Leaving a place frees its graphics memory; the files stay loaded, so coming back is quick. */
  dispose() { this.group.removeFromParent(); this.disposables.forEach((d) => d.dispose()); this.map?.dispose(); if (this.def.type === 'model' || this.def.type === 'user') this.group.traverse((o) => { if (!o.isMesh) return; o.geometry.dispose(); for (const m of [o.material].flat()) { for (const v of Object.values(m)) if (v?.isTexture) v.dispose(); m.dispose(); } }); }
}

const lampMat = new Map();
export async function buildPlace(renderer, ref, userAsset, onProgress) {
  let def = PLACE[ref.id]; if (!def) { const a = await userAsset(ref.id); if (!a) def = PLACE.studio; else def = a.kind === 'pano' ? { id: ref.id, type: 'pano', hdri: 'user:' + ref.id + (a.name.toLowerCase().endsWith('.hdr') ? '.hdr' : ''), hdriUrl: URL.createObjectURL(a.blob), h: 1.6, r: 30, sun: { i: 1.8, dir: [0.5, 0.8, 0.4], color: '#ffffff' }, env: 1 } : { id: ref.id, type: 'user', asset: a, hdri: 'kloofendal_43d_clear_puresky', sun: { i: 3.5, dir: [0.5, 0.75, 0.42], color: '#fff1de' }, env: 0.8 }; }
  def = { ...def, ...(ref.o || {}) }; const pl = new Place(def); const E = await environment(renderer, def.hdri, def.hdriUrl); pl.env = E.env; pl.map = E.map; pl.background = null; pl.bg = def.bg ?? 1;
  if (def.type === 'pano') {
    const dome = new GroundedSkybox(E.map, def.h, def.r, 128); dome.position.y = def.h - 0.01; dome.material.depthWrite = true; dome.material.toneMapped = false; dome.renderOrder = -10; dome.userData.soft = true; pl.group.add(dome); pl.disposables.push(dome.geometry, dome.material);
    const sh = new THREE.Mesh(new THREE.CircleGeometry(Math.min(def.r * 0.98, 60), 64).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); sh.receiveShadow = true; sh.position.y = 0.002; sh.userData.soft = true; pl.group.add(sh); pl.limit = def.r;
  } else if (def.type === 'model') {
    const g = await loadShared(def.url, onProgress); const s = g.scene; pl.group.add(s); s.traverse((o) => { if (!o.isMesh) return; const m = o.material; if (!m.transparent) { o.castShadow = true; o.receiveShadow = true; } if ((/leaf|leaves|foliage|flower|plant(?!er)|ivy/i.test(m.name) && !/cobble|pavement|ground|concrete|plaster/i.test(m.name)) || (m.alphaTest > 0 && !/manhole/i.test(m.name))) { m.side = THREE.DoubleSide; m.alphaTest = Math.max(0.35, m.alphaTest); m.transparent = false; o.userData.soft = true; } if (m.map) m.map.anisotropy = 8; if (m.emissiveMap || m.emissive?.getHex()) { if (!lampMat.has(m)) lampMat.set(m, m.emissiveIntensity); m.emissiveIntensity = (def.lamps || 0) * 6; } });
    pl.flat = false; pl.addSolid(s); pl.background = E.map; if (def.lamps) pl.lamps = BISTRO_LAMPS.map(([x, y, z, c, i]) => ({ p: V(x, y, z), c, i: i * 0.075 * def.lamps, r: i > 200 ? 13 : 5 }));
  } else if (def.type === 'user') {
    const { scene } = await parseFile(def.asset.name, await def.asset.blob.arrayBuffer()); const k = def.asset.scale || autoScale(scene); scene.scale.multiplyScalar(k); const b = new THREE.Box3().setFromObject(scene); scene.position.y -= def.asset.lift ?? b.min.y; const c = b.getCenter(V()); scene.position.x -= c.x; scene.position.z -= c.z; scene.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } }); pl.group.add(scene); pl.addSolid(scene); pl.background = E.map;
  } else if (def.type === 'studio') cyclorama(pl, def); else room(pl, def);
  pl.exposure = def.exposure ?? 1; return pl;
}
function autoScale(s) { const z = new THREE.Box3().setFromObject(s).getSize(V()); const m = Math.max(z.x, z.y, z.z); return m > 2000 ? 0.01 : m < 0.5 ? 10 / m : 1; }

function cyclorama(pl, def) {
  const m = new THREE.MeshStandardMaterial({ color: def.floor || '#8d9294', roughness: 0.85, envMapIntensity: 0.8 }); const pts = [new THREE.Vector2(0, 0), new THREE.Vector2(9, 0)]; for (let i = 0; i <= 14; i++) { const a = i / 14 * Math.PI / 2; pts.push(new THREE.Vector2(9 + Math.sin(a) * 3, 3 - Math.cos(a) * 3)); } pts.push(new THREE.Vector2(12, 9)); const g = new THREE.LatheGeometry(pts, 96); m.side = THREE.DoubleSide; const o = new THREE.Mesh(g, m); o.receiveShadow = true; o.userData.soft = true; pl.group.add(o); pl.limit = 11; pl.bgColor = new THREE.Color(def.floor || '#8d9294').multiplyScalar(0.6);
  // a one-metre floor grid with a centre mark, so blocking and marks can be judged at a glance
  const cv = document.createElement('canvas'); cv.width = cv.height = 1024; const x2 = cv.getContext('2d'), px = 1024 / 18;
  x2.strokeStyle = 'rgba(255,255,255,0.14)'; x2.lineWidth = 1.5;
  for (let i = -9; i <= 9; i++) { const p = 512 + i * px; x2.beginPath(); x2.moveTo(p, 0); x2.lineTo(p, 1024); x2.moveTo(0, p); x2.lineTo(1024, p); x2.stroke(); }
  x2.strokeStyle = 'rgba(255,210,130,0.75)'; x2.lineWidth = 3; x2.beginPath(); x2.moveTo(512, 0); x2.lineTo(512, 1024); x2.moveTo(0, 512); x2.lineTo(1024, 512); x2.stroke();
  x2.beginPath(); x2.arc(512, 512, px * 0.55, 0, 7); x2.stroke();
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const gm = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false, opacity: 0.85 });
  const gd = new THREE.Mesh(new THREE.CircleGeometry(9, 72).rotateX(-Math.PI / 2), gm); gd.position.y = 0.002; gd.renderOrder = 2; gd.userData.soft = true; pl.group.add(gd); pl.disposables.push(tex, gm, gd.geometry);
  // two softboxes dressed on stands, angled at the acting area
  const dark = new THREE.MeshStandardMaterial({ color: '#26282a', roughness: 0.6, metalness: 0.4 });
  for (const sx of [-1, 1]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 2.05, 10), dark); pole.position.set(sx * 3.4, 1.02, -1.8); pole.userData.soft = true; pl.group.add(pole);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.34, 0.05, 20), dark); base.position.set(sx * 3.4, 0.025, -1.8); base.userData.soft = true; pl.group.add(base);
    const head = new THREE.Group(); head.position.set(sx * 3.4, 2.05, -1.8);
    const housing = new THREE.Mesh(new THREE.BoxGeometry(1.55, 1.05, 0.1), dark); housing.userData.soft = true; head.add(housing);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(1.42, 0.92), new THREE.MeshBasicMaterial({ color: '#fff4e0', toneMapped: false })); face.position.z = 0.056; face.userData.soft = true; head.add(face);
    head.lookAt(0, 1.1, 0); pl.group.add(head);
  }
}
function room(pl, def) {
  const { w, d, h, floor, wall, window: win } = def.room, G = pl.group, T = 0.18; pl.bgColor = new THREE.Color('#0b0d0e');
  const uv = (g, sx, sy) => { const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv; for (let i = 0; i < p.count; i++) { const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)); u.setXY(i, (ax > 0.5 ? p.getZ(i) : p.getX(i)) / sx, (ay > 0.5 ? p.getZ(i) : p.getY(i)) / sy); } return g; };
  const box = (sx, sy, sz, x, y, z, m, solid = true) => { const g = new THREE.BoxGeometry(sx, sy, sz); g.translate(x, y, z); uv(g, 1.6, 1.6); const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; o.userData.wall = [Math.sign(Math.round(x / w * 2 * 100) / 100) * (Math.abs(x) > w / 2 ? 1 : 0), Math.sign(z) * (Math.abs(z) > d / 2 ? 1 : 0), y > h ? 1 : 0]; G.add(o); if (solid) pl.boxes.push({ h: [sx / 2, sy / 2, sz / 2], p: [x, y, z] }); return o; };
  const F = surface(floor, 1), W = surface(wall, 1), C = new THREE.MeshStandardMaterial({ color: '#d9d6cf', roughness: 0.95 }), S = new THREE.MeshStandardMaterial({ color: '#e8e4da', roughness: 0.6 });
  box(w + T * 2, T, d + T * 2, 0, -T / 2, 0, F); box(w + T * 2, T, d + T * 2, 0, h + T / 2, 0, C); box(w + T * 2, h, T, 0, h / 2, -d / 2 - T / 2, W); box(w + T * 2, h, T, 0, h / 2, d / 2 + T / 2, W); box(T, h, d, -w / 2 - T / 2, h / 2, 0, W);
  if (win) { const n = Math.max(1, Math.round(d / 4.5)), ww = Math.min(1.9, d / n - 1.1), wh = Math.min(h * 0.55, 2.2), y0 = h > 4 ? 1.6 : 0.85; const x = w / 2 + T / 2; box(T, y0, d, x, y0 / 2, 0, W); box(T, h - y0 - wh, d, x, y0 + wh + (h - y0 - wh) / 2, 0, W); let z = -d / 2; const cell = d / n;
    const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(def.sun.color).multiplyScalar(def.sun.i * 0.55), side: THREE.DoubleSide });
    for (let i = 0; i < n; i++) { const c = -d / 2 + cell * (i + 0.5), a = c - ww / 2, b = c + ww / 2; box(T, wh, a - z, x, y0 + wh / 2, (z + a) / 2, W); z = b; for (const [sy, sz, yy, zz] of [[0.06, ww, y0 + 0.03, c], [0.06, ww, y0 + wh - 0.03, c], [wh, 0.06, y0 + wh / 2, a + 0.03], [wh, 0.06, y0 + wh / 2, b - 0.03], [wh, 0.045, y0 + wh / 2, c], [0.045, ww, y0 + wh * 0.62, c]]) box(0.07, sy, sz, x, yy, zz, S, false); box(0.3, 0.04, ww + 0.12, w / 2 - 0.03, y0 - 0.01, c, S, false).userData.wall = [1, 0, 0]; const p = new THREE.Mesh(new THREE.PlaneGeometry(cell, wh * 2.2).rotateY(-Math.PI / 2), glow); p.position.set(w / 2 + 0.45, y0 + wh / 2, c); p.userData.wall = [1, 0, 0]; G.add(p); }
    box(T, wh, d / 2 - z, x, y0 + wh / 2, (z + d / 2) / 2, W); pl.window = { p: V(w / 2 - 0.05, y0 + wh / 2, 0), n: V(-1, 0, 0), w: ww * n, h: wh };
  } else box(T, h, d, w / 2 + T / 2, h / 2, 0, W);
  for (const [sx, sz, x, z] of [[w, 0.015, 0, -d / 2 + 0.008], [w, 0.015, 0, d / 2 - 0.008], [0.015, d, -w / 2 + 0.008, 0], [0.015, d, w / 2 - 0.008, 0]]) box(sx, 0.09, sz, x, 0.045, z, S, false).userData.wall = [Math.abs(x) > w / 2 - 0.1 ? Math.sign(x) : 0, Math.abs(z) > d / 2 - 0.1 ? Math.sign(z) : 0, 0];
  pl.room = { w, d, h }; pl.limit = Math.max(w, d);
}
/** Walls between the camera and the set become invisible to it (their shadows stay). */
export function cutaway(pl, cam) { if (!pl.room) return; const { w, d, h } = pl.room, p = cam.position; const out = [p.x > w / 2 ? 1 : p.x < -w / 2 ? -1 : 0, p.z > d / 2 ? 1 : p.z < -d / 2 ? -1 : 0, p.y > h ? 1 : 0]; for (const o of pl.group.children) { const k = o.userData.wall; if (!k) continue; const hide = (k[0] && k[0] === out[0]) || (k[1] && k[1] === out[1]) || (k[2] && k[2] === out[2]); o.userData.mat ||= o.material; o.material = hide ? GHOST : o.userData.mat; } }
const GHOST = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
