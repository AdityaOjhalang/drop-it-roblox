// The rigid pieces of a run. The whole house stays merged in a few meshes: each vertex knows its body, and the vertex
// shader moves it by that body's pose, read from a small texture. Broken slabs reuse 6 pre-built shattered shapes
// (tilted jagged chunks, missing corners, bent bars, rubble heaps) merged once so there is no mid-fall hitch.
// Texture, one row per body: position + glass visible | rotation | rest position + visible | outer skin broke + dust.
// The second half of the rows (i + N) holds the poses for the broken slabs, broken faces and smashed lumps.
import * as THREE from 'three';
import { seeded, merge, raw } from './geo.js';
import { createBreak } from './break.js';
import { bars, stub } from './pieces.js';
import { shownAt } from './blast/wave.js';
import { createWreck, isWreck } from './wreck/index.js';
import { createConcrete, isConcrete } from './wreck/concrete/index.js';
import { createBrick, isBrick } from './wreck/brick/index.js';

const PARS = /* glsl */`
attribute float aBody; uniform sampler2D bodyTex;
varying float vDust; varying float vBodyUp;
vec3 qrot(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }`;

// ---------------- 6 reusable shattered-slab archetypes (canonical 6.0 x 4.2 m bay, built once)
let ARCHETYPES = null;

function makeBuf() { return { p: [], n: [], u: [], c: [], i: [] }; }

/** append a Three BufferGeometry into a plain buffer with transform and vertex tint */
function pushGeo(dst, geo, mat4, tint = 1) {
  const flat = geo.index ? geo.toNonIndexed() : geo;
  const p = flat.attributes.position, nn = flat.attributes.normal, uv = flat.attributes.uv, col = flat.attributes.color;
  const nMat = new THREE.Matrix3().getNormalMatrix(mat4);
  const v = new THREE.Vector3(), nor = new THREE.Vector3();
  const base = dst.p.length / 3;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).applyMatrix4(mat4);
    nor.fromBufferAttribute(nn, i).applyMatrix3(nMat).normalize();
    dst.p.push(v.x, v.y, v.z);
    dst.n.push(nor.x, nor.y, nor.z);
    dst.u.push(uv ? uv.getX(i) : v.x * 0.5, uv ? uv.getY(i) : v.z * 0.5);
    const cr = col ? col.getX(i) * tint : tint, cg = col ? col.getY(i) * tint : tint, cb = col ? col.getZ(i) * tint : tint;
    dst.c.push(cr, cg, cb);
    dst.i.push(base + i);
  }
  if (flat !== geo) flat.dispose();
}

/** jagged concrete slab chunk from a 2D polygon in bay metres, with rough edges and independent tilt/shift */
function addShard(dst, pts, thick, { rx = 0, ry = 0, rz = 0, dx = 0, dy = 0, dz = 0 }, r) {
  // subdivide each polygon edge with ragged fracture offsets
  const ring = [];
  for (let k = 0; k < pts.length; k++) {
    const a = pts[k], b = pts[(k + 1) % pts.length];
    const ex = b[0] - a[0], ez = b[1] - a[1], len = Math.hypot(ex, ez) || 1;
    const nx = -ez / len, nz = ex / len;
    const steps = len > 2.2 ? 4 : len > 1.1 ? 3 : 2;
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      const jag = s === 0 ? r(0.12, -0.12) : r(0.24, -0.24);
      ring.push([a[0] + ex * t + nx * jag, a[1] + ez * t + nz * jag]);
    }
  }
  const n = ring.length;
  let cx = 0, cz = 0;
  for (const [x, z] of ring) { cx += x; cz += z; }
  cx /= n; cz /= n;
  const mat = new THREE.Matrix4().compose(
    new THREE.Vector3(cx + dx, dy, cz + dz),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')),
    new THREE.Vector3(1, 1, 1),
  );
  const top = ring.map(([x, z]) => new THREE.Vector3(x - cx, thick * 0.5 + r(0.05, -0.04), z - cz).applyMatrix4(mat));
  const bot = ring.map(([x, z]) => new THREE.Vector3(x - cx, -thick * 0.5 + r(0.05, -0.05), z - cz).applyMatrix4(mat));
  const cTop = new THREE.Vector3(0, thick * 0.5 + r(0.06, -0.04), 0).applyMatrix4(mat);
  const cBot = new THREE.Vector3(0, -thick * 0.5 + r(0.04, -0.06), 0).applyMatrix4(mat);
  const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), fn = new THREE.Vector3();
  const tri = (a, b, c, shade, uvSide) => {
    e1.subVectors(b, a); e2.subVectors(c, a); fn.crossVectors(e1, e2).normalize();
    const base = dst.p.length / 3;
    for (const q of [a, b, c]) {
      dst.p.push(q.x, q.y, q.z);
      dst.n.push(fn.x, fn.y, fn.z);
      dst.u.push(uvSide ? (q.x + q.z) * 0.65 : q.x * 0.45, uvSide ? q.y * 0.9 : q.z * 0.45);
      dst.c.push(shade, shade * 0.98, shade * 0.95);
    }
    dst.i.push(base, base + 1, base + 2);
  };
  // top cap (CCW looking down => outward +y: a, c, b)
  for (let k = 0; k < n; k++) {
    const a = top[k], b = top[(k + 1) % n];
    tri(cTop, b, a, r(0.95, 0.74), false);
    tri(cBot, bot[k], bot[(k + 1) % n], r(0.82, 0.66), false);
    // fractured side quad (darker raw broken concrete edge)
    const t0 = top[k], t1 = top[(k + 1) % n], b0 = bot[k], b1 = bot[(k + 1) % n];
    const sh = r(0.68, 0.48);
    tri(t0, t1, b1, sh, true);
    tri(t0, b1, b0, sh * 0.92, true);
  }
  return { ring, mat, cx, cz };
}

