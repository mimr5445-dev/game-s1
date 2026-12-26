import '@fontsource/ibm-plex-sans-arabic/400.css'; import '@fontsource/ibm-plex-sans-arabic/500.css'; import '@fontsource/ibm-plex-sans-arabic/600.css'; import '@fontsource/ibm-plex-sans-arabic/700.css';
import './ui/app.css';
import { Engine } from './engine/scene.js';
import { Viewport } from './ui/viewport.js';
import { Editor } from './ui/editor.js';
import { Lab } from './ui/lab.js';
import { home } from './ui/home.js';
import { Settings } from './ui/settings.js';
import { arrived, up } from './update.js';
import { h, put, toast } from './ui/dom.js';
import { store, newProject, newScene, uid } from './store.js';
import { registerMotions, refresh, setStudio } from './ui/library.js';
import { checkKept, preload } from './preload.js';

const rootEl = document.getElementById('app');
const app = {
  store, view: null,
  /** The renderer starts with the first stage, so the project list opens at once. */
  start() { if (this.engine) return; const c = document.createElement('canvas'); c.className = 'stagecanvas'; this.engine = new Engine(c, store); const hidden = document.createElement('div'); this.vp = new Viewport(this.engine, hidden); setStudio(this.engine, () => { this.vp.dirty = 3; }); if (import.meta.env.DEV) window.app = this; },
  show(el) { rootEl.replaceChildren(el); rootEl.scrollTop = 0; },
  onload: (f) => (e) => { if (e?.total) f(Math.min(1, e.loaded / e.total)); },
  refresh,
  async close() { up.on = null; const v = this.view; this.view = null; if (v instanceof Editor) { await this.poster(v); v.dispose(); } else v?.dispose?.(); },
  /** Small picture of the open scene, for the project list. */
  async poster(ed) { try { const c = this.vp.canvas; if (!ed.rt?.place) return; const k = document.createElement('canvas'); k.width = 480; k.height = 270; const r = Math.max(480 / c.width, 270 / c.height); if (this.vp.mode !== 'cam') { this.vp.setMode('cam'); } this.vp.gizmo(null); this.vp.draw(); k.getContext('2d').drawImage(c, (480 - c.width * r) / 2, (270 - c.height * r) / 2, c.width * r, c.height * r); const blob = await new Promise((ok) => k.toBlob(ok, 'image/jpeg', 0.8)); await store.saveAsset({ id: 'th:' + ed.s.p.id, kind: 'poster', name: 'poster', blob }); } catch (e) { console.warn(e); } },
  async home() { await this.close(); this.show(await home(this)); location.hash = ''; },
  async settings() { await this.close(); location.hash = 'settings'; this.view = new Settings(this); },
  async open(project, i) { await this.close(); this.gl(); await registerMotions(); location.hash = 'film/' + project.id; const ed = this.view = new Editor(this, project, i); await ed.opening; return ed; },
  async create(project) { await store.saveProject(project); return this.open(project); },
  async lab(asset, fromFilm) { const v = this.view; const back = fromFilm && v instanceof Editor ? { id: v.s.p.id } : null; await v?.s?.flush?.(); await this.close(); this.gl(); await registerMotions(); location.hash = 'lab'; this.view = new Lab(this, asset, back); },
  async back(b) { const p = b && (await store.projects()).find((x) => x.id === b.id); return p ? this.open(p) : this.home(); },
  async useActor(asset, name, back) { const list = await store.projects(); let p = back && list.find((x) => x.id === back.id); if (!p) { p = newProject('فيلم ' + name); await store.saveProject(p); } const ed = await this.open(p); await ed.rtOwn.sync(); ed.addActor({ id: asset, name }); },
  gl() { try { this.start(); } catch (e) { console.error(e); this.show(h('div.fatal', h('h1', 'لا يمكن تشغيل العرض ثلاثي الأبعاد'), h('p', 'يحتاج الاستوديو إلى WebGL 2. فعّل تسريع الرسوم في إعدادات المتصفح، أو استخدم إصداراً حديثاً من Chrome أو Edge أو Safari.'))); throw e; } },
};
addEventListener('unhandledrejection', (e) => { if (e.reason?.name !== 'AbortError') console.error(e.reason); });
// The phone's back button: closes what is open, then returns to the films. Returns false when there is nothing left to close.
window.studioBack = () => { const d = [...document.querySelectorAll('dialog[open]')].pop(); if (d) { d.close(); return true; } const v = app.view; if (!v) return false; if (v.watching) v.watch(false); else if (v.pose && v.endPose) v.endPose(); else if (v.tab && v.openTab) v.openTab(null); else if (v.closeProps?.()) return true; else if (v.leave && v instanceof Lab) v.leave(); else app.home(); return true; };
(async () => {
  await checkKept();
  document.fonts?.load('600 20px "IBM Plex Sans Arabic"', 'فيلم'); try { await refresh(); } catch (e) { toast('لا يسمح هذا المتصفح بالحفظ المحلي؛ لن يُحفظ عملك.', 'bad'); console.error(e); }
  const [k, id] = location.hash.slice(1).split('/'); if (k === 'film') { const p = (await store.projects()).find((x) => x.id === id); if (p) return app.open(p); } if (k === 'lab') return app.lab(); if (k === 'settings') return app.settings(); return app.home();
})().then(() => { const m = arrived(); if (m) toast(...m); }).finally(() => preload(app));
