import { clamp, smooth } from './config.js';

// ── Procedural pose engine ─────────────────────────────────────────────────
// Converts a timeline state {action, speed, heading} into joint angles.
// Walk/run cycles are driven by travelled speed (feet never slide at a
// fixed cadence), with per-soldier phase/stride variation. Falls, crouch,
// aim, drag and wounded states blend in analytically from the frame number.
export function poseSoldier(root, st, f, fallStart) {
  const u = root.userData;
  const t = f / 24;
  const speedN = clamp(st.speed / 30, 0, 1.4);
  const wob = Math.sin(t * 2.1 + u.phase) * .02;
  let hipY = 5.1, lean = 0, crouch = 0, fall = 0;
  const isDown = st.action === 'down' || st.action === 'wounded';
  if (st.action === 'fall' && fallStart != null) fall = smooth(fallStart, fallStart + 16, f);
  if (isDown) fall = 1;
  if (st.action === 'crouch' || st.action === 'drag' || st.action === 'wounded') crouch = st.action === 'wounded' ? .35 : .8;
  if (st.action === 'aim' || st.action === 'fire') lean = .18;
  if (speedN > .05) lean += speedN * .16;

  const cycle = t * (4 + speedN * 5) * u.stride + u.phase;
  const swing = speedN > .03 ? Math.sin(cycle) * (.35 + speedN * .4) : 0;
  const kneeBend = speedN > .03 ? Math.max(0, Math.sin(cycle + .6)) * (.3 + speedN * .5) : 0;
  const kneeBend2 = speedN > .03 ? Math.max(0, Math.sin(cycle + Math.PI + .6)) * (.3 + speedN * .5) : 0;

  u.legL.hip.rotation.x = swing - crouch * .7; u.legR.hip.rotation.x = -swing - crouch * .7;
  u.legL.kn.rotation.x = kneeBend + crouch * 1.05; u.legR.kn.rotation.x = kneeBend2 + crouch * 1.05;
  hipY -= crouch * 1.7 + (speedN > .03 ? Math.abs(Math.sin(cycle)) * .22 : 0);

  const aiming = ['aim', 'fire', 'crouch'].includes(st.action);
  if (aiming) { // both hands on the blaster, pointed at the enemy
    u.armR.sh.rotation.set(-1.25 + Math.sin(t * 1.7 + u.phase) * .03, 0, -.15);
    u.armR.el.rotation.x = -.35;
    u.armL.sh.rotation.set(-1.05, 0, .55); u.armL.el.rotation.x = -.75;
  } else if (st.action === 'drag') { // leaning back, hauling a wounded comrade
    u.armR.sh.rotation.set(.7, 0, -.3); u.armL.sh.rotation.set(.7, 0, .3);
    u.armR.el.rotation.x = -.3; u.armL.el.rotation.x = -.3; lean = -.3;
  } else {
    const as = speedN > .03 ? Math.sin(cycle) * (.3 + speedN * .35) : Math.sin(t * 1.4 + u.phase) * .05;
    u.armR.sh.rotation.set(as * .6, 0, -.12); u.armL.sh.rotation.set(-as, 0, .12);
    u.armR.el.rotation.x = -.25 - speedN * .3; u.armL.el.rotation.x = -.25 - speedN * .3;
  }
  if (st.action === 'fire') { const r = Math.sin(f * 2.4 + u.phase) * .045; u.armR.sh.rotation.x += r; u.hips.position.z = r * .4; } else u.hips.position.z = 0;

  u.hips.position.y = hipY;
  u.hips.rotation.x = lean + fall * 1.45;
  u.hips.rotation.z = wob * (1 - fall);
  u.headG.rotation.x = -lean * .7 + (aiming ? .12 : Math.sin(t * .9 + u.phase) * .06);
  u.headG.rotation.y = aiming ? 0 : Math.sin(t * .55 + u.phase * 2) * .28; // scanning / target tracking
  root.rotation.x = fall * .5;
  root.position.y = fall > 0 ? (1 - fall) * root.position.y : root.position.y;
  if (fall > 0) { u.hips.position.y = 5.1 - fall * 3.4; u.legL.hip.rotation.x = -.4 * fall; u.legR.hip.rotation.x = .3 * fall; u.armL.sh.rotation.z = 2.4 * fall; u.armR.sh.rotation.z = -2.2 * fall; }
}
