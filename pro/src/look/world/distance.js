// Layered distant city skyline & misty coastal horizon hills with true sky-blue atmospheric haze (no white paper!).
// Uses the same procedural architectural facade vocabulary as the menu city, rendered in bright sunny daylight
// with far towers progressively paler & bluer into the clear horizon air.
import * as THREE from 'three';
import { seeded } from '../geo.js';
import { HAZE } from '../sky.js';
import { buildFarGround } from './farground.js';
import { Quads, createFacadeMaterial, createRoofMaterial } from './neighbours.js';
import { KINDS, buildTower } from './towers.js';

/**
 * Builds the 3-layer distant city skyline (mid-rise horizon fabric, corporate hero towers, and far misty skyscrapers)
 * with twelve kinds of towers (towers.js) in 2 draw calls.
 */
export function buildSkyline(maxHeight = null) {
  const r = seeded(212);
  const walls = new Quads(), roofs = new Quads();

  // Solid, contrasting architectural stone, steel-glass & granite corporate palettes (crisp near/mid, paler ONLY far away!)
  const TOWER_PALETTES = [
    '#66747e', // grey glass
    '#8a8378', // limestone
    '#b4aa98', // pale stone
    '#4a5358', // dark curtain wall
    '#8b6f5e', // brick
    '#6e665a', // bronze
    '#a7abae', // aluminium
  ];
  const CROWN_TONES = ['#46515c', '#586068', '#3c4752', '#646a70'].map((c) => new THREE.Color(c));

  const pushBox = (x, y0, y1, z, w, d, col, bay, fl, seed, office = true) => {
    const hw = w / 2, hd = d / 2, h = y1 - y0;
    const wh = [seed, bay, fl, office ? -y1 : y1];
    const side = (a, b) => {
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const n = Math.max(1, Math.round(len / bay)) * bay;
      walls.quad([a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]], [[0, y0], [n, y0], [n, y1], [0, y1]], col, wh);
    };
    side([x - hw, z + hd], [x + hw, z + hd]);
    side([x + hw, z + hd], [x + hw, z - hd]);
    side([x + hw, z - hd], [x - hw, z - hd]);
    side([x - hw, z - hd], [x - hw, z + hd]);
    roofs.quad([x - hw, y1, z + hd], [x + hw, y1, z + hd], [x + hw, y1, z - hd], [x - hw, y1, z - hd], [[0, 0], [w, 0], [w, d], [0, d]], CROWN_TONES[(seed * 10 | 0) % CROWN_TONES.length], [seed, 0, 0, 0]);
  };

  const clutter = (x, y, z, w, d, seed) => {
    for (let i = 0, n = 2 + ((r() * 3) | 0); i < n; i++) {
      const pw = w * (0.12 + r() * 0.25), pd = d * (0.12 + r() * 0.25);
      pushBox(x + (r() - 0.5) * (w - pw), y, y + 1 + r() * 3.5, z + (r() - 0.5) * (d - pd), pw, pd, CROWN_TONES[(r() * 4) | 0], 2, 3.2, seed + 0.4);
    }
    if (r() < 0.6) pushSpire(x + (r() - 0.5) * w * 0.5, y, z + (r() - 0.5) * d * 0.5, 4 + r() * 8, 0.3);
  };

  const pushSpire = (x, y0, z, h, rBot = 0.75) => {
    const c = CROWN_TONES[2], seed = 0.5, y1 = y0 + h;
    for (let i = 0; i < 4; i++) {
      const a0 = (i / 4) * Math.PI * 2, a1 = ((i + 1) / 4) * Math.PI * 2;
      const x0 = x + Math.cos(a0) * rBot, z0 = z + Math.sin(a0) * rBot;
      const x1 = x + Math.cos(a1) * rBot, z1 = z + Math.sin(a1) * rBot;
      roofs.quad([x0, y0, z0], [x1, y0, z1], [x, y1, z], [x, y1, z], [[0, 0], [1, 0], [0.5, 1], [0.5, 1]], c, [seed, 0, 0, 0]);
    }
  };

  // One downtown, not a wall: towers in groups, high in the middle of a group and lower to its sides, with open sky between
  // the groups. The great one stands behind the building, to the left; smaller ones far to the right and at the sides.
  const middle = -2.05, crowd = (x, z) => Math.exp(-(((Math.atan2(z, x) - middle) / 0.42) ** 2));
  let kind = 0;
  const tower = (x, z, w, d, h, mast) => buildTower(walls, roofs, KINDS[(kind++ * 5) % KINDS.length], { x, z, w, d, h, mast }, r); // 5: beside each other never the same
  if (maxHeight) { // round the glass tower the city stands near and all about; none may be as high as the tower
    const about = [[-235, -185], [-168, -238], [-116, -268], [-66, -215], [-16, -295], [48, -228], [102, -296], [158, -248], [212, -198], [262, -148], [-280, -98], [-250, 32], [-192, -322], [22, -352], [182, -330], [268, 18], [-318, -190], [-265, -370], [-85, -395], [76, -405], [255, -365]];
    for (const [x, z] of about) { const h = maxHeight * (0.44 + 0.42 * r() * (0.6 + 0.4 * Math.sin(x * 0.021 + 1))); tower(x * 1.2, z * 1.2, 23 + r() * 9, 21 + r() * 7, h, Math.max(4, (maxHeight - h) * 0.3)); }
  } else for (const [cx, cz, n, top, wide] of [[-258, -497, 15, 172, 135], [330, -525, 8, 104, 95], [-575, -150, 4, 78, 80], [590, -120, 4, 70, 80]]) {
    for (let i = 0, turn = r() * 6.28; i < n; i++) {
      const out = Math.sqrt(i / n), a = turn + i * 2.39996;
      tower(cx + Math.cos(a) * out * wide, cz + Math.sin(a) * out * wide, 24 + r() * 12, 22 + r() * 8, top * (1 - 0.6 * Math.pow(out, 1.2)) * (0.86 + r() * 0.2), 10 + r() * 16);
    }
  }

  // Dense mid-rise urban fabric (18–48 m) bridging the foreground city blocks to the distant skyline across the full horizon
  const low = maxHeight ? 64 : 96;
  for (let i = 0; i < low; i++) {
    const a = -Math.PI * 1.05 + (i / (low - 1)) * Math.PI * 1.10 + r(0.03, -0.03);
    const dist = maxHeight ? r(320, 155) : r(470, 250);
    const x = Math.cos(a) * dist * 1.12, z = Math.sin(a) * dist;
    if (z > -115 && Math.abs(x) < 135) continue;
    const w = r(28, 14), d = r(24, 14), h = maxHeight ? Math.min(maxHeight * 0.45, r(48, 18)) : r(24, 12) + 34 * crowd(x, z) * r();
    const col = new THREE.Color(TOWER_PALETTES[i % TOWER_PALETTES.length]).multiplyScalar(0.86 + r() * 0.20);
    pushBox(x, 0, h, z, w, d, col, 1.6 + r() * 1.4, 3.1 + r() * 0.6, r());
    clutter(x, h, z, w, d, r());
    if (r() < 0.45) pushBox(x, h, h + r(4.2, 1.8), z, w * 0.42, d * 0.42, CROWN_TONES[i % CROWN_TONES.length], 2.0, 3.2, r());
  }

  const out = new THREE.Group();
  // Single-pass clear-day blue atmospheric perspective (fog: false so no double-fog washout; blue sky pops between towers!)
  const wm = new THREE.Mesh(walls.geometry(), createFacadeMaterial('skyline-w', 0.0007));
  const rm = new THREE.Mesh(roofs.geometry(), createRoofMaterial('skyline-r', 0.0007));
  wm.matrixAutoUpdate = rm.matrixAutoUpdate = false;
  out.add(wm, rm);
  return out;
}

