// The demolition site around Harbour House: street, car park, neighbours, fence, machines, trees and the town behind.
import * as THREE from 'three';
import { ConvexGeometry } from 'three/examples/jsm/geometries/ConvexGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { box, bar, raw, merge, seeded } from './geo.js';
import { canvasTexture } from './materials.js';

export function buildSite(M, { detail = 1, building = null, goal = 'footprint' } = {}) {
  const isHarbour = !building || building.id === 'harbour-house';
  const r = seeded(7), parts = [];
  const add = (p, into = parts) => { into.push(p); return p; };
  const group = new THREE.Group();
  const shade = (k = 0.1) => { const c = 1 - r(k); return new THREE.Color(c, c, c).getHex(); };
  const slab = (x0, z0, x1, z1, y, m, extra, into = parts) => add(box(x0, y - 0.3, z0, x1, y, z1, m, { skip: [3], ...extra }), into);
  /** a solid from corner points */
  const hull = (pts, m, t, into = parts) => {
    const g = new ConvexGeometry(pts.map((p) => new THREE.Vector3(...p)));
    const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) {
      const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
      uv[i * 2] = ax > ay && ax > az ? p.getZ(i) : p.getX(i);
      uv[i * 2 + 1] = ay > ax && ay > az ? p.getZ(i) : p.getY(i);
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    add(raw(g, m, { t }), into);
  };
  const mergeGroup = (list) => {
    const g = new THREE.Group(), byMat = new Map();
    for (const p of list) (byMat.get(p.m) ?? byMat.set(p.m, []).get(p.m)).push(p);
    for (const [name, arr] of byMat) {
      for (const p of arr) if (p.fit) p.fitUV = true;
      const geo = merge(arr, undefined, detail < 1);
      if (arr[0].fit || name === 'stained') fitUVs(geo, arr);
      const mesh = new THREE.Mesh(geo, M[name]);
      mesh.castShadow = name !== 'glass' && name !== 'line' && name !== 'earth';
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      g.add(mesh);
    }
    return g;
  };
  const fence = (ax, az, bx, bz, into = parts) => {
    const len = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(len / 3)), ry = Math.atan2(-(bz - az), bx - ax);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t, w = len / n - 0.12;
      add({ k: 'box', c: [x, 1.15, z], s: [w, 1.8, 0.004], ry, m: 'mesh', skip: [0, 1, 2, 3] }, into);
      for (const y of [0.25, 2.05]) add({ k: 'box', c: [x, y, z], s: [w, 0.045, 0.045], ry, m: 'galv' }, into);
      for (const s of [-1, 1]) {
        const px = x + Math.cos(ry) * s * w / 2, pz = z - Math.sin(ry) * s * w / 2;
        add(bar([px, 0, pz], [px, 2.1, pz], 0.028, 'galv'), into);
        add({ k: 'box', c: [px, 0.07, pz], s: [0.2, 0.14, 0.7], ry, m: 'paving', t: 0x8b867d }, into);
      }
      if (i % 5 === 2) add({ k: 'box', c: [x - Math.sin(ry) * 0.04, 1.25, z - Math.cos(ry) * -0.04], s: [2.2, 0.55, 0.02], ry, m: 'siteSign', fit: 'u' }, into);
    }
  };
  const win = (x, y, z, w, h, face, frame = 'enamel', into = parts) => {
    // face: 'z' (+z), 'z-' (-z), 'x' (+x), 'x-' (-x)
    const b = (du, dv, su, sv, out, m, t) => {
      if (face === 'z') return add(box(x + du, y + dv, z + out - 0.06, x + du + su, y + dv + sv, z + out, m, { t }), into);
      if (face === 'z-') return add(box(x - du - su, y + dv, z - out, x - du, y + dv + sv, z - out + 0.06, m, { t }), into);
      if (face === 'x-') return add(box(x - out, y + dv, z + du, x - out + 0.06, y + dv + sv, z + du + su, m, { t }), into);
      return add(box(x + out - 0.06, y + dv, z - du - su, x + out, y + dv + sv, z - du, m, { t }), into);
    };
    b(0, 0, w, h, 0.03, 'dark', 0x777777);
    b(0.06, 0.06, w - 0.12, h - 0.12, 0.05, 'glass');
    for (const u of detail < 1 ? [w / 2 - 0.03] : [0, w / 2 - 0.03, w - 0.06]) b(u, 0, 0.06, h, 0.09, frame);
    for (const v of detail < 1 ? [h * 0.6] : [0, h * 0.6, h - 0.06]) b(0, v, w, 0.06, 0.09, frame);
    b(-0.1, -0.12, w + 0.2, 0.12, 0.16, 'stone');
    b(-0.1, h, w + 0.2, 0.2, 0.08, 'stone');
  };
  const gable = (x0, z0, x1, z1, eaves, ridge, m, along, into = parts) => {
    const o = 0.35;
    if (along === 'x') {
      const zm = (z0 + z1) / 2;
      hull([[x0 - o, eaves, z0 - o], [x1 + o, eaves, z0 - o], [x0 - o, eaves, z1 + o], [x1 + o, eaves, z1 + o], [x0 - o, ridge, zm], [x1 + o, ridge, zm]], m, undefined, into);
    } else {
      const xm = (x0 + x1) / 2;
      hull([[x0 - o, eaves, z0 - o], [x0 - o, eaves, z1 + o], [x1 + o, eaves, z0 - o], [x1 + o, eaves, z1 + o], [xm, ridge, z0 - o], [xm, ridge, z1 + o]], m, undefined, into);
    }
  };
  const cone = (x, z, y = 0, into = parts) => {
    add(box(x - 0.22, y, z - 0.22, x + 0.22, y + 0.05, z + 0.22, 'dark'), into);
    add({ ...bar([x, y + 0.04, z], [x, y + 0.72, z], 0.15, 'paintflat', { t: 0xe4571b }), r1: 0.035, seg: 12 }, into);
    add({ ...bar([x, y + 0.3, z], [x, y + 0.45, z], 0.112, 'paintflat', { t: 0xf0ede4 }), r1: 0.085, seg: 12, open: true }, into);
  };
  const excavator = (x, z, yaw, into = parts) => {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const w = (lx, ly, lz) => [x + lx * c + lz * s, ly, z - lx * s + lz * c];
    const b = (lx, ly, lz, sx, sy, sz, m, t) => add({ k: 'box', c: w(lx, ly, lz), s: [sx, sy, sz], ry: yaw, m, t }, into);
    const rod = (a, bb, rad, m, t) => add(bar(w(...a), w(...bb), rad, m, { t }), into);
    for (const side of [-1.25, 1.25]) {
      b(0, 0.45, side, 3.9, 0.55, 0.55, 'rubber');
      for (const end of [-1.95, 1.95]) rod([end, 0.45, side - 0.3], [end, 0.45, side + 0.3], 0.45, 'rubber');
      for (let k = -1.5; k <= 1.5; k += 0.75) rod([k, 0.4, side - 0.31], [k, 0.4, side + 0.31], 0.2, 'steel');
      for (let k = -2.1; k <= 2.1; k += detail < 1 ? 0.84 : 0.28) b(k, 0.9, side, 0.14, 0.06, 0.62, 'dark');
    }
    b(0, 0.75, 0, 2.4, 0.4, 2, 'dark');
    b(-0.45, 1.45, -0.45, 3.2, 0.95, 1.75, 'yellow');
    b(-1.55, 2.0, -0.45, 1.0, 0.25, 1.75, 'yellow');
    b(-2.2, 1.45, -0.45, 0.45, 1.05, 1.9, 'dark');
    for (let k = -1.3; k < 0; k += 0.18) b(k, 1.95, -0.45, 0.07, 0.03, 1.3, 'dark');
    b(0.55, 1.2, 0.85, 1.7, 0.4, 0.95, 'yellow');
    b(0.55, 2.05, 0.85, 1.55, 1.3, 0.88, 'glass');
    for (const px of [-0.22, 0.62, 1.32]) for (const pz of [0.4, 1.3]) b(px, 2.05, pz, 0.07, 1.35, 0.07, 'yellow');
    b(0.55, 2.78, 0.85, 1.75, 0.16, 1.05, 'yellow');
    b(0.45, 1.75, 0.8, 0.4, 0.7, 0.45, 'dark');
    rod([0.55, 2.86, 0.85], [0.55, 3.05, 0.85], 0.09, 'lamp');
    const arm = (a, bb, t0, t1) => {
      const dx = bb[0] - a[0], dy = bb[1] - a[1], L = Math.hypot(dx, dy), nx = -dy / L, ny = dx / L, pts = [];
      for (const lz of [-0.22, 0.22]) for (const [p, t] of [[a, t0], [bb, t1]]) for (const k of [-1, 1]) pts.push(w(p[0] + nx * t * k, p[1] + ny * t * k, -0.1 + lz));
      hull(pts, 'yellow', 0xffffff, into);
    };
    arm([0.6, 1.6], [3.2, 6.6], 0.34, 0.3); arm([3.2, 6.6], [6.4, 8.4], 0.3, 0.2); arm([6.4, 8.4], [9.2, 5.6], 0.24, 0.13);
    rod([1.6, 1.5, 0.14], [2.9, 5.0, 0.14], 0.08, 'steel'); rod([1.1, 1.3, 0.2], [2.1, 3.2, 0.2], 0.14, 'dark');
    rod([3.5, 7.2, 0.13], [5.4, 8.3, 0.13], 0.055, 'steel'); rod([6.5, 8.6, 0.13], [8.4, 6.6, 0.13], 0.05, 'steel');
    for (const [p, q2] of [[[0.7, 1.9], [3.0, 6.9]], [[3.3, 7.0], [6.4, 8.7]], [[6.5, 8.6], [9.1, 5.9]]]) rod([p[0], p[1], -0.38], [q2[0], q2[1], -0.38], 0.022, 'dark');
    for (const p of [[0.6, 1.6], [3.2, 6.6], [6.4, 8.4], [9.2, 5.6]]) rod([p[0], p[1], -0.45], [p[0], p[1], 0.25], 0.16, 'steel');
    for (const lz of [-0.45, 0.25]) {
      hull([[9.0, 5.75], [9.7, 5.6], [10.0, 4.6], [9.6, 3.9], [9.45, 4.5]].flatMap(([px, py]) => [w(px, py, lz), w(px, py, lz + 0.1)]), 'rust', undefined, into);
      hull([[9.0, 5.45], [8.5, 5.0], [8.6, 4.1], [9.1, 3.9], [8.95, 4.7]].flatMap(([px, py]) => [w(px, py, lz), w(px, py, lz + 0.1)]), 'rust', undefined, into);
    }
  };

  if (!isHarbour) {
    // ---------------- non-Harbour buildings (Brick House, Pencil Office, etc.): data-driven neighbours & goal-gated lots
    const clearZones = [
      ...(building.neighbours ?? []).map((n) => ({ x0: n.x0 - 3, x1: n.x1 + 3, z0: n.z0 - 3, z1: n.z1 + 3 })),
      ...Object.values(building.zones ?? {}).map((z) => ({ x0: z.x0 - 2, x1: z.x1 + 2, z0: z.z0 - 2, z1: z.z1 + 2 })),
    ];
    const inClear = (x, z, pad = 0) => clearZones.some((b) => x >= b.x0 - pad && x <= b.x1 + pad && z >= b.z0 - pad && z <= b.z1 + pad);
    const hasGoals = (building.neighbours ?? []).some((n) => n.goals?.length);
    const isBrick = building.id === 'brick-house';
    const frontRoadZ = isBrick ? 36.9 : Math.max(36.9, ...Object.values(building.zones ?? {}).map((z) => z.z1 + 8));

    // ground, staging lot, streets
    slab(-400, -400, 400, 400, -0.06, 'earth');
    slab(-20, -14, 20, 12, 0, 'gravel');
    slab(-20, 12, 20, 33, 0.012, 'lot');
    slab(-200, frontRoadZ - 3.4, 200, frontRoadZ - 0.3, 0.13, 'paving');
    slab(-200, frontRoadZ - 0.3, 200, frontRoadZ, 0.16, 'paving', { t: 0x9a958c });
    slab(-200, frontRoadZ, 200, frontRoadZ + 9.1, 0.02, 'asphalt');
    slab(-200, frontRoadZ + 9.1, 200, frontRoadZ + 9.4, 0.16, 'paving', { t: 0x9a958c });
    slab(-200, frontRoadZ + 9.4, 200, frontRoadZ + 13.1, 0.13, 'paving');
    for (let x = -120; x < 120; x += 5) slab(x, frontRoadZ + 4.5, x + 2.4, frontRoadZ + 4.65, 0.028, 'line', { t: shade(0.2) });
    slab(-200, frontRoadZ + 13.1, 200, frontRoadZ + 53, 0.005, 'lot', { t: 0xb9b4a8 });

    // pavements around site & neighbours, grass verges, back & side roads
    const pave = (x0, z0, x1, z1) => slab(x0, z0, x1, z1, 0.07, 'paving', { t: shade(0.1) });
    pave(-38, -17, 46, -14); pave(-22, -14, -20, 33.5);
    pave(-36, 7, -20, 33.5); // forecourt in front of left neighbour (Music school)
    for (const [x0, z0, x1, z1] of [[-48, -39, 46, -17], [-48, -17, -36, 33.5], [46, -17, 50, 33.5], [-48, -90, 48, -50], [-200, -90, -66, 33], [62, -90, 200, 33], [-200, frontRoadZ + 15, 200, frontRoadZ + 20]]) {
      slab(x0, z0, x1, z1, -0.02, 'grass', { t: shade(0.12) });
    }
    slab(-200, -48, 200, -40, -0.01, 'asphalt');
    pave(-200, -50, 200, -48); pave(-200, -40, 200, -38.5);
    for (let x = -150; x < 150; x += 6) slab(x, -44.1, x + 2.6, -43.9, -0.002, 'line', { t: shade(0.2) });
    for (const x of [-56, 52]) {
      slab(x, -160, x + 8, frontRoadZ + 0.1, 0.002, 'asphalt');
      slab(x - 2.4, -160, x, frontRoadZ - 3.4, 0.09, 'paving'); slab(x + 8, -160, x + 10.4, frontRoadZ - 3.4, 0.09, 'paving');
      for (let z = -150; z < frontRoadZ - 6; z += 6) slab(x + 3.9, z, x + 4.1, z + 2.6, 0.012, 'line', { t: shade(0.2) });
    }
    group.add(hills(r));
    group.add(city());

    // loose gravel stones around building base
    for (let i = 0; i < 420 * (detail < 1 ? 0.2 : 1); i++) {
      const x = r(19, -19), z = r(13, -13), s = r(0.2, 0.05);
      if (Math.abs(x) < 13.2 && Math.abs(z) < 6.2) continue;
      add({ k: 'box', c: [x, s * 0.2, z], s: [s * r(1.8, 0.7), s * 0.6, s], ry: r(7), rz: r(0.4, -0.4), m: r() < 0.38 ? 'brick' : 'gravel', t: shade(0.35) });
    }

    // shared perimeter fences (front, west, back), cones, barriers, equipment clear of neighbours & drop zones
    fence(-20, 33, 4, 33); fence(11, 33, 20, 33); fence(-20, -14, -20, 33); fence(-20, -14, 20, -14);
    for (let x = 4.6; x < 11; x += 1.5) cone(x, 33);
    for (let i = 0; i < 9; i++) cone(-19 + i * 5.2 + r(0.5), frontRoadZ + 0.5 + r(0.3), 0.02);
    for (let i = 0; i < 6; i++) {
      const x = -18 + i * 2.1;
      hull([[x, 0, 30.8], [x + 1.9, 0, 30.8], [x, 0, 31.4], [x + 1.9, 0, 31.4], [x, 0.8, 31], [x + 1.9, 0.8, 31], [x, 0.8, 31.2], [x + 1.9, 0.8, 31.2]], 'paving', i % 2 ? 0xffffff : 0xd9a08c);
    }
    // excavator in front-left staging corner, clear of entrance, neighbours & away drop zone
    if (isBrick) excavator(-15.5, 21.5, -0.55);
    // water cannon on front-right staging lot
    {
      const x = 16.5, z = 19;
      add(box(x - 1.1, 0.5, z - 0.6, x + 1.1, 0.8, z + 0.6, 'paintflat', { t: 0x2f6c8f }));
      for (const dx of [-0.6, 0.6]) for (const dz of [-0.75, 0.6]) add(bar([x + dx, 0.38, z + dz], [x + dx, 0.38, z + dz + 0.18], 0.38, 'rubber'));
      add(bar([x, 0.8, z], [x, 1.45, z], 0.18, 'steel'));
      add({ ...bar([x - 0.85, 1.6, z + 0.3], [x + 0.85, 2.15, z - 0.3], 0.62, 'paintflat', { t: 0xd8d5c8 }), r1: 0.5, seg: 22, open: true });
      add(bar([x - 0.6, 1.68, z + 0.21], [x - 0.5, 1.71, z + 0.18], 0.55, 'dark'));
    }
    // site van & floodlight in front-left corner
    {
      const wheel = (x, y, z, rad = 0.42) => add(bar([x - 0.16, y, z], [x + 0.16, y, z], rad, 'rubber'));
      add(box(-19.2, 0.55, 24.4, -17.1, 2.35, 27.8, 'paintflat', { t: 0xd9dde0 }));
      add(box(-19.2, 0.55, 27.8, -17.1, 1.5, 29.1, 'paintflat', { t: 0xd9dde0 }));
      add(box(-19.1, 1.5, 27.8, -17.2, 2.2, 28.5, 'glass'));
      add(box(-19.22, 1.15, 24.39, -17.08, 1.4, 27.81, 'paintflat', { t: 0xd9661f }));
      for (const x of [-19.1, -17.2]) { wheel(x, 0.45, 25.2); wheel(x, 0.45, 28.3); }
    }
    // lamp posts along front street
    for (const x of [-42, -14, 14, 42]) {
      add(bar([x, 0.1, frontRoadZ + 10.1], [x, 6.4, frontRoadZ + 10.1], 0.09, 'steel'));
      add(bar([x, 6.4, frontRoadZ + 10.1], [x, 6.8, frontRoadZ + 8.7], 0.05, 'steel'));
      add(box(x - 0.18, 6.68, frontRoadZ + 8.3, x + 0.18, 6.86, frontRoadZ + 8.9, 'dark'));
    }
    // background town blocks (strictly clear of neighbours and zones)
    const block = (x, z, w, d, h, tint, roofM) => {
      if (inClear(x + w / 2, z + d / 2, Math.max(w, d) / 2 + 2)) return;
      add(box(x, 0, z, x + w, h, z + d, r() < 0.5 ? 'brick' : 'render', { t: tint }));
      if (roofM) gable(x, z, x + w, z + d, h, h + 2.6, roofM, w > d ? 'x' : 'z');
      else add(box(x - 0.2, h, z - 0.2, x + w + 0.2, h + 0.4, z + d + 0.2, 'paving'));
      for (let y = 1.2; y < h - 1.8; y += 3.1) {
        for (let k = 1; k + 1.2 < w; k += 2.6) win(x + k, y, z + d, 1.3, 1.6, 'z');
        for (let k = 1; k + 1.2 < d; k += 2.8) win(x + w, y, z + d - k, 1.3, 1.6, 'x');
      }
    };
    const tints = [0xd9a48e, 0xcdbfa5, 0xb9c0bd, 0xd9c29a, 0xbf8a78, 0xa9a49a];
    for (let i = 0; i < 9; i++) block(-90 + i * 21 + r(3), frontRoadZ + 29 + r(8), r(16, 10), r(12, 8), r(10, 6), tints[i % 6], i % 3 ? 'clay' : null);
    for (let i = 0; i < 10; i++) block(-95 + i * 20 + r(4), -62 - r(22), r(15, 9), r(12, 8), r(14, 6), tints[(i + 2) % 6], i % 2 ? 'slate' : null);
    for (let i = 0; i < 4; i++) block(62 + r(10), -48 + i * 22, r(14, 9), r(12, 9), r(11, 6), tints[(i + 4) % 6], i % 2 ? 'clay' : null);
    for (let i = 0; i < 3; i++) block(-74 - r(10), -34 + i * 24, r(14, 9), r(12, 9), r(10, 6), tints[(i + 1) % 6], 'clay');

    group.add(mergeGroup(parts));

    // ---------------- data-driven neighbours (with optional goals: [...] visibility)
    const goalGroups = [];
    for (const n of building.neighbours ?? []) {
      const np = [];
      const { x0, x1, z0, z1, height: h } = n;
      const w = x1 - x0, d = z1 - z0, xm = (x0 + x1) / 2;
      if (n.id === 'school') {
        // Music school: 3-storey warm sandstone-trimmed school with slate roof, tall classroom windows, stone entrance porch & sign
        slab(x0 - 1.5, z0 - 1.5, x1 + 1.5, z1 + 4.0, 0.08, 'paving', { t: 0xd4cfc4 }, np);
        add(box(x0, 0, z0, x1, h, z1, 'stone', { t: 0xf2e7d3 }), np);
        // warm brick plinth & cream stone string courses
        add(box(x0 - 0.08, 0, z0 - 0.08, x1 + 0.08, 1.15, z1 + 0.08, 'brick', { t: 0xc8957e }), np);
        for (const cy of [3.1, 6.0, h - 0.18]) add(box(x0 - 0.12, cy, z0 - 0.12, x1 + 0.12, cy + 0.22, z1 + 0.12, 'frame', { t: 0xe8e2d5 }), np);
        gable(x0, z0, x1, z1, h, h + 3.2, 'slate', 'x', np);
        add(box(x0 + 1.8, h + 1.1, z0 + 2.4, x0 + 2.8, h + 4.1, z0 + 3.4, 'brick', { t: 0xb8846e }), np);
        // tall classroom windows on 3 floors (front z+ and east x+ facing the demolition site)
        for (const wy of [1.25, 3.85, 6.45]) {
          for (let i = 0; i < 4; i++) {
            if (wy < 2 && (i === 1 || i === 2)) continue;
            win(x0 + 0.9 + i * 2.8, wy, z1, 1.55, 1.85, 'z', 'enamel', np);
          }
          for (let i = 0; i < 3; i++) win(x1, wy, z1 - 1.5 - i * 4.2, 1.7, 1.85, 'x', 'enamel', np);
        }
        // framed entrance portico + MUSIC SCHOOL sign
        add(box(xm - 2.0, 0, z1, xm + 2.0, 3.0, z1 + 0.45, 'stone', { t: 0xdcd5c7 }), np);
        add(box(xm - 1.15, 0.15, z1 + 0.42, xm + 1.15, 2.55, z1 + 0.5, 'wood', { t: 0x5c3c28 }), np);
        add(box(xm - 2.3, 3.15, z1 + 0.06, xm + 2.3, 3.85, z1 + 0.16, 'schoolSign', { fit: 'u' }), np);
      } else if (n.id === 'corner-shop') {
        // Corner shop: 2-storey warm brick shop with clay roof, deep-green shopfront, awning, sign & upper flat windows
        slab(x0 - 1.5, z0 - 1.5, x1 + 2.0, z1 + 4.0, 0.08, 'paving', { t: 0xd2cdc2 }, np);
        add(box(x0, 0, z0, x1, h, z1, 'brick', { t: 0xd99b82 }), np);
        gable(x0, z0, x1, z1, h, h + 2.6, 'clay', 'x', np);
        add(box(x1 - 2.6, h + 0.8, z0 + 2.2, x1 - 1.7, h + 3.4, z0 + 3.1, 'brick', { t: 0xa66f5c }), np);
        // upper floor windows (front z+ and west x- facing Brick House)
        for (let i = 0; i < 3; i++) {
          win(x0 + 1.2 + i * 3.5, 3.55, z1, 1.65, 1.6, 'z', 'enamel', np);
          win(x0, 3.55, z0 + 1.5 + i * 4.0, 1.65, 1.6, 'x-', 'enamel', np);
        }
        // shopfront fascia, display window, striped awning, door & CORNER SHOP sign
        add(box(x0 + 0.5, 0.15, z1, x1 - 0.5, 2.75, z1 + 0.1, 'paint', { t: 0x2d5746 }), np);
        win(x0 + 0.9, 0.65, z1 + 0.06, 4.4, 1.85, 'z', 'enamel', np);
        win(x0 + 7.5, 0.65, z1 + 0.06, 3.2, 1.85, 'z', 'enamel', np);
        add(box(x0 + 5.7, 0.15, z1 + 0.06, x0 + 7.0, 2.55, z1 + 0.16, 'wood', { t: 0x7a4e32 }), np);
        add(box(x0 + 1.6, 2.85, z1 + 0.08, x1 - 1.6, 3.55, z1 + 0.18, 'shopSign', { fit: 'u' }), np);
        for (let k = 0; k < 14; k++) {
          const sx = x0 + 0.6 + k * 0.76;
          hull([[sx, 2.78, z1 + 0.04], [sx + 0.76, 2.78, z1 + 0.04], [sx, 2.32, z1 + 1.2], [sx + 0.76, 2.32, z1 + 1.2], [sx, 2.27, z1 + 1.2], [sx + 0.76, 2.27, z1 + 1.2], [sx, 2.73, z1 + 0.04], [sx + 0.76, 2.73, z1 + 0.04]], 'cloth', k % 2 ? 0xf0e8d4 : 0x2f6b53, np);
        }
        // east site fence in footprint job (right beside Brick House, clear of Corner Shop)
        if (isBrick) fence(20, -14, 20, 33, np);
      } else {
        // generic neighbour (e.g. Pencil Office row houses / tram depot)
        add(box(x0, 0, z0, x1, h, z1, 'brick', { t: 0xcab09c }), np);
        if (w <= 16 || d <= 16) gable(x0, z0, x1, z1, h, h + 2.2, 'slate', w >= d ? 'x' : 'z', np);
        else add(box(x0 - 0.2, h, z0 - 0.2, x1 + 0.2, h + 0.35, z1 + 0.2, 'paving'), np);
        for (let y = 1.4; y < h - 1.6; y += 3.0) {
          for (let x = x0 + 1.4; x + 1.8 < x1; x += 3.4) win(x, y, z1, 1.5, 1.5, 'z', 'enamel', np);
          for (let z = z0 + 1.6; z + 1.8 < z1; z += 3.8) {
            win(x0, y, z, 1.5, 1.5, 'x-', 'enamel', np);
            win(x1, y, z + 1.5, 1.5, 1.5, 'x', 'enamel', np);
          }
        }
      }
      const ng = mergeGroup(np);
      ng.userData.goals = n.goals ?? null;
      group.add(ng);
      goalGroups.push(ng);
    }

    // Brick House job `away`: empty cleared lot on the right when corner-shop is absent
    if (isBrick && hasGoals) {
      const ep = [];
      slab(20, -14, 46, 14, 0.015, 'gravel', { t: 0xbcb6aa }, ep);
      slab(20, 14, 46, 33.5, 0.06, 'paving', { t: 0xc9c4b8 }, ep);
      // old demolished foundation kerbs & weeds on the empty lot
      add(box(22, 0, -7, 34, 0.16, -6.5, 'paving', { t: 0xa29c92 }), ep);
      add(box(22, 0, 6.5, 34, 0.16, 7, 'paving', { t: 0xa29c92 }), ep);
      for (let i = 0; i < 65 * detail; i++) {
        const x = r(44, 21), z = r(12, -12), s = r(0.32, 0.08);
        add({ k: 'box', c: [x, s * 0.28, z], s: [s * 1.5, s * 0.6, s], ry: r(7), m: i % 3 ? 'gravel' : 'grass', t: shade(0.3) }, ep);
      }
      fence(20, -14, 46, -14, ep); fence(46, -14, 46, 14, ep); fence(20, 14, 46, 14, ep); fence(20, 14, 20, 33, ep);
      const eg = mergeGroup(ep);
      eg.userData.goals = ['away'];
      group.add(eg);
      goalGroups.push(eg);
    }

    group.add(trees(r, detail, inClear));
    const damage = buildSiteDamage(M, []);
    group.add(damage.group);
    group.userData.damage = damage;
    group.userData.setGoal = (g) => {
      for (const gg of goalGroups) gg.visible = !gg.userData.goals || gg.userData.goals.includes(g);
    };
    group.userData.setGoal(goal);
    return group;
  }

  // ---------------- ground: gravel round the building, the car park in front, then the street
  slab(-400, -400, 400, 400, -0.06, 'earth');
  slab(-22, -16, 24, 10, 0, 'gravel');
  slab(-22, 10, 24, 33, 0.012, 'lot');
  for (let i = 0; i <= 15; i++) for (const z of [12.5, 25]) slab(-20 + i * 2.7, z, -19.9 + i * 2.7, z + 5.2, 0.022, 'line', { t: shade(0.25) });
  slab(-200, 33.5, 200, 36.6, 0.13, 'paving');
  slab(-200, 36.6, 200, 36.9, 0.16, 'paving', { t: 0x9a958c });
  slab(-200, 36.9, 200, 46, 0.02, 'asphalt');
  slab(-200, 46, 200, 46.3, 0.16, 'paving', { t: 0x9a958c });
  slab(-200, 46.3, 200, 50, 0.13, 'paving');
  for (let x = -120; x < 120; x += 5) slab(x, 41.4, x + 2.4, 41.55, 0.028, 'line', { t: shade(0.2) });
  slab(-200, 50, 200, 90, 0.005, 'lot', { t: 0xb9b4a8 });
  for (const x of [-12, 8, 30]) add(box(x, 0.02, 45.2, x + 0.7, 0.03, 45.8, 'dark'));
  // outside the fence: pavement with a kerb, grass, side roads, a road behind
  const pave = (x0, z0, x1, z1) => slab(x0, z0, x1, z1, 0.07, 'paving', { t: shade(0.1) });
  pave(-25, -19, 35, -16); pave(-25, -16, -22, 33.5); pave(32, -16, 35, 33.5);
  for (const [x0, z0, x1, z1] of [[-46, -39, -10, -19], [-10, -16.9, 12, -16], [12, -39, 42, -19], [35, -19, 42, 33.5], [-46, -19, -36.5, 33.5], [-36.5, 10, -25, 33.5], [-46, -90, 42, -50], [-200, -90, -66, 33], [62, -90, 200, 33], [-200, 52, 200, 57]]) slab(x0, z0, x1, z1, -0.02, 'grass', { t: shade(0.12) });
  slab(-200, -48, 200, -40, -0.01, 'asphalt');
  pave(-200, -50, 200, -48); pave(-200, -40, 200, -38.5);
  for (let x = -150; x < 150; x += 6) slab(x, -44.1, x + 2.6, -43.9, -0.002, 'line', { t: shade(0.2) });
  for (const x of [-56, 52]) {
    slab(x, -160, x + 8, 37, 0.002, 'asphalt');
    slab(x - 2.4, -160, x, 33.5, 0.09, 'paving'); slab(x + 8, -160, x + 10.4, 33.5, 0.09, 'paving');
    for (let z = -150; z < 30; z += 6) slab(x + 3.9, z, x + 4.1, z + 2.6, 0.012, 'line', { t: shade(0.2) });
  }
  // low bushes on the grass
  for (let i = 0; i < 70 * detail; i++) {
    const side = i % 2, x = side ? r(41, 36) : r(-37, -45), z = r(31, -37), h = r(0.9, 0.35);
    for (let k = 0; k < 5; k++) add({ k: 'box', c: [x + r(0.6, -0.6), h * 0.4, z + r(0.6, -0.6)], s: [h, h * 0.8, h], ry: r(7), rx: r(0.7, -0.7), rz: r(0.7, -0.7), m: 'grass', t: shade(0.3) });
  }
  group.add(hills(r));
  group.add(city());
  // loose stones on the site
  for (let i = 0; i < 800 * (detail < 1 ? 0.15 : 1); i++) {
    const x = r(23, -21), z = r(13, -15), s = r(0.2, 0.05);
    if (Math.abs(x) < 15.6 && Math.abs(z) < 8.2) continue;
    add({ k: 'box', c: [x, s * 0.2, z], s: [s * r(1.8, 0.7), s * 0.6, s], ry: r(7), rz: r(0.4, -0.4), m: r() < 0.3 ? 'brick' : 'gravel', t: shade(0.35) });
  }

  // ---------------- temporary fence with a gate, cones, barriers
  fence(-22, 33, 4, 33); fence(11, 33, 32, 33); fence(-22, -16, -22, 33); fence(32, -16, 32, 33); fence(-22, -16, 32, -16);
  for (let x = 4.6; x < 11; x += 1.5) cone(x, 33);
  for (let i = 0; i < 9; i++) cone(-19 + i * 5.2 + r(0.5), 37.4 + r(0.3), 0.02);
  for (let i = 0; i < 7; i++) {
    const x = -19 + i * 2.1;
    hull([[x, 0, 30.8], [x + 1.9, 0, 30.8], [x, 0, 31.4], [x + 1.9, 0, 31.4], [x, 0.8, 31], [x + 1.9, 0.8, 31], [x, 0.8, 31.2], [x + 1.9, 0.8, 31.2]], 'paving', i % 2 ? 0xffffff : 0xd9a08c);
  }

  // ---------------- excavator with a long arm
  excavator(30.5, 7, -2.75);

  // ---------------- water cannon on a trailer
  {
    const x = -19, z = 14;
    add(box(x - 1.1, 0.5, z - 0.6, x + 1.1, 0.8, z + 0.6, 'paintflat', { t: 0x2f6c8f }));
    for (const dx of [-0.6, 0.6]) for (const dz of [-0.75, 0.6]) add(bar([x + dx, 0.38, z + dz], [x + dx, 0.38, z + dz + 0.18], 0.38, 'rubber'));
    add(bar([x, 0.8, z], [x, 1.45, z], 0.18, 'steel'));
    add({ ...bar([x - 0.85, 1.6, z + 0.3], [x + 0.85, 2.15, z - 0.3], 0.62, 'paintflat', { t: 0xd8d5c8 }), r1: 0.5, seg: 22, open: true });
    add(bar([x - 0.6, 1.68, z + 0.21], [x - 0.5, 1.71, z + 0.18], 0.55, 'dark'));
    for (let k = 0; k < 5; k++) add(bar([x - 1.1 - k * 0.5, 0.12, z + Math.sin(k) * 0.3], [x - 1.6 - k * 0.5, 0.12, z + Math.sin(k + 1) * 0.3], 0.08, 'dark'));
  }

  // ---------------- site hut, skip, pallets
  add(box(24.5, 0.15, -15, 30.7, 2.75, -12.6, 'paintflat', { t: 0x3f6d74 }));
  for (let x = 24.6; x < 30.7; x += 0.3) add(box(x, 0.2, -12.6, x + 0.1, 2.7, -12.57, 'paintflat', { t: 0x39646b }));
  add(box(25.5, 0.15, -12.58, 26.5, 2.2, -12.52, 'enamel')); add(box(27.5, 1.2, -12.58, 29.9, 2.2, -12.52, 'glass'));
  for (const [dx, col] of [[21, 0x9b3b2c], [26.5, 0x3d5b3c]]) {
    hull([[dx, 0.2, -1], [dx + 2.4, 0.2, -1], [dx, 0.2, -4], [dx + 2.4, 0.2, -4], [dx - 0.4, 1.5, -0.7], [dx + 2.8, 1.5, -0.7], [dx - 0.4, 1.5, -4.3], [dx + 2.8, 1.5, -4.3]], 'paintflat', col);
    for (let k = 0; k < 60 * detail; k++) add({ k: 'box', c: [dx + r(2.4), 1.55 + r(0.25), -1 - r(3)], s: [r(0.6, 0.15), r(0.18, 0.05), r(0.4, 0.1)], ry: r(7), rz: r(0.5, -0.5), m: ['brick', 'paving', 'wood', 'rust'][(r() * 4) | 0], t: shade(0.3) });
  }
  for (let k = 0; k < 5; k++) add({ k: 'box', c: [19 + r(0.1), 0.09 + k * 0.15, -12 + r(0.1)], s: [1.2, 0.12, 0.9], ry: r(0.1), m: 'wood', t: shade(0.3) });
  // the site's own things, all at the edges: the middle of the car park stays clear
  {
    const wheel = (x, y, z, rad = 0.42) => add(bar([x - 0.16, y, z], [x + 0.16, y, z], rad, 'rubber'));
    // a site van
    add(box(-21.3, 0.55, 24.2, -19.2, 2.35, 27.6, 'paintflat', { t: 0xd9dde0 }));
    add(box(-21.3, 0.55, 27.6, -19.2, 1.5, 28.9, 'paintflat', { t: 0xd9dde0 }));
    add(box(-21.2, 1.5, 27.6, -19.3, 2.2, 28.3, 'glass'));
    add(box(-21.32, 1.15, 24.19, -19.18, 1.4, 27.61, 'paintflat', { t: 0xd9661f }));
    for (const x of [-21.2, -19.3]) { wheel(x, 0.45, 25); wheel(x, 0.45, 28.1); }
    // a floodlight tower on a trailer
    add(box(-21, 0.35, 31, -19.4, 0.95, 32.2, 'paintflat', { t: 0xe0a82a }));
    wheel(-21.05, 0.4, 31.6); wheel(-19.35, 0.4, 31.6);
    add(bar([-20.2, 0.9, 31.6], [-20.2, 6.2, 31.6], 0.07, 'galv'));
    for (const dx of [-0.55, 0.15]) add(box(-20.2 + dx, 6.1, 31.45, -20.2 + dx + 0.4, 6.45, 31.6, 'dark'));
    // portable toilets, pallets of sandbags, a generator
    for (const [x, col] of [[20.4, 0x2f6f8f], [21.9, 0x2f6f8f]]) {
      add(box(x, 0.02, 30.2, x + 1.2, 2.3, 31.5, 'paintflat', { t: col }));
      add(box(x - 0.04, 2.3, 30.16, x + 1.24, 2.45, 31.54, 'enamel'));
      add(box(x + 0.2, 0.1, 30.17, x + 1.0, 2.1, 30.2, 'paintflat', { t: 0x24566f }));
    }
    for (const [x, z] of [[20.3, 25.5], [20.5, 23.6], [-20.8, 19]]) {
      add(box(x, 0.02, z, x + 1.2, 0.16, z + 1.0, 'wood'));
      for (let k = 0; k < 9; k++) add({ k: 'box', c: [x + 0.25 + (k % 3) * 0.36 + r(0.05), 0.25 + Math.floor(k / 3) * 0.17, z + 0.5 + r(0.1, -0.1)], s: [0.34, 0.17, 0.75], ry: r(0.15, -0.15), m: 'cloth', t: 0x9c8a66 });
    }
    for (let k = 0; k < 3; k++) cone(-18.6, 22 + k * 1.3, 0.02), cone(18.9, 15 + k * 4, 0.02);
  }

  // ---------------- lamp posts and wires
  for (const x of [-42, -14, 14, 42]) {
    add(bar([x, 0.1, 47], [x, 6.4, 47], 0.09, 'steel'));
    add(bar([x, 6.4, 47], [x, 6.8, 45.6], 0.05, 'steel'));
    add(box(x - 0.18, 6.68, 45.2, x + 0.18, 6.86, 45.8, 'dark'));
  }

  // ---------------- the neighbours
  // bakery (panes are kept separate so the exact broken count can burst into dark holes + pavement shards)
  const bakeryPanes = [];
  const bakeryWin = (x, y, z, w, h, face, frame = 'enamel', group = 'upper') => {
    const b = (du, dv, su, sv, out, m, t) => add(face === 'z'
      ? box(x + du, y + dv, z + out - 0.06, x + du + su, y + dv + sv, z + out, m, { t })
      : box(x + out - 0.06, y + dv, z - du - su, x + out, y + dv + sv, z - du, m, { t }));
    for (const u of detail < 1 ? [w / 2 - 0.03] : [0, w / 2 - 0.03, w - 0.06]) b(u, 0, 0.06, h, 0.09, frame);
    for (const v of detail < 1 ? [h * 0.6] : [0, h * 0.6, h - 0.06]) b(0, v, w, 0.06, 0.09, frame);
    b(-0.1, -0.12, w + 0.2, 0.12, 0.16, 'stone');
    b(-0.1, h, w + 0.2, 0.2, 0.08, 'stone');
    const uSplits = [[0.06, w / 2 - 0.03], [w / 2 + 0.03, w - 0.06]];
    const vSplits = [[0.06, h * 0.6], [h * 0.6 + 0.06, h - 0.06]];
    for (let vi = 0; vi < vSplits.length; vi++) {
      for (let ui = 0; ui < uSplits.length; ui++) {
        const [u0, u1] = uSplits[ui], [v0, v1] = vSplits[vi];
        const pw = u1 - u0, ph = v1 - v0;
        const cx = face === 'z' ? x + (u0 + u1) / 2 : x + 0.045;
        const cy = y + (v0 + v1) / 2;
        const cz = face === 'z' ? z + 0.045 : z - (u0 + u1) / 2;
        bakeryPanes.push({ face, cx, cy, cz, pw, ph, group, ui, vi });
      }
    }
  };
  {
    const x0 = -34, x1 = -24, z0 = -8, z1 = 6;
    add(box(x0, 0, z0, x1, 6, z1, 'brick', { t: 0xd9a48e }));
    gable(x0, z0, x1, z1, 6, 9, 'clay', 'x');
    add(box(x0 + 1.5, 7.2, z0 + 3, x0 + 2.4, 10, z0 + 3.9, 'brick', { t: 0x9c6a58 }));
    for (let i = 0; i < 3; i++) {
      bakeryWin(x0 + 0.9 + i * 3, 3.6, z1, 1.6, 1.6, 'z', 'enamel', `front-${i}`);
      bakeryWin(x1, 3.6, z1 - 1.6 - i * 4, 1.6, 1.6, 'x', 'enamel', `east-${i}`);
    }
    add(box(x0 + 0.6, 0.2, z1, x0 + 6, 2.7, z1 + 0.08, 'paint', { t: 0x506b60 }));
    bakeryWin(x0 + 0.9, 0.7, z1 + 0.05, 3.2, 1.8, 'z', 'paint', 'shop');
    add(box(x0 + 4.5, 0.15, z1 + 0.04, x0 + 5.7, 2.5, z1 + 0.14, 'wood', { t: 0x8a5a3c }));
    add(box(x0 + 1.4, 2.85, z1 + 0.05, x0 + 5.8, 3.55, z1 + 0.13, 'bakerySign', { fit: 'u' }));
    for (let k = 0; k < 12; k++) hull([[x0 + 0.6 + k * 0.45, 2.75, z1], [x0 + 1.05 + k * 0.45, 2.75, z1], [x0 + 0.6 + k * 0.45, 2.35, z1 + 1.1], [x0 + 1.05 + k * 0.45, 2.35, z1 + 1.1], [x0 + 0.6 + k * 0.45, 2.3, z1 + 1.1], [x0 + 1.05 + k * 0.45, 2.3, z1 + 1.1], [x0 + 0.6 + k * 0.45, 2.7, z1], [x0 + 1.05 + k * 0.45, 2.7, z1]], 'cloth', k % 2 ? 0xe8dfc8 : 0x8f3b32);
    for (const x of [x0, x1 - 0.18]) add(bar([x + 0.09, 0, z1 + 0.14], [x + 0.09, 6, z1 + 0.14], 0.07, 'dark'));
  }
  // church
  {
    const x0 = -36, x1 = -25, z0 = -38, z1 = -20, xm = (x0 + x1) / 2;
    add(box(x0, 0, z0, x1, 8, z1, 'stone'));
    gable(x0, z0, x1, z1, 8, 13.6, 'slate', 'z');
    hull([[x0, 8, z1 + 0.02], [x1, 8, z1 + 0.02], [xm, 13.2, z1 + 0.02], [x0, 8, z1 - 0.4], [x1, 8, z1 - 0.4], [xm, 13.2, z1 - 0.4]], 'stone');
    const rose = new THREE.CircleGeometry(1.7, 40);
    rose.translate(xm, 8.6, z1 + 0.42);
    add(raw(rose, 'stained'));
    const ring = new THREE.TorusGeometry(1.8, 0.2, 8, 40);
    ring.translate(xm, 8.6, z1 + 0.42);
    add(raw(ring, 'stone', { t: 0xd9d2c4 }));
    add(box(xm - 2, 0, z1, xm + 2, 4.4, z1 + 0.35, 'stone', { t: 0xd5cebf }));
    add(box(xm - 1.1, 0, z1 + 0.33, xm + 1.1, 3.2, z1 + 0.42, 'wood', { t: 0x6b4330 }));
    for (let i = 0; i < 4; i++) {
      const z = z0 + 2.2 + i * 4;
      add(box(x1, 2.5, z, x1 + 0.06, 5.8, z + 1.1, 'stained', { fit: 'u' }));
      add(box(x1, 0, z + 2.3, x1 + 0.8, 6, z + 2.9, 'stone', { t: 0xc9c1b2 }));
    }
    add(box(x0 - 3.6, 0, z1 - 5, x0 + 0.4, 15, z1 - 1, 'stone', { t: 0xe6dfd0 }));
    hull([[x0 - 3.9, 15, z1 - 5.3], [x0 + 0.7, 15, z1 - 5.3], [x0 - 3.9, 15, z1 - 0.7], [x0 + 0.7, 15, z1 - 0.7], [x0 - 1.6, 21, z1 - 3]], 'slate');
    for (const [a, b] of [[x0 - 2.3, z1 - 0.95], [x0 - 2.3, z1 - 5.1]]) add(box(a, 12.2, b, a + 1.4, 14, b + 0.08, 'dark'));
  }
  {
    add(box(-10, 0, -27, 12, 4.2, -17, 'brick', { t: 0xbf9a86 }));
    gable(-10, -27, 12, -17, 4.2, 5.6, 'slate', 'x');
    for (let i = 0; i < 6; i++) win(-9 + i * 3.6, 1.6, -17, 1.8, 1.4, 'z');
  }
  // houses and blocks across the street and behind
  const block = (x, z, w, d, h, tint, roofM) => {
    add(box(x, 0, z, x + w, h, z + d, r() < 0.5 ? 'brick' : 'render', { t: tint }));
    if (roofM) gable(x, z, x + w, z + d, h, h + 2.6, roofM, w > d ? 'x' : 'z');
    else add(box(x - 0.2, h, z - 0.2, x + w + 0.2, h + 0.4, z + d + 0.2, 'paving'));
    for (let y = 1.2; y < h - 1.8; y += 3.1) {
      for (let k = 1; k + 1.2 < w; k += 2.6) win(x + k, y, z + d, 1.3, 1.6, 'z');
      for (let k = 1; k + 1.2 < d; k += 2.8) win(x + w, y, z + d - k, 1.3, 1.6, 'x');
    }
  };
  const tints = [0xd9a48e, 0xcdbfa5, 0xb9c0bd, 0xd9c29a, 0xbf8a78, 0xa9a49a];
  for (let i = 0; i < 9; i++) block(-90 + i * 21 + r(3), 66 + r(8), r(16, 10), r(12, 8), r(10, 6), tints[i % 6], i % 3 ? 'clay' : null);
  for (let i = 0; i < 10; i++) block(-95 + i * 20 + r(4), -62 - r(22), r(15, 9), r(12, 8), r(14, 6), tints[(i + 2) % 6], i % 2 ? 'slate' : null);
  for (let i = 0; i < 4; i++) block(58 + r(12), -48 + i * 22, r(14, 9), r(12, 9), r(11, 6), tints[(i + 4) % 6], i % 2 ? 'clay' : null);
  for (let i = 0; i < 3; i++) block(-72 - r(10), -34 + i * 24, r(14, 9), r(12, 9), r(10, 6), tints[(i + 1) % 6], 'clay');

  // merged per material
  const byMat = new Map();
  for (const p of parts) (byMat.get(p.m) ?? byMat.set(p.m, []).get(p.m)).push(p);
  for (const [name, list] of byMat) {
    for (const p of list) if (p.fit) p.fitUV = true;
    const geo = merge(list, undefined, detail < 1);
    if (list[0].fit || name === 'stained') fitUVs(geo, list);
    const mesh = new THREE.Mesh(geo, M[name]);
    mesh.castShadow = name !== 'glass' && name !== 'line' && name !== 'earth';
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    group.add(mesh);
  }

  group.add(trees(r, detail));
  const damage = buildSiteDamage(M, bakeryPanes);
  group.add(damage.group);
  group.userData.damage = damage;
  group.userData.setGoal = () => {};
  return group;
}

