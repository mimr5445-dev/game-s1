import { clamp } from './config.js';
import { EXPLOSIONS } from './TimelineController.js';

// ── Hybrid deterministic physics ───────────────────────────────────────────
// Keyframed character motion (TimelineController) + analytic ballistic
// responses for loose props. Every response is a closed-form function of
// the frame number: gravity, ground collision and damped settling, with no
// accumulated state — frame N is reproducible without simulating 0…N−1.
const GRAV = 420; // cm/s², tuned for miniature scale weight

export function updatePhysics(env, f) {
  const t = f / 24;
  // Papers: each explosion in range kicks sheets into a ballistic arc.
  env.papers.forEach((p, i) => {
    if (!p.userData.home) p.userData.home = { x: p.position.x, y: p.position.y, z: p.position.z, r: p.rotation.z };
    const home = p.userData.home;
    let x = home.x, y = home.y, z = home.z, rz = home.r, rx = -Math.PI / 2;
    for (const e of EXPLOSIONS) {
      const dt = (f - e.f) / 24; if (dt < 0) continue;
      const dx = home.x - e.x, dz = home.z - e.z;
      const dist = Math.hypot(dx, dz); const range = 45 + e.p * 55;
      if (dist > range) continue;
      const str = (1 - dist / range) * e.p;
      const vx = (dx / (dist + 1)) * str * (38 + i * 3), vz = (dz / (dist + 1)) * str * (38 + i * 3);
      const vy = str * (55 + (i % 3) * 12);
      const tLand = 2 * vy / GRAV;
      if (dt <= tLand + .8) {
        const tt = Math.min(dt, tLand);
        x += vx * tt; z += vz * tt;
        y = home.y + Math.max(0, vy * tt - .5 * GRAV * tt * tt) * (dt > tLand ? Math.max(0, 1 - (dt - tLand) * 4) : 1);
        rz += Math.sin(dt * (6 + i)) * str * 1.6 * Math.max(0, 1 - dt / (tLand + .8));
        rx = -Math.PI / 2 + Math.sin(dt * 7 + i * 2) * str * .9 * Math.max(0, 1 - dt / (tLand + .8));
      } else { x += vx * tLand; z += vz * tLand; rz += str * (0.6 + (i % 4) * .3); }
    }
    p.position.set(x, y, z); p.rotation.set(rx, 0, rz);
  });
  // Curtains: idle breathing + decaying blast wave sway.
  env.curtains.forEach((c, i) => {
    let sway = Math.sin(t * .7 + i * 2.1) * .012;
    for (const e of EXPLOSIONS) { const dt = (f - e.f) / 24; if (dt > 0 && dt < 3) sway += Math.sin(dt * 9 - i) * .09 * e.p * Math.exp(-dt * 1.6); }
    c.rotation.z = sway; c.rotation.x = sway * .6;
  });
  // Light shaft flickers subtly with dust density after blasts.
  env.shaft.material.opacity = .06 + .02 * Math.sin(t * .4);
  return { gravity: GRAV };
}
// Camera/world shake amplitude at frame f (decaying sine impulses).
export function shakeAt(f) {
  let s = 0;
  for (const e of EXPLOSIONS) { const dt = (f - e.f) / 24; if (dt >= 0 && dt < 1.2) s = Math.max(s, e.p * Math.exp(-dt * 3.2)); }
  return s;
}
export { clamp };
