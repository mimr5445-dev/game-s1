// ── Film-wide constants. All spatial units are centimetres. ──────────────
export const WIDTH = 1920;
export const HEIGHT = 1080;
export const FPS = 24;
export const TOTAL_FRAMES = 7200;               // exactly 05:00 at 24 fps
export const DURATION_S = TOTAL_FRAMES / FPS;   // 300
export const ROOM = { w: 400, d: 500, h: 280 };  // cm
export const CHAR_HEIGHT = 10;                  // cm — miniature soldiers
export const SEED = 20261220;

// Deterministic PRNG (mulberry32) — identical output on every run / machine.
export function rng(seed = SEED) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const easeIO = t => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
// Per-character variation so soldiers never move as identical clones.
export const variation = (i, salt = 0) => { const r = rng(SEED + i * 977 + salt * 131); return r(); };
