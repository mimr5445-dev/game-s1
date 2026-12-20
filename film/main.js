// ============================================================================
// SANDS AND IRON (الرمال والحديد) — main.js
// A 10-minute (600s / 14,400 frames @ 24fps) deterministic Three.js film.
//
// ARCHITECTURE
//   Timeline  — owns the shotlist (imported from shotlist.json, the single
//               source of truth), finds the active shot for a frame index,
//               applies transitions, tone stage, bloom spikes and the
//               4-frame chromatic-aberration window, then renders.
//   Shot      — self-contained { id, startMs, endMs, camera, scene, update(t) }.
//               EVERY motion in every shot is a pure function of ABSOLUTE
//               film time t (seconds). No dt accumulation, no Math.random().
//               Frame N renders identically on every machine.
//
// DETERMINISM
//   - Seeded PRNG (mulberry32 + FNV-1a string hash) for all placement.
//   - Seeded 1D Perlin noise for handheld shake / bobbing.
//   - Fixed pixel ratio (1), NoToneMapping, flat MeshBasicMaterial only.
//   - Grep gate: `grep -rn "Math.random" film/` must return nothing.
//
// POST (only what the brief allows)
//   RenderPass -> UnrealBloomPass (low; spikes ONLY on explosion flash frames)
//              -> chromatic aberration (0.002 for exactly 4 frames @ 2A impact)
//              -> vignette + ColorStage tone + fades (final pass)
//
// CAMERA MOTIVATION (enforced per shot, see shotlist.json)
//   0A Scale/awe · 0B Acceleration of history · 1A Witnessing ·
//   1B Deja vu/betrayal · 1C Geopolitical abstraction · 2A Cause->effect ·
//   2B Victim's eye · 2C Siege geometry · 2D Chaos on the water ·
//   3A God's-eye terror · 3B Stagnation · 3C Release · 4A Muffled horror ·
//   4B Aftermath · 5A Return to scale
// ============================================================================

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

import explosionVert from './shaders/explosion.vert?raw';
import explosionFrag from './shaders/explosion.frag?raw';
import vignetteFrag from './shaders/vignette.frag?raw';
import chromaticFrag from './shaders/chromatic.frag?raw';

import SHOTLIST from './shotlist.json';
// Vite does not parse .geojson as JSON — import raw and parse (file is
// generated, static, and deterministic).
import GEOJSON_RAW from './map_data/yemen_saudi.geojson?raw';
const GEOJSON = JSON.parse(GEOJSON_RAW);

export const FPS = SHOTLIST.fps;                       // 24
export const TOTAL_FRAMES = SHOTLIST.total_frames;     // 14400
export const DURATION_S = SHOTLIST.duration_ms / 1000; // 600
export const WIDTH = SHOTLIST.resolution.width;        // 1920
export const HEIGHT = SHOTLIST.resolution.height;      // 1080

// ---------------------------------------------------------------------------
// Seeded PRNG (mulberry32) + FNV-1a string seed. NO Math.random anywhere.
// ---------------------------------------------------------------------------
export function hashSeed(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function rngFrom(seedStr) { return mulberry32(hashSeed(seedStr)); }

// Seeded 1D Perlin noise (for handheld shake / boat bob). Pure function of x.
export function makeNoise1D(seedStr) {
  const rand = rngFrom(seedStr);
  const perm = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [perm[i], perm[j]] = [perm[j], perm[i]];
  }
  const p = new Uint8Array(512);
  for (let i = 0; i < 512; i++) p[i] = perm[i & 255];
  const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  const grad = (h, x) => ((h & 1) ? -x : x);
  return function (x) {
    const X = Math.floor(x) & 255;
    const xf = x - Math.floor(x);
    const u = fade(xf);
    return grad(p[X], xf) * (1 - u) + grad(p[X + 1], xf - 1) * u; // ~[-1, 1]
  };
}

// ---------------------------------------------------------------------------
// Easings (all pure functions of progress 0..1)
// ---------------------------------------------------------------------------
export const easeLinear = (x) => x;
export const easeInOutCubic = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
export const easeInOutQuad = (x) => (x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2);
export const easeInQuint = (x) => x * x * x * x * x;
export const easeInQuad = (x) => x * x;
export const clamp01 = (x) => Math.min(1, Math.max(0, x));
export const lerp = (a, b, t) => a + (b - a) * t;

// ---------------------------------------------------------------------------
// Color script (stages from shotlist.json) + locked palette
// ---------------------------------------------------------------------------
export const STAGES = SHOTLIST.color_script;
export const PALETTE = SHOTLIST.palette;
export const stageColor = (stage) => new THREE.Color(STAGES[`stage_${stage}`]);

// Flat material only: MeshBasicMaterial, toneMapped false. No PBR, no HDRI.
export function flat(color, extra = {}) {
  return new THREE.MeshBasicMaterial({ color, toneMapped: false, ...extra });
}

// Lens equiv (mm, full-frame) -> vertical FOV degrees.
export function fovForLens(mm) {
  if (!mm) return 40;
  return (2 * Math.atan(12 / mm) * 180) / Math.PI;
}

// ---------------------------------------------------------------------------
// Geography: equirectangular projection consistent with THREE.SphereGeometry
// UVs. Canvas x = (lon+180)/360 * W, canvas y = (90-lat)/180 * H.
// latLonToVec3 uses the exact SphereGeometry vertex formula, so the texture
// and 3D markers agree to sub-pixel precision.
// ---------------------------------------------------------------------------
export const SANA = { lat: 15.35, lon: 44.21 };
export const RIYADH = { lat: 24.71, lon: 46.68 };
export const HODEIDAH = { lat: 14.80, lon: 42.95 };

export function latLonToVec3(lat, lon, r = 1) {
  const theta = ((90 - lat) * Math.PI) / 180;
  const phi = ((lon + 180) * Math.PI) / 180;
  return new THREE.Vector3(
    -r * Math.cos(phi) * Math.sin(theta),
    r * Math.cos(theta),
    r * Math.sin(phi) * Math.sin(theta)
  );
}
// rotation.y that brings a lat/lon point to face +Z (camera at +Z).
export function faceRotationY(lat, lon) {
  const v = latLonToVec3(lat, lon, 1);
  return Math.atan2(v.z, v.x) - Math.PI / 2;
}

function countryFill(name) {
  if (name === 'Yemen') return PALETTE.yemen;
  if (name === 'Saudi Arabia') return PALETTE.saudi;
  return PALETTE.neighbors;
}

export function buildGlobeTexture(geojson, w = 2048, h = 1024) {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = PALETTE.ocean;
  ctx.fillRect(0, 0, w, h);
  const X = (lon) => ((lon + 180) / 360) * w;
  const Y = (lat) => ((90 - lat) / 180) * h;
  for (const feature of geojson.features) {
    const geom = feature.geometry;
    if (!geom) continue;
    const polys = geom.type === 'Polygon' ? [geom.coordinates] : geom.coordinates;
    ctx.beginPath();
    for (const poly of polys) {
      for (const ring of poly) {
        ring.forEach(([lon, lat], i) => {
          if (i === 0) ctx.moveTo(X(lon), Y(lat)); else ctx.lineTo(X(lon), Y(lat));
        });
        ctx.closePath();
      }
    }
    ctx.fillStyle = countryFill(feature.properties.name);
    ctx.fill('evenodd');
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function yemenCoastlinePoints(r = 1.012) {
  const ye = GEOJSON.features.find((f) => f.properties.name === 'Yemen');
  let best = null;
  for (const poly of ye.geometry.coordinates) {
    for (const ring of poly) {
      if (!best || ring.length > best.length) best = ring;
    }
  }
  return best.map(([lon, lat]) => latLonToVec3(lat, lon, r));
}

export function makeGlobe(withGlow) {
  const group = new THREE.Group();
  const tex = buildGlobeTexture(GEOJSON);
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(1, 128, 128),
    new THREE.MeshBasicMaterial({ map: tex, toneMapped: false })
  );
  group.add(mesh);
  let glow = null;
  if (withGlow) {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255,45,65,1)');
    grad.addColorStop(0.3, 'rgba(200,16,46,0.8)');
    grad.addColorStop(1, 'rgba(200,16,46,0)');
    g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
    const gt = new THREE.CanvasTexture(c);
    gt.colorSpace = THREE.SRGBColorSpace;
    glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: gt, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false
    }));
    glow.position.copy(latLonToVec3(SANA.lat, SANA.lon, 1.03));
    glow.scale.setScalar(0.12);
    group.add(glow);
  }
  return { group, mesh, glow };
}

