import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
// Decoders for models the user brings; copied to /decoders by the build (see vite.config.js).
const draco = new DRACOLoader().setDecoderPath(import.meta.env.BASE_URL + 'decoders/draco/'); gltf.setDRACOLoader(draco);
let ktx = null;
export function initLoaders(renderer) { if (!ktx) { ktx = new KTX2Loader().setTranscoderPath(import.meta.env.BASE_URL + 'decoders/basis/').detectSupport(renderer); gltf.setKTX2Loader(ktx); } }

export const loadGLB = (url, onProgress) => gltf.loadAsync(url, onProgress);
const once = new Map();
export const loadShared = (url, onProgress) => { if (!once.has(url)) once.set(url, gltf.loadAsync(url, onProgress).catch((e) => { once.delete(url); throw e; })); return once.get(url); };

export const forget = (url) => once.delete(url);
/** Frees a loaded model: graphics memory and decoded pictures. */
export function unload(root) { root.traverse((o) => { if (!o.isMesh) return; o.geometry.dispose(); o.skeleton?.dispose(); for (const m of [o.material].flat()) { for (const v of Object.values(m)) if (v?.isTexture) { v.dispose(); v.source?.data?.close?.(); } m.dispose(); } }); }

/** Reduces pictures larger than `cap` pixels, for devices with little memory. */
export async function fitTextures(root, cap) { const seen = new Set(); root.traverse((o) => { if (o.isMesh) for (const m of [o.material].flat()) for (const v of Object.values(m)) if (v?.isTexture && !v.isCompressedTexture && v.image instanceof ImageBitmap && Math.max(v.image.width, v.image.height) > cap) seen.add(v.source); }); await Promise.all([...seen].map(async (s) => { const i = s.data, k = cap / Math.max(i.width, i.height); try { s.data = await createImageBitmap(i, { resizeWidth: Math.round(i.width * k), resizeHeight: Math.round(i.height * k), resizeQuality: 'high', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); i.close?.(); s.needsUpdate = true; } catch (e) { console.warn('fit', e); } })); }

const tl = new THREE.TextureLoader(); const tex = new Map();
export function texture(url, { srgb = false, repeat = 1, aniso = 8 } = {}) { const k = url + repeat; if (!tex.has(k)) { const t = tl.load(url); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat); t.anisotropy = aniso; tex.set(k, t); } return tex.get(k); }

/** Many FBX exports (Blender/Sketchfab/Maya pipelines) carry materials whose opacity the loader
 *  reads as 0, which makes the whole model invisible while still casting a shadow. A material
 *  that is essentially fully transparent and has no alpha texture is restored to opaque. */
function sanitizeMaterials(root) {
  const seen = new Set();
  root.traverse((o) => {
    if (!o.isMesh) return;
    for (const m of [].concat(o.material)) {
      if (!m || seen.has(m)) continue;
      seen.add(m);
      if (m.opacity !== undefined && m.opacity < 0.02 && !m.alphaMap && !m.map) { m.opacity = 1; m.transparent = false; m.needsUpdate = true; }
    }
  });
}

/** Reads a model file the user picked. Returns {scene, animations}; FBX/OBJ/BVH decoders load on demand. */
export async function parseFile(name, buffer) {
  const ext = name.split('.').pop().toLowerCase();
  const done = (scene, animations) => { sanitizeMaterials(scene); return { scene, animations, ext }; };
  if (ext === 'glb' || ext === 'gltf' || ext === 'vrm') { const g = await gltf.parseAsync(buffer, ''); return done(g.scene, g.animations); }
  if (ext === 'fbx') { const { FBXLoader } = await import('three/addons/loaders/FBXLoader.js'); const o = new FBXLoader().parse(buffer, ''); return done(o, o.animations || []); }
  if (ext === 'obj') { const { OBJLoader } = await import('three/addons/loaders/OBJLoader.js'); return done(new OBJLoader().parse(new TextDecoder().decode(buffer)), []); }
  if (ext === 'bvh') { const { BVHLoader } = await import('three/addons/loaders/BVHLoader.js'); const r = new BVHLoader().parse(new TextDecoder().decode(buffer)); const g = new THREE.Group(); const b = r.skeleton.bones[0]; g.add(b); g.updateMatrixWorld(true); let lo = 0; b.traverse((o) => { lo = Math.min(lo, o.getWorldPosition(new THREE.Vector3()).y); }); b.position.y -= lo; r.clip.tracks.forEach((t) => { t.name = t.name.replace(/^\.bones\[(.+)\]/, '$1'); }); return done(g, [r.clip]); }
  throw new Error('صيغة غير مدعومة: ' + ext);
}

// Panoramas are stored as WebP with a reversible tone curve (x/(1+x))^(1/2.2); this restores linear HDR values.
const hdr = new Map();
export function loadPano(id, url) {
  if (!hdr.has(id)) hdr.set(id, (async () => {
    if (/\.hdr($|\?)/i.test(url) || id.endsWith('.hdr')) { const { HDRLoader } = await import('three/addons/loaders/HDRLoader.js'); const t = await new HDRLoader().loadAsync(url); t.mapping = THREE.EquirectangularReflectionMapping; return t; }
    const img = await createImageBitmap(await (await fetch(url)).blob(), { colorSpaceConversion: 'none' });
    const c = new OffscreenCanvas(img.width, img.height), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0); const d = g.getImageData(0, 0, img.width, img.height).data;
    const plain = id.startsWith('user:'); const lut = new Uint16Array(256); for (let i = 0; i < 256; i++) { const x = Math.pow(i / 255, 2.2); lut[i] = THREE.DataUtils.toHalfFloat(plain ? x * 1.1 : Math.min(180, x / Math.max(1e-4, 1 - x))); }
    const o = new Uint16Array(d.length), W = img.width * 4, one = THREE.DataUtils.toHalfFloat(1); for (let y = 0, H = img.height; y < H; y++) { const s = (H - 1 - y) * W, t = y * W; for (let x = 0; x < W; x += 4) { o[t + x] = lut[d[s + x]]; o[t + x + 1] = lut[d[s + x + 1]]; o[t + x + 2] = lut[d[s + x + 2]]; o[t + x + 3] = one; } }
    const t = new THREE.DataTexture(o, img.width, img.height, THREE.RGBAFormat, THREE.HalfFloatType); t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.LinearSRGBColorSpace; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = THREE.RepeatWrapping; t.needsUpdate = true; return t;
  })().catch((e) => { hdr.delete(id); throw e; }));
  return hdr.get(id);
}
