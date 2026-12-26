// The towers of the far city, for the levels (distance.js) and for the city of the start screen (menu/town.js): twelve kinds that
// differ in outline, top, width, stone and windows. Made up, none is a real building.
// walls and roofs: collectors with quad(a, b, c, d, uv, color, [seed, bay, floor height, -top]).
import * as THREE from 'three';

export const KINDS = ['deco', 'slab', 'round', 'slant', 'twin', 'taper', 'steps', 'oct', 'twist', 'stack', 'sail', 'crown'];
// how the windows sit, see the "look" of the wall shaders: 0 bands, 1 standing piers, 2 glass skin, 3 single windows
const STYLE = {
  deco: { look: 1, bay: 1.9, colors: ['#cbb894', '#b98f6c', '#d9d0bd'] },
  slab: { look: 0, bay: 3.2, colors: ['#e4e2da', '#a9a498'] },
  round: { look: 2, bay: 2.0, colors: ['#4f7f9c', '#5d8f8c'] },
  slant: { look: 2, bay: 2.4, colors: ['#2f4658', '#6c93ad'] },
  twin: { look: 1, bay: 2.6, colors: ['#9aa3a8', '#7d5f4c'] },
  taper: { look: 1, bay: 1.7, colors: ['#e9e4d6', '#8b8f93'] },
  steps: { look: 3, bay: 2.8, colors: ['#a4553c', '#c78c5e'] },
  oct: { look: 3, bay: 2.2, colors: ['#d2a878', '#b8b2a4'] },
  twist: { look: 0, bay: 2.2, colors: ['#8fb4c6', '#d3dbdc'] },
  stack: { look: 0, bay: 2.6, colors: ['#3a4348', '#8c6a52'] },
  sail: { look: 2, bay: 2.0, colors: ['#9fc3cf', '#3f6f86'] },
  crown: { look: 1, bay: 2.1, colors: ['#5a4a3e', '#4b5a55'] },
};
const TOP = ['#4d565c', '#6a6f70', '#3b4349', '#857f74'].map((c) => new THREE.Color(c));

const fract = (v) => v - Math.floor(v);
/** the dice of the shaders */
const h21 = (x, y) => { x = fract(x * 123.34); y = fract(y * 456.21); const d = x * (x + 45.32) + y * (y + 45.32); return fract((x + d) * (y + d)); };
const RANGE = [[0.03, 0.27], [0.33, 0.52], [0.58, 0.72], [0.78, 0.97]];
/** a number for the shader that gives this kind of window */
function seedFor(look, r) {
  for (let i = 0; i < 400; i++) { const s = r(), v = h21(s, 6.6); if (v > RANGE[look][0] && v < RANGE[look][1]) return s; }
  return r();
}

