// The demolition site around Harbour House: street, car park, neighbours, fence, machines, trees and the town behind.
import * as THREE from 'three';
import { ConvexGeometry } from 'three/examples/jsm/geometries/ConvexGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { box, bar, raw, merge, seeded } from './geo.js';
import { canvasTexture } from './materials.js';
import { buildTrees, buildSightlines } from './world/trees.js';
import { buildGroundDetails } from './world/ground.js';

export function buildSite(M, { detail = 1, building = null, goal = 'footprint' } = {}) {
  const isHarbour = !building || building.id === 'harbour-house';
  const towerHeight = building?.grid?.levels?.at(-1) ?? (building?.grid?.storeys ?? 6) * (building?.grid?.height ?? 3.2);
  const isSkyscraper = !!building && (!!building.belts || towerHeight >= 110);
  const r = seeded(7), parts = [];
  const treeControllers = [];
  const allBuildings = [];
  const allRoads = [];
  const roadDetails = [];
  const lawnPatches = [];
  const allZones = Object.values(building?.zones ?? {}).map((z) => ({ x0: z.x0, x1: z.x1, z0: z.z0, z1: z.z1 }));
  const sightlines = buildSightlines(building);
  if (building?.grid) {
    allBuildings.push({ x0: building.grid.x[0] - 1.5, x1: building.grid.x.at(-1) + 1.5, z0: building.grid.z[0] - 1.5, z1: building.grid.z.at(-1) + 1.5 });
  } else {
    allBuildings.push({ x0: -16.5, x1: 16.5, z0: -8, z1: 8 });
  }
  for (const n of building?.neighbours ?? []) {
    allBuildings.push({ x0: n.x0, x1: n.x1, z0: n.z0, z1: n.z1, goals: n.goals ?? null });
  }
  const regBuilding = (x0, z0, x1, z1, goals = null) => allBuildings.push({ x0, x1, z0, z1, goals });
  const regRoad = (x0, z0, x1, z1, meta = null) => {
    allRoads.push({ x0, x1, z0, z1 });
    if (meta) roadDetails.push({ x0, x1, z0, z1, ...meta });
  };
  const regLawn = (x0, z0, x1, z1, y = 0) => lawnPatches.push({ x0, x1, z0, z1, y });
  const makeTrees = (spots, shrubSpots = [], extraSkip = null, activeGoal = null) => {
    const bList = activeGoal
      ? allBuildings.filter((b) => !b.goals || b.goals.includes(activeGoal))
      : allBuildings;
    const ctrl = buildTrees(M, r, {
      detail,
      spots,
      shrubSpots,
      obstacles: { buildings: bList, roads: allRoads, zones: allZones, sightlines, extraSkip },
    });
    treeControllers.push({ ctrl, goals: activeGoal ? [activeGoal] : null });
    return ctrl.group;
  };
  const attachTreeApi = (grp, dmg) => {
    const shockFn = (x = 0, z = 0, power = 1, time = null) => {
      for (const tc of treeControllers) tc.ctrl.shock(x, z, power, time);
    };
    grp.shock = shockFn;
    grp.userData.shock = shockFn;
    const origReset = dmg?.reset?.bind(dmg);
    if (dmg && origReset) {
      dmg.reset = () => {
        origReset();
        for (const tc of treeControllers) tc.ctrl.reset();
      };
    }
    grp.userData.treeMeta = {
      getTrees: (g = null) => treeControllers
        .filter((tc) => !g || !tc.goals || tc.goals.includes(g))
        .flatMap((tc) => tc.ctrl.placed),
      buildings: allBuildings,
      roads: allRoads,
      zones: allZones,
      sightlines,
    };
  };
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

  if (isSkyscraper) {
    // ---------------- Skyscraper civic district: goal-gated paved square (+20m office blocks) vs lush park (+pond & boat house), skyline lower than the tower
    const pave = (x0, z0, x1, z1, y = 0.08, tint = null, into = parts) => slab(x0, z0, x1, z1, y, 'paving', tint ? { t: tint } : { t: shade(0.06) }, into);
    const lampPost = (x, z, armX = 0, armZ = 0, into = parts) => {
      add(bar([x, 0.08, z], [x, 6.8, z], 0.085, 'skySteel'), into);
      if (armX || armZ) {
        add(bar([x, 6.75, z], [x + armX, 7.05, z + armZ], 0.045, 'skySteel'), into);
        add(box(x + armX - 0.22, 6.94, z + armZ - 0.22, x + armX + 0.22, 7.12, z + armZ + 0.22, 'skySteel'), into);
        add(box(x + armX - 0.16, 6.88, z + armZ - 0.16, x + armX + 0.16, 6.95, z + armZ + 0.16, 'lamp'), into);
      } else {
        for (const dx of [-0.75, 0.75]) {
          add(bar([x, 6.75, z], [x + dx, 7.05, z], 0.04, 'skySteel'), into);
          add(box(x + dx - 0.2, 6.94, z - 0.2, x + dx + 0.2, 7.12, z + 0.2, 'skySteel'), into);
          add(box(x + dx - 0.15, 6.88, z - 0.15, x + dx + 0.15, 6.95, z + 0.15, 'lamp'), into);
        }
      }
    };
    const bench = (x, z, alongZ, into = parts) => {
      const sx = alongZ ? 0.56 : 2.2, sz = alongZ ? 2.2 : 0.56;
      add(box(x - sx / 2, 0.44, z - sz / 2, x + sx / 2, 0.54, z + sz / 2, 'wood', { t: 0x9b7454 }), into);
      for (const s of [-0.72, 0.72]) {
        const lx = alongZ ? x : x + s, lz = alongZ ? z + s : z;
        add(box(lx - 0.08, 0.08, lz - 0.24, lx + 0.08, 0.44, lz + 0.24, 'skySteel'), into);
      }
    };

    // Urban base pavement & continuous boulevard grid around the central civic parcel (x in [-64, 64], z in [-42, 132])
    slab(-460, -460, 460, 460, -0.06, 'paving', { t: 0xb7b5ae });
    const nsAves = [[-228, -216], [-152, -140], [-76, -64], [64, 76], [140, 152], [216, 228]];
    const ewAves = [[-214, -202], [-134, -122], [-54, -42], [132, 144], [210, 222]];
    for (const [xa, xb] of nsAves) {
      regRoad(xa, -320, xb, 310, Math.abs(xa) <= 90 ? { axis: 'z', y: 0.02, curbY: 0.15 } : null);
      slab(xa, -320, xb, 310, 0.02, 'asphalt');
      slab(xa - 0.35, -320, xa, 310, 0.14, 'paving', { t: 0x9c988f });
      slab(xb, -320, xb + 0.35, 310, 0.14, 'paving', { t: 0x9c988f });
      const xm = (xa + xb) / 2;
      for (let z = -260; z < 280; z += 8) {
        if (ewAves.some(([za, zb]) => z + 3 > za - 2 && z < zb + 2)) continue;
        slab(xm - 0.11, z, xm + 0.11, z + 3.2, 0.028, 'line', { t: 0xdedbd0 });
      }
    }
    for (const [za, zb] of ewAves) {
      regRoad(-320, za, 320, zb, za >= -60 && za <= 150 ? { axis: 'x', y: 0.024, curbY: 0.15 } : null);
      slab(-320, za, 320, zb, 0.024, 'asphalt');
      slab(-320, za - 0.35, 320, za, 0.14, 'paving', { t: 0x9c988f });
      slab(-320, zb, 320, zb + 0.35, 0.14, 'paving', { t: 0x9c988f });
      const zm = (za + zb) / 2;
      for (let x = -260; x < 260; x += 8) {
        if (nsAves.some(([xa, xb]) => x + 3 > xa - 2 && x < xb + 2)) continue;
        slab(x, zm - 0.11, x + 3.2, zm + 0.11, 0.032, 'line', { t: 0xdedbd0 });
      }
    }
    // Crosswalks framing the front civic boulevard
    for (const cx of [-70, 70]) {
      for (const cz of [131.2, 144.8, -41.2, -54.8]) {
        for (let k = -4; k <= 4; k++) slab(cx + k * 0.9 - 0.25, cz - 1.1, cx + k * 0.9 + 0.25, cz + 1.1, 0.035, 'line', { t: 0xe4e0d4 });
      }
    }
    // Broad open civic greenway south of z=144 so low street-level cameras looking up at the 150 m tower stay 100% unobstructed
    slab(-63, 145, 63, 209, 0.07, 'grass', { t: 0x678f3a });
    pave(-28, 144.5, 28, 209.5, 0.1, 0xd4d0c7);
    slab(-63, 223, 63, 300, 0.07, 'grass', { t: 0x678f3a });
    pave(-28, 222.5, 28, 300, 0.1, 0xd4d0c7);

    // Shared clean granite podium right under the skyscraper + subtle demolition water cannon & entrance cones
    pave(-15.5, -15.5, 15.5, 15.5, 0.06, 0xd8d5ce);
    pave(-15.5, -15.5, 15.5, -14.7, 0.075, 0x9aa0a6);
    pave(-15.5, 14.7, 15.5, 15.5, 0.075, 0x9aa0a6);
    pave(-15.5, -15.5, -14.7, 15.5, 0.075, 0x9aa0a6);
    pave(14.7, -15.5, 15.5, 15.5, 0.075, 0x9aa0a6);
    {
      // water cannon parked neatly on the right forecourt corner (matches fx.js spray origin)
      const wx = 19.5, wz = 22.5;
      add(box(wx - 1.0, 0.48, wz - 0.55, wx + 1.0, 0.78, wz + 0.55, 'paintflat', { t: 0x2f6c8f }));
      for (const dx of [-0.55, 0.55]) for (const dz of [-0.7, 0.55]) add(bar([wx + dx, 0.36, wz + dz], [wx + dx, 0.36, wz + dz + 0.16], 0.36, 'rubber'));
      add(bar([wx, 0.78, wz], [wx, 1.4, wz], 0.17, 'steel'));
      add({ ...bar([wx + 0.5, 1.55, wz + 0.65], [wx - 0.5, 2.08, wz - 0.65], 0.58, 'paintflat', { t: 0xd8d5c8 }), r1: 0.46, seg: 20, open: true });
    }
    // Avenue lamps along flanking boulevards
    for (let z = -30; z <= 122; z += 26) {
      lampPost(-62.5, z, -1.3, 0);
      lampPost(62.5, z, 1.3, 0);
    }

    // Surrounding mid-rise modern city district (strictly outside x in [-76, 76], z in [-54, 144] and clear of the front sightline)
    const { group: cityBlocks, treeSpots: outerTrees, bldgBoxes: skyBoxes } = buildSkyscraperDistrict(M, r, detail, { nsAves, ewAves, slab, pave, shade });
    for (const b of skyBoxes) regBuilding(b.x0, b.z0, b.x1, b.z1);
    group.add(mergeGroup(parts));
    group.add(cityBlocks);
    group.add(hills(r));
    // Skyline strictly lower than the 150 m skyscraper so the target tower dominates the city
    group.add(city(towerHeight * 0.70));
    group.add(makeTrees(outerTrees));
    group.add(buildGroundDetails(M, r, {
      detail,
      roads: roadDetails,
      lawns: [{ x0: -63, x1: -28, z0: 145, z1: 209, y: 0.07 }, { x0: 28, x1: 63, z0: 145, z1: 209, y: 0.07 }],
      treeBases: treeControllers.flatMap((tc) => tc.ctrl.placed),
      excludeBoxes: [...allBuildings, ...allRoads],
    }));

    // ---------------- Goal-gated places & neighbours
    const goalGroups = [];
    const goals = Object.keys(building.zones ?? {});
    const squareGoal = goals.find((g) => g !== 'gap') ?? 'sections-down';
    const parkGoal = goals.find((g) => g === 'gap') ?? 'gap';

    // Place 1: Job `square` — grand paved civic square with granite bands, trees in planters, benches & lamps
    {
      const sp = [], sqTrees = [];
      // Main paved civic square + flanking sidewalks around the office blocks
      pave(-63.5, -41.5, 63.5, 131.5, 0.04, 0xd4d0c7, sp);
      // Warm light granite central plaza (matches square zone [-27, 27] with crisp decorative architectural border)
      pave(-34, -34, 34, 42, 0.055, 0xdedad1, sp);
      // Dark architectural stone inlay strips giving plaza rhythm & scale
      for (const u of [-27, -18, 18, 27]) {
        pave(u - 0.35, -34, u + 0.35, 42, 0.068, 0x9ea2a7, sp);
        pave(-34, u - 0.35, 34, u + 0.35, 0.068, 0x9ea2a7, sp);
      }
      // Subtle front civic approach strips & side lawns south of the office blocks (z = 42..130)
      slab(-62, 44, -29, 129, 0.06, 'grass', { t: 0x628b36 }, sp);
      slab(29, 44, 62, 129, 0.06, 'grass', { t: 0x628b36 }, sp);
      pave(-29, 42, 29, 131.5, 0.055, 0xd8d4cb, sp);
      for (const u of [-20, -10, 10, 20]) pave(u - 0.25, 42, u + 0.25, 131, 0.066, 0xa8acb0, sp);
      // Clear sightline corridor from the low 3/4 street/home camera (-47, 102) to the tower so no foreground tree blocks the tower
      const inSight = (x, z) => z > 30 && z < 116 && Math.abs(x - (-47 * (z / 102))) < 15;
      // Raised stone planter beds with plaza trees, benches & modern double-head lamps around the square edges
      const planter = (x, z, s = 1.15) => {
        if (inSight(x, z)) return;
        add(box(x - 1.9, 0.04, z - 1.9, x + 1.9, 0.56, z + 1.9, 'stone', { t: 0xd6d1c8 }), sp);
        add(box(x - 1.55, 0.5, z - 1.55, x + 1.55, 0.58, z + 1.55, 'grass', { t: 0x567f30 }), sp);
        sqTrees.push([x, z, s]);
      };
      for (const z of [-26, -12, 12, 26]) {
        planter(-31.2, z, r(1.22, 0.96));
        planter(31.2, z, r(1.22, 0.96));
      }
      for (const x of [-24, -10, 10, 24]) planter(x, -36.5, r(1.25, 1.0));
      for (const z of [46, 66, 86, 106, 122]) {
        planter(-31.5, z, r(1.3, 1.0));
        planter(31.5, z, r(1.3, 1.0));
        const lx = -48 + r(4, -4), lz = z + r(4, -4);
        if (!inSight(lx, lz)) sqTrees.push([lx, lz, r(1.45, 1.1)]);
        sqTrees.push([48 + r(4, -4), z + r(4, -4), r(1.45, 1.1)]);
      }
      // Plaza benches & sleek lamps framing the square & promenade
      for (const z of [-19, 0, 19]) { bench(-28.8, z, true, sp); bench(28.8, z, true, sp); }
      for (const z of [-28, -6, 18, 38, 60, 82, 104, 124]) {
        lampPost(-28.4, z, 0, 0, sp);
        lampPost(28.4, z, 0, 0, sp);
      }
      for (const x of [-18, 18]) lampPost(x, -31.5, 0, 0, sp);

      const sg = mergeGroup(sp);
      const sqShrubs = [];
      for (const z of [-26, -12, 12, 26, 46, 66, 86, 106, 122]) {
        sqShrubs.push([31.2, z, 1.05], [-31.2, z, 1.05]);
      }
      sg.add(makeTrees(sqTrees, sqShrubs, null, squareGoal));
      sg.userData.goals = [squareGoal];
      group.add(sg);
      goalGroups.push(sg);
    }

    // Place 2: Job `park` — lush green lawn, curved/framing stone paths, park trees, shimmering pond & wooden jetty
    {
      const pp = [], pkTrees = [];
      // Broad manicured green park lawn filling the entire civic parcel around the tower forecourt
      slab(-63.5, -41.5, 63.5, 131.5, 0.04, 'grass', { t: 0x5f8f34 }, pp);
      // Clean granite terrace around the tower footprint
      pave(-22, -22, 22, 15.5, 0.058, 0xd8d4cb, pp);
      // Perimeter & lakeside stone paths framing the open central landing meadow (x in [-27, 27], z in [0, 87])
      pave(-31.5, -22, -27.5, 89, 0.072, 0xddd7c9, pp);
      pave(27.5, -22, 31.5, 89, 0.072, 0xddd7c9, pp);
      pave(-62, 12, 62, 15.5, 0.072, 0xddd7c9, pp);
      pave(-58, 84.5, 58, 88.5, 0.075, 0xddd7c9, pp); // lakeside promenade along near pond edge
      pave(-40, 85, -35.5, 124, 0.072, 0xddd7c9, pp);
      pave(35.5, 85, 40, 124, 0.072, 0xddd7c9, pp);
      pave(-40, 118.5, 40, 122.5, 0.072, 0xddd7c9, pp); // path behind boat house
      // Diagonal park paths connecting the flanking avenues into the meadow walks
      for (const sx of [-1, 1]) {
        for (let k = 0; k < 10; k++) {
          const t = k / 9, px = sx * (30 + t * 32), pz = 48 + t * 18;
          add({ k: 'box', c: [px, 0.02, pz], s: [4.2, 0.12, 3.6], ry: sx * -0.5, m: 'paving', t: 0xddd7c9 }, pp);
        }
      }
      // Shimmering park pond (z = 88.2..105.5, x = -35..35) with open 4-sided stone coping rim & bright sky-reflecting water
      add(box(-34.6, 0.02, 88.6, 34.6, 0.12, 105.0, 'water', { t: 0xffffff, skip: [3] }), pp);
      add(box(-35.4, 0.02, 87.9, 35.4, 0.18, 88.7, 'stone', { t: 0xd0cabd }), pp);
      add(box(-35.4, 0.02, 104.9, 35.4, 0.18, 105.7, 'stone', { t: 0xd0cabd }), pp);
      add(box(-35.4, 0.02, 88.7, -34.5, 0.18, 104.9, 'stone', { t: 0xd0cabd }), pp);
      add(box(34.5, 0.02, 88.7, 35.4, 0.18, 104.9, 'stone', { t: 0xd0cabd }), pp);
      // Timber boardwalk along the near edge of the pond + wooden jetty piers from the boat house
      add(box(-24, 0.08, 87.6, 24, 0.24, 89.2, 'wood', { t: 0x9b7654 }), pp);
      for (const jx of [-13.5, 13.5]) {
        add(box(jx - 1.3, 0.14, 93.2, jx + 1.3, 0.28, 100.2, 'wood', { t: 0x96704e }), pp);
        for (const pz of [93.6, 96.4, 99.0]) for (const dx of [-1.05, 1.05]) add(bar([jx + dx, 0.02, pz], [jx + dx, 0.58, pz], 0.1, 'wood', { t: 0x6b4d36 }), pp);
      }
      // Two moored wooden rowboats floating beside the boat house piers
      for (const [bx, bz, ry, col] of [[-8.2, 94.8, 0.22, 0xc94f3a], [9.4, 95.2, -0.18, 0xe8e2d2]]) {
        add({ k: 'box', c: [bx, 0.24, bz], s: [1.4, 0.32, 3.6], ry, m: 'paintflat', t: col }, pp);
        add({ k: 'box', c: [bx, 0.36, bz], s: [1.1, 0.14, 2.8], ry, m: 'wood', t: 0xb68d66 }, pp);
      }
      // Park lamps & benches along the paths and lakeside promenade
      for (const z of [24, 44, 64, 82]) {
        lampPost(-32.2, z, 0.8, 0, pp);
        lampPost(32.2, z, -0.8, 0, pp);
        bench(-32.4, z + 6, true, pp);
        bench(32.4, z + 6, true, pp);
      }
      for (const x of [-20, -6, 6, 20]) bench(x, 86.2, false, pp);
      for (const x of [-28, 28]) lampPost(x, 85.4, 0, 0.8, pp);

      // Rich organic park tree groves on the flanks & behind the pond (central landing meadow x in [-27, 27] & low camera sightline stay open!)
      const inSight = (x, z) => z > 30 && z < 116 && Math.abs(x - (-47 * (z / 102))) < 15;
      for (let z = -30; z <= 120; z += 18) {
        for (const sx of [-1, 1]) {
          const innerX = z > 84 && z < 118 ? 42 : 35;
          const x1 = sx * (innerX + r(6, 0)), z1 = z + r(5, -5), s1 = r(1.65, 1.15);
          if (!inSight(x1, z1)) pkTrees.push([x1, z1, s1]);
          const x2 = sx * (51 + r(9, 0)), z2 = z + r(5, -5), s2 = r(1.85, 1.25);
          if (!inSight(x2, z2)) pkTrees.push([x2, z2, s2]);
        }
      }
      for (let x = -30; x <= 30; x += 15) {
        pkTrees.push([x + r(3, -3), -32 + r(4, -4), r(1.65, 1.2)]);
        if (Math.abs(x) > 16) pkTrees.push([x + r(3, -3), 124 + r(3, -2), r(1.55, 1.1)]);
      }

      const pg = mergeGroup(pp);
      const pkShrubs = [];
      for (let z = -24; z <= 116; z += 14) {
        pkShrubs.push([33.5, z + r(4, -4), r(1.3, 0.8)], [-33.5, z + r(4, -4), r(1.3, 0.8)]);
        pkShrubs.push([46 + r(6, -6), z + r(5, -5), r(1.4, 0.85)], [-46 + r(6, -6), z + r(5, -5), r(1.4, 0.85)]);
      }
      const inPond = (x, z, rad) => x > -36 - rad && x < 36 + rad && z > 87 - rad && z < 106.5 + rad;
      pg.add(makeTrees(pkTrees, pkShrubs, inPond, parkGoal));
      pg.add(buildGroundDetails(M, r, {
        detail,
        roads: [],
        lawns: [{ x0: -62, x1: 62, z0: -40, z1: 130, y: 0.045 }],
        treeBases: treeControllers.at(-1)?.ctrl.placed ?? [],
        excludeBoxes: [...allBuildings, ...allRoads, { x0: -23, x1: 23, z0: -23, z1: 16 }, { x0: -36, x1: 36, z0: 84, z1: 107 }, { x0: -32, x1: -27, z0: -22, z1: 89 }, { x0: 27, x1: 32, z0: -22, z1: 89 }],
      }));
      pg.userData.goals = [parkGoal];
      group.add(pg);
      goalGroups.push(pg);
    }

    // ---------------- Data-driven neighbours (strictly goal-gated via activeNeighbours / n.goals)
    for (const n of building.neighbours ?? []) {
      const np = [];
      const { x0, x1, z0, z1, height: h } = n;
      const w = x1 - x0, d = z1 - z0, xm = (x0 + x1) / 2, zm = (z0 + z1) / 2;
      if (h >= 15) {
        // 20 m contemporary commercial office block (6 storeys, crisp limestone panels & continuous glass ribbon bands)
        const tint = xm < 0 ? 0xeae5dc : 0xdfe4e8;
        const innerFace = xm < 0 ? 'x' : 'x-', innerX = xm < 0 ? x1 : x0;
        add(box(x0, 0, z0, x1, h, z1, 'panel', { t: tint }), np);
        // Dark glazed ground-floor entrance arcade facing the square
        const floors = Math.max(3, Math.round(h / 3.3));
        const fh = h / floors;
        add(box(x0 - 0.08, 0, z0 - 0.08, x1 + 0.08, fh, z1 + 0.08, 'skySteel'), np);
        add(box(x0 - 0.12, 0.15, z0 + 1.2, x1 + 0.12, fh - 0.35, z1 - 1.2, 'lobbyGlass'), np);
        add(box(innerX + (xm < 0 ? 0.02 : -2.2), fh - 0.3, zm - 4.5, innerX + (xm < 0 ? 2.2 : -0.02), fh - 0.08, zm + 4.5, 'skySteel'), np);
        add(box(innerX + (xm < 0 ? 0.08 : -2.0), fh - 0.35, zm - 4.2, innerX + (xm < 0 ? 2.0 : -0.08), fh - 0.29, zm + 4.2, 'lobbyGlow'), np);
        // Continuous horizontal glass window ribbons + vertical alu mullions on upper floors
        for (let fl = 1; fl < floors; fl++) {
          const y0 = fl * fh + 0.85, y1 = (fl + 1) * fh - 0.35;
          add(box(x0 - 0.06, y0, z0 + 0.4, x1 + 0.06, y1, z1 - 0.4, 'towerGlass', { t: 0xdbe9f2 }), np);
          add(box(x0 + 0.4, y0, z0 - 0.06, x1 - 0.4, y1, z1 + 0.06, 'towerGlass', { t: 0xdbe9f2 }), np);
          add(box(x0 - 0.12, (fl + 1) * fh - 0.32, z0 - 0.12, x1 + 0.12, (fl + 1) * fh + 0.04, z1 + 0.12, 'alu'), np);
        }
        // Crisp vertical pilasters along long sides
        for (let z = z0 + 4; z < z1 - 2; z += 6) {
          add(box(x0 - 0.14, fh, z - 0.24, x0 + 0.1, h, z + 0.24, 'panel', { t: tint }), np);
          add(box(x1 - 0.1, fh, z - 0.24, x1 + 0.14, h, z + 0.24, 'panel', { t: tint }), np);
        }
        // Roof parapet + louvered rooftop mechanical penthouse
        add(box(x0 - 0.15, h, z0 - 0.15, x1 + 0.15, h + 0.85, z1 + 0.15, 'panel', { t: tint }), np);
        add(box(x0 - 0.2, h + 0.85, z0 - 0.2, x1 + 0.2, h + 1.05, z1 + 0.2, 'alu'), np);
        add(box(xm - w * 0.26, h + 0.2, zm - d * 0.26, xm + w * 0.26, h + 2.8, zm + d * 0.26, 'louvre'), np);
      } else {
        // Lakeside Boat House (stone plinth, warm timber facade, boat slips, veranda deck over the pond & gabled slate roof)
        add(box(x0 - 0.3, 0, z0 - 2.6, x1 + 0.3, 0.36, z1 + 0.4, 'wood', { t: 0x8f6b4a }), np); // waterside timber deck
        for (let px = x0 + 1; px <= x1 - 1; px += 4.2) add(bar([px, -0.1, z0 - 2.3], [px, 0.4, z0 - 2.3], 0.14, 'wood', { t: 0x5c422c }), np);
        add(box(x0, 0.3, z0, x1, 2.2, z1, 'stone', { t: 0xd8d0c0 }), np);
        add(box(x0, 2.2, z0, x1, h, z1, 'wood', { t: 0xa67a54 }), np);
        // Timber corner posts & cornice eaves trim
        add(box(x0 - 0.2, h - 0.28, z0 - 0.2, x1 + 0.2, h + 0.12, z1 + 0.2, 'enamel', { t: 0xede7d8 }), np);
        // Broad gabled slate roof + central clerestory lantern cupola
        gable(x0 - 0.4, z0 - 0.5, x1 + 0.4, z1 + 0.5, h, h + 3.0, 'slate', 'x', np);
        add(box(xm - 3.2, h + 1.5, zm - 1.8, xm + 3.2, h + 4.0, zm + 1.8, 'enamel', { t: 0xeae4d6 }), np);
        add(box(xm - 2.8, h + 2.5, zm - 1.86, xm + 2.8, h + 3.6, zm + 1.86, 'glass'), np);
        gable(xm - 3.5, zm - 2.1, xm + 3.5, zm + 2.1, h + 4.0, h + 5.1, 'slate', 'x', np);
        // 3 wide boat-bay doors facing the pond (z-) + upper veranda windows on both z- (pond) and z+ (park/street)
        for (let k = -1; k <= 1; k++) {
          const bx = xm + k * 9.5;
          add(box(bx - 2.6, 0.35, z0 - 0.12, bx + 2.6, 3.6, z0 + 0.08, 'dark'), np);
          add(box(bx - 2.4, 0.4, z0 - 0.14, bx - 0.1, 3.5, z0 - 0.04, 'paint', { t: 0x2c4e58 }), np);
          add(box(bx + 0.1, 0.4, z0 - 0.14, bx + 2.4, 3.5, z0 - 0.04, 'paint', { t: 0x2c4e58 }), np);
          add(box(bx - 2.8, 3.6, z0 - 0.2, bx + 2.8, 3.9, z0 + 0.1, 'enamel', { t: 0xeee8d8 }), np);
        }
        // Veranda awning/balcony rail facing pond (z-)
        add(box(x0 + 0.4, 3.95, z0 - 2.2, x1 - 0.4, 4.12, z0 + 0.05, 'wood', { t: 0x8a6444 }), np);
        add(box(x0 + 0.4, 4.95, z0 - 2.18, x1 - 0.4, 5.05, z0 - 2.08, 'enamel', { t: 0xeee8d8 }), np);
        for (let px = x0 + 0.6; px <= x1 - 0.6; px += 3.4) add(box(px - 0.09, 0.36, z0 - 2.18, px + 0.09, 5.05, z0 - 2.0, 'enamel', { t: 0xeee8d8 }), np);
        // Sunlit windows on both pond side (z-) and street side (z+) + BOAT HOUSE sign on both faces
        for (let x = x0 + 2.2; x + 2.4 < x1; x += 4.8) {
          win(x, 4.7, z0, 2.2, 2.0, 'z-', 'enamel', np);
          win(x, 4.7, z1, 2.2, 2.0, 'z', 'enamel', np);
          win(x, 1.3, z1, 2.2, 2.1, 'z', 'enamel', np);
        }
        add(box(xm - 3.6, 6.75, z0 - 0.18, xm + 3.6, 7.65, z0 - 0.04, 'boathouseSign', { fit: 'u' }), np);
        add(box(xm - 3.6, 6.75, z1 + 0.04, xm + 3.6, 7.65, z1 + 0.18, 'boathouseSign', { fit: 'u' }), np);
      }
      const ng = mergeGroup(np);
      ng.userData.goals = n.goals ?? null;
      group.add(ng);
      goalGroups.push(ng);
    }

    const damage = buildSiteDamage(M, []);
    group.add(damage.group);
    group.userData.damage = damage;
    attachTreeApi(group, damage);
    group.userData.setGoal = (g) => {
      for (const gg of goalGroups) gg.visible = !gg.userData.goals || gg.userData.goals.includes(g);
    };
    group.userData.setGoal(goal);
    return group;
  }

  if (!isHarbour && building.id === 'pencil-office') {
    // ---------------- Pencil Office: dense urban district with continuous street grid, kerbs, parks, yards, parking & instanced 3-18f blocks
    const clearZones = [
      ...(building.neighbours ?? []).map((n) => ({ x0: n.x0 - 2.5, x1: n.x1 + 2.5, z0: n.z0 - 2.5, z1: n.z1 + 2.5 })),
      ...Object.values(building.zones ?? {}).map((z) => ({ x0: z.x0 - 2, x1: z.x1 + 2, z0: z.z0 - 2, z1: z.z1 + 2 })),
      { x0: -25, x1: 25, z0: -14, z1: 84 }, // tower, strip & both flanking streets
    ];
    const inClear = (x, z, pad = 0) => clearZones.some((b) => x >= b.x0 - pad && x <= b.x1 + pad && z >= b.z0 - pad && z <= b.z1 + pad);
    const pave = (x0, z0, x1, z1, y = 0.12, tint = null) => slab(x0, z0, x1, z1, y, 'paving', tint ? { t: tint } : { t: shade(0.08) });

    // Urban base pavement (no bare grey mud expanse)
    slab(-420, -420, 420, 420, -0.05, 'paving', { t: 0xb7b3aa });

    // Demolition strip & work pad around Pencil Office
    slab(-14.2, -13.5, 14.2, 12, 0.01, 'gravel', { t: 0xc5c2ba });
    slab(-14.2, 12, 14.2, 80.5, 0.02, 'lot', { t: 0xb4b5b8 });
    // Raised kerbs framing the demolition strip and flanking sidewalks
    pave(-16, -16, -14, 84, 0.14, 0xcac6bc);
    pave(14, -16, 16, 84, 0.14, 0xcac6bc);
    pave(-16, 80.5, 16, 84, 0.14, 0xcac6bc);
    pave(-16, -16, 16, -13.5, 0.14, 0xcac6bc);
    pave(-27, -16, -24, 84, 0.14, 0xd0ccc2);
    pave(24, -16, 27, 84, 0.14, 0xd0ccc2);

    // Continuous city street grid (zero dead ends: roads extend to the outer urban horizon)
    const nsStreets = [
      [-254, -245], [-194, -185], [-134, -125], [-76, -67],
      [-24, -16], [16, 24],
      [67, 76], [125, 134], [185, 194], [245, 254],
    ];
    const ewStreets = [
      [-254, -245], [-194, -185], [-136, -127], [-80, -71],
      [-25, -16], [84, 93],
      [146, 155], [204, 213],
    ];
    for (const [xa, xb] of nsStreets) {
      regRoad(xa, -310, xb, 270, Math.abs(xa) <= 80 ? { axis: 'z', y: 0.025, curbY: 0.16 } : null);
      slab(xa, -310, xb, 270, 0.025, 'asphalt');
      slab(xa - 0.32, -310, xa, 270, 0.15, 'paving', { t: 0x9b968d });
      slab(xb, -310, xb + 0.32, 270, 0.15, 'paving', { t: 0x9b968d });
      const xm = (xa + xb) / 2;
      for (let z = -260; z < 230; z += 7.5) {
        if (ewStreets.some(([za, zb]) => z + 3 > za - 2 && z < zb + 2)) continue;
        slab(xm - 0.1, z, xm + 0.1, z + 3.0, 0.032, 'line', { t: shade(0.18) });
      }
    }
    for (const [za, zb] of ewStreets) {
      regRoad(-310, za, 310, zb, za >= -35 && za <= 105 ? { axis: 'x', y: 0.027, curbY: 0.16 } : null);
      slab(-310, za, 310, zb, 0.027, 'asphalt');
      slab(-310, za - 0.32, 310, za, 0.15, 'paving', { t: 0x9b968d });
      slab(-310, zb, 310, zb + 0.32, 0.15, 'paving', { t: 0x9b968d });
      const zm = (za + zb) / 2;
      for (let x = -260; x < 260; x += 7.5) {
        if (nsStreets.some(([xa, xb]) => x + 3 > xa - 2 && x < xb + 2)) continue;
        slab(x, zm - 0.1, x + 3.0, zm + 0.1, 0.034, 'line', { t: shade(0.18) });
      }
    }
    // Crosswalks at the four corners of the demolition strip
    for (const cx of [-20, 20]) {
      for (const cz of [83.2, 93.8, -15.2, -25.8]) {
        for (let k = -3; k <= 3; k++) slab(cx + k * 0.9 - 0.25, cz - 1.1, cx + k * 0.9 + 0.25, cz + 1.1, 0.036, 'line', { t: 0xe2dfd2 });
      }
    }

    // Site fencing, barriers, cones, van, water cannon (tucked neatly at strip edges, clear of fall path)
    fence(-14, -13, -14, 80); fence(14, -13, 14, 80); fence(-14, -13, 14, -13);
    fence(-14, 80, -4, 80); fence(4, 80, 14, 80);
    for (let x = -3.4; x < 3.8; x += 1.4) cone(x, 80);
    for (const sx of [-20, 20]) for (let k = -3; k <= 3; k++) cone(sx + k * 1.1, 84.5, 0.03);
    for (let i = 0; i < 6; i++) {
      const x = -13.2 + i * 1.8;
      hull([[x, 0.02, 78.2], [x + 1.6, 0.02, 78.2], [x, 0.02, 78.75], [x + 1.6, 0.02, 78.75], [x, 0.8, 78.38], [x + 1.6, 0.8, 78.38], [x, 0.8, 78.58], [x + 1.6, 0.8, 78.58]], 'paving', i % 2 ? 0xffffff : 0xd9a08c);
    }
    // Site van & water cannon near strip edge
    {
      const wheel = (x, y, z, rad = 0.4) => add(bar([x - 0.15, y, z], [x + 0.15, y, z], rad, 'rubber'));
      add(box(-13.4, 0.55, 22, -11.4, 2.3, 25.2, 'paintflat', { t: 0xd9dde0 }));
      add(box(-13.4, 0.55, 25.2, -11.4, 1.48, 26.4, 'paintflat', { t: 0xd9dde0 }));
      add(box(-13.3, 1.48, 25.2, -11.5, 2.15, 25.9, 'glass'));
      add(box(-13.42, 1.15, 21.99, -11.38, 1.38, 25.21, 'paintflat', { t: 0xd9661f }));
      for (const x of [-13.3, -11.5]) { wheel(x, 0.44, 22.8); wheel(x, 0.44, 25.7); }
      const wx = 11.8, wz = 22.5;
      add(box(wx - 1.0, 0.48, wz - 0.55, wx + 1.0, 0.78, wz + 0.55, 'paintflat', { t: 0x2f6c8f }));
      for (const dx of [-0.55, 0.55]) for (const dz of [-0.7, 0.55]) add(bar([wx + dx, 0.36, wz + dz], [wx + dx, 0.36, wz + dz + 0.16], 0.36, 'rubber'));
      add(bar([wx, 0.78, wz], [wx, 1.4, wz], 0.17, 'steel'));
      add({ ...bar([wx + 0.5, 1.55, wz + 0.65], [wx - 0.5, 2.08, wz - 0.65], 0.58, 'paintflat', { t: 0xd8d5c8 }), r1: 0.46, seg: 20, open: true });
    }
    // Street lamps along both strip streets and front cross-street
    for (let z = -10; z <= 76; z += 17) {
      for (const [lx, arm] of [[-24.6, 1.3], [24.6, -1.3]]) {
        add(bar([lx, 0.12, z], [lx, 6.4, z], 0.08, 'steel'));
        add(bar([lx, 6.4, z], [lx + arm, 6.75, z], 0.045, 'steel'));
        add(box(lx + arm - 0.16, 6.64, z - 0.16, lx + arm + 0.16, 6.82, z + 0.16, 'dark'));
      }
    }
    for (const lx of [-54, -30, 30, 54]) {
      add(bar([lx, 0.12, 94.2], [lx, 6.4, 94.2], 0.08, 'steel'));
      add(bar([lx, 6.4, 94.2], [lx, 6.75, 92.8], 0.045, 'steel'));
      add(box(lx - 0.16, 6.64, 92.5, lx + 0.16, 6.82, 93.0, 'dark'));
    }

    // Loose gravel chips near the tower base
    for (let i = 0; i < 240 * (detail < 1 ? 0.2 : 1); i++) {
      const x = r(13.5, -13.5), z = r(11.5, -12.5), s = r(0.18, 0.05);
      if (Math.abs(x) < 8.1 && Math.abs(z) < 8.1) continue;
      add({ k: 'box', c: [x, s * 0.2, z], s: [s * r(1.8, 0.7), s * 0.6, s], ry: r(7), rz: r(0.4, -0.4), m: 'gravel', t: shade(0.32) });
    }

    // Build dense city district (parks, yards, parking places, 3-8f town blocks, taller blocks behind, parked cars, trees)
    const { group: townGroup, treeSpots, shrubSpots: townShrubs, bldgBoxes: townBoxes } = buildPencilDistrict(M, r, detail, {
      nsStreets, ewStreets, slab, pave, shade, add,
    });
    for (const b of townBoxes) regBuilding(b.x0, b.z0, b.x1, b.z1);
    regRoad(-16, -16, 16, 84);

    group.add(mergeGroup(parts));
    group.add(townGroup);
    group.add(hills(r));
    group.add(city());

    // Detailed data-driven neighbours: left-row, right-row (5 attached varied townhouses each), and tram-depot (goal: sections)
    const goalGroups = [];
    const rowTints = [0xd69a82, 0xe2d5be, 0xc98b78, 0xd8c8a8, 0xb98574];
    for (const n of building.neighbours ?? []) {
      const np = [];
      const { x0, x1, z0, z1, height: h } = n;
      if (n.id === 'left-row' || n.id === 'right-row') {
        const segs = 5, dz = (z1 - z0) / segs, faceStrip = n.id === 'left-row' ? 'x' : 'x-', faceYard = n.id === 'left-row' ? 'x-' : 'x';
        const stripX = n.id === 'left-row' ? x1 : x0, yardX = n.id === 'left-row' ? x0 : x1;
        for (let s = 0; s < segs; s++) {
          const za = z0 + s * dz, zb = z0 + (s + 1) * dz;
          const tint = rowTints[(s + (n.id === 'right-row' ? 2 : 0)) % rowTints.length];
          const mat = s % 2 === 0 ? 'brick' : 'render';
          const sh = h - (s % 2 ? 0.35 : 0);
          add(box(x0, 0, za, x1, sh, zb, mat, { t: tint }), np);
          // Stone plinth & cornice line
          add(box(x0 - 0.06, 0, za, x1 + 0.06, 0.85, zb, 'stone', { t: 0xc9c3b8 }), np);
          add(box(x0 - 0.1, sh - 0.22, za, x1 + 0.1, sh, zb, 'stone', { t: 0xded9ce }), np);
          gable(x0, za + 0.08, x1, zb - 0.08, sh, sh + 2.5, s % 2 ? 'slate' : 'clay', 'z', np);
          add(box((x0 + x1) / 2 - 0.45, sh + 0.8, za + 2.8, (x0 + x1) / 2 + 0.45, sh + 3.2, za + 3.7, 'brick', { t: 0xa46f5c }), np);
          // Windows facing both strip street and back yard
          for (let y = 1.25; y < sh - 1.4; y += 3.0) {
            for (let z = za + 1.5; z + 1.8 < zb; z += 3.2) {
              win(stripX, y, faceStrip === 'x' ? z + 1.4 : z, 1.4, 1.55, faceStrip, 'enamel', np);
              win(yardX, y, faceYard === 'x' ? z + 1.4 : z, 1.4, 1.55, faceYard, 'enamel', np);
            }
          }
          // Ground floor shopfront/entrance trim facing strip street
          const zm = (za + zb) / 2;
          const dx = n.id === 'left-row' ? 0.06 : -0.06;
          add(box(stripX + Math.min(0, dx), 0.1, zm - 1.1, stripX + Math.max(0, dx), 2.5, zm + 1.1, 'wood', { t: 0x5c402c }), np);
        }
        // End gable windows at z1 (facing front street)
        for (let y = 1.3; y < h - 1.5; y += 3.0) {
          for (let x = x0 + 1.6; x + 1.6 < x1; x += 3.4) win(x, y, z1, 1.4, 1.55, 'z', 'enamel', np);
        }
      } else if (n.id === 'tram-depot') {
        // Industrial brick & steel tram depot with 3 arched/framed rolling doors, sawtooth skylights, and tram rails
        slab(x0 - 1, z0 - 1, x1 + 1, z1 + 12, 0.06, 'paving', { t: 0xc2beb5 }, np);
        add(box(x0, 0, z0, x1, h, z1, 'brick', { t: 0xb87f68 }), np);
        add(box(x0 - 0.15, h - 0.35, z0 - 0.15, x1 + 0.15, h + 0.25, z1 + 0.15, 'stone', { t: 0xd8d3c8 }), np);
        // 3 sawtooth skylight bays on the roof
        for (let bx = 0; bx < 3; bx++) {
          const xa = x0 + 1.0 + bx * 8.8, xb = xa + 7.8;
          hull([[xa, h + 0.1, z0 + 1.0], [xb, h + 0.1, z0 + 1.0], [xa, h + 0.1, z1 - 1.0], [xb, h + 0.1, z1 - 1.0], [xa, h + 2.3, z0 + 3.2], [xb, h + 2.3, z0 + 3.2]], 'slate', undefined, np);
          add(box(xa + 0.3, h + 0.3, z0 + 2.9, xb - 0.3, h + 2.1, z0 + 3.1, 'glass'), np);
          // Tall tram bay rolling doors on front (z1) & back (z0) + rails running to front street
          const xm = (xa + xb) / 2;
          for (const dz of [z1 + 0.04, z0 - 0.04]) {
            add(box(xm - 2.3, 0.1, dz - 0.08, xm + 2.3, 4.9, dz + 0.08, 'steel', { t: 0x3f4c54 }), np);
            add(box(xm - 2.5, 4.9, dz - 0.14, xm + 2.5, 5.25, dz + 0.14, 'stone', { t: 0xd6d1c6 }), np);
            add(box(xm - 2.1, 3.6, dz - 0.1, xm + 2.1, 4.65, dz + 0.1, 'glass'), np);
          }
          for (const rx of [xm - 0.72, xm + 0.72]) add(box(rx - 0.05, 0.06, z1, rx + 0.05, 0.12, 84, 'steel'), np);
        }
        for (let z = z0 + 1.8; z + 2.0 < z1; z += 4.2) {
          win(x0, 3.2, z, 2.0, 2.2, 'x-', 'steel', np);
          win(x1, 3.2, z + 2.0, 2.0, 2.2, 'x', 'steel', np);
        }
      } else {
        add(box(x0, 0, z0, x1, h, z1, 'brick', { t: 0xcab09c }), np);
        gable(x0, z0, x1, z1, h, h + 2.2, 'slate', (x1 - x0) >= (z1 - z0) ? 'x' : 'z', np);
      }
      const ng = mergeGroup(np);
      ng.userData.goals = n.goals ?? null;
      group.add(ng);
      goalGroups.push(ng);
    }

    group.add(makeTrees(treeSpots, townShrubs, inClear));
    group.add(buildGroundDetails(M, r, {
      detail,
      roads: roadDetails,
      lawns: [{ x0: -51, x1: -40, z0: 4, z1: 78, y: 0.08 }, { x0: 40, x1: 51, z0: 4, z1: 78, y: 0.08 }, { x0: -14, x1: 14, z0: 96, z1: 142, y: 0.08 }],
      treeBases: treeControllers.flatMap((tc) => tc.ctrl.placed),
      excludeBoxes: [...allBuildings, ...allRoads],
    }));
    const damage = buildSiteDamage(M, []);
    group.add(damage.group);
    group.userData.damage = damage;
    attachTreeApi(group, damage);
    group.userData.setGoal = (g) => {
      for (const gg of goalGroups) gg.visible = !gg.userData.goals || gg.userData.goals.includes(g);
    };
    group.userData.setGoal(goal);
    return group;
  }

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
    regRoad(-20, -14, 20, 33);
    slab(-200, frontRoadZ - 3.4, 200, frontRoadZ - 0.3, 0.13, 'paving');
    slab(-200, frontRoadZ - 0.3, 200, frontRoadZ, 0.16, 'paving', { t: 0x9a958c });
    slab(-200, frontRoadZ, 200, frontRoadZ + 9.1, 0.02, 'asphalt');
    regRoad(-200, frontRoadZ, 200, frontRoadZ + 9.1, { axis: 'x', y: 0.02, curbY: 0.16 });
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
      regLawn(x0, z0, x1, z1, -0.015);
    }
    slab(-200, -48, 200, -40, -0.01, 'asphalt');
    regRoad(-200, -48, 200, -40, { axis: 'x', y: -0.01, curbY: 0.11 });
    pave(-200, -50, 200, -48); pave(-200, -40, 200, -38.5);
    for (let x = -150; x < 150; x += 6) slab(x, -44.1, x + 2.6, -43.9, -0.002, 'line', { t: shade(0.2) });
    for (const x of [-56, 52]) {
      regRoad(x, -160, x + 8, frontRoadZ + 0.1, { axis: 'z', y: 0.002, curbY: 0.12 });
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
      add({ ...bar([x + 0.55, 1.6, z + 0.65], [x - 0.55, 2.15, z - 0.65], 0.62, 'paintflat', { t: 0xd8d5c8 }), r1: 0.5, seg: 22, open: true });
      add(bar([x + 0.38, 1.68, z + 0.45], [x + 0.32, 1.71, z + 0.38], 0.55, 'dark'));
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
      regBuilding(x, z, x + w, z + d);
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

    const brickTrees = [
      // Flanking lawn & garden groves with rich species variety (strictly checked against buildings, roads & sightlines)
      [-43, 24, 1.15, 'broad'], [-44, 6, 1.25, 'conifer'], [-44, -10, 1.15, 'tall'], [-42, -26, 1.35, 'broad'],
      [-28, -28, 1.2, 'conifer'], [-12, -29, 1.3, 'broad'], [6, -28, 1.15, 'young'], [22, -29, 1.25, 'tall'], [38, -27, 1.3, 'broad'],
      [48, -10, 1.15, 'young'], [48, 22, 1.1, 'broad'],
      [-64, 22, 1.35, 'broad'], [-65, -2, 1.4, 'conifer'], [-64, -28, 1.3, 'tall'],
      [64, 24, 1.3, 'broad'], [65, 2, 1.35, 'tall'], [64, -22, 1.4, 'conifer'],
      [-38, frontRoadZ + 17.5, 1.1, 'broad'], [-62, frontRoadZ + 17.5, 1.2, 'young'], [68, frontRoadZ + 17.5, 1.15, 'broad'],
    ];
    for (let i = 0; i < 85; i++) {
      const a = r(6.283), d = r(165, 58);
      brickTrees.push([Math.cos(a) * d, Math.sin(a) * d, r(1.65, 0.95)]);
    }
    const brickShrubs = [];
    for (let i = 0; i < 42; i++) {
      const side = i % 2;
      brickShrubs.push([side ? r(49, 45) : r(-38, -46), r(30, -34), r(1.25, 0.75)]);
    }
    for (let x = -42; x <= 42; x += 8) brickShrubs.push([x + r(2, -2), -20 + r(3, -3), r(1.2, 0.7)]);
    group.add(makeTrees(brickTrees, brickShrubs, inClear));
    group.add(buildGroundDetails(M, r, {
      detail,
      roads: roadDetails,
      lawns: lawnPatches,
      treeBases: treeControllers.flatMap((tc) => tc.ctrl.placed),
      excludeBoxes: [...allBuildings, ...allRoads],
    }));
    const damage = buildSiteDamage(M, []);
    group.add(damage.group);
    group.userData.damage = damage;
    attachTreeApi(group, damage);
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
  regRoad(-22, -16, 32, 33);
  for (let i = 0; i <= 15; i++) for (const z of [12.5, 25]) slab(-20 + i * 2.7, z, -19.9 + i * 2.7, z + 5.2, 0.022, 'line', { t: shade(0.25) });
  slab(-200, 33.5, 200, 36.6, 0.13, 'paving');
  slab(-200, 36.6, 200, 36.9, 0.16, 'paving', { t: 0x9a958c });
  slab(-200, 36.9, 200, 46, 0.02, 'asphalt');
  regRoad(-200, 36.9, 200, 46, { axis: 'x', y: 0.02, curbY: 0.16 });
  slab(-200, 46, 200, 46.3, 0.16, 'paving', { t: 0x9a958c });
  slab(-200, 46.3, 200, 50, 0.13, 'paving');
  for (let x = -120; x < 120; x += 5) slab(x, 41.4, x + 2.4, 41.55, 0.028, 'line', { t: shade(0.2) });
  slab(-200, 50, 200, 90, 0.005, 'lot', { t: 0xb9b4a8 });
  for (const x of [-12, 8, 30]) add(box(x, 0.02, 45.2, x + 0.7, 0.03, 45.8, 'dark'));
  // outside the fence: pavement with a kerb, grass, side roads, a road behind
  const pave = (x0, z0, x1, z1) => slab(x0, z0, x1, z1, 0.07, 'paving', { t: shade(0.1) });
  pave(-25, -19, 35, -16); pave(-25, -16, -22, 33.5); pave(32, -16, 35, 33.5);
  for (const [x0, z0, x1, z1] of [[-46, -39, -10, -19], [-10, -16.9, 12, -16], [12, -39, 42, -19], [35, -19, 42, 33.5], [-46, -19, -36.5, 33.5], [-36.5, 10, -25, 33.5], [-46, -90, 42, -50], [-200, -90, -66, 33], [62, -90, 200, 33], [-200, 52, 200, 57]]) {
    slab(x0, z0, x1, z1, -0.02, 'grass', { t: shade(0.12) });
    regLawn(x0, z0, x1, z1, -0.015);
  }
  slab(-200, -48, 200, -40, -0.01, 'asphalt');
  regRoad(-200, -48, 200, -40, { axis: 'x', y: -0.01, curbY: 0.11 });
  pave(-200, -50, 200, -48); pave(-200, -40, 200, -38.5);
  for (let x = -150; x < 150; x += 6) slab(x, -44.1, x + 2.6, -43.9, -0.002, 'line', { t: shade(0.2) });
  for (const x of [-56, 52]) {
    regRoad(x, -160, x + 8, 37, { axis: 'z', y: 0.002, curbY: 0.12 });
    slab(x, -160, x + 8, 37, 0.002, 'asphalt');
    slab(x - 2.4, -160, x, 33.5, 0.09, 'paving'); slab(x + 8, -160, x + 10.4, 33.5, 0.09, 'paving');
    for (let z = -150; z < 30; z += 6) slab(x + 3.9, z, x + 4.1, z + 2.6, 0.012, 'line', { t: shade(0.2) });
  }
  // natural shrubs along grass verges (rendered with real foliage sprays instead of boxy cubes)
  const harbourShrubs = [];
  for (let i = 0; i < 46; i++) {
    const side = i % 2, x = side ? r(41, 36) : r(-37, -45), z = r(30, -36);
    harbourShrubs.push([x, z, r(1.3, 0.72)]);
  }
  for (let x = 14; x <= 40; x += 6) harbourShrubs.push([x + r(1.5, -1.5), -24 + r(3, -3), r(1.25, 0.75)]);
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
  // bakery
  {
    const x0 = -34, x1 = -24, z0 = -8, z1 = 6;
    regBuilding(x0, z0, x1, z1);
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
    regBuilding(x0 - 4, z0, x1 + 1, z1);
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
    regBuilding(x, z, x + w, z + d);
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

  regBuilding(-10, -27, 12, -17);
  regBuilding(24, -15.5, 31, -12);
  const harbourTrees = [
    [-31, 20, 1.05, 'broad'], [-42, 6, 1.25, 'broad'], [-43, -8, 1.15, 'conifer'], [-43, -24, 1.2, 'tall'],
    [-21, -18, 1.05, 'young'], [38.5, -10, 1.15, 'broad'], [39, 5, 1.05, 'tall'], [38, 22, 0.95, 'young'],
    [22, -31, 1.25, 'broad'], [34, -32, 1.15, 'conifer'], [-15, -34, 1.25, 'tall'], [4, -35, 1.15, 'broad'],
    [-46, 54.5, 1.15, 'broad'], [-26, 54.5, 1.05, 'young'], [56, 54.5, 1.2, 'broad'],
    [-64, 18, 1.35, 'broad'], [-64, -12, 1.4, 'conifer'], [64, 18, 1.35, 'tall'], [64, -14, 1.3, 'broad'],
  ];
  for (let i = 0; i < 85; i++) {
    const a = r(6.283), d = r(160, 62);
    harbourTrees.push([Math.cos(a) * d, Math.sin(a) * d, r(1.75, 1.0)]);
  }
  group.add(makeTrees(harbourTrees, harbourShrubs));
  group.add(buildGroundDetails(M, r, {
    detail,
    roads: roadDetails,
    lawns: lawnPatches,
    treeBases: treeControllers.flatMap((tc) => tc.ctrl.placed),
    excludeBoxes: [...allBuildings, ...allRoads],
  }));
  const damage = buildSiteDamage(M, bakeryPanes);
  group.add(damage.group);
  group.userData.damage = damage;
  attachTreeApi(group, damage);
  group.userData.setGoal = () => {};
  return group;
}

/** The blast screens a player can buy: tall netting on scaffold between the house and each neighbour beside it. */
export function buildScreens(M, building) {
  const root = new THREE.Group(), r = seeded(63), halfW = building.grid.x.at(-1);
  for (const n of building.neighbours ?? []) {
    const side = n.x1 < -halfW ? -1 : n.x0 > halfW ? 1 : 0;
    if (!side) continue;
    // one metre in front of the neighbour, as long as its wall (a long row only where the house can throw at it)
    const x = (side < 0 ? n.x1 : n.x0) - side * 1.1, z0 = n.z0 - 1, z1 = Math.min(n.z1 + 1, n.z0 + 34);
    const bays = Math.round((z1 - z0) / 2.6), bay = (z1 - z0) / bays, lifts = Math.ceil((n.height * 1.15 + 3.6) / 2.1), high = lifts * 2.1;
    const parts = [], cloth = [[], [], [], []]; // position, colour, normal is computed, index
    const [pos, col, , idx] = cloth, back = x + side * 0.95;
    for (let k = 0; k <= bays; k++) {
      const z = z0 + k * bay;
      for (const px of [x, back]) {
        parts.push(bar([px, 0, z], [px, high + (px === x ? 0.5 : 0.1), z], 0.045, 'galv'));
        parts.push(box(px - 0.16, 0, z - 0.16, px + 0.16, 0.06, z + 0.16, 'wood'));
      }
      for (let l = 1; l <= lifts; l++) parts.push(bar([x, l * 2.1, z], [back, l * 2.1, z], 0.035, 'galv'));
      if (k % 3 === 0) parts.push(bar([back, high * 0.72, z], [back + side * 0.9, 0.05, z], 0.04, 'galv'));
    }
    for (let l = 1; l <= lifts; l++) {
      for (const px of [x, back]) parts.push(bar([px, l * 2.1, z0], [px, l * 2.1, z1], 0.035, 'galv'));
      parts.push(box(x, l * 2.1 - 0.95, z0, x + side * 0.9, l * 2.1 - 0.9, z1, 'wood'));
    }
    for (let k = 0; k < bays; k += 2) parts.push(bar([back, 0.1, z0 + k * bay], [back, Math.min(high, 6.3), z0 + (k + 1) * bay], 0.03, 'galv'));
    // the netting: one sheet per bay, tied at the poles, bellied out between them
    const front = x - side * 0.07, NU = 6, NV = lifts * 3;
    for (let k = 0; k < bays; k++) {
      const base = pos.length / 3, tint = new THREE.Color('#4a8a79').multiplyScalar(r(1.12, 0.86)), belly = r(0.24, 0.12);
      for (let v = 0; v <= NV; v++) for (let u = 0; u <= NU; u++) {
        const f = u / NU, tie = Math.abs(Math.sin((v / 3) * Math.PI)); // tied at every lift
        const out = Math.sin(f * Math.PI) * belly * (0.4 + 0.6 * tie) + Math.sin(v * 1.7 + u * 2.1 + k) * 0.025;
        pos.push(front - side * out, 0.12 + (v / NV) * (high + 0.2) - (v === NV ? Math.sin(f * Math.PI) * 0.16 : 0), z0 + (k + f) * bay);
        const c = tint.clone().multiplyScalar((v % 3 === 0 ? 0.8 : 1) * (u === 0 || u === NU ? 0.72 : 1));
        col.push(c.r, c.g, c.b);
        if (u < NU && v < NV) { const a = base + v * (NU + 1) + u; idx.push(a, a + 1, a + NU + 1, a + 1, a + NU + 2, a + NU + 1); }
      }
    }
    const g = new THREE.Group(), byMat = new Map();
    for (const p of parts) (byMat.get(p.m) ?? byMat.set(p.m, []).get(p.m)).push(p);
    for (const [name, list] of byMat) g.add(new THREE.Mesh(merge(list, undefined, true), M[name]));
    const net = new THREE.BufferGeometry();
    net.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    net.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    net.setIndex(idx);
    net.computeVertexNormals();
    g.add(new THREE.Mesh(net, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide, envMapIntensity: 0.7 })));
    for (const m of g.children) m.castShadow = m.receiveShadow = true;
    g.userData.goals = n.goals ?? null;
    root.add(g);
  }
  return root;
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
  // behind a broken pane: a dim room with a back wall, a shelf and a doorway, never plain black
  const roomTex = canvasTexture(128, 128, (g) => {
    const wall = g.createLinearGradient(0, 0, 0, 128);
    wall.addColorStop(0, '#45474a'); wall.addColorStop(0.7, '#655d52'); wall.addColorStop(0.71, '#241f1b'); wall.addColorStop(1, '#6a5a4a');
    g.fillStyle = wall; g.fillRect(0, 0, 128, 128);
    g.fillStyle = '#17181a'; g.fillRect(84, 34, 24, 56);
    g.fillStyle = '#85725c'; g.fillRect(14, 44, 46, 4); g.fillRect(14, 64, 46, 4);
    for (const [x, y, w, h, c] of [[17, 34, 7, 10, '#6b5a45'], [27, 37, 10, 7, '#55616a'], [44, 32, 6, 12, '#7a5545'], [20, 55, 12, 9, '#4f5b4c'], [40, 53, 8, 11, '#6a6152']]) { g.fillStyle = c; g.fillRect(x, y, w, h); }
    const dim = g.createRadialGradient(56, 70, 10, 64, 64, 92);
    dim.addColorStop(0, 'rgba(8,10,14,0.1)'); dim.addColorStop(1, 'rgba(8,10,14,0.5)');
    g.fillStyle = dim; g.fillRect(0, 0, 128, 128);
  }, { repeat: false });
  const holeMat = new THREE.MeshBasicMaterial({ map: roomTex });
  const rimShardMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.08, metalness: 0.2, side: THREE.DoubleSide, envMapIntensity: 0.5 });
  // eight ways a pane breaks, in a square from -1 to 1: where it was hit, how wide it opened to each side, how many teeth
  const HOLES = [[0, -0.1, 1, 1.05, 5], [-0.45, -0.45, 1.05, 0.95, 4], [0.15, 0.25, 0.7, 0.62, 4], [0.4, -0.2, 0.8, 1.4, 5], [-0.1, -0.6, 1.5, 0.9, 5], [0.45, 0.5, 1.3, 1.1, 4], [0, 0, 1.45, 1.4, 7], [-0.2, 0.15, 1.3, 0.62, 4]].map(([hx, hy, rx, ry, teeth]) => {
    const pts = [], start = rnd(6.28);
    for (let k = 0; k < teeth * 2; k++) {
      const a = start + ((k + rnd(0.75, -0.75)) / (teeth * 2)) * Math.PI * 2, l = k % 2 ? rnd(0.92, 0.6) : rnd(1.15, 0.82);
      pts.push([hx + Math.cos(a) * rx * l, hy + Math.sin(a) * ry * l].map((v) => Math.max(-0.97, Math.min(0.97, v))));
    }
    return pts;
  });
  const groundShardMat = new THREE.MeshStandardMaterial({ color: '#c4dfe8', roughness: 0.14, metalness: 0.5, side: THREE.DoubleSide, envMapIntensity: 1.0 });
  const unitQuad = new THREE.PlaneGeometry(1, 1);

  const paneEntries = ordered.map((p, nth) => {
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
    const room = new THREE.Mesh(unitQuad, holeMat);
    room.position.set(p.cx + (isZ ? 0 : 0.004), p.cy, p.cz + (isZ ? 0.004 : 0));
    room.scale.set(p.pw + 0.02, p.ph + 0.02, 1);
    if (!isZ) room.rotation.y = Math.PI / 2;
    broken.add(room);

    // what is left of the glass in the frame: another shape for each pane next to it, turned and mirrored
    const verts = [], tints = [];
    const toW = (u, v, out) => (isZ ? [p.cx + u * hw, p.cy + v * hh, p.cz + out] : [p.cx + out, p.cy + v * hh, p.cz - u * hw]);
    const hw = p.pw / 2, hh = p.ph / 2, quarter = (nth * 3 + (nth >> 3)) % 4, mirror = nth % 3 === 1 ? -1 : 1;
    const hole = HOLES[(nth * 5 + (nth >> 3)) % HOLES.length].map(([u, v]) => { u *= mirror; for (let k = 0; k < quarter; k++) [u, v] = [-v, u]; return [u, v]; });
    const shape = new THREE.Shape([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => new THREE.Vector2(u, v)));
    shape.holes.push(new THREE.Path(hole.map(([u, v]) => new THREE.Vector2(u, v))));
    const flat = new THREE.ShapeGeometry(shape), at = flat.attributes.position;
    for (const i of flat.index.array) { verts.push(...toW(at.getX(i), at.getY(i), 0.018)); tints.push(0.035, 0.066, 0.09); }
    flat.dispose();
    // the broken edge catches the light
    hole.forEach(([u0, v0], k) => {
      const [u1, v1] = hole[(k + 1) % hole.length], len = Math.hypot((u1 - u0) * hw, (v1 - v0) * hh) || 1;
      const nu = (-(v1 - v0) * hh / len) * 0.007 / hw, nv = ((u1 - u0) * hw / len) * 0.007 / hh;
      const q = [[u0 - nu, v0 - nv], [u1 - nu, v1 - nv], [u1 + nu, v1 + nv], [u0 + nu, v0 + nv]];
      for (const i of [0, 1, 2, 0, 2, 3]) { verts.push(...toW(...q[i], 0.022)); tints.push(0.42, 0.52, 0.56); }
    });
    const rimGeo = new THREE.BufferGeometry();
    rimGeo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    rimGeo.setAttribute('color', new THREE.Float32BufferAttribute(tints, 3));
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

    if (hit.hit <= 0.1) { halo.scale.setScalar(0.55); return g; } // only a light touch: a dusty mark, no hole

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
function city(maxHeight = null) {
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

  for (const [x, z, w, d, rawH, kind, sk] of skyline) {
    const h = maxHeight ? Math.min(rawH, maxHeight * (0.58 + (rawH / 168) * 0.34)) : rawH;
    const sp = (base) => (maxHeight ? Math.min(base * 0.55, Math.max(4, maxHeight - h - 4)) : base);
    if (kind === 'setback') {
      pushBox(sk, x, 0, h * 0.56, z, w, d);
      pushBox(sk, x, h * 0.56, h * 0.82, z, w * 0.76, d * 0.76);
      pushBox(sk, x, h * 0.82, h, z, w * 0.5, d * 0.5);
      pushBox(4, x, h, h + 6, z, w * 0.28, d * 0.28);
      spire(x, h + 6, z, sp(14 + r(16)));
    } else if (kind === 'slant') {
      pushSlant(sk, x, 0, h, z, w, d, Math.min(24, h * 0.18), x < 0 ? 1 : -1);
      // side podium shoulder
      pushBox(sk, x + (x < 0 ? w * 0.55 : -w * 0.55), 0, h * 0.34, z + d * 0.15, w * 0.6, d * 0.72);
    } else if (kind === 'round') {
      const rad = Math.min(w, d) * 0.52;
      pushCyl(sk, x, 0, h * 0.88, z, rad, 12);
      pushCyl(4, x, h * 0.88, h, z, rad * 0.78, 12);
      spire(x, h, z, sp(10 + r(10)));
    } else if (kind === 'wing') {
      pushBox(sk, x - w * 0.15, 0, h, z, w * 0.68, d * 0.78);
      pushBox(sk, x + w * 0.32, 0, h * 0.66, z + d * 0.2, w * 0.58, d * 0.85);
      pushBox(4, x - w * 0.15, h, h + 4.5, z, w * 0.42, d * 0.48);
    } else if (kind === 'twin') {
      const gap = w * 0.38;
      pushBox(sk, x - gap, 0, h, z, w * 0.56, d * 0.78);
      pushBox(sk, x + gap, 0, h * 0.86, z + 5, w * 0.56, d * 0.78);
      pushBox(4, x, 0, h * 0.2, z + 2, w * 1.4, d * 0.55); // shared skybridge podium
      spire(x - gap, h, z, sp(12));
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

/** Instanced dense city district for Pencil Office: 3-8f town blocks, taller outer blocks, parks, yards, parking lots & cars (~7 draw calls). */
function buildPencilDistrict(M, r, detail, { nsStreets, ewStreets, slab, pave, shade }) {
  const out = new THREE.Group();
  const treeSpots = [];
  const shrubSpots = [];
  const bldgBoxes = [];

  // 3 procedural town facade textures with world-space triplanar-box UVs so every building height has crisp unstretched storeys
  const makeTownMat = (key, tex, rough, metal) => {
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: rough, metalness: metal });
    mat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vTWPos; varying vec3 vTWNorm;')
        .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
  vec4 tWp = vec4(transformed, 1.0); vec3 tWn = objectNormal;
  #ifdef USE_INSTANCING
    tWp = instanceMatrix * tWp; tWn = mat3(instanceMatrix) * tWn;
  #endif
  vTWPos = (modelMatrix * tWp).xyz; vTWNorm = normalize(mat3(modelMatrix) * tWn);`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vTWPos; varying vec3 vTWNorm;')
        .replace('#include <map_fragment>', `#ifdef USE_MAP
  vec2 tUv = abs(vTWNorm.y) > 0.6
    ? vec2(0.02, 0.02)
    : vec2((abs(vTWNorm.x) > 0.5 ? vTWPos.z : vTWPos.x) * 0.28, vTWPos.y * 0.30);
  diffuseColor *= texture2D(map, tUv);
#endif`);
    };
    mat.customProgramCacheKey = () => `town-${key}`;
    return mat;
  };

  const brickFacadeTex = canvasTexture(128, 128, (g) => {
    g.fillStyle = '#cfbeb2'; g.fillRect(0, 0, 128, 128);
    // subtle horizontal brick courses & stone lintels
    g.fillStyle = 'rgba(85,55,40,0.14)';
    for (let y = 0; y < 128; y += 8) g.fillRect(0, y, 128, 2);
    // stone floor string course
    g.fillStyle = '#ddd7cc'; g.fillRect(0, 118, 128, 10);
    for (const x of [16, 76]) {
      g.fillStyle = '#e4dfd4'; g.fillRect(x - 3, 22, 42, 74); // stone frame
      g.fillStyle = '#2d414e'; g.fillRect(x, 26, 36, 66); // glass
      g.fillStyle = 'rgba(195,222,238,0.28)'; g.fillRect(x, 26, 36, 20);
      g.fillStyle = '#dcd7cc'; g.fillRect(x + 17, 26, 3, 66); g.fillRect(x, 54, 36, 3);
    }
  });
  const renderFacadeTex = canvasTexture(128, 128, (g) => {
    g.fillStyle = '#e4dfd5'; g.fillRect(0, 0, 128, 128);
    g.fillStyle = 'rgba(60,55,48,0.08)'; g.fillRect(0, 0, 128, 12);
    g.fillStyle = '#c8c2b6'; g.fillRect(0, 118, 128, 10);
    for (const x of [14, 74]) {
      g.fillStyle = '#364d5c'; g.fillRect(x, 24, 40, 68);
      g.fillStyle = 'rgba(210,232,245,0.32)'; g.fillRect(x, 24, 40, 22);
      g.fillStyle = '#ede9df'; g.fillRect(x + 19, 24, 2, 68); g.fillRect(x, 50, 40, 3);
      g.fillStyle = '#b9b2a6'; g.fillRect(x - 3, 92, 46, 6);
    }
  });
  const modernFacadeTex = canvasTexture(128, 128, (g) => {
    g.fillStyle = '#d3d8dc'; g.fillRect(0, 0, 128, 128);
    g.fillStyle = '#47687e'; g.fillRect(0, 26, 128, 72);
    g.fillStyle = 'rgba(210,235,250,0.3)'; g.fillRect(0, 26, 128, 22);
    g.fillStyle = '#9aa5ae';
    for (let x = 0; x < 128; x += 32) g.fillRect(x, 26, 4, 72);
    g.fillStyle = '#bcc3c8'; g.fillRect(0, 0, 128, 26); g.fillRect(0, 98, 128, 30);
  });

  const townMats = [
    makeTownMat('brick', brickFacadeTex, 0.84, 0.04),
    makeTownMat('render', renderFacadeTex, 0.78, 0.05),
    makeTownMat('modern', modernFacadeTex, 0.48, 0.24),
  ];

  // Instance buckets: [cx, cy, cz, sx, sy, sz, ry, hexColor]
  const bldgs = [[], [], []];
  const flatRoofs = [];
  const pitchedRoofs = [];
  const cars = [];
  const hedges = [];

  const brickTints = [0xd6967c, 0xc78069, 0xddaa8d, 0xb87662, 0xcf9b7e, 0xc28a74];
  const renderTints = [0xe8dfd0, 0xddd2bd, 0xcfd4d1, 0xe5cca6, 0xd8c3b4, 0xc7ccd0];
  const modernTints = [0xd5dde4, 0xc4ced6, 0xd8d5ce, 0xb8c7d4, 0xcad0d2];
  const roofPitchTints = [0x8c4c38, 0x7a4232, 0x4b5159, 0x585d66, 0x9c5942];
  const carTints = [0xd4d8dc, 0x2c3c4f, 0x8f2e28, 0x454a4f, 0x2c4f3d, 0xb8bec4, 0x5c6873, 0xa8925a];

  const addHouse = (x0, z0, x1, z1, floors, styleIdx = null) => {
    const w = x1 - x0, d = z1 - z0;
    if (w < 6 || d < 6) return;
    bldgBoxes.push({ x0, z0, x1, z1 });
    const h = floors * 3.25;
    const st = styleIdx ?? (floors >= 9 ? 2 : r() < 0.46 ? 0 : r() < 0.82 ? 1 : 2);
    const palette = st === 0 ? brickTints : st === 1 ? renderTints : modernTints;
    const col = palette[(r(palette.length)) | 0];
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    bldgs[st].push([cx, h / 2, cz, w, h, d, 0, col]);
    if (st !== 2 && floors <= 6 && r() < 0.68) {
      const pitchH = Math.min(3.4, Math.min(w, d) * 0.24);
      const alongX = w >= d;
      pitchedRoofs.push([cx, h + pitchH / 2, cz, alongX ? w + 0.5 : d + 0.5, pitchH, alongX ? d + 0.5 : w + 0.5, alongX ? 0 : Math.PI / 2, roofPitchTints[(r(roofPitchTints.length)) | 0]]);
    } else {
      flatRoofs.push([cx, h + 0.28, cz, w + 0.24, 0.56, d + 0.24, 0, 0x6f7378]);
      flatRoofs.push([cx, h + 0.58, cz, Math.max(2, w - 0.9), 0.14, Math.max(2, d - 0.9), 0, 0x52565c]);
      if (floors >= 4 && w > 8 && d > 8) {
        flatRoofs.push([cx + r(w * 0.14, -w * 0.14), h + 1.45, cz + r(d * 0.14, -d * 0.14), w * 0.3, 1.9, d * 0.28, 0, 0x8e959c]);
        flatRoofs.push([cx - r(w * 0.16, 0.05), h + 1.0, cz - r(d * 0.16, 0.05), Math.min(3.2, w * 0.2), 1.0, Math.min(2.6, d * 0.18), 0, 0x9aa3ab]);
      }
    }
  };

  const addParkingLot = (x0, z0, x1, z1) => {
    slab(x0, z0, x1, z1, 0.05, 'lot', { t: 0x8e9296 });
    const rows = Math.max(1, Math.floor((z1 - z0 - 4) / 11));
    for (let row = 0; row < rows; row++) {
      const rz = z0 + 4.5 + row * 11;
      for (let x = x0 + 2.5; x + 2.6 < x1 - 2; x += 2.8) {
        slab(x, rz - 2.3, x + 0.12, rz + 2.3, 0.058, 'line', { t: 0xdad7c8 });
        if (r() < 0.58) {
          cars.push([x + 1.4, 0.72, rz + r(0.3, -0.3), 1.85, 1.35, 4.1, r() < 0.5 ? 0 : Math.PI, carTints[(r(carTints.length)) | 0]]);
        }
      }
    }
    hedges.push([(x0 + x1) / 2, 0.45, z0 + 0.6, x1 - x0 - 1, 0.85, 0.9, 0, 0x4b6e35]);
    hedges.push([(x0 + x1) / 2, 0.45, z1 - 0.6, x1 - x0 - 1, 0.85, 0.9, 0, 0x4b6e35]);
  };

  const addPark = (x0, z0, x1, z1, openCenter = false) => {
    slab(x0 + 0.5, z0 + 0.5, x1 - 0.5, z1 - 0.5, 0.08, 'grass', { t: shade(0.1) });
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    pave(cx - 2.2, z0 + 0.5, cx + 2.2, z1 - 0.5, 0.11, 0xd4cfc4);
    pave(x0 + 0.5, cz - 2.2, x1 - 0.5, cz + 2.2, 0.11, 0xd4cfc4);
    // hedges framing the lawn
    hedges.push([(x0 + cx - 3) / 2, 0.42, z0 + 1.2, Math.max(2, cx - x0 - 5), 0.78, 0.85, 0, 0x4a6f33]);
    hedges.push([(cx + 3 + x1) / 2, 0.42, z0 + 1.2, Math.max(2, x1 - cx - 5), 0.78, 0.85, 0, 0x4a6f33]);
    hedges.push([(x0 + cx - 3) / 2, 0.42, z1 - 1.2, Math.max(2, cx - x0 - 5), 0.78, 0.85, 0, 0x4a6f33]);
    hedges.push([(cx + 3 + x1) / 2, 0.42, z1 - 1.2, Math.max(2, x1 - cx - 5), 0.78, 0.85, 0, 0x4a6f33]);
    const nTrees = openCenter ? 4 : Math.min(20, Math.max(10, Math.round(((x1 - x0) * (z1 - z0)) / 145)));
    for (let k = 0; k < nTrees; k++) {
      const tx = r(x1 - 3.8, x0 + 3.8), tz = r(z1 - 3.8, z0 + 3.8);
      if (Math.abs(tx - cx) < 3.4 || Math.abs(tz - cz) < 3.4) continue;
      if (openCenter && tx > -12 && tx < 10) continue;
      treeSpots.push([tx, tz, r(1.35, 0.92)]);
    }
    if (!openCenter) {
      for (let k = 0; k < 6; k++) shrubSpots.push([r(x1 - 3, x0 + 3), r(z1 - 3, z0 + 3), r(1.2, 0.7)]);
    }
  };

  // Fill every grid block between streets
  const xBands = [];
  for (let i = 0; i < nsStreets.length - 1; i++) xBands.push([nsStreets[i][1] + 2.5, nsStreets[i + 1][0] - 2.5]);
  const zBands = [];
  for (let j = 0; j < ewStreets.length - 1; j++) zBands.push([ewStreets[j][1] + 2.5, ewStreets[j + 1][0] - 2.5]);

  for (let ix = 0; ix < xBands.length; ix++) {
    const [bx0, bx1] = xBands[ix];
    for (let iz = 0; iz < zBands.length; iz++) {
      const [bz0, bz1] = zBands[iz];
      const cx = (bx0 + bx1) / 2, cz = (bz0 + bz1) / 2;
      const bw = bx1 - bx0, bd = bz1 - bz0;

      // 1. Strip cell itself ([-16, 16] x [-16, 84]): handled by site & tower
      if (Math.abs(cx) < 15 && cz > -15 && cz < 83) continue;

      // 2. Front sightline civic boulevard south of the strip (keeps all PC & phone street-level hero cameras wide open!)
      if (Math.abs(cx) < 15 && bz0 >= 90) {
        addPark(bx0, bz0, bx1, bz1, true);
        continue;
      }

      // 3. Blocks immediately flanking left-row and right-row: back yards, courtyard parking & perimeter 4-6f houses
      if (cz > -15 && cz < 83 && Math.abs(cx) > 20 && Math.abs(cx) < 68) {
        const isLeft = cx < 0;
        const yardX0 = isLeft ? -51 : 40, yardX1 = isLeft ? -40 : 51;
        const outerX0 = isLeft ? bx0 : 52.5, outerX1 = isLeft ? -52.5 : bx1;
        // North corner apartment block beside the tower (z: -13.5..1)
        addHouse(isLeft ? bx0 : 27.5, bz0, isLeft ? -27.5 : bx1, 0.5, 4 + ((ix + iz) % 2), isLeft ? 0 : 1);
        // Lush green back yards right behind left-row / right-row
        slab(yardX0, 4, yardX1, 78, 0.08, 'grass', { t: shade(0.1) });
        for (let z = 12; z < 74; z += 14) {
          treeSpots.push([(yardX0 + yardX1) / 2 + r(2.2, -2.2), z, r(1.15, 0.8)]);
          hedges.push([(yardX0 + yardX1) / 2, 0.42, z - 6.5, yardX1 - yardX0 - 1.5, 0.75, 0.7, 0, 0x4d6f36]);
        }
        // Outer-street row of 4 to 6 floor residential blocks + a pocket parking lot
        addHouse(outerX0, 4, outerX1, 22, 5, 0);
        addHouse(outerX0, 23, outerX1, 41, 6, 1);
        addParkingLot(outerX0, 42.5, outerX1, 58.5);
        addHouse(outerX0, 60, outerX1, bz1, 4, 0);
        continue;
      }

      const dist = Math.hypot(cx, cz);
      const isOuter = dist > 125 || cz < -82;
      const hash = (ix * 13 + iz * 29 + 7) % 17;

      // Dedicated city parks
      if ((ix === 2 && iz === 4) || (ix === 6 && iz === 3) || (ix === 3 && iz === 5) || (!isOuter && hash === 2)) {
        addPark(bx0, bz0, bx1, bz1, false);
        continue;
      }

      // Parking + commercial front block
      if (!isOuter && (hash === 5 || hash === 11)) {
        const splitZ = bz0 + bd * 0.44;
        addHouse(bx0, bz0, bx0 + bw * 0.48, splitZ - 1.5, 4 + (hash % 3));
        addHouse(bx0 + bw * 0.52, bz0, bx1, splitZ - 1.5, 5 + (hash % 2));
        addParkingLot(bx0, splitZ, bx1, bz1);
        continue;
      }

      // Outer taller urban blocks (7 to 16 floors stepping toward the skyline, keeping the corridor behind the tower medium)
      if (isOuter) {
        const behindTower = Math.abs(cx) < 32 && cz < -20 && cz > -135;
        const minF = behindTower ? 4 : 6;
        const maxF = behindTower ? 7 : cz < -125 ? 16 : 12;
        const subX = bw > 36 ? 2 : 1, subZ = bd > 36 ? 2 : 1;
        for (let sx = 0; sx < subX; sx++) {
          for (let sz = 0; sz < subZ; sz++) {
            const x0 = bx0 + (bw / subX) * sx + 1.2, x1 = bx0 + (bw / subX) * (sx + 1) - 1.2;
            const z0 = bz0 + (bd / subZ) * sz + 1.2, z1 = bz0 + (bd / subZ) * (sz + 1) - 1.2;
            const fl = Math.round(r(maxF, minF));
            addHouse(x0, z0, x1, z1, fl, fl >= 9 ? 2 : null);
          }
        }
        continue;
      }

      // Classic dense European perimeter courtyard block (3 to 8 floors around a green interior yard)
      const depth = Math.min(12.5, Math.min(bw, bd) * 0.28);
      const baseF = 3 + ((ix + iz * 2) % 4); // 3..6 base, up to 8 on corners
      // Interior green yard with trees & walkways
      slab(bx0 + depth, bz0 + depth, bx1 - depth, bz1 - depth, 0.08, 'grass', { t: shade(0.1) });
      pave(cx - 1.4, bz0 + depth, cx + 1.4, bz1 - depth, 0.105, 0xd4cfc4);
      treeSpots.push([cx - (bw / 2 - depth) * 0.45, cz + r(4, -4), r(1.15, 0.8)]);
      treeSpots.push([cx + (bw / 2 - depth) * 0.45, cz + r(4, -4), r(1.15, 0.8)]);
      // North & South street wings (split into 2 varied houses each)
      const midX = bx0 + bw * (0.45 + r(0.12));
      addHouse(bx0, bz0, midX - 0.3, bz0 + depth, baseF + ((ix + 1) % 3));
      addHouse(midX + 0.3, bz0, bx1, bz0 + depth, baseF + ((iz + 2) % 3));
      addHouse(bx0, bz1 - depth, midX - 0.3, bz1, baseF + (iz % 3));
      addHouse(midX + 0.3, bz1 - depth, bx1, bz1, Math.min(8, baseF + ((ix + iz) % 3)));
      // West & East street wings
      if (bd > depth * 2 + 8) {
        addHouse(bx0, bz0 + depth + 0.4, bx0 + depth, bz1 - depth - 0.4, baseF + ((ix + 2) % 2));
        if (hash % 3 !== 0) {
          addHouse(bx1 - depth, bz0 + depth + 0.4, bx1, bz1 - depth - 0.4, baseF + (iz % 2));
        } else {
          // open courtyard parking pocket on one side
          addParkingLot(bx1 - depth, bz0 + depth + 1, bx1, bz1 - depth - 1);
        }
      }
    }
  }

  // Street-lining avenue trees & curb-parked cars along the main streets
  for (const [xa, xb] of nsStreets) {
    if (Math.abs((xa + xb) / 2) > 140) continue;
    for (let z = -120; z <= 135; z += 16) {
      if (ewStreets.some(([za, zb]) => z > za - 4 && z < zb + 4)) continue;
      if (Math.abs(xa) < 28 && z > -18 && z < 96) continue; // keep strip streets crisp & clear
      if (detail >= 1 || ((z / 16) | 0) % 2 === 0) treeSpots.push([xa - 1.35, z, r(1.25, 0.92)]);
      if (r() < 0.45 && Math.abs(xa) > 30) cars.push([xa + 1.4, 0.72, z + 4, 1.85, 1.35, 4.1, 0, carTints[(r(carTints.length)) | 0]]);
    }
  }
  // A couple of framing street trees beside the neighbour rows (kept back from low fall cameras so sightlines stay clean)
  for (const [tx, tz, ts, tk] of [[25.8, 42, 0.95, 'young'], [-25.8, 56, 1.0, 'young'], [34, 96.5, 1.1, 'broad'], [-34, 96.5, 1.05, 'tall']]) {
    treeSpots.push([tx, tz, ts, tk]);
  }

  // Helper to stamp an InstancedMesh from [cx, cy, cz, sx, sy, sz, ry, hex]
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), eu = new THREE.Euler(), pos = new THREE.Vector3(), sc = new THREE.Vector3(), col = new THREE.Color();
  const buildInst = (geo, mat, list, shadow = true) => {
    if (!list.length) return;
    const mesh = new THREE.InstancedMesh(geo, mat, list.length);
    for (let i = 0; i < list.length; i++) {
      const [x, y, z, sx, sy, sz, ry, hex] = list[i];
      q.setFromEuler(eu.set(0, ry, 0));
      mesh.setMatrixAt(i, m4.compose(pos.set(x, y, z), q, sc.set(sx, sy, sz)));
      mesh.setColorAt(i, col.setHex(hex));
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    out.add(mesh);
  };

  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  for (let s = 0; s < 3; s++) buildInst(unitBox, townMats[s], bldgs[s], true);
  buildInst(unitBox, new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.88 }), flatRoofs, true);

  // Unit gable prism geometry (ridge along X, width 1, height 1, depth 1)
  const prismGeo = new ConvexGeometry([
    new THREE.Vector3(-0.5, -0.5, -0.5), new THREE.Vector3(0.5, -0.5, -0.5),
    new THREE.Vector3(-0.5, -0.5, 0.5), new THREE.Vector3(0.5, -0.5, 0.5),
    new THREE.Vector3(-0.5, 0.5, 0), new THREE.Vector3(0.5, 0.5, 0),
  ]);
  buildInst(prismGeo, new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.82 }), pitchedRoofs, true);

  // Unit low-poly parked car geometry (hull + cabin merged)
  const carHull = new THREE.BoxGeometry(1, 0.52, 1); carHull.translate(0, -0.14, 0);
  const carCab = new THREE.BoxGeometry(0.86, 0.42, 0.54); carCab.translate(0, 0.28, -0.04);
  const carGeo = mergeGeometries([carHull.toNonIndexed(), carCab.toNonIndexed()]);
  carHull.dispose(); carCab.dispose();
  buildInst(carGeo, new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.38, metalness: 0.35 }), cars, true);

  // Hedges
  buildInst(unitBox, new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.92 }), hedges, true);

  return { group: out, treeSpots, shrubSpots, bldgBoxes };
}