/** Breakable bakery panes (dark holes + jagged glass teeth + pavement shards) and wall impact scars. */
function buildSiteDamage(M, panes) {
  const root = new THREE.Group();
  const rnd = seeded(91);
  // Order panes so the first ~11 broken panes are unmistakably spread across the shopfront, front upper, and east upper windows
  const priority = (p) => {
    const base = {
      shop: p.ui === 1 ? 0 : 4,
      'front-2': 1,
      'east-0': 2,
      'front-1': 3,
      'east-1': 5,
      'front-0': 6,
      'east-2': 7,
    }[p.group] ?? 8;
    // interleave one pane per window first, then second panes, so 11 panes hit both storeys and the shopfront
    return ((p.vi * 2 + (p.ui ^ p.vi)) % 4) * 10 + base;
  };
  const ordered = [...panes].sort((a, b) => priority(a) - priority(b));

  const intactBackMat = new THREE.MeshBasicMaterial({ color: '#33444f' });
  const holeMat = new THREE.MeshBasicMaterial({ color: '#07090c' });
  const rimShardMat = new THREE.MeshStandardMaterial({ color: '#d7ecf4', roughness: 0.1, metalness: 0.45, side: THREE.DoubleSide, envMapIntensity: 1.1 });
  const groundShardMat = new THREE.MeshStandardMaterial({ color: '#c4dfe8', roughness: 0.14, metalness: 0.5, side: THREE.DoubleSide, envMapIntensity: 1.0 });
  const unitQuad = new THREE.PlaneGeometry(1, 1);

  const paneEntries = ordered.map((p) => {
    const isZ = p.face === 'z';
    const intact = new THREE.Group();
    const back = new THREE.Mesh(unitQuad, intactBackMat);
    back.position.set(p.cx + (isZ ? 0 : 0.002), p.cy, p.cz + (isZ ? 0.002 : 0));
    back.scale.set(p.pw, p.ph, 1);
    if (!isZ) back.rotation.y = Math.PI / 2;
    const glassMesh = new THREE.Mesh(unitQuad, M.glass);
    glassMesh.position.set(p.cx + (isZ ? 0 : 0.012), p.cy, p.cz + (isZ ? 0.012 : 0));
    glassMesh.scale.set(p.pw, p.ph, 1);
    if (!isZ) glassMesh.rotation.y = Math.PI / 2;
    intact.add(back, glassMesh);
    root.add(intact);

    const broken = new THREE.Group();
    broken.visible = false;
    // dark hollow opening recessed cleanly inside the white mullions
    const hole = new THREE.Mesh(unitQuad, holeMat);
    hole.position.set(p.cx + (isZ ? 0 : 0.004), p.cy, p.cz + (isZ ? 0.004 : 0));
    hole.scale.set(p.pw + 0.02, p.ph + 0.02, 1);
    if (!isZ) hole.rotation.y = Math.PI / 2;
    broken.add(hole);

    // jagged glass teeth sticking out of the frame edges
    const verts = [];
    const pushTri = (a, b, c) => {
      const toW = (u, v, out) => (isZ ? [p.cx + u, p.cy + v, p.cz + out] : [p.cx + out, p.cy + v, p.cz - u]);
      verts.push(...toW(a[0], a[1], 0.018), ...toW(b[0], b[1], 0.018), ...toW(c[0], c[1], 0.018));
    };
    const hw = p.pw / 2, hh = p.ph / 2;
    // bottom edge teeth
    pushTri([-hw, -hh], [-hw + p.pw * 0.36, -hh], [-hw + p.pw * 0.14, -hh + p.ph * 0.28]);
    pushTri([hw - p.pw * 0.34, -hh], [hw, -hh], [hw - p.pw * 0.08, -hh + p.ph * 0.34]);
    // top/side teeth
    pushTri([-hw, hh], [-hw + p.pw * 0.32, hh], [-hw + p.pw * 0.08, hh - p.ph * 0.26]);
    pushTri([hw, hh * 0.3], [hw, hh], [hw - p.pw * 0.26, hh - p.ph * 0.14]);
    const rimGeo = new THREE.BufferGeometry();
    rimGeo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    rimGeo.computeVertexNormals();
    broken.add(new THREE.Mesh(rimGeo, rimShardMat));

    // scattered glinting shards on the pavement / ground below this window
    const gVerts = [];
    const count = p.group === 'shop' ? 16 : 10;
    for (let k = 0; k < count; k++) {
      const spreadU = (rnd(1, -1)) * (p.pw * 0.8 + 0.7);
      const outD = rnd(2.8, 0.35);
      const gx = isZ ? p.cx + spreadU : p.cx + outD;
      const gz = isZ ? p.cz + outD : p.cz - spreadU;
      const gy = 0.095 + rnd(0.025);
      const sz = rnd(0.24, 0.08), ang = rnd(6.28);
      const p0 = [gx, gy, gz];
      const p1 = [gx + Math.cos(ang) * sz, gy + rnd(0.03), gz + Math.sin(ang) * sz];
      const p2 = [gx + Math.cos(ang + 1.9) * sz * 0.7, gy + rnd(0.02), gz + Math.sin(ang + 1.9) * sz * 0.7];
      gVerts.push(...p0, ...p1, ...p2);
    }
    const gGeo = new THREE.BufferGeometry();
    gGeo.setAttribute('position', new THREE.Float32BufferAttribute(gVerts, 3));
    gGeo.computeVertexNormals();
    broken.add(new THREE.Mesh(gGeo, groundShardMat));

    root.add(broken);
    return {
      intact,
      broken,
      pos: [p.cx, p.cy, p.cz],
      normal: isZ ? [0, 0, 1] : [1, 0, 0],
    };
  });

  // Wall impact scars (bakery east wall x=-24, workshop south wall z=-17)
  const scarGroup = new THREE.Group();
  root.add(scarGroup);
  const dustRimMat = new THREE.MeshStandardMaterial({ color: '#8f7d6e', roughness: 0.98, polygonOffset: true, polygonOffsetFactor: -3 });
  const scarMat = new THREE.MeshStandardMaterial({ color: '#3b2821', roughness: 0.96, polygonOffset: true, polygonOffsetFactor: -4 });
  const crackMat = new THREE.MeshBasicMaterial({ color: '#211612', polygonOffset: true, polygonOffsetFactor: -5 });
  const brickChipMat = new THREE.MeshStandardMaterial({ color: '#a86752', roughness: 0.9 });
  const activeScars = new Map();

  function makeScar(hit) {
    const g = new THREE.Group();
    const isBakery = hit.id === 'bakery';
    const [hx, hy, hz] = hit.pos;
    const cx = isBakery ? -23.95 : Math.max(-8.5, Math.min(10.5, hx));
    const cy = Math.max(1.2, Math.min(isBakery ? 4.8 : 3.4, hy));
    const cz = isBakery ? Math.max(-6.8, Math.min(4.8, hz)) : -16.95;

    // dusty bruised mortar halo around the gouge
    const outer = new THREE.Shape();
    const opts = [[-1.15, -0.6], [-0.45, -1.0], [0.6, -0.9], [1.25, -0.2], [1.0, 0.85], [0.2, 1.05], [-0.8, 0.9], [-1.25, 0.25]];
    opts.forEach(([u, v], i) => (i ? outer.lineTo(u, v) : outer.moveTo(u, v)));
    outer.closePath();
    const halo = new THREE.Mesh(new THREE.ShapeGeometry(outer), dustRimMat);
    halo.position.set(cx, cy, cz);
    if (isBakery) halo.rotation.y = Math.PI / 2;
    g.add(halo);

    // irregular smashed brick gouge
    const shape = new THREE.Shape();
    const pts = [[-0.85, -0.42], [-0.25, -0.72], [0.5, -0.58], [0.9, -0.1], [0.7, 0.52], [0.1, 0.72], [-0.55, 0.6], [-0.88, 0.16]];
    pts.forEach(([u, v], i) => (i ? shape.lineTo(u, v) : shape.moveTo(u, v)));
    shape.closePath();
    const crater = new THREE.Mesh(new THREE.ShapeGeometry(shape), scarMat);
    crater.position.set(cx + (isBakery ? 0.008 : 0), cy, cz + (isBakery ? 0 : 0.008));
    if (isBakery) crater.rotation.y = Math.PI / 2;
    g.add(crater);

    // short jagged mortar cracks around the gouge
    const segs = [
      [0.45, 0.35, 1.05, 0.85], [1.05, 0.85, 1.45, 0.75],
      [-0.5, 0.3, -1.1, 0.65], [-1.1, 0.65, -1.35, 1.05],
      [0.35, -0.45, 0.85, -0.95], [-0.4, -0.45, -0.95, -0.8],
      [-0.75, -0.05, -1.3, -0.25], [0.7, 0.05, 1.25, -0.15],
    ];
    for (const [u0, v0, u1, v1] of segs) {
      const len = Math.hypot(u1 - u0, v1 - v0), ang = Math.atan2(v1 - v0, u1 - u0);
      const um = (u0 + u1) / 2, vm = (v0 + v1) / 2;
      const barM = new THREE.Mesh(new THREE.PlaneGeometry(len, 0.036), crackMat);
      barM.position.set(
        cx + (isBakery ? 0.014 : um),
        cy + vm,
        cz + (isBakery ? -um : 0.014),
      );
      if (isBakery) barM.rotation.y = Math.PI / 2;
      barM.rotation.z = ang;
      g.add(barM);
    }

    // fallen broken bricks piled at the wall base
    const bGeo = new THREE.BoxGeometry(0.28, 0.14, 0.16);
    for (let k = 0; k < 12; k++) {
      const chip = new THREE.Mesh(bGeo, brickChipMat);
      const off = (k - 5.5) * 0.28;
      const out = 0.25 + (k % 4) * 0.35;
      chip.position.set(
        isBakery ? -24 + out : cx + off,
        0.1 + (k % 3) * 0.08,
        isBakery ? cz + off : -17 + out,
      );
      chip.rotation.set(k * 0.5, k * 1.1, k * 0.3);
      chip.castShadow = true;
      chip.receiveShadow = true;
      g.add(chip);
    }
    return g;
  }

  let brokenCount = 0;
  return {
    group: root,
    panes: paneEntries,
    setWindows(n) {
      const count = Math.max(0, Math.min(paneEntries.length, Math.round(n || 0)));
      const newlyBroken = [];
      for (let i = 0; i < paneEntries.length; i++) {
        const shouldBreak = i < count;
        if (shouldBreak && i >= brokenCount) newlyBroken.push(paneEntries[i]);
        paneEntries[i].intact.visible = !shouldBreak;
        paneEntries[i].broken.visible = shouldBreak;
      }
      brokenCount = count;
      return newlyBroken;
    },
    setWallHits(hits) {
      const wantIds = new Set((hits ?? []).map((h) => h.id));
      for (const [id, mesh] of activeScars) {
        if (!wantIds.has(id)) {
          scarGroup.remove(mesh);
          activeScars.delete(id);
        }
      }
      const added = [];
      for (const h of hits ?? []) {
        if (!activeScars.has(h.id)) {
          const m = makeScar(h);
          scarGroup.add(m);
          activeScars.set(h.id, m);
          added.push(h);
        }
      }
      return added;
    },
    reset() {
      this.setWindows(0);
      this.setWallHits([]);
    },
  };
}