function createArchetypes() {
  if (ARCHETYPES) return ARCHETYPES;
  const r = seeded(404);
  // 6 distinct fracture patterns in canonical 6.0 x 4.2 m bay (x in [-3, 3], z in [-2.1, 2.1])
  // Most patterns deliberately drop a corner or bite deep wedges out so slabs never read as intact rectangles
  const patterns = [
    // 0: diagonal split + missing front-right corner
    [
      [[-3.0, -2.1], [0.5, -2.1], [-0.4, 0.3], [-3.0, 1.1]],
      [[0.7, -2.1], [3.0, -2.1], [2.9, 0.2], [0.1, -0.1]],
      [[-2.9, 1.1], [-0.2, 0.4], [1.4, 2.0], [-2.5, 2.1]],
    ],
    // 1: cross-cracked into 4 uneven tilted quadrants with center sunken
    [
      [[-3.0, -2.0], [-0.2, -2.1], [0.1, -0.1], [-2.9, 0.2]],
      [[0.2, -2.0], [2.8, -1.9], [2.9, 0.1], [0.2, -0.2]],
      [[-2.8, 0.3], [0.0, 0.1], [-0.3, 2.1], [-3.0, 1.9]],
      [[0.3, 0.2], [2.9, 0.3], [2.4, 1.8], [0.1, 2.0]],
    ],
    // 2: shear split + missing back-left corner, 4 stepped pieces
    [
      [[-1.1, -2.1], [1.4, -2.0], [0.9, 0.4], [-1.5, 0.0]],
      [[1.5, -2.0], [3.0, -1.8], [3.0, 1.6], [1.2, 0.9]],
      [[-3.0, -0.3], [-1.3, 0.1], [-0.8, 2.1], [-2.9, 2.0]],
      [[-0.7, 0.5], [1.1, 0.9], [2.3, 2.1], [-0.6, 2.1]],
    ],
    // 3: heavy smash — 3 tilted slabs + corner gap
    [
      [[-3.0, -2.1], [2.1, -2.1], [1.4, -0.3], [-2.9, -0.1]],
      [[-2.9, 0.2], [-0.1, 0.0], [0.4, 2.0], [-2.4, 2.1]],
      [[0.3, 0.1], [2.9, -0.2], [2.7, 1.7], [0.6, 2.0]],
    ],
    // 4: hinged V-fold across the bay + side fragments
    [
      [[-3.0, -2.0], [-0.1, -2.1], [-0.2, 2.0], [-2.8, 2.1]],
      [[0.1, -2.0], [2.7, -1.8], [2.9, 0.5], [0.1, 0.3]],
      [[0.2, 0.6], [2.8, 0.6], [2.2, 2.1], [0.1, 1.9]],
    ],
    // 5: 5 chaotic smaller tumbled plates
    [
      [[-3.0, -2.1], [-0.5, -2.0], [-0.8, -0.1], [-2.9, -0.2]],
      [[-0.3, -2.1], [1.9, -2.0], [1.6, 0.0], [-0.5, -0.2]],
      [[1.9, -1.7], [3.0, -1.9], [2.9, 1.2], [1.7, 0.6]],
      [[-2.9, 0.1], [0.2, 0.1], [-0.1, 2.0], [-2.7, 1.9]],
      [[0.4, 0.3], [2.6, 0.8], [2.0, 2.1], [0.2, 2.0]],
    ],
  ];

  // reusable jagged lump geometry for rubble heaps on slabs
  const lumpGeo = (seed) => {
    const g = new THREE.IcosahedronGeometry(0.55, 0), p = g.attributes.position, rr = seeded(seed), moved = new Map();
    for (let i = 0; i < p.count; i++) {
      const k = `${p.getX(i).toFixed(2)},${p.getY(i).toFixed(2)},${p.getZ(i).toFixed(2)}`;
      if (!moved.has(k)) moved.set(k, new THREE.Vector3(p.getX(i), p.getY(i), p.getZ(i)).multiplyScalar(rr(1.35, 0.65)));
      p.setXYZ(i, ...moved.get(k).toArray());
    }
    g.computeVertexNormals();
    return g;
  };
  const lumps = [lumpGeo(11), lumpGeo(23)];
  const brickBox = new THREE.BoxGeometry(1, 1, 1);

  ARCHETYPES = patterns.map((polyList, pIdx) => {
    const concrete = makeBuf(), brick = makeBuf(), brickMound = makeBuf(), rebar = makeBuf(), roofExtra = makeBuf(), roofMetal = makeBuf();
    const towerPanel = makeBuf(), towerAlu = makeBuf(), towerFurn = makeBuf(), towerDark = makeBuf();
    const shards = [];
    for (const pts of polyList) {
      const thick = r(0.32, 0.2);
      const tf = {
        rx: r(0.28, -0.28),
        ry: r(0.16, -0.16),
        rz: r(0.28, -0.28),
        dx: r(0.38, -0.38),
        dy: r(0.14, -0.36),
        dz: r(0.34, -0.34),
      };
      shards.push({ ...addShard(concrete, pts, thick, tf, r), thick, tf });
    }
    // bent exposed rebar rods sticking out of the jagged edges & cracks
    for (let k = 0; k < 9; k++) {
      const sh = shards[k % shards.length];
      const pt = sh.ring[(r(sh.ring.length)) | 0];
      const dirX = pt[0] - sh.cx, dirZ = pt[1] - sh.cz, dl = Math.hypot(dirX, dirZ) || 1;
      const ux = dirX / dl, uz = dirZ / dl;
      const s0 = new THREE.Vector3(pt[0] - sh.cx - ux * 0.15, r(0.06, -0.06), pt[1] - sh.cz - uz * 0.15).applyMatrix4(sh.mat);
      const len = r(1.25, 0.45);
      const s1 = s0.clone().add(new THREE.Vector3(ux * len * 0.55 + r(0.15, -0.15), r(0.22, -0.12), uz * len * 0.55 + r(0.15, -0.15)));
      const s2 = s1.clone().add(new THREE.Vector3(ux * len * 0.45 + r(0.35, -0.35), r(0.38, -0.28), uz * len * 0.45 + r(0.35, -0.35)));
      const tube = new THREE.TubeGeometry(bent([s0, s1, s2]), 3, r(0.03, 0.022), 4);
      pushGeo(rebar, tube, new THREE.Matrix4(), r(0.95, 0.65));
      tube.dispose();
    }
    // loose concrete lumps and dusty brick heaps nestled low on top of the tilted shards
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), pos = new THREE.Vector3();
    for (let k = 0; k < 10; k++) {
      const sh = shards[k % shards.length];
      const lx = r(1.1, -1.1), lz = r(0.85, -0.85);
      const sz = r(0.48, 0.16);
      pos.set(lx, sh.thick * 0.45 + sz * 0.16, lz).applyMatrix4(sh.mat);
      q.setFromEuler(e.set(r(0.8, -0.8), r(6), r(0.8, -0.8)));
      sc.set(sz * r(1.65, 0.85), sz * r(0.62, 0.32), sz * r(1.4, 0.75));
      m4.compose(pos, q, sc);
      pushGeo(concrete, lumps[k % 2], m4, r(0.86, 0.58));
    }
    for (let k = 0; k < 12; k++) {
      const sh = shards[(k + 1) % shards.length];
      const lx = r(1.25, -1.25), lz = r(0.95, -0.95);
      const sx = r(0.58, 0.2), sy = r(0.22, 0.08), sz = r(0.45, 0.16);
      pos.set(lx, sh.thick * 0.45 + sy * 0.38, lz).applyMatrix4(sh.mat);
      q.setFromEuler(e.set(r(0.55, -0.55), r(6), r(0.55, -0.55)));
      m4.compose(pos, q, sc.set(sx, sy, sz));
      pushGeo(brick, brickBox, m4, r(0.95, 0.65));
    }
    // dense jagged brick-heap cover for brick-bearing buildings (buries concrete slabs under real tumbled brickwork)
    for (let k = 0; k < 22; k++) {
      const sh = shards[k % shards.length];
      const lx = r(1.65, -1.65), lz = r(1.25, -1.25);
      const sz = r(0.72, 0.28);
      pos.set(lx, sh.thick * 0.44 + sz * 0.22, lz).applyMatrix4(sh.mat);
      q.setFromEuler(e.set(r(0.9, -0.9), r(6.28), r(0.9, -0.9)));
      sc.set(sz * r(1.75, 0.9), sz * r(0.72, 0.36), sz * r(1.5, 0.8));
      m4.compose(pos, q, sc);
      pushGeo(brickMound, lumps[k % 2], m4, r(1.0, 0.64));
    }
    for (let k = 0; k < 14; k++) {
      const sh = shards[(k + 2) % shards.length];
      const lx = r(1.5, -1.5), lz = r(1.1, -1.1);
      const sx = r(0.52, 0.22), sy = r(0.22, 0.10), sz = r(0.36, 0.16);
      pos.set(lx, sh.thick * 0.48 + sy * 0.48, lz).applyMatrix4(sh.mat);
      q.setFromEuler(e.set(r(0.7, -0.7), r(6.28), r(0.7, -0.7)));
      m4.compose(pos, q, sc.set(sx, sy, sz));
      pushGeo(brickMound, brickBox, m4, r(1.0, 0.68));
    }
    // extra rubble heaps & crushed bent pipes for roof slabs
    for (let k = 0; k < 8; k++) {
      const sh = shards[k % shards.length];
      const lx = r(1.3, -1.3), lz = r(1.0, -1.0), sz = r(0.62, 0.22);
      pos.set(lx, sh.thick * 0.46 + sz * 0.2, lz).applyMatrix4(sh.mat);
      q.setFromEuler(e.set(r(0.8, -0.8), r(6), r(0.8, -0.8)));
      m4.compose(pos, q, sc.set(sz * 1.6, sz * 0.55, sz * 1.25));
      pushGeo(roofExtra, lumps[k % 2], m4, r(0.84, 0.56));
    }
    if (pIdx % 2 === 0) {
      // a bent, crushed roof vent pipe lying crookedly on the wrecked roof
      const sh = shards[0];
      const a = new THREE.Vector3(r(0.8, -0.8), sh.thick * 0.5 + 0.08, r(0.6, -0.6)).applyMatrix4(sh.mat);
      const b = a.clone().add(new THREE.Vector3(r(0.5, 0.15), r(0.32, 0.08), r(0.5, -0.5)));
      const c = b.clone().add(new THREE.Vector3(r(0.7, 0.2), r(0.05, -0.15), r(0.5, -0.5)));
      const pipe = new THREE.TubeGeometry(bent([a, b, c]), 4, 0.11, 6);
      pushGeo(roofMetal, pipe, new THREE.Matrix4(), 0.78);
      pipe.dispose();
    }
    // office-tower wreckage kit: broken architectural spandrel ribs, twisted dark window mullions, crushed desks & chairs
    for (let k = 0; k < 4; k++) {
      const sh = shards[k % shards.length];
      const sx = r(3.4, 1.4), sy = r(0.78, 0.42), sz = r(0.55, 0.28);
      pos.set(r(1.3, -1.3), sh.thick * 0.5 + sy * 0.36, r(1.0, -1.0)).applyMatrix4(sh.mat);
      q.setFromEuler(e.set(r(0.45, -0.45), r(1.2, -1.2), r(0.35, -0.35)));
      m4.compose(pos, q, sc.set(sx, sy, sz));
      pushGeo(towerPanel, brickBox, m4, r(0.95, 0.74));
    }
    for (let k = 0; k < 5; k++) {
      const sh = shards[(k + 1) % shards.length];
      pos.set(r(1.6, -1.6), sh.thick * 0.45 + r(0.45, 0.1), r(1.1, -1.1)).applyMatrix4(sh.mat);
      q.setFromEuler(e.set(r(0.6, -0.6), r(6.28), r(0.6, -0.6)));
      m4.compose(pos, q, sc.set(r(2.6, 1.1), 0.1, 0.12));
      pushGeo(towerAlu, brickBox, m4, r(0.9, 0.65));
    }
    // broken office furniture (desk tops, filing cabinets & office chairs) nestled among the fallen floor slabs
    for (let k = 0; k < 3; k++) {
      const sh = shards[(k + 2) % shards.length];
      pos.set(r(1.4, -1.4), sh.thick * 0.5 + 0.18, r(1.0, -1.0)).applyMatrix4(sh.mat);
      q.setFromEuler(e.set(r(0.5, -0.5), r(6.28), r(0.5, -0.5)));
      m4.compose(pos, q, sc.set(r(1.45, 0.9), 0.08, r(0.75, 0.5)));
      pushGeo(towerFurn, brickBox, m4, r(0.95, 0.7));
    }
    for (let k = 0; k < 3; k++) {
      const sh = shards[k % shards.length];
      pos.set(r(1.4, -1.4), sh.thick * 0.5 + 0.25, r(1.0, -1.0)).applyMatrix4(sh.mat);
      q.setFromEuler(e.set(r(0.8, -0.8), r(6.28), r(0.8, -0.8)));
      m4.compose(pos, q, sc.set(0.52, 0.55, 0.48));
      pushGeo(towerDark, brickBox, m4, r(0.9, 0.65));
    }
    return { concrete, brick, brickMound, rebar, roofExtra, roofMetal, towerPanel, towerAlu, towerFurn, towerDark };
  });
  for (const g of lumps) g.dispose();
  brickBox.dispose();
  return ARCHETYPES;
}

