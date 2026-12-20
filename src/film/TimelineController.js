import { clamp, lerp, smooth, easeIO, rng, SEED, FPS } from './config.js';

// ── Master timeline ────────────────────────────────────────────────────────
// Every character is driven by absolute keyframes [frame, x, z, action].
// State at ANY frame is computed analytically (catmull-free, smoothstep
// segments) — seeking to frame N never requires simulating frames < N,
// and the same frame always produces the same state (locked seed).
//
// Actions: idle | walk | run | crouch | aim | fire | fall | down | drag | wounded
// Phase map (frames @24fps):
//   P1 Discovery      0–1439    P4 Turning point 4320–5759
//   P2 First contact  1440–2879 P5 Final duel    5760–7199
//   P3 Spread         2880–4319

const R = (f, x, z, a = 'idle') => [f, x, z, a];
export const CHARACTERS = [
  // ── RED faction (dark red), enters from the west / bed side ──
  { id: 'red-leader', team: 'red', role: 'leader', name: 'قائد الأحمر', keys: [
    R(0,-150,150,'idle'), R(500,-148,148,'aim'), R(900,-120,120,'walk'), R(1440,-95,95,'walk'),
    R(1700,-80,80,'fire'), R(2100,-70,60,'crouch'), R(2500,-60,40,'run'), R(2900,-70,-10,'run'),
    R(3300,-60,-60,'fire'), R(3800,-40,-40,'walk'), R(4200,-20,-20,'fire'), R(4600,-35,0,'crouch'),
    R(5000,-30,20,'walk'), R(5400,-15,35,'aim'), R(5760,-12,40,'aim'), R(6100,-6,30,'fire'),
    R(6400,0,22,'aim'), R(6700,2,20,'idle'), R(7199,2,20,'idle') ] },
  { id: 'red-1', team: 'red', role: 'rifle', name: 'أحمر ١', keys: [
    R(0,-160,120,'idle'), R(900,-130,100,'walk'), R(1440,-100,80,'walk'), R(1750,-85,70,'fire'),
    R(2200,-75,55,'crouch'), R(2600,-55,20,'run'), R(3000,-50,-30,'fire'), R(3500,-45,-70,'fire'),
    R(3600,-45,-70,'fall'), R(3650,-45,-70,'down'), R(4300,-45,-70,'down'), R(4700,-52,-55,'drag'),
    R(5400,-70,-30,'wounded'), R(7199,-70,-30,'wounded') ] },
  { id: 'red-2', team: 'red', role: 'rifle', name: 'أحمر ٢', keys: [
    R(0,-140,175,'idle'), R(900,-115,140,'walk'), R(1440,-90,110,'fire'), R(2000,-80,95,'fire'),
    R(2500,-60,70,'run'), R(3000,-45,30,'run'), R(3400,-30,10,'crouch'), R(3900,-25,35,'fire'),
    R(4400,-40,55,'walk'), R(4900,-35,60,'fire'), R(5400,-25,50,'crouch'), R(5900,-18,45,'fire'),
    R(6400,-10,38,'aim'), R(6800,-8,36,'idle'), R(7199,-8,36,'idle') ] },
  { id: 'red-3', team: 'red', role: 'heavy', name: 'أحمر ثقيل', keys: [
    R(0,-165,90,'idle'), R(1000,-140,80,'walk'), R(1600,-110,65,'walk'), R(2000,-95,60,'fire'),
    R(2600,-85,45,'crouch'), R(3100,-70,10,'walk'), R(3600,-55,-20,'fire'), R(4200,-45,5,'fire'),
    R(4800,-55,20,'walk'), R(5300,-40,35,'fire'), R(5800,-28,40,'fire'), R(6300,-20,34,'aim'),
    R(6800,-16,32,'idle'), R(7199,-16,32,'idle') ] },
  { id: 'red-medic', team: 'red', role: 'medic', name: 'مسعف الأحمر', keys: [
    R(0,-135,200,'idle'), R(1000,-120,160,'walk'), R(1600,-100,120,'crouch'), R(2400,-90,90,'walk'),
    R(3000,-70,40,'run'), R(3600,-60,-10,'crouch'), R(4300,-55,-40,'run'), R(4700,-52,-55,'drag'),
    R(5400,-68,-32,'crouch'), R(6200,-60,-20,'crouch'), R(7199,-60,-20,'crouch') ] },
  // ── BLUE faction (dark blue), holds the east / desk side ──
  { id: 'blue-leader', team: 'blue', role: 'leader', name: 'قائد الأزرق', keys: [
    R(0,150,130,'idle'), R(600,148,128,'aim'), R(1000,125,105,'walk'), R(1440,100,85,'walk'),
    R(1750,85,70,'fire'), R(2200,75,60,'crouch'), R(2600,60,35,'run'), R(3000,55,0,'fire'),
    R(3500,45,-30,'walk'), R(4000,35,-5,'fire'), R(4500,50,15,'walk'), R(5000,35,30,'run'),
    R(5400,18,38,'aim'), R(5760,14,42,'aim'), R(6100,8,32,'fire'), R(6400,4,24,'aim'),
    R(6700,4,22,'idle'), R(7199,4,22,'idle') ] },
  { id: 'blue-1', team: 'blue', role: 'rifle', name: 'أزرق ١', keys: [
    R(0,160,100,'idle'), R(1000,130,85,'walk'), R(1500,105,70,'fire'), R(2100,90,60,'fire'),
    R(2500,75,45,'crouch'), R(2700,75,45,'fall'), R(2800,75,45,'down'), R(7199,75,45,'down') ] },
  { id: 'blue-2', team: 'blue', role: 'rifle', name: 'أزرق ٢', keys: [
    R(0,140,160,'idle'), R(1000,115,130,'walk'), R(1500,95,105,'fire'), R(2100,85,90,'crouch'),
    R(2600,65,60,'run'), R(3100,50,30,'fire'), R(3700,40,45,'run'), R(4200,45,60,'fire'),
    R(4800,35,55,'walk'), R(5300,25,48,'fire'), R(5900,18,44,'fire'), R(6400,10,36,'aim'),
    R(6800,9,34,'idle'), R(7199,9,34,'idle') ] },
  { id: 'blue-3', team: 'blue', role: 'heavy', name: 'أزرق ثقيل', keys: [
    R(0,165,70,'idle'), R(1100,140,60,'walk'), R(1700,115,55,'fire'), R(2300,100,50,'crouch'),
    R(2900,80,30,'walk'), R(3400,65,10,'fire'), R(4000,55,25,'fire'), R(4600,65,40,'walk'),
    R(5200,45,42,'fire'), R(5800,30,40,'fire'), R(6300,20,33,'aim'), R(6800,17,31,'idle'),
    R(7199,17,31,'idle') ] },
  { id: 'blue-medic', team: 'blue', role: 'medic', name: 'مسعف الأزرق', keys: [
    R(0,135,185,'idle'), R(1100,120,150,'walk'), R(1800,100,110,'crouch'), R(2500,88,70,'run'),
    R(2750,80,50,'crouch'), R(3400,70,55,'crouch'), R(4200,60,60,'crouch'), R(5000,50,55,'crouch'),
    R(5800,40,50,'crouch'), R(6600,35,45,'crouch'), R(7199,35,45,'crouch') ] },
];

