// Asset browser: people, places, props, motions, sounds, and the import door.
import { h, put, btn, ib, icon, toast, modal, pick, F, ask, add } from './dom.js';
import { CHARACTERS, CLIPS, CLIP_CATEGORIES, PLACES, PROPS } from '../engine/catalog.js';
import { Box3, Vector3 } from 'three';
import { store, uid, newScene } from '../store.js';
import { SceneRuntime } from '../engine/scene.js';
import { importAudio, buffer, audioCtx } from '../engine/audio.js';
import { SOUNDS, SOUND, SOUND_GROUPS } from '../engine/sounds.js';
import { parseFile } from '../engine/loaders.js';
import { addUserPack, userPacks } from '../engine/clips.js';
import { CharacterModel } from '../engine/actor.js';
import { packs } from '../engine/packs.js';
import { probeRig, characterScene, rebuildWithSkeleton, roleNames } from '../engine/rigs.js';
import { physicsGuideDialog } from './physguide.js';
import { roleLabel } from '../engine/rig.js';

export let mine = []; export const refresh = async () => { mine = await store.assets(); packs.syncFromLibrary(mine.filter((a) => a.kind === 'physics')); return mine; };
/** Motions inside imported files are registered once per visit. */
export async function registerMotions() { await refresh(); for (const a of mine) if ((a.kind === 'motion' || (a.kind === 'character' && a.clips)) && !userPacks.has(a.id)) try { const f = await parseFile(a.name, await a.blob.arrayBuffer()); await addUserPack(a.id, f.scene, f.animations, { file: a.title }); } catch (e) { console.warn(a.name, e); } }
export const motions = () => [...CLIPS, ...[...userPacks.values()].flatMap((p) => Object.values(p.meta))];
/** Name and length of a sound, built in or imported. */
export const soundName = (id) => SOUND[id]?.name || mine.find((m) => m.id === id)?.title || mine.find((m) => m.id === id)?.name || 'صوت';
export const motionName = (id) => motions().find((c) => c.id === id)?.name || id;

/** Pictures for the cards of imported people and props. The app hands over its engine once it is running. */
let studio = null; export const setStudio = (engine, done) => { studio = { engine, done }; };
async function portrait(a) {
  const doc = { ...newScene(), id: 'portrait', place: { id: 'studio' }, actors: [], props: [], lights: [], cams: [], cuts: [], titles: [], sounds: [], fadeIn: 0 };
  if (a.kind === 'character') doc.actors.push({ id: 'x', name: '', asset: a.id, idle: 'idle_breathe', marks: [{ id: 'm', t: 0, p: [0, 0, 0], yaw: 0 }] }); else doc.props.push({ id: 'x', name: '', asset: a.id, p: [0, 0, 0], r: [0, 0, 0], s: 1 });
  const rt = new SceneRuntime(studio.engine, doc);
  try {
    await rt.sync(); rt.evaluate(0.4); let p, to; const c = studio.engine.renderer.domElement;
    if (a.kind === 'character') { const x = rt.actors.get('x'); if (!x?.human) return; p = [x.h * 0.3, x.h * 0.92, x.h * 1.2]; to = [0, x.h * 0.79, 0]; }
    else { const x = rt.props.get('x'); if (!x) return; const b = new Box3().setFromObject(x.root || x.group || x); const m = b.getCenter(new Vector3()), r = Math.max(b.getSize(new Vector3()).length() * 1.9, 0.1); p = [m.x + r * 0.5, m.y + r * 0.35, m.z + r * 0.8]; to = m.toArray(); }
    rt.render(rt.shoot({ id: 'p', f: 50, fstop: 0, keys: [{ t: 0, p, to }] }, 0.4, rt.cam, c.width / c.height), c.width, c.height);
    const k = document.createElement('canvas'), w = Math.min(c.width, c.height); k.width = k.height = 260; k.getContext('2d').drawImage(c, (c.width - w) / 2, (c.height - w) / 2, w, w, 0, 0, 260, 260); a.thumb = k.toDataURL('image/webp', 0.82); await store.saveAsset(a);
  } finally { rt.dispose(); studio.done?.(); }
}