/** the big city far off: varied architectural silhouettes (setbacks, sloped crowns, rounded towers, spires, mid-rise fabric),
 *  merged into a few draw calls and tinted pale by atmospheric distance so the demolition target pops in front */
function city() {
  const out = new THREE.Group(), r = seeded(212);
  // 4 distinct architectural facade patterns (no identical box grids)
  const bandTex = (spandrel, glass) => canvasTexture(64, 64, (g) => {
    g.fillStyle = spandrel; g.fillRect(0, 0, 64, 64);
    g.fillStyle = glass; g.fillRect(0, 14, 64, 36);
    g.fillStyle = 'rgba(255,255,255,0.28)'; g.fillRect(0, 14, 64, 9);
    g.fillStyle = 'rgba(20,30,45,0.35)';
    for (let x = 0; x < 64; x += 16) g.fillRect(x, 14, 2, 36);
  });
  const finTex = (stone, glass) => canvasTexture(64, 64, (g) => {
    g.fillStyle = stone; g.fillRect(0, 0, 64, 64);
    for (let x = 4; x < 64; x += 16) {
      g.fillStyle = glass; g.fillRect(x, 4, 10, 56);
      g.fillStyle = 'rgba(255,255,255,0.22)'; g.fillRect(x, 4, 10, 12);
    }
    g.fillStyle = stone; g.fillRect(0, 56, 64, 8);
  });
  const decoTex = (stone, pane) => canvasTexture(64, 64, (g) => {
    g.fillStyle = stone; g.fillRect(0, 0, 64, 64);
    for (let x = 6; x < 64; x += 20) {
      g.fillStyle = pane; g.fillRect(x, 8, 12, 46);
      g.fillStyle = 'rgba(255,255,255,0.2)'; g.fillRect(x, 8, 12, 8);
    }
  });
  const curtainTex = (tint, mull) => canvasTexture(64, 64, (g) => {
    g.fillStyle = tint; g.fillRect(0, 0, 64, 64);
    g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(0, 0, 64, 24);
    g.fillStyle = mull;
    g.fillRect(0, 0, 64, 4); g.fillRect(0, 32, 64, 3);
    for (let x = 0; x < 64; x += 16) g.fillRect(x, 0, 2, 64);
  });

  const skins = [
    new THREE.MeshStandardMaterial({ map: bandTex('#cfd6dc', '#587894'), color: '#b7c7dc', roughness: 0.5, metalness: 0.2 }),
    new THREE.MeshStandardMaterial({ map: finTex('#d4cdc4', '#506478'), color: '#c4cad8', roughness: 0.65, metalness: 0.1 }),
    new THREE.MeshStandardMaterial({ map: decoTex('#c9bfb3', '#495868'), color: '#c0c5d2', roughness: 0.72, metalness: 0.08 }),
    new THREE.MeshStandardMaterial({ map: curtainTex('#5b7c96', '#9bb0c2'), color: '#b2c7de', roughness: 0.35, metalness: 0.38 }),
    new THREE.MeshStandardMaterial({ color: '#8f9eb0', roughness: 0.6, metalness: 0.25 }), // roof / spires / crowns
  ];
  const buckets = skins.map(() => []);

  const pushBox = (skin, x, y0, y1, z, w, d, ry = 0) => {
    const g = new THREE.BoxGeometry(w, y1 - y0, d), uv = g.attributes.uv, n = g.attributes.normal;
    for (let k = 0; k < uv.count; k++) {
      const horiz = Math.abs(n.getX(k)) > 0.5 ? d : w;
      uv.setXY(k, uv.getX(k) * Math.max(1, Math.round(horiz / 4.2)), Math.abs(n.getY(k)) > 0.5 ? 0 : uv.getY(k) * Math.max(1, Math.round((y1 - y0) / 3.5)));
    }
    if (ry) g.rotateY(ry);
    g.translate(x, (y0 + y1) / 2, z);
    buckets[skin].push(g.index ? g.toNonIndexed() : g);
  };
  const pushSlant = (skin, x, y0, y1, z, w, d, slopeH, dir = 1) => {
    const hw = w / 2, hd = d / 2, topA = y1, topB = y1 - slopeH;
    const pts = [
      [x - hw, y0, z - hd], [x + hw, y0, z - hd], [x + hw, y0, z + hd], [x - hw, y0, z + hd],
      [x - hw, dir > 0 ? topA : topB, z - hd], [x + hw, dir > 0 ? topB : topA, z - hd],
      [x + hw, dir > 0 ? topB : topA, z + hd], [x - hw, dir > 0 ? topA : topB, z + hd],
    ];
    const g = new ConvexGeometry(pts.map((p) => new THREE.Vector3(...p)));
    const p = g.attributes.position, nn = g.attributes.normal, uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) {
      const horiz = Math.abs(nn.getX(i)) > 0.5 ? p.getZ(i) : p.getX(i);
      uv[i * 2] = horiz / 4.2;
      uv[i * 2 + 1] = Math.abs(nn.getY(i)) > 0.7 ? 0 : p.getY(i) / 3.5;
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    buckets[skin].push(g);
  };
  const pushCyl = (skin, x, y0, y1, z, rad, segs = 12) => {
    const g = new THREE.CylinderGeometry(rad, rad, y1 - y0, segs);
    const uv = g.attributes.uv, n = g.attributes.normal;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * Math.round((rad * 6.28) / 4), Math.abs(n.getY(k)) > 0.5 ? 0 : uv.getY(k) * Math.max(1, Math.round((y1 - y0) / 3.5)));
    g.translate(x, (y0 + y1) / 2, z);
    buckets[skin].push(g.index ? g.toNonIndexed() : g);
  };
  const spire = (x, y, z, h) => {
    const g = new THREE.CylinderGeometry(0.12, 0.85, h, 6);
    g.translate(x, y + h / 2, z);
    buckets[4].push(g.index ? g.toNonIndexed() : g);
  };

  // Hero distant skyline: [x, z, w, d, h, archetype, skin]
  // Archetypes: 'setback' (Art-Deco tiered + spire), 'slant' (modern chamfered glass crown),
  //             'round' (cylindrical tower + lantern), 'wing' (clustered multi-height L-tower), 'twin' (paired narrow slabs)
  const skyline = [
    [-220, -175, 28, 24, 108, 'setback', 2],
    [-160, -230, 26, 22, 138, 'slant', 3],
    [-112, -260, 24, 24, 156, 'setback', 1],
    [-68, -210, 24, 20, 78, 'wing', 0],
    [-18, -285, 22, 22, 118, 'round', 3],
    [48, -225, 30, 22, 84, 'slant', 0],
    [98, -290, 28, 26, 168, 'setback', 3],
    [152, -245, 24, 22, 126, 'twin', 0],
    [205, -195, 26, 24, 96, 'round', 1],
    [255, -145, 28, 22, 74, 'wing', 2],
    [-275, -95, 26, 28, 92, 'slant', 0],
    [-245, 35, 26, 22, 62, 'wing', 2],
    [-185, -310, 30, 26, 122, 'twin', 1],
    [20, -340, 32, 28, 146, 'slant', 3],
    [175, -320, 28, 26, 140, 'setback', 2],
    [265, 20, 24, 24, 58, 'setback', 1],
    [-315, -185, 30, 26, 86, 'wing', 0],
  ];

  for (const [x, z, w, d, h, kind, sk] of skyline) {
    if (kind === 'setback') {
      pushBox(sk, x, 0, h * 0.56, z, w, d);
      pushBox(sk, x, h * 0.56, h * 0.82, z, w * 0.76, d * 0.76);
      pushBox(sk, x, h * 0.82, h, z, w * 0.5, d * 0.5);
      pushBox(4, x, h, h + 6, z, w * 0.28, d * 0.28);
      spire(x, h + 6, z, 14 + r(16));
    } else if (kind === 'slant') {
      pushSlant(sk, x, 0, h, z, w, d, Math.min(24, h * 0.18), x < 0 ? 1 : -1);
      // side podium shoulder
      pushBox(sk, x + (x < 0 ? w * 0.55 : -w * 0.55), 0, h * 0.34, z + d * 0.15, w * 0.6, d * 0.72);
    } else if (kind === 'round') {
      const rad = Math.min(w, d) * 0.52;
      pushCyl(sk, x, 0, h * 0.88, z, rad, 12);
      pushCyl(4, x, h * 0.88, h, z, rad * 0.78, 12);
      spire(x, h, z, 10 + r(10));
    } else if (kind === 'wing') {
      pushBox(sk, x - w * 0.15, 0, h, z, w * 0.68, d * 0.78);
      pushBox(sk, x + w * 0.32, 0, h * 0.66, z + d * 0.2, w * 0.58, d * 0.85);
      pushBox(4, x - w * 0.15, h, h + 4.5, z, w * 0.42, d * 0.48);
    } else if (kind === 'twin') {
      const gap = w * 0.38;
      pushBox(sk, x - gap, 0, h, z, w * 0.56, d * 0.78);
      pushBox(sk, x + gap, 0, h * 0.86, z + 5, w * 0.56, d * 0.78);
      pushBox(4, x, 0, h * 0.2, z + 2, w * 1.4, d * 0.55); // shared skybridge podium
      spire(x - gap, h, z, 12);
    }
  }

  // mid-rise urban fabric (16–44 m) filling the city horizon around the towers so nothing sits isolated on bare earth
  for (let i = 0; i < 42; i++) {
    const a = -Math.PI * 0.96 + (i / 41) * Math.PI * 0.92 + r(0.04, -0.04);
    const dist = r(275, 130);
    const x = Math.cos(a) * dist * 1.15, z = Math.sin(a) * dist;
    if (z > -105 && Math.abs(x) < 115) continue;
    const w = r(26, 12), d = r(24, 12), h = r(44, 16), sk = i % 4;
    pushBox(sk, x, 0, h, z, w, d, r(0.18, -0.18));
    if (r() < 0.45) pushBox(4, x, h, h + r(4, 1.8), z, w * 0.45, d * 0.45);
  }

  buckets.forEach((geos, i) => {
    if (!geos.length) return;
    const mesh = new THREE.Mesh(mergeGeometries(geos), skins[i]);
    mesh.matrixAutoUpdate = false;
    out.add(mesh);
    for (const g of geos) g.dispose();
  });
  return out;
}

