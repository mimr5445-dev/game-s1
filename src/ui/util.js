/** Same easing the engine uses between manual pose keys. */
export function smoothKeyTime(a, b, t) { if (a === b) return 1; const x = Math.min(1, Math.max(0, (t - a.t) / Math.max(1e-3, b.t - a.t))); return x * x * (3 - 2 * x); }
export const deg = (r) => +((r || 0) * 180 / Math.PI).toFixed(1); export const rad = (d) => +(d * Math.PI / 180).toFixed(4);
