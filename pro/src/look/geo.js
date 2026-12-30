// Everything solid is described as a few numbers and turned into geometry when needed, so a floor can be cut or a member
// taken away by building its chunk again. UVs are in metres, so textures keep their true size on every face.
import * as THREE from 'three';
import { atOnce } from './breath.js';

export function seeded(seed = 1) {
  let s = seed >>> 0;
  return (a = 1, b = 0) => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return b + (((t ^ (t >>> 14)) >>> 0) / 4294967296) * (a - b);
  };
}

/** a box from its two corners */
export const box = (x0, y0, z0, x1, y1, z1, m, extra) => ({ k: 'box', c: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], s: [Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0)], m, ...extra });
/** a round bar from a to b */
export const bar = (a, b, r, m, extra) => ({ k: 'cyl', a, b, r, m, ...extra });
/** any ready geometry (moved into place already) */
export const raw = (geo, m, extra) => ({ k: 'raw', geo, m, ...extra });

const FACES = [
  // axis, sign, u axis, v axis
  [0, 1, 2, 1, -1], [0, -1, 2, 1, 1], [1, 1, 0, 2, -1], [1, -1, 0, 2, 1], [2, 1, 0, 1, 1], [2, -1, 0, 1, -1],
];

const v = new THREE.Vector3(), n = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler(), color = new THREE.Color();
const up = new THREE.Vector3(0, 1, 0), dir = new THREE.Vector3();

/** a list of numbers for the graphics card that grows: a town has a million of them, and plain lists are slow there */
export class Floats {
  constructor() { this.a = new Float32Array(1536); this.length = 0; }
  /** the place where the next n numbers go */
  room(n) {
    const at = this.length;
    if ((this.length += n) > this.a.length) { const was = this.a; this.a = new Float32Array(Math.max(this.length, was.length * 2)); this.a.set(was); }
    return at;
  }
  three(x, y, z) { const i = this.room(3), a = this.a; a[i] = x; a[i + 1] = y; a[i + 2] = z; }
  attribute(size) { return new THREE.BufferAttribute(this.a.slice(0, this.length), size); }
}

/** four-cornered faces, each with four numbers of its own (or four per corner) for the shader */
export class QuadList {
  constructor() { this.p = new Floats(); this.n = new Floats(); this.u = new Floats(); this.c = new Floats(); this.h = new Floats(); this.i = []; }
  /** corners, normal (any length), uv, colour, the numbers */
  put(p0, p1, p2, p3, nx, ny, nz, uv, color, h) {
    const l = Math.hypot(nx, ny, nz) || 1, k = this.p.length / 3, each = Array.isArray(h[0]);
    nx /= l; ny /= l; nz /= l;
    const u = this.u.room(8), f = this.h.room(16), U = this.u.a, F = this.h.a;
    for (let j = 0; j < 4; j++) {
      const v = j === 0 ? p0 : j === 1 ? p1 : j === 2 ? p2 : p3, o = each ? h[j] : h;
      this.p.three(v[0], v[1], v[2]); this.n.three(nx, ny, nz); this.c.three(color.r, color.g, color.b);
      U[u + j * 2] = uv[j][0]; U[u + j * 2 + 1] = uv[j][1];
      for (let m = 0; m < 4; m++) F[f + j * 4 + m] = o[m];
    }
    this.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  geometry(own = 'aHouse') {
    const g = new THREE.BufferGeometry();
    for (const [name, list, size] of [['position', this.p, 3], ['normal', this.n, 3], ['uv', this.u, 2], ['color', this.c, 3], [own, this.h, 4]]) g.setAttribute(name, list.attribute(size));
    g.setIndex(this.i);
    return g;
  }
}
/** walls and roofs of a town */
export class Quads extends QuadList {
  quad(a, b, c, d, uv, color, h) {
    const ex = b[0] - a[0], ey = b[1] - a[1], ez = b[2] - a[2], fx = d[0] - a[0], fy = d[1] - a[1], fz = d[2] - a[2];
    this.put(a, b, c, d, ey * fz - ez * fy, ez * fx - ex * fz, ex * fy - ey * fx, uv, color, h);
  }
}

class Buf {
  constructor() { this.p = new Floats(); this.n = new Floats(); this.u = new Floats(); this.c = new Floats(); this.i = []; this.b = new Floats(); this.body = -1; }
  vert(p, nn, u, w, c) {
    this.p.three(p.x, p.y, p.z); this.n.three(nn.x, nn.y, nn.z); this.c.three(c.r, c.g, c.b);
    const k = this.u.room(2); this.u.a[k] = u; this.u.a[k + 1] = w;
    const j = this.b.room(1); this.b.a[j] = this.body;
    return this.p.length / 3 - 1;
  }
}

function addBox(buf, part, yMax) {
  let [cx, cy, cz] = part.c;
  let [sx, sy, sz] = part.s;
  if (yMax !== undefined && !part.rx && !part.rz) {
    const lo = cy - sy / 2;
    if (lo >= yMax) return;
    if (cy + sy / 2 > yMax) { sy = yMax - lo; cy = lo + sy / 2; }
  }
  e.set(part.rx || 0, part.ry || 0, part.rz || 0, 'YXZ');
  q.setFromEuler(e);
  color.set(part.t ?? 0xffffff);
  const half = [sx / 2, sy / 2, sz / 2];
  // a different patch of the texture on every piece
  const ou = ((cx * 7.31 + cz * 3.77 + cy * 1.13) % 4), ov = ((cx * 2.17 + cz * 5.51 + cy * 0.71) % 4);
  // of a sheet (paper, glass, wire) only the two faces one can see
  const thin = part.s.findIndex((v) => v <= 0.012);
  for (const [axis, sign, au, av, su] of FACES) {
    if (thin >= 0 && axis !== thin) continue;
    // a phone never looks under small things
    if (buf.low && axis === 1 && sign < 0 && sx < 2 && sz < 2) continue;
    if (part.skip && part.skip.includes(axis * 2 + (sign < 0 ? 1 : 0))) continue;
    n.set(0, 0, 0).setComponent(axis, sign).applyQuaternion(q);
    const ids = [];
    for (let i = 0; i < 4; i++) {
      const du = i === 1 || i === 2 ? 1 : -1, dv = i >= 2 ? 1 : -1;
      v.setComponent(axis, sign * half[axis]).setComponent(au, du * su * half[au]).setComponent(av, dv * half[av]);
      // v runs along the second axis; flat faces count it backwards so the winding stays outward
      const u = du * half[au], w = dv * half[av];
      v.applyQuaternion(q);
      v.x += cx; v.y += cy; v.z += cz;
      let uu = u + ou, vv = w + ov;
      if (part.seam) uu = u + su * part.c[au]; // many pieces, one wall: the bricks run on over the joints
      if (axis !== 1) vv = v.y + (part.voff || 0);
      if (part.swapUV) [uu, vv] = [vv, uu];
      ids.push(buf.vert(v, n, uu, vv, color));
    }
    // wind so that the face points along its normal
    const [a, b, c, d] = ids;
    const P = buf.p.a;
    const ex = P[b * 3] - P[a * 3], ey = P[b * 3 + 1] - P[a * 3 + 1], ez = P[b * 3 + 2] - P[a * 3 + 2];
    const fx = P[d * 3] - P[a * 3], fy = P[d * 3 + 1] - P[a * 3 + 1], fz = P[d * 3 + 2] - P[a * 3 + 2];
    const dot = (ey * fz - ez * fy) * n.x + (ez * fx - ex * fz) * n.y + (ex * fy - ey * fx) * n.z;
    if (dot > 0) buf.i.push(a, b, c, a, c, d);
    else buf.i.push(a, c, b, a, d, c);
  }
}

function addGeometry(buf, geo, tint, yMax) {
  const p = geo.attributes.position, nn = geo.attributes.normal, uv = geo.attributes.uv, col = geo.attributes.color, idx = geo.index;
  const base = buf.p.length / 3;
  color.set(tint ?? 0xffffff);
  if (yMax !== undefined) {
    geo.boundingBox || geo.computeBoundingBox();
    if (geo.boundingBox.min.y >= yMax) return;
  }
  const c2 = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    if (yMax !== undefined && v.y > yMax) v.y = yMax;
    n.fromBufferAttribute(nn, i);
    c2.copy(color);
    if (col) c2.r *= col.getX(i), c2.g *= col.getY(i), c2.b *= col.getZ(i);
    buf.vert(v, n, uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0, c2);
  }
  if (idx) for (let i = 0; i < idx.count; i++) buf.i.push(base + idx.getX(i));
  else for (let i = 0; i < p.count; i++) buf.i.push(base + i);
}