// ---------------------------------------------------------------------------
// ExplosionSystem — Points + custom simplex-noise shader, 3-phase lifecycle.
// trigger(t0) arms it; update(t) is a pure function of (t - t0).
// ---------------------------------------------------------------------------
export class ExplosionSystem {
  constructor({ count = 500, smokeCount = 260, scale = 1, seed = 'explosion' } = {}) {
    const rand = rngFrom(seed);
    const makePoints = (n, kind, blending) => {
      const pos = new Float32Array(n * 3);
      const seeds = new Float32Array(n);
      const kinds = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        // Seeded unit-sphere direction (rejection-free: normalized cube).
        let x = rand() * 2 - 1, y = rand() * 2 - 1, z = rand() * 2 - 1;
        let len = Math.sqrt(x * x + y * y + z * z) || 1;
        x /= len; y /= len; z /= len;
        const r = Math.cbrt(rand()); // uniform in ball...
        const rc = r * r;            // ...then concentrated: dense core, sparse
        pos[i * 3] = x * rc; pos[i * 3 + 1] = y * rc; pos[i * 3 + 2] = z * rc; // outer sparks
        seeds[i] = rand();
        kinds[i] = kind;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
      geo.setAttribute('aKind', new THREE.BufferAttribute(kinds, 1));
      const mat = new THREE.ShaderMaterial({
        vertexShader: explosionVert,
        fragmentShader: explosionFrag,
        transparent: true,
        depthWrite: false,
        blending,
        uniforms: {
          uAge: { value: -1 },
          uScale: { value: scale },
          uPixelRatio: { value: 1 }
        }
      });
      const pts = new THREE.Points(geo, mat);
      pts.frustumCulled = false;
      return pts;
    };
    this.fire = makePoints(count, 0, THREE.AdditiveBlending);
    this.smoke = makePoints(smokeCount, 1, THREE.NormalBlending);
    this.group = new THREE.Group();
    this.group.add(this.fire, this.smoke);
    this.group.visible = false;
    this.startTime = -Infinity;
  }
  trigger(t) { this.startTime = t; }
  update(t) {
    const age = t - this.startTime;
    const on = age >= 0 && age <= 4.7;
    this.group.visible = on;
    if (on) {
      this.fire.material.uniforms.uAge.value = age;
      this.smoke.material.uniforms.uAge.value = age;
    }
  }
  isFlashing(t) {
    const age = t - this.startTime;
    return age >= 0 && age < 0.1; // bloom spikes ONLY here
  }
}

// ---------------------------------------------------------------------------
// Shared scene builders (flat geometry, seeded placement)
// ---------------------------------------------------------------------------
function groundPlane(w, d, color) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), flat(color));
  m.rotation.x = -Math.PI / 2;
  return m;
}

function buildingRow(scene, seedStr, count, area, palette) {
  const rand = rngFrom(seedStr);
  for (let i = 0; i < count; i++) {
    const w = 1.5 + rand() * 3;
    const h = 2 + rand() * 6;
    const d = 1.5 + rand() * 3;
    const x = (rand() * 2 - 1) * area;
    const z = (rand() * 2 - 1) * area;
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), flat(palette[Math.floor(rand() * palette.length)]));
    b.position.set(x, h / 2, z);
    scene.add(b);
  }
}

function crowd(scene, seedStr, count, radius, excludeCenter = 2.2) {
  const rand = rngFrom(seedStr);
  const geo = new THREE.CapsuleGeometry(0.09, 0.55, 2, 6);
  const inst = new THREE.InstancedMesh(geo, flat(PALETTE.civilians), count);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  let placed = 0, guard = 0;
  while (placed < count && guard++ < count * 40) {
    const a = rand() * Math.PI * 2;
    const r = excludeCenter + rand() * (radius - excludeCenter);
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    q.setFromAxisAngle(up, rand() * Math.PI * 2);
    m.compose(new THREE.Vector3(x, 0.42, z), q, new THREE.Vector3(1, 1, 1));
    inst.setMatrixAt(placed++, m);
  }
  inst.count = placed;
  inst.instanceMatrix.needsUpdate = true;
  scene.add(inst);
  return inst;
}

function flagTexture() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 42;
  const g = c.getContext('2d');
  g.fillStyle = '#C8102E'; g.fillRect(0, 0, 64, 14);
  g.fillStyle = '#FFFFFF'; g.fillRect(0, 14, 64, 14);
  g.fillStyle = '#000000'; g.fillRect(0, 28, 64, 14);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---------------------------------------------------------------------------
// Shot base class. Subclasses implement build() + update(t).
// update(t) receives ABSOLUTE film time in seconds.
// ---------------------------------------------------------------------------
class Shot {
  constructor(def) {
    this.def = def;
    this.id = def.id;
    this.start = def.start_ms / 1000;
    this.end = def.end_ms / 1000;
    this.stage = def.stage;
    this.scene = new THREE.Scene();
    this.camera = null;
    this.explosions = [];
    this.fadeOverride = null; // optional fn(t) -> fadeBlack 0..1
    this.build();
  }
  local(t) { return t - this.start; }
  build() {}
  update(t) {}
  updateExplosions(t) { for (const e of this.explosions) e.update(t); }
  isFlashing(t) { return this.explosions.some((e) => e.isFlashing(t)); }
}

// --- 0A: Space, static ultra-wide. Motivation: Scale / awe. ---------------
class Shot0A extends Shot {
  build() {
    this.scene.background = new THREE.Color('#000000');
    const { group, mesh, glow } = makeGlobe(true);
    this.globe = group; this.globeMesh = mesh; this.glow = glow;
    this.baseRotY = faceRotationY(SANA.lat, SANA.lon);
    this.scene.add(group);
    this.camera = new THREE.PerspectiveCamera(fovForLens(50), WIDTH / HEIGHT, 0.1, 100);
    this.camera.position.set(0, 0.4, 5);
    this.camera.lookAt(0, 0, 0);
  }
  update(t) {
    const lt = this.local(t);
    this.globe.rotation.y = this.baseRotY + t * 0.02; // slow rotation
    const dist = 5 - 0.15 * lt;                        // dolly 0.15 u/s
    this.camera.position.set(0, 0.4, dist);
    this.camera.lookAt(0, 0, 0);
    if (this.glow) this.glow.scale.setScalar(0.12 + 0.02 * Math.sin(t * 2.1));
  }
}

// --- 0B: Hyper-zoom. Motivation: Acceleration of history. ------------------
class Shot0B extends Shot {
  build() {
    this.scene.background = new THREE.Color('#000000');
    const { group } = makeGlobe(true);
    this.globe = group;
    this.baseRotY = faceRotationY(SANA.lat, SANA.lon);
    this.scene.add(group);
    this.camera = new THREE.PerspectiveCamera(fovForLens(14), WIDTH / HEIGHT, 0.05, 100);
    this.target = latLonToVec3(SANA.lat, SANA.lon, 1.0);
    this.startPos = new THREE.Vector3(0, 0.4, 2.75); // continuity with 0A end
  }
  update(t) {
    const lt = this.local(t);
    const dur = this.end - this.start;
    const k = easeInQuint(clamp01(lt / dur)); // exponential acceleration
    this.globe.rotation.y = this.baseRotY + t * 0.02;
    // Fly from startPos toward a point just above Sana'a.
    const endPos = this.target.clone().multiplyScalar(1.06);
    this.camera.position.lerpVectors(this.startPos, endPos, k);
    this.camera.lookAt(this.target);
  }
}

// --- 1A / 1B: Sana'a crowd. Motivation: Witnessing / Deja vu-betrayal. -----
// MATCH CUT: both shots share the SAME orbit curve, the SAME absolute-time
// orbit phase and the SAME absolute-time shake noise, so frame 1A-end
// (t -> 80s) and frame 1B-start (t = 80s) are pixel-identical except flags.
// The red figure stands BEHIND the 2.2m podium, occluded from the cut angle,
// so its absence in 1B does not break the match. Extra 1B crowd sits in the
// far quadrant, behind the building row, from the cut angle.
const ORBIT_POINTS = Array.from({ length: 8 }, (_, i) => {
  const a = (i / 8) * Math.PI * 2;
  return new THREE.Vector3(Math.cos(a) * 13, 1.7, Math.sin(a) * 13);
});
const ORBIT_CURVE = new THREE.CatmullRomCurve3(ORBIT_POINTS, true);
const ORBIT_PERIOD = 120; // seconds per revolution (slow counterclockwise)