/**
 * Builds layered coastal horizon ridges & a wooded distant treeline ring,
 * tinted with sky-matching blue-green aerial perspective so the horizon dissolves softly into clear daylight air.
 */
export function buildHorizon(r, town = [-232, -226, 232, 222]) {
  const out = new THREE.Group();
  out.add(buildFarGround(town));
  const layers = [
    // Near wooded treeline silhouette (subtle canopy bumps + green-slate aerial haze)
    { radius: 760, height: 41, botCol: '#4b6154', topCol: '#5d776a', freq: 58, treeBumps: 0.14, opacity: 0.92 },
    // Mid coastal hills
    { radius: 880, height: 68, botCol: '#69859e', topCol: '#7b98b2', freq: 17, treeBumps: 0.04, opacity: 0.86 },
    // Far blue mountain/hill range melting into the horizon sky
    { radius: 1000, height: 102, botCol: '#85a6c7', topCol: '#9cbbe0', freq: 11, treeBumps: 0.0, opacity: 0.78 },
  ];

  for (const ly of layers) {
    const g = new THREE.CylinderGeometry(ly.radius, ly.radius, 1, 200, 1, true);
    const p = g.attributes.position;
    const colArr = new Float32Array(p.count * 3);
    const far = layers.indexOf(ly) * 0.2 + 0.4;
    const cBot = new THREE.Color(ly.botCol).lerp(HAZE, far), cTop = new THREE.Color(ly.topCol).lerp(HAZE, far);
    const phase = r(7);
    for (let i = 0; i < p.count; i++) {
      const a = Math.atan2(p.getZ(i), p.getX(i));
      const isTop = p.getY(i) > 0;
      if (isTop) {
        const ridge = 0.52 + 0.26 * Math.sin(a * 3 + phase) + 0.14 * Math.sin(a * 7 + phase * 2.3)
          + 0.08 * Math.sin(a * ly.freq + phase * 5.1)
          + ly.treeBumps * (0.5 + 0.5 * Math.sin(a * 113 + phase) * Math.cos(a * 71));
        p.setY(i, Math.max(3, ly.height * ridge));
        colArr[i * 3] = cTop.r; colArr[i * 3 + 1] = cTop.g; colArr[i * 3 + 2] = cTop.b;
      } else {
        p.setY(i, -4);
        colArr[i * 3] = cBot.r; colArr[i * 3 + 1] = cBot.g; colArr[i * 3 + 2] = cBot.b;
      }
    }
    g.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({
      vertexColors: true, side: THREE.BackSide, fog: false, transparent: true, opacity: ly.opacity, depthWrite: false,
    }));
    m.matrixAutoUpdate = false;
    out.add(m);
  }
  return out;
}