/** o: x, z, w, d, h (metres), color (else one of its kind), mast: how high a spire may be */
export function buildTower(walls, roofs, kind, { x, z, w, d, h, color = null, mast = 18 }, r) {
  const st = STYLE[kind], seed = seedFor(st.look, r), bay = st.bay * (0.9 + r() * 0.25), fl = 3.5 + r() * 0.5;
  const col = (color ?? new THREE.Color(st.colors[(r() * st.colors.length) | 0])).clone().multiplyScalar(0.92 + r() * 0.16), top = TOP[(r() * TOP.length) | 0];
  const paler = col.clone().multiplyScalar(0.8);
  const box = (cx, cz, a, b) => [[cx - a / 2, cz + b / 2], [cx + a / 2, cz + b / 2], [cx + a / 2, cz - b / 2], [cx - a / 2, cz - b / 2]];
  const ring = (n, a, b = a, turn = 0, cx = x, cz = z) => Array.from({ length: n }, (_, i) => { const t = turn - (i / n) * Math.PI * 2; return [cx + Math.cos(t) * a, cz + Math.sin(t) * b]; });
  /** walls from the ring at y0 up to the ring above; y1 may differ from corner to corner */
  const rise = (low, y0, high, y1, c = col, lid = true, plain = false) => {
    const n = low.length, y = (i) => (Array.isArray(y1) ? y1[i % n] : y1), H = Array.isArray(y1) ? Math.max(...y1) : y1;
    for (let i = 0; i < n; i++) {
      const a = low[i], b = low[(i + 1) % n], a1 = high[i], b1 = high[(i + 1) % n], u = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / bay)) * bay;
      const q = [[a[0], y0, a[1]], [b[0], y0, b[1]], [b1[0], y(i + 1), b1[1]], [a1[0], y(i), a1[1]]];
      if (plain) roofs.quad(...q, [[0, 0], [2, 0], [2, 2], [0, 2]], c, [seed, 0, 0, 0]);
      else walls.quad(...q, [[0, y0], [u, y0], [u, y(i + 1)], [0, y(i)]], c, [seed, bay, fl, -H - 1.2]);
    }
    if (lid) for (let i = 1; i < n - 1; i++) {
      const p = (k) => [high[k][0], y(k), high[k][1]];
      roofs.quad(p(0), p(i), p(i + 1), p(i + 1), [[0, 0], [4, 0], [4, 4], [0, 4]], plain ? c : top, [seed, 0, 0, 0]);
    }
  };
  const block = (cx, cz, a, b, y0, y1, c, lid = true) => rise(box(cx, cz, a, b), y0, box(cx, cz, a, b), y1, c, lid);
  const plant = (cx, cz, a, b, y0, y1) => rise(box(cx, cz, a, b), y0, box(cx, cz, a, b), y1, top, true, true);
  const needle = (cx, cz, y0, high, foot = 0.7) => { if (high > 2) rise(ring(4, foot, foot, 0, cx, cz), y0, ring(4, 0.06, 0.06, 0, cx, cz), y0 + high, top, false, true); };

  if (kind === 'deco') { // steps on all sides, corners that run through, a spire
    for (const [k, y0, y1] of [[1, 0, 0.5], [0.8, 0.5, 0.74], [0.6, 0.74, 0.89], [0.38, 0.89, 0.97]]) block(x, z, w * k, d * k, h * y0, h * y1, col);
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) block(x + sx * w * 0.4, z + sz * d * 0.4, w * 0.22, d * 0.22, 0, h * 0.56, paler);
    rise(box(x, z, w * 0.3, d * 0.3), h * 0.97, box(x, z, 0.8, 0.8), h * 1.05, top, false, true);
    needle(x, z, h * 1.04, mast);
  } else if (kind === 'slab') { // broad and thin, a plant room and two masts
    block(x, z, w * 1.55, d * 0.52, 0, h * 0.86, col);
    block(x + w * 0.35, z + d * 0.42, w * 0.9, d * 0.7, 0, h * 0.14, paler);
    plant(x - w * 0.18, z, w * 0.8, d * 0.34, h * 0.86, h * 0.92);
    needle(x - w * 0.4, z, h * 0.92, mast * 0.5, 0.3); needle(x - w * 0.25, z, h * 0.92, mast * 0.35, 0.3);
  } else if (kind === 'round') { // a drum with a collar and a flat dome
    const R = Math.min(w, d) * 0.5;
    rise(ring(16, R), 0, ring(16, R), h * 0.9, col); rise(ring(16, R * 1.08), h * 0.9, ring(16, R * 1.08), h * 0.93, top, true, true);
    rise(ring(16, R * 0.8), h * 0.93, ring(16, R * 0.72), h * 0.97, col); rise(ring(16, R * 0.72), h * 0.97, ring(16, R * 0.1), h * 1.02, paler, true, true);
  } else if (kind === 'slant') { // cut off at a slope, a lower wing against its back
    const s = r() < 0.5 ? 1 : -1, hi = h, lo = h * 0.78, b = box(x, z, w * 0.9, d * 0.8);
    rise(b, 0, b, s > 0 ? [hi, lo, lo, hi] : [lo, hi, hi, lo], col);
    block(x + s * w * 0.52, z + d * 0.1, w * 0.5, d * 0.62, 0, h * 0.42, paler);
  } else if (kind === 'twin') { // two slim ones, a bridge between them
    const gap = w * 0.46, bridge = h * 0.62;
    block(x - gap, z, w * 0.5, d * 0.7, 0, h, col); block(x + gap, z + 3, w * 0.5, d * 0.7, 0, h * 0.88, col);
    plant(x, z + 1.5, w * 0.6, d * 0.24, bridge, bridge + 5); block(x, z + 2, w * 1.6, d * 0.9, 0, h * 0.09, paler);
    plant(x - gap, z, w * 0.3, d * 0.4, h, h + 4); needle(x + gap, z + 3, h * 0.88, mast * 0.8, 0.5);
  } else if (kind === 'taper') { // leans in on all sides, a steep hood
    const k = 0.62; rise(box(x, z, w, d), 0, box(x, z, w * k, d * k), h * 0.86, col, false);
    rise(box(x, z, w * k, d * k), h * 0.86, box(x, z, w * 0.06, d * 0.06), h * 1.04, top, true, true); needle(x, z, h * 1.03, mast * 0.4, 0.4);
  } else if (kind === 'steps') { // terraces down to one side
    const s = r() < 0.5 ? 1 : -1;
    [[-0.42, 1, 1], [-0.02, 0.76, 0.92], [0.36, 0.52, 1.02], [0.72, 0.28, 0.86]].forEach(([at, hi, deep]) => block(x + s * at * w, z, w * 0.42, d * deep, 0, h * 0.86 * hi, at > 0.3 ? paler : col));
    plant(x - s * w * 0.42, z, w * 0.2, d * 0.5, h * 0.86, h * 0.9);
  } else if (kind === 'oct') { // eight sides, a lantern on top
    const R = Math.min(w, d) * 0.54, t = Math.PI / 8;
    rise(ring(8, R, R, t), 0, ring(8, R, R, t), h * 0.82, col); rise(ring(8, R * 0.74, R * 0.74, t), h * 0.82, ring(8, R * 0.74, R * 0.74, t), h * 0.93, col);
    rise(ring(8, R * 0.76, R * 0.76, t), h * 0.93, ring(8, R * 0.1, R * 0.1, t), h * 1.04, new THREE.Color('#5f8574'), true, true); needle(x, z, h * 1.03, mast * 0.5, 0.4);
  } else if (kind === 'twist') { // every storey turned a little against the one below
    const n = 14, R = Math.min(w, d) * 0.68;
    for (let i = 0; i < n; i++) { const k = 1 - 0.16 * (i / n), a = 0.4 + i * 0.085; rise(ring(4, R * k, R * k, a), (h * 0.95 * i) / n, ring(4, R * k, R * k, a + 0.085), (h * 0.95 * (i + 1)) / n, col, i === n - 1); }
    plant(x, z, w * 0.3, d * 0.3, h * 0.95, h);
  } else if (kind === 'stack') { // big boxes, pushed to and fro
    let y = 0; const n = 5;
    for (let i = 0; i < n; i++) { const y1 = y + (h * 0.95 * [0.26, 0.22, 0.2, 0.18, 0.14][i]), k = [1, 0.8, 0.94, 0.7, 0.8][i], c = i % 2 ? paler : col; block(x + [0, 0.12, -0.1, 0.06, -0.08][i] * w, z + [0, -0.1, 0.08, 0, 0.1][i] * d, w * k, d * k, y, y1, c); if (i) roofUnder(x, z, y, k); y = y1; }
  } else if (kind === 'sail') { // seen from the front a bow, high on one side
    const n = 7, s = r() < 0.5 ? 1 : -1, W = w * 1.15;
    for (let i = 0; i < n; i++) { const at = (i + 0.5) / n, q = (k) => h * (0.52 + 0.48 * Math.sin(Math.min(1, k * 1.12) * Math.PI * 0.5)); const b = box(x + s * (at - 0.5) * W, z, W / n, d * (0.5 + 0.22 * Math.sin(at * Math.PI))); const l = q(i / n), m = q((i + 1) / n); rise(b, 0, b, s > 0 ? [l, m, m, l] : [m, l, l, m], col); }
  } else { // crown: notched corners, open fins above the roof
    const a = w / 2, b = d / 2, n = 0.24, k = 1 - n;
    const plus = (f) => [[-a * k, b], [a * k, b], [a * k, b * k], [a, b * k], [a, -b * k], [a * k, -b * k], [a * k, -b], [-a * k, -b], [-a * k, -b * k], [-a, -b * k], [-a, b * k], [-a * k, b * k]].map(([p, q]) => [x + p * f, z + q * f]);
    rise(plus(1), 0, plus(1), h * 0.88, col);
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { rise(box(x + sx * a * k * 0.9, z + sz * b * k * 0.9, w * 0.13, d * 0.13), h * 0.88, box(x + sx * a * k * 0.72, z + sz * b * k * 0.72, w * 0.05, d * 0.05), h * 1.02, paler, true, true); }
    plant(x, z, w * 0.5, d * 0.5, h * 0.88, h * 0.94);
  }
  /** the underside where a box hangs over the one below: dark */
  function roofUnder(cx, cz, y, k) { const p = box(cx, cz, w * k * 0.98, d * k * 0.98); roofs.quad([p[3][0], y, p[3][1]], [p[2][0], y, p[2][1]], [p[1][0], y, p[1][1]], [p[0][0], y, p[0][1]], [[0, 0], [1, 0], [1, 1], [0, 1]], TOP[2], [seed, 0, 0, 0]); }
}
