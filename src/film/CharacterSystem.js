import * as THREE from 'three';
import { variation } from './config.js';

// ── Reusable articulated miniature soldier (~10 cm tall) ──────────────────
// Hybrid design: shared geometries/materials + a joint hierarchy
// (hips → torso → head, shoulder/elbow, hip/knee) posed procedurally by
// AnimationSystem, so new roles/skins reuse the same rig.
const geoCache = {};
const G = (key, make) => geoCache[key] || (geoCache[key] = make());
const box = (w, h, d) => G(`b${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d));
const capsule = (r, l) => G(`c${r},${l}`, () => new THREE.CapsuleGeometry(r, l, 2, 8));
const sphere = r => G(`s${r}`, () => new THREE.SphereGeometry(r, 12, 9));

export function buildSoldier(team, role, index) {
  const main = new THREE.MeshStandardMaterial({ color: team === 'red' ? 0x7e1d1d : 0x1d3f7e, roughness: .8 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x2a2c2e, roughness: .9 });
  const skin = new THREE.MeshStandardMaterial({ color: 0xc9a184, roughness: .7 });
  const accent = new THREE.MeshStandardMaterial({ color: team === 'red' ? 0xd43a2e : 0x3a7bd4, roughness: .6, emissive: team === 'red' ? 0x400a06 : 0x061a38, emissiveIntensity: .5 });
  const root = new THREE.Group(); root.name = `${team}-${role}`;
  const hips = new THREE.Group(); hips.position.y = 5.1; root.add(hips);
  const torso = new THREE.Mesh(capsule(.95, 1.7), main); torso.position.y = 1.35; torso.castShadow = true; hips.add(torso);
  const vest = new THREE.Mesh(box(1.9, 1.8, 1.1), dark); vest.position.set(0, 1.3, .25); vest.castShadow = true; hips.add(vest);
  const pack = new THREE.Mesh(box(1.6, 2, .8), dark); pack.position.set(0, 1.4, -.85); hips.add(pack);
  if (role === 'medic') { const cross = new THREE.Mesh(box(1.1, .32, .1), new THREE.MeshStandardMaterial({ color: 0xf2f2f2 })); cross.position.set(0, 1.5, -.32); pack.add ? null : 0; pack.position.z = -.85; const c2 = cross.clone(); cross.position.set(0, 1.4, -1.28); hips.add(cross); const ch = new THREE.Mesh(box(.32, 1.1, .1), cross.material); ch.position.set(0, 1.4, -1.28); hips.add(ch); }
  const headG = new THREE.Group(); headG.position.y = 3.15; hips.add(headG);
  const head = new THREE.Mesh(sphere(.82), skin); head.castShadow = true; headG.add(head);
  const helmet = new THREE.Mesh(sphere(.95), main); helmet.scale.y = .62; helmet.position.y = .28; helmet.castShadow = true; headG.add(helmet);
  const brim = new THREE.Mesh(G('brim', () => new THREE.CylinderGeometry(1.12, 1.12, .16, 14)), main); brim.position.y = .18; headG.add(brim);
  if (role === 'leader') { // unmistakable at any distance: tall plume + bright sash
    const plume = new THREE.Mesh(box(.28, 1.5, .7), accent); plume.position.y = 1.05; headG.add(plume);
    const sash = new THREE.Mesh(box(2.05, .5, 2.05), accent); sash.position.y = 1.9; hips.add(sash);
  }
  const limb = (mat, r, l) => { const m = new THREE.Mesh(capsule(r, l), mat); m.castShadow = true; return m; };
  const mkArm = side => {
    const sh = new THREE.Group(); sh.position.set(side * 1.25, 2.35, 0); hips.add(sh);
    const up = limb(main, .34, 1.1); up.position.y = -.75; sh.add(up);
    const el = new THREE.Group(); el.position.y = -1.55; sh.add(el);
    const fo = limb(dark, .3, 1); fo.position.y = -.7; el.add(fo);
    return { sh, el };
  };
  const mkLeg = side => {
    const hip = new THREE.Group(); hip.position.set(side * .5, -.15, 0); hips.add(hip);
    const th = limb(dark, .4, 1.3); th.position.y = -.85; hip.add(th);
    const kn = new THREE.Group(); kn.position.y = -1.75; hip.add(kn);
    const sh2 = limb(dark, .34, 1.25); sh2.position.y = -.8; kn.add(sh2);
    const boot = new THREE.Mesh(box(.62, .4, 1.05), dark); boot.position.set(0, -1.62, .18); kn.add(boot);
    return { hip, kn };
  };
  const armL = mkArm(-1), armR = mkArm(1), legL = mkLeg(-1), legR = mkLeg(1);
  // Blaster: body + barrel, muzzle reference point for VFX.
  const gun = new THREE.Group();
  const gb = new THREE.Mesh(box(.34, .55, 2.5), dark); gb.castShadow = true; gun.add(gb);
  const barrel = new THREE.Mesh(G('barrel', () => new THREE.CylinderGeometry(.09, .09, 1.1, 8)), dark);
  barrel.rotation.x = Math.PI / 2; barrel.position.set(0, .12, 1.7); gun.add(barrel);
  const tip = new THREE.Mesh(box(.3, .3, .3), accent); tip.position.set(0, .12, 2.2); gun.add(tip);
  // Anchored to the torso so the barrel ALWAYS points forward (+z) at chest
  // height in every pose — arms reach to it in the aim/fire poses.
  gun.position.set(.5, 1.55, .95); gun.rotation.x = 0; hips.add(gun);
  const muzzle = new THREE.Object3D(); muzzle.position.set(0, .12, 2.45); gun.add(muzzle);
  root.userData = { hips, headG, armL, armR, legL, legR, gun, muzzle, phase: variation(index, 7) * Math.PI * 2, stride: .9 + variation(index, 3) * .25, team, role };
  root.traverse(o => { o.matrixAutoUpdate = true; });
  return root;
}