// MATCH-CUT HOLD: the orbit + shake freeze for 3 frames around t=80 so
// frame 1919 (1A final) and frames 1920/1921 (1B first) share an identical
// camera transform. The 4-frame tableaux stillness is intentional — the
// thesis image holds before motion resumes.
const MATCH_T = 80;
const MATCH_HOLD = 0.045; // covers t = 79.9583, 80.0, 80.0417 (frames 1919-1921)
function frozenT(t) {
  return Math.abs(t - MATCH_T) < MATCH_HOLD ? MATCH_T : t;
}

class ShotCrowd extends Shot {
  build() {
    this.variant = this.def.variant; // '1A' | '1B'
    this.shake = makeNoise1D('handheld-1A-1B'); // shared seed: identical shake
    this.scene.background = stageColor(this.stage);
    this.scene.add(groundPlane(80, 80, '#C9B48A'));
    // Buildings as BACKDROP ring (r 18-34): keeps the orbit path (r=13) and
    // the plaza sightlines clear at every angle, including the cut angle.
    {
      const brand = rngFrom('sanaa-buildings');
      const greys = ['#8A8A8A', '#7A7A7A', '#9A9A9A', '#6E6E6E'];
      for (let i = 0; i < 30; i++) {
        const a = brand() * Math.PI * 2;
        const r = 18 + brand() * 16;
        const w = 2 + brand() * 4, h = 3 + brand() * 7, d = 2 + brand() * 4;
        const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), flat(greys[i % 4]));
        b.position.set(Math.cos(a) * r, h / 2, Math.sin(a) * r);
        b.rotation.y = brand() * Math.PI;
        this.scene.add(b);
      }
    }
    // Podium (2.2m tall stage) at plaza center.
    const podium = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.2, 1.6), flat('#5A5A5A'));
    podium.position.set(0, 1.1, 0);
    this.scene.add(podium);
    // Crowd: 800 identical instances in both variants (same seed).
    crowd(this.scene, 'sanaa-crowd', 800, 11);
    if (this.variant === '1B') {
      // 150 extra crowd members in the far quadrant (occluded at cut angle).
      const rand = rngFrom('sanaa-crowd-extra');
      const geo = new THREE.CapsuleGeometry(0.09, 0.55, 2, 6);
      const inst = new THREE.InstancedMesh(geo, flat(PALETTE.civilians), 150);
      const m = new THREE.Matrix4();
      const cutAngle = ((MATCH_T / ORBIT_PERIOD) % 1) * Math.PI * 2; // camera angle at t=80
      for (let i = 0; i < 150; i++) {
        // Tight cone directly behind the podium (opposite the cut angle):
        // every extra body is occluded by the 2.2m podium at the cut frames,
        // so 1B's larger crowd never breaks the pixel match.
        const a = cutAngle + Math.PI + (rand() - 0.5) * 0.1; // ±0.05 rad
        const r = 7 + rand() * 4;
        m.makeTranslation(Math.cos(a) * r, 0.42, Math.sin(a) * r);
        inst.setMatrixAt(i, m);
      }
      inst.instanceMatrix.needsUpdate = true;
      this.scene.add(inst);
      // Flags: small red/white/black rectangles on poles around the plaza.
      const tex = flagTexture();
      const frand = rngFrom('sanaa-flags');
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2 + frand() * 0.2;
        const r = 6.0; // inside the crowd ring, clear of the lens (camera r=13)
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 2.4, 5), flat('#333333'));
        pole.position.set(Math.cos(a) * r, 1.2, Math.sin(a) * r);
        const flag = new THREE.Mesh(
          new THREE.PlaneGeometry(0.7, 0.46),
          new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide, toneMapped: false })
        );
        flag.position.set(Math.cos(a) * r + 0.36, 2.1, Math.sin(a) * r);
        flag.rotation.y = -a + Math.PI / 2;
        this.scene.add(pole, flag);
      }
    } else {
      // 1A only: the red figure stands directly BEHIND the podium from the
      // cut angle (occluded by the 2.4×2.2×1.6m podium box), so its absence
      // in 1B does not break the pixel-identical match cut.
      const cutAngle = ((MATCH_T / ORBIT_PERIOD) % 1) * Math.PI * 2;
      const fig = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 1.1, 3, 8), flat(PALETTE.yemen));
      fig.position.set(Math.cos(cutAngle + Math.PI) * 1.1, 0.95, Math.sin(cutAngle + Math.PI) * 1.1);
      this.scene.add(fig);
    }
    this.camera = new THREE.PerspectiveCamera(fovForLens(28), WIDTH / HEIGHT, 0.1, 200);
    this.lookTarget = new THREE.Vector3(0, 1.3, 0);
  }
  update(t) {
    // ABSOLUTE time drives orbit phase + shake, frozen across the cut so
    // frame 1919 (1A end) and frame 1920 (1B start) are pixel-identical.
    const mt = frozenT(t);
    const u = ((mt / ORBIT_PERIOD) % 1 + 1) % 1;
    this.camera.position.copy(ORBIT_CURVE.getPointAt(u));
    this.camera.lookAt(this.lookTarget);
    const amp = THREE.MathUtils.degToRad(0.15);
    this.camera.rotation.z += this.shake(mt * 0.9) * amp;
    this.camera.rotation.x += this.shake(mt * 0.7 + 40) * amp * 0.6;
    this.camera.rotation.y += this.shake(mt * 0.8 + 80) * amp * 0.6;
  }
}

// --- 1C: Orbital ortho, shadow spreads. Motivation: Geopolitical abstraction.
class Shot1C extends Shot {
  build() {
    this.scene.background = new THREE.Color('#000000');
    const { group } = makeGlobe(false);
    this.globe = group;
    this.baseRotY = faceRotationY(19, 45);
    this.scene.add(group);
    // Black shadow: a disc ON the sphere surface, spreading north -> south
    // across YEMEN itself (Sana'a falls), held over land the whole way.
    // Lives at scene root (not under the rotating globe) so its outward
    // facing is computed in world space — no lookAt/parent-matrix traps.
    this.shadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.16, 40),
      new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.92, toneMapped: false, depthWrite: false })
    );
    this.shadow.visible = false;
    this.scene.add(this.shadow);
    const halfH = 1.35, halfW = halfH * (WIDTH / HEIGHT);
    this.camera = new THREE.OrthographicCamera(-halfW, halfW, halfH, -halfH, 0.1, 20);
    this.camera.position.set(0, 0, 5);
    this.camera.lookAt(0, 0, 0);
    this.spreadStart = 115; this.spreadEnd = 145; // 30s, easeInOutQuad
  }
  update(t) {
    this.globe.rotation.y = this.baseRotY + (t - this.start) * 0.008; // slow rotation
    const k = easeInOutQuad(clamp01((t - this.spreadStart) / (this.spreadEnd - this.spreadStart)));
    if (k > 0) {
      this.shadow.visible = true;
      const lat = lerp(26.5, 14, k); // north -> south, across Yemen's land
      const world = latLonToVec3(lat, SANA.lon, 1.012).applyQuaternion(this.globe.quaternion);
      this.shadow.position.copy(world);
      // Face outward: circle +Z along the radial direction (world space).
      this.shadow.quaternion.setFromUnitVectors(
        new THREE.Vector3(0, 0, 1),
        world.clone().normalize()
      );
      this.shadow.scale.setScalar(0.4 + k * 1.5);
    }
  }
}

