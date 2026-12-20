import * as THREE from 'three';
import './style.css';
import { initStudio } from './studio.js';

const WIDTH = 1280;
const HEIGHT = 720;
const FPS = 24;
const TOTAL = 300;
const stage = document.querySelector('#stageCanvas');
const stageWrap = document.querySelector('#stageWrap');
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(1);
renderer.setSize(WIDTH, HEIGHT, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.domElement.setAttribute('aria-label', 'معاينة المشهد ثلاثي الأبعاد');
stage.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color('#777b79');
const camera = new THREE.PerspectiveCamera(54, WIDTH / HEIGHT, 0.1, 1400);
const cameraTarget = new THREE.Vector3();
const material = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 1, metalness: 0, flatShading: true, ...extra });
const gray = material('#777b79');
const grayMid = material('#858987');
const grayDark = material('#656a68');
const grayLight = material('#999d9a');
const white = material('#f4f3ee', { side: THREE.DoubleSide });
const red = material('#ef4038');
const blue = material('#358dff', { emissive: '#0b2852', emissiveIntensity: 0.16 });
const lampMat = material('#b8f3cb', { emissive: '#8af0b0', emissiveIntensity: 1.2 });
const darkGray = material('#525755');
const room = new THREE.Group();
scene.add(room);

function box(parent, name, size, pos, mat, cast = true, receive = true) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), mat);
  mesh.name = name;
  mesh.position.set(...pos);
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  parent.add(mesh);
  return mesh;
}
function cylinder(parent, radiusTop, radiusBottom, height, pos, mat, segments = 8) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radiusTop, radiusBottom, height, segments), mat);
  mesh.position.set(...pos); mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh); return mesh;
}
function line(parent, points, color = '#eeeeea', opacity = 0.8) {
  const geo = new THREE.BufferGeometry().setFromPoints(points);
  const mesh = new THREE.Line(geo, new THREE.LineBasicMaterial({ color, transparent: opacity < 1, opacity }));
  parent.add(mesh); return mesh;
}

// A 400 × 500 × 280 cm room. Coordinates are centimetres throughout.
box(room, 'floor · 400 × 500 cm', [400, 2, 500], [0, -1, 0], grayDark, false, true);
box(room, 'back wall · 400 × 280 cm', [400, 280, 5], [0, 139, -247.5], gray, false, true);
box(room, 'left wall · 500 × 280 cm', [5, 280, 500], [-197.5, 139, 0], gray, false, true);
// Short wall returns keep the room readable while leaving the wide camera side open.
box(room, 'right wall return', [5, 280, 90], [197.5, 139, -205], gray, false, true);
box(room, 'back skirting', [400, 6, 3], [0, 3, -243], grayMid, false, false);
box(room, 'left skirting', [3, 6, 500], [-193, 3, 0], grayMid, false, false);

// Bed: giant furniture deliberately dwarfs the ten-centimetre figure.
const bed = new THREE.Group(); bed.position.set(-58, 0, -78); room.add(bed);
box(bed, 'bed plinth', [190, 25, 238], [0, 27, 0], grayMid);
box(bed, 'mattress', [194, 24, 239], [0, 51, 0], grayLight);
for (const x of [-83, 83]) for (const z of [-105, 105]) box(bed, 'bed leg', [9, 28, 9], [x, 12, z], grayDark);
box(bed, 'headboard', [200, 73, 10], [0, 81, -119], grayMid);
// Pillow, plain and geometric.
const pillow = new THREE.Mesh(new THREE.BoxGeometry(72, 9, 42), grayLight);
pillow.position.set(6, 67, -82); pillow.rotation.x = -0.04; pillow.castShadow = true; bed.add(pillow);
// A gently rippled, subdivided blanket; the base colour remains neutral grey.
const quiltGeo = new THREE.PlaneGeometry(178, 177, 36, 36);
quiltGeo.rotateX(-Math.PI / 2);
const qp = quiltGeo.attributes.position;
for (let i = 0; i < qp.count; i++) {
  const x = qp.getX(i), z = qp.getZ(i);
  qp.setY(i, 1.8 + 1.3 * Math.sin(x * 0.055 + z * 0.022) + 0.85 * Math.sin(z * 0.071 - x * 0.018) + 0.35 * Math.cos(x * 0.13));
}
quiltGeo.computeVertexNormals();
const quilt = new THREE.Mesh(quiltGeo, grayMid); quilt.name = 'wavy grey quilt'; quilt.position.set(0, 63.3, -3); quilt.castShadow = true; quilt.receiveShadow = true; bed.add(quilt);