function hills(r) {
  const out = new THREE.Group();
  for (const [radius, height, color] of [[430, 30, '#77747c'], [620, 62, '#93909c']]) {
    const g = new THREE.CylinderGeometry(radius, radius, 1, 160, 1, true), p = g.attributes.position;
    const phase = r(7);
    for (let i = 0; i < p.count; i++) {
      const a = Math.atan2(p.getZ(i), p.getX(i));
      p.setY(i, p.getY(i) > 0 ? height * (0.55 + 0.25 * Math.sin(a * 3 + phase) + 0.14 * Math.sin(a * 11 + phase * 3) + 0.06 * Math.sin(a * 29)) : -2);
    }
    out.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, side: THREE.BackSide, fog: false, transparent: true, opacity: 0.75 })));
  }
  return out;
}

/** signs and painted windows: the picture fills the face once */
export function fitUVs(geo, list) {
  const p = geo.attributes.position, uv = geo.attributes.uv, n = geo.attributes.normal, idx = geo.index;
  for (const [t0, t1, part] of geo.userData.ranges) {
    if (part.k === 'raw') continue;
    const b = new THREE.Box3();
    const ids = new Set();
    for (let i = t0 * 3; i < t1 * 3; i++) ids.add(idx.getX(i));
    for (const i of ids) b.expandByPoint(new THREE.Vector3().fromBufferAttribute(p, i));
    const s = b.getSize(new THREE.Vector3()), flatX = s.x < s.z;
    for (const i of ids) {
      const facing = flatX ? n.getX(i) : n.getZ(i);
      let u = flatX ? (b.max.z - p.getZ(i)) / s.z : (p.getX(i) - b.min.x) / s.x;
      if (facing < -0.5) u = 1 - u;
      uv.setXY(i, u, (p.getY(i) - b.min.y) / s.y);
    }
  }
  uv.needsUpdate = true;
}