// --- 2A: Beam Riyadh -> Sana'a. Motivation: Cause -> effect. ---------------
class Shot2A extends Shot {
  build() {
    this.scene.background = new THREE.Color('#000000');
    const { group } = makeGlobe(false);
    this.globe = group;
    this.baseRotY = faceRotationY(19, 45);
    this.scene.add(group);
    const from = latLonToVec3(RIYADH.lat, RIYADH.lon, 1.02);
    const to = latLonToVec3(SANA.lat, SANA.lon, 1.02);
    const mid = from.clone().add(to).multiplyScalar(0.5).normalize().multiplyScalar(1.8);
    this.beamCurve = new THREE.QuadraticBezierCurve3(from, mid, to);
    const beamGeo = new THREE.TubeGeometry(this.beamCurve, 80, 0.025, 8, false);
    this.beamIndexCount = beamGeo.index.count;
    // Animated UV stripes.
    const c = document.createElement('canvas');
    c.width = 64; c.height = 8;
    const g = c.getContext('2d');
    g.fillStyle = '#FF3B30'; g.fillRect(0, 0, 64, 8);
    g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, 10, 8);
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    this.beamTex = tex;
    this.beam = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
    this.beam.geometry.setDrawRange(0, 0);
    this.beam.visible = false;
    group.add(this.beam);
    this.tip = new THREE.Mesh(new THREE.SphereGeometry(0.008, 10, 10), flat('#FFFFFF'));
    this.tip.visible = false;
    group.add(this.tip);
    // Explosion 1 at Sana'a (largest in the film). Parented to the GLOBE so
    // its lat/lon placement is globe-local and rotates into view correctly.
    const exp = new ExplosionSystem({ count: 900, smokeCount: 420, scale: 0.17, seed: 'explosion-1' });
    exp.group.position.copy(latLonToVec3(SANA.lat, SANA.lon, 1.03));
    exp.trigger(177);
    group.add(exp.group);
    this.explosions.push(exp);
    this.camera = new THREE.PerspectiveCamera(fovForLens(35), WIDTH / HEIGHT, 0.1, 50);
    // Near-frontal: the elevated Riyadh->Sana'a arc reads as a parabola
    // crossing the peninsula face (cause -> effect), truest to geography.
    this.camera.position.set(0.15, 0.45, 3.35);
    this.center = new THREE.Vector3(0, 0, 0);
    this.lookTarget = new THREE.Vector3();
  }
  update(t) {
    this.globe.rotation.y = this.baseRotY;
    const k = clamp01((t - 165) / 12); // beam travel 165s -> 177s
    if (t >= 165 && t <= 177) {
      this.beam.visible = true;
      this.tip.visible = true;
      this.beam.geometry.setDrawRange(0, Math.floor(k * this.beamIndexCount));
      this.beamTex.offset.x = -t * 1.5; // animated UV flow
      const tipPos = this.beamCurve.getPoint(k);
      this.tip.position.copy(tipPos);
      // Camera follows the beam tip with a smooth lookAt lerp — the curve
      // lives in globe-local space, so convert to WORLD before aiming.
      const tipWorld = tipPos.clone().applyQuaternion(this.globe.quaternion);
      this.lookTarget.lerpVectors(this.center, tipWorld, easeInOutCubic(k));
    } else if (t > 177) {
      this.beam.visible = false;
      this.tip.visible = false;
      this.lookTarget.copy(
        latLonToVec3(SANA.lat, SANA.lon, 1.02).applyQuaternion(this.globe.quaternion)
      );
    } else {
      this.lookTarget.copy(this.center);
    }
    this.camera.lookAt(this.lookTarget);
    this.updateExplosions(t);
  }
}

// --- 2B: Street, Dutch 15 deg. Motivation: Victim's eye. -------------------
class Shot2B extends Shot {
  build() {
    this.scene.background = stageColor(this.stage);
    this.scene.add(groundPlane(60, 120, '#7A7A7A'));
    const rand = rngFrom('street-2B');
    for (let i = 0; i < 22; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const h = 4 + rand() * 7;
      const b = new THREE.Mesh(new THREE.BoxGeometry(4, h, 5), flat(['#8A8A8A', '#7A7A7A', '#9A9A9A'][i % 3]));
      b.position.set(side * 6, h / 2, -i * 4.5 + 10);
      this.scene.add(b);
    }
    // Wall of orange geometry at the street's end (cascades at 211.5s),
    // sweeping down the street and past the lens by ~229s — then the street
    // holds in dusty aftermath silence until the dolly up at the end.
    this.wall = new THREE.Mesh(new THREE.BoxGeometry(14, 10, 2), flat(PALETTE.explosion_fire));
    this.wall.position.set(0, 5, -45);
    this.wall.visible = false;
    this.scene.add(this.wall);
    // Lingering dust veil (flat, transparent, deterministic opacity curve).
    this.dust = new THREE.Mesh(
      new THREE.PlaneGeometry(40, 16),
      new THREE.MeshBasicMaterial({ color: '#6A625A', transparent: true, opacity: 0, depthWrite: false, toneMapped: false })
    );
    this.dust.position.set(0, 6, -18);
    this.scene.add(this.dust);
    const exp = new ExplosionSystem({ count: 700, smokeCount: 300, scale: 7, seed: 'explosion-2b' });
    exp.group.position.set(0, 3, -42);
    exp.trigger(211.5); // 1.5s of silence first (210.0 -> 211.5)
    this.scene.add(exp.group);
    this.explosions.push(exp);
    this.camera = new THREE.PerspectiveCamera(fovForLens(24), WIDTH / HEIGHT, 0.1, 200);
    this.camera.position.set(0, 1.2, 14);
    this.camera.lookAt(0, 2.5, -20);
    this.camera.rotateZ(THREE.MathUtils.degToRad(15)); // Dutch angle
  }
  update(t) {
    const lt = this.local(t);
    const age = t - 211.5;
    this.wall.visible = age > 0;
    if (age > 0) {
      // Cascade: the wall races down the street and past the lens (~229s).
      this.wall.position.z = -45 + age * 3.5;
      this.wall.scale.set(1 + clamp01(age / 1.2) * 0.6, 1 + clamp01(age / 1.2) * 0.4, 1);
    }
    // Dust: rises with the blast, hangs, slowly clears before the dolly up.
    const dustIn = clamp01((t - 214) / 8);
    const dustOut = clamp01((t - 240) / 14);
    this.dust.material.opacity = 0.34 * dustIn * (1 - 0.75 * dustOut);
    // Slow dolly up at the end (transition_out: slow-dolly-up).
    const up = clamp01((lt - 38) / 7);
    this.camera.position.y = 1.2 + up * 6;
    this.camera.lookAt(0, 2.5 + up * 4, -20);
    this.camera.rotateZ(THREE.MathUtils.degToRad(15));
    this.updateExplosions(t);
  }
}

// --- 2C: Blockade line + ships stop. Motivation: Siege geometry. -----------
class Shot2C extends Shot {
  build() {
    this.scene.background = new THREE.Color('#000000');
    const { group } = makeGlobe(false);
    this.globe = group;
    this.baseRotY = faceRotationY(19, 45);
    this.scene.add(group);
    // Red coastline line (traces the blockade) — lifted above the surface and
    // additively blended so it glows across the Red Sea.
    const pts = yemenCoastlinePoints(1.02);
    const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
    this.coast = new THREE.LineLoop(lineGeo, new THREE.LineBasicMaterial({
      color: '#FF453A', transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false
    }));
    group.add(this.coast);
    // Cargo ships along the Red Sea lane; they stop one by one.
    this.ships = [];
    const lane = [
      latLonToVec3(27.5, 35.2, 1.01), latLonToVec3(22, 38.5, 1.01),
      latLonToVec3(17, 41.5, 1.01), latLonToVec3(12.6, 43.3, 1.01)
    ];
    this.laneCurve = new THREE.CatmullRomCurve3(lane);
    const rand = rngFrom('ships-2C');
    for (let i = 0; i < 6; i++) {
      const ship = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.02, 0.015), flat('#9A9A9A'));
      group.add(ship);
      this.ships.push({
        mesh: ship,
        s0: 0.08 + i * 0.14 + rand() * 0.03,
        speed: 0.006 + rand() * 0.002,
        stopAt: 268 + i * 5.4 // last ship stops at 295s
      });
    }
    const halfH = 1.6, halfW = halfH * (WIDTH / HEIGHT);
    this.camera = new THREE.OrthographicCamera(-halfW, halfW, halfH, -halfH, 0.1, 20);
    this.camera.position.set(0, 0, 5);
    this.camera.lookAt(0, 0, 0);
  }
  update(t) {
    this.globe.rotation.y = this.baseRotY + (t - this.start) * 0.004;
    // Blockade line traces on 258s -> 268s, then glows.
    const trace = clamp01((t - 258) / 10);
    this.coast.material.opacity = trace * (0.75 + 0.25 * Math.sin(t * 2.0));
    for (const s of this.ships) {
      const moving = clamp01((t - 255) / Math.max(1, s.stopAt - 255));
      const pos = this.laneCurve.getPoint(s.s0 + moving * 0.12);
      s.mesh.position.copy(pos);
      s.mesh.lookAt(pos.clone().multiplyScalar(2));
    }
  }
}

