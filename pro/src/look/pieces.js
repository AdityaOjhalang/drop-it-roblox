// The kinds of pieces a broken house is made of, all with ragged edges: plate, beam stub, lump, brick clump, brick, gravel,
// heap of fines, bent bars, steel section, crumpled sheet. Plain geometries round the origin, flat shaded, lit and dark spots
// in the vertex colours. Used by the torn edges in the air (break.js) and by the pile (bodies.js).
import * as THREE from 'three';
import { seeded } from './geo.js';

/** triangles with their own normals; put() takes corners as [x, y, z] */
function sheetOf() {
  const p = [], c = [], u = [], a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3(), n = [];
  return {
    put(A, B, C, shade, r = 1, g = 1, bl = 1) {
      a.set(...A); b.set(...B).sub(a); d.set(...C).sub(a); b.cross(d).normalize();
      const flat = Math.abs(b.y) > 0.6, side = Math.abs(b.x) > Math.abs(b.z);
      for (const q of [A, B, C]) {
        p.push(...q); n.push(b.x, b.y, b.z); c.push(shade * r, shade * g, shade * bl);
        u.push((flat || !side ? q[0] : q[2]) * 0.5, (flat ? q[2] : q[1]) * 0.5);
      }
    },
    done() {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
      return g;
    },
  };
}

/** a flat piece w x d with a torn outline; bite: how deep the edge is eaten */
export function plate(r, w, d, thick, bite = 0.22) {
  const s = sheetOf(), n = Math.max(9, Math.min(18, Math.round((w + d) * 3))), top = [], low = [], skew = r(0.5, -0.5);
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2 + r(0.12, -0.12), x = Math.cos(a), z = Math.sin(a), m = 1 / Math.max(Math.abs(x), Math.abs(z)), e = 1 - r(bite);
    const at = [x * m * w / 2 * e + z * skew * 0.2 * d, z * m * d / 2 * e];
    top.push([at[0], thick / 2 + r(0.03, -0.03), at[1]]);
    low.push([at[0] * r(1.06, 0.9), -thick / 2 + r(0.04, -0.04), at[1] * r(1.06, 0.9)]); // the break runs slanting through the thickness
  }
  for (let k = 0; k < n; k++) {
    const j = (k + 1) % n, e = r(0.72, 0.5);
    s.put([0, thick / 2, 0], top[j], top[k], r(1, 0.84)); s.put([0, -thick / 2, 0], low[k], low[j], r(0.8, 0.66));
    s.put(top[k], top[j], low[j], e); s.put(top[k], low[j], low[k], e * 0.92);
  }
  return s.done();
}

/** a length of beam or column along x with both ends broken off */
export function stub(r, len, h, w, torn = 0.35) {
  const s = sheetOf(), N = 5, rings = [], corner = [[1, 1], [1, -1], [-1, -1], [-1, 1]];
  for (let k = 0; k <= N; k++) {
    const end = k === 0 || k === N, x = (k / N - 0.5) * len;
    rings.push(corner.map(([a, b]) => { const chip = r() < 0.25 ? r(0.82, 0.62) : r(1.02, 0.95); return [x + (end ? r(torn, -torn) : r(0.06, -0.06)), a * h / 2 * chip, b * w / 2 * chip]; }));
  }
  for (let k = 0; k < N; k++) for (let j = 0; j < 4; j++) {
    const i = (j + 1) % 4, A = rings[k][j], B = rings[k + 1][j], C = rings[k + 1][i], D = rings[k][i], e = r(0.98, 0.78);
    s.put(A, B, C, e); s.put(A, C, D, e * 0.97);
  }
  for (const [ring, sign] of [[rings[0], -1], [rings[N], 1]]) {
    const mid = [ring[0][0] - sign * r(torn), r(0.1, -0.1) * h, r(0.1, -0.1) * w];
    for (let j = 0; j < 4; j++) { const i = (j + 1) % 4, e = r(0.66, 0.46); if (sign > 0) s.put(mid, ring[j], ring[i], e); else s.put(mid, ring[i], ring[j], e); }
  }
  return s.done();
}

export function rock(r, size, flat = 0.7) {
  const g = new THREE.IcosahedronGeometry(0.5, 0), p = g.attributes.position, moved = new Map(), s = sheetOf(), v = [];
  for (let i = 0; i < p.count; i++) {
    const key = `${p.getX(i).toFixed(2)},${p.getY(i).toFixed(2)},${p.getZ(i).toFixed(2)}`;
    if (!moved.has(key)) { const m = r(1.35, 0.6) * size; moved.set(key, [p.getX(i) * m * 1.25, p.getY(i) * m * flat, p.getZ(i) * m]); }
    v.push(moved.get(key));
  }
  for (let i = 0; i < v.length; i += 3) s.put(v[i], v[i + 1], v[i + 2], r(1, 0.66));
  g.dispose();
  return s.done();
}

