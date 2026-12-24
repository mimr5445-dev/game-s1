// Mouth shapes from text (Arabic or Latin) and, when there is a recording, from its loudness.
export const MOUTH = {
  ا: 'aa', أ: 'aa', إ: 'i', آ: 'aa', ى: 'aa', ع: 'aa', ح: 'aa', ه: 'aa', ة: 'aa', ء: 'aa', و: 'u', ؤ: 'u', ي: 'i', ئ: 'i', ب: 'pp', م: 'pp', ف: 'ff', ث: 'th', ذ: 'th', ظ: 'th', ت: 'dd', د: 'dd', ط: 'dd', ض: 'dd', ك: 'kk', ق: 'kk', غ: 'kk', خ: 'kk', ج: 'ch', ش: 'ch', س: 'ss', ص: 'ss', ز: 'ss', ن: 'nn', ل: 'nn', ر: 'rr', 'َ': 'aa', 'ُ': 'u', 'ِ': 'i',
  a: 'aa', e: 'e', i: 'i', o: 'o', u: 'u', y: 'i', b: 'pp', m: 'pp', p: 'pp', f: 'ff', v: 'ff', t: 'dd', d: 'dd', k: 'kk', g: 'kk', c: 'kk', q: 'kk', j: 'ch', s: 'ss', z: 'ss', x: 'ss', n: 'nn', l: 'nn', r: 'rr', h: 'aa', w: 'u',
};
const VOWEL = { aa: 1, i: 1, u: 1, e: 1, o: 1 }; const cache = new Map();
/** Seconds a line needs when it is only text. */
export const speakTime = (text) => Math.max(0.8, units(text).reduce((a, u) => a + u[1], 0));
function units(text) {
  const o = []; const T = (text || '').toLowerCase(); let last = null;
  for (const c of T) { if (/[\s]/.test(c)) { o.push(['sil', 0.055]); last = null; continue; } if (/[.!?؟،,;؛:…]/.test(c)) { o.push(['sil', /[,،:;؛]/.test(c) ? 0.22 : 0.42]); last = null; continue; } const v = MOUTH[c]; if (!v) continue;
    if (last && !VOWEL[last] && !VOWEL[v]) o.push(['aa', 0.045, 0.45]); o.push([v, VOWEL[v] ? 0.12 : 0.075]); last = v; }
  return o;
}
function track(line) {
  const key = line.text + '|' + line.dur + '|' + (line.env ? line.env.length : 0); let c = cache.get(line.id); if (c?.key === key) return c;
  const u = units(line.text); let sum = u.reduce((a, x) => a + x[1], 0) || 1; const env = line.env; const ev = [];
  if (env?.length) { // spread the letters over the voiced part of the recording only
    const cum = [0]; for (const e of env) cum.push(cum[cum.length - 1] + (e > 0.06 ? 1 : 0.03)); const tot = cum[cum.length - 1]; let x = 0, k = 0; for (const [v, d, a] of u) { const pos = x / sum * tot; while (k < cum.length - 2 && cum[k + 1] < pos) k++; ev.push([(k / env.length) * line.dur, v, a ?? 1]); x += d; }
  } else { let x = 0; const f = line.dur / sum; for (const [v, d, a] of u) { ev.push([x * f, v, a ?? 1]); x += d; } }
  c = { key, ev }; cache.set(line.id, c); return c;
}
/** [morph, weight] pairs at time x inside the line. */
export function visemesAt(line, x) {
  const { ev } = track(line), out = {}; let loud = 1; if (line.env?.length) { const i = Math.min(line.env.length - 1, Math.max(0, x / line.dur * line.env.length)); const a = Math.floor(i); loud = Math.min(1.15, Math.sqrt(line.env[a] + ((line.env[a + 1] ?? line.env[a]) - line.env[a]) * (i - a)) * 1.25); }
  if (!ev.length) { if (line.env) out.v_aa = loud * (0.5 + 0.3 * Math.sin(x * 17)); return Object.entries(out); }
  let i = 0; while (i < ev.length - 1 && ev[i + 1][0] <= x) i++;
  for (let k = Math.max(0, i - 1); k <= Math.min(ev.length - 1, i + 1); k++) { const [t, v, a] = ev[k]; if (v === 'sil') continue; const n = ev[k + 1]?.[0] ?? line.dur; const mid = (t + n) / 2, w = Math.max(0, 1 - Math.abs(x - mid) / Math.max(0.07, (n - t) * 1.1)); const m = 'v_' + v; const amp = (VOWEL[v] ? 0.82 : v === 'pp' ? 0.95 : 0.7) * a * (v === 'pp' ? 1 : loud); out[m] = Math.max(out[m] || 0, w * amp); }
  if (x > line.dur) for (const k in out) out[k] *= Math.max(0, 1 - (x - line.dur) / 0.1); return Object.entries(out);
}
