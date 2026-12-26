// What this device can do, and the bridge to the Android app (window.StudioPhone exists only inside the APK).
export const phone = window.StudioPhone || null;
const info = phone ? JSON.parse(phone.info()) : { ram: navigator.deviceMemory || 8 };
export const touch = !!phone || matchMedia('(pointer: coarse)').matches;
/** How much to keep in memory. `ready`: people kept loaded while off stage. `texture`: largest picture side, 0 = as made. */
export const tier = info.ram < 4.6 ? { ready: 2, texture: 1024, quality: 'draft' } : info.ram < 7 ? { ready: 3, texture: 0, quality: 'good' } : { ready: 5, texture: 0, quality: 'good' };
export const HERE = phone ? 'على هذا الهاتف' : 'في هذا المتصفح';
/** Screen stays on and the processor holds a steady speed during long work. */
export const awake = (on) => phone?.awake(on);

/** Which way the screen is held: 'lock' as it is now, 'land', 'port', or 'auto' with the phone. Needs app 1.4.0 or newer. */
export const canTurn = !!phone?.turn; let held = info.turn || 'lock';
export const turned = () => held;
export function turn(m, keep = true) { if (!canTurn) return; if (keep) held = m; phone.turn(m, keep); }

const b64 = (blob) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.slice(r.result.indexOf(',') + 1)); r.onerror = () => no(r.error); r.readAsDataURL(blob); });
/** Writes a file to the phone's Movies / Pictures / Download folder, piece by piece. Returns its address. */
export async function phoneSave(blob, name) {
  const id = phone.begin(name, blob.type || 'application/octet-stream'); if (!id) throw new Error('تعذر إنشاء الملف. تحقق من المساحة ومن إذن التخزين.');
  const step = 3 << 19; // a multiple of 3, so the pieces join without padding
  for (let at = 0; at < blob.size; at += step) if (!phone.write(id, await b64(blob.slice(at, at + step)))) { phone.cancel(id); throw new Error('لا توجد مساحة كافية على الهاتف'); }
  const uri = phone.end(id); if (!uri) throw new Error('تعذر حفظ الملف'); return uri;
}
