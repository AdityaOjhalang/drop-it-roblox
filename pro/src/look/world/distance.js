// Layered distant city skyline & misty coastal horizon hills with true sky-blue atmospheric haze (no white paper!).
// Uses the same procedural architectural facade vocabulary as the menu city, rendered in bright sunny daylight
// with far towers progressively paler & bluer into the clear horizon air.
import * as THREE from 'three';
import { seeded } from '../geo.js';
import { HAZE } from '../sky.js';
import { buildFarGround } from './farground.js';
import { Quads, createFacadeMaterial, createRoofMaterial } from './neighbours.js';

/**
 * Builds the 3-layer distant city skyline (mid-rise horizon fabric, corporate hero towers, and far misty skyscrapers)
 * with varied crowns (Art-Deco setbacks, chamfered glass tops, twin towers, octagonal lanterns, spires) in 2 draw calls.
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

  const pushSlantTop = (x, y0, y1, z, w, d, slopeH, dir, col, bay, fl, seed) => {
    const hw = w / 2, hd = d / 2;
    const yL = dir > 0 ? y1 : y1 - slopeH, yR = dir > 0 ? y1 - slopeH : y1;
    const wh = [seed, bay, fl, -y1];
    const nw = Math.max(1, Math.round(w / bay)) * bay, nd = Math.max(1, Math.round(d / bay)) * bay;
    walls.quad([x - hw, y0, z + hd], [x + hw, y0, z + hd], [x + hw, yR, z + hd], [x - hw, yL, z + hd], [[0, y0], [nw, y0], [nw, yR], [0, yL]], col, wh);
    walls.quad([x + hw, y0, z - hd], [x - hw, y0, z - hd], [x - hw, yL, z - hd], [x + hw, yR, z - hd], [[0, y0], [nw, y0], [nw, yL], [0, yR]], col, wh);
    walls.quad([x + hw, y0, z + hd], [x + hw, y0, z - hd], [x + hw, yR, z - hd], [x + hw, yR, z + hd], [[0, y0], [nd, y0], [nd, yR], [0, yR]], col, wh);
    walls.quad([x - hw, y0, z - hd], [x - hw, y0, z + hd], [x - hw, yL, z + hd], [x - hw, yL, z - hd], [[0, y0], [nd, y0], [nd, yL], [0, yL]], col, wh);
    roofs.quad([x - hw, yL, z + hd], [x + hw, yR, z + hd], [x + hw, yR, z - hd], [x - hw, yL, z - hd], [[0, 0], [w, 0], [w, d], [0, d]], CROWN_TONES[0], [seed, 0, 0, 0]);
  };

  const pushOctagon = (x, y0, y1, z, rad, col, bay, fl, seed) => {
    const segs = 8, wh = [seed, bay, fl, -y1];
    const sideLen = 2 * rad * Math.sin(Math.PI / segs);
    const n = Math.max(1, Math.round(sideLen / bay)) * bay;
    const topPts = [];
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2 + Math.PI / 8, a1 = ((i + 1) / segs) * Math.PI * 2 + Math.PI / 8;
      const x0 = x + Math.cos(a0) * rad, z0 = z + Math.sin(a0) * rad;
      const x1 = x + Math.cos(a1) * rad, z1 = z + Math.sin(a1) * rad;
      walls.quad([x0, y0, z0], [x1, y0, z1], [x1, y1, z1], [x0, y1, z0], [[0, y0], [n, y0], [n, y1], [0, y1]], col, wh);
      topPts.push([x0, y1, z0]);
    }
    const c = CROWN_TONES[2];
    for (let i = 1; i < segs - 1; i++) {
      roofs.quad(topPts[0], topPts[i], topPts[i + 1], topPts[i + 1], [[0, 0], [1, 0], [1, 1], [0, 1]], c, [seed, 0, 0, 0]);
    }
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

  // Layer 1 & 2: Hero downtown skyline towers across multiple depth planes (190 m .. 360 m)
  const skyline = [
    [-235, -185, 28, 24, 106, 'setback', 2],
    [-168, -238, 26, 22, 134, 'slant', 0],
    [-116, -268, 25, 24, 152, 'setback', 1],
    [-66, -215, 24, 20, 76, 'wing', 4],
    [-16, -295, 22, 22, 118, 'oct', 3],
    [48, -228, 28, 22, 86, 'slant', 0],
    [102, -296, 28, 26, 162, 'setback', 3],
    [158, -248, 24, 22, 122, 'twin', 1],
    [212, -198, 26, 24, 94, 'oct', 2],
    [262, -148, 28, 22, 74, 'wing', 5],
    [-280, -98, 26, 28, 90, 'slant', 1],
    [-250, 32, 26, 22, 62, 'wing', 4],
    [-192, -322, 30, 26, 124, 'twin', 0],
    [22, -352, 32, 28, 144, 'slant', 3],
    [182, -330, 28, 26, 138, 'setback', 2],
    [268, 18, 24, 24, 58, 'setback', 4],
    [-318, -190, 30, 26, 86, 'wing', 5],
    // Layer 3: deeper far-ring silhouette towers (360 m .. 430 m, softer & bluer through atmospheric haze)
    [-265, -370, 34, 28, 132, 'setback', 3],
    [-85, -395, 32, 28, 158, 'slant', 0],
    [76, -405, 34, 30, 148, 'twin', 1],
    [255, -365, 32, 28, 120, 'oct', 3],
  ];

  // One downtown, not a wall: the towers stand far out, high in the middle of their cluster and lower to its sides, with open sky beside it.
  const far = maxHeight ? 1.2 : 1.9, middle = -2.05; // direction of the cluster: behind the building, to the left
  const crowd = (x, z) => Math.exp(-(((Math.atan2(z, x) - middle) / 0.42) ** 2));
  for (const [x0, z0, w, d, rawH, kind, palIdx] of skyline) {
    const x = x0 * far, z = z0 * far, near = crowd(x, z);
    if (!maxHeight && near < 0.12 && palIdx % 2) continue;
    const h = maxHeight ? Math.min(rawH, maxHeight * (0.56 + (rawH / 162) * 0.34)) : rawH * (0.42 + 0.72 * near);
    const sp = (base) => (maxHeight ? Math.min(base * 0.55, Math.max(4, maxHeight - h - 4)) : base);
    const seed = r();
    const bay = 1.65 + r() * 0.55, fl = 3.55 + r() * 0.35;
    const col = new THREE.Color(TOWER_PALETTES[palIdx % TOWER_PALETTES.length]).multiplyScalar(0.88 + r() * 0.22);

    if (kind === 'setback') {
      pushBox(x, 0, h * 0.56, z, w, d, col, bay, fl, seed);
      pushBox(x, h * 0.56, h * 0.82, z, w * 0.76, d * 0.76, col, bay, fl, seed + 0.1);
      pushBox(x, h * 0.82, h, z, w * 0.50, d * 0.50, col, bay, fl, seed + 0.2);
      pushBox(x, h, h + 5.5, z, w * 0.26, d * 0.26, CROWN_TONES[0], bay, fl, seed + 0.3);
      pushSpire(x, h + 5.5, z, sp(14 + r(14)));
    } else if (kind === 'slant') {
      pushSlantTop(x, 0, h, z, w, d, Math.min(24, h * 0.18), x < 0 ? 1 : -1, col, bay, fl, seed);
      pushBox(x + (x < 0 ? w * 0.54 : -w * 0.54), 0, h * 0.36, z + d * 0.14, w * 0.58, d * 0.72, col.clone().multiplyScalar(0.92), bay, fl, seed + 0.15);
    } else if (kind === 'oct') {
      const rad = Math.min(w, d) * 0.54;
      pushOctagon(x, 0, h * 0.88, z, rad, col, bay, fl, seed);
      pushOctagon(x, h * 0.88, h, z, rad * 0.76, CROWN_TONES[1], bay, fl, seed + 0.1);
      pushSpire(x, h, z, sp(10 + r(10)));
    } else if (kind === 'wing') {
      pushBox(x - w * 0.15, 0, h, z, w * 0.68, d * 0.78, col, bay, fl, seed);
      pushBox(x + w * 0.32, 0, h * 0.66, z + d * 0.2, w * 0.58, d * 0.84, col.clone().multiplyScalar(0.94), bay, fl, seed + 0.12);
      clutter(x - w * 0.15, h, z, w * 0.68, d * 0.78, seed);
    } else if (kind === 'twin') {
      const gap = w * 0.38;
      pushBox(x - gap, 0, h, z, w * 0.56, d * 0.78, col, bay, fl, seed);
      pushBox(x + gap, 0, h * 0.86, z + 5, w * 0.56, d * 0.78, col.clone().multiplyScalar(0.96), bay, fl, seed + 0.15);
      pushBox(x, 0, h * 0.22, z + 2, w * 1.4, d * 0.54, CROWN_TONES[1], bay, fl, seed + 0.25);
      pushSpire(x - gap, h, z, sp(12));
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
  const wm = new THREE.Mesh(walls.geometry(), createFacadeMaterial('skyline-w', 0.0020));
  const rm = new THREE.Mesh(roofs.geometry(), createRoofMaterial('skyline-r', 0.0020));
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