/** Instanced modern mid-rise urban district surrounding a skyscraper civic square/park (keeps central parcel & front boulevard wide open). */
function buildSkyscraperDistrict(M, r, detail, { nsAves, ewAves, slab, pave, shade }) {
  const out = new THREE.Group();
  const treeSpots = [];
  const bldgBoxes = [];
  const modernTex = canvasTexture(128, 128, (g) => {
    g.fillStyle = '#d8dde2'; g.fillRect(0, 0, 128, 128);
    g.fillStyle = '#486a80'; g.fillRect(0, 22, 128, 76);
    g.fillStyle = 'rgba(215,238,252,0.32)'; g.fillRect(0, 22, 128, 22);
    g.fillStyle = '#a2adb6';
    for (let x = 0; x < 128; x += 32) g.fillRect(x, 22, 4, 76);
    g.fillStyle = '#c5ccd2'; g.fillRect(0, 0, 128, 22); g.fillRect(0, 98, 128, 30);
  });
  const stoneTex = canvasTexture(128, 128, (g) => {
    g.fillStyle = '#e4dfd4'; g.fillRect(0, 0, 128, 128);
    g.fillStyle = '#cfcac0'; g.fillRect(0, 118, 128, 10);
    for (const x of [14, 72]) {
      g.fillStyle = '#3c5566'; g.fillRect(x, 24, 42, 70);
      g.fillStyle = 'rgba(205,230,245,0.28)'; g.fillRect(x, 24, 42, 20);
    }
  });
  const makeMat = (key, tex, rough, metal) => {
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: rough, metalness: metal });
    mat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vSWPos; varying vec3 vSWNorm;')
        .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
  vec4 sWp = vec4(transformed, 1.0); vec3 sWn = objectNormal;
  #ifdef USE_INSTANCING
    sWp = instanceMatrix * sWp; sWn = mat3(instanceMatrix) * sWn;
  #endif
  vSWPos = (modelMatrix * sWp).xyz; vSWNorm = normalize(mat3(modelMatrix) * sWn);`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vSWPos; varying vec3 vSWNorm;')
        .replace('#include <map_fragment>', `#ifdef USE_MAP
  vec2 sUv = abs(vSWNorm.y) > 0.6 ? vec2(0.02, 0.02) : vec2((abs(vSWNorm.x) > 0.5 ? vSWPos.z : vSWPos.x) * 0.24, vSWPos.y * 0.28);
  diffuseColor *= texture2D(map, sUv);