// --- 2D: Sea-level collisions. Motivation: Chaos on the water. -------------
class Shot2D extends Shot {
  build() {
    this.scene.background = stageColor(this.stage);
    const water = groundPlane(300, 300, '#1A2E44');
    this.scene.add(water);
    const mkShip = (x) => {
      const g = new THREE.Group();
      const hull = new THREE.Mesh(new THREE.BoxGeometry(6, 1.2, 1.6), flat('#8A8A8A'));
      hull.position.y = 0.6;
      const tower = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.6, 1.2), flat('#6E6E6E'));
      tower.position.set(0.8, 2, 0);
      g.add(hull, tower);
      g.position.set(x, 0, 0);
      this.scene.add(g);
      return g;
    };
    this.shipA = mkShip(-30);
    this.shipB = mkShip(30);
    this.bob = makeNoise1D('boat-bob-2D');
    this.camera = new THREE.PerspectiveCamera(fovForLens(35), WIDTH / HEIGHT, 0.1, 400);
    this.explosions = [];
    for (const [at, seed] of [[320, 'collision-1'], [340, 'collision-2']]) {
      const exp = new ExplosionSystem({ count: 260, smokeCount: 120, scale: 2.2, seed });
      exp.group.position.set(0, 1.5, 0);
      exp.trigger(at);
      this.scene.add(exp.group);
      this.explosions.push(exp);
    }
  }
  update(t) {
    // Ships approach, collide at 320s, drift, collide again at 340s.
    const approach = (from, to, t0, t1) => {
      const k = clamp01((t - t0) / (t1 - t0));
      return lerp(from, to, easeInOutQuad(k));
    };
    if (t < 320) {
      this.shipA.position.x = approach(-30, -3.2, 300, 320);
      this.shipB.position.x = approach(30, 3.2, 300, 320);
    } else if (t < 340) {
      this.shipA.position.x = -3.2 - (t - 320) * 0.05;
      this.shipB.position.x = 3.2 + (t - 320) * 0.05;
      this.shipA.rotation.z = 0.06; this.shipB.rotation.z = -0.06;
    } else {
      this.shipA.position.x = -4.2 - (t - 340) * 0.03;
      this.shipB.position.x = 4.2 + (t - 340) * 0.03;
      this.shipA.rotation.z = 0.12; this.shipB.rotation.z = -0.12;
    }
    // Hand-on-boat bob (absolute-time Perlin).
    this.camera.position.set(0, 0.7 + this.bob(t * 0.6) * 0.18, 11);
    this.camera.lookAt(0, 1.2, 0);
    this.camera.rotation.z += this.bob(t * 0.5 + 30) * 0.02;
    this.updateExplosions(t);
  }
}

// --- 3A: Drone POV -> missile nose. Motivation: God's-eye terror. ----------
class Shot3A extends Shot {
  build() {
    this.scene.background = stageColor(this.stage);
    this.scene.add(groundPlane(500, 500, '#E8D5B0'));
    // Industrial facility (Abqaiq): tanks + blocks at (0,0,-70).
    const rand = rngFrom('facility-3A');
    for (let i = 0; i < 8; i++) {
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 3, 12), flat('#9A9A9A'));
      tank.position.set(-14 + i * 4, 1.5, -70 + (rand() - 0.5) * 6);
      this.scene.add(tank);
    }
    for (let i = 0; i < 6; i++) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(4, 3 + rand() * 3, 4), flat('#7A7A7A'));
      b.position.set(-10 + rand() * 20, 2, -78 + rand() * 10);
      this.scene.add(b);
    }
    // White flight-path line.
    const pathGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0.2, 90), new THREE.Vector3(0, 0.2, 20),
      new THREE.Vector3(0, 0.2, -40), new THREE.Vector3(0, 0.2, -68)
    ]);
    this.scene.add(new THREE.Line(pathGeo, new THREE.LineBasicMaterial({ color: '#FFFFFF', toneMapped: false })));
    // Drone silhouette (visible at frame bottom during cruise).
    this.drone = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.3, 1.6), flat('#3A3A3A'));
    this.drone.add(body);
    for (const [x, z] of [[-1.4, -1.4], [1.4, -1.4], [-1.4, 1.4], [1.4, 1.4]]) {
      const rotor = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.08, 0.9), flat('#3A3A3A'));
      rotor.position.set(x, 0.1, z);
      this.drone.add(rotor);
    }
    this.scene.add(this.drone);
    const exp = new ExplosionSystem({ count: 800, smokeCount: 380, scale: 7, seed: 'explosion-3' });
    exp.group.position.set(0, 2, -70);
    exp.trigger(408);
    this.scene.add(exp.group);
    this.explosions.push(exp);
    this.camera = new THREE.PerspectiveCamera(fovForLens(14), WIDTH / HEIGHT, 0.1, 600);
    this.facility = new THREE.Vector3(0, 2, -70);
    this.cruiseStart = new THREE.Vector3(0, 120, 95);
  }
  update(t) {
    if (t < 400) {
      // Cruise: straight down (90 deg), moving forward over the desert.
      const k = clamp01((t - 360) / 40);
      this.camera.position.set(0, 120, lerp(95, 30, easeInOutCubic(k)));
      this.camera.lookAt(this.camera.position.x, 0, this.camera.position.z - 1);
      this.drone.visible = true;
      this.drone.position.set(this.camera.position.x, this.camera.position.y - 6, this.camera.position.z + 3);
    } else if (t < 408) {
      // Missile nose: 8 seconds of accelerating fall.
      const k = easeInQuad(clamp01((t - 400) / 8));
      const from = new THREE.Vector3(0, 120, 30);
      this.camera.position.lerpVectors(from, this.facility.clone().add(new THREE.Vector3(0, 6, 4)), k);
      this.camera.lookAt(this.facility);
      this.drone.visible = false;
    } else {
      this.camera.position.copy(this.facility).add(new THREE.Vector3(0, 14, 16));
      this.camera.lookAt(this.facility);
    }
    this.updateExplosions(t);
  }
}

// --- 3B: Trench, static tripod. Motivation: Stagnation. --------------------
class Shot3B extends Shot {
  build() {
    this.scene.background = stageColor(this.stage);
    this.scene.add(groundPlane(80, 40, '#6E6250'));
    const rand = rngFrom('trench-3B');
    for (let i = 0; i < 30; i++) {
      const bag = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.5, 0.8), flat('#8A7A5C'));
      bag.position.set(-14 + i * 0.95, 0.25, -2 + (rand() - 0.5) * 0.4);
      this.scene.add(bag);
    }
    // The single grey figure (crawls 2m at 430s -> 434s).
    this.figure = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.9, 3, 8), flat('#B0B0B0'));
    this.figure.rotation.z = Math.PI / 2;
    this.figure.position.set(-1, 0.2, 0);
    this.scene.add(this.figure);
    this.camera = new THREE.PerspectiveCamera(fovForLens(50), WIDTH / HEIGHT, 0.1, 100);
    this.camera.position.set(0, 1.2, 6);
    this.camera.lookAt(0, 0.4, 0);
  }
  update(t) {
    // Nothing moves for 10s. Then the crawl. Then stillness. (Anti-action.)
    const k = easeInOutCubic(clamp01((t - 430) / 4));
    this.figure.position.x = -1 + k * 2;
  }
}