function trees(r, detail, skip = null) {
  const leaf = canvasTexture(256, 256, (g) => {
    const rr = seeded(5);
    for (let i = 0; i < 170; i++) {
      const a = rr(7), d = Math.sqrt(rr()) * 110;
      const x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d;
      g.save(); g.translate(x, y); g.rotate(rr(7));
      const l = 150 + rr(105);
      g.fillStyle = `rgb(${l},${l},${l})`;
      g.beginPath(); g.ellipse(0, 0, 13, 6, 0, 0, 7); g.fill();
      g.restore();
    }
  }, { repeat: false });
  const spots = [
    [-28, 24, 1.1], [-9, 49, 1.05], [9, 49, 0.9], [-27, 49, 1.15], [27, 49, 1], [43, 49, 0.95], [-23, -19, 1.2], [-42, 6, 1.4], [-43, -8, 1.2], [38, -12, 1.3], [39, 3, 1.1], [37, 22, 0.9],
    [-52, -30, 1.6], [-22, -36, 1.4], [-10, -40, 1.7], [6, -34, 1.3], [20, -38, 1.5], [36, -34, 1.2], [55, -30, 1.5], [70, 20, 1.6], [-62, 18, 1.7],
  ];
  for (let i = 0; i < 70; i++) { const a = r(6.283), d = r(150, 85); spots.push([Math.cos(a) * d, Math.sin(a) * d, r(2.2, 1.2)]); }
  const trunkGeos = [], cards = [];
  for (const [x, z, s] of spots) {
    if (skip && skip(x, z, 2.5)) continue;
    const trunk = new THREE.CylinderGeometry(0.11 * s, 0.22 * s, 3 * s, 7);
    trunk.translate(x, 1.5 * s, z);
    trunkGeos.push(trunk);
    for (let k = 0; k < 5; k++) {
      const a = k * 1.3 + r(1), l = 1.8 * s, br = new THREE.CylinderGeometry(0.03 * s, 0.08 * s, l, 5);
      br.translate(0, l / 2, 0); br.rotateZ(r(1.0, 0.4)); br.rotateY(a); br.translate(x, (2.1 + k * 0.25) * s, z);
      trunkGeos.push(br);
    }
    const far = Math.hypot(x, z) > 70;
    const hue = r(0.19, 0.11), lum = r(0.26, 0.19);
    for (let i = 0; i < (far ? 60 : 320) * (detail < 1 ? 0.2 : 1); i++) {
      const u = r(1, -1), a = r(6.283), d = Math.pow(r(), 0.35), f = Math.sqrt(1 - u * u);
      const lobe = 1 + Math.sin(a * 3 + s * 7) * 0.18 + Math.sin(u * 5 + a * 2) * 0.12;
      const dir = new THREE.Vector3(f * Math.cos(a), u, f * Math.sin(a));
      cards.push({ p: new THREE.Vector3(x, 4.1 * s, z).addScaledVector(dir, d * lobe * 2.2 * s).setY(4.1 * s + u * d * 1.7 * s), dir, size: (far ? 1.3 : 0.62) * s * r(1.3, 0.8), color: new THREE.Color().setHSL(hue + r(0.03, -0.03), 0.42, lum * (0.7 + 0.5 * Math.max(0, u * 0.5 + 0.5))) });
    }
  }
  const out = new THREE.Group();
  const trunks = new THREE.Mesh(mergeGeometries(trunkGeos), new THREE.MeshStandardMaterial({ color: '#4a3b30', roughness: 0.9 }));
  trunks.castShadow = trunks.receiveShadow = true;
  out.add(trunks);
  const quad = new THREE.PlaneGeometry(1, 1);
  const mat = new THREE.MeshStandardMaterial({ map: leaf, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.75 });
  // light every leaf as part of its round crown, from both sides
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 crown;').replace('#include <defaultnormal_vertex>', 'vec3 transformedNormal = normalMatrix * crown;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * 0.12;');
  };
  const leaves = new THREE.InstancedMesh(quad, mat, cards.length);
  const crown = new Float32Array(cards.length * 3);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3();
  cards.forEach((c, i) => {
    q.setFromEuler(e.set(r(3.14, -3.14), r(3.14, -3.14), r(3.14, -3.14)));
    leaves.setMatrixAt(i, m.compose(c.p, q, sc.setScalar(c.size)));
    leaves.setColorAt(i, c.color);
    c.dir.clone().setY(c.dir.y * 0.7 + 0.35).normalize().toArray(crown, i * 3);
  });
  quad.setAttribute('crown', new THREE.InstancedBufferAttribute(crown, 3));
  leaves.castShadow = leaves.receiveShadow = true;
  out.add(leaves);
  return out;
}
