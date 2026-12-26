// The characters a woff2 file holds (its cmap table), so a test can say what the embedded letters lack.
import { brotliDecompressSync } from 'node:zlib';

export function charsOf(buf) {
  const tables = buf.readUInt16BE(12);
  let at = 48;
  const num = () => { let v = 0, b; do { b = buf[at++]; v = v * 128 + (b & 127); } while (b & 128); return v; };
  const dir = [];
  for (let i = 0; i < tables; i++) {
    const flags = buf[at++], known = flags & 63, version = flags >> 6;
    const tag = known === 63 ? buf.toString('latin1', at, (at += 4)) : known; // 0 is cmap, 10 glyf, 11 loca
    let length = num();
    if ((tag === 10 || tag === 11) ? version === 0 : version !== 0) length = num();
    dir.push([tag, length]);
  }
  const data = brotliDecompressSync(buf.subarray(at, at + buf.readUInt32BE(20)));
  let from = 0;
  for (const [tag, length] of dir) { if (tag === 0 || tag === 'cmap') return cmap(data.subarray(from, from + length)); from += length; }
  throw new Error('no cmap');
}

function cmap(t) {
  const out = new Set();
  for (let i = 0; i < t.readUInt16BE(2); i++) {
    const o = t.readUInt32BE(8 + i * 8), format = t.readUInt16BE(o);
    if (format === 12) for (let g = 0; g < t.readUInt32BE(o + 12); g++) { const p = o + 16 + g * 12; for (let c = t.readUInt32BE(p); c <= t.readUInt32BE(p + 4); c++) out.add(c); }
    if (format === 4) {
      const n = t.readUInt16BE(o + 6) / 2, ends = o + 14, starts = ends + n * 2 + 2;
      for (let s = 0; s < n; s++) for (let c = t.readUInt16BE(starts + s * 2); c <= t.readUInt16BE(ends + s * 2) && c < 0xffff; c++) out.add(c);
    }
  }
  return out;
}
