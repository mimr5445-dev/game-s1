// Physics & bones enhancement packs: user code (imported .js files) that tunes the simulation.
// A pack calls StudioPhysics.register({ name, pose, contact, strike, tunables }) — see the guide
// (src/ui/physguide.js) for the full contract. Hooks are optional; unknown hooks are ignored.
import * as THREE from 'three';

const registry = new Map(); // id -> {id, name, code, hash, hooks, off, source}
const errOnce = new Set();
const hashOf = (s) => { let h = 5381; for (let i = 0; i < s.length; i++) h = (Math.imul(h, 33) ^ s.charCodeAt(i)) >>> 0; return h.toString(36); };
const HOOKS = ['pose', 'contact', 'strike', 'tunables'];
const clamp = (v, a, b, d) => { v = +v; return Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : d; };

function fail(rec, e) {
  rec.error = String(e?.message || e); rec.hooks = null;
  if (!errOnce.has(rec.id + rec.error)) { errOnce.add(rec.id + rec.error); console.warn(`حزمة الفيزياء «${rec.name}»: ${rec.error}`); }
}
function compile(rec) {
  let def = null;
  try {
    const api = { register: (d) => { def = d; } };
    const ret = new Function('StudioPhysics', 'THREE', 'console', `"use strict";\n${rec.code}`)(api, THREE, console);
    const hooks = def || ret;
    if (!hooks || typeof hooks !== 'object') throw new Error('الملف لا يستدعي StudioPhysics.register({...}) ولا يُعيد كائن الخطافات');
    const hk = {}; for (const h of HOOKS) if (typeof hooks[h] === 'function') hk[h] = hooks[h];
    if (!Object.keys(hk).length) throw new Error('الحزمة لا تعرّف أي خطاف معروف (pose, contact, strike, tunables)');
    rec.hooks = hk; rec.name = String(hooks.name || rec.name || 'حزمة فيزياء'); rec.error = null;
  } catch (e) { fail(rec, e); }
}
export const packs = {
  list: () => [...registry.values()],
  active: () => [...registry.values()].filter((p) => !p.off && p.hooks),
  has: (hook) => [...registry.values()].some((p) => !p.off && p.hooks?.[hook]),
  signature() { return this.active().map((p) => p.hash).join('.') || '-'; },

  /** Registers one pack from source code. Returns the record (check .error). */
  register(code, name = 'حزمة فيزياء', id = null, source = 'session') {
    const hash = hashOf(code);
    id = id || ('pk-' + hash);
    const old = registry.get(id);
    if (old && old.hash === hash && old.hooks) return old;
    const rec = { id, name, code: String(code), hash, hooks: null, off: old?.off || false, source, error: null };
    registry.set(id, rec); compile(rec); return rec;
  },
  /** Syncs library packs (kind 'physics') into the registry; session/film packs are left alone. */
  syncFromLibrary(records) {
    const seen = new Set();
    for (const r of records) {
      seen.add(r.id);
      const code = r.code || '';
      const cur = registry.get(r.id);
      if (cur && cur.hash === hashOf(code)) { cur.off = !!r.off; cur.name = r.title || cur.name; continue; }
      const rec = { id: r.id, name: r.title || r.name || 'حزمة فيزياء', code, hash: hashOf(code), hooks: null, off: !!r.off, source: 'library', error: null };
      registry.set(r.id, rec); compile(rec);
    }
    for (const [id, rec] of registry) if (rec.source === 'library' && !seen.has(id)) registry.delete(id);
  },
  setOff(id, off) { const r = registry.get(id); if (r) r.off = !!off; return r; },
  remove(id) { registry.delete(id); },
  /** Serializable copies embedded into .film project files so films stay portable. */
  records() { return this.active().map((p) => ({ id: p.id, name: p.name, code: p.code })); },
  adopt(records = []) { for (const r of records || []) if (r?.code) this.register(r.code, r.name, null, 'film'); },

  /** Merged physical tunables for one performer. Keys: hardnessOffset, massScale, toneScale, jointScale, radiusScale, frictionScale, restitutionScale. */
  tunables(actorApi) {
    const doc = actorApi?.doc; if (!doc) return {};
    const sig = this.signature();
    if (doc._pkt && doc._pkt.sig === sig) return doc._pkt.val;
    const out = { hardnessOffset: 0, massScale: 1, toneScale: 1, jointScale: 1, radiusScale: 1, frictionScale: 1, restitutionScale: 1 };
    for (const p of this.active()) {
      if (!p.hooks.tunables) continue;
      try {
        const t = p.hooks.tunables(actorApi) || {};
        out.hardnessOffset += clamp(t.hardnessOffset, -1, 1, 0);
        out.massScale *= clamp(t.massScale, 0.1, 5, 1);
        out.toneScale *= clamp(t.toneScale, 0, 3, 1);
        out.jointScale *= clamp(t.jointScale, 0.2, 2.5, 1);
        out.radiusScale *= clamp(t.radiusScale, 0.5, 2, 1);
        out.frictionScale *= clamp(t.frictionScale, 0.2, 3, 1);
        out.restitutionScale *= clamp(t.restitutionScale, 0, 4, 1);
      } catch (e) { fail(p, e); }
    }
    out.massScale = clamp(out.massScale, 0.1, 6, 1); out.toneScale = clamp(out.toneScale, 0, 3, 1);
    out.jointScale = clamp(out.jointScale, 0.2, 3, 1); out.radiusScale = clamp(out.radiusScale, 0.5, 2.2, 1);
    out.frictionScale = clamp(out.frictionScale, 0.1, 4, 1); out.restitutionScale = clamp(out.restitutionScale, 0, 5, 1);
    try { doc._pkt = { sig, val: out }; } catch { /* frozen doc */ }
    return out;
  },

  /** Procedural pose layer: runs inside Actor.evaluate after clips, gaze, reach and face. */
  poseAll(actor, t, env) {
    const list = this.active().filter((p) => p.hooks.pose);
    if (!list.length) return;
    const api = this.apiFor(actor); api._env = env;
    const ctx = { t, dt: 1 / 60, ground: env?.ground || null, env };
    for (const p of list) { try { p.hooks.pose(api, t, ctx); } catch (e) { fail(p, e); } }
  },
  /** Contact observation during the contact solve (pass 0). info: {t,a,b,segA,segB,dist,touch} with a/b = {id,name,asset}. */
  contact(info) {
    for (const p of this.active()) if (p.hooks.contact) { try { p.hooks.contact(info); } catch (e) { fail(p, e); } }
  },
  /** Strike adjustment during strike resolution. Return {forceScale} to scale the knock impulse. */
  strike(info) {
    let scale = 1;
    for (const p of this.active()) if (p.hooks.strike) {
      try { const r = p.hooks.strike(info); scale *= clamp(r?.forceScale, 0, 3, 1); } catch (e) { fail(p, e); }
    }
    return clamp(scale, 0, 4, 1);
  },

  /** The friendly actor wrapper handed to packs (cached per performer). */
  apiFor(a) {
    if (a._pk) return a._pk;
    const IDQ = new THREE.Quaternion();
    const axOf = (ax) => Array.isArray(ax) ? new THREE.Vector3(ax[0], ax[1], ax[2]) : ax === 'x' ? new THREE.Vector3(1, 0, 0) : ax === 'z' ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
    const vec = (v) => v instanceof THREE.Vector3 ? v : Array.isArray(v) ? new THREE.Vector3(v[0], v[1], v[2]) : new THREE.Vector3(v?.x || 0, v?.y || 0, v?.z || 0);
    const api = {
      actor: a, doc: a.doc, id: a.doc.id, name: a.doc.name, asset: a.doc.asset, group: a.group, rig: a.rig,
      roles: Object.keys(a.rig.roles),
      has: (r) => !!a.rig.roles[r],
      bone: (r) => a.rig.roles[r] || null,
      boneName: (r) => a.rig.roles[r]?.name || null,
      world: (r, out) => a.world(r, out || new THREE.Vector3()),
      restPos: (r) => a.rig.rest.get(a.rig.roles[r])?.p.clone() || null,
      pos: () => a.group.position.clone(),
      yaw: () => a.group.rotation.y,
      /** Walk state at the current evaluation: {speed, weight, moving} (speed 0 when standing). */
      walk: () => { const s = a.state.at || {}; return { speed: s.v || 0, weight: s.w || 0, moving: s.i >= 0 }; },
      /** Rotate a bone in world space around an axis ('x'|'y'|'z' or [x,y,z]) by angle*w. */
      turn: (r, axis, angle, w = 1) => { if (!a.rig.roles[r]) return; const q = new THREE.Quaternion().setFromAxisAngle(axOf(axis).normalize(), angle); if (w < 1) q.slerp(IDQ, 1 - w); a.turn(r, q); },
      turnQ: (r, q, w = 1) => { if (!a.rig.roles[r]) return; const qq = w < 1 ? IDQ.clone().slerp(q, w) : q; a.turn(r, qq); },
      /** Two-bone IK: ik('upperArmR','foreArmR','handR', target, w). target: Vector3 | [x,y,z]. */
      ik: (r1, r2, r3, target, w = 1, pole) => a.ik(r1, r2, r3, vec(target), w, pole ? vec(pole) : undefined),
      morph: (name, v) => a.setMorph(name, v),
      ground: (x, z, y) => api._env?.ground ? api._env.ground(x, z, y) : 0,
      note: (msg) => console.warn(`[حزمة فيزياء] ${msg}`),
    };
    a._pk = api; return api;
  },
};
export default packs;
