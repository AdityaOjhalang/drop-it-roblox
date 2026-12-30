// What is seen where a neighbour was torn open (cut.js): floors with broken edges, rooms with their wallpaper, the pieces that fall, a heap of rubble.
// Frame: x along the hit wall, y up, the house behind z = 0 (depth d is z = -d), the street before it. A state is a function of the time alone.
import * as THREE from 'three';
import { seeded } from './geo.js';
import { keep } from './shared.js';

const G = 9.81, col = (h) => new THREE.Color(h).lerp(new THREE.Color('#9c8f80'), 0.14); // a little dust on everything
const STYLE = {
  brick: { wall: ['#8f4a36', '#a55b43', '#7c3f30', '#b06a50'], rubble: ['#8f4a36', '#a55b43', '#7c3f30', '#b9ab98', '#a49a8c', '#5b4a42', '#8a6a48'], floor: '#7d6044', raw: '#b39a7c', bar: '#8a6a48', barSize: [0.09, 0.16] },
  concrete: { wall: ['#9a9893', '#aaa8a2', '#86847f'], rubble: ['#9a9893', '#aaa8a2', '#86847f', '#bdbab2', '#6f7f7a', '#75706a'], floor: '#77736c', raw: '#b4b1aa', bar: '#7a4a33', barSize: [0.035, 0.035] },
};
const PAPER = ['#c2a565', '#93a38c', '#c09a94', '#9fb2bd', '#cfc3a4', '#8d8fa3', '#b98f6d'], WOOD = ['#6d4a2f', '#8a6a48', '#54402f'], CLOTH = ['#7d3b3b', '#3f5b6b', '#66704a', '#b9b1a0'];

const plain = keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 })), loose = keep(new THREE.MeshStandardMaterial({ roughness: 0.95, flatShading: true }));
/** a unit box with its corners knocked about */
function chunk(seed, by) {
  const g = new THREE.BoxGeometry(1, 1, 1), p = g.attributes.position, r = seeded(seed), off = new Map();
  for (let i = 0; i < p.count; i++) { const k = `${p.getX(i)},${p.getY(i)},${p.getZ(i)}`; if (!off.has(k)) off.set(k, [r(by, -by), r(by, -by), r(by, -by)]); const o = off.get(k); p.setXYZ(i, p.getX(i) + o[0], p.getY(i) + o[1], p.getZ(i) + o[2]); }
  return g;
}
const SHAPES = [chunk(3, 0.2), chunk(8, 0.13), new THREE.BoxGeometry(1, 1, 1)].map(keep);
const m4 = new THREE.Matrix4(), pos = new THREE.Vector3(), rot = new THREE.Quaternion(), turn = new THREE.Quaternion(), size = new THREE.Vector3();
const UNIT = new THREE.BoxGeometry(1, 1, 1).toNonIndexed(), UP = UNIT.attributes.position, UN = UNIT.attributes.normal, v = new THREE.Vector3();

/** many boxes in one geometry, each with its colour; front: another colour for the side that looks at the street */
class Boxes {
  p = []; n = []; c = [];
  add(x0, y0, z0, x1, y1, z1, color, front = color, q = null) {
    if (x1 - x0 < 0.01 || y1 - y0 < 0.01 || z1 - z0 < 0.01) return;
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, cz = (z0 + z1) / 2;
    for (let i = 0; i < UP.count; i++) {
      v.set(UP.getX(i) * (x1 - x0), UP.getY(i) * (y1 - y0), UP.getZ(i) * (z1 - z0)); if (q) v.applyQuaternion(q);
      this.p.push(v.x + cx, v.y + cy, v.z + cz);
      const k = UN.getZ(i) > 0.5 ? front : color; this.c.push(k.r, k.g, k.b);
      v.fromBufferAttribute(UN, i); if (q) v.applyQuaternion(q); this.n.push(v.x, v.y, v.z);
    }
  }
  mesh(name) {
    const g = new THREE.BufferGeometry();
    for (const [k, a] of [['position', this.p], ['normal', this.n], ['color', this.c]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, 3));
    const m = new THREE.Mesh(g, plain); m.name = name; return m;
  }
}