#endif`);
    };
    mat.customProgramCacheKey = () => `skycity-${key}`;
    return mat;
  };
  const mats = [makeMat('mod', modernTex, 0.42, 0.28), makeMat('stone', stoneTex, 0.72, 0.08)];
  const bldgs = [[], []], roofs = [];
  const modTints = [0xd6dfe6, 0xc6d3dd, 0xd8d8d4, 0xbfd0dc, 0xcfd6da];
  const stTints = [0xe8e0d2, 0xdcd5c6, 0xd2d6d4, 0xe2d4be];

  const xBands = [], zBands = [];
  for (let i = 0; i < nsAves.length - 1; i++) xBands.push([nsAves[i][1] + 4, nsAves[i + 1][0] - 4]);
  for (let j = 0; j < ewAves.length - 1; j++) zBands.push([ewAves[j][1] + 4, ewAves[j + 1][0] - 4]);

  for (let ix = 0; ix < xBands.length; ix++) {
    const [bx0, bx1] = xBands[ix];
    for (let iz = 0; iz < zBands.length; iz++) {
      const [bz0, bz1] = zBands[iz];
      const cx = (bx0 + bx1) / 2, cz = (bz0 + bz1) / 2;
      // Keep the entire central civic corridor (x in [-64, 64]) from z=-42 forward open for square/park & hero sightlines
      if (Math.abs(cx) < 62 && cz > -42) continue;
      const bw = bx1 - bx0, bd = bz1 - bz0;
      const subX = bw > 60 ? 2 : 1, subZ = bd > 80 ? 3 : bd > 50 ? 2 : 1;
      for (let sx = 0; sx < subX; sx++) {
        for (let sz = 0; sz < subZ; sz++) {
          const x0 = bx0 + (bw / subX) * sx + 2, x1 = bx0 + (bw / subX) * (sx + 1) - 2;
          const z0 = bz0 + (bd / subZ) * sz + 2, z1 = bz0 + (bd / subZ) * (sz + 1) - 2;
          const w = x1 - x0, d = z1 - z0;
          if (w < 10 || d < 10) continue;
          const dist = Math.hypot((x0 + x1) / 2, (z0 + z1) / 2);
          // Mid-rise urban fabric (14..42 m): distinctly dwarfed by the 150 m Glass Tower
          const floors = Math.round(r(dist > 150 ? 12 : 8, 4));
          const h = floors * 3.4;
          const st = r() < 0.62 ? 0 : 1;
          const pal = st === 0 ? modTints : stTints;
          const col = pal[(r(pal.length)) | 0];
          const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
          bldgBoxes.push({ x0, z0, x1, z1 });
          bldgs[st].push([mx, h / 2, mz, w, h, d, col]);
          roofs.push([mx, h + 0.35, mz, w + 0.3, 0.7, d + 0.3, 0x747a80]);
          if (w > 14 && d > 14) roofs.push([mx, h + 1.5, mz, w * 0.36, 2.0, d * 0.36, 0x8e969e]);
        }
      }
      if (detail >= 1 && Math.abs(cx) < 160 && cz > -130 && cz < 210) {
        treeSpots.push([bx0 - 1.5, cz, r(1.35, 1.0)]);
        treeSpots.push([bx1 + 1.5, cz, r(1.35, 1.0)]);
      }
    }
  }
  // Framing avenue trees along the front greenway (well outside the central viewing corridor x in [-30, 30])
  for (let z = 152; z <= 204; z += 18) {
    treeSpots.push([-48, z, r(1.45, 1.1)]);
    treeSpots.push([48, z, r(1.45, 1.1)]);
  }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), pos = new THREE.Vector3(), sc = new THREE.Vector3(), col = new THREE.Color();
  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const stamp = (mat, list) => {
    if (!list.length) return;
    const mesh = new THREE.InstancedMesh(unitBox, mat, list.length);
    for (let i = 0; i < list.length; i++) {
      const [x, y, z, sx, sy, sz, hex] = list[i];
      mesh.setMatrixAt(i, m4.compose(pos.set(x, y, z), q, sc.set(sx, sy, sz)));
      mesh.setColorAt(i, col.setHex(hex));
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    out.add(mesh);
  };
  stamp(mats[0], bldgs[0]);
  stamp(mats[1], bldgs[1]);
  stamp(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.85 }), roofs);
  return { group: out, treeSpots, bldgBoxes };
}