function brickInto(s, r, x, y, z, l, h, w, tone) {
  // one corner is knocked off, so that it never reads as a perfect box
  const c = [-1, 1].flatMap((a) => [-1, 1].flatMap((b) => [-1, 1].map((d) => [x + a * l / 2, y + b * h / 2, z + d * w / 2]))), k = (r() * 8) | 0;
  c[k] = c[k].map((q, i) => q + ([x, y, z][i] - q) * r(0.6, 0.15));
  for (const [A, B, C, D] of [[4, 6, 7, 5], [0, 1, 3, 2], [2, 3, 7, 6], [0, 4, 5, 1], [1, 5, 7, 3], [0, 2, 6, 4]]) { const e = tone * r(1, 0.85); s.put(c[A], c[B], c[C], e); s.put(c[A], c[C], c[D], e); }
}
export function brick(r, k = 1) { const s = sheetOf(); brickInto(s, r, 0, 0, 0, 0.36 * k * r(1, 0.5), 0.12 * k, 0.17 * k, r(1, 0.7)); return s.done(); }

/** bricks still held by their mortar, the ends stepped as the joints run: lies in x and y, across long, rows high */
export function clump(r, across, rows, k = 1.35) {
  const s = sheetOf(), L = 0.36 * k, h = 0.125 * k, w = 0.24, W = across * L;
  let a = 0, b = 0;
  for (let j = 0; j < rows; j++) {
    a = Math.max(0, Math.min(across * 0.4, a + r(1.3, -1.3))); b = Math.max(0, Math.min(across * 0.4, b + r(1.3, -1.3)));
    for (let i = Math.round(a); i < across - Math.round(b); i++) brickInto(s, r, (i + (j % 2) * 0.5 + 0.5) * L - W / 2, (j + 0.5) * h - rows * h / 2, r(0.02, -0.02), L * 0.95, h * 0.9, w, r(1, 0.62));
  }
  return s.done();
}

/** many small bits over an area w x d: what lies between the big pieces */
export function gravel(r, w, d, n, most = 0.17, y = () => 0) {
  const s = sheetOf();
  for (let i = 0; i < n; i++) {
    const x = r(w / 2, -w / 2), z = r(d / 2, -d / 2), e = 0.035 + most * r() ** 2.2, at = y(x, z), t = r(1, 0.6), o = r(6.28);
    const ring = [0, 1, 2].map((k) => { const a = o + k * 2.1 + r(0.5), m = e * r(1.3, 0.7); return [x + Math.cos(a) * m, at + r(0.3) * e, z + Math.sin(a) * m]; }), tip = [x + r(e, -e) * 0.4, at + e * r(1.2, 0.6), z + r(e, -e) * 0.4];
    for (let k = 0; k < 3; k++) s.put(tip, ring[(k + 1) % 3], ring[k], t * r(1, 0.8));
  }
  return s.done();
}

/** a low heap of crushed stuff, uneven, running out to nothing at its edge; high() is its surface, for what lies on it */
export function heap(r, w, d, h) {
  const s = sheetOf(), N = 9, wave = [r(6), r(6), r(6), r(6)], out = [r(6), r(6)];
  const high = (x, z) => { const a = Math.atan2(z / d, x / w), q = Math.hypot(x / w, z / d) * 2 / (0.86 + 0.12 * Math.sin(a * 3 + out[0]) + 0.08 * Math.sin(a * 5 + out[1])); return Math.max(0, 1 - q * q) * h * (0.72 + 0.2 * Math.sin(x * 2.1 + wave[0]) * Math.sin(z * 2.7 + wave[1]) + 0.16 * Math.sin(x * 5.3 + wave[2]) * Math.sin(z * 4.7 + wave[3])) - 0.05; };
  const at = [];
  for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) { const x = (i / N - 0.5) * w * 1.1 + r(0.12, -0.12), z = (j / N - 0.5) * d * 1.1 + r(0.12, -0.12); at.push([x, high(x, z) + r(0.05, -0.02), z]); }
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const A = at[i * (N + 1) + j], B = at[(i + 1) * (N + 1) + j], C = at[(i + 1) * (N + 1) + j + 1], D = at[i * (N + 1) + j + 1];
    if (Math.max(A[1], B[1], C[1], D[1]) < 0.02) continue;
    s.put(A, C, B, r(0.92, 0.66)); s.put(A, D, C, r(0.92, 0.66));
  }
  return { geo: s.done(), high };
}

