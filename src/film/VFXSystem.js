import * as THREE from 'three';
import { rng, SEED, clamp } from './config.js';
import { EXPLOSIONS, SHOTS } from './TimelineController.js';

// ── Deterministic VFX ──────────────────────────────────────────────────────
// All particles are closed-form functions of (event, particle id, frame):
// fixed seed → identical frames on re-render, no state accumulation,
// bounded pre-allocated buffers (memory-safe for 7,200-frame renders).
const PER = 110;
// Soft radial sprite so particles read as smoke/fire, never as hard squares.
function softTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 31);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.55, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c); return tex;
}
const SPRITE = typeof document !== 'undefined' ? softTexture() : null;
function makePoints(n, size, color, additive, opacity) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  const mat = new THREE.PointsMaterial({ size, color, map: SPRITE, alphaMap: SPRITE, transparent: true, opacity, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, sizeAttenuation: true });
  const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; return pts;
}
export function buildVFX(scene) {
  const fire = makePoints(EXPLOSIONS.length * PER, 3.4, 0xffa845, true, .95);
  const smoke = makePoints(EXPLOSIONS.length * PER, 5.5, 0x8d8d90, false, .3);
  const sparks = makePoints(EXPLOSIONS.length * PER, 1.5, 0xffe9a8, true, 1);
  scene.add(fire, smoke, sparks);
  const particleSeed = [];
  { const r = rng(SEED + 777); for (let i = 0; i < EXPLOSIONS.length * PER; i++) particleSeed.push([r() * Math.PI * 2, r(), r(), r()]); }
  // Tracers + muzzle flashes.
  const tracerGeo = new THREE.BufferGeometry();
  tracerGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(64 * 6), 3));
  const tracers = new THREE.LineSegments(tracerGeo, new THREE.LineBasicMaterial({ color: 0xffd9a0, transparent: true, opacity: .9 }));
  tracers.frustumCulled = false; scene.add(tracers);
  const muzzle = makePoints(24, 4.2, 0xfff0b8, true, 1); scene.add(muzzle);
  // Ambient dust motes drifting in the window light.
  const dust = makePoints(220, .8, 0xfff6dd, true, .35);
  { const r = rng(SEED + 31); const p = dust.geometry.attributes.position.array;
    for (let i = 0; i < 220; i++) { p[i * 3] = 40 + r() * 150; p[i * 3 + 1] = 4 + r() * 170; p[i * 3 + 2] = -20 + r() * 160; }
    dust.userData.base = Float32Array.from(p); }
  scene.add(dust);
  // Scorch decals + shockwave rings at blast sites.
  const scorches = EXPLOSIONS.map(e => {
    const m = new THREE.Mesh(new THREE.CircleGeometry(9 + e.p * 10, 20), new THREE.MeshBasicMaterial({ color: 0x1c1a18, transparent: true, opacity: 0, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.position.set(e.x, .55, e.z); scene.add(m); return m;
  });
  const rings = EXPLOSIONS.map(e => {
    const m = new THREE.Mesh(new THREE.TorusGeometry(1, .35, 6, 40), new THREE.MeshBasicMaterial({ color: 0xffcf9a, transparent: true, opacity: 0 }));
    m.rotation.x = Math.PI / 2; m.position.set(e.x, 3, e.z); scene.add(m); return m;
  });
  return { fire, smoke, sparks, tracers, muzzle, dust, scorches, rings, particleSeed };
}
const hide = (arr, i) => { arr[i * 3 + 1] = -999; };
export function updateVFX(V, f, states) {
  const fp = V.fire.geometry.attributes.position.array, sp = V.smoke.geometry.attributes.position.array, kp = V.sparks.geometry.attributes.position.array;
  EXPLOSIONS.forEach((e, ei) => {
    const dt = (f - e.f) / 24;
    for (let i = 0; i < PER; i++) {
      const idx = ei * PER + i, [ang, r1, r2, r3] = V.particleSeed[idx];
      if (dt < 0 || dt > 3.2) { hide(fp, idx); hide(sp, idx); hide(kp, idx); continue; }
      const sp0 = (6 + r1 * 30) * (0.5 + e.p), vx = Math.cos(ang) * sp0 * (0.4 + r2), vz = Math.sin(ang) * sp0 * (0.4 + r2);
      // Fireball: fast, short-lived, gravity-dragged.
      if (dt < .45) { const tt = dt; fp[idx * 3] = e.x + vx * tt; fp[idx * 3 + 1] = Math.max(.6, 3 + (26 * r3 + 6) * tt - 60 * tt * tt); fp[idx * 3 + 2] = e.z + vz * tt; } else hide(fp, idx);
      // Sparks: ballistic, bounce-less, ~1 s.
      if (dt < 1) { kp[idx * 3] = e.x + vx * 1.6 * dt; kp[idx * 3 + 1] = Math.max(.5, 2 + (34 * r2 + 8) * dt - 150 * dt * dt); kp[idx * 3 + 2] = e.z + vz * 1.6 * dt; } else hide(kp, idx);
      // Smoke: slow rise + expansion drift, lasts seconds.
      const st = Math.max(0, dt - .12);
      sp[idx * 3] = e.x + vx * .28 * st + Math.sin(st * 1.3 + ang) * 2;
      sp[idx * 3 + 1] = 4 + st * (5 + r3 * 6) * (0.6 + e.p * .5);
      sp[idx * 3 + 2] = e.z + vz * .28 * st;
      if (dt > 3.2) hide(sp, idx);
    }
    V.scorches[ei].material.opacity = f > e.f ? Math.min(.55, (f - e.f) / 90 * .55) * e.p + .12 * e.p : 0;
    const rdt = dt;
    if (rdt >= 0 && rdt < .7) { const s = 2 + rdt * 65 * e.p; V.rings[ei].scale.set(s, s, s); V.rings[ei].material.opacity = .5 * (1 - rdt / .7); }
    else V.rings[ei].material.opacity = 0;
  });
  for (const key of ['fire', 'smoke', 'sparks']) V[key].geometry.attributes.position.needsUpdate = true;
  // Tracers: bright 3-frame streaks from muzzle to target chest.
  const tp = V.tracers.geometry.attributes.position.array; tp.fill(0);
  let ti = 0;
  const mp = V.muzzle.geometry.attributes.position.array; mp.fill(0); let mi = 0;
  for (const s of SHOTS) {
    if (f < s.f || f > s.f + 3 || ti >= 64) continue;
    const a = states[s.from], b = states[s.to]; if (!a || !b) continue;
    const ax = a.x + Math.sin(a.heading) * 2, ay = 7.2, az = a.z + Math.cos(a.heading) * 2;
    const k = (f - s.f) / 3, head = Math.min(1, k * 1.6), tail = Math.max(0, head - .45);
    tp[ti * 6] = ax + (b.x - ax) * tail; tp[ti * 6 + 1] = ay + (6 - ay) * tail; tp[ti * 6 + 2] = az + (b.z - az) * tail;
    tp[ti * 6 + 3] = ax + (b.x - ax) * head; tp[ti * 6 + 4] = ay + (6 - ay) * head; tp[ti * 6 + 5] = az + (b.z - az) * head;
    ti++;
    if (mi < 24) { mp[mi * 3] = ax; mp[mi * 3 + 1] = ay; mp[mi * 3 + 2] = az; mi++; }
  }
  for (let i = mi; i < 24; i++) mp[i * 3 + 1] = -999;
  V.tracers.geometry.attributes.position.needsUpdate = true;
  V.muzzle.geometry.attributes.position.needsUpdate = true;
  V.muzzle.material.opacity = .9;
  // Dust drift.
  const dp = V.dust.geometry.attributes.position.array, base = V.dust.userData.base, t = f / 24;
  for (let i = 0; i < 220; i++) { dp[i * 3] = base[i * 3] + Math.sin(t * .22 + i) * 2.5; dp[i * 3 + 1] = base[i * 3 + 1] + Math.sin(t * .15 + i * 1.7) * 1.8; dp[i * 3 + 2] = base[i * 3 + 2]; }
  V.dust.geometry.attributes.position.needsUpdate = true;
}
