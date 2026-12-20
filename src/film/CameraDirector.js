import * as THREE from 'three';
import { lerp, smooth, clamp } from './config.js';
import { shakeAt } from './PhysicsSystem.js';

// ── Cinematography ─────────────────────────────────────────────────────────
// ~24 motivated shots across the five phases: extreme-wide reveal, dolly,
// tracking, low Macro angles, over-shoulder, top-down tactical, orbiting
// duel coverage and the final pull-back. Poses are pure functions of the
// frame; explosion shake is layered on top (decaying, amplitude-capped).
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const mix = (a, b, t) => a.clone().lerp(b, t);
const SHOTS = [
  { to: 479, name: 'CAM 01 · كشف الغرفة', fov: 55, pose(f, t) { const p = smooth(0, 479, f); return [mix(V(330, 250, 430), V(150, 120, 300), p), mix(V(0, 40, 0), V(-40, 10, 60), p)]; } },
  { to: 959, name: 'CAM 02 · هبوط إلى السجادة', fov: 48, pose(f, t, S) { const p = smooth(480, 959, f); const c = S[0]; return [mix(V(90, 60, 260), V(c.x + 26, 14, c.z + 42), p), V(c.x, 5, c.z)]; } },
  { to: 1439, name: 'CAM 03 · ماكرو الاستعداد', fov: 38, pose(f, t, S) { const c = S[5]; const a = f * .004; return [V(c.x + Math.sin(a) * 17, 6.5, c.z + Math.cos(a) * 17), V(c.x, 6, c.z)]; } },
  { to: 1919, name: 'CAM 04 · تتبّع التقدّم', fov: 44, pose(f, t, S) { const c = S[0]; return [V(c.x - Math.sin(c.heading) * 15, 8, c.z - Math.cos(c.heading) * 15), V(c.x + Math.sin(c.heading) * 22, 6, c.z + Math.cos(c.heading) * 22)]; } },
  { to: 2399, name: 'CAM 05 · لقطة مقابلة', fov: 44, pose(f, t, S) { const c = S[5]; return [V(c.x + 19, 7, c.z + 25), V(c.x - 12, 6, c.z - 6)]; } },
  { to: 2879, name: 'CAM 06 · زاوية منخفضة عملاقة', fov: 60, pose(f) { const p = smooth(2400, 2879, f); return [mix(V(-30, 3.5, 150), V(10, 4, 60), p), V(-10, 26, -30)]; } },
  { to: 3359, name: 'CAM 07 · تحت السرير', fov: 50, pose(f, t, S) { const c = S[3]; return [V(c.x + 22, 6, c.z + 18), V(c.x - 8, 7, c.z - 14)]; } },
  { to: 3839, name: 'CAM 08 · بين الأرجل', fov: 46, pose(f) { const p = smooth(3360, 3839, f); return [mix(V(-105, 9, 30), V(-30, 8, -50), p), V(30, 7, -40)]; } },
  { to: 4319, name: 'CAM 09 · منطقة المكتب', fov: 42, pose(f, t, S) { const c = S[8]; return [V(c.x + 26, 11, c.z + 30), V(c.x, 6, c.z - 8)]; } },
  { to: 4799, name: 'CAM 10 · علوية تكتيكية', fov: 40, pose(f) { const p = smooth(4320, 4799, f); return [mix(V(0, 165, 150), V(-10, 150, 60), p), V(0, 0, 55)]; } },
  { to: 5279, name: 'CAM 11 · إعادة تنظيم القائد', fov: 36, pose(f, t, S) { const c = S[0]; const a = 2.4 + Math.sin(f * .01) * .15; return [V(c.x + Math.sin(a) * 15, 7.5, c.z + Math.cos(a) * 15), V(c.x, 6.5, c.z)]; } },
  { to: 5759, name: 'CAM 12 · لحظة التحوّل', fov: 52, pose(f) { const p = smooth(5280, 5759, f); return [mix(V(-70, 14, 130), V(8, 9, 42), p), V(2, 6, 28)]; } },
  { to: 6119, name: 'CAM 13 · مواجهة القائدين', fov: 34, pose(f, t, S) { const a = S[0], b = S[5]; const mid = V((a.x + b.x) / 2, 6, (a.z + b.z) / 2); const ang = 2.8 + (f - 5760) * .0011; return [V(mid.x + Math.sin(ang) * 21, 8, mid.z + Math.cos(ang) * 21), mid]; } },
  { to: 6479, name: 'CAM 14 · تبادل قريب', fov: 30, pose(f, t, S) { const c = (Math.floor(f / 60) % 2 === 0) ? S[0] : S[5]; const o = (Math.floor(f / 60) % 2 === 0) ? S[5] : S[0]; return [V(c.x + Math.sin(c.heading + 2.6) * 10, 7.4, c.z + Math.cos(c.heading + 2.6) * 10), V(o.x, 6.4, o.z)]; } },
  { to: 6839, name: 'CAM 15 · دوران الذروة', fov: 46, pose(f, t, S) { const a = S[0], b = S[5]; const mid = V((a.x + b.x) / 2, 5, (a.z + b.z) / 2); const ang = (f - 6480) * .004; return [V(mid.x + Math.sin(ang) * 26, 10 + Math.sin(f * .02) * 2, mid.z + Math.cos(ang) * 26), mid]; } },
  { to: 7199, name: 'CAM 16 · انسحاب واسع أخير', fov: 52, pose(f) { const p = smooth(6840, 7199, f); return [mix(V(38, 16, 96), V(285, 225, 395), p), mix(V(0, 6, 28), V(-10, 30, -10), p)]; } },
];
export const SHOT_LIST = SHOTS.map((s, i) => ({ index: i + 1, name: s.name, to: s.to, fov: s.fov }));
export function directCamera(camera, f, states) {
  const shot = SHOTS.find(s => f <= s.to) || SHOTS[SHOTS.length - 1];
  const [pos, target] = shot.pose(f, f / 24, states);
  const sh = shakeAt(f);
  if (sh > .003) { const t = f / 24; pos.x += Math.sin(t * 61) * sh * 1.5; pos.y += Math.sin(t * 53 + 2) * sh * 1.1; target.x += Math.sin(t * 47) * sh * .8; }
  camera.position.copy(pos); camera.lookAt(target);
  if (camera.fov !== shot.fov) { camera.fov = shot.fov; camera.updateProjectionMatrix(); }
  return shot;
}