/** style: 'brick' | 'concrete'. pose(t): the state t seconds after the hit, in any order */
export function makeRuin(cut, { style = 'brick', seed = 1 } = {}) {
  const S = STYLE[style], rnd = seeded(seed * 7919 + 17), pick = (l) => l[Math.floor(rnd() * l.length) % l.length], shade = (h, by = 0.14) => col(h).multiplyScalar(1 + rnd(by, -by));
  const { L, H, D, at, half, deep, power, depth } = cut, n = Math.max(1, Math.round(H / 3.1)), h = H / n, P = 0.28, IN = 0.3;
  const u0 = Math.max(IN, at - half - 0.6), u1 = Math.min(L - IN, at + half + 0.6), group = new THREE.Group(), slabs = new Boxes(), rooms = new Boxes(), edges = new Boxes();

  // how far back the rooms of each storey are seen
  const back = Array.from({ length: n }, (_, k) => { let most = 0; for (let u = u0; u <= u1; u += 0.4) for (const y of [k * h, (k + 1) * h - P]) most = Math.max(most, depth(u, y)); return Math.min(D - IN, most + 2.4); });
  // ---------------- floors: strips, each broken off at its own place, with bars or joists that stick out
  for (let k = 1; k <= n; k++) {
    const y = k * h, end = Math.max(back[k - 1], back[k] ?? 0);
    for (let u = u0, i = 0; u < u1 - 0.01; u += 0.45, i++) {
      const w = Math.min(0.45, u1 - u), gone = Math.max(depth(u, y), depth(u + w, y), depth(u + w / 2, y - P)), from = Math.max(gone, IN) + (gone ? rnd(0.5) : 0);
      if (from >= end) continue;
      slabs.add(u, y - P, -end, u + w, y, -from, shade(k === n && style === 'brick' ? '#5b4a42' : S.floor, 0.06), shade(S.raw));
      if (gone && i % 2 === 0) {
        const len = rnd(1.0, 0.3), [bw, bh] = S.barSize, q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd(0.55, 0.05), rnd(0.25, -0.25), 0)), x = u + w / 2, by = y - P * 0.6;
        const c = v.set(0, 0, len / 2).applyQuaternion(q).clone();
        slabs.add(x + c.x - bw / 2, by + c.y - bh / 2, -from + c.z - len / 2 - 0.05, x + c.x + bw / 2, by + c.y + bh / 2, -from + c.z + len / 2, shade(S.bar), shade(S.raw), q);
      }
    }
  }
  // ---------------- rooms: the wall at the back, cross walls that begin at the break, and what people left there
  for (let k = 0; k < n; k++) {
    const y0 = k * h + (k ? 0.001 : 0.02), y1 = (k + 1) * h - P, b = back[k], cuts = [u0];
    for (let u = u0 + rnd(4, 2.4); u < u1 - 2; u += rnd(4.5, 3)) cuts.push(u);
    cuts.push(u1);
    for (let r = 0; r < cuts.length - 1; r++) {
      const a = cuts[r], z = cuts[r + 1], hue = pick(PAPER), paper = shade(hue, 0.05), low = rnd() < 0.5 ? shade(hue, 0.02).multiplyScalar(0.72) : paper, mid = (a + z) / 2;
      rooms.add(a, y0, -b - 0.12, z, y0 + 0.95, -b, low); rooms.add(a, y0 + 0.95, -b - 0.12, z, y1, -b, paper);
      rooms.add(a, y0, -b, z, y0 + 0.12, -b + 0.03, shade('#d8d0bd', 0.04));
      if (rnd() < 0.6) { const x = rnd(z - 1.3, a + 0.4); rooms.add(x - 0.08, y0, -b, x + 0.98, y0 + 2.12, -b + 0.04, shade('#d8d0bd', 0.04)); rooms.add(x, y0, -b, x + 0.9, y0 + 2.04, -b + 0.06, rnd() < 0.5 ? col('#241d18') : shade(pick(WOOD))); }
      else rooms.add(mid - 0.5, y0 + 1.35, -b, mid + 0.4, y0 + 2, -b + 0.05, shade(pick(WOOD)), shade(pick(CLOTH)));
      // both sides of a cross wall have the paper of their room; it breaks off in courses
      for (const [x, side] of [[a, 0], [z, 1]]) for (let y = y0; y < y1; y += 0.42) {
        const top = Math.min(y1, y + 0.42), gone = Math.max(depth(x, y), depth(x, top)), from = Math.max(gone, IN) + (gone ? rnd(0.3) : 0);
        if (from < b) rooms.add(side ? x - 0.09 : x, y, -b, side ? x : x + 0.09, top, -from, y - y0 < 0.9 ? low : paper, shade(pick(S.wall)));
      }
      const free = (x, w) => Math.max(depth(x, y0), depth(x + w, y0), k ? depth(x + w / 2, y0 + 0.9) : 0) + 0.8;
      const put = (x, w, d, tall, c, c2 = c) => { if (b - d - 0.1 > free(x, w) && x > a + 0.1 && x + w < z - 0.1) { rooms.add(x, y0, -b + 0.08, x + w, y0 + tall, -b + 0.08 + d, c, c2); return true; } return false; };
      if (z - a > 2.2) {
        const kind = Math.floor(rnd(4)), x = a + 0.35;
        if (kind === 0 && put(x, 1, 1.9, 0.45, shade(pick(WOOD)))) rooms.add(x + 0.05, y0 + 0.45, -b + 0.12, x + 0.95, y0 + 0.62, -b + 1.9, shade(pick(CLOTH)));
        if (kind === 1) put(x, 1.1, 0.35, 1.9, shade(pick(WOOD)), shade(pick(WOOD)));
        if (kind === 2 && put(x, 1.7, 0.8, 0.42, shade(pick(CLOTH)))) rooms.add(x, y0 + 0.42, -b + 0.08, x + 1.7, y0 + 0.85, -b + 0.32, shade(pick(CLOTH)));
        if (kind === 3 && put(x + 0.4, 0.08, 0.08, 0.72, shade(pick(WOOD)))) rooms.add(x, y0 + 0.72, -b + 0.05, x + 1.3, y0 + 0.78, -b + 0.85, shade(pick(WOOD)));
        if (rnd() < 0.5 && Math.max(depth(mid, y1), depth(mid, y1 - 1)) + 0.4 < b - 1) { rooms.add(mid - 0.015, y1 - 0.7, -b + 0.98, mid + 0.015, y1, -b + 1.01, col('#2b2622')); rooms.add(mid - 0.16, y1 - 0.9, -b + 0.84, mid + 0.16, y1 - 0.7, -b + 1.16, shade('#d8cfae')); }
      }
    }
  }
  // ---------------- the thickness of the broken outer wall: bricks stand out where a course breaks off
  const course = style === 'brick' ? 0.2 : 0.5;
  for (let y = 0.05; y < H; y += course) {
    for (const s of [-1, 1]) { // in the hit wall itself
      let u = at; while (u > 0 && u < L && depth(u, y) > 0.05) u += s * 0.08;
      if (u > 0 && u < L) { const w = rnd(0.6, 0.2), inner = rnd(0.12); edges.add(s > 0 ? u - inner : u - w, y, -0.36, s > 0 ? u + w : u + inner, y + course - 0.015, -0.03, shade(pick(S.wall))); }
    }
    for (const [x, end] of [[0, 0], [L, 1]]) { // and in the walls at the sides, if the break runs over the corner
      const gone = Math.max(depth(x, y), depth(x, y + course)); if (gone > 0.05 && gone < D - 1) edges.add(end ? L - 0.34 : 0.03, y, -gone - rnd(0.6, 0.25), end ? L - 0.03 : 0.34, y + course - 0.015, -gone + rnd(0.05), shade(pick(S.wall)));
    }
  }
  const still = [slabs.mesh('slabs'), rooms.mesh('rooms'), edges.mesh('edges')].filter((m) => m.geometry.attributes.position.count);

  // ---------------- the heap: a ground of rubble, and loose pieces all over it
  const top = Math.min(2.8, 0.3 * H * (0.5 + 0.5 * power)), backTo = 0.6 * deep, out = 4, wide = Math.min(half * 0.95, L * 0.6);
  const heap = (x, z) => { const a = (x - at) / wide, b = z > -0.2 * deep ? (z + 0.2 * deep) / (out + 0.2 * deep) : (-0.2 * deep - z) / (backTo - 0.2 * deep), r = a * a + b * b; return r >= 1 ? 0 : top * (1 - r) ** 1.25; };
  const NX = 26, NZ = 20, hp = [], hc = [], hi = [];
  for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) {
    const x = at + (i / NX * 2 - 1) * wide, z = -backTo + (j / NZ) * (backTo + out), y = heap(x, z), c = shade(S.rubble[0], 0.1).lerp(col('#8f8577'), 0.55).multiplyScalar(rnd(0.75, 0.55));
    hp.push(x + (y ? rnd(0.12, -0.12) : 0), y ? y * rnd(1.05, 0.7) : -0.06, z); hc.push(c.r, c.g, c.b);
    if (i < NX && j < NZ) { const q = j * (NX + 1) + i; hi.push(q, q + NX + 1, q + 1, q + 1, q + NX + 1, q + NX + 2); }
  }
  const mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.Float32BufferAttribute(hp, 3)); mg.setAttribute('color', new THREE.Float32BufferAttribute(hc, 3)); mg.setIndex(hi); mg.computeVertexNormals();
  const mound = new THREE.Mesh(mg, plain); mound.name = 'mound';

  /** sizes of a piece: what it was */
  const piece = (big) => { const r = rnd(); return r < 0.5 ? [0, rnd(0.5, 0.18) * big, rnd(0.32, 0.12) * big, rnd(0.42, 0.18) * big] : r < 0.72 ? [1, rnd(1.5, 0.6) * big, rnd(0.26, 0.14), rnd(1.1, 0.5) * big] : r < 0.88 ? [2, 0.25, 0.09, 0.13] : [2, rnd(2.2, 0.9) * big, 0.12, 0.16]; };
  const all = [[], [], []];
  const lie = (flat) => new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd(flat, -flat), rnd(6.28), rnd(flat, -flat), 'YXZ'));
  for (let i = 0, N = Math.round(240 + 220 * power); i < N; i++) {
    const a = rnd(6.28), r = Math.sqrt(rnd()) * 1.06, x = at + Math.cos(a) * r * wide, z = Math.sin(a) > 0 ? -0.2 * deep + Math.sin(a) * r * (out + 0.2 * deep) : -0.2 * deep + Math.sin(a) * r * (backTo - 0.2 * deep);
    const [s, sx, sy, sz] = piece(1), y = heap(x, z);
    if (x < IN && z < 0.2 || x > L - IN && z < 0.2) continue;
    all[s].push({ heap: true, t0: 0.3 + 1.2 * r * rnd(1, 0.6), size: [sx, sy, sz], to: [x, y * rnd(1.02, 0.86) + sy * 0.3, z], q: lie(0.55) });
  }
  // ---------------- what falls: thrown towards the street, one small jump, then it lies
  for (let i = 0, N = Math.round(70 + 70 * power); i < N; i++) {
    let x = at, y = 1, d = 0;
    for (let k = 0; k < 20; k++) { x = at + rnd(1, -1) * half * 0.8; y = Math.sqrt(rnd()) * H; if (x < 0.3 || x > L - 0.3) continue; const g = depth(x, y); if (g > 0.5) { d = rnd(g * 0.9, 0.1); break; } }
    const [s, sx, sy, sz] = piece(1.25), vx = rnd(1.4, -1.4) + (x - at) * 0.12, vy = rnd(1.6, -0.6), vz = rnd(3.2, 0.4);
    let fall = 1, land = 0, lx = x, lz = -d;
    for (let k = 0; k < 4; k++) { land = heap(lx, lz) + sy * 0.45; fall = (vy + Math.sqrt(Math.max(0, vy * vy + 2 * G * (y - land)))) / G; lx = x + vx * fall; lz = Math.min(6.5, -d + vz * fall); }
    if (y < land) y = land;
    const up = rnd(1.7, 0.5), hop = (2 * up) / G, ex = lx + vx * hop * 0.5, ez = Math.min(7.5, lz + vz * hop * 0.5);
    all[s].push({ t0: 0.02 + 0.3 * (y / H) * rnd(1, 0.3), size: [sx, sy, sz], from: [x, y, -d], v: [vx, vy, (lz + d) / Math.max(0.05, fall)], fall, land, mid: [lx, lz], up, hop, to: [ex, heap(ex, ez) + sy * 0.4, ez], q: lie(0.25), axis: new THREE.Vector3(rnd(1, -1), rnd(0.6, -0.6), rnd(1, -1)).normalize(), rate: rnd(7, 2) });
  }
  const moving = all.map((list, s) => {
    const m = new THREE.InstancedMesh(SHAPES[s], loose, list.length); m.name = `pieces${s}`; m.frustumCulled = false;
    list.forEach((o, i) => m.setColorAt(i, shade(s === 2 ? (o.size[0] < 0.3 ? pick(S.wall) : S.bar) : pick(S.rubble), 0.2)));
    m.userData.list = list; return m;
  }).filter((m) => m.count);

  group.add(...still, mound, ...moving);
  group.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
  const ease = (x) => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k); };
  let shown = -1;
  function pose(t) {
    const now = Math.min(Math.max(0, t), 6); // everything lies by then
    if (now === shown) return;
    shown = now;
    mound.scale.y = Math.max(0.001, ease((now - 0.3) / 1.4)); mound.visible = now > 0.3;
    for (const m of moving) {
      const list = m.userData.list;
      for (let i = 0; i < list.length; i++) {
        const o = list[i], s = now - o.t0;
        size.fromArray(o.size); rot.copy(o.q);
        if (o.heap) { pos.fromArray(o.to); const k = ease(s / 0.25); size.multiplyScalar(Math.max(1e-4, k)); pos.y *= k; }
        else {
          const a = Math.max(0, s);
          if (a < o.fall) pos.set(o.from[0] + o.v[0] * a, o.from[1] + o.v[1] * a - G * a * a / 2, o.from[2] + o.v[2] * a);
          else { const b = Math.min(o.hop, a - o.fall), k = b / o.hop; pos.set(o.mid[0] + (o.to[0] - o.mid[0]) * k, o.land + (o.to[1] - o.land) * k + Math.max(0, o.up * b - G * b * b / 2), o.mid[1] + (o.to[2] - o.mid[1]) * k); }
          const left = Math.max(0, o.fall + o.hop - a); if (left) rot.premultiply(turn.setFromAxisAngle(o.axis, o.rate * left));
        }
        m.setMatrixAt(i, m4.compose(pos, rot, size));
      }
      m.instanceMatrix.needsUpdate = true;
    }
  }
  pose(0);
  return { group, pose };
}
