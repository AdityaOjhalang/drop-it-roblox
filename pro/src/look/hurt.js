// A neighbour that was hit shows it: a breach in the wall that faces the fallen building, where the first piece struck,
// the roof edge above it broken (a hole in the roof on a strong hit), and rubble at the foot. The hole has depth:
// its fragment shader looks through the wall into the room behind (interior mapping), so no flat black shape.
import * as THREE from 'three';
import { seeded } from './geo.js';
import { keep } from './shared.js';

/** where the fallen building stands: the middle of its plan */
export function centreOf(building) {
  const grids = building?.houses ? building.houses.map((h) => h.grid) : building?.grid ? [building.grid] : [];
  if (!grids.length) return [0, 0];
  const xs = grids.flatMap((g) => [g.x[0], g.x.at(-1)]), zs = grids.flatMap((g) => [g.z[0], g.z.at(-1)]);
  return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...zs) + Math.max(...zs)) / 2];
}

/** the face of box n (x0..z1) that looks at the fallen building and is nearest to the hit, and the point on it */
export function breachAt(n, hit, centre = [0, 0]) {
  const [hx, hy, hz] = hit.pos, mx = (n.x0 + n.x1) / 2, mz = (n.z0 + n.z1) / 2;
  const faces = [
    { face: 'x0', normal: [-1, 0], at: [n.x0, mz], d: Math.abs(hx - n.x0) },
    { face: 'x1', normal: [1, 0], at: [n.x1, mz], d: Math.abs(hx - n.x1) },
    { face: 'z0', normal: [0, -1], at: [mx, n.z0], d: Math.abs(hz - n.z0) },
    { face: 'z1', normal: [0, 1], at: [mx, n.z1], d: Math.abs(hz - n.z1) },
  ];
  const facing = faces.filter((f) => f.normal[0] * (centre[0] - f.at[0]) + f.normal[1] * (centre[1] - f.at[1]) > 0);
  const f = (facing.length ? facing : faces).reduce((a, b) => (b.d < a.d ? b : a));
  const isX = f.face[0] === 'x', [u0, u1] = isX ? [n.z0, n.z1] : [n.x0, n.x1];
  const u = Math.max(u0, Math.min(u1, isX ? hz : hx));
  return { face: f.face, normal: f.normal, x: isX ? f.at[0] : u, y: Math.max(0, Math.min(n.height, hy)), z: isX ? u : f.at[1], u0, u1 };
}

// ---------------------------------------------------------------- shared materials

