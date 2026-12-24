// Projects and imported files, kept in this browser (IndexedDB).
import { PLACE } from './engine/catalog.js';
import { relay } from './engine/pieces.js';
const open = () => new Promise((ok, no) => { const r = indexedDB.open('film-studio', 1); r.onupgradeneeded = () => { r.result.createObjectStore('projects', { keyPath: 'id' }); r.result.createObjectStore('assets', { keyPath: 'id' }); }; r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
let db = null; const tx = async (s, mode, f) => { db ||= open(); const d = await db; return new Promise((ok, no) => { const t = d.transaction(s, mode), r = f(t.objectStore(s)); t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => no(t.error); }); };
export const uid = (p = '') => p + Math.random().toString(36).slice(2, 9);
export const clone = (x) => JSON.parse(JSON.stringify(x));

const cache = new Map();
export const store = {
  projects: () => tx('projects', 'readonly', (s) => s.getAll()), saveProject: (p) => tx('projects', 'readwrite', (s) => s.put(clone(p))), removeProject: (id) => { localStorage.removeItem('at:' + id); return tx('projects', 'readwrite', (s) => s.delete(id)); },
  assets: () => tx('assets', 'readonly', (s) => s.getAll()), removeAsset: (id) => { cache.delete(id); return tx('assets', 'readwrite', (s) => s.delete(id)); },
  async asset(id) { if (!cache.has(id)) { const a = await tx('assets', 'readonly', (s) => s.get(id)); if (!a) return null; cache.set(id, a); } return cache.get(id); },
  async saveAsset(a) { cache.set(a.id, a); await tx('assets', 'readwrite', (s) => s.put(a)); return a; },
};

export const newScene = (name = 'مشهد جديد', place = 'studio') => { const s = PLACE[place]?.spawn || [0, 0, 0]; const c = [s[0], s[2], s[1]]; const cam = uid('c'); return { id: uid('s'), name, dur: 10, place: { id: place }, actors: [], props: [], lights: [], titles: [], sounds: [], cams: [{ id: cam, name: 'كاميرا ١', f: 35, fstop: 4, keys: [{ id: uid('k'), t: 0, p: [c[0] + 0.6, c[1] + 1.55, c[2] + 4.2], to: [c[0], c[1] + 1.05, c[2]] }] }], cuts: [{ id: uid('x'), t: 0, cam }], grade: { look: 'cinema' }, bars: '' }; };
export const newProject = (title = 'فيلم جديد') => ({ id: uid('f'), title, created: Date.now(), updated: Date.now(), fps: 24, scenes: [newScene('المشهد ١')] });

/** Project being edited, with undo. */
export class Session {
  constructor(project) { relay(project.scenes); this.p = project; this.i = 0; this.undoStack = []; this.redoStack = []; this.last = JSON.stringify(project); this.subs = new Set(); }
  get scene() { return this.p.scenes[this.i] || this.p.scenes[0]; }
  on(f) { this.subs.add(f); return () => this.subs.delete(f); }
  emit(k) { for (const f of this.subs) f(k); }
  /** Call after changing the project. `live` = still dragging: no undo step yet. */
  commit(live = false) { if (!live) { relay(this.p.scenes); const now = JSON.stringify(this.p); if (now !== this.last) { this.undoStack.push({ j: this.last, at: this.where?.() }); if (this.undoStack.length > 120) this.undoStack.shift(); this.redoStack = []; this.last = now; this.save(); } } this.emit(live ? 'live' : 'change'); }
  /** Each step remembers where in the film it was made (`at`), so undoing shows what was undone. */
  step(from, to) { if (!from.length) return false; const { j, at } = from.pop(); to.push({ j: this.last, at }); this.last = j; this.at = at; const p = JSON.parse(j); Object.keys(this.p).forEach((k) => delete this.p[k]); Object.assign(this.p, p); this.i = Math.min(this.i, this.p.scenes.length - 1); this.save(); this.emit('undo'); return true; }
  undo() { return this.step(this.undoStack, this.redoStack); } redo() { return this.step(this.redoStack, this.undoStack); }
  save() { clearTimeout(this.tm); this.emit('saving'); this.tm = setTimeout(() => this.flush(), 700); }
  async flush() { clearTimeout(this.tm); this.p.updated = Date.now(); try { await store.saveProject(this.p); this.emit('saved'); } catch (e) { console.error(e); this.emit('savefail'); } }
}
