// Daily-life urban street props (NO people — sites are closed & checked):
// 4 distinct parked car shapes in muted colours, shopfront signs with invented words, lamps, litter bins,
// benches, bike racks with parked bicycles, low wrought-iron/timber fences, bollards, wall A/C units & roof aerials.
import * as THREE from 'three';
import { box, bar, merge } from '../geo.js';
import { canvasTexture } from '../materials.js';
import { fineCars } from './cars.js';
import { rocking, trembling } from '../shake.js';

const CAR_PAINTS = [
  '#2d3b4a', '#c9c6be', '#7b2824', '#4d5359', '#314c3e',
  '#9ca3a9', '#25282c', '#8c7d63', '#5c6670', '#b5b8bc', '#664a3e',
];

/** 4 distinct car body shapes (sedan, hatchback, estate/SUV, van) built cleanly with wheels, dark glass & lamps. */
function buildCarGeometries() {
  const mk = (parts) => merge(parts, undefined, true);
  const wheels = (xs, halfZ = 0.86, rad = 0.33) => {
    const out = [];
    for (const x of xs) for (const z of [-halfZ - 0.04, halfZ - 0.16]) {
      out.push(bar([x, rad, z], [x, rad, z + 0.20], rad, 'x', { t: 0x161719 }));
    }
    return out;
  };
  const lights = (frontX, backX, halfZ = 0.72, y = 0.62) => [
    box(frontX - 0.04, y, -halfZ, frontX + 0.04, y + 0.16, -halfZ + 0.32, 'x', { t: 0xfff2cf }),
    box(frontX - 0.04, y, halfZ - 0.32, frontX + 0.04, y + 0.16, halfZ, 'x', { t: 0xfff2cf }),
    box(backX - 0.04, y + 0.02, -halfZ, backX + 0.04, y + 0.16, -halfZ + 0.28, 'x', { t: 0x99221c }),
    box(backX - 0.04, y + 0.02, halfZ - 0.28, backX + 0.04, y + 0.16, halfZ, 'x', { t: 0x99221c }),
  ];

  // 0: Classic 3-box sedan
  const sedan = mk([
    box(-2.15, 0.34, -0.86, 2.15, 0.92, 0.86, 'x', { t: 0xffffff }),
    box(-1.22, 0.92, -0.76, 0.86, 1.44, 0.76, 'x', { t: 0x1a2229 }),
    box(-1.08, 1.40, -0.72, 0.72, 1.48, 0.72, 'x', { t: 0xffffff }),
    ...wheels([-1.32, 1.32]), ...lights(2.15, -2.15),
  ]);
  // 1: Compact hatchback
  const hatch = mk([
    box(-1.82, 0.34, -0.84, 1.82, 0.94, 0.84, 'x', { t: 0xffffff }),
    box(-1.55, 0.94, -0.75, 0.68, 1.48, 0.75, 'x', { t: 0x1a2229 }),
    box(-1.46, 1.44, -0.71, 0.56, 1.52, 0.71, 'x', { t: 0xffffff }),
    ...wheels([-1.15, 1.15], 0.84, 0.31), ...lights(1.82, -1.82),
  ]);
  // 2: Estate / SUV
  const suv = mk([
    box(-2.22, 0.42, -0.92, 2.22, 1.08, 0.92, 'x', { t: 0xffffff }),
    box(-1.95, 1.08, -0.82, 0.92, 1.72, 0.82, 'x', { t: 0x1a2229 }),
    box(-1.86, 1.66, -0.78, 0.80, 1.76, 0.78, 'x', { t: 0xffffff }),
    ...wheels([-1.38, 1.38], 0.92, 0.38), ...lights(2.22, -2.22, 0.76, 0.72),
  ]);
  // 3: Compact delivery van
  const van = mk([
    box(-2.35, 0.38, -0.94, 2.25, 1.10, 0.94, 'x', { t: 0xffffff }),
    box(-2.32, 1.10, -0.90, 0.85, 2.04, 0.90, 'x', { t: 0xf4f2ec }),
    box(0.85, 1.10, -0.86, 1.62, 1.88, 0.86, 'x', { t: 0x1a2229 }),
    box(0.80, 1.84, -0.84, 1.50, 1.98, 0.84, 'x', { t: 0xf4f2ec }),
    ...wheels([-1.42, 1.42], 0.94, 0.37), ...lights(2.25, -2.35, 0.78, 0.70),
  ]);
  return [sedan, hatch, suv, van];
}