function addCyl(buf, part, yMax, low) {
  const a = new THREE.Vector3(...part.a), b = new THREE.Vector3(...part.b);
  if (yMax !== undefined) {
    if (Math.min(a.y, b.y) >= yMax) return;
    for (const [hi, lo] of [[a, b], [b, a]]) if (hi.y > yMax) hi.lerp(lo, (hi.y - yMax) / (hi.y - lo.y));
  }
  dir.subVectors(b, a);
  const len = dir.length();
  const seg = low ? (part.shell ? 14 : part.r > 0.12 ? 8 : 5) : part.seg ?? (part.r > 0.12 ? 14 : 8);
  const geo = new THREE.CylinderGeometry(part.r1 ?? part.r, part.r, len, seg, 1, !!part.open);
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * Math.PI * 2 * part.r, uv.getY(i) * len);
  geo.applyQuaternion(q.setFromUnitVectors(up, dir.normalize()));
  geo.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  addGeometry(buf, geo, part.t);
  geo.dispose();
}

/** one geometry from many parts of one material. ranges tell which part each triangle came from. */
export const merge = (...o) => atOnce(merging(...o));
/** the same, with pauses */
export function* merging(parts, yMax, low) {
  const buf = new Buf(), ranges = [];
  buf.low = low;
  let k = 0;
  for (const part of parts) {
    if (++k % 32 === 0) yield;
    const before = buf.i.length;
    // the body it moves with, plus a fraction that says what can break off it: glass, or the outer skin
    buf.body = part.bd >= 0 ? part.bd + (part.glass ? 0.25 : part.skin ? 0.5 + part.skin * 0.45 : 0) : -1;
    if (part.k === 'box') addBox(buf, part, yMax);
    else if (part.k === 'cyl') addCyl(buf, part, yMax, low);
    else addGeometry(buf, part.geo, part.t, yMax);
    if (buf.i.length > before) ranges.push([before / 3, buf.i.length / 3, part]);
  }
  yield;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', buf.p.attribute(3));
  geo.setAttribute('normal', buf.n.attribute(3));
  geo.setAttribute('uv', buf.u.attribute(2));
  geo.setAttribute('color', buf.c.attribute(3));
  geo.setAttribute('aBody', buf.b.attribute(1));
  geo.setIndex(buf.i);
  geo.computeBoundingSphere();
  geo.computeBoundingBox();
  geo.userData.ranges = ranges;
  return geo;
}

export function partAt(geo, face) {
  const r = geo.userData.ranges;
  let lo = 0, hi = r.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (face < r[mid][0]) hi = mid - 1;
    else if (face >= r[mid][1]) lo = mid + 1;
    else return r[mid][2];
  }
  return null;
}