// Position/heading/action of character `c` at frame `f` — pure function.
export function charState(c, f) {
  const k = c.keys;
  if (f <= k[0][0]) return { x: k[0][1], z: k[0][2], action: k[0][3], speed: 0, heading: c.team === 'red' ? Math.PI / 2 : -Math.PI / 2 };
  for (let i = 0; i < k.length - 1; i++) {
    const a = k[i], b = k[i + 1];
    if (f >= a[0] && f <= b[0]) {
      const span = Math.max(1, b[0] - a[0]);
      const t = easeIO(clamp((f - a[0]) / span, 0, 1));
      const x = lerp(a[1], b[1], t), z = lerp(a[2], b[2], t);
      const dist = Math.hypot(b[1] - a[1], b[2] - a[2]);
      const speed = dist / (span / FPS); // cm/s
      // Action of the segment we're travelling INTO dominates late in segment.
      const action = (f - a[0]) / span < 0.25 ? a[3] : b[3];
      const moving = dist > 1 && !['down', 'wounded', 'fall'].includes(action);
      const heading = dist > 0.5 ? Math.atan2(b[1] - a[1], b[2] - a[2]) : (c.team === 'red' ? Math.PI / 2 : -Math.PI / 2);
      return { x, z, action: moving && ['idle', 'aim'].includes(action) ? (speed > 22 ? 'run' : 'walk') : action, speed: moving ? speed : 0, heading };
    }
  }
  const last = k[k.length - 1];
  return { x: last[1], z: last[2], action: last[3], speed: 0, heading: c.team === 'red' ? Math.PI / 2 : -Math.PI / 2 };
}

// ── Combat event schedule (shared verbatim with the audio renderer) ──────
// Explosions: frame, position (cm), power 0..1
export const EXPLOSIONS = [
  { f: 2350, x: -20, z: 60, p: .45 }, { f: 3050, x: 30, z: -10, p: .5 },
  { f: 3560, x: -55, z: -65, p: .65 }, { f: 4150, x: 60, z: 20, p: .55 },
  { f: 4710, x: 95, z: -60, p: .7 },  { f: 5120, x: 10, z: 55, p: .5 },
  { f: 5410, x: 0, z: 30, p: .9 },   { f: 5980, x: 0, z: 28, p: .55 },
  { f: 6360, x: 2, z: 26, p: 1.0 },  { f: 6620, x: -5, z: 40, p: .4 },
];
// Shot bursts: generated deterministically — shooter fires at an opponent.
export const SHOTS = (() => {
  const out = []; const rand = rng(SEED + 42);
  const windows = [ [1500, 2850], [2950, 4300], [4400, 5350], [5450, 6300] ];
  for (const [a, b] of windows) {
    let f = a + Math.floor(rand() * 60);
    while (f < b) {
      const shooter = Math.floor(rand() * CHARACTERS.length);
      const foes = CHARACTERS.map((c, i) => [c, i]).filter(([c]) => c.team !== CHARACTERS[shooter].team);
      const target = foes[Math.floor(rand() * foes.length)][1];
      const burst = 2 + Math.floor(rand() * 4);
      for (let s = 0; s < burst; s++) out.push({ f: f + s * 4, from: shooter, to: target });
      f += 55 + Math.floor(rand() * 170);
    }
  }
  return out.sort((x, y) => x.f - y.f);
})();
export const PHASES = [
  { name: '٠١ · اكتشاف ساحة المعركة', from: 0, to: 1439 },
  { name: '٠٢ · بداية الاشتباك', from: 1440, to: 2879 },
  { name: '٠٣ · انتشار الحرب', from: 2880, to: 4319 },
  { name: '٠٤ · تحوّل الموازين', from: 4320, to: 5759 },
  { name: '٠٥ · المواجهة النهائية', from: 5760, to: 7199 },
];
export const phaseAt = f => PHASES.find(p => f >= p.from && f <= p.to) || PHASES[0];
export { smooth, clamp, lerp };
