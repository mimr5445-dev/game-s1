// Complete scenes to open and change.
import { newProject, newScene, uid } from '../store.js';
const mk = (t, p, yaw, o = {}) => ({ id: uid('m'), t, p, yaw, ...o });
const clip = (c, t, dur, o = {}) => ({ id: uid('m'), clip: c, t, dur, fi: 0.3, fo: 0.35, ...o });
const line = (t, dur, text) => ({ id: uid('n'), t, dur, text });
const look = (t, dur, id, w = 1) => ({ id: uid('l'), t, dur, to: id === 'cam' ? { k: 'cam' } : { k: 'actor', id }, w });
const face = (t, dur, e, w = 1) => ({ id: uid('f'), t, dur, e, w });
const actor = (id, asset, name, marks, o = {}) => ({ id, name, asset, idle: 'idle_breathe', marks, clips: [], lines: [], face: [], look: [], reach: [], phys: [], pose: [], ...o });
const cam = (id, name, f, fstop, keys, o = {}) => ({ id, name, f, fstop, keys: keys.map(([t, p, to, x]) => ({ id: uid('k'), t, p, to, ...x })), ...o });
const cut = (t, c) => ({ id: uid('x'), t, cam: c });
const film = (title, scenes) => { const p = newProject(title); p.scenes = scenes; return p; };
const scene = (name, place, o) => ({ ...newScene(name, place), ...o });
const yawTo = (a, b) => Math.atan2(b[0] - a[0], b[2] - a[2]);