const VERT = /* glsl */ `
attribute vec3 fo; attribute vec3 fu; attribute vec3 fv; attribute vec4 room; attribute vec4 cut; attribute float kind;
varying vec3 vP; varying vec3 vC; varying vec4 vRoom; varying vec4 vCut; varying float vKind;
#include <common>
#include <fog_pars_vertex>
void main() {
  vec3 fn = cross(fu, fv), d = position - fo, c = cameraPosition - fo;
  vP = vec3(dot(d, fu), dot(d, fv), dot(d, fn)); vC = vec3(dot(c, fu), dot(c, fv), dot(c, fn));
  vRoom = room; vCut = cut; vKind = kind;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

const FRAG = /* glsl */ `
uniform float light;
varying vec3 vP; varying vec3 vC; varying vec4 vRoom; varying vec4 vCut; varying float vKind;
#include <common>
#include <fog_pars_fragment>
float rimOf(float th, float ph) { return 1.0 + 0.15 * sin(3.0 * th + ph) + 0.09 * sin(5.0 * th + ph * 1.7) + 0.06 * sin(8.0 * th + ph * 2.9) + 0.04 * sin(13.0 * th + ph * 4.1); }
float outside(vec2 p) { vec2 q = p / vCut.xy; return length(q) - rimOf(atan(q.y, q.x), vCut.z); }
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec3 lin(vec3 c) { return pow(c, vec3(2.2)); }
// the broken edge, seen in the thickness of the wall: plaster skin, brick courses (or concrete), inner leaf
vec3 edge(vec3 p, float depth) {
  vec2 q = p.xy / vCut.xy; vec2 nrm = -normalize(q + 1e-5);
  float lit = 0.62 + 0.38 * nrm.y + 0.12 * abs(nrm.x);
  float n = hash(floor(p.xy * 9.0));
  vec3 c;
  if (vKind > 1.5) { // concrete with bars
    c = mix(vec3(0.56, 0.55, 0.52), vec3(0.66, 0.65, 0.61), n);
    if (fract(depth * 3.0) < 0.12 && fract(p.x * 4.0 + p.y * 4.0) < 0.2) c = vec3(0.3, 0.24, 0.2);
  } else if (vKind > 0.5) { // roof: tiles, battens, rafter
    c = depth < 0.3 ? mix(vec3(0.38, 0.27, 0.23), vec3(0.47, 0.33, 0.27), n) : depth < 0.6 ? vec3(0.58, 0.45, 0.31) : vec3(0.42, 0.35, 0.27);
  } else if (depth < 0.1) {
    c = mix(vec3(0.66, 0.6, 0.53), vec3(0.74, 0.68, 0.6), n);
  } else if (depth > 0.72) {
    c = mix(vec3(0.47, 0.45, 0.42), vec3(0.55, 0.53, 0.5), n);
  } else {
    float row = floor(p.y / 0.075), off = mod(row, 2.0) * 0.11;
    float b = hash(vec2(row, floor((p.x + off) / 0.22)));
    c = fract(p.y / 0.075) < 0.16 ? vec3(0.6, 0.57, 0.52) : mix(vec3(0.5, 0.27, 0.2), vec3(0.66, 0.38, 0.28), b);
  }
  return c * lit * (0.82 + 0.18 * n) * 0.62;
}
// the room behind (a storey, or the attic under a roof)
vec3 inside(vec3 h, float side, float far) {
  float n = hash(floor(h.xz * 5.0) + floor(h.y * 5.0));
  vec3 c;
  if (vKind > 0.5 && vKind < 1.5) { // attic: boards below, rafters across
    c = side < 0.5 ? mix(vec3(0.42, 0.35, 0.28), vec3(0.5, 0.41, 0.32), n) : vec3(0.33, 0.29, 0.25);
    if (fract(h.x / 0.6) < 0.14) c = vec3(0.56, 0.44, 0.3);
  } else if (side < 0.5) { // back wall, a doorway in it
    c = vKind > 1.5 ? vec3(0.62, 0.63, 0.63) : mix(vec3(0.6, 0.55, 0.49), vec3(0.52, 0.47, 0.42), smoothstep(vRoom.y, vRoom.z, h.y));
    if (abs(h.x - vRoom.x * 0.35) < 0.45 && h.y < vRoom.y + 2.0) c = vec3(0.24, 0.22, 0.2);
  } else if (side < 1.5) { // side walls
    c = vKind > 1.5 ? vec3(0.55, 0.56, 0.56) : vec3(0.5, 0.46, 0.41);
  } else if (side < 2.5) { // floor: boards with rubble near the hole
    c = mix(vec3(0.36, 0.28, 0.21), vec3(0.42, 0.33, 0.25), fract(h.x * 1.6) < 0.06 ? 0.0 : n);
    float near = smoothstep(1.4, 0.2, -h.z - vCut.w);
    c = mix(c, mix(vec3(0.55, 0.33, 0.25), vec3(0.62, 0.58, 0.52), n), near * step(0.45, n));
  } else { // ceiling
    c = vKind > 1.5 ? vec3(0.66, 0.66, 0.64) : vec3(0.56, 0.53, 0.5);
  }
  return c * mix(1.0, 0.5, far);
}
void main() {
  vec3 dir = normalize(vP - vC);
  if (dir.z > -1e-4) discard;
  float T = vCut.w, A = vRoom.x, B0 = vRoom.y, B1 = vRoom.z, D = vRoom.w;
  vec3 col;
  vec3 pT = vP + dir * ((vP.z + T) / -dir.z);
  if (outside(pT.xy) > 0.0) {
    float a = 0.0, b = 1.0;
    for (int i = 0; i < 7; i++) { float m = 0.5 * (a + b); vec3 pm = mix(vP, pT, m); if (pm.z < 0.0 && outside(pm.xy) > 0.0) b = m; else a = m; }
    vec3 pm = mix(vP, pT, 0.5 * (a + b));
    col = edge(pm, clamp(-pm.z / T, 0.0, 1.0));
  } else {
    float tb = (-(T + D) - pT.z) / dir.z;
    float tx = (sign(dir.x) * A - pT.x) / (abs(dir.x) > 1e-5 ? dir.x : 1e-5);
    float ty = ((dir.y > 0.0 ? B1 : B0) - pT.y) / (abs(dir.y) > 1e-5 ? dir.y : 1e-5);
    tx = tx < 0.0 ? 1e6 : tx; ty = ty < 0.0 ? 1e6 : ty;
    float t = min(tb, min(tx, ty));
    vec3 h = pT + dir * t;
    float side = t == tb ? 0.0 : t == tx ? 1.0 : dir.y < 0.0 ? 2.0 : 3.0;
    col = inside(h, side, clamp((-h.z - T) / D, 0.0, 1.0));
    // the light that comes in through the hole
    col *= 0.78 + 0.32 * smoothstep(2.2, 0.0, length(h.xy - pT.xy) + 0.5 * (-h.z - T));
  }
  gl_FragColor = vec4(lin(col) * light, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

let shared = null;
function materials() {
  if (shared) return shared;
  shared = {
    hole: new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, fog: true,
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { light: { value: 2.4 } }]),
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    }),
    chunks: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.93, metalness: 0 }),
    marks: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }),
  };
  Object.values(shared).forEach(keep);
  return shared;
}

// ---------------------------------------------------------------- finding the real walls and roofs of the neighbour

const V = new THREE.Vector3(), W = new THREE.Vector3();
const near = new WeakMap(); // site -> Map(neighbour id -> its triangles)
/** the triangles of the site's meshes (merged groups; instanced trees and cars left out) round box n, in world space, 9 numbers each,
 * one list per mesh: a mesh that is hidden now (a house of another job) may be shown at the hit */
