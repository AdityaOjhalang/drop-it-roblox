// Harbour House: an empty 1960s office block. Concrete frame, 5 x 3 bays, 6 storeys, a stair and lift core off centre.
// Returns parts (see geo.js) tagged with the member they belong to, and the members with their boxes.
import * as THREE from 'three';
import { box, bar, raw, seeded } from './geo.js';

export const DEFAULT_SPEC = { baysX: 5, baysZ: 3, bay: 6, ground: 4.2, storey: 3.4, floors: 6, core: { i: 1, j: 0 } };

export function harbourHouse(spec = DEFAULT_SPEC) {
  const { baysX: NX, baysZ: NZ, bay: B, ground, storey, floors: F, core } = spec;
  const r = seeded(1964);
  const W = NX * B, D = NZ * B, x0 = -W / 2, z0 = -D / 2;
  const xs = Array.from({ length: NX + 1 }, (_, i) => x0 + i * B);
  const zs = Array.from({ length: NZ + 1 }, (_, j) => z0 + j * B);
  const hs = Array.from({ length: F }, (_, f) => (f ? storey : ground));
  const ys = hs.reduce((a, h) => [...a, a[a.length - 1] + h], [0]);
  const top = ys[F];
  const C = 0.55, SL = 0.24, BD = 0.48, BW = 0.34, OUT = 0.3;

  const parts = [], members = new Map(), windows = [], labels = [];
  let id = null, f = 0;
  const add = (p) => { parts.push({ ...p, id: p.id ?? id, f: p.f ?? f, g: 'house' }); return p; };
  const member = (mid, type, lo, hi) => { members.set(mid, { id: mid, type, floor: f, lo, hi }); id = mid; return mid; };
  const shade = (k = 0.08) => { const c = 1 - r(k); return new THREE.Color(c, c, c).getHex(); };
  const coreX = [xs[core.i], xs[core.i] + B], coreZ = [zs[core.j], zs[core.j] + B];
  const inCore = (i, j) => i === core.i && j === core.j;

  // facade coordinates: u along the wall, d inwards from the outer face
  const SIDES = { S: { n: NX, axis: 'x', at: D / 2 + OUT, s: -1 }, N: { n: NX, axis: 'x', at: -D / 2 - OUT, s: 1 }, E: { n: NZ, axis: 'z', at: W / 2 + OUT, s: -1 }, W: { n: NZ, axis: 'z', at: -W / 2 - OUT, s: 1 } };
  const fbox = (side, u0, u1, y0, y1, d0, d1, m, extra) => {
    const S = SIDES[side], a = S.at + S.s * d0, b = S.at + S.s * d1;
    return add(S.axis === 'x' ? box(u0, y0, a, u1, y1, b, m, extra) : box(a, y0, u0, b, y1, u1, m, extra));
  };
  const fpoint = (side, u, y, d) => { const S = SIDES[side], a = S.at + S.s * d; return S.axis === 'x' ? new THREE.Vector3(u, y, a) : new THREE.Vector3(a, y, u); };

  /** a steel window filling u0..u1, y0..y1, with cols x 2 panes */
  function window_(side, u0, u1, y0, y1, cols, state = 1) {
    const t = 0.055, d0 = 0.2, d1 = 0.27;
    windows.push({ side, u0, u1, y0, y1, f, id, at: fpoint(side, (u0 + u1) / 2, (y0 + y1) / 2, 0.25), open: state });
    // reveal: a light concrete sill and jambs
    fbox(side, u0 - 0.06, u1 + 0.06, y0 - 0.09, y0, 0.02, 0.34, 'frame', { t: shade(0.1) });
    fbox(side, u0, u1, y0, y0 + t, d0, d1, 'paint'); fbox(side, u0, u1, y1 - t, y1, d0, d1, 'paint');
    const cw = (u1 - u0) / cols, ty = y1 - (y1 - y0) * 0.3;
    fbox(side, u0, u1, ty, ty + t * 0.8, d0, d1, 'paint');
    for (let k = 0; k <= cols; k++) {
      const u = u0 + k * cw;
      fbox(side, Math.max(u0, u - t / 2), Math.min(u1, u + t / 2), y0, y1, d0 - 0.01, d1 - 0.01, 'paint');
    }
    for (let k = 0; k < cols; k++) {
      for (const [a, b] of [[y0 + t, ty], [ty + t * 0.8, y1 - t]]) {
        const u = u0 + k * cw + t / 2, v = u0 + (k + 1) * cw - t / 2, roll = r();
        if (roll < 0.07) { shards(side, u, v, a, b); continue; }
        if (roll < 0.1) { fbox(side, u - 0.02, v + 0.02, a, b, 0.17, 0.2, 'wood', { t: shade(0.3) }); continue; }
        fbox(side, u, v, a, b, 0.235, 0.245, 'glass', { t: shade(0.35), glass: true });
      }
    }
  }
  /** what is left of a broken pane: jagged triangles along its edges */
  function shards(side, u0, u1, y0, y1) {
    const pts = [];
    for (let k = 0; k < 6; k++) {
      const edge = (r() * 4) | 0, a = r(0.9, 0.05), len = r(0.4, 0.1), deep = r(0.35, 0.05);
      const w = u1 - u0, h = y1 - y0;
      const tri = edge < 2
        ? [[a * w, edge ? h : 0], [Math.min(w, a * w + len * w), edge ? h : 0], [a * w + len * w * r(), edge ? h - deep * h : deep * h]]
        : [[edge === 3 ? w : 0, a * h], [edge === 3 ? w : 0, Math.min(h, a * h + len * h)], [edge === 3 ? w - deep * w : deep * w, a * h + len * h * r()]];
      for (const [du, dv] of tri) pts.push(fpoint(side, u0 + du, y0 + dv, 0.24));
    }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    geo.computeVertexNormals();
    const nn = geo.attributes.normal.array, nin = fpoint(side, 0, 0, 1).sub(fpoint(side, 0, 0, 0));
    for (let i = 0; i < nn.length; i += 3) { nn[i] = -nin.x; nn[i + 1] = 0; nn[i + 2] = -nin.z; }
    // both sides
    const back = [];
    for (let i = 0; i < pts.length; i += 3) back.push(pts[i], pts[i + 2], pts[i + 1]);
    const geo2 = new THREE.BufferGeometry().setFromPoints(back);
    geo2.computeVertexNormals();
    add(raw(geo, 'glass', { glass: true })); add(raw(geo2, 'glass', { glass: true }));
  }

  // ---------------- frame
  for (f = 0; f < F; f++) {
    const y = ys[f], h = hs[f];
    for (let i = 0; i <= NX; i++) {
      for (let j = 0; j <= NZ; j++) {
        member(`col:${i}:${j}:${f}`, 'column', [xs[i] - C / 2, y, zs[j] - C / 2], [xs[i] + C / 2, y + h, zs[j] + C / 2]);
        const edge = i === 0 || i === NX || j === 0 || j === NZ;
        add(box(xs[i] - C / 2, y, zs[j] - C / 2, xs[i] + C / 2, y + h - SL, zs[j] + C / 2, edge ? 'frame' : 'column', { t: shade(0.1), st: 'column' }));
        // the survey's grid mark, sprayed on the column
        const name = 'ABCDEF'[i] + (j + 1);
        for (const [dx, dz, ry] of [[0, 1, 0], [1, 0, Math.PI / 2], [0, -1, Math.PI], [-1, 0, -Math.PI / 2]]) {
          if ((dx === 1 && i === NX) || (dx === -1 && i === 0) || (dz === 1 && j === NZ) || (dz === -1 && j === 0)) continue;
          labels.push({ id, f, name, pos: [xs[i] + dx * (C / 2 + 0.006), y + 1.55, zs[j] + dz * (C / 2 + 0.006)], ry });
        }
      }
    }
    // beams under the slab of this storey
    const by = y + h - SL - BD, ty = y + h - SL;
    for (let j = 0; j <= NZ; j++) {
      for (let i = 0; i < NX; i++) {
        const edge = j === 0 || j === NZ, z = zs[j] + (j === 0 ? -0.08 : j === NZ ? 0.08 : 0);
        member(`beam:x:${i}:${j}:${f}`, 'beam', [xs[i], by, z - BW / 2], [xs[i + 1], ty, z + BW / 2]);
        add(box(xs[i] + C / 2, by, z - BW / 2, xs[i + 1] - C / 2, ty, z + BW / 2, edge ? 'frame' : 'ceiling', { t: shade(0.08), st: 'beam' }));
      }
    }
    for (let i = 0; i <= NX; i++) {
      for (let j = 0; j < NZ; j++) {
        const edge = i === 0 || i === NX, x = xs[i] + (i === 0 ? -0.08 : i === NX ? 0.08 : 0);
        member(`beam:z:${i}:${j}:${f}`, 'beam', [x - BW / 2, by, zs[j]], [x + BW / 2, ty, zs[j + 1]]);
        add(box(x - BW / 2, by, zs[j] + C / 2, x + BW / 2, ty, zs[j + 1] - C / 2, edge ? 'frame' : 'ceiling', { t: shade(0.08), st: 'beam' }));
      }
    }
    // slab on top of this storey, one per bay; the stair core keeps its opening
    for (let i = 0; i < NX; i++) {
      for (let j = 0; j < NZ; j++) {
        member(`slab:${i}:${j}:${f}`, 'slab', [xs[i], ty, zs[j]], [xs[i + 1], y + h, zs[j + 1]]);
        const ax = xs[i] - (i === 0 ? 0.29 : 0), bx = xs[i + 1] + (i === NX - 1 ? 0.29 : 0);
        const az = zs[j] - (j === 0 ? 0.29 : 0), bz = zs[j + 1] + (j === NZ - 1 ? 0.29 : 0);
        const tint = shade(0.1);
        const piece = (a, b, c, d) => add(box(a, ty, c, b, y + h, d, 'ceiling', { t: tint, st: 'slab' }));
        if (inCore(i, j) && f < F - 1) { piece(ax, bx, az, az + 1.0); piece(ax, bx, bz - 1.5, bz); piece(ax, ax + 0.4, az + 1, bz - 1.5); piece(bx - 2.3, bx, az + 1, bz - 1.5); }
        else piece(ax, bx, az, bz);
        // outer slab edge shows as a painted concrete band
        if (j === NZ - 1) add(box(ax, ty, bz - 0.04, bx, y + h + 0.02, bz + 0.05, 'frame', { st: 'slab' }));
        if (j === 0) add(box(ax, ty, az - 0.05, bx, y + h + 0.02, az + 0.04, 'frame', { st: 'slab' }));
        if (i === NX - 1) add(box(bx - 0.04, ty, az, bx + 0.05, y + h + 0.02, bz, 'frame', { st: 'slab' }));
        if (i === 0) add(box(ax - 0.05, ty, az, ax + 0.04, y + h + 0.02, bz, 'frame', { st: 'slab' }));
      }
    }
  }

  // ---------------- walls of the facade
  for (f = 0; f < F; f++) {
    const y = ys[f], h = hs[f], head = y + h - SL - BD;
    for (const side of ['S', 'N', 'E', 'W']) {
      const S = SIDES[side], lines = S.axis === 'x' ? xs : zs;
      for (let i = 0; i < S.n; i++) {
        const a = lines[i] + C / 2, b = lines[i + 1] - C / 2, mid = (a + b) / 2;
        const lo = fpoint(side, a, y, 0.1), hi = fpoint(side, b, head, 0.4);
        member(`wall:${side}:${i}:${f}`, 'wall', lo.clone().min(hi).toArray(), lo.clone().max(hi).toArray());
        const brick = (u0, u1, v0, v1) => fbox(side, u0, u1, v0, v1, 0.14, 0.36, 'brick', { t: shade(0.14) });
        const inner = (u0, u1, v0, v1) => fbox(side, u0, u1, v0, v1, 0.36, 0.4, 'partition');
        const both = (u0, u1, v0, v1) => { brick(u0, u1, v0, v1); inner(u0, u1, v0, v1); };
        if (f === 0 && side === 'S') {
          if (i === 2) { // entrance
            both(a, a + 1.0, y, head); both(b - 1.0, b, y, head); both(a + 1, b - 1, y + 2.9, head);
            window_(side, a + 1.0, mid, y + 0.05, y + 2.85, 2); window_(side, mid, b - 1.0, y + 0.05, y + 2.85, 2);
            fbox(side, a + 0.4, b - 0.4, y + 3.0, y + 3.14, -1.5, 0.2, 'frame');
            fbox(side, mid - 1.6, mid + 1.6, y + 3.16, y + 3.56, -0.02, 0.02, 'houseSign', { fit: 'u' });
            for (const u of [a + 0.6, b - 0.6]) add(bar(fpoint(side, u, y + 3.1, -1.35).toArray(), fpoint(side, u, y + 3.75, 0.1).toArray(), 0.025, 'steel'));
          } else {
            both(a, b, y, y + 0.55); window_(side, a, b, y + 0.6, head, 4);
          }
        } else if (side === 'E' || side === 'W') {
          // gable ends: mostly brick with two small windows
          const sill = y + 1.1, lintel = y + (f ? 2.5 : 3.0);
          both(a, b, y, sill - 0.09); both(a, b, lintel + 0.14, head);
          const w1 = a + 0.75, w2 = b - 0.75;
          both(a, w1, sill - 0.09, lintel + 0.14); both(w1 + 1.3, w2 - 1.3, sill - 0.09, lintel + 0.14); both(w2, b, sill - 0.09, lintel + 0.14);
          for (const u of [w1, w2 - 1.3]) { fbox(side, u - 0.1, u + 1.4, lintel, lintel + 0.14, 0.08, 0.36, 'frame'); window_(side, u, u + 1.3, sill, lintel, 2); }
        } else {
          const sill = y + (f ? 1.0 : 1.5);
          both(a, b, y, sill - 0.09);
          window_(side, a, b, sill, head, f ? 4 : 3);
        }
      }
    }
  }

  // ---------------- stair and lift core
  const [cx0, cx1] = coreX, [cz0, cz1] = coreZ, T = 0.24;
  for (f = 0; f < F; f++) {
    const y = ys[f], h = hs[f], yt = y + h - SL;
    const wall = (name, a, b, c, d) => {
      member(`core:${name}:${f}`, 'core', [a, y, c], [b, yt, d]);
      add(box(a, y, c, b, yt, d, 'column', { t: shade(0.08), st: 'core' }));
    };
    wall('W', cx0 + 0.02, cx0 + T, cz0 + C / 2, cz1 - C / 2);
    wall('E', cx1 - T, cx1 - 0.02, cz0 + C / 2, cz1 - C / 2);
    wall('N', cx0 + C / 2, cx1 - C / 2, cz0 + 0.41, cz0 + 0.65);
    // front wall with the stair door and the lift doors
    member(`core:S:${f}`, 'core', [cx0, y, cz1 - T], [cx1, yt, cz1]);
    for (const [a, b] of [[cx0 + C / 2, cx0 + 0.9], [cx0 + 2.0, cx0 + 3.6], [cx0 + 5.1, cx1 - C / 2]]) add(box(a, y, cz1 - T, b, yt, cz1 - 0.02, 'column', { t: shade(0.08), st: 'core' }));
    add(box(cx0 + 0.9, y + 2.15, cz1 - T, cx0 + 2.0, yt, cz1 - 0.02, 'column', { st: 'core' }));
    add(box(cx0 + 3.6, y + 2.2, cz1 - T, cx0 + 5.1, yt, cz1 - 0.02, 'column', { st: 'core' }));
    add(box(cx0 + 3.66, y, cz1 - 0.14, cx0 + 4.33, y + 2.18, cz1 - 0.1, 'galv', { t: 0x9a9c99 }));
    add(box(cx0 + 4.37, y, cz1 - 0.14, cx0 + 5.04, y + 2.18, cz1 - 0.1, 'galv', { t: 0x9a9c99 }));
    add(box(cx0 + 0.93, y, cz1 - 0.55, cx0 + 0.98, y + 2.1, cz1 - 0.23, 'wood', { t: 0x8d6a50 }));
    // two flights with a half landing
    if (f < F - 1) {
      const n = 10, rise = h / 2 / n, run = 0.28, z1 = cz1 - 1.5;
      for (let k = 0; k < n; k++) {
        add(box(cx0 + 0.45, y + k * rise, z1 - (k + 1) * run, cx0 + 1.65, y + (k + 1) * rise, z1 - k * run, 'screed', { id: `core:W:${f}` }));
        add(box(cx0 + 1.8, y + h / 2 + k * rise, z1 - n * run + k * run, cx0 + 3.0, y + h / 2 + (k + 1) * rise, z1 - n * run + (k + 1) * run, 'screed', { id: `core:W:${f}` }));
      }
      add(box(cx0 + 0.4, y + h / 2 - 0.2, cz0 + 0.65, cx0 + 3.1, y + h / 2, z1 - n * run, 'screed', { id: `core:W:${f}` }));
      for (const x of [cx0 + 1.68, cx0 + 1.77]) add(bar([x, y + 0.95, z1], [x, y + h / 2 + 0.95, z1 - n * run], 0.025, 'paint', { id: `core:W:${f}` }));
    }
  }

  interior();
  roof();

  // ---------------- inside: what is left after the soft strip
  function interior() {
    const desk = (x, y, z, ry, tipped) => {
      const t = shade(0.25), c = Math.cos(ry), s = Math.sin(ry);
      const at = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c];
      const put = (lx, ly, lz, sx, sy, sz, m) => { const [px, pz] = at(lx, lz); add({ k: 'box', c: [px, y + ly, pz], s: [sx, sy, sz], ry, m, t }); };
      if (tipped) { put(0, 0.4, 0, 1.5, 0.8, 0.05, 'wood'); put(-0.7, 0.4, 0.38, 0.05, 0.05, 0.7, 'steel'); put(0.7, 0.4, 0.38, 0.05, 0.05, 0.7, 'steel'); return; }
      put(0, 0.75, 0, 1.5, 0.045, 0.75, 'wood');
      for (const lx of [-0.7, 0.7]) for (const lz of [-0.32, 0.32]) put(lx, 0.37, lz, 0.045, 0.73, 0.045, 'steel');
      put(0.45, 0.48, 0, 0.45, 0.46, 0.66, 'wood');
      put(0.45, 0.55, 0.34, 0.2, 0.025, 0.025, 'galv');
    };
    const chair = (x, y, z, ry, tipped) => {
      const m = 'cloth', t = r() < 0.5 ? 0x4d5a63 : 0x6b4a3a, c = Math.cos(ry), s = Math.sin(ry);
      if (tipped) { add({ k: 'box', c: [x, y + 0.24, z], s: [0.45, 0.45, 0.07], ry, rz: 0.2, m, t }); add({ k: 'box', c: [x + s * 0.25, y + 0.05, z + c * 0.25], s: [0.45, 0.07, 0.45], ry, m, t }); return; }
      add({ k: 'box', c: [x, y + 0.46, z], s: [0.45, 0.07, 0.45], ry, m, t });
      add({ k: 'box', c: [x - s * 0.21, y + 0.76, z - c * 0.21], s: [0.42, 0.34, 0.05], ry, m, t });
      add(bar([x, y + 0.05, z], [x, y + 0.45, z], 0.03, 'galv'));
      add(box(x - 0.24, y + 0.02, z - 0.025, x + 0.24, y + 0.06, z + 0.025, 'dark')); add(box(x - 0.025, y + 0.02, z - 0.24, x + 0.025, y + 0.06, z + 0.24, 'dark'));
    };
    const rubble = (x, y, z, rad, n, m) => {
      for (let k = 0; k < n; k++) {
        const a = r(7), d = Math.sqrt(r()) * rad, s = r(0.28, 0.05) * (1.3 - d / rad * 0.7);
        add({ k: 'box', c: [x + Math.cos(a) * d, y + s * 0.3 + (1 - d / rad) * r(0.2), z + Math.sin(a) * d], s: [s * r(2, 0.8), s * r(0.8, 0.4), s], ry: r(7), rx: r(0.6, -0.6), rz: r(0.6, -0.6), m, d: k % 2, t: shade(0.3) });
      }
    };

    for (f = 0; f < F; f++) {
      const y = ys[f], h = hs[f], yt = y + h - SL, fy = f ? 0.035 : 0.06;
      id = null;
      // floor finish: boards and bare screed where they were lifted
      for (let i = 0; i < NX; i++) {
        for (let j = 0; j < NZ; j++) {
          if (inCore(i, j)) continue;
          const bare = r() < 0.35;
          for (let k = 0; k < 2; k++) add(box(xs[i] + k * 3, y, zs[j], xs[i] + k * 3 + 3, y + fy - r(0.006), zs[j + 1], bare || (k && r() < 0.2) ? 'screed' : 'floor', { id: `slab:${i}:${j}:${Math.max(0, f - 1)}`, t: shade(0.18), skip: [3] }));
        }
      }
      // corridor partitions and cross walls
      const door = 1.0, dh = 2.15;
      const wallRun = (axis, fixed, a, b, openAt) => {
        const state = r();
        if (f === 0 || state < 0.24) { if (state < 0.24 && f) rubble(axis === 'x' ? (a + b) / 2 : fixed, y + fy, axis === 'x' ? fixed : (a + b) / 2, 1.3, 16, 'partition'); return; }
        const put = (u0, u1, v0, v1, th, m, extra) => add(axis === 'x' ? box(u0, v0, fixed - th / 2, u1, v1, fixed + th / 2, m, extra) : box(fixed - th / 2, v0, u0, fixed + th / 2, v1, u1, m, extra));
        const studs = state < 0.45;
        const spans = openAt === null ? [[a, b]] : [[a, openAt], [openAt + door, b]];
        for (const [u0, u1] of spans) {
          if (studs) {
            for (let u = u0; u <= u1; u += 0.6) put(u, u + 0.05, y, yt, 0.07, 'wood');
            put(u0, u1, y + 1.25, y + 1.31, 0.07, 'wood');
            if (r() < 0.6) { const w = r((u1 - u0) * 0.6, 0.5); put(u0, u0 + w, y, y + r(1.4, 0.5), 0.1, 'partition'); put(u0, u0 + w * 0.6, yt - r(0.7, 0.2), yt, 0.1, 'partition'); }
          } else put(u0, u1, y, yt, 0.1, 'partition', { t: shade(0.1) });
        }
        if (openAt !== null) {
          if (!studs) put(openAt, openAt + door, y + dh, yt, 0.1, 'partition');
          put(openAt - 0.05, openAt, y, y + dh, 0.14, 'wood'); put(openAt + door, openAt + door + 0.05, y, y + dh, 0.14, 'wood'); put(openAt - 0.05, openAt + door + 0.05, y + dh, y + dh + 0.05, 0.14, 'wood');
          if (r() < 0.3) add(axis === 'x' ? box(openAt, y, fixed + 0.07, openAt + 0.05, y + 2.1, fixed + 0.97, 'wood') : box(fixed + 0.07, y, openAt, fixed + 0.97, y + 2.1, openAt + 0.05, 'wood'));
        }
      };
      for (let i = 0; i < NX; i++) {
        for (const z of [-1.25, 1.25]) {
          if (inCore(i, core.j) && z < coreZ[1]) continue;
          wallRun('x', z, xs[i] + C / 2, xs[i + 1] - C / 2, xs[i] + r(3.6, 1.2));
        }
      }
      for (let i = 1; i < NX; i++) {
        wallRun('z', xs[i], 1.25, zs[NZ] - C / 2, null);
        if (!(i === core.i || i === core.i + 1)) wallRun('z', xs[i], zs[0] + C / 2, -1.25, null);
      }

      // furniture left behind, paper, dirt
      for (let i = 0; i < NX; i++) {
        for (const [za, zb] of [[1.6, zs[NZ] - 1], [zs[0] + 1, -1.6]]) {
          if (inCore(i, core.j) && zb < 0) continue;
          const px = xs[i] + r(4.4, 1.6), pz = za + r(zb - za);
          const roll = r();
          if (roll < 0.62) { const ry = r(7), tip = r() < 0.2; desk(px, y + fy, pz, ry, tip); if (r() < 0.6) chair(px + Math.sin(ry) * 0.9, y + fy, pz + Math.cos(ry) * 0.9, ry + 3.14 + r(1, -0.5), r() < 0.25); }
          else if (roll < 0.74) { add({ k: 'box', c: [px, y + fy + 0.65, pz], s: [0.46, 1.3, 0.62], ry: r(7), m: 'paintflat', t: 0x6d766b }); }
          else if (roll < 0.84) chair(px, y + fy, pz, r(7), true);
          if (r() < 0.55) rubble(xs[i] + r(5, 1), y + fy, za + r(zb - za), r(1.1, 0.5), 14, r() < 0.5 ? 'brick' : 'partition');
          const sheets = r() < 0.6 ? 14 : 4, ax = xs[i] + r(4.5, 1.5), az = za + r(zb - za);
          for (let k = 0; k < sheets; k++) add({ k: 'box', c: [ax + r(1.4, -1.4), y + fy + 0.004 + k * 0.0004, az + r(1.2, -1.2)], s: [0.21, 0.003, 0.3], ry: r(7), d: k % 3 ? 1 : 0, m: 'cloth', t: r() < 0.8 ? 0xe9e4d4 : 0xc9b98e });
        }
      }
      // radiators under the long windows
      if (f) {
        for (let i = 0; i < NX; i++) {
          for (const s of [1, -1]) {
            if (s < 0 && inCore(i, core.j)) continue;
            const z = s * (D / 2 - 0.2), a = xs[i] + 1.6 + r(0.8);
            for (let k = 0; k < 16; k++) add(box(a + k * 0.11, y + 0.2, z - 0.06, a + k * 0.11 + 0.08, y + 0.82, z + 0.06, 'enamel', { d: k % 2, id: `wall:${s > 0 ? 'S' : 'N'}:${i}:${f}` }));
            add(bar([a - 0.3, y + 0.25, z], [a, y + 0.25, z], 0.02, 'rust'));
            add(bar([a - 0.3, y, z], [a - 0.3, y + 0.25, z], 0.02, 'rust'));
          }
        }
      }
      // pipes and cable trays under the ceiling, lights hanging
      const pipeY = yt - 0.62;
      for (let i = 0; i < NX; i++) {
        const a = xs[i], b = xs[i + 1], mid = `beam:x:${i}:${2}:${f}`;
        add(bar([a, pipeY, 0.75], [b, pipeY, 0.75], 0.07, i % 2 ? 'rust' : 'galv', { id: mid }));
        add(bar([a, pipeY, 0.5], [b, pipeY, 0.5], 0.045, 'rust', { id: mid }));
        for (const x of [a + 1.5, a + 4.5]) { add(bar([x, pipeY, 0.75], [x, yt, 0.75], 0.012, 'steel', { id: mid })); add(box(x - 0.03, pipeY - 0.09, 0.66, x + 0.03, pipeY + 0.09, 0.84, 'steel', { id: mid })); }
        for (const z of [-0.72, -0.34]) add(box(a, pipeY + 0.02, z - 0.015, b, pipeY + 0.09, z + 0.015, 'galv', { id: mid }));
        for (let x = a + 0.15; x < b; x += 0.3) add(box(x, pipeY + 0.02, -0.72, x + 0.04, pipeY + 0.04, -0.34, 'galv', { id: mid, d: 1 }));
        add(bar([a, pipeY + 0.07, -0.62], [b, pipeY + 0.07, -0.62], 0.022, 'dark', { id: mid }));
        add(bar([a, pipeY + 0.06, -0.48], [b, pipeY + 0.06, -0.48], 0.018, 'dark', { id: mid }));
        for (const z of [4.6, -5.6]) {
          if (z < 0 && inCore(i, core.j)) continue;
          if (r() < 0.45) continue;
          const x = a + 3 + r(1, -1), drop = r() < 0.3;
          add({ k: 'box', c: [x, drop ? yt - 0.55 : yt - 0.07, z], s: [1.25, 0.09, 0.22], rz: drop ? 0.7 : 0, m: 'enamel', t: 0xcfccbf });
          if (drop) add(bar([x + 0.45, yt - 0.18, z], [x + 0.45, yt, z], 0.008, 'dark'));
        }
      }
      // a riser pipe by a column
      add(bar([xs[2] + 0.42, y, 1.0], [xs[2] + 0.42, y + h, 1.0], 0.08, 'rust'));
      add(bar([xs[4] - 0.42, y, -1.0], [xs[4] - 0.42, y + h, -1.0], 0.06, 'galv'));
    }
  }

  // ---------------- roof
  function roof() {
    f = F - 1; id = null;
    add(box(x0 - 0.2, top, z0 - 0.2, -x0 + 0.2, top + 0.05, -z0 + 0.2, 'roof', { id: `slab:2:1:${f}`, skip: [3] }));
    for (const side of ['S', 'N', 'E', 'W']) {
      const S = SIDES[side], lines = S.axis === 'x' ? xs : zs;
      for (let i = 0; i < S.n; i++) {
        const a = lines[i] - (i === 0 ? OUT : 0), b = lines[i + 1] + (i === S.n - 1 ? OUT : 0);
        const mid = `wall:${side}:${i}:${f}`, t = shade(0.1);
        fbox(side, a, b, top, top + 0.85, 0.05, 0.32, 'render', { id: mid, t });
        fbox(side, a, b, top + 0.85, top + 0.97, -0.02, 0.4, 'frame', { id: mid });
      }
    }
    const lid = `core:N:${f}`;
    add(box(cx0 + 0.2, top, coreZ[0] + 0.4, cx1 - 0.2, top + 2.7, coreZ[1] - 0.1, 'render', { id: lid }));
    add(box(cx0, top + 2.7, coreZ[0] + 0.2, cx1, top + 2.9, coreZ[1] + 0.1, 'frame', { id: lid }));
    add(box(cx0 + 1, top, coreZ[1] - 0.12, cx0 + 2, top + 2.0, coreZ[1] - 0.06, 'paint', { id: lid }));
    // water tank on a steel stand
    const tx = xs[3] + 3, tz = zs[1] - 1;
    for (const [dx, dz] of [[-1.3, -1.1], [1.3, -1.1], [-1.3, 1.1], [1.3, 1.1]]) add(box(tx + dx - 0.07, top, tz + dz - 0.07, tx + dx + 0.07, top + 1.3, tz + dz + 0.07, 'rust', { id: `slab:3:0:${f}` }));
    add(box(tx - 1.6, top + 1.3, tz - 1.35, tx + 1.6, top + 2.9, tz + 1.35, 'steel', { id: `slab:3:0:${f}`, t: 0xb7b2a6 }));
    for (const hy of [1.75, 2.45]) add(box(tx - 1.63, top + hy, tz - 1.38, tx + 1.63, top + hy + 0.07, tz + 1.38, 'rust', { id: `slab:3:0:${f}` }));
    for (let k = 0; k < 9; k++) {
      const vx = x0 + 3 + r(W - 6), vz = 1 + r(D / 2 - 2.5);
      const vid = `slab:${Math.floor((vx - x0) / B)}:2:${f}`;
      add(bar([vx, top, vz], [vx, top + r(0.8, 0.4), vz], 0.14, 'galv', { id: vid }));
      add(bar([vx, top + 0.8, vz], [vx, top + 0.92, vz], 0.24, 'galv', { id: vid }));
    }
    add(bar([x0 + 4, top, z0 + 5], [x0 + 4, top + 3.6, z0 + 5], 0.03, 'steel', { id: `slab:0:0:${f}` }));
    add(box(x0 + 3.4, top + 3.0, z0 + 4.98, x0 + 4.6, top + 3.03, z0 + 5.02, 'steel', { id: `slab:0:0:${f}` }));
    // drain pipes down the facade
    for (const x of [xs[1] + 0.42, xs[4] - 0.42]) {
      for (f = 0; f < F; f++) add(bar([x, ys[f], D / 2 + 0.36], [x, ys[f + 1], D / 2 + 0.36], 0.065, 'dark', { id: null }));
    }
  }

  return { spec, parts, members, windows, labels, levels: ys, size: { w: W, d: D, h: top }, xs, zs };
}
