// Dialogue and music: decoding, loudness envelopes for lip sync, playback in time with the film, and the final mix.
import { store, uid } from '../store.js';
import { film } from './cinema.js';
import { SOUND } from './sounds.js';
import { FACTS } from './facts.js';
import { Walk, autoGait } from './actor.js';
import { clipReady } from './clips.js';
import { CHARACTERS } from './catalog.js';
let ctx = null; export const audioCtx = () => (ctx ||= new AudioContext()); const bufs = new Map();
export async function buffer(id) { if (!bufs.has(id)) bufs.set(id, (async () => { const own = SOUND[id]; if (own) { const r = await fetch(own.url); if (!r.ok) throw new Error(id); return audioCtx().decodeAudioData(await r.arrayBuffer()); } const a = await store.asset(id); if (!a) return null; return audioCtx().decodeAudioData(await a.blob.arrayBuffer()); })().catch(() => null)); return bufs.get(id); }
/** Loudness 0..1, 40 values per second. */
export function envelope(b) { const d = b.getChannelData(0), n = Math.max(1, Math.floor(b.duration * 40)), s = Math.floor(d.length / n), o = []; let m = 0; for (let i = 0; i < n; i++) { let e = 0; for (let k = i * s; k < (i + 1) * s; k += 3) e += d[k] * d[k]; e = Math.sqrt(e / (s / 3)); o.push(e); m = Math.max(m, e); } return o.map((e) => +(m > 0.002 ? e / m : 0).toFixed(3)); }
export async function importAudio(file, name) { const a = { id: uid('au'), kind: 'audio', name: name || file.name || 'تسجيل', blob: file, added: Date.now() }; const b = await audioCtx().decodeAudioData(await file.arrayBuffer()); a.dur = b.duration; await store.saveAsset(a); bufs.set(a.id, Promise.resolve(b)); return { a, b }; }
// ---------- footsteps ----------
export const FLOORS = { stone: ['حجر', 4], concrete: ['خرسانة', 4], wood: ['خشب', 4], carpet: ['سجاد', 3], sand: ['رمل وحصى', 4], grass: ['عشب', 4] };
const QUIET = { 'walk-stealth': 0.35, 'crouch-walk': 0.45, stroll: 0.75, walk_slow: 0.75, 'walk-cautious': 0.5, 'run-stealth': 0.7 }, SILENT = /swim|crawl|climb|hang/;
/** When each foot of performer `a` lands, in performance time: [t, loudness]. Follows the same step cycle as the picture. */
function landings(a) {
  const w = new Walk(a.marks || []), o = [], end = Math.min(...(a.phys || []).map((p) => p.t), 1e9), sex = CHARACTERS.find((c) => c.id === a.asset)?.sex === 'f' ? 1 : 0; let cyc = 0;
  for (const s of w.seg) { if (!s.go) { cyc = 0; continue; } const g = s.gait && s.gait !== 'auto' ? s.gait : autoGait(s.v / (a.scale || 1)), F = FACTS[g]; if (!s.pre) cyc = 0; const L = (clipReady({ key: a.asset }, g)?.stride || F?.stride?.[sex] || 1.2) * (a.scale || 1), from = cyc; cyc += s.len / L; if (SILENT.test(g)) continue;
    for (let n = Math.floor(from); n <= cyc; n++) for (const ph of F?.steps || [0.25, 0.75]) { const c = n + ph; if (c <= from || c > cyc) continue; const d = (c - from) * L; let x = 0, y = s.T; for (let i = 0; i < 22; i++) { const m = (x + y) / 2; if (w.dist(s, m) < d) x = m; else y = m; } const t = s.t + x; if (t < end && t > 0.02) o.push([t, (QUIET[g] ?? 1) * (/run|sprint|jog/.test(g) ? 1.35 : 1)]); } }
  return o;
}
let stepKey = null, stepList = [];
function footsteps(scene) {
  const f = scene.steps, n = FLOORS[f?.s]?.[1]; if (!n) return []; const who = scene.actors.filter((a) => !a.fly && !a.quiet && a.marks?.length > 1); const key = JSON.stringify([f, scene.time, scene.from, who.map((a) => [a.id, a.asset, a.scale, a.marks, a.phys])]); if (key === stepKey) return stepList;
  const crowd = 1 / Math.sqrt(Math.max(1, who.length / 2)); stepList = who.flatMap((a, k) => landings(a).map(([t, v], i) => ({ t: film(scene, t), id: `step-${f.s}-${1 + (i * 3 + k + (i >> 2)) % n}`, vol: +((f.v ?? 0.35) * v * crowd * (0.85 + 0.3 * ((i * 7 + k) % 5) / 4)).toFixed(3), off: 0, dur: 0.6 }))).filter((x) => x.t > -0.05); stepKey = key; return stepList;
}