function* trianglesOn(site, skip, n) {
  const lo = [n.x0 - 3, 0.3, n.z0 - 3], hi = [n.x1 + 3, n.height + 12, n.z1 + 3], runs = [], b = new THREE.Box3(), box = new THREE.Box3(new THREE.Vector3(...lo), new THREE.Vector3(...hi));
  site.updateMatrixWorld(true);
  const look = function* (o) {
    if (o === skip) return;
    if (o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && o.geometry?.attributes?.position) {
      const g = o.geometry; if (!g.boundingBox) g.computeBoundingBox();
      b.copy(g.boundingBox).applyMatrix4(o.matrixWorld);
      if (b.intersectsBox(box)) {
        const pos = g.attributes.position, idx = g.index, m = o.matrixWorld.elements, same = o.matrixWorld.equals(I), t = [0, 0, 0, 0, 0, 0, 0, 0, 0];
        const count = idx ? idx.count : pos.count, out = [];
        const at = pos.array, ids = idx?.array; // straight from the lists: there are a million corners
        for (let i = 0; i < count; i += 3) {
          if (i % 12288 === 0) yield;
          let inside = true, minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
          for (let k = 0; k < 3; k++) {
            const j = (ids ? ids[i + k] : i + k) * 3;
            let x = at[j], y = at[j + 1], z = at[j + 2];
            if (!same) { const X = m[0] * x + m[4] * y + m[8] * z + m[12], Y = m[1] * x + m[5] * y + m[9] * z + m[13], Z = m[2] * x + m[6] * y + m[10] * z + m[14]; x = X; y = Y; z = Z; }
            t[k * 3] = x; t[k * 3 + 1] = y; t[k * 3 + 2] = z;
            if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
          }
          inside = maxX >= lo[0] && minX <= hi[0] && maxY >= lo[1] && minY <= hi[1] && maxZ >= lo[2] && minZ <= hi[2];
          if (inside) out.push(...t);
        }
        if (out.length) runs.push({ o, tris: new Float32Array(out) });
      }
    }
    for (const c of o.children) yield* look(c);
  };
  yield* look(site);
  return { site, runs };
}
const shown = (o, site) => { for (; o && o !== site; o = o.parent) if (!o.visible) return false; return true; };
const I = new THREE.Matrix4();
/** once, while the page loads: the triangles round every neighbour, so that a hit needs no search through the whole site */
export function* prepareHurt(site, skip, neighbours) {
  if (!site) return;
  const map = new Map();
  for (const n of neighbours ?? []) map.set(n.id, yield* trianglesOn(site, skip, n));
  near.set(site, map);
}
/** the meshes that show the neighbours of this site */
export const hurtMeshes = (site) => new Set([...(near.get(site)?.values() ?? [])].flatMap((t) => t.runs.map((r) => r.o)));
/** where the hit wall stands as it is drawn (it can stand up to 5 m inside its box): breachAt with x and z on that wall */
export function wallAt(n, hit, centre, site) {
  const at = breachAt(n, hit, centre), tris = near.get(site)?.get(n.id), nrm = new THREE.Vector3(at.normal[0], 0, at.normal[1]);
  const y = Math.min(Math.max(2.4, at.y), n.height - 1), h = tris?.runs.length ? cast(tris, new THREE.Vector3(at.x, y, at.z).addScaledVector(nrm, 1.2), nrm.clone().negate(), 6.2) : null;
  return h ? { ...at, x: nrm.x ? h.point.x : at.x, z: nrm.z ? h.point.z : at.z } : at;
}
/** the nearest triangle of the meshes shown now along a ray (Moller-Trumbore, both sides): { point, normal } or null */
function cast(near, from, dir, far) {
  let best = far, bi = -1, bt = null;
  const [ox, oy, oz] = [from.x, from.y, from.z], [dx, dy, dz] = [dir.x, dir.y, dir.z];
  for (const run of near.runs) {
  if (!shown(run.o, near.site)) continue;
  const tris = run.tris;
  for (let i = 0; i < tris.length; i += 9) {
    const ax = tris[i], ay = tris[i + 1], az = tris[i + 2];
    const e1x = tris[i + 3] - ax, e1y = tris[i + 4] - ay, e1z = tris[i + 5] - az, e2x = tris[i + 6] - ax, e2y = tris[i + 7] - ay, e2z = tris[i + 8] - az;
    const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x, det = e1x * px + e1y * py + e1z * pz;
    if (Math.abs(det) < 1e-9) continue;
    const inv = 1 / det, tx = ox - ax, ty = oy - ay, tz = oz - az, uu = (tx * px + ty * py + tz * pz) * inv;
    if (uu < 0 || uu > 1) continue;
    const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x, vv = (dx * qx + dy * qy + dz * qz) * inv;
    if (vv < 0 || uu + vv > 1) continue;
    const t = (e2x * qx + e2y * qy + e2z * qz) * inv;
    if (t > 1e-4 && t < best) { best = t; bi = i; bt = tris; }
  }
  }
  if (bi < 0) return null;
  const i = bi, tris = bt, e1 = new THREE.Vector3(tris[i + 3] - tris[i], tris[i + 4] - tris[i + 1], tris[i + 5] - tris[i + 2]), e2 = new THREE.Vector3(tris[i + 6] - tris[i], tris[i + 7] - tris[i + 1], tris[i + 8] - tris[i + 2]);
  return { point: from.clone().addScaledVector(dir, best), normal: e1.cross(e2).normalize() };
}

