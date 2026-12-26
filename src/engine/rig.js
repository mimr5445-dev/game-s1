// Finds the human skeleton inside any model (Biped, Mixamo, Unreal, VRM, Rigify, CC) and describes it with common role names.
import * as THREE from 'three';
const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();

export const FINGERS = ['thumb', 'index', 'middle', 'ring', 'pinky'];
export const ROLE_LABEL = { hips: 'الحوض', spine: 'أسفل الظهر', chest: 'الظهر', upperChest: 'الصدر', neck: 'الرقبة', head: 'الرأس', jaw: 'الفك', eye: 'العين', shoulder: 'الكتف', upperArm: 'العضد', foreArm: 'الساعد', hand: 'اليد', thigh: 'الفخذ', calf: 'الساق', foot: 'القدم', toe: 'أصابع القدم', thumb: 'الإبهام', index: 'السبابة', middle: 'الوسطى', ring: 'البنصر', pinky: 'الخنصر' };
export function roleLabel(role) {
  if (!role) return '';
  const side = role.endsWith('L') ? ' اليسرى' : role.endsWith('R') ? ' اليمنى' : '';
  const core = side ? role.slice(0, -1) : role; const m = core.match(/^([a-zA-Z]+?)(\d)?$/);
  return (ROLE_LABEL[m[1]] || m[1]) + (m[2] ? ' ' + m[2] : '') + side;
}
export const REQUIRED = ['hips', 'spine', 'head', 'upperArmL', 'foreArmL', 'handL', 'upperArmR', 'foreArmR', 'handR', 'thighL', 'calfL', 'footL', 'thighR', 'calfR', 'footR'];

/** One bone name to a role, e.g. "mixamorig:LeftForeArm", "Bip01 L Forearm", "lowerarm_l", "DEF-forearm.L". */
export function roleOf(raw) {
  let n = raw.replace(/^.*[|:]/, '').replace(/^mixamorig\d*[_:]?/i, '').replace(/^(valvebiped[._ ]?)?bip0*\d+[\s_.-]*/i, '').replace(/^(cc_base|j_bip|j_sec|j_adj|def|org|jnt|joint|bone|rig|skeleton)[\s_.-]+/i, '').replace(/^c_(?=[a-z])/i, '');
  let side = '';
  const take = (re, s) => { if (!side && re.test(n)) { side = s; n = n.replace(re, '_'); } };
  take(/^(left)(?=[\s_.-]|[A-Z])/, 'L'); take(/^(Left)/, 'L'); take(/^(right|Right)/, 'R');
  take(/(^|[\s_.-])(l|left)(?=[\s_.-]|$)/i, 'L'); take(/(^|[\s_.-])(r|right)(?=[\s_.-]|$)/i, 'R');
  take(/(Left)$/, 'L'); take(/(Right)$/, 'R'); take(/^[lL](?=[A-Z])/, 'L'); take(/^[rR](?=[A-Z])/, 'R');
  take(/(?<=[a-z0-9])L$/, 'L'); take(/(?<=[a-z0-9])R$/, 'R');
  const k = n.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!side) {
    if (/^(pelvis|hips?|root?hips|hipcenter)$/.test(k)) return 'hips';
    if (/^neck0*1?$/.test(k)) return 'neck';
    if (/^head$/.test(k)) return 'head';
    if (/^(m?jaw|jawroot)$/.test(k)) return 'jaw';
    return null;
  }
  if (/twist|roll|share|end$|nub|leaf|metacarpal|ik|pole|target|helper/.test(k)) return null;
  const R = [[/^(shoulder|clavicle|collar(bone)?)$/, 'shoulder'], [/^(upperarm|uparm|arm|armupper|bicep|shldr)0*1?$/, 'upperArm'], [/^(forearm|lowerarm|loarm|armlower|elbow)0*1?$/, 'foreArm'], [/^(hand|wrist)$/, 'hand'],
    [/^(thigh|upleg|upperleg|legupper|hip)0*1?$/, 'thigh'], [/^(calf|leg|lowerleg|loleg|shin|knee|leglower)0*1?$/, 'calf'], [/^(foot|ankle)$/, 'foot'], [/^(toe|toes|toebase|ball|toe0)$/, 'toe'], [/^(eye|eyeball|eyejoint)$/, 'eye']];
  for (const [re, r] of R) if (re.test(k)) return r + side;
  let m = k.match(/^finger(\d)(\d?)$/); if (m && +m[1] < 5) return FINGERS[+m[1]] + (m[2] ? +m[2] + 1 : 1) + side;
  m = k.match(/^(?:hand|f)?(thumb|index|middle|mid|ring|pinky|little)(?:finger)?(proximal|intermediate|distal)?0*(\d)?$/);
  if (m) { const f = { mid: 'middle', little: 'pinky' }[m[1]] || m[1]; const i = m[2] ? { proximal: 1, intermediate: 2, distal: 3 }[m[2]] : +(m[3] || 1); if (i >= 1 && i <= 3) return f + i + side; }
  return null;
}

