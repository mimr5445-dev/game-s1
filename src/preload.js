// Gets the cast ready before it is needed: files are kept on the device, and the first people are already in memory.
import { BASE, CHARACTERS } from './engine/catalog.js';
import { primeMotions } from './engine/clips.js';
import { SceneRuntime } from './engine/scene.js';
import { phone, tier } from './device.js';

const STORE = 'studio-media', LIST = '/__media.json', ORDER = ['anims', 'characters', 'thumbs', 'props', 'hdri', 'textures', 'sounds'];
/** Progress of keeping the files, for the first screen. `f` 0..1; `state`: '' (nothing to show), 'saving', 'done'. */
export const keep = { f: 0, state: '', on: null };
const say = (state, f) => { keep.state = state; keep.f = f; keep.on?.(); };
const rest = (ms) => new Promise((r) => setTimeout(r, ms));
const idle = () => new Promise((r) => (window.requestIdleCallback ? requestIdleCallback(r, { timeout: 1500 }) : setTimeout(r, 200)));

let list = null;
/** Drops kept files that changed since the last visit. Runs before anything is loaded. */
export async function checkKept() {
  if (phone || !('serviceWorker' in navigator) || !window.caches) return; // the APK carries every file itself
  try {
    const r = await fetch(import.meta.env.BASE_URL + 'media.json', { cache: 'no-cache', signal: AbortSignal.timeout(4000) }); if (!r.ok) return; const now = await r.json();
    const c = await caches.open(STORE), old = await (await c.match(LIST))?.json(); if (old) for (const [p, [h]] of Object.entries(old)) if (now[p]?.[0] !== h) await c.delete(import.meta.env.BASE_URL + p);
    await c.put(LIST, new Response(JSON.stringify(now))); await navigator.serviceWorker.register(import.meta.env.BASE_URL + 'sw.js'); list = now;
  } catch (e) { console.warn('keep', e); }
}
async function keepAll() {
  if (!list || navigator.connection?.saveData) return; const c = await caches.open(STORE); await navigator.serviceWorker.ready; navigator.storage?.persist?.().catch(() => {});
  const all = Object.entries(list).filter(([p]) => ORDER.includes(p.split('/')[1])).sort((a, b) => ORDER.indexOf(a[0].split('/')[1]) - ORDER.indexOf(b[0].split('/')[1])); const total = all.reduce((a, x) => a + x[1][1], 0); let got = 0, bad = 0; const todo = [];
  for (const [p, [, n]] of all) if (await c.match(import.meta.env.BASE_URL + p)) got += n; else todo.push([p, n]);
  if (!todo.length) return say('done', 1); say('saving', got / total);
  await Promise.all([0, 1, 2].map(async () => { for (let x; (x = todo.shift());) { const u = import.meta.env.BASE_URL + x[0]; try { if (!(await c.match(u))) { const r = await fetch(u, { priority: 'low' }); if (!r.ok) throw new Error(r.status); await c.put(u, r); } got += x[1]; say('saving', got / total); } catch (e) { bad++; console.warn('keep', u, e); await rest(1000); } } }));
  say(bad ? '' : 'done', 1);
}

/** Starts the engine behind the first screen: motions, shaders and the first people. */
async function warm(app) {
  await idle(); if (!app.view) app.start(); const e = app.engine; if (!e) return;
  await Promise.all([primeMotions(), e.ready(CHARACTERS[0].id)]);
  const rt = new SceneRuntime(e, { id: 'warm', dur: 1, place: { id: 'studio' }, actors: [{ id: 'w', name: '', asset: CHARACTERS[0].id, idle: 'idle', marks: [{ id: 'm', t: 0, p: [0, 0, 0], yaw: 0 }] }], props: [], lights: [], cams: [], cuts: [], titles: [], sounds: [] });
  try { await rt.sync(); await e.renderer.compileAsync(rt.scene, rt.cam); await e.upload(CHARACTERS[0].id, idle); } finally { rt.dispose(); }
  for (const c of CHARACTERS.slice(1, tier.ready)) { await idle(); if (e.held.size + e.idle.length >= tier.ready) break; await e.ready(c.id); await e.upload(c.id, idle); }
}
export async function preload(app) { warm(app).catch((e) => console.warn('warm', e)).then(keepAll).catch((e) => { console.warn('keep', e); say('', 0); }); }