// --- 3C: Dolly up 2m -> 500m. Motivation: Release. -------------------------
class Shot3C extends Shot {
  build() {
    this.scene.background = stageColor(this.stage);
    // Low-poly terrain with vertex colors by height (flat, no lighting rig).
    const geo = new THREE.PlaneGeometry(600, 600, 40, 40);
    geo.rotateX(-Math.PI / 2);
    const rand = rngFrom('terrain-3C');
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const sand = new THREE.Color('#E8D5B0');
    const grey = new THREE.Color('#8A8A8A');
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      const h = Math.max(0, 6 * Math.sin(x * 0.02) * Math.cos(z * 0.017) + rand() * 1.5 - 0.5);
      pos.setY(i, h);
      const c = sand.clone().lerp(grey, clamp01(h / 7));
      colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const terrain = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }));
    this.scene.add(terrain);
    buildingRow(this.scene, 'city-3C', 40, 60, ['#9A9A9A', '#8A8A8A', '#7A7A7A']);
    this.camera = new THREE.PerspectiveCamera(fovForLens(35), WIDTH / HEIGHT, 0.1, 2000);
  }
  update(t) {
    const k = easeInOutCubic(clamp01(this.local(t) / (this.end - this.start)));
    const alt = lerp(2, 500, k); // 2m -> 500m
    this.camera.position.set(0, alt, 30 - k * 20);
    this.camera.lookAt(0, 0, -10);
  }
}

// --- 4A: Underwater, looking up. Motivation: Muffled horror. ---------------
class Shot4A extends Shot {
  build() {
    this.scene.background = new THREE.Color('#06283D');
    // Water surface (seen from below).
    this.surface = new THREE.Mesh(
      new THREE.PlaneGeometry(300, 300, 24, 24),
      new THREE.MeshBasicMaterial({ color: '#8EC4E2', transparent: true, opacity: 0.45, side: THREE.DoubleSide, toneMapped: false })
    );
    this.surface.rotation.x = Math.PI / 2;
    this.surface.position.y = 0;
    this.scene.add(this.surface);
    // Ship silhouettes above the surface.
    this.ships = [];
    const rand = rngFrom('ships-4A');
    for (let i = 0; i < 4; i++) {
      const ship = new THREE.Mesh(new THREE.BoxGeometry(10, 2, 3), flat('#0A1628'));
      ship.position.set(-30 + i * 18 + rand() * 6, 1.5, -20 + rand() * 30);
      this.scene.add(ship);
      this.ships.push(ship);
    }
    const exp = new ExplosionSystem({ count: 650, smokeCount: 300, scale: 6, seed: 'explosion-4a' });
    exp.group.position.set(0, 0.5, -8);
    exp.trigger(530);
    this.scene.add(exp.group);
    this.explosions.push(exp);
    // Refraction flash plane at the surface.
    this.flash = new THREE.Mesh(
      new THREE.CircleGeometry(6, 24),
      new THREE.MeshBasicMaterial({ color: '#FFFFFF', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })
    );
    this.flash.rotation.x = Math.PI / 2;
    this.flash.position.set(0, 0.1, -8);
    this.scene.add(this.flash);
    this.drift = makeNoise1D('underwater-4A');
    this.camera = new THREE.PerspectiveCamera(fovForLens(28), WIDTH / HEIGHT, 0.1, 400);
    this.camera.position.set(0, -3, 6);
    this.camera.lookAt(0, 4, -8);
  }
  update(t) {
    // Camera stays submerged, gentle drift.
    this.camera.position.x = this.drift(t * 0.3) * 1.2;
    this.camera.position.y = -3 + this.drift(t * 0.25 + 20) * 0.4;
    this.camera.lookAt(0, 4, -8);
    // Ships drift slowly above.
    this.ships.forEach((s, i) => { s.position.x += 0; s.position.z = s.position.z; });
    // Refraction flash at impact (530s): distorted bright burst at surface.
    const age = t - 530;
    if (age >= 0 && age <= 1.2) {
      this.flash.material.opacity = 0.85 * (1 - age / 1.2);
      this.flash.scale.setScalar(1 + age * 2.2);
    } else {
      this.flash.material.opacity = 0;
    }
    this.updateExplosions(t);
  }
}

// --- 4B: Destroyed city, black figure. Motivation: Aftermath. --------------
class Shot4B extends Shot {
  build() {
    this.scene.background = stageColor(this.stage);
    this.scene.add(groundPlane(120, 120, '#4A4A4A'));
    const rand = rngFrom('ruins-4B');
    for (let i = 0; i < 34; i++) {
      const h = 1.5 + rand() * 7;
      const b = new THREE.Mesh(new THREE.BoxGeometry(3 + rand() * 3, h, 3 + rand() * 3), flat(['#5A5A5A', '#4A4A4A', '#6A6A6A'][i % 3]));
      const a = rand() * Math.PI * 2;
      const r = 7 + rand() * 30;
      b.position.set(Math.cos(a) * r, h / 2 - rand() * 0.8, Math.sin(a) * r);
      b.rotation.set((rand() - 0.5) * 0.5, rand() * Math.PI, (rand() - 0.5) * 0.5); // broken tilt
      this.scene.add(b);
    }
    // The black figure #0A0A0A, alone in center frame.
    this.figure = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 1.15, 3, 8), flat(PALETTE.black_figure));
    this.figure.position.set(0, 0.75, 0); // capsule bottom exactly on the ground
    this.scene.add(this.figure);
    // Wind particles: deterministic drift, x = (x0 + t*speed) mod range.
    const n = 300;
    const pos = new Float32Array(n * 3);
    const seeds = new Float32Array(n);
    const wrand = rngFrom('wind-4B');
    for (let i = 0; i < n; i++) {
      pos[i * 3] = (wrand() * 2 - 1) * 20;
      pos[i * 3 + 1] = wrand() * 5;
      pos[i * 3 + 2] = (wrand() * 2 - 1) * 20;
      seeds[i] = wrand();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
    this.wind = new THREE.Points(geo, new THREE.PointsMaterial({
      color: '#B0B0B0', size: 0.06, transparent: true, opacity: 0.5, toneMapped: false
    }));
    this.wind.frustumCulled = false;
    this.scene.add(this.wind);
    this.camera = new THREE.PerspectiveCamera(fovForLens(35), WIDTH / HEIGHT, 0.1, 300);
    this.camera.position.set(0, 1.6, 8);
    this.camera.lookAt(0, 1.1, 0);
  }
  update(t) {
    const pos = this.wind.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const seed = this.wind.geometry.attributes.aSeed.getX(i);
      const speed = 1.5 + seed * 2.5;
      pos.setX(i, (((pos.getX(i) + speed / FPS) + 20) % 40) - 20);
    }
    pos.needsUpdate = true;
  }
}

// --- 5A: Bookend. Motivation: Return to scale. ------------------------------
// Identical Earth to 0A (same globe builder, same camera path shape),
// but Yemen is dark. Composite: city pull-back (580-587.5s) -> black dip ->
// globe dolly-in (587.5-595s), reading as one exponential pull-back.
class Shot5A extends Shot {
  build() {
    this.scene.background = new THREE.Color('#000000');
    // City part (continuity with 4B).
    this.city = new THREE.Group();
    const ground = groundPlane(120, 120, '#4A4A4A');
    this.city.add(ground);
    const rand = rngFrom('ruins-4B');
    for (let i = 0; i < 34; i++) {
      const h = 1.5 + rand() * 7;
      const b = new THREE.Mesh(new THREE.BoxGeometry(3 + rand() * 3, h, 3 + rand() * 3), flat(['#5A5A5A', '#4A4A4A', '#6A6A6A'][i % 3]));
      const a = rand() * Math.PI * 2;
      const r = 7 + rand() * 30;
      b.position.set(Math.cos(a) * r, h / 2 - rand() * 0.8, Math.sin(a) * r);
      b.rotation.set((rand() - 0.5) * 0.5, rand() * Math.PI, (rand() - 0.5) * 0.5);
      this.city.add(b);
    }
    const fig = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 1.15, 3, 8), flat(PALETTE.black_figure));
    fig.position.set(0, 0.75, 0); // capsule bottom exactly on the ground (bookend match)
    this.city.add(fig);
    this.scene.add(this.city);
    // Globe part (the exact Earth from 0A, Yemen dark).
    const { group } = makeGlobe(false);
    this.globe = group;
    this.baseRotY = faceRotationY(SANA.lat, SANA.lon);
    this.globe.visible = false;
    this.scene.add(group);
    this.camera = new THREE.PerspectiveCamera(fovForLens(50), WIDTH / HEIGHT, 0.1, 100);
    this.fadeOverride = (t) => {
      // Black dip at the composite join (587.0 -> 588.0).
      if (t < 587) return 0;
      if (t < 587.5) return (t - 587) / 0.5;
      if (t < 588) return 1 - (t - 587.5) / 0.5;
      return 0;
    };
  }
  update(t) {
    const lt = this.local(t);
    if (lt < 7.5) {
      // City: exponential pull-back from the black figure (8 -> ~80 units).
      this.city.visible = true;
      this.globe.visible = false;
      const dist = 8 * Math.exp(0.307 * lt);
      this.camera.position.set(0, 1.6 + lt * 0.8, dist);
      this.camera.lookAt(0, 1.1, 0);
    } else {
      // Globe: dolly in from region scale to EXACTLY the 0A opening framing
      // (26 -> 5 units), so the bookend closes on the same image that opened.
      this.city.visible = false;
      this.globe.visible = true;
      const k = lt - 7.5;
      const dist = 26 * Math.exp(-0.221 * k);
      // Rotation phased to 0A: at the composite join the globe faces camera
      // exactly as at t=7.5 in 0A, then keeps rotating (t-580 mirrors 0A's t).
      this.globe.rotation.y = this.baseRotY + (t - 580) * 0.02;
      this.camera.position.set(0, 0.4, dist);
      this.camera.lookAt(0, 0, 0);
    }
  }
}

