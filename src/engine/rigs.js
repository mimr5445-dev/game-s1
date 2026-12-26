// Skeleton transplant: take a professional rig from any file (GLB/FBX/VRM…) and rebind a
// character's meshes onto it. Bone correspondence is by anatomical role (the same roles the
// retargeter uses), proportions are fitted to the character, weights follow the roles, and
// a jaw bone in the imported rig receives a share of the head weights when the character has none.
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { analyzeRig, roleNames, roleOf } from './rig.js';
import { parseFile, loadShared } from './loaders.js';
import { CHARACTERS } from './catalog.js';

const clamp01 = (x) => Math.min(1, Math.max(0, x));
export const probeRig = (scene, overrides = {}) => analyzeRig(scene, overrides);
export { roleNames };

/** Loads a character's raw scene (built-in catalogue or a stored user asset). */
export async function characterScene(item, assetOf) {
  const c = CHARACTERS.find((x) => x.id === item.id);
  if (c) return { scene: (await loadShared(c.url)).scene, sex: c.sex, map: {} };
  const a = await assetOf(item.id);
  if (!a) throw new Error('الشخصية غير موجودة في المكتبة');
  return { scene: (await parseFile(a.name, await a.blob.arrayBuffer())).scene, sex: a.sex || 'm', map: a.map || {} };
}

/** Rebinds targetScene's meshes onto skeletonScene's skeleton. Returns {blob, bones, conv, missing, roles}. */
export async function rebuildWithSkeleton(targetScene, skeletonScene, overrides = {}) {
  const tgt = cloneSkinned(targetScene); tgt.updateMatrixWorld(true);
  const T = analyzeRig(tgt, overrides);
  if (!T.human) throw new Error('الشخصية الهدف هيكلها غير مكتمل للربط');
  const src = cloneSkinned(skeletonScene); src.updateMatrixWorld(true);
  const S = analyzeRig(src);
  if (!S.human) throw new Error('الملف المستورد لا يحتوي على هيكل بشري مكتمل');

  const out = new THREE.Group(); out.name = 'RiggedCharacter';
  // bake every mesh into target-root space so the new skeleton binds in the same space
  const baked = [];
  tgt.traverse((o) => {
    if (!o.isMesh) return;
    const g = o.geometry.clone(); g.applyMatrix4(o.matrixWorld);
    baked.push({ geo: g, material: o.material, name: o.name, skel: o.isSkinnedMesh ? o.skeleton : null, morph: o.morphTargetDictionary || null });
  });

  // fit the imported skeleton: matched bones take the character's rest positions,
  // extra bones follow their imported offsets scaled to the character's proportions
  const hOf = (rig) => Math.max(0.1, (rig.rest.get(rig.roles.hips)?.p.y ?? 0.9) - rig.footY);
  const sc = hOf(T) / hOf(S);
  const fitted = new Map(), srcBone = new Map(), byRole = {};
  let jawPos = null;
  for (const n of S.nodes) {
    const role = S.byNode.get(n), sp = S.rest.get(n).p;
    const par = n.parent && S.nodes.includes(n.parent) ? n.parent : null;
    let wp;
    if (role && T.roles[role]) wp = T.rest.get(T.roles[role]).p.clone();
    else if (par && fitted.has(par)) wp = fitted.get(par).clone().addScaledVector(sp.clone().sub(S.rest.get(par).p), sc);
    else wp = sp.clone().multiplyScalar(sc);
    fitted.set(n, wp);
    if (role === 'jaw') jawPos = wp;
    const b = new THREE.Bone(); b.name = n.name; b.quaternion.copy(n.quaternion);
    srcBone.set(n, b); if (role && !byRole[role]) byRole[role] = b;
  }
  const worldQ = new Map();
  for (const n of S.nodes) {
    const b = srcBone.get(n), par = n.parent && S.nodes.includes(n.parent) ? n.parent : null;
    const pq = par ? worldQ.get(par) : new THREE.Quaternion();
    worldQ.set(n, pq.clone().multiply(n.quaternion));
    const wp = fitted.get(n), pp = par ? fitted.get(par) : new THREE.Vector3();
    b.position.copy(wp.clone().sub(pp).applyQuaternion(pq.clone().invert()));
    (par ? srcBone.get(par) : out).add(b);
  }
  out.updateMatrixWorld(true);
  const newBones = S.nodes.map((n) => srcBone.get(n));
  const skeleton = new THREE.Skeleton(newBones);
  const newIndex = new Map(newBones.map((b, i) => [b, i]));
  const jawBone = byRole.jaw && !T.roles.jaw ? byRole.jaw : null;

  const copyMorph = (nm, m) => { if (m.morph) { nm.morphTargetDictionary = { ...m.morph }; nm.morphTargetInfluences = new Float32Array(Object.keys(m.morph).length); } };
  // Some files carry duplicate hierarchies: byNode only registers the first bone per role,
  // so fall back to resolving the role from the bone's own name (same table analyzeRig uses).
  const roleOfBone = (n) => T.byNode.get(n) || roleOf(n.name);
  const mapOld = (bone) => {
    for (let n = bone; n && n !== tgt; n = n.parent) { const r = roleOfBone(n); if (r && byRole[r]) return byRole[r]; }
    return byRole.hips || newBones[0];
  };
  for (const m of baked) {
    if (!m.skel) { const nm = new THREE.Mesh(m.geo, m.material); nm.name = m.name; copyMorph(nm, m); out.add(nm); continue; }
    const mapped = m.skel.bones.map(mapOld);
    const si = m.geo.attributes.skinIndex, sw = m.geo.attributes.skinWeight, posA = m.geo.attributes.position;
    const nsi = new Uint16Array(si.count * 4), nsw = new Float32Array(si.count * 4);
    const v = new THREE.Vector3();
    for (let i = 0; i < si.count; i++) {
      const agg = new Map(); let headW = 0;
      for (let j = 0; j < 4; j++) {
        const w = sw.getComponent(i, j); if (w <= 0) continue;
        const oi = si.getComponent(i, j), nb = mapped[oi];
        if (!nb) continue;
        agg.set(nb, (agg.get(nb) || 0) + w);
        if (roleOfBone(m.skel.bones[oi]) === 'head') headW += w;
      }
      if (jawBone && jawPos && headW > 0.3) {
        v.fromBufferAttribute(posA, i);
        const jw = 0.42 * clamp01((0.11 - v.distanceTo(jawPos)) / 0.09) * headW;
        if (jw > 0.01) { for (const k of agg.keys()) agg.set(k, agg.get(k) * (1 - jw)); agg.set(jawBone, (agg.get(jawBone) || 0) + jw); }
      }
      const top = [...agg.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4);
      const sum = top.reduce((a, [, w]) => a + w, 0) || 1;
      top.forEach(([b, w], j) => { nsi[i * 4 + j] = newIndex.get(b); nsw[i * 4 + j] = w / sum; });
    }
    m.geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(nsi, 4));
    m.geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(nsw, 4));
    const nm = new THREE.SkinnedMesh(m.geo, m.material); nm.name = m.name; copyMorph(nm, m);
    nm.bind(skeleton); out.add(nm);
  }
  out.updateMatrixWorld(true);
  const rig = analyzeRig(out);
  const blob = await new Promise((res, rej) => new GLTFExporter().parse(out, (r) => res(new Blob([r], { type: 'model/gltf-binary' })), rej, { binary: true }));
  return { blob, bones: rig.nodes.length, conv: S.convention, missing: rig.missing, roles: Object.keys(rig.roles).length, rig };
}