/** Two friends meet on the city street in the evening. */
function street() {
  const X = -20, Y = 0.18, Z = 9.2; const at = (x, z) => [X + x, Y, Z + z]; const s1 = at(-0.45, 0), l1 = at(0.55, 0.15), l0 = at(5.5, 2.6); const a = 'salem', b = 'maryam';
  return film('لقاء في المدينة', [scene('الشارع', 'bistro-sunset', { dur: 16, fadeIn: 1, fadeOut: 0.8, bars: '2.39', grade: { look: 'cinema' }, actors: [
    actor(a, 'Male_Adult_01', 'آدم', [mk(0, s1, yawTo(s1, l1))], { clips: [clip('idle_look_around', 0, 3.6), clip('wave', 3.8, 2.2, { mask: 'upper' }), clip('talk_2', 6.2, 3.2), clip('listen', 9.6, 3.2), clip('talk', 12.9, 2.6)], look: [look(3.2, 12.8, b)], lines: [line(6.3, 2.6, 'تأخرتِ! ظننت أنك لن تأتي.'), line(13, 2.2, 'المهم أنك وصلتِ.')], face: [face(3.5, 3, 'smile'), face(12.6, 3, 'happy', 0.7)] }),
    actor(b, 'Female_Adult_06', 'هدى', [mk(0, l0, undefined, { gait: 'walk' }), mk(5.4, l1, yawTo(l1, s1))], { clips: [clip('listen', 6.2, 3.2), clip('talk_relaxed', 9.6, 3.2), clip('listen_accept', 13, 2.4)], look: [look(4, 12, a)], lines: [line(9.7, 2.8, 'الطريق كان طويلاً، لكنني وعدتك.')], face: [face(5, 4, 'smile'), face(12, 4, 'smile', 0.8)] }),
  ], cams: [cam('c1', 'واسعة', 32, 4, [[0, [X - 3.6, Y + 1.5, Z + 4.6], [X + 0.6, Y + 1.15, Z + 0.3]], [6, [X - 2.4, Y + 1.5, Z + 3.4], [X + 0.2, Y + 1.2, Z + 0.1]]]), cam('c2', 'آدم', 65, 2, [[6, [X + 1.4, Y + 1.66, Z + 1.35], [X - 0.42, Y + 1.63, Z + 0.02]]], { focusOn: a }), cam('c3', 'هدى', 65, 2, [[9.4, [X - 1.35, Y + 1.62, Z + 1.35], [X + 0.52, Y + 1.56, Z + 0.15]]], { focusOn: b }), cam('c4', 'ثنائية', 45, 2.8, [[12.6, [X + 0.1, Y + 1.5, Z + 3.4], [X + 0.05, Y + 1.35, Z]], [16, [X + 0.1, Y + 1.6, Z + 4.2], [X + 0.05, Y + 1.3, Z]]])], cuts: [cut(0, 'c1'), cut(6, 'c2'), cut(9.4, 'c3'), cut(12.7, 'c4')], titles: [{ id: uid('t'), t: 0.8, dur: 3, text: 'لقاء في المدينة', style: 'title', size: 0.9 }] })]);
}
/** A detective questions a nervous witness. */
function office() {
  const a = 'det', b = 'wit', A = [0.95, 0, 0.35], B = [-0.35, 0, 0.7];
  return film('الشاهد', [scene('مكتب التحقيق', 'set-office', { dur: 15, fadeIn: 0.8, fadeOut: 1, bars: '2', grade: { look: 'cinema' }, lights: [{ id: uid('l'), name: 'كشاف علوي', kind: 'spot', on: true, color: '#ffe3c2', i: 20, p: [0.3, 2.5, 0.9], to: [0.3, 1.1, 0.5], angle: 42, soft: 0.8 }], actors: [
    actor(a, 'Police_Male_03', 'الضابط', [mk(0, A, yawTo(A, B))], { clips: [clip('talk_relaxed', 0.6, 3), clip('listen', 3.8, 4), clip('talk_angry', 8, 3), clip('idle', 11.2, 3.8)], look: [look(0, 15, b)], lines: [line(0.8, 2.6, 'أين كنت ليلة أمس؟'), line(8.1, 2.5, 'رآك ثلاثة أشخاص هناك!')], face: [face(7.8, 6, 'angry', 0.8)] }),
    actor(b, 'Male_Adult_04', 'كريم', [mk(0, B, yawTo(B, A))], { idle: 'idle_nervous', clips: [clip('talk_nervous', 4, 3.4), clip('idle_nervous', 7.6, 3.4), clip('scratch_head', 11, 3, { mask: 'upper' })], look: [look(0, 3.5, a), look(4.6, 6, a), look(11.2, 3.6, 'cam', 0.5)], lines: [line(4.2, 2.8, 'في البيت... لم أخرج أبداً.')], face: [face(3, 5, 'afraid', 0.55), face(8, 7, 'afraid', 0.9)] }),
  ], cams: [cam('c1', 'ثنائية', 32, 4, [[0, [-1.6, 1.55, 2.6], [0.35, 1.2, 0.4]], [4, [-1.15, 1.5, 2.45], [0.35, 1.25, 0.4]]]), cam('c2', 'كريم', 60, 2, [[3.9, [1.2, 1.64, 1.8], [-0.33, 1.6, 0.7]], [8, [1.05, 1.62, 1.65], [-0.33, 1.61, 0.7]]], { focusOn: b }), cam('c3', 'الضابط من أسفل', 45, 2.8, [[7.9, [-0.6, 1.15, 1.7], [0.93, 1.6, 0.36]]], { focusOn: a, shake: 0.5 }), cam('c4', 'العينان', 100, 2, [[11, [0.95, 1.62, 1.85], [-0.33, 1.63, 0.71]], [15, [0.8, 1.62, 1.7], [-0.33, 1.63, 0.71]]], { focusOn: b })], cuts: [cut(0, 'c1'), cut(3.9, 'c2'), cut(7.9, 'c3'), cut(11, 'c4')] })]);
}
/** A chase that ends in a fight; the last fall is simulated. */
function fight() {
  const a = 'omar', b = 'thug';
  return film('المستودع', [scene('المواجهة', 'set-warehouse', { dur: 12, fadeIn: 0.4, fadeOut: 0.8, bars: '2.39', grade: { look: 'cinema', vig: 0.35 }, actors: [
    actor(a, 'Male_Adult_08', 'عمر', [mk(0, [-4.6, 0, 2.4], undefined, { gait: 'run' }), mk(2.1, [-0.35, 0, 1.2], Math.PI / 2 + 0.1)], { idle: 'fighting-idle', clips: [clip('punch-cross', 3.6, 1.1, { fi: 0.1 }), clip('kick-roundhouse', 5.9, 1.5, { fi: 0.12 }), clip('idle', 8.4, 3.6, { fi: 0.6 })], look: [look(2, 10, b)], face: [face(2, 7, 'angry')] }),
    actor(b, 'Business_Male_01', 'الخصم', [mk(0, [0.42, 0, 1.12], -Math.PI / 2 + 0.05)], { idle: 'fighting-idle', clips: [clip('hit-head', 4.0, 0.9, { fi: 0.08 })], look: [look(0, 6, a)], face: [face(0, 4, 'angry'), face(4, 8, 'pain')], phys: [{ id: uid('p'), t: 6.45, dur: 10, part: 'upperChest', force: 240, dir: [0.1, 0.22, -1], tone: 0.2 }] }),
  ], props: [{ id: uid('p'), name: 'صندوق', asset: 'cardboard_box_01', p: [-0.75, 0, -2.0], r: [0, 0.4, 0], s: 1.5, dyn: { t: 6.3, v: [0, 0, 0], mass: 2 } }, { id: uid('p'), name: 'صندوق علوي', asset: 'cardboard_box_01', p: [-0.73, 0.5, -2.02], r: [0, 1.1, 0], s: 1.2, dyn: { t: 6.3, v: [0, 0, 0], mass: 1.5 } }], cams: [cam('c1', 'ترافقه', 28, 4, [[0, [-6.2, 1.5, 4.2], [-4.4, 1.1, 2.4]]], { follow: a, shake: 1.4 }), cam('c2', 'اللكمة', 40, 2.8, [[2.1, [0.2, 1.5, 3.7], [0.2, 1.25, 1.1]], [5, [0.5, 1.5, 3.3], [0.25, 1.3, 1.1]]], { shake: 0.8 }), cam('c3', 'الركلة', 24, 4, [[5, [1.7, 0.75, 3.9], [0.15, 1.15, 1.1]], [6.4, [1.75, 0.8, 3.8], [0.2, 1.1, 1]], [7.1, [1.9, 0.85, 3.6], [0.4, 0.6, -1.2]]], { shake: 1 }), cam('c4', 'النهاية', 24, 4, [[8.2, [2.6, 0.5, -2.6], [-0.8, 0.8, -1.05]], [12, [2.9, 1.0, -2.6], [-0.8, 0.75, -1.05]]])], cuts: [cut(0, 'c1'), cut(2.1, 'c2'), cut(5, 'c3'), cut(8.2, 'c4')] })]);
}
/** The camera department on show: one walk through the city, told only with camera work. */
function cinema() {
  const X = -20, Y = 0.18, Z = 9.2, at = (x, z) => [X + x, Y, Z + z]; const a = 'nada'; const start = at(5.5, 2.6), stop = at(0.55, 0.15); const mv = (k, t, dur, o = {}) => ({ id: uid('v'), k, t, dur, amt: 1, ...o }); const to = (k, d) => ({ tr: { k, d } });
  return film('درس في الكاميرا', [scene('لغة الكاميرا', 'bistro-sunset', { dur: 20.4, fadeIn: 0.8, fadeOut: 1.4, bars: '2.39', grade: { look: 'cinema', stock: '35', shutter: 180 }, time: [{ id: uid('w'), t: 9.2, dur: 3.4, rate: 0, ramp: 0.3 }], actors: [
    actor(a, 'Female_Adult_06', 'ندى', [mk(0, start, undefined, { gait: 'walk' }), mk(6.4, stop, 0.5)], { clips: [clip('idle_look_around', 7.4, 4), clip('wave', 11.8, 2.2, { mask: 'upper' })], look: [look(12, 4, 'cam')], face: [face(7, 4, 'afraid', 0.3), face(11.4, 5, 'smile')] }),
  ], cams: [
    cam('k1', 'ستيديكام من خلفها', 32, 2.8, [[0, [X + 7, Y + 1.6, Z + 4], [X + 2, Y + 1.2, Z]]], { mount: { k: 'behind', id: a, d: 1, dir: 1 }, rig: 'steadi', shake: 0.7, focusOn: a }),
    cam('k2', 'أمامها تتراجع', 40, 2.2, [[2.8, [X, Y + 1.5, Z], [X + 3, Y + 1.4, Z + 1]]], { mount: { k: 'lead', id: a, d: 1, dir: 1 }, rig: 'steadi', shake: 0.6, focusOn: a, lens: 'anam' }),
    cam('k3', 'زوم الدوار', 50, 2.8, [[6, [X + 1.9, Y + 1.5, Z + 3.3], [X + 0.55, Y + 1.42, Z + 0.15]]], { focusOn: a, moves: [mv('dollyzoom', 6.2, 2.8, { dir: 1, amt: 0.9 })] }),
    cam('k4', 'لحظة مجمّدة', 32, 4, [[9.2, [X + 1.9, Y + 1.5, Z + 2.9], [X + 0.55, Y + 1.25, Z + 0.15]]], { focusOn: a, moves: [mv('orbit', 9.2, 3.5, { dir: 1, amt: 1.5 })] }),
    cam('k5', 'اقتراب', 65, 2, [[12.8, [X + 1.6, Y + 1.55, Z + 2.6], [X + 0.55, Y + 1.52, Z + 0.15]]], { focusOn: a, moves: [mv('push', 12.8, 3)] }),
    cam('k6', 'رحيل الدرون', 35, 5.6, [[15.6, [X + 3, Y + 1.5, Z + 3], [X + 0.55, Y + 1.1, Z + 0.15]]], { focusOn: a, moves: [mv('droneout', 15.6, 4.8)] }),
  ], cuts: [cut(0, 'k1'), { ...cut(2.8, 'k2') }, { ...cut(6, 'k3'), ...to('dissolve', 0.6) }, cut(9.2, 'k4'), { ...cut(12.8, 'k5'), ...to('whip', 0.4) }, { ...cut(15.6, 'k6'), ...to('dissolve', 0.8) }], titles: [{ id: uid('t'), t: 0.8, dur: 2, text: 'لغة الكاميرا', style: 'title', size: 0.9 }] })]);
}
/** A policeman chases a runner down the city street; three moving cameras tell it. */
function chase() {
  const X = -20, Y = 0.18, Z = 9.2; const at = (x, z) => [X + x, Y, Z + z]; const a = 'runner', b = 'cop';
  const sA = at(5.5, 2.6), mA = at(0.6, 0.2), eA = at(-4.8, -1.3), sB = at(8.2, 3.8), mB = at(2.4, 1.1), eB = at(-3.4, -0.5);
  return film('المطاردة', [scene('الشارع نهاراً', 'bistro-day', { dur: 7.4, fadeIn: 0.5, fadeOut: 1, bars: '2.39', grade: { look: 'cinema' }, actors: [
    actor(a, 'Male_Adult_15', 'الهارب', [mk(0, sA, undefined, { gait: 'run' }), mk(2.0, mA, yawTo(mA, eA), { gait: 'run' }), mk(4.1, eA, yawTo(mA, eA))]),
    actor(b, 'Police_Male_02', 'الشرطي', [mk(0, sB, undefined, { gait: 'run' }), mk(2.6, mB, yawTo(mB, eB), { gait: 'run' }), mk(5.0, eB, yawTo(mB, eB))], { look: [look(0, 7, a)], face: [face(0, 7, 'angry', 0.45)] }),
  ], cams: [cam('c1', 'تتبّع الهارب', 24, 4, [[0, [X + 7.9, Y + 1.9, Z + 6.3], [X + 5.2, Y + 1.2, Z + 2.4]]], { follow: a, shake: 1.2 }), cam('c2', 'أمامه تتراجع', 40, 2.2, [[2.6, [X + 2.2, Y + 1.5, Z + 1.7], [X + 0.6, Y + 1.3, Z + 0.2]]], { mount: { k: 'lead', id: a, d: 0.9, dir: 1 }, rig: 'steadi', shake: 0.6, focusOn: a }), cam('c3', 'الملاحق', 24, 4, [[4.6, [X + 3.4, Y + 1.35, Z + 3.6], [X + 1.4, Y + 1.2, Z + 0.7]]], { follow: b, shake: 1 })], cuts: [cut(0, 'c1'), cut(2.6, 'c2'), cut(4.6, 'c3')], titles: [{ id: uid('t'), t: 0.6, dur: 2.6, text: 'المطاردة', style: 'title', size: 0.9 }] })]);
}
export const TEMPLATES = [
  { id: 'tpl-cinema', name: 'درس في الكاميرا', about: 'ست حركات سينمائية جاهزة للفحص والتعديل', make: cinema },
  { id: 'tpl-street', name: 'لقاء في المدينة', about: 'حوار بين شخصين وقت الغروب', make: street },
  { id: 'tpl-office', name: 'الشاهد', about: 'تحقيق متوتر في مكتب', make: office },
  { id: 'tpl-fight', name: 'المستودع', about: 'قتال ينتهي بسقوط فيزيائي', make: fight },
  { id: 'tpl-chase', name: 'المطاردة', about: 'شرطي يلاحق هارباً في شارع المدينة', make: chase },
];