// --- 5B: Pure black. Motivation: Silence, held. -----------------------------
class Shot5B extends Shot {
  build() {
    this.scene.background = new THREE.Color('#000000');
    this.camera = new THREE.PerspectiveCamera(40, WIDTH / HEIGHT, 0.1, 10);
  }
  update(t) { /* nothing. black. */ }
}

// ---------------------------------------------------------------------------
// Shot factory (order = shotlist order)
// ---------------------------------------------------------------------------
function makeShot(def) {
  switch (def.id) {
    case '0A': return new Shot0A(def);
    case '0B': return new Shot0B(def);
    case '1A': def.variant = '1A'; return new ShotCrowd(def);
    case '1B': def.variant = '1B'; return new ShotCrowd(def);
    case '1C': return new Shot1C(def);
    case '2A': return new Shot2A(def);
    case '2B': return new Shot2B(def);
    case '2C': return new Shot2C(def);
    case '2D': return new Shot2D(def);
    case '3A': return new Shot3A(def);
    case '3B': return new Shot3B(def);
    case '3C': return new Shot3C(def);
    case '4A': return new Shot4A(def);
    case '4B': return new Shot4B(def);
    case '5A': return new Shot5A(def);
    case '5B': return new Shot5B(def);
    default: throw new Error(`Unknown shot ${def.id}`);
  }
}

// ---------------------------------------------------------------------------
// Timeline — render(frameIndex) advances the active shot by frameIndex/24.
// ---------------------------------------------------------------------------
export class Timeline {
  constructor() {
    this.shots = SHOTLIST.shots.map(makeShot);
    this.byId = Object.fromEntries(this.shots.map((s) => [s.id, s]));
    // White-flash frame sets (from shotlist events).
    this.whiteFlashFrames = new Set();
    for (const def of SHOTLIST.shots) {
      for (const ev of def.events || []) {
        if (ev.type === 'white_flash') for (const f of ev.frames) this.whiteFlashFrames.add(f);
      }
    }
    // Chromatic-aberration window: exactly 4 frames at the 2A impact.
    this.chromaticFrames = new Set([4248, 4249, 4250, 4251]);
  }
  shotAt(t) {
    for (const s of this.shots) if (t >= s.start && t < s.end) return s;
    return this.shots[this.shots.length - 1];
  }
  // Fade-to-black amount for a shot's transition_out (0..1).
  fadeFor(shot, t) {
    if (shot.fadeOverride) return shot.fadeOverride(t);
    const tr = shot.def.transition_out;
    if (tr === 'fade-black-1.0s') return clamp01((t - (shot.end - 1.0)) / 1.0);
    if (tr === 'fade-black-0.5s') return clamp01((t - (shot.end - 0.5)) / 0.5);
    if (shot.id === '5B') return 1;
    if (shot.id === '5A') return clamp01((t - (shot.end - 0.4)) / 0.4); // cut to black
    return 0;
  }
}

