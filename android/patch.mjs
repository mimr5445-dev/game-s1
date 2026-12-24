// A patch from one published app to a newer one: node android/patch.mjs old.apk new.apk out.patch
// The phone puts the new app together byte by byte from the installed one and this file (android/src/Updates.kt), so it is
// the very file that was signed. Format, big-endian: "S4P1", number of pieces, then for each piece
//   from (int64: where it starts in the old app, or -1: its bytes follow here), length (int64), and those bytes.
import { createHash } from 'node:crypto'; import fs from 'node:fs';
const sha = (b) => createHash('sha256').update(b).digest('hex');

/** Where the data of every file lies inside an APK. */
function entries(b) {
  let e = b.length - 22; while (b.readUInt32LE(e) !== 0x06054b50) e--; let p = b.readUInt32LE(e + 16); const out = [];
  for (let n = b.readUInt16LE(e + 10); n--;) { const size = b.readUInt32LE(p + 20), h = b.readUInt32LE(p + 42); out.push({ at: h + 30 + b.readUInt16LE(h + 26) + b.readUInt16LE(h + 28), size }); p += 46 + b.readUInt16LE(p + 28) + b.readUInt16LE(p + 30) + b.readUInt16LE(p + 32); }
  return out.filter((x) => x.size > 64).sort((x, y) => x.at - y.at);
}
export function make(old, now) {
  const have = new Map(entries(old).map((x) => [sha(old.subarray(x.at, x.at + x.size)), x.at])), copies = []; let end = 0;
  for (const x of entries(now)) {
    let from = have.get(sha(now.subarray(x.at, x.at + x.size))), a = x.at, z = x.at + x.size; if (from == null || a < end) continue;
    while (a > end && from > 0 && now[a - 1] === old[from - 1]) { a--; from--; } while (z < now.length && from + z - a < old.length && now[z] === old[from + z - a]) z++;
    const last = copies.at(-1); if (last && last.z === a && last.from + last.z - last.a === from) last.z = z; else copies.push({ a, z, from }); end = z;
  }
  const parts = []; let n = 0, at = 0; const piece = (from, len) => { const h = Buffer.alloc(16); h.writeBigInt64BE(BigInt(from)); h.writeBigInt64BE(BigInt(len), 8); parts.push(h); n++; };
  for (const c of [...copies, { a: now.length, z: now.length }]) { if (c.a > at) { piece(-1, c.a - at); parts.push(now.subarray(at, c.a)); } if (c.z > c.a) piece(c.from, c.z - c.a); at = c.z; }
  const head = Buffer.alloc(8); head.write('S4P1'); head.writeInt32BE(n, 4); return Buffer.concat([head, ...parts]);
}
export function apply(old, patch) {
  const out = []; let p = 8; for (let n = patch.readInt32BE(4); n--;) { const from = Number(patch.readBigInt64BE(p)), len = Number(patch.readBigInt64BE(p + 8)); p += 16; if (from >= 0) out.push(old.subarray(from, from + len)); else { out.push(patch.subarray(p, p + len)); p += len; } } return Buffer.concat(out);
}
if (process.argv[1] === new URL(import.meta.url).pathname) { const [a, b, to] = process.argv.slice(2), old = fs.readFileSync(a), now = fs.readFileSync(b), p = make(old, now); if (!apply(old, p).equals(now)) throw new Error('the patch does not give the new app'); fs.writeFileSync(to, p); console.log(to, (p.length / 1e6).toFixed(2) + ' MB'); }