const INVENTED_SHOPS = [
  ['VANDER BOOKS', '#233642', '#ece2c8'],
  ['KESTREL CAFE', '#4f2822', '#f0e4cd'],
  ['MARLOW HARDWARE', '#263f33', '#ece6d4'],
  ['SOLIS PHARMACY', '#294858', '#eef3f4'],
  ['BRENNER TAILOR', '#372e3e', '#ede2cc'],
  ['NORTHWAY DELI', '#4b3b24', '#f2e8cf'],
];

/**
 * Builds instanced daily-life street props across a level (NO people):
 * parked cars (4 shapes), shopfront signs (invented names), litter bins, benches, bike racks + bikes,
 * bollards, wrought-iron fences, A/C units, and rooftop aerials.
 */
export function buildStreetProps(M, r, {
  detail = 1,
  carSpots = [],    // [[x, z, ry, shapeIdx?]]
  lampSpots = [],   // [[x, z, armX, armZ]]
  benchSpots = [],  // [[x, z, ry]]
  binSpots = [],    // [[x, z]]
  bikeSpots = [],   // [[x, z, ry]]
  bollardLines = [], // [[x0, z0, x1, z1, step]]
  fenceLines = [],  // [[x0, z0, x1, z1, h]]
  shopSpots = [],   // [{ x, z, w, face: 'z'|'z-'|'x'|'x-' }]
  acUnits = [],     // [[x, y, z, ry]]
  aerials = [],     // [[x, y, z, ry]]
  excludeBoxes = [],
  fine = null,      // (x, z) => true: a car that is seen from near
} = {}) {
  const out = new THREE.Group();
  const clear = (x, z, pad = 0.6) => !excludeBoxes.some((b) => x >= b.x0 - pad && x <= b.x1 + pad && z >= b.z0 - pad && z <= b.z1 + pad);

  // 1. Parked cars in 4 shapes & muted colours (4 instanced draw calls max)
  const carGeos = buildCarGeometries();
  const carMat = rocking(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.28, envMapIntensity: 1.3 }));
  if (fine) carGeos.push(...fineCars());
  const byShape = carGeos.map(() => []);
  for (const s of carSpots) {
    const [x, z, ry = 0, forced] = s;
    if (!clear(x, z, 1.4)) continue;
    const sh = forced !== undefined ? forced % 4 : (r() < 0.14 ? 3 : (r() * 3) | 0);
    byShape[fine?.(x, z) ? sh + 4 : sh].push([x, z, ry, sh === 3 ? '#e6e4dc' : CAR_PAINTS[(r() * CAR_PAINTS.length) | 0]]);
  }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), pos = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), col = new THREE.Color();
  byShape.forEach((list, idx) => {
    if (!list.length) return;
    const mesh = new THREE.InstancedMesh(carGeos[idx], carMat, list.length);
    for (let i = 0; i < list.length; i++) {
      const [x, z, ry, hex] = list[i];
      mesh.setMatrixAt(i, m4.compose(pos.set(x, 0.02, z), q.setFromAxisAngle(up, ry), one));
      mesh.setColorAt(i, col.set(hex));
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    out.add(mesh);
  });

  // a soft dark patch where each car meets the ground
  const cars = byShape.flat();
  if (cars.length) {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d');
    g.filter = 'blur(7px)'; g.fillStyle = '#000'; g.fillRect(13, 13, 38, 38);
    const shade = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, opacity: 0.6, depthWrite: false }), cars.length);
    const size = new THREE.Vector3();
    cars.forEach(([x, z, ry], i) => shade.setMatrixAt(i, m4.compose(pos.set(x, 0.07, z), q.setFromAxisAngle(up, ry), size.set(2.9, 1, 6.2))));
    shade.matrixAutoUpdate = false;
    out.add(shade);
  }

  // 2. Merged static street furniture (lamps, bins, benches, bike racks + bikes, bollards, low garden fences, A/C units, aerials)
  const parts = [];
  const add = (p) => parts.push(p);

  for (const [x, z, ax = 0, az = 0] of lampSpots) {
    if (!clear(x, z, 0.3)) continue;
    add(bar([x, 0.08, z], [x, 6.2, z], 0.075, 'dark'));
    add(box(x - 0.14, 0.08, z - 0.14, x + 0.14, 0.55, z + 0.14, 'steel', { t: 0x30363c }));
    const lx = x + (ax || 0), lz = z + (az || 0);
    if (ax || az) {
      add(bar([x, 6.1, z], [lx, 6.45, lz], 0.042, 'dark'));
      add(box(lx - 0.20, 6.38, lz - 0.20, lx + 0.20, 6.52, lz + 0.20, 'dark'));
      add(box(lx - 0.14, 6.33, lz - 0.14, lx + 0.14, 6.40, lz + 0.14, 'lamp'));
    } else {
      add(box(x - 0.22, 6.18, z - 0.22, x + 0.22, 6.55, z + 0.22, 'dark'));
      add(box(x - 0.15, 6.22, z - 0.15, x + 0.15, 6.48, z + 0.15, 'lamp'));
    }
  }

  // Litter bins (dark iron body + hood)
  for (const [x, z] of binSpots) {
    if (!clear(x, z, 0.35)) continue;
    add(bar([x, 0.08, z], [x, 0.94, z], 0.22, 'steel', { t: 0x2b3632 }));
    add(bar([x, 0.94, z], [x, 1.06, z], 0.24, 'dark', { t: 0x1f2426 }));
  }

  // Street benches (slatted timber seat + backrest + cast-iron legs)
  for (const [x, z, ry = 0] of benchSpots) {
    if (!clear(x, z, 0.6)) continue;
    const c = Math.cos(ry), s = Math.sin(ry);
    const w = (lx, ly, lz) => [x + lx * c + lz * s, ly, z - lx * s + lz * c];
    add({ k: 'box', c: w(0, 0.48, 0), s: [1.85, 0.08, 0.52], ry, m: 'wood', t: 0x8f6948 });
    add({ k: 'box', c: w(0, 0.78, -0.22), s: [1.85, 0.34, 0.07], ry, m: 'wood', t: 0x8a6444 });
    for (const sx of [-0.72, 0.72]) add({ k: 'box', c: w(sx, 0.26, 0), s: [0.09, 0.48, 0.48], ry, m: 'dark' });
  }

  // Bike racks with parked bicycles (slim tubular U-hoops + frame + 2 wheels)
  for (const [x, z, ry = 0] of bikeSpots) {
    if (!clear(x, z, 0.9)) continue;
    const c = Math.cos(ry), s = Math.sin(ry);
    const w = (lx, ly, lz) => [x + lx * c + lz * s, ly, z - lx * s + lz * c];
    // 3 steel U-racks
    for (const ox of [-0.9, 0, 0.9]) {
      add(bar(w(ox, 0.08, -0.35), w(ox, 0.82, -0.35), 0.028, 'galv'));
      add(bar(w(ox, 0.08, 0.35), w(ox, 0.82, 0.35), 0.028, 'galv'));
      add(bar(w(ox, 0.82, -0.35), w(ox, 0.82, 0.35), 0.028, 'galv'));
      // Parked bicycle beside 2 of 3 hoops
      if (ox !== 0 || r() < 0.7) {
        const bx = ox + 0.16, colB = [0x8c2e26, 0x2a4d62, 0x3a543c, 0xc8b482][(Math.abs(Math.round(x + ox * 7))) % 4];
        add(bar(w(bx, 0.40, -0.52), w(bx + 0.06, 0.40, -0.52), 0.32, 'rubber'));
        add(bar(w(bx, 0.40, 0.52), w(bx + 0.06, 0.40, 0.52), 0.32, 'rubber'));
        add(bar(w(bx + 0.03, 0.42, -0.52), w(bx + 0.03, 0.88, -0.18), 0.024, 'paintflat', { t: colB }));
        add(bar(w(bx + 0.03, 0.88, -0.18), w(bx + 0.03, 0.86, 0.40), 0.024, 'paintflat', { t: colB }));
        add(bar(w(bx + 0.03, 0.42, 0.52), w(bx + 0.03, 0.96, 0.36), 0.024, 'paintflat', { t: colB }));
        add(bar(w(bx - 0.18, 0.98, 0.36), w(bx + 0.24, 0.98, 0.36), 0.02, 'dark'));
      }
    }
  }

  // Pavement steel bollards
  for (const [x0, z0, x1, z1, step = 2.6] of bollardLines) {
    const len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.floor(len / step));
    for (let i = 0; i <= n; i++) {
      const t = i / n, px = x0 + (x1 - x0) * t, pz = z0 + (z1 - z0) * t;
      if (!clear(px, pz, 0.25)) continue;
      add(bar([px, 0.08, pz], [px, 0.92, pz], 0.068, 'dark', { t: 0x23272b }));
      add(bar([px, 0.72, pz], [px, 0.80, pz], 0.072, 'line', { t: 0xe2ded0 }));
    }
  }

  // Low wrought-iron / timber yard & garden fences
  for (const [x0, z0, x1, z1, h = 1.15] of fenceLines) {
    const len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(2, Math.round(len / 2.4));
    add(bar([x0, h, z0], [x1, h, z1], 0.032, 'dark'));
    add(bar([x0, h * 0.48, z0], [x1, h * 0.48, z1], 0.025, 'dark'));
    for (let i = 0; i <= n; i++) {
      const t = i / n, px = x0 + (x1 - x0) * t, pz = z0 + (z1 - z0) * t;
      add(bar([px, 0.04, pz], [px, h + 0.05, pz], 0.035, 'dark'));
    }
  }

  // Wall-mounted air conditioning boxes on nearby neighbour walls
  for (const [x, y, z, ry = 0] of acUnits) {
    if (Math.hypot(x, z) > 120) continue;
    add({ k: 'box', c: [x, y, z], s: [0.85, 0.58, 0.36], ry, m: 'paving', t: 0xd6d4cc });
    add({ k: 'box', c: [x, y, z + 0.19], s: [0.42, 0.42, 0.02], ry, m: 'dark' });
  }

  // Rooftop TV aerials on neighbouring townhouses
  for (const [x, y, z, ry = 0] of aerials) {
    if (Math.hypot(x, z) > 135) continue;
    add(bar([x, y - 0.2, z], [x, y + 1.85, z], 0.025, 'galv'));
    const c = Math.cos(ry), s = Math.sin(ry);
    add(bar([x - c * 0.65, y + 1.65, z - s * 0.65], [x + c * 0.65, y + 1.65, z + s * 0.65], 0.018, 'galv'));
    for (const k of [-0.45, 0, 0.45]) {
      add(bar([x + c * k - s * 0.28, y + 1.65, z + s * k + c * 0.28], [x + c * k + s * 0.28, y + 1.65, z + s * k - c * 0.28], 0.014, 'galv'));
    }
  }

  if (parts.length) {
    const byMat = new Map();
    for (const p of parts) (byMat.get(p.m) ?? byMat.set(p.m, []).get(p.m)).push(p);
    for (const [name, arr] of byMat) {
      const mesh = new THREE.Mesh(merge(arr, undefined, detail < 1), M[name]);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      out.add(mesh);
    }
  }

  // 3. Shopfront sign boards with invented words (1 atlas texture, 1 draw call!)
  if (shopSpots.length) {
    const atlas = canvasTexture(512, 512, (g) => {
      INVENTED_SHOPS.forEach(([label, bg, fg], i) => {
        const y = i * 85;
        g.fillStyle = bg; g.fillRect(0, y, 512, 85);
        g.strokeStyle = fg; g.lineWidth = 3; g.strokeRect(8, y + 8, 496, 69);
        g.fillStyle = fg; g.font = '700 40px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(label, 256, y + 44, 468);
      });
    }, { repeat: false });
    const signMat = trembling(new THREE.MeshStandardMaterial({ map: atlas, roughness: 0.62, metalness: 0.05 }));
    const posArr = [], norArr = [], uvArr = [], idxArr = [];
    const usable = shopSpots.slice(0, 28);
    usable.forEach((sp, i) => {
      const si = i % INVENTED_SHOPS.length;
      const v1 = 1 - (si * 85) / 512, v0 = 1 - ((si + 1) * 85) / 512;
      const hw = sp.w / 2, y0 = 2.75, y1 = 3.45, k = posArr.length / 3;
      if (sp.face === 'z') {
        posArr.push(sp.x - hw, y0, sp.z, sp.x + hw, y0, sp.z, sp.x + hw, y1, sp.z, sp.x - hw, y1, sp.z);
        for (let j = 0; j < 4; j++) norArr.push(0, 0, 1);
      } else if (sp.face === 'z-') {
        posArr.push(sp.x + hw, y0, sp.z, sp.x - hw, y0, sp.z, sp.x - hw, y1, sp.z, sp.x + hw, y1, sp.z);
        for (let j = 0; j < 4; j++) norArr.push(0, 0, -1);
      } else if (sp.face === 'x') {
        posArr.push(sp.x, y0, sp.z + hw, sp.x, y0, sp.z - hw, sp.x, y1, sp.z - hw, sp.x, y1, sp.z + hw);
        for (let j = 0; j < 4; j++) norArr.push(1, 0, 0);
      } else {
        posArr.push(sp.x, y0, sp.z - hw, sp.x, y0, sp.z + hw, sp.x, y1, sp.z + hw, sp.x, y1, sp.z - hw);
        for (let j = 0; j < 4; j++) norArr.push(-1, 0, 0);
      }
      uvArr.push(0, v0, 1, v0, 1, v1, 0, v1);
      idxArr.push(k, k + 1, k + 2, k, k + 2, k + 3);
    });
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.Float32BufferAttribute(posArr, 3));
    sg.setAttribute('normal', new THREE.Float32BufferAttribute(norArr, 3));
    sg.setAttribute('uv', new THREE.Float32BufferAttribute(uvArr, 2));
    sg.setIndex(idxArr);
    const sm = new THREE.Mesh(sg, signMat);
    sm.matrixAutoUpdate = false;
    out.add(sm);
  }

  return out;
}
