// The front of the old theatre, from the street up: doors under a canopy with lamps, two floors of tall windows between columns, the name in
// gold, small windows, a gable with two masks, people of stone and a golden heron. Every shape belongs to one of the 16 pieces of the wall.
import * as THREE from 'three';
import { bar, box, raw } from './geo.js';
import { at, ball, baluster, capital, columnBase, figure, heron, join, mask, pane, pierced, plate, shaft, surround, turned, urn } from './theatre-shapes.js';

const STONE = 0xffe7bd, TRIM = 0xfff0d2, DEEP = 0xe9cc9c, WHITE = 0xffffff;
const { PI, sin, cos } = Math;

export function theatreFront(building, { add, shade, windows, own }) {
  const cache = {};
  building.bodies.forEach((b, i) => {
    if (b.kind !== 'front') return;
    const [x, y, z] = b.pos, [w, h, d] = b.size, y0 = y - h / 2, y1 = y + h / 2, zf = z + d / 2, mid = b.strip === 1 || b.strip === 2, s = b.storey, out = b.strip === 0 ? -1 : 1;
    const solid = (geo, m = 'warmStone', t = TRIM, more) => add(raw(geo, m, { t: shade(t, 0.04) }), i, { roof: 1, f: s, ...more }); // roof: also in the city
    /** a shape that comes more than once */
    const place = (key, make, px, py, pz, o, m, t, more) => solid(at((cache[key] ??= make()).clone(), x + px, py, pz, o), m, t, more);
    const put = (a, c, lo, hi, za, zc, m = 'warmStone', t = TRIM, more) => add(box(x + a, lo, za, x + c, hi, zc, m, { t: shade(t, 0.05) }), i, { f: s, ...more });
    const gild = (...a) => put(...a, 'gilt', WHITE), glaze = (hole, lo, dz) => {
      solid(at(pane({ ...hole, y0: lo }), x, 0, z + dz), 'glass', WHITE, { glass: 1 });
      windows.push({ side: 'z+', u0: x + hole.x - hole.w, u1: x + hole.x + hole.w, y0: lo, y1: hole.y1, f: s, b: i, at: new THREE.Vector3(x + hole.x, (lo + hole.y1) / 2, z + dz) });
    };

    // the wall with its openings. Beside the house there is nothing behind it: a niche with a figure instead of a window
    const door = s === 0 && mid;
    const o = s === 0 ? { w: door ? 1.05 : 0.85, y0: y0 + (door ? 0.02 : 0.9), y1: y0 + 3.75, arch: 1 } : s === 3 ? { w: 0.62, y0: y0 + 2.05, y1: y0 + 3.5 } : { w: 0.8, y0: y0 + (s === 1 ? 0.75 : 0.6), y1: y0 + (s === 1 ? 4.1 : 3.75), arch: s === 1 };
    const holes = [-1.72, 1.72].map((c) => ({ ...o, x: c }));
    solid(at(pierced(-w / 2, w / 2, y0, y1, d, holes), x, 0, z), 'warmStone', s === 0 ? DEEP : STONE);
    // behind it the rooms that were: paper on the inside of each floor
    const lo = b.strip === 0 ? 0 : -w / 2, hi = b.strip === 3 ? 0 : w / 2;
    solid(at(pierced(lo, hi, y0 + 0.25, y1 - 0.4, 0.04, holes.filter((q) => q.x > lo && q.x < hi)), x, 0, z - d / 2 - 0.03), 'wallpaper', [0xc9a05c, 0x8a2024, 0x3f6468, 0xa08f6a][s], { roof: 0 });
    put(lo, hi, y1 - 0.4, y1 + 0.25, z - d / 2 - 0.09, z - d / 2, 'column', 0xb8a68c);
    for (const hole of holes) {
      const c = hole.x, flat = o.arch ? o.y1 - o.w : o.y1;
      if (s) solid(at(surround(hole, 0.17, 0.14), x, 0, zf - 0.02));
      if (!mid && c * out > 0) {
        put(c - o.w, c + o.w, o.y0, o.y1, z - d / 2, z - 0.05, 'warmStone', DEEP);
        if (s === 1 || s === 2) { place('foot', () => turned([[0.5, 0], [0.5, 0.2], [0.36, 0.28], [0.36, 0.42]], 12), c, o.y0, z + 0.28); place(`niche${s}`, () => figure(s === 1 ? 'scroll' : 'mask'), c, o.y0 + 0.42, z + 0.28, { s: s === 1 ? 1.08 : 1 }); }
        continue;
      }
      if (door) { // a great double door: dark wood, golden panels, a half round window over it
        const v = flat - 0.05;
        put(c - o.w, c + o.w, o.y0, v, z - 0.22, z - 0.1, 'wood', 0x9a5a3a); gild(c - o.w, c + o.w, v, v + 0.14, z - 0.22, z + 0.02);
        for (const u of [-0.53, 0.53]) for (const [p, q] of [[0.25, 1.0], [1.15, 2.35]]) { gild(c + u - 0.36, c + u + 0.36, o.y0 + p, o.y0 + q, z - 0.12, z - 0.07); put(c + u - 0.29, c + u + 0.29, o.y0 + p + 0.07, o.y0 + q - 0.07, z - 0.1, z - 0.05, 'wood', 0x6e3524); }
        for (const u of [-0.08, 0.08]) add(bar([x + c + u, o.y0 + 0.95, z], [x + c + u, o.y0 + 1.5, z], 0.03, 'gilt'), i, { f: s });
        for (let k = 1; k < 6; k++) { const a = (k / 6) * PI; add(bar([x + c, v + 0.1, z - 0.1], [x + c + cos(a) * o.w, v + 0.05 + sin(a) * o.w, z - 0.1], 0.035, 'gilt'), i, { f: s }); }
        glaze(hole, v, -0.14);
        continue;
      }
      glaze(hole, o.y0, -0.1);
      for (const u of [-o.w + 0.05, 0, o.w - 0.05]) put(c + u - 0.05, c + u + 0.05, o.y0, u ? flat : o.y1 - 0.02, z - 0.12, z - 0.03, 'enamel', WHITE);
      for (let n = s === 3 ? 2 : 3, k = 1; k <= n - (o.arch ? 0 : 1); k++) { const v = o.y0 + ((flat - o.y0) * k) / n; put(c - o.w, c + o.w, v - 0.035, v + 0.035, z - 0.12, z - 0.03, 'enamel', WHITE); }
      put(c - o.w - 0.25, c + o.w + 0.25, o.y0 - 0.2, o.y0, zf - 0.05, zf + 0.24);
      if (s === 2) { put(c - 1.08, c + 1.08, o.y1 + 0.17, o.y1 + 0.3, zf - 0.02, zf + 0.26); solid(at(plate([[-1.08, 0], [1.08, 0], [0, 0.42]], 0.2), x + c, o.y1 + 0.3, zf)); }
      if (s === 1) { // a golden shell over the arch, a stone rail before the window
        solid(ball(0.2, x + c, o.y1 + 0.1, zf + 0.12, [0.7, 1.2, 0.7]), 'gilt', WHITE);
        for (let k = 0; k < 6; k++) place('low rail', () => baluster(0.62), c - 0.72 + k * 0.29, o.y0, zf + 0.12, undefined, 'warmStone', TRIM, { d: 1 });
        put(c - 0.95, c + 0.95, o.y0 + 0.62, o.y0 + 0.74, zf, zf + 0.26);
      }
    }

    if (s === 0) { // blocks with open joints, posters between the doors
      for (let k = 0; k < 7; k++) { const v = y0 + 0.75 + k * 0.5, g = o.w + 0.12; for (const [a, c] of [[-w / 2, -1.72 - g], [-1.72 + g, 1.72 - g], [1.72 + g, w / 2]]) put(a + 0.02, c - 0.02, v, v + 0.43, zf, zf + 0.13, 'warmStone', DEEP); }
      for (const [a, c] of door ? [[-w / 2, -2.8], [-0.64, 0.64], [2.8, w / 2]] : [[-w / 2, w / 2]]) put(a, c, y0, y0 + 0.7, zf, zf + 0.22, 'warmStone', DEEP);
      for (const { x: c } of holes) solid(at(plate([[-0.16, 0], [0.16, 0], [0.24, 0.62], [-0.24, 0.62]], 0.3), x + c, o.y1 - 0.06, zf));
      const pw = mid ? 0.88 : 1.02, ph = pw * 1.5, g = new THREE.PlaneGeometry(pw, ph), uv = g.attributes.uv;
      for (let n = 0; n < 4; n++) uv.setX(n, (uv.getX(n) + b.strip) / 4);
      gild(-pw / 2 - 0.07, pw / 2 + 0.07, y0 + 0.95, y0 + 1.09 + ph, zf + 0.12, zf + 0.18); solid(at(g, x, y0 + 1.02 + ph / 2, zf + 0.19), 'theatreBills', WHITE);
    }
    if (s === 1) { put(-w / 2, w / 2, y0 - 0.12, y0 + 0.16, zf - 0.02, zf + (mid ? 0.95 : 0.42)); if (mid) canopy(); }
    // columns over two floors in the middle, flat piers at the sides
    if (s === 1 || s === 2) for (const c of [-2.95, 0, 2.95]) {
      const zc = zf + 0.46;
      if (!mid) {
        put(c - 0.36, c + 0.36, s === 1 ? y0 + 0.16 : y0, s === 2 ? y1 - 0.85 : y1, zf - 0.02, zf + 0.2);
        if (s === 2) place('flat cap', () => capital(0.32).scale(1, 1, 0.45), c, y1 - 0.85, zf + 0.12, undefined, 'gilt', WHITE); else put(c - 0.44, c + 0.44, y0 + 0.16, y0 + 0.75, zf - 0.02, zf + 0.28);
      } else if (s === 1) { place('base', () => columnBase(0.4), c, y0 + 0.16, zc); place('shaft 1', () => shaft(0.4, 0.385, 0.9, h), c, y0, zc); } else { place('shaft 2', () => shaft(0.385, 0.35, 0, h - 0.85), c, y0, zc); place('cap', () => capital(0.36), c, y1 - 0.85, zc, undefined, 'gilt', WHITE); }
    }
    if (s === 3) crown();

    /** iron and glass, gold at its edge, a row of lamps */
    function canopy() {
      const q = zf + 2.15, v = y0 - 0.12, end = b.strip === 1 ? -w / 2 : w / 2;
      put(-w / 2, w / 2, v - 0.02, v + 0.08, zf, q, 'steel', 0x8a8a84); gild(-w / 2, w / 2, v - 0.34, v + 0.2, q - 0.1, q); gild(end - 0.05, end + 0.05, v - 0.34, v + 0.2, zf, q);
      for (let k = 0; k < 14; k++) solid(ball(0.085, x - w / 2 + 0.25 + k * 0.5, v - 0.07, q + 0.04), 'bulb', WHITE, { d: k % 2 });
      for (let k = 0; k < 7; k++) put(-w / 2 + 0.45 + k, -w / 2 + 0.55 + k, v - 0.12, v, zf, q - 0.1, 'steel', 0x5a5a58, { d: 1 });
      for (const c of [-1.72, 1.72]) { solid(ball(0.24, x + c, v - 0.3, zf + 1.1, [1, 0.8, 1]), 'bulb', WHITE); add(bar([x + c, y0 + 2.2, zf + 0.1], [x + c, v + 0.1, q - 0.2], 0.035, 'steel'), i, { f: s }); }
    }
    /** the beam with the name, the great cornice, the gable and the figures */
    function crown() {
      const far = mid ? 0.95 : 0.36, up = y1 + 0.16;
      put(-w / 2, w / 2, y0, y0 + 0.22, zf - 0.02, zf + far + 0.08); put(-w / 2, w / 2, y0 + 0.22, y0 + 1.5, zf - 0.02, zf + far - 0.1); put(-w / 2, w / 2, y0 + 1.5, y0 + 1.72, zf - 0.02, zf + far + 0.18);
      if (mid) {
        const g = new THREE.PlaneGeometry(w, 1.16), uv = g.attributes.uv;
        for (let k = 0; k < 4; k++) uv.setX(k, (uv.getX(k) + b.strip - 1) / 2);
        solid(at(g, x, y0 + 0.86, zf + far - 0.085), 'theatreName', WHITE);
        for (const v of [y0 + 0.24, y0 + 1.42]) gild(-w / 2, w / 2, v, v + 0.06, zf + far - 0.1, zf + far - 0.03);
      } else for (const c of [-2.1, 0, 2.1]) place('garland', () => join([at(new THREE.TorusGeometry(0.62, 0.09, 6, 14, PI), 0, 0, 0, { rz: PI, s: [1, 0.6, 1] }), ...[-0.62, 0.62].map((u) => ball(0.13, u, 0.02, 0))]), c, y0 + 1.1, zf + far - 0.06, undefined, 'gilt', WHITE);
      for (let k = 0; k < 17; k++) put(-w / 2 + 0.1 + k * 0.408, -w / 2 + 0.3 + k * 0.408, y1 - 0.42, y1 - 0.2, zf, zf + 0.55, 'warmStone', TRIM, { d: 1 });
      put(-w / 2, w / 2, y1 - 0.5, y1 - 0.42, zf, zf + 0.3); put(-w / 2, w / 2, y1 - 0.2, y1 + 0.05, z - d / 2 - 0.1, zf + 0.85); gild(-w / 2, w / 2, y1 + 0.05, up, z - d / 2 - 0.1, zf + 0.98);
      if (!mid) { // a stone rail, a figure in the middle, an urn at the end
        for (const c of [-w / 2 + 0.35, 0, w / 2 - 0.35]) put(c - 0.35, c + 0.35, up, up + 1.05, z - 0.2, z + 0.5);
        put(-w / 2, w / 2, up, up + 0.16, z - 0.1, z + 0.4); put(-w / 2, w / 2, up + 0.9, up + 1.05, z - 0.12, z + 0.42);
        for (let k = 0; k < 14; k++) if (k !== 6 && k !== 7) place('rail', () => baluster(0.76), -w / 2 + 0.95 + k * 0.39, up + 0.15, z + 0.15, undefined, 'warmStone', TRIM, { d: k % 2 });
        solid(at(figure(b.strip ? 'mask' : 'wreath', -out * 0.2), x, up + 1.05, z + 0.15, { s: 1.12 })); solid(at(urn(), x + out * (w / 2 - 0.35), up + 1.05, z + 0.15));
        return;
      }
      // half of the gable
      // one gable over two strips: a half that stands alone breaks off (theatre-falls.js). If its own strip falls, it goes with that
      const seam = building.bodies.findIndex((o) => o.kind === 'front' && o.storey === s && o.strip === 3 - b.strip), loose = { own: own.push({ kind: 'arch', host: i, seam, at: [x, up + 1, z] }) - 1, st: 'decor' };
      const q = b.strip === 1 ? 1 : -1, high = 2.9, tilt = q * Math.atan2(high, w), long = Math.hypot(w, high), low = x - (q * w) / 2;
      solid(at(plate(q > 0 ? [[-w / 2, 0], [w / 2, 0], [w / 2, high]] : [[-w / 2, 0], [w / 2, 0], [-w / 2, high]], 0.7), x, up, z - 0.35), 'warmStone', STONE, loose);
      for (const [v, t, deep, m, c] of [[0.12, 0.3, 1.5, 'warmStone', TRIM], [0.31, 0.09, 1.62, 'gilt', WHITE]]) add({ k: 'box', c: [x, up + high / 2 + v, z + 0.2], s: [long, t, deep], rz: tilt, m, t: c }, i, { f: s, roof: 1, ...loose });
      mask(q > 0).forEach((g, k) => solid(at(g, x + q * (w / 2 - 1.05), up + 1.05, z + 0.4, { rz: -q * 0.14, s: 1.55 }), k ? 'dark' : 'gilt', WHITE, loose));
      solid(at(new THREE.TorusGeometry(0.5, 0.1, 6, 16, 2.6), x + q * (w / 2 - 3), up + 0.55, z + 0.42, { rz: 0.3, s: [1.5, 0.8, 1] }), 'gilt', WHITE, loose);
      if (q > 0) { put(w / 2 - 0.5, w / 2 + 0.5, up + high + 0.1, up + high + 0.75, z - 0.35, z + 0.65, 'warmStone', TRIM, { roof: 1, ...loose }); solid(at(heron(), x + w / 2, up + high + 0.75, z + 0.15, { s: 1.05 }), 'gilt', WHITE, loose); }
      add(box(low - 0.45, up, z - 0.3, low + 0.45, up + 1, z + 0.6, 'warmStone', { t: TRIM }), i, { f: s }); solid(at(figure(q > 0 ? 'torch' : 'lyre', q * -0.25), low, up + 1, z + 0.15, { s: 1.12 }));
    }
  });
}