/** a few reinforcement bars that leave one point and bend away; dir is where they point */
export function bars(r, n, len, dir = [1, 0, 0], sag = 0.5, spread = 0.5) {
  const s = sheetOf(), R = 0.022;
  for (let i = 0; i < n; i++) {
    const L = len * r(1.25, 0.55), side = [r(spread, -spread), r(spread * 0.7, -spread * 0.7), r(spread, -spread)], from = [r(0.3, -0.3) * spread, r(0.12, -0.12), r(0.3, -0.3) * spread], pts = [], hook = r(0.5, -0.5);
    for (let k = 0; k <= 5; k++) { const t = k / 5; pts.push(new THREE.Vector3(from[0] + (dir[0] * t + side[0] * t * t) * L, from[1] + (dir[1] * t + side[1] * t * t - sag * t * t * t) * L, from[2] + (dir[2] * t + side[2] * t * t + hook * t ** 4) * L)); }
    for (let k = 0; k < 5; k++) {
      const A = pts[k], B = pts[k + 1], f = B.clone().sub(A).normalize(), x = new THREE.Vector3(0.3, 1, 0.2).cross(f).normalize().multiplyScalar(R), y = f.clone().cross(x), e = r(1, 0.7);
      const c = (P, a) => [P.x + x.x * Math.cos(a) + y.x * Math.sin(a), P.y + x.y * Math.cos(a) + y.y * Math.sin(a), P.z + x.z * Math.cos(a) + y.z * Math.sin(a)];
      for (let j = 0; j < 3; j++) { const a = j * 2.094, b = a + 2.094; s.put(c(A, a), c(A, b), c(B, b), e); s.put(c(A, a), c(B, b), c(B, a), e); }
    }
  }
  return s.done();
}

/** a steel section along x (web and two flanges), bent and twisted */
export function section(r, len, h = 0.34, bend = 0.5) {
  const s = sheetOf(), N = 6, tw = r(1.1, -1.1), by = r(bend, -bend), bz = r(bend, -bend), w = h * 0.62, at = (t, y, z) => { const a = tw * (t - 0.5), k = (t - 0.5) ** 2 * 4, x = (t - 0.5) * len; return [x, y * Math.cos(a) - z * Math.sin(a) + by * k, y * Math.sin(a) + z * Math.cos(a) + bz * k]; };
  for (let k = 0; k < N; k++) {
    const a = k / N, b = (k + 1) / N, e = r(1, 0.8);
    for (const [y0, z0, y1, z1] of [[-h / 2, 0, h / 2, 0], [h / 2, -w / 2, h / 2, w / 2], [-h / 2, -w / 2, -h / 2, w / 2]]) {
      const A = at(a, y0, z0), B = at(b, y0, z0), C = at(b, y1, z1), D = at(a, y1, z1);
      s.put(A, B, C, e); s.put(A, C, D, e); s.put(A, C, B, e * 0.8); s.put(A, D, C, e * 0.8);
    }
  }
  return s.done();
}

/** a crumpled sheet or panel, seen from both sides */
export function crumple(r, w, d, deep = 0.25) {
  const s = sheetOf(), N = 4, at = [];
  for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) at.push([(i / N - 0.5) * w * r(1.04, 0.9), r(deep, -deep) * 0.5 + deep * Math.sin(i * 1.3 + j * 0.4), (j / N - 0.5) * d * r(1.04, 0.9)]);
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const A = at[i * (N + 1) + j], B = at[(i + 1) * (N + 1) + j], C = at[(i + 1) * (N + 1) + j + 1], D = at[i * (N + 1) + j + 1], e = r(1, 0.75);
    s.put(A, C, B, e); s.put(A, D, C, e * 0.95); s.put(A, B, C, e * 0.8); s.put(A, C, D, e * 0.8);
  }
  return s.done();
}

/** a unit box with knocked corners, to be stretched and drawn many times (for the pools of loose pieces in fx.js) */
export function tornBox(seed) {
  const g = new THREE.BoxGeometry(1, 1, 1), p = g.attributes.position, r = seeded(seed), corner = Array.from({ length: 8 }, () => [r(1.04, 0.72), r(1.04, 0.72), r(1.04, 0.72)]);
  for (let i = 0; i < p.count; i++) { const k = (p.getX(i) > 0) * 4 + (p.getY(i) > 0) * 2 + (p.getZ(i) > 0); p.setXYZ(i, p.getX(i) * corner[k][0], p.getY(i) * corner[k][1], p.getZ(i) * corner[k][2]); }
  g.computeVertexNormals();
  return g;
}