export function cues(scene) { const o = []; for (const x of scene.actors) for (const l of x.lines || []) if (l.audio) o.push({ t: film(scene, l.t), id: l.audio, vol: l.vol ?? 1, off: 0, dur: l.dur }); for (const s of scene.sounds || []) o.push({ t: s.t, id: s.audio, vol: s.vol ?? 0.6, off: s.off || 0, dur: s.dur, fi: s.fi ?? 0.2, fo: s.fo ?? 0.6, loop: s.loop, rate: s.rate, pan: s.pan, over: s.over }); return o.concat(footsteps(scene)); }
/** Lays the cues of a scene on the clock of `c`. The scene is at `from` when that clock shows `base`. */
async function schedule(c, dest, list, from, base, end) {
  const nodes = [];
  for (const q of list) {
    const b = await buffer(q.id); if (!b) continue; const r = q.rate || 1, st = q.t - from, all = Math.min(q.dur, q.loop ? 1e9 : (b.duration - q.off) / r), len = Math.min(all, end - q.t), whole = q.over ? all : len; if (st + len <= 0 || len <= 0) continue; const s = c.createBufferSource(), g = c.createGain(); s.buffer = b; s.playbackRate.value = r; s.loop = !!q.loop; s.connect(g); if (q.pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = q.pan; g.connect(p).connect(dest); } else g.connect(dest);
    const at = base + Math.max(0, st), skip = Math.max(0, -st), fi = Math.min(q.fi || 0, whole / 2), fo = Math.min(q.fo || 0, whole / 2), e = base + st + whole; /* a sound that runs on into the next scene fades at its own end, not at the scene's */ const lv = (x) => q.vol * Math.max(0, Math.min(1, fi ? x / fi : 1, fo ? (whole - x) / fo : 1));
    g.gain.setValueAtTime(Math.max(0, lv(skip)), at); if (skip < fi) g.gain.linearRampToValueAtTime(q.vol, base + st + fi); if (fo) { if (e - fo > at) g.gain.setValueAtTime(q.vol, e - fo); g.gain.linearRampToValueAtTime(0, e); }
    s.start(at, q.loop ? (q.off + skip * r) % b.duration : q.off + skip * r); s.stop(at + Math.max(0.01, len - skip)); nodes.push(s);
  } return nodes;
}
/** Keeps loud moments (blows, thunder, music together) from distorting. */
function master(c) { const l = c.createDynamicsCompressor(), g = c.createGain(); l.threshold.value = -4; l.knee.value = 3; l.ratio.value = 16; l.attack.value = 0.002; l.release.value = 0.18; g.gain.value = 0.8; l.connect(g).connect(c.destination); return l; }
export class Player {
  /** Plays scene 0 of the list from `from`; the scenes after it are laid on the same clock, so sound does not stop where the picture cuts. */
  async play(scenes, from) { this.stop(); const c = audioCtx(); if (c.state === 'suspended') await c.resume(); const k = this.k; const L = []; let t = 0; for (const s of scenes) { L.push([s, t, cues(s)]); t += s.dur; if (t - from > 45) break; } await Promise.all(L.flatMap((x) => x[2]).map((q) => buffer(q.id))); if (k !== this.k) return; const now = c.currentTime + 0.02, out = this.out ||= master(c), nodes = []; for (const [s, at, list] of L) nodes.push(...await schedule(c, out, list, Math.max(0, from - at), now + Math.max(0, at - from), s.dur)); if (k !== this.k) return nodes.forEach((n) => { try { n.stop(); } catch { /* already ended */ } }); this.nodes = nodes; this.ends = now + t - from; }
  /** Seconds of sound already laid out from now on. */
  left() { return this.nodes?.length || this.ends ? (this.ends || 0) - audioCtx().currentTime : 0; }
  stop() { this.k = (this.k || 0) + 1; this.nodes?.forEach((n) => { try { n.stop(); } catch { /* already ended */ } }); this.nodes = []; this.ends = 0; }
}
/** The whole soundtrack as one buffer, or null when silent. */
export async function mix(scenes) { let t = 0; const plan = []; for (const s of scenes) { const l = cues(s); if (l.length) plan.push([s, t, l]); t += s.dur; } if (!plan.length) return null; const c = new OfflineAudioContext(2, Math.ceil(t * 48000), 48000), out = master(c); for (const [s, at, l] of plan) await schedule(c, out, l, 0, at, s.dur); return c.startRendering(); }
export class Recorder { async start() { this.s = await navigator.mediaDevices.getUserMedia({ audio: true }); this.r = new MediaRecorder(this.s); this.c = []; this.r.ondataavailable = (e) => this.c.push(e.data); this.r.start(); } stop() { return new Promise((ok) => { this.r.onstop = () => { this.s.getTracks().forEach((t) => t.stop()); ok(new Blob(this.c, { type: this.r.mimeType })); }; this.r.stop(); }); } }