/** combine copied archetype buffers for all slabs into one BufferGeometry with aBody attributes */
function packSlabs(entries) {
  let nVert = 0, nIdx = 0;
  for (const { src } of entries) { nVert += src.p.length / 3; nIdx += src.i.length; }
  if (!nVert) return null;
  const pos = new Float32Array(nVert * 3), nor = new Float32Array(nVert * 3), uv = new Float32Array(nVert * 2), col = new Float32Array(nVert * 3), bod = new Float32Array(nVert);
  const idx = nVert > 65535 ? new Uint32Array(nIdx) : new Uint16Array(nIdx);
  let vo = 0, io = 0;
  for (const { src, sx, sz, bx, by, bz, row, flipX, flipZ, bend } of entries) {
    const cnt = src.p.length / 3;
    const fx = flipX ? -sx : sx, fz = flipZ ? -sz : sz;
    const flipWinding = (flipX ? 1 : 0) ^ (flipZ ? 1 : 0);
    for (let k = 0; k < cnt; k++) {
      const k3 = k * 3, o3 = (vo + k) * 3;
      pos[o3] = bx + src.p[k3] * fx;
      pos[o3 + 1] = by + src.p[k3 + 1];
      pos[o3 + 2] = bz + src.p[k3 + 2] * fz;
      const nx = src.n[k3] * (flipX ? -1 : 1), ny = src.n[k3 + 1], nz = src.n[k3 + 2] * (flipZ ? -1 : 1);
      const nl = Math.hypot(nx, ny, nz) || 1;
      nor[o3] = nx / nl; nor[o3 + 1] = ny / nl; nor[o3 + 2] = nz / nl;
      if (bend) { // a floor of a round building: the bay is bent round the middle of the house
        const a = bend.a + src.p[k3] * fx * bend.wide, d = bend.r - src.p[k3 + 2] * fz * bend.deep, c = Math.cos(a), s = Math.sin(a), nr = nor[o3 + 2], nt = nor[o3];
        pos[o3] = c * d; pos[o3 + 2] = s * d;
        nor[o3] = -s * nt - c * nr; nor[o3 + 2] = c * nt - s * nr;
      }
      uv[(vo + k) * 2] = src.u[k * 2]; uv[(vo + k) * 2 + 1] = src.u[k * 2 + 1];
      col[o3] = src.c[k3]; col[o3 + 1] = src.c[k3 + 1]; col[o3 + 2] = src.c[k3 + 2];
      bod[vo + k] = row;
    }
    for (let k = 0; k < src.i.length; k += 3) {
      if (flipWinding) {
        idx[io + k] = vo + src.i[k];
        idx[io + k + 1] = vo + src.i[k + 2];
        idx[io + k + 2] = vo + src.i[k + 1];
      } else {
        idx[io + k] = vo + src.i[k];
        idx[io + k + 1] = vo + src.i[k + 1];
        idx[io + k + 2] = vo + src.i[k + 2];
      }
    }
    vo += cnt; io += src.i.length;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('aBody', new THREE.BufferAttribute(bod, 1));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  geo.computeBoundingSphere();
  return geo;
}

/** detail: 1 all torn edges, strips and rubble, down to 0.35 for a phone */
/** a short curve for a bar; measured roughly, which is enough and much faster */
const bent = (at) => { const c = new THREE.CatmullRomCurve3(at); c.arcLengthDivisions = 16; return c; };

export function createBodies(building, detail = 1) {
  const list = building.bodies, N = list.length;
  const maxStorey = Math.max(1, ...list.map((b) => b.storey));
  const isBrickBuilding = list.filter((b) => b.kind === 'wall' && b.material === 'brick').length >= 12;
  const red = building.houses?.flatMap((h) => h.bodies.map(() => !h.columns)) ?? null; // a street: the bodies of the brick houses
  const isSky = !!building.belts || (building.grid.levels?.at(-1) ?? 0) >= 110;
  const isTower = maxStorey >= 12 && !isBrickBuilding;
  const isTall = maxStorey >= 8;
  const BITS = 12, coreRow = new Map(); // a toppled core breaks into this many pieces per body, each with a row of its own
  if (isTower) list.forEach((b, i) => { if (b.kind === 'core' && b.parts?.length === 3) coreRow.set(i, N * 2 + coreRow.size * BITS); });
  const tearRow = N * 2 + coreRow.size * BITS, tear = createBreak(list, building.ring ? 'round' : isSky ? 'steel' : isTower ? 'office' : isBrickBuilding ? 'brick' : 'concrete', detail, tearRow, red, building.ring);
  const ownRow = tearRow + tear.rows, ROWS = ownRow + (building.front ? 512 : 0); // theatre: the things of the hall that fall by themselves (theatre-falls.js)
  const data = new Float32Array(ROWS * 16);
  const tex = new THREE.DataTexture(data, 4, ROWS, THREE.RGBAFormat, THREE.FloatType);
  const uniforms = { bodyTex: { value: tex } };
  let run = null, H = null, M = null, fx = null, floors = null, scene = null;
  let W = null; // the Glass Tower breaks in its own way (wreck/): W.on while a finished run is shown
  let K = null; // Pencil Office too (wreck/concrete/): K.on while a finished run is shown
  const plain = new Map(), gate = isWreck(building) ? new Float32Array(N) : null; // the shaders of the materials before patch(); and for break.js the tick the front came, -1: not yet
  let applied = 0, evented = 0, moving = false;
  const changed = new Map(); // body -> {parts, faces}
  const glazed = new Set();
  // columns/cores show broken ends when damaged; slabs swap completely to shattered multi-piece assemblies
  const wear = list.map((b) => (b.kind !== 'slab' && b.material === 'concrete' ? ['y+', 'y-'] : []));
  const isSlab = list.map((b) => b.kind === 'slab');
  const torn = new Uint8Array(N);
  const shattered = new Uint8Array(N), shatterAt = new Float32Array(N);
  const loose = new Uint8Array(N), since = new Float32Array(N), broke = new Float32Array(N), dust = new Float32Array(N);
  const last = new Float32Array(N * 3), went = new Float32Array(N).fill(-1); // where it was, and the tick it began to give way
  const KEEP = { loose, torn, shattered, shatterAt, since, broke, dust, went, last }, snaps = new Map(), EVERY = 40; // the state of the house now and then, to go back to
  const panes = new Float32Array(N).fill(1), glassPlan = new Map(); // skyscraper: the share of the glass that still hangs, and when it starts to go

  // deterministic per-slab settle offsets (slump lower, spread wider, step roof bays unevenly)
  const sr = seeded(909);
  const halfW = Math.max(4, ...list.map((b) => Math.abs(b.pos[0]) + b.size[0] / 2));
  const halfD = Math.max(4, ...list.map((b) => Math.abs(b.pos[2]) + b.size[2] / 2));
  const lieR = seeded(1931);
  const settleOff = list.map((b) => {
    if (b.kind !== 'slab') return null;
    const isRoof = b.storey === maxStorey;
    const rad = Math.hypot(b.pos[0], b.pos[2]) || 1;
    const edge = Math.max(Math.abs(b.pos[0]) / halfW, Math.abs(b.pos[2]) / halfD);
    const spread = isTower ? (0.18 + edge * 0.42) * sr(1.15, 0.75) : (0.35 + edge * 1.15) * sr(1.25, 0.7);
    const dx = (b.pos[0] / rad) * spread + sr(isTower ? 0.25 : 0.45, isTower ? -0.25 : -0.45);
    const dz = (b.pos[2] / rad) * spread + sr(0.45, -0.45);
    const step = isRoof ? sr(-0.25, -1.15) : -(0.18 + (b.storey / maxStorey) * (isTower ? 0.45 : 0.78)) + sr(0.18, -0.28);
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(
      sr(isRoof ? 0.24 : 0.19, isRoof ? -0.24 : -0.19),
      sr(0.16, -0.16),
      sr(isRoof ? 0.24 : 0.19, isRoof ? -0.24 : -0.19),
      'YXZ',
    ));
    // where a toppled tower lies its floors do not stay on edge like books on a shelf: most fall over, some lean
    const flat = lieR() < 0.22 ? lieR(1.0, 0.6) : lieR(0.42, 0.05), round = lieR(6.28);
    return { dx, dy: step, dz, q, low: lieR(1, 0.18), up: new THREE.Vector3(Math.sin(flat) * Math.cos(round), Math.cos(flat), Math.sin(flat) * Math.sin(round)) };
  });

  // Low houses: the facade hangs under its floor. It goes down with it and is crushed when the gap to the floor below closes.
  const below = list.map((b) => (b.kind === 'slab' ? list.findIndex((o) => o.kind === 'slab' && o.storey === b.storey - 1 && Math.hypot(o.pos[0] - b.pos[0], o.pos[2] - b.pos[2]) < 0.6) : -1));
  const land = new Float32Array(N).fill(-1); // the tick a low-house floor arrives at its place in the pile; -1: not known
  const roofLand = new Float32Array(N).fill(-1); // the tick a top-storey roof body lands (all buildings); roof pieces stay attached until then
  const endY = new Float32Array(N).fill(-99);
  function planLanding(end) {
    list.forEach((b, i) => { endY[i] = end[i * 7 + 1]; });
    list.forEach((b, i) => {
      const o = i * 7 + 1, y = end[o];
      if (!isTall && isSlab[i]) {
        land[i] = Infinity;
        if (b.pos[1] - y >= 1) {
          for (let t = 0; t <= run.ticks; t += 2) if (run.pose(t)[o] - y < 0.7) { land[i] = t; break; }
        }
      }
      if (b.storey === maxStorey) {
        roofLand[i] = Infinity;
        if (b.pos[1] - y >= 1) {
          let fell = false, prevY = b.pos[1];
          for (let t = 2; t <= run.ticks; t += 2) {
            const py = run.pose(t)[o], vy = (py - prevY) * 30;
            prevY = py;
            if (vy < -5 && b.pos[1] - py > 2) fell = true;
            if (py - y < 1.8 || (fell && vy > -1.5 && py < Math.max(12, y + 4))) { roofLand[i] = t; break; }
          }
        }
      }
    });
  }

  const soft01 = (lean) => Math.min(1, Math.max(0, (lean - 0.2) / 0.4));
  const slabMeshes = [];

  const row = (i, pos, quat, glass, visible, rest, brokeVal = 0, dustVal = 0, bPos = pos, bQuat = quat, bVisible = 1, wave = 0, phase = 0) => {
    const o0 = i * 16, o1 = (i + N) * 16;
    data.set([pos[0], pos[1], pos[2], glass], o0);
    data.set(quat, o0 + 4);
    data.set([rest[0], rest[1], rest[2], visible], o0 + 8);
    data.set([brokeVal, dustVal, wave, phase], o0 + 12);
    data.set([bPos[0], bPos[1], bPos[2], glass], o1);
    data.set(bQuat, o1 + 4);
    data.set([rest[0], rest[1], rest[2], bVisible], o1 + 8);
    data.set([brokeVal, dustVal, 0, 0], o1 + 12);
  };
  function reset() {
    broke.fill(0);
    if (W?.on) list.forEach((b, i) => { broke[i] = b.storey === maxStorey && i !== W.house ? 0.78 : 1; }); // its front is drawn by wreck/, only the things on the roof stay here
    list.forEach((b, i) => row(i, b.pos, [0, 0, 0, 1], W?.on ? 0 : 1, 1, b.pos, broke[i], 0, b.pos, [0, 0, 0, 1], 0));
    if (K?.on) list.forEach((b, i) => { data[i * 16 + 3] = 0; });
    data.fill(0, N * 2 * 16); // the pieces of the core do not show yet
    panes.fill(1);
    tex.needsUpdate = true;
    applied = 0; evented = 0; moving = false;
    changed.clear();
    loose.fill(0);
    torn.fill(0);
    shattered.fill(0);
    shatterAt.fill(-1);
    since.fill(-1);
    went.fill(-1);
    dust.fill(0);
    list.forEach((b, i) => last.set(b.pos, i * 3));
  }

  function patch(material) {
    const prev = material.onBeforeCompile, key = material.customProgramCacheKey;
    if (gate || isConcrete(building) || isBrick(building)) plain.set(material, { make: prev, key: key.bind(material) });
    material.onBeforeCompile = (s, r) => {
      prev?.call(material, s, r);
      s.uniforms.bodyTex = uniforms.bodyTex;
      s.vertexShader = s.vertexShader
        .replace('#include <common>', `#include <common>\n${PARS}`)
        .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
  vDust = 0.0; vBodyUp = objectNormal.y;
  if (aBody >= 0.0) {
    int nRow = int(aBody + 0.01);
    objectNormal = qrot(texelFetch(bodyTex, ivec2(1, nRow), 0), objectNormal);
    vBodyUp = objectNormal.y;
    vDust = texelFetch(bodyTex, ivec2(3, nRow), 0).y;
  }`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
  if (aBody >= 0.0) {
    int row = int(aBody + 0.01);
    float kind = aBody - float(row);
    vec4 at = texelFetch(bodyTex, ivec2(0, row), 0), q = texelFetch(bodyTex, ivec2(1, row), 0), rest = texelFetch(bodyTex, ivec2(2, row), 0);
    transformed = at.xyz + qrot(q, transformed - rest.xyz) * rest.w * (kind > 0.4 ? step(texelFetch(bodyTex, ivec2(3, row), 0).x, (kind - 0.5) / 0.45 + 0.001) : kind > 0.1 ? ${isSky ? 'step(0.001, at.w)' : 'at.w'} : 1.0);
    ${isSky ? 'vPane = kind > 0.1 && kind < 0.4 ? at.w : 1.0; vRest = position; if (kind > 0.1 && kind < 0.4) vWave = texelFetch(bodyTex, ivec2(3, row), 0).zw;' : ''}
  }`);
      if (isSky) {
        // the glass of a skyscraper does not go in whole fields: single panes fall out, with splinters left at their edges
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vPane; varying vec3 vRest; varying vec2 vWave;').replace('#include <beginnormal_vertex>', 'vPane = 1.0; vRest = vec3(0.0); vWave = vec2(0.0);\n#include <beginnormal_vertex>');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying float vPane; varying vec3 vRest; varying vec2 vWave;
float gh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float gn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(gh(i), gh(i + vec2(1, 0)), f.x), mix(gh(i + vec2(0, 1)), gh(i + vec2(1, 1)), f.x), f.y); }`)
          .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  if (vWave.x > 0.001) {
    // the front bends like cloth: waves run over it, every pane turns a little its own way and flashes in its turn
    vec2 pn = floor(vec2((vRest.x + vRest.z) / 1.35, vRest.y / 1.72)); float me = gh(pn + 3.7), run = vWave.y - pn.y * 0.55 + pn.x * 0.35;
    normal = normalize(normal + vWave.x * vec3(sin(run + me * 1.6), cos(run * 0.8 + me * 2.4), 0.0));
  }`)
          .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
  if (vPane < 0.999) {
    vec2 pane = vec2((vRest.x + vRest.z) / 1.35, vRest.y / 1.72), cellAt = floor(pane), in1 = abs(fract(pane) - 0.5);
    // panes go in patches with frayed edges, not one here and one there
    float alone = gh(cellAt), own = clamp((gn(cellAt * vec2(0.23, 0.17)) * 0.62 + gn(cellAt * 0.61 + 9.0) * 0.26 + alone * 0.12 - 0.2) / 0.6, 0.0, 0.999);
    float tooth = max(in1.x, in1.y) + 0.09 * sin(pane.x * 31.0 + alone * 40.0) * sin(pane.y * 27.0 + alone * 9.0);
    if (own > vPane && !(vPane > 0.02 && fract(alone * 7.0) < 0.4 && tooth > 0.44)) discard;
  }`);
      }
      if (s.fragmentShader.includes('#include <color_fragment>')) {
        const dustRgb = isBrickBuilding ? 'vec3(0.39, 0.34, 0.32)' : gate ? 'vec3(0.41, 0.46, 0.53)' : isTower ? 'vec3(0.315, 0.305, 0.285)' : 'vec3(0.32, 0.295, 0.26)';
        const dustCap = isBrickBuilding ? '0.46' : '0.78';
        s.fragmentShader = s.fragmentShader
          .replace('#include <common>', '#include <common>\nvarying float vDust; varying float vBodyUp;')
          .replace('#include <color_fragment>', `#include <color_fragment>
  if (vDust > 0.001) {
    float lum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
    float dAmt = clamp(vDust * (${gate ? 0.8 : 0.48} + ${gate ? 0.1 : 0.32} * max(0.0, vBodyUp)), 0.0, ${dustCap});
    vec3 dustTone = ${dustRgb} * (0.52 + 1.05 * lum);
    diffuseColor.rgb = mix(diffuseColor.rgb, dustTone, dAmt);
  }`);
      }
      // the light goes through the open floors and from one dusty slab to the next: they are pale inside, no black band
      if (gate) s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += diffuseColor.rgb * min(1.0, vDust * 1.2) * 0.62;');
      if (s.fragmentShader.includes('#include <roughnessmap_fragment>')) {
        s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
  roughnessFactor = mix(roughnessFactor, 0.96, vDust * 0.85);`);
      }
    };
    material.customProgramCacheKey = () => `body4-${isBrickBuilding ? 'b' : gate ? 'g' : isTower ? 't' : 'c'}-${key.call(material)}`;
    return material;
  }

  // ---------------- broken faces for columns/cores/walls
  const r = seeded(77);
  function broken(b, part, face, out) {
    const axis = 'xyz'.indexOf(face[0]), sign = face[1] === '+' ? 1 : -1;
    const [au, av] = [[2, 1], [0, 2], [0, 1]][axis];
    const c = [b.pos[0] + part.pos[0], b.pos[1] + part.pos[1], b.pos[2] + part.pos[2]], half = part.size.map((v) => v / 2);
    const nu = Math.max(2, Math.ceil(part.size[au] / 0.22)), nv = Math.max(2, Math.ceil(part.size[av] / 0.22));
    const geo = new THREE.PlaneGeometry(1, 1, Math.min(nu, 24), Math.min(nv, 24));
    const p = geo.attributes.position, uv = geo.attributes.uv, col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i), v = p.getY(i), rim = Math.abs(u) > 0.49 || Math.abs(v) > 0.49;
      const deep = rim ? 0.015 : r(0.14, -0.03) + 0.02;
      const at = [0, 0, 0];
      at[au] = c[au] + u * part.size[au];
      at[av] = c[av] + v * part.size[av];
      at[axis] = c[axis] + sign * (half[axis] + deep * Math.min(1, part.size[au], part.size[av]) * 1.3);
      p.setXYZ(i, ...at);
      uv.setXY(i, at[au] * 0.9, at[av] * 0.9);
      const k = 0.55 + r(0.45) + deep;
      col.set([k, k, k], i * 3);
    }
    const idx = geo.index.array, a = new THREE.Vector3().fromBufferAttribute(p, idx[0]), e1 = new THREE.Vector3().fromBufferAttribute(p, idx[1]).sub(a), e2 = new THREE.Vector3().fromBufferAttribute(p, idx[2]).sub(a);
    if (e1.cross(e2).getComponent(axis) * sign < 0) for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
    geo.computeVertexNormals();
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const flat = geo.toNonIndexed();
    flat.computeVertexNormals();
    geo.dispose();
    out.face.push(raw(flat, b.material, { bd: out.row }));
    if (!b.rebar) return;
    const bars = Math.min(7, Math.max(3, Math.round((part.size[au] + part.size[av]) * 1.6)));
    for (let k = 0; k < bars; k++) {
      const s = [0, 0, 0];
      s[au] = c[au] + r(0.42, -0.42) * part.size[au];
      s[av] = c[av] + r(0.42, -0.42) * part.size[av];
      s[axis] = c[axis] + sign * (half[axis] - 0.05);
      const mid = [...s], end = [...s], len = r(0.55, 0.15);
      mid[axis] += sign * len * 0.6; end[axis] += sign * len;
      mid[au] += r(0.08, -0.08); end[au] += r(0.3, -0.3); end[av] += r(0.3, -0.3);
      const tube = new THREE.TubeGeometry(bent([s, mid, end].map((q) => new THREE.Vector3(...q))), 3, 0.022, 4);
      out.bars.push(raw(tube, 'rust', { bd: out.row }));
    }
  }

  /** build the merged broken-slab meshes once from the 6 cached archetypes */
  function buildSlabRubble() {
    if (slabMeshes.length) return;
    const archs = createArchetypes();
    const groups = { broken: [], rust: [], steel: [], wood: [], dark: [] };
    // what lies between and on the plates: every building has its own mixture (break.js)
    const mixed = [...tear.mixtures(red ? 'concrete' : undefined), ...(red ? tear.mixtures('brick') : [])].map((mix) => Object.entries(mix).map(([m, geos]) => { const buf = makeBuf(), id = new THREE.Matrix4(); for (const g of geos) { pushGeo(buf, g, id); g.dispose(); } return [m, buf]; }));
    list.forEach((b, i) => {
      if (!isSlab[i]) return;
      const a = archs[(i * 7 + b.storey * 3) % archs.length];
      const pad = isTower ? 1.1 : 1.0;
      const sx = (b.size[0] / 6.0) * pad, sz = (b.size[2] / 4.2) * pad;
      if (building.ring) { // a wedge: one bay inside, two side by side outside
        const { inside, radius, axes } = building.ring, deep = (radius - inside) / 2, w = Math.PI / axes, mid = (b.axis * 2 + 1) * w;
        [[inside + deep / 2, mid, w], [radius - deep / 2, mid - w / 2, w / 2], [radius - deep / 2, mid + w / 2, w / 2]].forEach(([r, a, half], k) => {
          const base = { sx: 1, sz: 1, bx: 0, by: b.pos[1], bz: 0, row: i + N, flipX: ((i + k) & 1) === 1, flipZ: (((i >> 1) + k) & 1) === 1, bend: { r, a, wide: half / 3, deep: deep / 4.2 } }, a1 = archs[(i * 7 + b.storey * 3 + k * 2) % archs.length];
          groups.broken.push({ ...base, src: a1.concrete }); groups.rust.push({ ...base, src: a1.rebar });
          if (k !== (i % 3)) for (const [m, src] of mixed[(i * 5 + b.storey + k) % 6]) (groups[m] ??= []).push({ ...base, src });
        });
        return;
      }
      const base = { sx, sz, bx: b.pos[0], by: b.pos[1], bz: b.pos[2], row: i + N, flipX: (i & 1) === 1, flipZ: ((i >> 1) & 1) === 1 };
      groups.broken.push({ ...base, src: a.concrete });
      groups.rust.push({ ...base, src: a.rebar });
      if (isTower) {
        groups.wood.push({ ...base, src: a.towerFurn });
        groups.dark.push({ ...base, src: a.towerDark });
        // 2+ floor grouped upper tower slabs carry a second crushed floor plate so the fallen tower reads as a massive continuous carcass
        if ((b.floors ?? 1) >= 2 || b.size[1] > 4) {
          const a2 = archs[(i * 5 + b.storey + 2) % archs.length];
          const upper = { ...base, by: b.pos[1] - 2.6, flipX: !base.flipX, flipZ: !base.flipZ };
          groups.broken.push({ ...upper, src: a2.concrete });
          groups.rust.push({ ...upper, src: a2.rebar });
        }
      }
      // a bay of the skyscraper is twice as deep: two mixtures side by side, not one drawn out
      for (const dz of isSky ? [-2, 2] : [0]) for (const [m, src] of mixed[(i * 5 + b.storey + (dz > 0 ? 2 : 0)) % 6 + (red?.[i] ? 6 : 0)]) (groups[m] ??= []).push({ ...base, src, ...(isSky && { bz: b.pos[2] + dz, sz: 1.1 }) });
      if (b.storey === maxStorey) {
        groups.broken.push({ ...base, src: a.roofExtra });
        if (a.roofMetal.p.length) groups.steel.push({ ...base, src: a.roofMetal });
      }
    });
    for (const [matName, entries] of Object.entries(groups)) {
      if (!entries.length || !M[matName]) continue;
      const geo = packSlabs(entries);
      if (!geo) continue;
      show(geo, matName);
    }
    const airborne = new Map(), made = [];
    tear.parts((m, part) => { (airborne.get(m) ?? airborne.set(m, []).get(m)).push(part); made.push(part.geo); });
    for (const [m, parts] of airborne) show(merge(parts), m, m !== 'rust'); // bars are too thin for the picture of the shadows
    for (const g of made) g.dispose();
    function show(geo, matName, shadow = true) {
      const mesh = new THREE.Mesh(geo, M[matName]);
      mesh.castShadow = shadow; mesh.receiveShadow = true;
      mesh.customDepthMaterial = api.depth;
      mesh.frustumCulled = false;
      scene.add(mesh);
      slabMeshes.push(mesh);
    }
  }

  // non-slab broken states (columns, cores, walls, partitions): merged once per run into <= 3 meshes (zero mid-fall hitch)
  let nonSlabMeshes = [], built = null; // built: the run the pieces belong to
  const next = (old, c) => ({ parts: c.parts ?? old?.parts ?? null, faces: [...new Set([...(c.parts ? [] : old?.faces ?? []), ...c.brokenFaces])] });
  const worn = (i, s) => next(s, { brokenFaces: wear[i] });
  function clearBroken() {
    for (const m of nonSlabMeshes) { m.parent?.remove(m); m.geometry.dispose(); }
    nonSlabMeshes = [];
  }
  /**
   * Tower columns hang together in the simulation and can stay arched over the pile. For the eye they break apart where they
   * come to rest and drop on the slabs below: body -> { tick, ticks, pos, quat }.
   */
  let drops = new Map();
  function planDrops(end) {
    drops = new Map();
    if (!isTower) return;
    const dr = seeded(637), up = new THREE.Vector3(0, 1, 0), dir = new THREE.Vector3(), turn = new THREE.Quaternion(), slabs = [];
    list.forEach((b, i) => {
      if (!isSlab[i] || b.pos[1] - end[i * 7 + 1] < 1.4) return;
      quat.set(end[i * 7 + 3], end[i * 7 + 4], end[i * 7 + 5], end[i * 7 + 6]);
      for (const x of [-0.35, 0, 0.35]) for (const z of [-0.35, 0, 0.35]) {
        v.set(x * b.size[0], 0, z * b.size[2]).applyQuaternion(quat);
        const y = end[i * 7 + 1] + v.y;
        slabs.push([end[i * 7] + v.x, y - (y > 1.2 ? (y - 1.2) * 0.22 : 0), end[i * 7 + 2] + v.z]);
      }
    });
    list.forEach((b, i) => {
      if (b.kind !== 'column') return;
      const o = i * 7, x = end[o], y = end[o + 1], z = end[o + 2];
      if (b.pos[1] - y < 1.4) return;
      // it fell, and now it is slow: here it hits the pile
      let t = 0, fell = false, last = run.pose(0);
      for (; t < run.ticks; t += 10) {
        const p = run.pose(t), speed = Math.hypot(p[o] - last[o], p[o + 1] - last[o + 1], p[o + 2] - last[o + 2]) * 6;
        last = p;
        if (speed > 6) fell = true;
        if (fell && speed < 4 && b.pos[1] - p[o + 1] > 1.4) break;
      }
      const to = [x + dr(1.3, -1.3), 0, z + dr(1.3, -1.3)];
      // on top of most of what lies there, but never higher than it was
      const under = slabs.filter((s) => Math.hypot(s[0] - to[0], s[2] - to[2]) < 2.6).map((s) => s[1]).sort((a, c) => a - c);
      to[1] = Math.max(0.45, Math.min(y, (under[(under.length * 0.7) | 0] ?? 0) + 0.35));
      quat.set(end[o + 3], end[o + 4], end[o + 5], end[o + 6]);
      dir.copy(up).applyQuaternion(quat);
      const a = Math.atan2(dir.z, dir.x) + dr(0.75, -0.75);
      turn.setFromUnitVectors(dir, new THREE.Vector3(Math.cos(a), dr(0.3, -0.3), Math.sin(a)).normalize());
      const high = W?.on ? Math.max(y, run.pose(Math.min(run.ticks, t))[o + 1]) : y; // it starts where it is then, not where it comes to rest
      drops.set(i, { tick: t, ticks: 8 + 60 * Math.sqrt((2 * Math.max(0, high - to[1])) / 9.8), pos: to, quat: turn.multiply(quat).clone() });
    });
  }

  // per-storey blast tick map (for belted/multi-cut skyscrapers so glass shatters right where high blasts fire, not prematurely on unblasted storeys)
  const storeyBlast = new Float32Array(maxStorey + 1).fill(Infinity);
  const opened = new Float32Array(maxStorey + 1).fill(Infinity), openTo = new Float32Array(maxStorey + 1); // Glass Tower: when the glass of a floor is blown out, and how pale its slabs, columns and ceilings turn with dust
  function planBlasts() {
    storeyBlast.fill(Infinity); opened.fill(Infinity); openTo.fill(0);
    if (!run) return;
    if (gate) for (const [e, tick] of shownAt(run.events)) for (let s = 0; s <= maxStorey; s++) { const d = Math.abs((building.grid.levels[s] + building.grid.levels[s + 1]) / 2 - e.y); if (d < 9) { opened[s] = Math.min(opened[s], tick + d * 0.6); openTo[s] = Math.max(openTo[s], 0.95 - d * 0.016); } }
    for (const e of run.events) {
      if (e.type !== 'blast') continue;
      const s = e.storey ?? (e.body >= 0 ? list[e.body]?.storey : -1);
      if (s >= 0 && s <= maxStorey && e.tick < storeyBlast[s]) storeyBlast[s] = e.tick;
    }
  }

  /** the glass goes in waves: at the storeys of a blast at once, from there up and down as the section starts to move */
  function planGlass() {
    glassPlan.clear();
    if (!isSky) return;
    const gr = seeded(88), cuts = [...storeyBlast.keys()].filter((s) => storeyBlast[s] < Infinity);
    const seen = shownAt(run.events);
    const torn = new Map();
    for (const c of run.changes) if (!torn.has(c.body)) torn.set(c.body, c.tick);
    for (const i of glazed) {
      const b = list[i], o = i * 7;
      if (storeyBlast[b.storey] < Infinity) { // each window with the charge next to it
        let at = storeyBlast[b.storey], d = 1e9;
        for (const [e, tick] of seen) { const l = e.storey === b.storey ? Math.hypot(e.x - b.pos[0], e.z - b.pos[2]) : 1e9; if (l < d - 0.1) { d = l; at = tick; } }
        glassPlan.set(i, { at: at + 1, time: gr(26, 8), keep: gr(0.3, 0.04) }); continue; }
      let move = Infinity, bend = Infinity;
      for (let t = 0; t <= run.ticks; t += 6) {
        const p = run.pose(t);
        if (move === Infinity && b.pos[1] - p[o + 1] > 0.7) move = t;
        if (2 * (p[o + 3] ** 2 + p[o + 5] ** 2) > 0.09) { bend = t; break; }
      }
      // neighbours go together: a patch opens and grows along the bend
      const patch = 0.5 + 0.28 * Math.sin((b.pos[0] + b.pos[2]) * 0.21 + b.pos[1] * 0.09 + 1) + 0.22 * Math.sin((b.pos[0] - b.pos[2]) * 0.13 - b.pos[1] * 0.17);
      const far = cuts.length ? Math.min(...cuts.map((s) => Math.abs(s - b.storey))) : b.storey;
      glassPlan.set(i, { at: Math.min(move + 6 + (far - 1) * 17 + patch * 34, bend + patch * 150, (torn.get(i) ?? Infinity) + patch * 40), time: gr(70, 34), keep: gr(0.68, 0.42) });
    }
  }

  /** a core that has toppled over does not stay one beam: where it comes to rest it breaks. body -> { tick, bits } */
  const coreBreaks = new Map();
  function planCore(end, add, disposables) {
    coreBreaks.clear();
    const cr = seeded(1207), pile = [];
    list.forEach((b, i) => { if (isSlab[i] && b.pos[1] - end[i * 7 + 1] > 1.4) pile.push([end[i * 7], end[i * 7 + 1], end[i * 7 + 2]]); });
    for (const [i, first] of coreRow) {
      const o = i * 7, b = list[i], lean = 2 * (end[o + 3] ** 2 + end[o + 5] ** 2);
      if (b.pos[1] - end[o + 1] < 1.4 || lean < 0.25) continue;
      // it swings over fast, and here it is stopped
      let t = 0, fast = false;
      for (; t < run.ticks; t += 4) {
        const p = run.pose(t), q = run.pose(t + 4), speed = Math.hypot(p[o] - q[o], p[o + 1] - q[o + 1], p[o + 2] - q[o + 2]) * 15, over = 2 * (p[o + 3] ** 2 + p[o + 5] ** 2) > 0.25;
        if (over && speed > 5) fast = true;
        if (over && speed < (fast ? 3 : 0.2)) break;
      }
      t = Math.min(t, run.ticks);
      const p = run.pose(t), from = new THREE.Quaternion(p[o + 3], p[o + 4], p[o + 5], p[o + 6]), bits = [];
      b.parts.forEach((part, n) => {
        const wide = n === 0 ? 2 : 1, high = 3, thin = part.size[0] < part.size[2] ? 0 : 2, across = thin ? 0 : 2;
        const w = part.size[across] / wide, h = part.size[1] / high, d = part.size[thin];
        for (let a = 0; a < wide; a++) for (let c = 0; c < high; c++) {
          // a plate with a torn edge
          const shape = new THREE.Shape(), edge = [];
          for (const [x0, y0, x1, y1] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]]) for (let k = 0; k < 4; k++) edge.push([(x0 + (x1 - x0) * k / 4) * w / 2 * cr(1.04, 0.74), (y0 + (y1 - y0) * k / 4) * h / 2 * cr(1.04, 0.74)]);
          edge.forEach(([x, y], k) => (k ? shape.lineTo(x, y) : shape.moveTo(x, y)));
          const geo = new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: false });
          geo.translate(0, 0, -d / 2);
          if (!thin) geo.rotateY(Math.PI / 2);
          const uv = geo.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * 0.4, uv.getY(k) * 0.4);
          const bd = first + bits.length, grey = cr(0.86, 0.6);
          add('broken', raw(geo, 'broken', { bd, t: new THREE.Color(grey, grey * 0.98, grey * 0.94).getHex() }));
          disposables.push(geo);
          for (let k = 0; k < 5; k++) {
            const u = cr(0.42, -0.42) * w, s = cr() < 0.5 ? -1 : 1, z = cr(0.3, -0.3) * d, l = cr(0.9, 0.3);
            const at = [[u, s * h * 0.34, z], [u + cr(0.1, -0.1), s * (h * 0.48 + l * 0.5), z], [u + cr(0.5, -0.5), s * (h * 0.48 + l), z + cr(0.5, -0.5)]].map((q) => (thin ? new THREE.Vector3(...q) : new THREE.Vector3(q[2], q[1], -q[0])));
            const tube = new THREE.TubeGeometry(bent(at), 3, 0.028, 4);
            add('rust', raw(tube, 'rust', { bd })); disposables.push(tube);
          }
          const c0 = new THREE.Vector3(part.pos[0], part.pos[1] + (c - 1) * h, part.pos[2]);
          if (wide > 1) c0.setComponent(across, c0.getComponent(across) + (a - 0.5) * w);
          c0.applyQuaternion(from).add(v.set(p[o], p[o + 1], p[o + 2]));
          const to = [c0.x + cr(2.4, -2.4), 0, c0.z + cr(2.4, -2.4)];
          const under = pile.filter((q) => Math.hypot(q[0] - to[0], q[2] - to[2]) < 7).map((q) => q[1]).sort((m, n2) => m - n2), base = under.length ? Math.min(6, under[(under.length * 0.5) | 0] * 0.6) : 0;
          to[1] = Math.max(0.5, Math.min(c0.y - 0.2, base + 0.5 + cr(2.6)));
          // most plates come to lie flat, some stay leaning
          const face = new THREE.Vector3(thin ? 0 : 1, 0, thin ? 1 : 0).applyQuaternion(from), tilt = cr() < 0.25 ? cr(1.1, 0.6) : cr(0.42), dir = cr(6.28);
          const q1 = new THREE.Quaternion().setFromUnitVectors(face, new THREE.Vector3(Math.sin(tilt) * Math.cos(dir), (face.y < 0 ? -1 : 1) * Math.cos(tilt), Math.sin(tilt) * Math.sin(dir))).multiply(from);
          q1.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), cr(0.7, -0.7)));
          bits.push({ from: c0, to, q0: from, q1, wait: cr(14), ticks: 6 + 60 * Math.sqrt((2 * (c0.y - to[1])) / 9.8) });
        }
      });
      coreBreaks.set(i, { tick: t, first, bits });
    }
  }

  function prebuild() {
    clearBroken();
    planBlasts();
    planGlass();
    const state = new Map();
    for (const c of run.changes) {
      if (isSlab[c.body]) continue;
      state.set(c.body, next(state.get(c.body), c));
    }
    const end = run.pose(run.ticks);
    planDrops(end);
    planLanding(end);
    const groups = new Map();
    const add = (name, part) => (groups.get(name) ?? groups.set(name, []).get(name)).push(part);
    const disposables = [];
    // jagged lump template for smashed brick walls so they collapse into organic brick heaps, never rectangular boxes
    const mkHeapLump = (seed) => {
      const g = new THREE.IcosahedronGeometry(0.55, 0), p = g.attributes.position, rr = seeded(seed), moved = new Map();
      for (let k = 0; k < p.count; k++) {
        const key = `${p.getX(k).toFixed(2)},${p.getY(k).toFixed(2)},${p.getZ(k).toFixed(2)}`;
        if (!moved.has(key)) moved.set(key, new THREE.Vector3(p.getX(k), p.getY(k), p.getZ(k)).multiplyScalar(rr(1.38, 0.62)));
        p.setXYZ(k, ...moved.get(key).toArray());
      }
      g.computeVertexNormals();
      return g;
    };
    const heapLumps = [mkHeapLump(311), mkHeapLump(419)];
    const hr = seeded(521), hm = new THREE.Matrix4(), hq = new THREE.Quaternion(), he = new THREE.Euler(), hs = new THREE.Vector3(), hp = new THREE.Vector3();
    const addBrickHeap = (x, y, z, sx, sy, sz, row) => {
      const alongX = sx >= sz, span = Math.max(sx, sz), depth = Math.min(sx, sz);
      const count = Math.min(10, Math.max(4, Math.round(span * 2.2)));
      const matName = isBrickBuilding ? 'brickHeap' : 'pileBrick';
      for (let k = 0; k < count; k++) {
        const t = (k + 0.5) / count - 0.5;
        const along = t * span * 0.92 + hr(0.28, -0.28);
        const across = hr(0.45, -0.45) * Math.max(0.5, depth);
        const cx = x + (alongX ? along : across);
        const cz = z + (alongX ? across : along);
        const cy = y + hr(0.18, -0.18) * sy;
        const rSz = hr(0.75, 0.36) * Math.max(0.55, Math.min(1.15, span / 3.2));
        const g = heapLumps[k % 2].clone();
        hq.setFromEuler(he.set(hr(0.9, -0.9), hr(6.28), hr(0.9, -0.9)));
        hs.set(rSz * hr(1.65, 0.9), rSz * hr(0.75, 0.42), rSz * hr(1.45, 0.85));
        hm.compose(hp.set(cx, cy, cz), hq, hs);
        g.applyMatrix4(hm);
        const tint = hr(1.0, 0.65);
        add(k % 4 === 3 && isBrickBuilding ? 'brickRubble' : matName, raw(g, matName, { bd: row, t: new THREE.Color(tint, tint * 0.97, tint * 0.94).getHex() }));
        disposables.push(g);
      }
    };
    list.forEach((body, i) => {
      if (isSlab[i]) return;
      const moved = wear[i].length && (body.pos[1] - end[i * 7 + 1] > 0.45 || 2 * (end[i * 7 + 3] ** 2 + end[i * 7 + 5] ** 2) > 0.012);
      const s = state.get(i);
      if (!s && !moved) return;
      const finalState = moved ? worn(i, s) : s;
      const out = { face: [], bars: [], row: i + N };
      if (body.kind === 'ramp') { for (const { m, geo } of H.shards(i, !!finalState.parts)) { add(m, raw(geo, m, { bd: out.row })); disposables.push(geo); } return; }
      for (const part of finalState.parts ?? body.parts) {
        // on office towers, fallen columns snap into compact fractured concrete rubble + rebar stubs (never clean long white sticks scattered on the pile)
        if (isTower && body.kind === 'column') {
          const [x, y, z] = part.pos.map((v, k) => v + body.pos[k]), [sx, sy, sz] = part.size;
          if (W?.on) { // it buckles outward and tears in the middle: two lengths at an angle, the bars bent between them
            const a = Math.abs(x) > Math.abs(z) ? 0 : Math.abs(z) > 1 ? 1 : 2, out_ = [Math.sign(x), Math.sign(z)], tilt = hr(0.42, 0.2), long = sy * hr(0.44, 0.36), way = Math.atan2(a === 0 ? out_[0] : 0, a === 0 ? 0 : out_[1] || 1);
            for (const up of [1, -1]) {
              const at = (g, m) => { g.applyMatrix4(hm.makeRotationZ(Math.PI / 2)).translate(0, up * long / 2, 0).applyMatrix4(hm.makeRotationX(-up * tilt)).translate(0, up * 0.3, Math.sin(tilt) * long * 0.8).applyMatrix4(hm.makeRotationY(way)).translate(x, y, z); add(m, raw(g, m, { bd: out.row })); disposables.push(g); };
              at(stub(hr, long, sx * 0.92, sz * 0.92, 0.5), 'broken');
              at(bars(hr, 5, 1.1, [1, 0, 0], 0.2, 0.5).translate(long / 2 - 0.2, 0, 0), 'rust'); at(bars(hr, 5, 1.1, [-1, 0, 0], 0.2, 0.5).translate(0.2 - long / 2, 0, 0), 'rust');
            }
            continue;
          }
          const stubH = Math.min(sy * 0.42, 1.35);
          for (const dy of [-sy * 0.24, sy * 0.24]) {
            const g = heapLumps[(i + (dy > 0 ? 1 : 0)) % 2].clone();
            hq.setFromEuler(he.set(hr(0.45, -0.45), hr(6.28), hr(0.45, -0.45)));
            hs.set(sx * hr(1.4, 0.95), stubH * hr(1.1, 0.75), sz * hr(1.4, 0.95));
            hm.compose(hp.set(x + hr(0.3, -0.3), y + dy, z + hr(0.3, -0.3)), hq, hs);
            g.applyMatrix4(hm);
            add('broken', raw(g, 'broken', { bd: out.row, t: 0xc2beb6 }));
            disposables.push(g);
          }
          // bent rebar cage jutting from the snapped column
          for (let bk = 0; bk < 4; bk++) {
            const bx = x + hr(0.32, -0.32), bz = z + hr(0.32, -0.32);
            const s0 = new THREE.Vector3(bx, y - stubH * 0.4, bz);
            const s1 = new THREE.Vector3(bx + hr(0.25, -0.25), y + hr(0.2, -0.2), bz + hr(0.25, -0.25));
            const s2 = new THREE.Vector3(bx + hr(0.55, -0.55), y + stubH * 0.55 + hr(0.35, -0.2), bz + hr(0.55, -0.55));
            const tube = new THREE.TubeGeometry(bent([s0, s1, s2]), 3, 0.026, 4);
            out.bars.push(raw(tube, 'rust', { bd: out.row }));
          }
          continue;
        }
        if (finalState.parts) {
          const [x, y, z] = part.pos.map((v, k) => v + body.pos[k]), [sx, sy, sz] = part.size;
          if (body.material === 'brick') {
            addBrickHeap(x, y, z, sx, sy, sz, out.row);
            continue;
          }
          // a length with both ends torn off, along its longest side
          const long = sx >= sy && sx >= sz ? 0 : sy >= sz ? 1 : 2, g = stub(hr, [sx, sy, sz][long], long === 1 ? sx : sy, long === 2 ? sx : sz);
          if (long) g.applyMatrix4(long === 1 ? hm.makeRotationZ(Math.PI / 2) : hm.makeRotationY(Math.PI / 2));
          add('broken', raw(g.translate(x, y, z), 'broken', { bd: out.row })); disposables.push(g);
        }
        if (isBrickBuilding && body.kind === 'core' && moved && !finalState.parts) {
          const [x, y, z] = part.pos.map((v, k) => v + body.pos[k]), [sx, sy, sz] = part.size;
          addBrickHeap(x, y, z, sx, sy, sz, out.row);
        }
        if (isTower && body.kind === 'core' && moved) {
          const [x, y, z] = part.pos.map((v, k) => v + body.pos[k]), [sx, sy, sz] = part.size;
          for (let ck = 0; ck < 4; ck++) {
            const g = heapLumps[(i + ck) % 2].clone();
            hq.setFromEuler(he.set(hr(0.7, -0.7), hr(6.28), hr(0.7, -0.7)));
            hs.set(Math.max(sx, 1.1) * hr(1.15, 0.65), hr(0.9, 0.45), Math.max(sz, 1.1) * hr(1.15, 0.65));
            hm.compose(hp.set(x + hr(sx * 0.4, -sx * 0.4), y + hr(sy * 0.35, -sy * 0.35), z + hr(sz * 0.4, -sz * 0.4)), hq, hs);
            g.applyMatrix4(hm);
            add('broken', raw(g, 'broken', { bd: out.row, t: 0xbcb8b0 }));
            disposables.push(g);
          }
        }
        for (const face of finalState.faces) broken(body, part, face, out);
        // the columns of a round building are turned to its middle
        if (building.ring) for (const { geo } of [...out.face, ...out.bars]) geo.translate(-body.pos[0], 0, -body.pos[2]).rotateY(-body.axis * 2 * Math.PI / building.ring.axes).translate(body.pos[0], 0, body.pos[2]);
      }
      for (const part of out.face) { add(body.material === 'brick' ? (isBrickBuilding ? 'brickHeap' : 'brickCore') : 'broken', part); disposables.push(part.geo); }
      for (const part of out.bars) { add('rust', part); disposables.push(part.geo); }
    });
    for (const g of heapLumps) g.dispose();
    planCore(end, add, disposables);
    tear.plan(run);
    for (const [name, parts] of groups) {
      const mesh = new THREE.Mesh(merge(parts), M[name]);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.customDepthMaterial = api.depth;
      mesh.frustumCulled = false;
      scene.add(mesh);
      nonSlabMeshes.push(mesh);
    }
    for (const g of disposables) g.dispose();
  }

  const quat = new THREE.Quaternion(), q2 = new THREE.Quaternion(), qId = new THREE.Quaternion(), qTmp = new THREE.Quaternion(), qPrev = new THREE.Quaternion(), v = new THREE.Vector3(), vPrev = new THREE.Vector3();
  const api = {
    patch,
    ownRow,
    depth: null,
    uniforms,
    get wreck() { return K; },
    *attach(o) {
      ({ scene, H, materials: M, fx, floors } = o);
      scene.userData.bodyTex = tex;
      H.own?.start(ownRow, data, N, M);
      for (const w of H.windows) glazed.add(w.b);
      if (gate) { W = yield* createWreck({ scene, H, materials: M, building, before: plain, detail }); fx.ownWreck = true; }
      if (isConcrete(building) || isBrick(building)) { K = yield* (isBrick(building) ? createBrick : createConcrete)({ scene, H, materials: M, building, before: plain, detail }); fx.ownWreck = true; }
      yield;
      if (N < 600 && !K) buildSlabRubble();
    },
    /** what setRun would take long for, in pieces */
    *prepare(value) { if (W) yield* W.prepare(value); if (K) yield* K.prepare(value); },
    setRun(value) {
      if (value && value !== built) { clearBroken(); built = null; drops = new Map(); land.fill(-1); roofLand.fill(-1); snaps.clear(); tear.clear(); endY.fill(-99); }
      run = value;
      W?.setRun(run); K?.setRun(run);
      reset();
      H?.own?.setRun(run);
      if (run && !slabMeshes.length && M && !K?.on) buildSlabRubble();
      if (run?.done && floors && !K && !built) { prebuild(); built = run; }
      for (const m of nonSlabMeshes) m.visible = !!run; // after the result the whole house is shown; the pieces wait for "Watch again"
      for (const m of slabMeshes) m.visible = !!run && !K?.on;
    },
    moving: () => moving,
    /**
     * The state of the house is built up tick by tick. After a jump, forward or back, the way there is walked again from the
     * nearest kept state, without effects: the same tick shows the same picture, however one came to it.
     */
    pose(tick, from, onEvent) {
      const back = tick < from, far = back || tick - from > 30;
      if (back) reset();
      let at = back ? 0 : from;
      if (far) {
        let k = Math.floor(tick / EVERY);
        while (k > 0 && !snaps.has(k)) k--;
        if (k > 0 && k * EVERY > at) {
          const s = snaps.get(k);
          at = s.tick;
          for (const [name, a] of Object.entries(KEEP)) a.set(s[name]);
          panes.set(s.panes);
          while (applied < run.changes.length && run.changes[applied].tick <= at) { const c = run.changes[applied++]; changed.set(c.body, next(changed.get(c.body), c)); }
          while (evented < run.events.length && run.events[evented].tick <= at) onEvent(run.events[evented++], 0);
        }
        for (let t = at + 2; t < tick; t += 2) { step(t, at, onEvent, true); at = t; }
      }
      step(tick, at, onEvent, far);
      if (H.own?.pose(tick)) moving = true;
      if (W?.on) { W.pose(tick); if (tick > 0 && tick < run.ticks) moving = true; }
      if (K?.on) { K.pose(tick); if (tick > 0 && tick < run.ticks) moving = true; }
      tex.needsUpdate = true;
    },
    /** before anything breaks (antics.js): every storey turned round x, y and shifted, from where it was built. at(storey): [turn, x, y, shift x, shift y] */
    sway(at) {
      for (let i = 0; i < N; i++) { const b = list[i], [turn, x, y, dx, dy] = at(b.storey), c = Math.cos(turn), s = Math.sin(turn), X = b.pos[0] - x, Y = b.pos[1] - y; data.set([x + c * X - s * Y + dx, y + s * X + c * Y + dy, b.pos[2]], i * 16); data.set([0, 0, Math.sin(turn / 2), Math.cos(turn / 2)], i * 16 + 4); }
      tex.needsUpdate = true;
    },
    /** where a point of a body is now */
    where(i, rest, out) {
      const o = i * 16, b = list[i];
      out.set(rest.x - b.pos[0], rest.y - b.pos[1], rest.z - b.pos[2]).applyQuaternion(quat.set(data[o + 4], data[o + 5], data[o + 6], data[o + 7]));
      return out.add(v.set(data[o], data[o + 1], data[o + 2]));
    },
  };
  function step(tick, from, onEvent, far) {
      const a = Math.floor(tick), bTick = Math.min(run.ticks, a + 1), k = tick - a;
      const pa = run.pose(a), pb = k > 0.001 ? run.pose(bTick) : pa;
      const pPrev = a > 0 ? run.pose(a - 1) : pa;
      const isRoofLanded = (i, posY, drop) => {
        if (list[i].storey !== maxStorey) return true;
        if (roofLand[i] >= 0) return tick >= roofLand[i];
        return posY < 10 && drop > 2;
      };
      // advance events & changes first so slab shatter triggers on exact impact/tear tick
      while (applied < run.changes.length && run.changes[applied].tick <= tick) {
        const c = run.changes[applied++];
        const old = changed.get(c.body);
        const state = next(old, c);
        changed.set(c.body, state);
        if (isBrickBuilding && c.parts && !old?.parts && !far && list[c.body]?.material === 'brick') {
          const o = c.body * 7;
          const vy = a > 0 ? (pa[o + 1] - pPrev[o + 1]) * 60 : 0;
          fx.brickSmash?.(pa[o], pa[o + 1], pa[o + 2], vy);
        }
      }
      while (evented < run.events.length && run.events[evented].tick <= tick) {
        const e = run.events[evented++];
        const evBody = e.body >= 0 ? list[e.body] : null;
        const evLanded = !evBody || isRoofLanded(e.body, pa[e.body * 7 + 1], evBody.pos[1] - pa[e.body * 7 + 1]);
        if (!W?.on && e.body >= 0 && isSlab[e.body] && !shattered[e.body] && land[e.body] < 0 && evLanded) {
          if (isSky) {
            // keep falling skyscraper sections crisp & recognizable high in the air; shatter into rubble as they hit the lower crush/pile zone
            if ((e.type === 'impact' && e.y < 18 && (e.strength > 0.25 || e.y < 9)) || (e.type === 'tear' && pa[e.body * 7 + 1] < 12)) {
              shattered[e.body] = 1; shatterAt[e.body] = e.tick;
            }
          } else if (e.type === 'impact' && (e.strength > (isTall ? 0.22 : 0.12) || e.y < 8)) { shattered[e.body] = 1; shatterAt[e.body] = e.tick; }
          else if (e.type === 'tear' && (!isTall ? (list[e.body].pos[1] - pa[e.body * 7 + 1] > 0.65 || e.storey === maxStorey) : (pa[e.body * 7 + 1] < 9.5 || (e.storey === maxStorey && pa[e.body * 7 + 1] < 14)))) { shattered[e.body] = 1; shatterAt[e.body] = e.tick; }
        }
        const evVy = e.body >= 0 && a > 0 ? (pa[e.body * 7 + 1] - pPrev[e.body * 7 + 1]) * 60 : 0;
        onEvent(e, evVy);
      }

      moving = false;
      for (let i = 0; i < N; i++) {
        const o = i * 7, b = list[i];
        const pos = [0, 1, 2].map((n) => pa[o + n] + (pb[o + n] - pa[o + n]) * k);
        quat.set(pa[o + 3], pa[o + 4], pa[o + 5], pa[o + 6]);
        if (pb !== pa) quat.slerp(q2.set(pb[o + 3], pb[o + 4], pb[o + 5], pb[o + 6]), k);
        if (K?.on) { // whole until it breaks, bent as the plan says; then its pieces take over
          const l = K.plan.flex(i, pos, tick), dusty = K.plan.dust(i, tick); if (l[3] < 1) quat.premultiply(q2.set(...l));
          if (!loose[i] && glazed.has(i) && tick >= (K.plan.burst?.[i] ?? K.plan.hit[i] - 10)) { loose[i] = 1; if (!far && (K.plan.burst || i % 4 === 0 && pos[1] < 20)) fx.shatter(i, far, pos, quat, b.pos, K.plan.burst ? 0.8 : 0); } // for the ear, and for the odd buildings the wave of glass; each call also throws paper
          row(i, pos, [quat.x, quat.y, quat.z, quat.w], 0, tick >= K.plan.swap[i] ? 0 : 1, b.pos, 0, dusty, pos, undefined, 0); last.set(pos, i * 3);
          continue;
        }
        const d = Math.hypot(pos[0] - b.pos[0], pos[1] - b.pos[1], pos[2] - b.pos[2]);
        if (Math.abs(pos[0] - last[i * 3]) + Math.abs(pos[1] - last[i * 3 + 1]) + Math.abs(pos[2] - last[i * 3 + 2]) > 0.001) moving = true;
        const nearBlast = isSky ? storeyBlast[b.storey] + 2 : Infinity;
        const drop = b.pos[1] - pos[1], lean = 2 * (quat.x * quat.x + quat.z * quat.z);
        const burst = run.fireTick !== null && glazed.has(i) && (isSky ? tick >= nearBlast : tick >= run.fireTick + (isTower ? 6 + b.storey * 6 : 8 + b.storey * (isTall ? 11 : 8)));
        // on a skyscraper, keep the blue glass intact & sky-mirroring until a blast hits that floor OR that section genuinely drops/tilts/lands
        const hang = W?.on ? null : glassPlan.get(i), hitAt = W?.on ? W.plan.hit[i] : Infinity;
        if (W?.on) { const l = W.plan.flex(i, pos, tick); if (l[3] < 1) quat.premultiply(q2.set(...l)); gate[i] = tick >= hitAt - 4 ? hitAt - 4 : -1; }
        const glassBreaks = W?.on ? tick >= hitAt - 10 : hang ? shattered[i] || changed.get(i)?.parts : isSky ? (burst || drop > 6.5 || lean > 0.08 || changed.has(i) || shattered[i]) : (d > (isTower ? 0.35 : 0.22) || burst);
        if (!loose[i] && glassBreaks) { loose[i] = 1; if (W?.on) { if (!far) fx.shatter(i, far, pos, quat, b.pos, 0); } else if (!hang || panes[i] > 0) fx.shatter(i, far, pos, quat, b.pos, hang ? panes[i] : 1); }
        if (hang && panes[i] > 0) {
          const now = loose[i] ? 0 : 1 - Math.min(1, Math.max(0, (tick - hang.at) / hang.time)) * (1 - hang.keep), was = panes[i];
          // the shards fly in handfuls, each as large as the glass that went
          if (now < was) { if (was - now > 0.2 || now <= hang.keep) { if (!loose[i]) fx.shatter(i, far, pos, quat, b.pos, was - now); panes[i] = now; } }
        }
        const hurt = drop > 0.45 || lean > 0.012;
        if (hurt && went[i] < 0) went[i] = tick;
        if (hurt && tick - (shatterAt[i] >= 0 ? shatterAt[i] : tick) < 60) moving = true; // strips swing and pieces settle a little longer
        const roofLanded = isRoofLanded(i, pos[1], drop);
        // on tall towers, lower floors peel at the hinge/crush zone; the roof stays intact until it actually lands
        const inCrush = isTower ? (pos[1] < 16 ? (16 - pos[1]) / 16 : 0) : isTall ? (pos[1] < 12 ? (12 - pos[1]) / 12 : 0) : 1;
        const upperTowerHold = isTower && b.storey >= maxStorey - 2 && pos[1] > 18;
        if (since[i] < 0 && H.falls.has(i)) {
          if (b.storey === maxStorey && roofLanded && drop > 1.0 && !(W?.on && pos[1] > 30)) since[i] = tick;
          else if (!W?.on && !upperTowerHold && (isSky ? (lean > 0.08 || changed.has(i) || (drop > 4.0 && pos[1] < 24)) : isTower ? (lean > 0.03 || changed.has(i) || (drop > 0.55 && pos[1] < 18)) : isTall ? (lean > 0.032 || (drop > 0.9 && pos[1] < 14) || changed.has(i)) : hurt)) since[i] = tick;
        }
        if (W?.on) { if (isSlab[i] && !shattered[i] && roofLanded && tick >= hitAt + (i * 7) % 11) { shattered[i] = 1; shatterAt[i] = hitAt + (i * 7) % 11; } } else if (isSlab[i] && !shattered[i] && roofLanded) {
          const hitLow = isSky
            ? ((pos[1] < 11.5 && drop > 2.2) || (pos[1] < 22 && lean > 0.45 && drop > 2.5) || (changed.has(i) && pos[1] < 14) || (b.storey === maxStorey && roofLand[i] >= 0 && tick >= roofLand[i] + 6))
            : isTower
              ? ((pos[1] < 9.5 && drop > 1.8) || (pos[1] < 13 && lean > 0.35) || (changed.has(i) && pos[1] < 12) || (b.storey === maxStorey && roofLand[i] >= 0 && tick >= roofLand[i] + 6))
              : isTall
                ? ((pos[1] < 7.2 && drop > 1.6) || lean > 0.16 || (changed.has(i) && (pos[1] < 10.5 || lean > 0.08)))
                : land[i] >= 0 ? (tick >= land[i] || lean > 0.4)
                : (drop > 1.7 || lean > 0.045 || (changed.has(i) && (drop > 0.7 || lean > 0.022)));
          const stuck = isTower && b.storey !== maxStorey && drop > 2.2 && Math.abs(pa[o + 1] - endY[i]) < 0.15; // it lies where it will stay and nothing hit it hard
          if (hitLow || stuck) {
            shattered[i] = 1;
            shatterAt[i] = tick;
          }
        }
        if (!isSlab[i] && (W?.on ? tick >= hitAt : hurt) && !torn[i] && wear[i].length) torn[i] = 1;
        if (since[i] >= 0) {
          const under = below[i], gap = under >= 0 ? (pos[1] - pa[under * 7 + 1]) / (b.pos[1] - list[under].pos[1]) : pos[1] / b.pos[1];
          let want = land[i] >= 0
            ? (tick >= land[i] ? Math.min(1, 0.5 + (tick - land[i]) / 26) : Math.min(0.96, Math.max(lean * 2.2, drop * 0.02, (0.94 - gap) * 1.25)))
            : isTall
            ? Math.min(1, (tick - since[i]) / (isTower ? 85 : 95), Math.max(isBrickBuilding ? 0.4 : 0.24, inCrush * 0.95 + lean * 4.5 + (changed.has(i) ? 0.45 : 0)))
            : Math.min(1, (tick - since[i]) / 110, 0.35 + drop / 3.5 + lean * 5);
          if (b.storey === maxStorey) {
            if (!roofLanded) want = Math.min(want, 0.78);
            else {
              const dtLand = roofLand[i] >= 0 ? Math.max(0, tick - roofLand[i]) : Math.max(0, tick - since[i]);
              want = Math.max(want, Math.min(1, 0.8 + (dtLand / 14) * 0.2));
            }
          }
          if (want > broke[i]) {
            if (!far && !changed.get(i)?.parts) {
              qPrev.set(pPrev[o + 3], pPrev[o + 4], pPrev[o + 5], pPrev[o + 6]);
              for (const piece of H.falls.get(i)) {
                if (piece.u > want) break;
                if (piece.u > broke[i]) {
                  // exact rigid-body world velocity of this piece (linear + angular), never artificially clamped to -9 m/s
                  let vel;
                  if (a > 0) {
                    v.set(piece.c[0] - b.pos[0], piece.c[1] - b.pos[1], piece.c[2] - b.pos[2]).applyQuaternion(quat);
                    vPrev.set(piece.c[0] - b.pos[0], piece.c[1] - b.pos[1], piece.c[2] - b.pos[2]).applyQuaternion(qPrev);
                    vel = [
                      Math.max(-45, Math.min(45, (pa[o] + v.x - (pPrev[o] + vPrev.x)) * 60)),
                      Math.max(-45, Math.min(4, (pa[o + 1] + v.y - (pPrev[o + 1] + vPrev.y)) * 60)),
                      Math.max(-45, Math.min(45, (pa[o + 2] + v.z - (pPrev[o + 2] + vPrev.z)) * 60)),
                    ];
                  } else {
                    vel = [0, 0, 0];
                  }
                  fx.debris(piece, pos, quat, b.pos, vel);
                }
              }
            }
            broke[i] = want;
          }
        }
        // dust coats every fallen/broken piece in the pile (deterministic from motion/shatter so jumping matches playing)
        const targetDust = shattered[i]
          ? Math.min(0.92, 0.55 + (tick - shatterAt[i]) / 45)
          : W?.on ? Math.min(0.86, Math.max(changed.has(i) ? 0.6 : 0, (tick - hitAt + 20) / 40, openTo[b.storey] * Math.min(1, Math.max(0, (tick - opened[b.storey]) / 24)), Math.min(0.5, drop * 0.015), Math.min(0.8, (tick - W.plan.letGo[i]) / 24))) : Math.min(0.86, Math.max(changed.has(i) ? 0.72 : 0, drop * 0.24, lean * 3.5));
        if (targetDust > dust[i]) dust[i] = targetDust;

        last.set(pos, i * 3);
        if (hurt && run.done && !W?.on) tear.sag(i, drop, pos, quat, shattered[i] ? Math.min(1, Math.max(0, (tick - shatterAt[i]) / 16)) : 0);
        const dropped = drops.get(i);
        const towerColSnapped = isTower && b.kind === 'column' && (changed.has(i) || tick >= dropped?.tick || (W?.on ? tick >= hitAt + (i * 5) % 9 : pos[1] < 11 && (drop > 1.4 || lean > 0.16)));
        let visible = changed.get(i)?.parts || towerColSnapped ? 0 : 1;
        let bVisible = isSlab[i] ? 0 : (changed.has(i) || torn[i] || towerColSnapped ? 1 : 0);
        let bPos = pos;
        let bQuat = [quat.x, quat.y, quat.z, quat.w];
        if (tick >= dropped?.tick) {
          const t = Math.min(1, (tick - dropped.tick) / dropped.ticks);
          let from = pos;
          if (W?.on) { // from where it was when it came loose, not from where the run has it by now
            const p = run.pose(Math.min(run.ticks, dropped.tick)); from = [p[o], p[o + 1], p[o + 2]]; const l = W.plan.flex(i, from, dropped.tick);
            quat.set(p[o + 3], p[o + 4], p[o + 5], p[o + 6]); if (l[3] < 1) quat.premultiply(q2.set(...l));
          }
          bPos = from.map((p, n) => p + (dropped.pos[n] - p) * (n === 1 ? t * t : t));
          qTmp.copy(quat).slerp(dropped.quat, t);
          bQuat = [qTmp.x, qTmp.y, qTmp.z, qTmp.w];
          if (t < 1) moving = true;
        }
        if (isSlab[i] && shattered[i]) {
          visible = 0;
          bVisible = 1;
          const ease = Math.min(1, Math.max(0, (tick - shatterAt[i]) / 16));
          const sm = ease * ease * (3 - 2 * ease);
          const off = settleOff[i];
          // gently compress high stack downward while keeping above ground, and spread outward
          const yComp = pos[1] > 1.2 && !W?.on ? (pos[1] - 1.2) * 0.22 * sm : 0;
          bPos = [pos[0] + off.dx * sm, Math.max(0.28, pos[1] + off.dy * sm - yComp), pos[2] + off.dz * sm];
          qTmp.copy(quat).multiply(q2.copy(qId).slerp(off.q, sm));
          const near = W?.on ? Math.min(1, Math.max(0, (5 - pos[1] + endY[i]) / 4)) : 1, high = W?.on ? 0 : isTower ? Math.min(1, Math.max(0, (pos[1] - 6) / 4)) : 0; // nothing stays hanging over the pile
          if (near > 0 && isTower && (lean > 0.2 || high > 0)) {
            v.set(0, 1, 0).applyQuaternion(qTmp);
            vPrev.copy(off.up); if (v.y < 0) vPrev.negate();
            const lie = Math.min(1, Math.max(0, (tick - shatterAt[i]) / 34)) * near, ls = lie * lie * soft01(lean), sink = lie * lie * Math.max(soft01(lean), high);
            qTmp.premultiply(q2.setFromUnitVectors(v, vPrev).slerp(qId, 1 - ls));
            bPos[1] = Math.max(0.35, bPos[1] * (1 + (off.low - 1) * sink * (W?.on ? 0.3 : 1)));
          }
          bQuat = [qTmp.x, qTmp.y, qTmp.z, qTmp.w];
        }
        const broken = coreBreaks.get(i);
        if (broken && tick >= broken.tick) {
          visible = bVisible = 0;
          if (from < broken.tick && !far && !W?.on) fx.coreBreak(pos[0], pos[1], pos[2]);
          broken.bits.forEach((bit, n) => {
            const u = Math.min(1, Math.max(0, (tick - broken.tick - bit.wait) / bit.ticks)), o1 = (broken.first + n) * 16;
            if (u < 1) moving = true;
            data.set([bit.from.x + (bit.to[0] - bit.from.x) * u, bit.from.y + (bit.to[1] - bit.from.y) * u * u, bit.from.z + (bit.to[2] - bit.from.z) * u, 1], o1);
            qTmp.copy(bit.q0).slerp(bit.q1, u);
            data.set([qTmp.x, qTmp.y, qTmp.z, qTmp.w, 0, 0, 0, 1, 0, 0.55, 0, 0], o1 + 4);
          });
        }
        const glassVis = W?.on ? 0 : hang ? panes[i] : loose[i] || changed.get(i)?.parts || shattered[i] ? 0 : 1;
        row(i, pos, [quat.x, quat.y, quat.z, quat.w], glassVis, visible, b.pos, broke[i], dust[i], bPos, bQuat, bVisible, isSky && hurt ? Math.min(0.34, 0.05 + drop * 0.012 + lean * 0.9) : 0, (tick * 0.11) % 251.327);
      }
      if (run.done && !K?.on) tear.pose(tick, run, data, W?.on ? gate : went, shatterAt);
      const k40 = Math.floor(tick / EVERY);
      if (k40 > 0 && !snaps.has(k40) && tick - k40 * EVERY < 3) snaps.set(k40, { tick, panes: panes.slice(), ...Object.fromEntries(Object.entries(KEEP).map(([n, a]) => [n, a.slice()])) });
  }
  reset();
  api.depth = patch(new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }), false);
  return api;
}