// Flat grey rug and a crisp blue landing mark.
const rug = new THREE.Group(); rug.position.set(30, 0, 145); room.add(rug);
box(rug, 'rug foundation', [145, 2, 180], [0, 0, 0], grayMid, false, true);
box(rug, 'rug top', [139, 1, 174], [0, 1.5, 0], grayLight, false, true);
for (let side of [-1, 1]) for (let z of [-1, 1]) {
  const tassel = box(rug, 'rug corner detail', [2, 1, 4], [side * 72, 1.7, z * 89], grayDark, false, false);
}
const landing = new THREE.Group(); landing.position.set(0, 2.3, 0); rug.add(landing);
const marker = new THREE.Mesh(new THREE.CircleGeometry(11, 32), blue); marker.rotation.x = -Math.PI / 2; marker.position.y = .15; marker.receiveShadow = true; landing.add(marker);
const markerCenter = new THREE.Mesh(new THREE.CircleGeometry(2.2, 20), material('#a8d2ff', { emissive: '#3979c1', emissiveIntensity: .22 })); markerCenter.rotation.x = -Math.PI / 2; markerCenter.position.y = .22; landing.add(markerCenter);

// Ceiling fixture and a modest, visibly flickering practical light.
const lamp = new THREE.Group(); lamp.position.set(20, 268, -90); room.add(lamp);
box(lamp, 'lamp mount', [20, 3, 20], [0, 5, 0], grayDark);
cylinder(lamp, 1.3, 1.3, 14, [0, -3, 0], grayMid, 8);
const shade = new THREE.Mesh(new THREE.CylinderGeometry(12, 23, 12, 12, 1), grayMid); shade.position.y = -12; shade.castShadow = true; lamp.add(shade);
const bulb = new THREE.Mesh(new THREE.SphereGeometry(4.2, 12, 8), lampMat); bulb.position.y = -20; lamp.add(bulb);
const practical = new THREE.PointLight('#e1ffe8', 1.2, 430, 1.6); practical.position.set(0, -22, 0); practical.castShadow = true; practical.shadow.mapSize.set(512, 512); practical.shadow.bias = -0.0004; lamp.add(practical);
scene.add(new THREE.HemisphereLight('#f1f2ed', '#555b59', 1.45));
const fill = new THREE.DirectionalLight('#ffffff', 1.35); fill.position.set(80, 220, 150); fill.castShadow = true; fill.shadow.mapSize.set(1024, 1024); fill.shadow.camera.left = -290; fill.shadow.camera.right = 290; fill.shadow.camera.top = 320; fill.shadow.camera.bottom = -250; fill.shadow.bias = -0.0006; scene.add(fill);

