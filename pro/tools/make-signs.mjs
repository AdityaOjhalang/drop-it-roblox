// The signs the lettering does not have (stars, ticks, arrows, triangles) as a tiny font of our own.
//   node tools/make-signs.mjs   → assets/fonts/signs.ttf
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ring = (cx, cy, r, inner) => Array.from({ length: 10 }, (_, i) => { const a = (i * Math.PI) / 5, q = i % 2 ? inner : r; return [cx + q * Math.sin(a), cy + q * Math.cos(a)]; });
const star = ring(450, 330, 420, 180);
/** turns a shape that points up: 1 to the right, 2 down, 3 to the left */
const turn = (pts, n, cx = 450, cy = 330) => pts.map(([x, y]) => { for (let i = 0; i < n; i++) [x, y] = [cx + (y - cy), cy - (x - cx)]; return [x, y]; });
const arrow = [[450, 700], [760, 390], [530, 390], [530, -40], [370, -40], [370, 390], [140, 390]];
const triangle = [[450, 640], [820, 60], [80, 60]];
// outlines run clockwise; a hole runs the other way
const GLYPHS = {
  0x2190: [turn(arrow, 3)], 0x2191: [arrow], 0x2192: [turn(arrow, 1)], 0x2193: [turn(arrow, 2)],
  0x25b2: [triangle], 0x25b6: [turn(triangle, 1)], 0x25bc: [turn(triangle, 2)], 0x25c0: [turn(triangle, 3)],
  0x2605: [star], 0x2606: [star, ring(450, 330, 275, 118).reverse()],
  0x2713: [[[60, 330], [190, 460], [340, 310], [720, 700], [850, 570], [340, 40]]],
  0x2717: [[[120, 540], [260, 680], [450, 490], [640, 680], [780, 540], [590, 350], [780, 160], [640, 20], [450, 210], [260, 20], [120, 160], [310, 350]]],
};
const ADVANCE = 900, UPM = 1000, ASC = 800, DESC = -200;

const bytes = (...parts) => Buffer.concat(parts);
const u16 = (...v) => { const b = Buffer.alloc(v.length * 2); v.forEach((n, i) => b.writeUInt16BE(n & 0xffff, i * 2)); return b; };
const u32 = (...v) => { const b = Buffer.alloc(v.length * 4); v.forEach((n, i) => b.writeUInt32BE(n >>> 0, i * 4)); return b; };
const pad = (b) => Buffer.concat([b, Buffer.alloc((4 - (b.length % 4)) % 4)]);

const codes = Object.keys(GLYPHS).map(Number).sort((a, b) => a - b);
const glyphs = [Buffer.alloc(0), ...codes.map((code) => {
  const rings = GLYPHS[code].map((r) => r.map((p) => p.map(Math.round))), all = rings.flat();
  const xs = all.map((p) => p[0]), ys = all.map((p) => p[1]);
  let end = -1, x = 0, y = 0;
  const dx = all.map((p) => { const d = p[0] - x; x = p[0]; return d; }), dy = all.map((p) => { const d = p[1] - y; y = p[1]; return d; });
  return pad(bytes(u16(rings.length, Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)), u16(...rings.map((r) => (end += r.length))), u16(0), Buffer.alloc(all.length, 1), u16(...dx), u16(...dy)));
})];
const count = glyphs.length, offsets = glyphs.reduce((o, g) => [...o, o.at(-1) + g.length], [0]);
const points = codes.map((c) => GLYPHS[c].flat().length), contours = codes.map((c) => GLYPHS[c].length);

// cmap: one segment for each sign, and the closing one
const segs = [...codes, 0xffff], n = segs.length, power = 2 ** Math.floor(Math.log2(n));
const sub = bytes(u16(4, 16 + n * 8, 0, n * 2, power * 2, Math.log2(power), (n - power) * 2), u16(...segs), u16(0), u16(...segs), u16(...segs.map((c, i) => (c === 0xffff ? 1 : i + 1 - c))), u16(...segs.map(() => 0)));
const name = (() => {
  const texts = [[1, 'Signs'], [2, 'Regular'], [4, 'Signs'], [6, 'Signs-Regular']].map(([id, t]) => [id, Buffer.from(t, 'utf16le').swap16()]);
  let at = 0;
  const records = texts.map(([id, t]) => { const r = u16(3, 1, 0x409, id, t.length, at); at += t.length; return r; });
  return bytes(u16(0, texts.length, 6 + texts.length * 12), ...records, ...texts.map(([, t]) => t));
})();

const tables = {
  'OS/2': bytes(u16(4, ADVANCE, 400, 5, 0), u16(650, 600, 0, 75, 650, 600, 0, 350, 50, 250, 0), Buffer.alloc(10), u32(0, 0, 0, 0), Buffer.from('none'), u16(64, codes[0], codes.at(-1), ASC, DESC, 0, ASC, -DESC), u32(1, 0), u16(500, 700, 0, 32, 0)),
  cmap: bytes(u16(0, 1, 3, 1), u32(12), sub),
  glyf: bytes(...glyphs),
  head: bytes(u32(0x00010000, 0x00010000, 0, 0x5f0f3cf5), u16(3, UPM), u32(0, 0, 0, 0), u16(0, DESC, 900, ASC, 0, 8, 2, 1, 0)),
  hhea: bytes(u32(0x00010000), u16(ASC, DESC, 0, ADVANCE, 0, 0, 900, 1, 0, 0, 0, 0, 0, 0, 0, count)),
  hmtx: bytes(...glyphs.map((g) => u16(ADVANCE, g.length ? g.readInt16BE(2) : 0))),
  loca: u32(...offsets),
  maxp: bytes(u32(0x00010000), u16(count, Math.max(...points), Math.max(...contours), 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0)),
  name,
  post: bytes(u32(0x00030000, 0), u16(-100, 50), u32(0, 0, 0, 0, 0)),
};
const tags = Object.keys(tables).sort(), k = 2 ** Math.floor(Math.log2(tags.length));
let at = 12 + tags.length * 16;
const sum = (b) => { const p = pad(b); let s = 0; for (let i = 0; i < p.length; i += 4) s = (s + p.readUInt32BE(i)) >>> 0; return s; };
const directory = tags.map((t) => { const entry = bytes(Buffer.from(t), u32(sum(tables[t]), at, tables[t].length)); at += pad(tables[t]).length; return entry; });
const font = bytes(u32(0x00010000), u16(tags.length, k * 16, Math.log2(k), tags.length * 16 - k * 16), ...directory, ...tags.map((t) => pad(tables[t])));
writeFileSync(fileURLToPath(new URL('../assets/fonts/signs.ttf', import.meta.url)), font);
console.log(`signs.ttf ${font.length} bytes, ${codes.length} signs`);