const title = (n) => n.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
/** Decides what a dropped file is and stores it. Returns the stored asset. */
export async function importFile(file, want) {
  const ext = file.name.split('.').pop().toLowerCase();
  if (file.size > 400e6) throw new Error('الملف أكبر من ٤٠٠ ميغابايت');
  if (/^(js|mjs)$/.test(ext)) {
    if (file.size > 1024 * 1024) throw new Error('ملف الحزمة كبير جداً (الحد الأقصى ١ م.ب)');
    const code = await file.text(), id = uid('pk');
    const rec = packs.register(code, title(file.name), id, 'library');
    if (rec.error) { packs.remove(id); throw new Error('حزمة غير صالحة: ' + rec.error); }
    const a = { id, kind: 'physics', name: file.name, title: rec.name || title(file.name), code, hooks: Object.keys(rec.hooks), off: false, added: Date.now() };
    await store.saveAsset(a); await refresh(); return a;
  }
  if (/^(mp3|wav|m4a|ogg|aac|flac|webm)$/.test(ext)) return (await importAudio(file, title(file.name))).a;
  if (/^(hdr|jpg|jpeg|png|webp)$/.test(ext)) { const a = { id: uid('pl'), kind: 'pano', name: file.name, title: title(file.name), blob: file, added: Date.now() }; if (ext !== 'hdr') { const b = await createImageBitmap(file); if (Math.abs(b.width / b.height - 2) > 0.05) throw new Error('صورة المكان يجب أن تكون بانورامية بنسبة 2:1'); } return store.saveAsset(a); }
  if (!/^(glb|gltf|fbx|vrm|obj|bvh)$/.test(ext)) throw new Error('الصيغ المدعومة: GLB، FBX، VRM، OBJ، BVH، HDR، صور بانورامية، ملفات صوت');
  const f = await parseFile(file.name, await file.arrayBuffer()); let meshes = 0, skinned = 0, tris = 0; f.scene.traverse((o) => { if (o.isMesh) { meshes++; if (o.isSkinnedMesh) skinned++; tris += (o.geometry.index?.count || o.geometry.attributes.position.count) / 3; } });
  const base = { name: file.name, title: title(file.name), blob: file, added: Date.now(), tris: Math.round(tris) };
  if (want === 'skeleton') { const rig = probeRig(f.scene); if (!rig.human) throw new Error('هذا الملف لا يحتوي على هيكل بشري مكتمل الربط' + (rig.missing.length ? ' — ينقصه: ' + rig.missing.join('، ') : '')); const a = { id: uid('sk'), kind: 'skeleton', ...base, bones: rig.nodes.length, conv: rig.convention, missing: rig.missing, roles: roleNames(rig) }; await store.saveAsset(a); await refresh(); return a; }
  if (skinned && want !== 'prop' && want !== 'place') { const m = new CharacterModel('probe', f.scene); const rig = m.rig(); const a = { id: uid('ch'), kind: 'character', ...base, sex: 'm', map: {}, bones: rig.nodes.length, conv: rig.convention, missing: rig.missing, clips: f.animations.length }; await store.saveAsset(a); if (f.animations.length && rig.human) { const g = await parseFile(file.name, await file.arrayBuffer()); await addUserPack(a.id, g.scene, g.animations, { file: a.title }); } return a; }
  if (f.animations.length && want !== 'prop' && want !== 'place') { const a = { id: uid('mo'), kind: 'motion', ...base }; const got = await addUserPack(a.id, f.scene, f.animations, { file: a.title }); if (!got.length) throw new Error('لم يُعثر على هيكل بشري في ملف الحركة'); await store.saveAsset(a); a.count = got.length; return a; }
  if (!meshes) throw new Error('الملف لا يحتوي على مجسمات أو حركات'); return store.saveAsset({ id: uid(want === 'place' ? 'pl' : 'pr'), kind: want === 'place' ? 'place' : 'prop', ...base });
}
export async function togglePack(asset) { asset.off = !asset.off; await store.saveAsset(asset); packs.setOff(asset.id, asset.off); await refresh(); }
/** Applies an imported skeleton to a chosen character, creating a new character asset from it. */
export async function applySkeletonFlow(skel) {
  const t = await choose('character', `تطبيق هيكل «${skel.title}» على شخصية`);
  if (!t) return;
  toast('جارٍ تطبيق الهيكل على ' + t.name + '…', 'ok');
  try {
    const { scene, sex, map } = await characterScene(t, (id) => store.asset(id));
    const skelScene = (await parseFile(skel.name, await skel.blob.arrayBuffer())).scene;
    const r = await rebuildWithSkeleton(scene, skelScene, map || {});
    const a = { id: uid('ch'), kind: 'character', name: `${t.id || 'char'}-rig.glb`, title: `${t.name} · هيكل ${skel.title}`, blob: r.blob, sex: sex || 'm', map: {}, bones: r.bones, conv: 'هيكل مستورد', missing: r.missing, clips: 0, added: Date.now(), rigFrom: skel.title };
    await store.saveAsset(a); await refresh();
    if (studio) await portrait(a).catch((e) => console.warn('portrait', e));
    toast(`أُنشئت «${a.title}» — ${r.bones} عظمة بهيكل مستورد، وتعمل مع كل الحركات والفيزياء`, 'ok');
  } catch (e) { console.error(e); toast('تعذر تطبيق الهيكل: ' + e.message, 'bad'); }
}
export async function importMany(files, want) { const out = []; for (const f of files) { toast(`استيراد ${f.name}…`); try { const a = await importFile(f, want); out.push(a); toast(a.kind === 'character' ? (a.missing.length ? `أُضيفت الشخصية، وينقصها ربط ${a.missing.length} من العظام` : `أُضيفت الشخصية: ${a.bones} عظمة (${a.conv})`) : a.kind === 'physics' ? `حزمة فيزياء جاهزة: ${a.title} (${(a.hooks || []).join('، ')}) — فعّلها بزر الطاقة` : a.kind === 'skeleton' ? `هيكل عظمي مستورد: ${a.bones} عظمة (${a.conv}) — طبّقه من بطاقته على أي شخصية` : `أُضيف: ${a.title || a.name}`, a.missing?.length ? 'warn' : 'ok'); } catch (e) { console.error(e); toast(`${f.name}: ${e.message}`, 'bad'); } } if (studio) for (const a of out) if (a.kind === 'character' || a.kind === 'prop') await portrait(a).catch((e) => console.warn('portrait', e)); await refresh(); return out; }