// Tiny red figure, measured to a total height of about 10 cm.
const figure = new THREE.Group(); figure.name = '10 cm red character'; scene.add(figure);
const body = new THREE.Group(); figure.add(body);
const torso = new THREE.Mesh(new THREE.CapsuleGeometry(1.35, 2.5, 3, 7), red); torso.position.y = 4.45; torso.castShadow = true; body.add(torso);
const head = new THREE.Mesh(new THREE.SphereGeometry(1.75, 10, 8), red); head.position.set(0, 7.5, .12); head.castShadow = true; body.add(head);
// Tiny flat face dots keep the silhouette legible without introducing another palette colour.
const eyesMat = material('#fff2e9');
for (const x of [-.62, .62]) { const eye = new THREE.Mesh(new THREE.SphereGeometry(.17, 6, 5), eyesMat); eye.position.set(x, 7.8, 1.62); body.add(eye); }
const arms = [];
for (const side of [-1, 1]) {
  const arm = new THREE.Mesh(new THREE.CapsuleGeometry(.43, 2.2, 2, 6), red);
  arm.position.set(side * 1.75, 5.15, .08); arm.rotation.z = side * -0.55; arm.castShadow = true; body.add(arm); arms.push(arm);
}
const legs = [];
for (const side of [-1, 1]) {
  const leg = new THREE.Mesh(new THREE.CapsuleGeometry(.48, 1.55, 2, 6), red);
  leg.position.set(side * .67, 1.45, 0); leg.castShadow = true; body.add(leg); legs.push(leg);
}

// A low-poly, plain-white handkerchief canopy with four visible suspension lines.
const parachute = new THREE.Group(); parachute.name = 'white handkerchief canopy'; figure.add(parachute);
const clothGeo = new THREE.BufferGeometry();
const clothPositions = [];
const sectorCount = 12;
for (let i = 0; i < sectorCount; i++) {
  const a = (i / sectorCount) * Math.PI * 2;
  const b = ((i + 1) / sectorCount) * Math.PI * 2;
  clothPositions.push(0, 23, 0, Math.cos(a) * 16, 19, Math.sin(a) * 13, Math.cos(b) * 16, 19, Math.sin(b) * 13);
}
clothGeo.setAttribute('position', new THREE.Float32BufferAttribute(clothPositions, 3)); clothGeo.computeVertexNormals();
const cloth = new THREE.Mesh(clothGeo, white); cloth.castShadow = true; parachute.add(cloth);
const hem = new THREE.Group(); parachute.add(hem);
for (let i = 0; i < sectorCount; i++) {
  const a = (i / sectorCount) * Math.PI * 2;
  const b = ((i + 1) / sectorCount) * Math.PI * 2;
  line(hem, [new THREE.Vector3(Math.cos(a) * 16, 19, Math.sin(a) * 13), new THREE.Vector3(Math.cos(b) * 16, 19, Math.sin(b) * 13)], '#ffffff', .9);
}
const suspension = new THREE.Group(); parachute.add(suspension);
for (const x of [-1, 1]) for (const z of [-1, 1]) {
  const cord = line(suspension, [new THREE.Vector3(x * 16, 19, z * 13), new THREE.Vector3(x * 1.8, 6.2, z * .35)], '#f4f3ee', .9);
  cord.material.depthWrite = false;
}