// ---------------------------------------------------------------- building the damage

function rimOf(th, ph) { return 1 + 0.15 * Math.sin(3 * th + ph) + 0.09 * Math.sin(5 * th + ph * 1.7) + 0.06 * Math.sin(8 * th + ph * 2.9) + 0.04 * Math.sin(13 * th + ph * 4.1); }
const hex = (c) => new THREE.Color(c);
const C = { brick: hex('#9a5640'), brick2: hex('#b26a4e'), plaster: hex('#b9ab98'), dust: hex('#9c8f80'), mortar: hex('#a49a8c'), dark: hex('#2e241e'), slate: hex('#5b4a42'), tile: hex('#7b5244'), timber: hex('#8a6a48'), metal: hex('#7f8385'), concrete: hex('#9a9893') };

class Build {
  constructor() { this.hole = { p: [], fo: [], fu: [], fv: [], room: [], cut: [], kind: [] }; this.chunk = { p: [], n: [], c: [] }; this.mark = { p: [], n: [], c: [] }; }
  /** a ragged hole in a plane: centre o, axes u, v (normal u x v points out), radii rx, ry */
  holeAt(o, u, v, rx, ry, ph, room, T, kind) {
    const h = this.hole, N = 40, nrm = new THREE.Vector3().crossVectors(u, v), out = 0.015;
    const pt = (k) => { const th = (k / N) * Math.PI * 2, r = rimOf(th, ph); return o.clone().addScaledVector(u, Math.cos(th) * rx * r).addScaledVector(v, Math.sin(th) * ry * r).addScaledVector(nrm, out); };
    const mid = o.clone().addScaledVector(nrm, out);
    for (let k = 0; k < N; k++) for (const q of [mid, pt(k), pt(k + 1)]) {
      h.p.push(q.x, q.y, q.z); h.fo.push(o.x, o.y, o.z); h.fu.push(u.x, u.y, u.z); h.fv.push(v.x, v.y, v.z);
      h.room.push(...room); h.cut.push(rx, ry, ph, T); h.kind.push(kind);
    }
  }
  box(c, s, q, col) {
    const g = Build.cube, m = new THREE.Matrix4().compose(c, q, s), nm = new THREE.Matrix3().getNormalMatrix(m);
    const p = g.attributes.position, n = g.attributes.normal, ch = this.chunk;
    for (let i = 0; i < p.count; i++) {
      V.fromBufferAttribute(p, i).applyMatrix4(m); W.fromBufferAttribute(n, i).applyMatrix3(nm).normalize();
      ch.p.push(V.x, V.y, V.z); ch.n.push(W.x, W.y, W.z); ch.c.push(col.r, col.g, col.b);
    }
  }
  /** a flat mark (dust, soot, crack) as triangles in a plane with normal nrm, colour with alpha per vertex */
  tri(a, b, c, nrm, ca, cb, cc) {
    const m = this.mark;
    for (const [q, k] of [[a, ca], [b, cb], [c, cc]]) { m.p.push(q.x, q.y, q.z); m.n.push(nrm.x, nrm.y, nrm.z); m.c.push(k[0], k[1], k[2], k[3]); }
  }
  /** a soft ring of colour around the outline: inner r0, outer r1 (times the rim), alpha a0 -> a1 */
  ring(o, u, v, rx, ry, ph, r0, r1, col, a0, a1, lift, rnd) {
    const N = 36, nrm = new THREE.Vector3().crossVectors(u, v), at = (k, r) => { const th = (k / N) * Math.PI * 2, rr = rimOf(th, ph) * r; return o.clone().addScaledVector(u, Math.cos(th) * rx * rr).addScaledVector(v, Math.sin(th) * ry * rr).addScaledVector(nrm, lift); };
    const wob = Array.from({ length: N + 1 }, () => rnd(1.25, 0.8)); wob[N] = wob[0];
    const ci = [col.r, col.g, col.b, a0], co = [col.r, col.g, col.b, a1];
    for (let k = 0; k < N; k++) {
      const i0 = at(k, r0), i1 = at(k + 1, r0), o0 = at(k, r0 + (r1 - r0) * wob[k]), o1 = at(k + 1, r0 + (r1 - r0) * wob[k + 1]);
      this.tri(i0, o0, o1, nrm, ci, co, co); this.tri(i0, o1, i1, nrm, ci, co, ci);
    }
  }
  /** a crack: a zigzag strip from p along direction d in the plane (u, v) */
  crack(p, d, len, w, u, v, lift, rnd) {
    const nrm = new THREE.Vector3().crossVectors(u, v), k = [C.dark.r, C.dark.g, C.dark.b, 0.9], kEnd = [C.dark.r, C.dark.g, C.dark.b, 0.2];
    let a = p.clone(), dir = d.clone(), left = len;
    while (left > 0.02) {
      const step = Math.min(left, rnd(0.35, 0.12));
      dir.applyAxisAngle(nrm, rnd(0.7, -0.7)).normalize();
      const b = a.clone().addScaledVector(dir, step), side = new THREE.Vector3().crossVectors(nrm, dir).multiplyScalar(w * (left / len) * 0.5 + 0.004);
      const kk = left - step < 0.03 ? kEnd : k;
      const a0 = a.clone().add(side).addScaledVector(nrm, lift), a1 = a.clone().sub(side).addScaledVector(nrm, lift), b0 = b.clone().add(side).addScaledVector(nrm, lift), b1 = b.clone().sub(side).addScaledVector(nrm, lift);
      this.tri(a0, b0, b1, nrm, k, kk, kk); this.tri(a0, b1, a1, nrm, k, kk, k);
      a = b; left -= step;
      if (rnd() < 0.18 && left > 0.2) this.crack(a, dir.clone().applyAxisAngle(nrm, rnd(1, -1)), left * 0.5, w * 0.6, u, v, lift, rnd);
    }
  }
  meshes(M) {
    const out = [];
    const geo = (o, keys) => { const g = new THREE.BufferGeometry(); for (const [k, n] of keys) g.setAttribute(k, new THREE.Float32BufferAttribute(o[k], n)); return g; };
    if (this.hole.p.length) {
      const g = new THREE.BufferGeometry(), h = this.hole;
      g.setAttribute('position', new THREE.Float32BufferAttribute(h.p, 3));
      for (const [k, n] of [['fo', 3], ['fu', 3], ['fv', 3], ['room', 4], ['cut', 4], ['kind', 1]]) g.setAttribute(k, new THREE.Float32BufferAttribute(h[k], n));
      g.computeBoundingSphere();
      out.push(new THREE.Mesh(g, M.hole));
    }
    if (this.chunk.p.length) {
      const g = geo({ position: this.chunk.p, normal: this.chunk.n, color: this.chunk.c }, [['position', 3], ['normal', 3], ['color', 3]]);
      g.computeBoundingSphere();
      const m = new THREE.Mesh(g, M.chunks); m.castShadow = true; m.receiveShadow = true; out.push(m);
    }
    if (this.mark.p.length) {
      const g = geo({ position: this.mark.p, normal: this.mark.n, color: this.mark.c }, [['position', 3], ['normal', 3], ['color', 4]]);
      g.computeBoundingSphere();
      const m = new THREE.Mesh(g, M.marks); m.receiveShadow = true; m.renderOrder = 1; out.push(m);
    }
    return out;
  }
}
Build.cube = new THREE.BoxGeometry(1, 1, 1).toNonIndexed();