const thumb = (src, ic) => { const b = h('span.th', icon(ic)); if (src) { const i = h('img', { src, loading: 'lazy', alt: '', onload: () => b.classList.add('ok'), onerror: () => i.remove() }); b.append(i); } return b; };
export const KIND = { character: ['person-standing', 'شخصيات'], place: ['map-pin', 'أماكن'], prop: ['box', 'أغراض وأثاث'], motion: ['activity', 'حركات'], audio: ['music', 'أصوات'], physics: ['atom', 'حزم الفيزياء'], skeleton: ['bone', 'هياكل عظمية'] };
export function items(kind) {
  const my = (k) => mine.filter((a) => a.kind === k || (k === 'place' && a.kind === 'pano')).map((a) => ({ id: a.id, name: a.title || a.name, sub: a.kind === 'character' ? `${a.conv} · ${a.bones} عظمة` : a.kind === 'skeleton' ? `${a.bones} عظمة · ${a.conv}` : a.kind === 'physics' ? ((a.hooks || []).join(' + ') || 'حزمة فيزياء') : 'من ملفاتك', group: 'مستوردة', user: a, warn: a.missing?.length || null, thumb: a.thumb }));
  if (kind === 'character') return [...my(kind), ...CHARACTERS.map((c) => ({ id: c.id, name: c.name, sub: c.role, thumb: c.thumb, group: c.tags[0], tags: c.tags, src: c.source }))];
  if (kind === 'place') return [...my(kind), ...PLACES.map((c) => ({ id: c.id, name: c.name, sub: c.type === 'pano' ? 'موقع مصوّر ٣٦٠' : c.type === 'model' ? 'مدينة ثلاثية الأبعاد' : c.type === 'set' ? 'ديكور قابل للتعديل' : 'خلفية محايدة', thumb: c.thumb, group: c.kind, src: c.source }))];
  if (kind === 'prop') return [...my(kind), ...PROPS.map((c) => ({ id: c.id, name: c.name, sub: '', thumb: c.thumb, group: c.kind, src: c.source }))];
  if (kind === 'motion') return motions().map((c) => ({ id: c.id, name: c.name, sub: c.loop ? 'متكررة' : 'مرة واحدة', group: CLIP_CATEGORIES.find((x) => x[0] === c.cat)?.[1] || 'مستوردة' }));
  if (kind === 'physics' || kind === 'skeleton') return my(kind);
  const len = (x) => `${x < 10 ? +x.toFixed(1) : Math.round(x)} ث`;
  return [...my('audio').map((a) => ({ ...a, dur: a.user.dur })), ...SOUNDS.map((x) => ({ id: x.id, name: x.name, sub: x.loop ? 'متكرر' : len(x.dur), group: SOUND_GROUPS[x.cat], dur: x.dur, loop: x.loop, cat: x.cat, src: 'CC0' }))];
}
const ACCEPT = { character: '.glb,.gltf,.fbx,.vrm', place: '.glb,.gltf,.fbx,.obj,.hdr,.jpg,.jpeg,.png,.webp', prop: '.glb,.gltf,.fbx,.obj', motion: '.fbx,.glb,.bvh', audio: 'audio/*', physics: '.js,.mjs', skeleton: '.glb,.gltf,.fbx,.vrm' };
const HELP = { character: 'GLB أو FBX أو VRM بهيكل عظمي (Mixamo، Unreal، Character Creator، VRM…)', place: 'مجسم GLB/FBX أو بانوراما 360 بصيغة HDR/JPG', prop: 'GLB أو FBX أو OBJ', motion: 'FBX من Mixamo أو GLB أو BVH: تُنقل الحركة تلقائياً لأي شخصية', audio: 'MP3 أو WAV أو M4A', physics: 'ملف JavaScript يستدعي StudioPhysics.register — الدليل في الأعلى يشرح لأي نموذج كيف يكتب حزمة تحسين', skeleton: 'ملف GLB/FBX/VRM بهيكل عظمي بشري (بمجسّم أو بدونه)، ثم طبّقه على أي شخصية من بطاقته' };