const v = (x, y, z) => new THREE.Vector3(x, y, z);
const smooth = (a, b, x) => { const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const lerp = THREE.MathUtils.lerp;
let frame = 0;
let isPlaying = false;
let editorActive = false;
let jumpHeight = 11;
let swayAmount = 1;
let flickerAmount = 1;
let lastTick = performance.now();
let accumulator = 0;
let exporting = false;
let toastTimeout;

function trajectory(f) {
  // Stay at the mattress lip, leap, then settle into a damped parachute descent.
  const start = v(22, 65.2, 25);
  const landingPos = v(30, 3.0, 142);
  if (f < 52) return { pos: start, roll: 0, airborne: false };
  const t = THREE.MathUtils.clamp((f - 52) / (235 - 52), 0, 1);
  const ease = t < .18 ? (t / .18) ** 1.35 * .18 : .18 + .82 * (1 - Math.exp(-3.15 * (t - .18) / .82)) / (1 - Math.exp(-3.15));
  const pos = start.clone().lerp(landingPos, ease);
  // Lift from the bed edge, then a longer, progressively slower, gently bobbing descent.
  pos.y = lerp(start.y, landingPos.y, ease) + (f < 88 ? Math.sin(Math.PI * Math.max(0, (f - 52) / 36)) * jumpHeight : 0) + (f >= 88 ? Math.sin((f - 88) * .095) * (1 - ease) * 2.2 * swayAmount : 0);
  if (f >= 235) pos.copy(landingPos);
  const roll = f < 252 ? 0 : Math.min(Math.PI * 1.58, (f - 252) * .13);
  if (f >= 270) pos.x += 0;
  return { pos, roll, airborne: f >= 52 && f < 235 };
}
function setCamera(f) {
  let from, target, name, label;
  if (f < 96) {
    const p = f / 95;
    const reveal = smooth(.68, 1, p);
    const targetPos = v(22 + (20 - 22) * reveal, 65 + 155 * reveal, 24 + (-90 - 24) * reveal);
    const angle = lerp(.36, .36 + Math.PI, p);
    const radius = lerp(145, 155, smooth(0, .46, p));
    from = v(targetPos.x + Math.sin(angle) * radius, 65 + Math.sin(p * Math.PI) * 3, targetPos.z + Math.cos(angle) * radius);
    target = targetPos; name = 'CAM 01'; label = '01 — حافة السرير';
  } else if (f < 156) {
    const q = (f - 96) / 60;
    const p = trajectory(f).pos;
    from = v(p.x + 93, p.y + 66, p.z + 122);
    target = v(p.x, p.y + 10, p.z - 3); name = 'CAM 02A'; label = '02 — تتبّع الهبوط';
    // Camera drifts with the falling figure, held at a medium diagonal distance.
    from.x += Math.sin(q * 1.3) * 6;
  } else if (f < 216) {
    const p = trajectory(f).pos;
    from = v(p.x + 12, Math.max(7, p.y - 22), p.z + 24);
    target = v(p.x, p.y + 9, p.z - 1); name = 'CAM 02B'; label = '02 — اقتراب من السجادة';
  } else {
    const targetPos = v(30, 10, 137);
    from = v(83, 12.5, 183);
    target = targetPos; name = 'CAM 03'; label = '03 — الارتطام والتدحرج';
  }
  camera.position.copy(from); cameraTarget.copy(target); camera.lookAt(cameraTarget);
  camera.fov = (f >= 156 && f < 216) ? 43 : (f < 96 ? 62 : 54);
  camera.updateProjectionMatrix();
  document.querySelector('#cameraName').textContent = name;
  document.querySelector('#shotLabel').textContent = label;
}
function renderFrame(nextFrame = frame) {
  frame = THREE.MathUtils.clamp(Math.round(nextFrame), 0, TOTAL - 1);
  const motion = trajectory(frame);
  figure.position.copy(motion.pos);
  figure.rotation.set(0, .04 * Math.sin(frame * .08), 0);
  const isFlying = motion.airborne;
  const deployment = smooth(51, 72, frame);
  parachute.visible = frame >= 55 && frame < 238;
  parachute.position.set(0, 20 + Math.sin(frame * .09) * 1.1 * deployment, 0);
  parachute.rotation.set(.035 * Math.sin(frame * .08) * swayAmount, .06 * Math.sin(frame * .043) * swayAmount, .10 * Math.sin(frame * .075) * deployment * swayAmount);
  parachute.scale.setScalar(.1 + .9 * deployment);
  body.rotation.x = isFlying ? .12 * Math.sin(frame * .08) : 0;
  body.rotation.z = motion.roll;
  arms[0].rotation.z = -.6 + .07 * Math.sin(frame * .09);
  arms[1].rotation.z = .6 + .07 * Math.sin(frame * .09 + 1);
  legs.forEach((leg, i) => { leg.rotation.z = (i ? 1 : -1) * (isFlying ? .15 + .12 * Math.sin(frame * .1 + i) : 0); });
  // Tiny post-impact pause, followed by a single damped tumble on the rug.
  landing.visible = frame >= 228 && frame < 252;
  const impactPulse = frame >= 228 && frame < 240 ? 1 + .2 * Math.sin((frame - 228) * .65) : 1;
  landing.scale.setScalar(impactPulse);
  const flickerPulse = 0.14 * Math.sin(frame * .61) + 0.09 * Math.sin(frame * 1.77) + (frame % 47 < 2 ? -.28 : 0);
  const flicker = 0.77 + flickerPulse * flickerAmount;
  practical.intensity = Math.max(.2, flicker);
  bulb.material.emissiveIntensity = Math.max(.25, flicker * 1.15);
  setCamera(frame);
  renderer.render(scene, camera);
  updateUI();
}
function updateUI() {
  document.querySelector('#currentFrame').textContent = String(frame).padStart(3, '0');
  const pct = (frame / (TOTAL - 1)) * 100;
  document.querySelector('#timelineProgress').style.width = `${pct}%`;
  document.querySelector('#playhead').style.left = `${pct}%`;
  const shotIndex = frame < 96 ? 0 : frame < 216 ? 1 : 2;
  document.querySelectorAll('.shot').forEach((el, i) => el.classList.toggle('active', i === shotIndex));
}
function animate(now) {
  requestAnimationFrame(animate);
  if (!isPlaying || exporting) { lastTick = now; return; }
  accumulator += Math.min(now - lastTick, 100);
  lastTick = now;
  const step = 1000 / FPS;
  if (accumulator >= step) { accumulator %= step; renderFrame((frame + 1) % TOTAL); }
}
function setPlaying(value) {
  isPlaying = Boolean(value) && editorActive;
  document.querySelector('#playIcon').textContent = value ? 'Ⅱ' : '▶';
  document.querySelector('#bigPlay').classList.toggle('visible', !value);
  stageWrap.classList.toggle('paused', !value);
}

renderFrame(0);
requestAnimationFrame(animate);

// Controls and shot navigation.
document.querySelector('#playBtn').addEventListener('click', () => setPlaying(!isPlaying));
document.querySelector('#bigPlay').addEventListener('click', () => setPlaying(!isPlaying));
document.querySelector('#restartBtn').addEventListener('click', () => { setPlaying(false); renderFrame(0); });
document.querySelector('#stopBtn').addEventListener('click', () => setPlaying(false));
document.querySelectorAll('.shot').forEach(btn => btn.addEventListener('click', () => { setPlaying(false); renderFrame(Number(btn.dataset.frame)); }));
const timeline = document.querySelector('#timeline');
function seekFromPointer(event) {
  const rect = timeline.getBoundingClientRect();
  const ratio = THREE.MathUtils.clamp((event.clientX - rect.left) / rect.width, 0, 1);
  setPlaying(false); renderFrame(Math.round(ratio * (TOTAL - 1)));
}
timeline.addEventListener('pointerdown', event => { timeline.setPointerCapture(event.pointerId); seekFromPointer(event); });
timeline.addEventListener('pointermove', event => { if (event.buttons) seekFromPointer(event); });
timeline.addEventListener('keydown', event => { if (event.key === 'ArrowRight') renderFrame(frame + 1); if (event.key === 'ArrowLeft') renderFrame(frame - 1); });
function fullscreen() { const target = editorActive ? document.querySelector('#stageWrap') : document.documentElement; if (!document.fullscreenElement) target.requestFullscreen?.(); else document.exitFullscreen?.(); }
document.querySelector('#fullscreenBtn').addEventListener('click', fullscreen);
document.querySelector('#stageFullscreen').addEventListener('click', fullscreen);
window.addEventListener('resize', () => { const rect = stage.getBoundingClientRect(); if (rect.width > 0) { renderer.setSize(WIDTH, HEIGHT, false); } });

function toast(message) {
  const el = document.querySelector('#toast'); el.textContent = message; el.classList.add('show');
  clearTimeout(toastTimeout); toastTimeout = setTimeout(() => el.classList.remove('show'), 4200);
}
const waitFrame = () => new Promise(resolve => setTimeout(resolve, 1000 / FPS));
async function exportVideo() {
  if (!renderer.domElement.captureStream || !window.MediaRecorder) {
    toast('تصدير الفيديو غير مدعوم في هذا المتصفح. جرّب Chrome أو Edge حديثاً.'); return;
  }
  const btn = document.querySelector('#exportBtn');
  const overlay = document.querySelector('#exportOverlay');
  const progress = document.querySelector('#exportProgress');
  const oldFrame = frame; const oldPlaying = isPlaying;
  exporting = true; setPlaying(false); btn.disabled = true; overlay.classList.remove('hidden');
  document.querySelector('#bigPlay').classList.remove('visible');
  let stream;
  try {
    stream = renderer.domElement.captureStream(0);
    const track = stream.getVideoTracks()[0];
    const candidates = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
    const mimeType = candidates.find(type => MediaRecorder.isTypeSupported(type)) || '';
    const recorder = new MediaRecorder(stream, mimeType ? { mimeType, videoBitsPerSecond: 8_000_000 } : { videoBitsPerSecond: 8_000_000 });
    const chunks = [];
    recorder.ondataavailable = e => { if (e.data?.size) chunks.push(e.data); };
    const stopped = new Promise((resolve, reject) => { recorder.onstop = resolve; recorder.onerror = e => reject(e.error || new Error('تعذّر تسجيل الفيديو')); });
    recorder.start(250);
    // Render and request every frame explicitly at a fixed 24 fps, independent of monitor refresh.
    for (let f = 0; f < TOTAL; f++) {
      renderFrame(f);
      track.requestFrame?.();
      progress.textContent = `${f + 1} / ${TOTAL}`;
      await waitFrame();
    }
    recorder.stop(); await stopped;
    const blob = new Blob(chunks, { type: recorder.mimeType || 'video/webm' });
    window.dispatchEvent(new CustomEvent('studio:video-saved', { detail: { id: 'bedroom-parachute', blob } }));
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a'); link.href = url; link.download = 'tiny-parachute-bedroom.webm'; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
    toast(`اكتمل تصدير الفيديو — ${(blob.size / (1024 * 1024)).toFixed(1)} MB · 300 إطار`);
  } catch (error) {
    console.error(error); toast('تعذّر تصدير الفيديو. تأكد من السماح بتنزيل الملفات ثم حاول مجدداً.');
  } finally {
    stream?.getTracks().forEach(track => track.stop());
    renderFrame(oldFrame); exporting = false; btn.disabled = false; overlay.classList.add('hidden'); setPlaying(oldPlaying);
  }
}
document.querySelector('#exportBtn').addEventListener('click', exportVideo);

const studio = initStudio({ openEditor: id => openSceneFromLibrary(id) });
function openSceneFromLibrary(id) { if (id === 'bedroom-parachute') window.dispatchEvent(new CustomEvent('studio:open-scene', { detail: { id } })); }
window.addEventListener('studio:open-scene', () => {
  editorActive = true;
  renderFrame(frame);
  setPlaying(true);
});
window.addEventListener('studio:close-scene', () => { editorActive = false; setPlaying(false); });
function bindRange(inputId, outputId, setter, scale = 1) {
  const input = document.querySelector(`#${inputId}`); const output = document.querySelector(`#${outputId}`);
  input.addEventListener('input', () => { const value = Number(input.value); setter(value / scale); output.textContent = String(value); renderFrame(frame); });
}
bindRange('jumpHeight', 'jumpValue', value => { jumpHeight = value; });
bindRange('swayAmount', 'swayValue', value => { swayAmount = value; }, 100);
bindRange('flickerAmount', 'flickerValue', value => { flickerAmount = value; }, 100);
window.addEventListener('studio:reset-settings', () => {
  jumpHeight = 11; swayAmount = 1; flickerAmount = 1;
  [['jumpHeight', 'jumpValue', 11], ['swayAmount', 'swayValue', 100], ['flickerAmount', 'flickerValue', 100]].forEach(([input, output, value]) => { document.querySelector(`#${input}`).value = value; document.querySelector(`#${output}`).textContent = value; });
  renderFrame(frame);
});