const UP = new THREE.Vector3(0, 1, 0), DOWN = new THREE.Vector3(0, -1, 0);

/**
 * The damage of one hit neighbour, as a group of at most three meshes.
 * n: its box {x0,x1,z0,z1,height}; hit: from findNeighbourHits; centre: [x, z] of the fallen building;
 * site: the site group (its meshes give the real wall and roof); skip: the group to leave out of the rays.
 */
export function makeHurt(n, hit, centre, site = null, skip = null) {
  const M = materials(), B = new Build();
  const seed = [...String(hit.id)].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) >>> 0, 7) + (hit.tick | 0) * 13;
  const rnd = seeded(seed);
  const at = breachAt(n, hit, centre), s = Math.min(1, Math.max(0, hit.hit));
  const nrm = new THREE.Vector3(at.normal[0], 0, at.normal[1]), u = new THREE.Vector3().crossVectors(UP, nrm), v = UP.clone();
  const concrete = n.height >= 15, kind = concrete ? 2 : 0;
  let tris = site ? near.get(site)?.get(n.id) : null;
  if (site && !tris) { tris = trianglesOn(site, skip, n); near.get(site)?.set(n.id, tris); }
  const meshes = tris?.runs.length ? tris : null;

  // the real wall: a ray from outside towards the box face; the real eave: a ray down just inside it
  let wallX = at.x, wallZ = at.z;
  const probeY = Math.max(1.2, Math.min(n.height - 1, at.y));
  if (meshes) {
    // the drawn house can stand up to 4.5 m inside its box (the bakery); above 2.4 m no fence is in the way
    const y = Math.max(probeY, Math.min(2.4, n.height - 1));
    const h = cast(meshes, new THREE.Vector3(at.x, y, at.z).addScaledVector(nrm, 1.2), nrm.clone().negate(), 5.7);
    if (h) { wallX = h.point.x; wallZ = h.point.z; }
  }
  const wall = new THREE.Vector3(wallX, 0, wallZ);
  const roofAt = (inset, along = 0) => {
    const p = wall.clone().addScaledVector(nrm, -inset).addScaledVector(u, along);
    const h = meshes ? cast(meshes, new THREE.Vector3(p.x, n.height + 15, p.z), DOWN, n.height + 15 - 0.8) : null;
    if (!h) return { y: n.height, normal: UP.clone(), p: p.setY(n.height) };
    const nw = h.normal;
    if (nw.y < 0) nw.negate();
    return { y: h.point.y, normal: nw.y < 0.25 ? UP.clone() : nw, p: h.point.clone() };
  };
  const eave = Math.max(2.2, Math.min(n.height + 4, roofAt(0.3).y));

  // ------------------------------------------------ light touch: dust, cracks, a few chips
  const lift = 0.02;
  if (s <= 0.1) {
    const r = 0.45 + s * 3;
    const yc = Math.max(r + 0.2, Math.min(eave - r - 0.3, Math.max(0.8, at.y)));
    const o = wall.clone().setY(yc);
    const ph = rnd(6.28);
    B.ring(o, u, v, r, r * 0.8, ph, 0, 1.6, C.dust, 0.7, 0, lift, rnd);
    B.ring(o, u, v, r * 0.6, r * 0.5, ph, 0, 1, C.dark, 0.45, 0.05, lift + 0.003, rnd);
    for (let k = 0; k < 5; k++) { const a = (k / 5) * 6.28 + rnd(0.6); B.crack(o.clone().addScaledVector(u, Math.cos(a) * r * 0.4).addScaledVector(v, Math.sin(a) * r * 0.35), u.clone().multiplyScalar(Math.cos(a)).addScaledVector(v, Math.sin(a)), rnd(1.0, 0.4), 0.03, u, v, lift + 0.006, rnd); }
    for (let k = 0; k < 8; k++) {
      const sz = rnd(0.16, 0.06), c = wall.clone().addScaledVector(u, (rnd() - 0.5) * 2.4).addScaledVector(nrm, rnd(1.4, 0.15)).setY(sz * 0.35);
      B.box(c, new THREE.Vector3(sz * 1.6, sz * 0.7, sz), new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd(0.5), rnd(6.28), rnd(0.5))), k % 3 ? C.brick : C.plaster);
    }
    return group(B.meshes(M), at, o);
  }

  // ------------------------------------------------ a real hit: a hole through the wall
  const faceLen = at.u1 - at.u0;
  let rx = Math.min(0.9 + 2.0 * s, faceLen * 0.38), ry = Math.min(rx * 0.78, (eave - 1.1) / 2.6);
  rx = Math.min(rx, ry * 1.6);
  const uC = Math.max(at.u0 + rx * 1.3 + 0.3, Math.min(at.u1 - rx * 1.3 - 0.3, at.face[0] === 'x' ? at.z : at.x));
  const yc = Math.max(ry * 1.25 + 0.25, Math.min(eave - ry * 1.25 - 0.8, Math.max(at.y, 1.0)));
  const o = at.face[0] === 'x' ? new THREE.Vector3(wallX, yc, uC) : new THREE.Vector3(uC, yc, wallZ);
  const ph = rnd(6.28), T = concrete ? 0.3 : 0.36;
  const roomFloor = -Math.max(ry * 0.9, Math.min(1.6, yc - 0.15));
  B.holeAt(o, u, v, rx, ry, ph, [rx * 1.9 + 0.6, roomFloor, Math.max(ry * 1.05, 1.3), 3.2 + rx], T, kind);
  // soot and dust round it, cracks running out
  B.ring(o, u, v, rx, ry, ph, 0.98, 1.22, C.dark, 0.6, 0.0, lift + 0.004, rnd);
  B.ring(o, u, v, rx, ry, ph, 1.0, 1.9 + s * 0.6, C.dust, 0.75, 0.0, lift, rnd);
  for (let k = 0, nc = 7 + Math.round(s * 6); k < nc; k++) {
    const a = (k / nc) * 6.28 + rnd(0.5), r = rimOf(a, ph);
    const p = o.clone().addScaledVector(u, Math.cos(a) * rx * r * 0.98).addScaledVector(v, Math.sin(a) * ry * r * 0.98);
    B.crack(p, u.clone().multiplyScalar(Math.cos(a)).addScaledVector(v, Math.sin(a)).normalize(), rnd(1.2, 0.4) * (0.8 + rx * 0.6), 0.045, u, v, lift + 0.008, rnd);
  }
  // the broken edge in layers: bricks of each course stand out where the course breaks off
  const q = new THREE.Quaternion();
  for (let y = -ry * 1.15; y < ry * 1.15; y += concrete ? 0.3 : 0.15) {
    const yy = y / ry; if (Math.abs(yy) >= 1.1) continue;
    for (const sgn of [-1, 1]) {
      // where the rim crosses this course
      let lo = 0, hi = 2.5;
      for (let i = 0; i < 10; i++) { const m = (lo + hi) / 2, th = Math.atan2(yy, sgn * m); (Math.hypot(m, yy) > rimOf(th, ph) ? (hi = m) : (lo = m)); }
      const x = sgn * lo * rx;
      const len = concrete ? rnd(0.5, 0.25) : rnd(0.26, 0.14), deep = rnd(0.08, 0.02);
      const c = o.clone().addScaledVector(u, x + sgn * rnd(len * 0.5, -len * 0.2)).addScaledVector(v, y).addScaledVector(nrm, deep * 0.5 - 0.02);
      q.setFromEuler(new THREE.Euler(rnd(0.12, -0.12), rnd(0.25, -0.25), rnd(0.15, -0.15)));
      const qq = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(u, v, nrm)).multiply(q);
      B.box(c, new THREE.Vector3(len, concrete ? 0.25 : 0.065, deep + 0.06), qq, concrete ? C.concrete : rnd() < 0.75 ? (rnd() < 0.5 ? C.brick : C.brick2) : C.plaster);
    }
  }
  // the sill: loose bricks lying on the bottom edge
  for (let k = 0; k < 4 + s * 6; k++) {
    const th = -Math.PI / 2 + rnd(1.0, -1.0), r = rimOf(th, ph);
    const c = o.clone().addScaledVector(u, Math.cos(th) * rx * r).addScaledVector(v, Math.sin(th) * ry * r + 0.05).addScaledVector(nrm, rnd(0.1, -0.15));
    B.box(c, new THREE.Vector3(0.24, 0.08, 0.12), new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd(0.4), rnd(6.28), rnd(0.4))), rnd() < 0.6 ? C.brick : C.plaster);
  }

  // ------------------------------------------------ the roof above: a broken edge, and a hole on a strong hit
  const roofCol = concrete ? C.concrete : rnd() < 0.5 ? C.slate : C.tile;
  let rr = Math.min(0.7 + 2.2 * s, faceLen * 0.3, (n.x1 - n.x0) * 0.3, (n.z1 - n.z0) * 0.3);
  // the hole must lie on one face of the roof (a gable, a tooth of a sawtooth): smaller until its rim does
  const onePlane = (top, r) => {
    if (!meshes) return 6;
    const tN = top.normal;
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2, q = top.p.clone().addScaledVector(u, Math.cos(a) * r * 1.25).addScaledVector(nrm, Math.sin(a) * r * 1.25);
      const h = cast(meshes, new THREE.Vector3(q.x, n.height + 15, q.z), DOWN, n.height + 15 - 0.8);
      const want = top.p.y - (tN.x * (q.x - top.p.x) + tN.z * (q.z - top.p.z)) / tN.y;
      if (!h || Math.abs(h.point.y - want) > 0.18) return k;
    }
    return 6;
  };
  const onRoof = hit.pos[1] >= eave - 0.5, roofHole = s >= 0.35 || (onRoof && s > 0.15);
  // a real hit on a house under 15 m always breaks the roof. Search the roof faces near the breach: over it first, then up to 6 m
  // along the face and up the roof, bigger holes before smaller; if nothing fits whole, the smallest hole where most of its rim does
  const deep = at.face[0] === 'x' ? n.x1 - n.x0 : n.z1 - n.z0, hitIn = (wall.x - hit.pos[0]) * nrm.x + (wall.z - hit.pos[2]) * nrm.z;
  const sideU = at.face === 'x0' || at.face === 'z1' ? 1 : -1; // u = up x normal: +z on x0, -z on x1, -x on z0, +x on z1
  const wAxis = at.face[0] === 'x' ? wall.z : wall.x, ends = [(at.u0 - wAxis) * sideU, (at.u1 - wAxis) * sideU]; // the face's ends, along u from the wall point
  const must = s >= 0.35 && !concrete, uBase = uOf(wall, u, o) * -1, uLo = Math.min(...ends), uHi = Math.max(...ends);
  let top = null;
  if (roofHole || must) {
    const rr0 = rr, sizes = [rr0, rr0 * 0.75, rr0 * 0.55, 0.7].filter((r, i, a) => r >= 0.7 && a.indexOf(r) === i);
    const spots = [];
    for (const dIn of [0, 2, 4, 6]) for (const dU of [0, -1.5, 1.5, -3, 3, -4.5, 4.5, -6, 6]) spots.push([dIn, dU]);
    spots.sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
    let best = null;
    search: for (const r of sizes) {
      const inMin = r * 1.25 + 0.45, uM = r * 1.25 + 0.3;
      for (const [dIn, dU] of spots) {
        const inset = Math.max(inMin, Math.min(deep - inMin, (onRoof ? Math.max(hitIn, inMin) : inMin) + dIn));
        const uu = Math.max(uLo + uM, Math.min(uHi - uM, uBase + dU));
        const t = roofAt(inset, uu), score = onePlane(t, r);
        if (score === 6) { rr = r; top = t; break search; }
        if (r === sizes.at(-1) && (!best || score > best[0])) best = [score, t, r];
      }
    }
    if (!top && must && best) { rr = best[2]; top = best[1]; }
    if (!top) rr = 0;
  }
  if (top && rr > 0.45) {
    const tN = top.normal, tu = u.clone().addScaledVector(tN, -u.dot(tN)).normalize(), tv = new THREE.Vector3().crossVectors(tN, tu);
    const oc = top.p.clone().setY(top.y), rph = rnd(6.28);
    B.holeAt(oc, tu, tv, rr, rr * 0.8, rph, [rr * 1.6 + 0.4, -(rr * 1.4 + 0.4), rr * 1.4 + 0.4, 1.4 + rr * 0.4], concrete ? 0.3 : 0.22, concrete ? 2 : 1);
    B.ring(oc, tu, tv, rr, rr * 0.8, rph, 0.98, 1.6, C.dust, 0.7, 0, lift, rnd);
    B.ring(oc, tu, tv, rr, rr * 0.8, rph, 0.98, 1.15, C.dark, 0.55, 0, lift + 0.004, rnd);
    // bent roof pieces at the rim: sheets and rafters pushed down or sticking up
    for (let k = 0, nb = 5 + Math.round(s * 5); k < nb; k++) {
      const th = (k / nb) * 6.28 + rnd(0.5), r = rimOf(th, rph);
      const radial = tu.clone().multiplyScalar(Math.cos(th)).addScaledVector(tv, Math.sin(th) * 0.8).normalize();
      const c = oc.clone().addScaledVector(tu, Math.cos(th) * rr * r).addScaledVector(tv, Math.sin(th) * rr * 0.8 * r);
      const tang = new THREE.Vector3().crossVectors(tN, radial).normalize();
      const bend = rnd(0.9, 0.35) * (rnd() < 0.7 ? -1 : 1);
      const ax = radial.clone().applyAxisAngle(tang, bend), up = new THREE.Vector3().crossVectors(tang, ax).normalize();
      const len = rnd(1.1, 0.5), rafter = k % 3 === 2;
      const mq = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(ax, up, tang));
      B.box(c.clone().addScaledVector(ax, len * 0.35), new THREE.Vector3(len, rafter ? 0.1 : 0.04, rafter ? 0.1 : rnd(0.7, 0.35)), mq, rafter ? C.timber : roofCol);
    }
  }
  // the eave over the breach: a gutter hanging down, tiles knocked off
  {
    const ep = wall.clone().setY(eave).addScaledVector(nrm, 0.12);
    const gutterLen = Math.min(faceLen * 0.5, rx * 2 + 1);
    const gq = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(u, v, nrm)).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, rnd(0.6, 0.3) * (rnd() < 0.5 ? -1 : 1))));
    const gc = o.clone().setY(eave - 0.35 - s * 0.6).addScaledVector(nrm, 0.18);
    if (!concrete) B.box(gc, new THREE.Vector3(gutterLen, 0.1, 0.12), gq, C.metal);
    for (let k = 0; k < 3 + s * 5; k++) {
      const c = ep.clone().addScaledVector(u, uOf(o, u, ep) + rnd(rx, -rx)).addScaledVector(nrm, rnd(0.15, -0.25)).setY(eave + rnd(0.1, -0.15));
      B.box(c, new THREE.Vector3(0.32, 0.03, 0.24), new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd(1.2, -1.2), rnd(6.28), rnd(1.0, -1.0))), roofCol);
    }
    // a dark gap under the eave where the roof edge broke
    B.ring(new THREE.Vector3(o.x, eave - 0.25, o.z), u, v, Math.min(rx * 0.7, 1.6), 0.28, rnd(6.28), 0, 1, C.dark, 0.55, 0, lift + 0.01, rnd);
  }

  // ------------------------------------------------ rubble at the foot
  const nr = Math.round(22 + 64 * s);
  for (let k = 0; k < nr; k++) {
    const spread = (rnd() + rnd() - 1) * (rx * 1.6 + 0.6), out = 0.15 + Math.pow(rnd(), 1.6) * (1.2 + 3.2 * s);
    const big = rnd() < 0.15 + s * 0.15, sz = big ? rnd(0.55, 0.28) : rnd(0.24, 0.08);
    const heap = Math.max(0, (1 - Math.abs(spread) / (rx * 1.4 + 0.6)) * (1 - out / (1.6 + 3 * s))) * (0.25 + 0.6 * s);
    const c = o.clone().setY(0).addScaledVector(u, spread).addScaledVector(nrm, out + (wall.clone().sub(o.clone().setY(0)).dot(nrm)));
    c.y = sz * 0.3 + heap * rnd(1, 0.4);
    const pick = rnd(), col = concrete ? (pick < 0.7 ? C.concrete : C.dust) : pick < 0.55 ? C.brick : pick < 0.7 ? C.brick2 : pick < 0.85 ? C.plaster : pick < 0.93 ? C.mortar : roofCol;
    B.box(c, new THREE.Vector3(sz * rnd(1.8, 1.1), sz * rnd(0.7, 0.4), sz), new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd(0.7, -0.7), rnd(6.28), rnd(0.7, -0.7))), col);
  }
  // dust on the ground
  {
    const g = o.clone().setY(0.035).addScaledVector(nrm, 0.9 + s);
    B.ring(g, u, nrm.clone().negate(), rx * 1.3 + 0.6, 1.1 + 1.4 * s, rnd(6.28), 0, 1.3, C.dust, 0.65, 0, 0, rnd);
  }
  const g = group(B.meshes(M), at, o);
  if (top && rr > 0.45) g.userData.roof = { x: top.p.x, y: top.y, z: top.p.z, r: rr };
  return g;
}
const uOf = (o, u, p) => p.clone().sub(o).dot(u) * -1;

function group(meshes, at, o) {
  const g = new THREE.Group();
  g.name = 'hurt';
  g.add(...meshes);
  g.userData.breach = { face: at.face, x: o.x, y: o.y, z: o.z };
  return g;
}

/** three meshes of nothing with the materials of the damage: the page compiles their shaders while it loads, not at the first hit */
export function warmers() {
  const M = materials(), B = new Build(), o = new THREE.Vector3(0, -50, 0), x = new THREE.Vector3(1e-4, 0, 0), y = new THREE.Vector3(0, 1e-4, 0);
  B.holeAt(o, new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), 1e-4, 1e-4, 0, [1, -1, 1, 1], 0.3, 0);
  B.box(o, new THREE.Vector3(1e-4, 1e-4, 1e-4), new THREE.Quaternion(), C.dust);
  B.tri(o, o.clone().add(x), o.clone().add(y), UP, [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]);
  const g = new THREE.Group();
  for (const m of B.meshes(M)) { m.frustumCulled = false; g.add(m); }
  return g;
}
