import * as THREE from 'three';
import { EXPLOSIONS } from './TimelineController.js';
import { clamp } from './config.js';

// ── Practical cinematic lighting ───────────────────────────────────────────
// Sources motivated by the room itself: ceiling lamp (warm practical),
// window daylight (cool key w/ shadows), bedside lamp (fill), plus one
// reusable explosion light whose intensity is a pure function of frame.
export function buildLighting(scene) {
  scene.add(new THREE.HemisphereLight(0xdfe8f2, 0x4a4238, .68));
  const windowLight = new THREE.DirectionalLight(0xcfe0ff, 1.62);
  windowLight.position.set(260, 210, 90); windowLight.castShadow = true;
  windowLight.shadow.mapSize.set(1024, 1024);
  Object.assign(windowLight.shadow.camera, { left: -260, right: 260, top: 260, bottom: -260, near: 20, far: 700 });
  windowLight.shadow.bias = -0.0006; scene.add(windowLight);
  const ceiling = new THREE.PointLight(0xffdf9e, .85, 620, 1.7);
  ceiling.position.set(10, 246, -40); scene.add(ceiling);
  const bedside = new THREE.PointLight(0xffca7a, .5, 260, 1.8);
  bedside.position.set(-168, 74, 40); scene.add(bedside);
  const blast = new THREE.PointLight(0xffa845, 0, 190, 1.6); scene.add(blast);
  return { windowLight, ceiling, bedside, blast };
}
export function updateLighting(L, env, f) {
  const t = f / 24;
  // Ceiling practical: barely-there mains hum, dips as battle smoke builds.
  const smokeDim = 1 - .22 * clamp((f - 4300) / 2800, 0, 1);
  L.ceiling.intensity = (.82 + .05 * Math.sin(t * 31) * Math.sin(t * 7.3)) * smokeDim;
  L.windowLight.intensity = 1.62 * (1 - .18 * clamp((f - 4300) / 2800, 0, 1));
  env.bulb.material.emissiveIntensity = 2.1 * smokeDim;
  // Explosion flashes: nearest active blast drives the shared light.
  let best = null, bestI = 0;
  for (const e of EXPLOSIONS) {
    const dt = (f - e.f) / 24;
    if (dt >= 0 && dt < .8) { const i = e.p * Math.exp(-dt * 7) * 3.2; if (i > bestI) { bestI = i; best = e; } }
  }
  if (best) { L.blast.position.set(best.x, 14, best.z); L.blast.intensity = bestI; } else L.blast.intensity = 0;
}