/** Grid with search, groups and import. `on(item)` when a card is chosen; `acts(item)` optional extra buttons. */
export function browser(kind, { on, acts, empty, onimport } = {}) {
  const root = h('div.browser'); let q = '', g = 'الكل'; const grid = h('div.grid.' + kind);
  const draw = () => { const all = items(kind); const groups = ['الكل', ...new Set(all.flatMap((a) => a.tags || [a.group]))]; if (!groups.includes(g)) g = 'الكل'; put(chips, groups.length > 2 && groups.map((x) => h('button.chip', { type: 'button', 'aria-pressed': String(x === g), onclick: () => { g = x; draw(); } }, x)));
    const list = all.filter((a) => (g === 'الكل' || a.group === g || a.tags?.includes(g)) && (!q || (a.name + ' ' + a.sub + ' ' + a.id).toLowerCase().includes(q.toLowerCase())));
    put(grid, list.map((a) => h('div.card', { title: a.src || '' }, h('button.hit', { type: 'button', 'aria-label': a.name, onclick: () => on?.(a) }, kind !== 'motion' && kind !== 'audio' && thumb(a.thumb, KIND[kind][0]), (kind === 'motion' || kind === 'audio') && icon(KIND[kind][0]), h('b', a.name), a.sub && h('small', a.sub), a.warn && h('small.warn', 'عظام غير مربوطة')), (acts || a.user || kind === 'audio' || kindActs(a).length) && h('div.cacts', acts?.(a), ...kindActs(a), kind === 'audio' && ib('play', 'استمع', (e) => hear(a.id, e.currentTarget)), a.user && ib('trash-2', 'حذف', async () => { if (await ask('حذف الملف', `سيُحذف «${a.name}» من هذا الجهاز، وستفقده المشاهد التي تستخدمه.`)) { await store.removeAsset(a.id); await refresh(); draw(); } }))))); if (!list.length) add(grid, [h('p.empty', empty || (q ? 'لا توجد نتائج.' : 'لم تستورد شيئاً بعد.'))]); };
  const kindActs = (a) => {
    if (!a.user) return [];
    if (kind === 'physics') return [btn(a.user.off ? 'تفعيل الحزمة' : 'إيقاف الحزمة', 'power', async () => { await togglePack(a.user); draw(); toast(a.user.off ? 'عُطّلت الحزمة' : 'فُعّلت الحزمة — ستُعاد خَبز الفيزياء عند الحاجة', 'ok'); }, { cls: a.user.off ? 'btn.sm' : 'btn.sm on' })];
    if (kind === 'skeleton') return [btn('تطبيق على شخصية', 'bone', () => applySkeletonFlow(a.user), { cls: 'btn.sm' })];
    return [];
  };
  const chips = h('div.chips'); const doImport = async (files) => { const r = await importMany(files, kind === 'place' ? 'place' : kind === 'prop' ? 'prop' : kind === 'physics' ? 'physics' : kind === 'skeleton' ? 'skeleton' : null); draw(); if (r.length) onimport?.(r[r.length - 1]); return r; };
  put(root, h('div.btools', h('label.search', icon('search'), h('input', { type: 'search', placeholder: 'بحث', 'aria-label': 'بحث', oninput: (e) => { q = e.target.value; draw(); } })), btn('استيراد', 'file-up', async () => doImport(await pick(ACCEPT[kind], true)), { cls: 'btn', title: HELP[kind] }), kind === 'physics' && btn('دليل الفيزياء للنماذج', 'book-open', () => physicsGuideDialog(), { cls: 'btn' })), chips, grid, h('p.hint', 'للاستيراد: ' + HELP[kind] + '. يمكنك أيضاً إفلات الملف هنا.'));
  root.addEventListener('dragover', (e) => { e.preventDefault(); root.classList.add('drop'); }); root.addEventListener('dragleave', () => root.classList.remove('drop')); root.addEventListener('drop', (e) => { e.preventDefault(); root.classList.remove('drop'); if (e.dataTransfer.files.length) doImport([...e.dataTransfer.files]); }); root.draw = draw; draw(); return root;
}
export function choose(kind, heading) { return new Promise((ok) => { let v = null; const m = modal(heading, browser(kind, { on: (a) => { v = a; m.close(); } }), { wide: true, onclose: () => ok(v) }); }); }
let heard = null;
/** Plays a sound from the list; a second press, or another sound, stops it. */
async function hear(id) { const same = heard?.id === id; try { heard?.s?.stop(); } catch { /* ended */ } if (same) { heard = null; return; } const me = heard = { id }; const s = await preview(id); if (heard !== me) return s?.stop(); me.s = s; if (s) s.onended = () => { if (heard === me) heard = null; }; }
export async function preview(id) { const b = await buffer(id); if (!b) return; const c = audioCtx(); if (c.state === 'suspended') await c.resume(); const s = c.createBufferSource(); s.buffer = b; s.connect(c.destination); s.start(); return s; }

/** Manual bone mapping for rigs whose names are not recognised. */
export function mapDialog(asset, rig, done) {
  const roles = ['hips', 'spine', 'chest', 'upperChest', 'neck', 'head', ...['L', 'R'].flatMap((s) => ['shoulder', 'upperArm', 'foreArm', 'hand', 'thigh', 'calf', 'foot', 'toe'].map((r) => r + s))]; const map = { ...(asset.map || {}) }; const names = rig.nodes.map((n) => n.name);
  const m = modal('ربط العظام', h('div', h('p.hint', 'اختر العظمة المقابلة لكل جزء. الأجزاء الفارغة لم يتعرف عليها النظام.'), h('div.map', roles.map((r) => F.select(roleLabel(r), map[r] || rig.roles[r]?.name || '', [['', '— غير مربوطة —'], ...names.map((n) => [n, n])], (v) => { map[r] = v; })))), { wide: true, actions: [btn('حفظ الربط', 'check', async () => { asset.map = Object.fromEntries(Object.entries(map).filter(([, v]) => v)); await store.saveAsset(asset); m.close(); done(); }, { cls: 'btn.primary' })] });
}