const up = new THREE.Vector3(0, 1, 0), fwd = new THREE.Vector3(0, 0, 1);
/** Anatomical frame: Y along the limb, Z towards `sec`. */
export function frame(dir, sec, out = Q()) {
  const y = dir.clone().normalize(); let z = sec.clone().addScaledVector(y, -sec.dot(y));
  if (z.lengthSq() < 1e-4) z = up.clone().addScaledVector(y, -up.dot(y));
  z.normalize(); const x = y.clone().cross(z);
  return out.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
}

/**
 * Reads the rig. The model must be in its rest pose. `overrides` = {role: nodeName} from the user's manual mapping.
 * Positions/rotations are in the space of `root`.
 */
export function analyzeRig(root, overrides = {}) {
  root.updateWorldMatrix(true, true);
  const inv = root.matrixWorld.clone().invert(); const joints = new Set(); const meshes = [];
  root.traverse((o) => { if (o.isSkinnedMesh) { meshes.push(o); o.skeleton.bones.forEach((b) => joints.add(b)); } });
  if (!joints.size) root.traverse((o) => { if (o.isBone) joints.add(o); });
  if (!joints.size) root.traverse((o) => { if (o !== root && !o.isMesh && !o.isLight && !o.isCamera) joints.add(o); });
  const nodes = []; // every node on the way to a joint, parents first
  const need = new Set(); joints.forEach((b) => { for (let n = b; n && n !== root; n = n.parent) need.add(n); });
  root.traverse((o) => { if (need.has(o)) nodes.push(o); });
  const roles = {}, byNode = new Map();
  const set = (r, n) => { if (r && n && !roles[r]) { roles[r] = n; byNode.set(n, r); } };
  for (const [r, name] of Object.entries(overrides)) { const n = nodes.find((x) => x.name === name); if (n) set(r, n); }
  for (const n of nodes) if (!byNode.has(n)) set(roleOf(n.name), n);
  const path = (a, b) => { const p = []; for (let n = a; n; n = n.parent) { p.push(n); if (n === b) return p.reverse(); } return null; };
  // Rigify names the hips "spine"; anything else without a named pelvis: the parent both thighs share.
  if (!roles.hips && roles.thighL && roles.thighR) { for (let n = roles.thighL.parent; n && n !== root; n = n.parent) if (path(roles.thighR, n)) { set('hips', n); break; } }
  if (!roles.head && roles.neck) set('head', roles.neck.children.find((c) => need.has(c)));
  if (!roles.head && roles.hips) { const c = nodes.filter((n) => /spine|neck/i.test(n.name)); if (c.length) set('head', c[c.length - 1]); }
  if (roles.hips && roles.head) {
    let chain = (path(roles.head, roles.hips) || []).slice(1, -1);
    if (!roles.neck && chain.length > 1) set('neck', chain[chain.length - 1]);
    if (roles.neck) { const i = chain.indexOf(roles.neck); if (i >= 0) chain = chain.slice(0, i); }
    chain = chain.filter((n) => !byNode.has(n)); const L = chain.length;
    if (L === 1) set('spine', chain[0]); else if (L === 2) { set('spine', chain[0]); set('upperChest', chain[1]); } else if (L >= 3) { set('spine', chain[0]); set('chest', chain[Math.floor(L / 2)]); set('upperChest', chain[L - 1]); }
  }
  const rest = new Map(), M = new THREE.Matrix4();
  for (const n of nodes) { const p = V(), q = Q(), s = V(); M.multiplyMatrices(inv, n.matrixWorld).decompose(p, q, s); rest.set(n, { p, q, s: Math.abs(s.x), lp: n.position.clone(), lq: n.quaternion.clone(), ls: n.scale.clone() }); }
  const P = (r) => rest.get(roles[r])?.p;
  const canon = {}, child = {};
  for (const S of ['L', 'R']) {
    child['upperArm' + S] = 'foreArm' + S; child['foreArm' + S] = 'hand' + S; child['thigh' + S] = 'calf' + S; child['calf' + S] = 'foot' + S; child['foot' + S] = 'toe' + S; child['shoulder' + S] = 'upperArm' + S;
    for (const f of FINGERS) { child[f + 1 + S] = f + 2 + S; child[f + 2 + S] = f + 3 + S; }
    child['hand' + S] = 'middle1' + S;
    const ua = P('upperArm' + S), fa = P('foreArm' + S), h = P('hand' + S); if (!ua || !fa || !h) continue;
    canon['upperArm' + S] = frame(fa.clone().sub(ua), fwd); canon['foreArm' + S] = frame(h.clone().sub(fa), fwd);
    const mid = P('middle1' + S) || P('index1' + S), hd = mid ? mid.clone().sub(h) : h.clone().sub(fa);
    let palm; const i1 = P('index1' + S), p1 = P('pinky1' + S) || P('ring1' + S);
    if (i1 && p1) palm = i1.clone().sub(p1).cross(hd).multiplyScalar(S === 'L' ? -1 : 1).normalize();
    else { const d = hd.clone().normalize(); palm = Math.abs(d.y) < 0.75 ? new THREE.Vector3(0, -1, 0) : new THREE.Vector3(S === 'L' ? -1 : 1, 0, 0); }
    canon['hand' + S] = frame(hd, palm);
    for (const f of FINGERS) for (let i = 1; i <= 3; i++) { const a = P(f + i + S), b = P(f + (i + 1) + S), prev = P(f + (i - 1) + S); if (!a) continue; const d = b ? b.clone().sub(a) : prev ? a.clone().sub(prev) : hd; canon[f + i + S] = frame(d, palm); }
    const t = P('thigh' + S), c = P('calf' + S), ft = P('foot' + S); if (t && c && ft) { canon['thigh' + S] = frame(c.clone().sub(t), fwd); canon['calf' + S] = frame(ft.clone().sub(c), fwd); }
  }
  const footY = Math.min(P('toeL')?.y ?? P('footL')?.y ?? 0, P('toeR')?.y ?? P('footR')?.y ?? 0);
  const convention = /^mixamorig/i.test(roles.hips?.name || '') ? 'Mixamo' : /bip0/i.test(roles.hips?.name || '') ? '3ds Max Biped' : /^j_bip/i.test(roles.hips?.name || '') ? 'VRM' : /^cc_base/i.test(roles.hips?.name || '') ? 'Character Creator' : /^pelvis$/i.test(roles.hips?.name || '') ? 'Unreal' : 'هيكل عام';
  return { root, nodes, meshes, roles, byNode, rest, canon, child, convention, hipsY: P('hips')?.y ?? 0.9, footY, missing: REQUIRED.filter((r) => !roles[r]), human: !!(roles.hips && roles.head && roles.thighL && roles.upperArmL) };
}
export const roleNames = (rig) => Object.fromEntries(Object.entries(rig.roles).map(([r, n]) => [r, n.name]));