// ---------------------------------------------------------------------------
// Film renderer: WebGL2, composer with the only allowed post stack.
// ---------------------------------------------------------------------------
export class Film {
  constructor(canvas) {
    this.renderer = new THREE.WebGLRenderer({
      canvas, antialias: true, powerPreference: 'high-performance',
      preserveDrawingBuffer: true // enables pixel readback for validate.mjs
    });
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(WIDTH, HEIGHT, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping; // toneMapped:false everywhere
    this.composer = new EffectComposer(this.renderer);
    this.composer.setPixelRatio(1);
    this.composer.setSize(WIDTH, HEIGHT);
    this.renderPass = new RenderPass(new THREE.Scene(), new THREE.PerspectiveCamera());
    this.bloom = new UnrealBloomPass(new THREE.Vector2(WIDTH, HEIGHT), 0.35, 0.6, 0.85);
    this.chromatic = new ShaderPass({
      uniforms: { tDiffuse: { value: null }, uAmount: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: chromaticFrag
    });
    this.vignette = new ShaderPass({
      uniforms: {
        tDiffuse: { value: null },
        uVignette: { value: 0.28 },
        uToneColor: { value: new THREE.Color(1, 1, 1) },
        uToneStrength: { value: 0.12 },
        uFadeBlack: { value: 0 },
        uWhiteFlash: { value: 0 }
      },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: vignetteFrag
    });
    this.composer.addPass(this.renderPass);
    this.composer.addPass(this.bloom);
    this.composer.addPass(this.chromatic);
    this.composer.addPass(this.vignette);
    this.timeline = new Timeline();
    this.currentShot = null;
  }
  render(frameIndex) {
    const t = frameIndex / FPS;
    const shot = this.timeline.shotAt(t);
    shot.update(t);
    this.renderPass.scene = shot.scene;
    this.renderPass.camera = shot.camera;
    // ColorStage tone for this shot.
    const tone = stageColor(shot.stage);
    this.vignette.uniforms.uToneColor.value.setRGB(tone.r, tone.g, tone.b);
    // Transitions.
    this.vignette.uniforms.uFadeBlack.value = this.timeline.fadeFor(shot, t);
    this.vignette.uniforms.uWhiteFlash.value = this.timeline.whiteFlashFrames.has(frameIndex) ? 1 : 0;
    // Bloom spikes MAX only on the 2A impact window (the 4 chromatic frames):
    // brief — "Bloom max, chromatic aberration 0.002 for exactly 4 frames".
    this.bloom.strength = this.timeline.chromaticFrames.has(frameIndex) ? 1.4 : 0.35;
    // Chromatic aberration: 0.002 for exactly 4 frames (2A impact).
    this.chromatic.uniforms.uAmount.value = this.timeline.chromaticFrames.has(frameIndex) ? 0.002 : 0;
    this.composer.render();
    this.currentShot = shot;
    return shot;
  }
}

// ---------------------------------------------------------------------------
// Browser mount: preview UI + ?render=1 hooks for Playwright (render.mjs).
// ---------------------------------------------------------------------------
const params = new URLSearchParams(location.search);
const RENDER_MODE = params.get('render') === '1';

function mount() {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH; canvas.height = HEIGHT;
  canvas.style.cssText = 'width:100%;height:100%;object-fit:contain;background:#000;display:block';
  const film = new Film(canvas);
  window.__film = film;
  // Debug hooks for film/validate.mjs (pixel + projection checks).
  window.__debug = {
    geojson: GEOJSON,
    width: WIDTH,
    height: HEIGHT,
    fps: FPS,
    totalFrames: TOTAL_FRAMES,
    latLonToVec3,
    projectLatLon(lat, lon) {
      const shot = film.currentShot;
      if (!shot) return null;
      const v = latLonToVec3(lat, lon, 1);
      if (shot.globe) shot.globe.updateMatrixWorld(true);
      const world = shot.globe ? shot.globe.localToWorld(v.clone()) : v.clone();
      const p = world.project(shot.camera);
      return [(p.x * 0.5 + 0.5) * WIDTH, (0.5 - p.y * 0.5) * HEIGHT];
    },
    frameShot(frame) {
      const t = frame / FPS;
      return film.timeline.shotAt(t).id;
    }
  };

  if (RENDER_MODE) {
    document.body.style.cssText = 'margin:0;background:#000';
    document.body.appendChild(canvas);
    window.__renderFrame = (f) => film.render(f);
    window.__filmReady = Promise.resolve();
    return;
  }

  // ---- Preview UI ----
  document.body.style.cssText = 'margin:0;background:#0A0A0A;color:#E8D5B0;font-family:system-ui,sans-serif';
  const wrap = document.createElement('div');
  wrap.style.cssText = 'display:flex;flex-direction:column;height:100vh';
  const stage = document.createElement('div');
  stage.style.cssText = 'flex:1;min-height:0;display:flex;align-items:center;justify-content:center;background:#000';
  stage.appendChild(canvas);
  const bar = document.createElement('div');
  bar.style.cssText = 'display:flex;gap:10px;align-items:center;padding:10px 14px;background:#111;border-top:1px solid #333;flex-wrap:wrap';
  const btn = document.createElement('button');
  btn.textContent = '▶ Play';
  const scrub = document.createElement('input');
  scrub.type = 'range'; scrub.min = '0'; scrub.max = String(TOTAL_FRAMES - 1); scrub.value = '0';
  scrub.style.cssText = 'flex:1;min-width:200px';
  const label = document.createElement('span');
  label.style.cssText = 'font-variant-numeric:tabular-nums;min-width:230px';
  const shotBtns = document.createElement('div');
  shotBtns.style.cssText = 'display:flex;gap:4px;flex-wrap:wrap;padding:8px 14px;background:#0d0d0d';
  for (const def of SHOTLIST.shots) {
    const b = document.createElement('button');
    b.textContent = def.id;
    b.title = `${def.motivation} — ${def.action}`;
    b.style.cssText = 'background:#222;color:#E8D5B0;border:1px solid #444;padding:3px 8px;cursor:pointer';
    b.onclick = () => { frame = Math.floor(def.start_ms / 1000 * FPS); renderOnce(); };
    shotBtns.appendChild(b);
  }
  const sndBtn = document.createElement('button');
  sndBtn.textContent = '🔇 Sound off';
  bar.append(btn, scrub, label, sndBtn);
  wrap.append(stage, shotBtns, bar);
  document.body.appendChild(wrap);

  let frame = 0, playing = false, lastTs = null, soundOn = false;
  let audioCtx = null, noiseBuf = null;
  const cues = SHOTLIST.audio_cues;

  function ensureAudio() {
    if (audioCtx) return;
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    noiseBuf = audioCtx.createBuffer(1, audioCtx.sampleRate * 2, audioCtx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    const r = rngFrom('audio-noise');
    for (let i = 0; i < d.length; i++) d[i] = r() * 2 - 1;
  }
  function noiseSrc(when, dur, { type = 'bandpass', f0 = 400, f1 = null, gain = 0.2, q = 1 } = {}) {
    const src = audioCtx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
    const flt = audioCtx.createBiquadFilter(); flt.type = type; flt.Q.value = q;
    flt.frequency.setValueAtTime(f0, when);
    if (f1) flt.frequency.exponentialRampToValueAtTime(f1, when + dur);
    const g = audioCtx.createGain();
    g.gain.setValueAtTime(0, when);
    g.gain.linearRampToValueAtTime(gain, when + 0.05);
    g.gain.exponentialRampToValueAtTime(0.001, when + dur);
    src.connect(flt).connect(g).connect(audioCtx.destination);
    src.start(when); src.stop(when + dur + 0.1);
  }
  function tone(when, dur, freq, { type = 'sine', gain = 0.2, f1 = null } = {}) {
    const o = audioCtx.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(freq, when);
    if (f1) o.frequency.exponentialRampToValueAtTime(f1, when + dur);
    const g = audioCtx.createGain();
    g.gain.setValueAtTime(0, when);
    g.gain.linearRampToValueAtTime(gain, when + 0.03);
    g.gain.exponentialRampToValueAtTime(0.001, when + dur);
    o.connect(g).connect(audioCtx.destination);
    o.start(when); o.stop(when + dur + 0.1);
  }
  const PIANO = [55.0, 65.41, 73.42, 49.0];
  function playCue(cue, when) {
    const dur = Math.max(0.1, (cue.end_ms - cue.start_ms) / 1000);
    switch (cue.type) {
      case 'silence': break;
      case 'sub_bass_riser': tone(when, dur, 20, { gain: 0.35, f1: 60 }); break;
      case 'crowd_murmur': case 'crowd_murmur_denser':
        noiseSrc(when, dur, { f0: 200, f1: 800, gain: 0.12, q: 0.6 }); break;
      case 'piano_note': {
        const f = PIANO[(cue.note || 1) - 1] || 55;
        tone(when, 4, f, { gain: 0.3 }); tone(when, 4, f * 2, { gain: 0.1 }); break;
      }
      case 'explosion_boom': case 'explosion_impact':
        tone(when, 2.5, 32, { gain: 0.5 }); noiseSrc(when, 2, { type: 'lowpass', f0: 400, gain: 0.4 }); break;
      case 'muffled_boom':
        tone(when, 3, 40, { gain: 0.4 }); noiseSrc(when, 2.5, { type: 'lowpass', f0: 200, gain: 0.25 }); break;
      case 'distant_low_hum': tone(when, dur, 50, { gain: 0.06 }); break;
      case 'water_lapping': noiseSrc(when, dur, { f0: 300, f1: 900, gain: 0.08, q: 2 }); break;
      case 'impact': tone(when, 0.5, 220, { type: 'square', gain: 0.15 }); noiseSrc(when, 0.4, { f0: 800, gain: 0.2 }); break;
      case 'drone_hum': tone(when, dur, 180, { gain: 0.08 }); break;
      case 'missile_whoosh': noiseSrc(when, dur, { f0: 400, f1: 2400, gain: 0.25, q: 3 }); break;
      case 'distant_crack': noiseSrc(when, 0.15, { type: 'lowpass', f0: 500, gain: 0.3 }); break;
      case 'wind': case 'wind_fade': case 'underwater_ambience':
        noiseSrc(when, dur, { f0: 400, f1: 1200, gain: 0.07, q: 1.5 }); break;
      case 'string_swell': tone(when, dur, 55, { type: 'sawtooth', gain: 0.05 }); break;
      case 'resonant_hum_fade': tone(when, dur, 49, { gain: 0.2 }); break;
    }
  }
  function scheduleFrom(frameIdx) {
    if (!soundOn) return;
    ensureAudio();
    const t0 = frameIdx / FPS;
    const when0 = audioCtx.currentTime + 0.05;
    for (const cue of cues) {
      const cs = cue.start_ms / 1000;
      if (cs >= t0 - 0.01) playCue(cue, when0 + (cs - t0));
    }
  }
  sndBtn.onclick = () => {
    soundOn = !soundOn;
    sndBtn.textContent = soundOn ? '🔊 Sound on' : '🔇 Sound off';
    if (soundOn) scheduleFrom(frame);
  };

  function renderOnce() {
    const shot = film.render(frame);
    const t = frame / FPS;
    const mm = String(Math.floor(t / 60)).padStart(2, '0');
    const ss = String(Math.floor(t % 60)).padStart(2, '0');
    label.textContent = `Shot ${shot.id} · ${mm}:${ss} · frame ${frame + 1}/${TOTAL_FRAMES}`;
    scrub.value = String(frame);
  }
  function loop(ts) {
    if (!playing) return;
    if (lastTs === null) lastTs = ts;
    const dt = (ts - lastTs) / 1000;
    lastTs = ts;
    frame = Math.min(TOTAL_FRAMES - 1, frame + Math.round(dt * FPS));
    renderOnce();
    if (frame < TOTAL_FRAMES - 1) requestAnimationFrame(loop);
    else { playing = false; btn.textContent = '▶ Play'; }
  }
  btn.onclick = () => {
    playing = !playing;
    btn.textContent = playing ? '⏸ Pause' : '▶ Play';
    if (playing) {
      lastTs = null;
      if (soundOn) scheduleFrom(frame);
      requestAnimationFrame(loop);
    }
  };
  scrub.oninput = () => { frame = Number(scrub.value); renderOnce(); };
  renderOnce();
  window.__filmReady = Promise.resolve();
  window.__renderFrame = (f) => film.render(f);
}

if (typeof document !== 'undefined') mount();
