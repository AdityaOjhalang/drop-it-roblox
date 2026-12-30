// Realistic multi-species summer trees & shrubs: broad lime/plane/maple street trees, dense columnar hornbeams,
// dense conifers, young trees & shrubs. Full closed volumetric crowns with dark interior core, sunlit outer mantle,
// 8-10 cm photographic CC0 leaves, grey-brown bark, wind sway, radial blast shock & full-fall sightline checks.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { seeded } from '../geo.js';
import { once } from '../breath.js';
import { SUN_DIR } from '../sky.js';
import { SHAKE, SHAKE_GLSL } from '../shake.js';
import { keep } from '../shared.js';

/**
 * Town trees. trunk: radius, fork: height of the first fork; crown: radius, half height and centre height (metres);
 * limbs: main branches; droop: how far the twigs hang; clump: size of a leaf mass; leaves: [hue, saturation, light] greens.
 */
const SPECIES = {
  // shape: how wide the crown is from its foot (0) to its top (1); limbs, open: how steep they rise at the foot and at the top; flat: height of a leaf mass
  lime: { trunk: [0.30, 0.42], fork: [2.3, 3.0], rad: [2.5, 3.3], half: [2.9, 3.7], mid: [5.4, 6.4], limbs: 8, droop: 0.1, clump: 0.92, flat: 0.8, card: 0.86, cards: 1350, bark: 0x8d857a,
    shape: [0.85, 1.0, 0.95, 0.75, 0.45], leaves: [[0.257, 0.50, 0.29], [0.249, 0.50, 0.30], [0.268, 0.46, 0.26]] },
  plane: { trunk: [0.40, 0.56], fork: [3.0, 3.8], rad: [3.4, 4.5], half: [2.3, 3.0], mid: [6.0, 7.0], limbs: 7, droop: 0.0, clump: 1.12, flat: 0.62, card: 0.95, cards: 1400, bark: 0xaea690, mottle: 0x746b56,
    shape: [0.6, 0.9, 1.0, 0.9, 0.6], leaves: [[0.263, 0.40, 0.30], [0.252, 0.42, 0.31], [0.271, 0.38, 0.27]] },
  maple: { trunk: [0.26, 0.36], fork: [2.0, 2.6], rad: [2.3, 3.0], half: [2.0, 2.6], mid: [4.4, 5.3], limbs: 7, droop: 0.0, clump: 0.86, flat: 0.72, card: 0.82, cards: 1250, bark: 0x6e655c,
    shape: [0.9, 1.0, 0.9, 0.7, 0.4], leaves: [[0.270, 0.42, 0.25], [0.285, 0.38, 0.23], [0.264, 0.46, 0.27]], autumn: 0.16 },
  birch: { trunk: [0.17, 0.24], fork: [2.8, 3.6], rad: [1.6, 2.2], half: [2.9, 3.7], mid: [5.8, 6.9], limbs: 9, droop: 0.9, clump: 0.58, flat: 1.25, card: 0.62, cards: 1000, bark: 0xe6e2d8, pale: true, mottle: 0x3b3a36,
    shape: [0.8, 1.0, 0.85, 0.6, 0.3], leaves: [[0.252, 0.50, 0.33], [0.246, 0.46, 0.34]], autumn: 0.12 },
  poplar: { trunk: [0.24, 0.32], fork: [1.3, 1.9], rad: [1.1, 1.5], half: [3.9, 4.9], mid: [6.0, 7.0], limbs: 15, droop: -1.0, clump: 0.62, flat: 1.5, card: 0.70, cards: 1150, bark: 0x7d7468,
    shape: [0.75, 1.0, 0.95, 0.8, 0.35], leaves: [[0.274, 0.40, 0.24], [0.274, 0.38, 0.27]] },
  pine: { trunk: [0.24, 0.34], fork: [4.2, 5.4], rad: [2.5, 3.4], half: [1.2, 1.7], mid: [6.6, 7.8], limbs: 7, droop: -0.1, clump: 0.86, flat: 0.42, card: 0.86, cards: 560, bark: 0x8a5f46, mottle: 0x5a3e30, needle: true,
    shape: [0.8, 1.0, 1.0, 0.8, 0.5], leaves: [[0.360, 0.26, 0.30], [0.340, 0.30, 0.32]] },
  spruce: { trunk: [0.22, 0.30], fork: [5.0, 6.5], rad: [1.8, 2.5], half: [3.6, 4.7], mid: [4.8, 5.9], limbs: 0, droop: 0.3, clump: 0.62, flat: 0.4, card: 0.92, cards: 620, bark: 0x6a5a4c, needle: true,
    shape: [1], leaves: [[0.380, 0.26, 0.26], [0.350, 0.30, 0.28]] },
  young: { trunk: [0.09, 0.13], fork: [1.8, 2.2], rad: [1.0, 1.5], half: [1.3, 1.9], mid: [3.2, 3.9], limbs: 6, droop: -0.2, clump: 0.46, flat: 0.8, card: 0.58, cards: 480, bark: 0x97897a,
    shape: [0.8, 1.0, 0.9, 0.7, 0.4], leaves: [[0.257, 0.50, 0.31], [0.271, 0.46, 0.29]] },
  shrub: { trunk: [0.04, 0.06], fork: [0.2, 0.3], rad: [0.8, 1.3], half: [0.5, 0.75], mid: [0.6, 0.85], limbs: 5, droop: 0, clump: 0.42, flat: 0.8, card: 0.5, cards: 200, bark: 0x6e6254,
    shape: [1, 1, 0.9, 0.7], leaves: [[0.274, 0.40, 0.28], [0.260, 0.42, 0.26], [0.300, 0.34, 0.26], [0.244, 0.36, 0.28]] },
};
/** four sprays of leaves on their twigs, drawn here: the tone of each leaf only, the tree gives the colour. Smaller pictures keep
 * as much leaf as the big one, so that a tree does not get thin far away. */
export const sprayTexture = once(function* () {
  const S = 1024, C = S / 2, c = document.createElement('canvas'), r = seeded(404);
  c.width = c.height = S;
  const g = c.getContext('2d', { willReadFrequently: true });
  for (let k = 0; k < 4; k++) {
    g.save(); g.translate((k % 2) * C, (k >> 1) * C); g.beginPath(); g.rect(3, 3, C - 6, C - 6); g.clip();
    const leaves = [];
    const twig = (x, y, a, len, w, deep) => {
      const n = 10, step = len / n;
      for (let i = 0; i < n; i++) {
        const x1 = x + Math.cos(a) * step, y1 = y + Math.sin(a) * step;
        g.strokeStyle = 'rgb(120,96,74)'; g.lineWidth = w * (1 - i / n * 0.7); g.beginPath(); g.moveTo(x, y); g.lineTo(x1, y1); g.stroke();
        if (deep && i < 9) twig(x1, y1, a + (i % 2 ? 1 : -1) * r(1.05, 0.5), len * r(0.56, 0.34) * (1 - i * 0.055), w * 0.5, 0);
        if (!deep || i > 5) for (const s of [-1, 1]) if (r() < 0.74) leaves.push([x1 + r(9, -9), y1 + r(9, -9), a + s * r(1.7, 0.3), r(37, 20)]);
        x = x1; y = y1; a += r(0.16, -0.16);
      }
      leaves.push([x, y, a, 34]);
    };
    twig(C / 2, C - 4, -Math.PI / 2 + r(0.14, -0.14), C * r(0.80, 0.70), 6, 1);
    leaves.sort(() => r() - 0.5);
    for (const [x, y, a, l] of leaves) {
      const v = r(1.02, 0.62) * (0.86 + 0.14 * (1 - y / C)), warm = r(0.12, -0.03), w = l * r(0.56, 0.36);
      g.save(); g.translate(x, y); g.rotate(a);
      const col = (q) => `rgb(${Math.min(255, 224 * v * q * (1 + warm)) | 0},${Math.min(255, 236 * v * q) | 0},${Math.min(255, 205 * v * q * (1 - warm)) | 0})`;
      for (const s of [-1, 1]) { // two halves of the blade, one turned more to the light
        g.fillStyle = col(s > 0 ? 1.06 : 0.82); g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(l * 0.25, s * w * 1.3, l * 0.7, s * w, l, 0); g.closePath(); g.fill();
      }
      g.restore();
    }
    g.restore();
    yield;
  }
  // the pictures for the distance
  const cut_ = 0.44 * 255, mipmaps = [];
  let data = new Uint8ClampedArray(g.getImageData(0, 0, S, S).data), size = S, goal = 0;
  const cover = (d, m) => { let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] * m > cut_) n++; return n / (d.length / 4); };
  goal = cover(data, 1);
  for (;;) {
    yield;
    mipmaps.push({ data: new Uint8Array(data.buffer), width: size, height: size });
    if (size === 1) break;
    const half = size >> 1, next = new Uint8ClampedArray(half * half * 4);
    for (let y = 0; y < half; y++) { if (y % 64 === 63) yield; for (let x = 0; x < half; x++) {
      let a = 0, cr = 0, cg = 0, cb = 0;
      for (const o of [0, 4, size * 4, size * 4 + 4]) { const i = (y * 2 * size + x * 2) * 4 + o, w = data[i + 3] + 0.5; a += data[i + 3]; cr += data[i] * w; cg += data[i + 1] * w; cb += data[i + 2] * w; }
      next.set([cr / (a + 2), cg / (a + 2), cb / (a + 2), a / 4], (y * half + x) * 4);
    } }
    data = next; size = half;
    if (size >= 8) {
      let lo = 0.5, hi = 4;
      for (let k = 0; k < 9; k++) { const m = (lo + hi) / 2; if (cover(data, m) < goal) lo = m; else hi = m; if (size > 200) yield; }
      const shown = new Uint8ClampedArray(data);
      for (let i = 3; i < shown.length; i += 4) shown[i] = data[i] * hi;
      data = shown;
    }
  }
  const sprays = keep(new THREE.DataTexture(mipmaps[0].data, S, S));
  sprays.mipmaps = mipmaps;
  sprays.colorSpace = THREE.SRGBColorSpace;
  sprays.minFilter = THREE.LinearMipmapLinearFilter; sprays.magFilter = THREE.LinearFilter;
  sprays.anisotropy = 4;
  sprays.needsUpdate = true;
  return sprays;
});
// what the old names of the site mean now
const KINDS = { broad: ['lime', 'plane', 'maple', 'birch'], tall: ['poplar', 'birch'], conifer: ['spruce', 'pine'], young: ['young'], shrub: ['shrub'] };
const ANY = ['lime', 'plane', 'maple', 'birch', 'lime', 'poplar', 'spruce', 'pine', 'young'];

/** 2D distance from point (px, pz) to segment (ax, az)-(bx, bz). */
export function pointSegDist2D(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
  if (l2 < 1e-6) return Math.hypot(px - ax, pz - az);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2));
  return Math.hypot(px - (ax + t * dx), pz - (az + t * dz));
}

/** Check if a tree at (x, z) with radius `rad` and height `h` collides with buildings, roads, landing zones, or camera sightlines. */
export function isSpotClear(x, z, rad, h, { buildings = [], roads = [], zones = [], sightlines = [], extraSkip = null } = {}) {
  const trunkR = Math.max(0.45, rad * 0.35);
  const crownPad = Math.max(0.85, rad * 0.58);
  for (const b of buildings) {
    if (x >= b.x0 - crownPad && x <= b.x1 + crownPad && z >= b.z0 - crownPad && z <= b.z1 + crownPad) return false;
  }
  for (const rd of roads) {
    if (x >= rd.x0 - trunkR - 0.55 && x <= rd.x1 + trunkR + 0.55 && z >= rd.z0 - trunkR - 0.55 && z <= rd.z1 + trunkR + 0.55) return false;
  }
  for (const zn of zones) {
    if (x >= zn.x0 - trunkR && x <= zn.x1 + trunkR && z >= zn.z0 - trunkR && z <= zn.z1 + trunkR) return false;
  }
  for (const sl of sightlines) {
    const [cx, cy, cz] = sl.from, [tx, ty, tz] = sl.to;
    const dx = tx - cx, dy = ty - cy, dz = tz - cz;
    const len2 = dx * dx + dz * dz;
    if (len2 < 1) continue;
    const t = ((x - cx) * dx + (z - cz) * dz) / len2;
    if (t < -0.02 || t > 1.02) continue;
    const tc = Math.max(0, Math.min(1, t));
    const px = cx + dx * tc, pz = cz + dz * tc;
    const rayY = cy + dy * tc;
    const halfWidth = (sl.halfW ?? 8.0) * (0.30 + 0.70 * tc) + rad + 1.4;
    const distXZ = Math.hypot(x - px, z - pz);
    if (distXZ < halfWidth && h + 1.4 > Math.max(0, rayY - (sl.lowPad ?? 14))) return false;
  }
  if (extraSkip && extraSkip(x, z, rad)) return false;
  return true;
}

/**
 * Build all camera sightlines across start, street, landing, AND the ENTIRE fall/chase camera arc
 * for every job of the building on both PC (1600x900) and phone (390x796).
 */
export function buildSightlines(building) {
  const id = building?.id ?? 'harbour-house';
  const xs = building?.grid?.x ?? [-15, 15];
  const zs = building?.grid?.z ?? [-6.3, 6.3];
  const levels = building?.grid?.levels;
  const tall = levels ? levels[levels.length - 1] : (building?.grid?.storeys ?? 6) * (building?.grid?.height ?? 3.2);
  const wide = xs[xs.length - 1] - xs[0];
  const size = Math.max(wide / 30, tall / 19.2);
  const lines = [];
  const addLine = (from, to, halfW = Math.min(16, wide * 0.45), lowPad = 16) => lines.push({ from, to, halfW, lowPad });

  // Helper to sweep camera along a fall chase arc from startCam -> endCam
  const addChaseArc = (startPos, startTgt, endPos, endTgt, halfW, lowPad, steps = 5) => {
    for (let i = 0; i <= steps; i++) {
      const f = i / steps;
      addLine(
        startPos.map((v, k) => v + (endPos[k] - v) * f),
        startTgt.map((v, k) => v + (endTgt[k] - v) * f),
        halfW,
        lowPad,
      );
    }
  };

  if (id === 'glass-tower' || tall > 100) {
    // PC & phone start/home cameras
    addLine([-46, 2.0, 104], [0, 28, 0], 15, 36);
    addLine([-50, 2.2, 158], [0, 30, 0], 16, 38);
    // PC street/fall camera sweeping through the entire collapse into settled square & park piles
    addChaseArc([-48, 2.1, 106], [0, 36, 2], [-46, 48, 106], [0, 10, 2], 16, 40, 6);
    addChaseArc([-48, 2.1, 106], [0, 36, 2], [-34, 58, 92], [0, 10, 12], 16, 40, 5);
    // Phone street/fall chase arc (swings closer to yaw -0.22, pitch 0.62)
    addChaseArc([-50, 2.4, 128], [0, 36, 6], [-26, 72, 114], [0, 10, 8], 16, 42, 5);
    // Park lay-result inspect camera
    addLine([65, 62, 95], [0, 10, 35], 15, 24);
    addLine([-48, 56, 108], [0, 10, 0], 16, 26);
  } else if (id === 'pencil-office' || tall > 50) {
    addLine([-6, 4.0, 118], [0, 20, 0], 10.5, 26);
    addLine([-5, 4.0, 148], [0, 22, 0], 11.5, 28);
    // PC & phone fall chase arcs from low street camera up to settled strip/sections pile
    addChaseArc([23.5, 4.6, 118], [-1.5, 24, 14], [32, 42, 112], [0, 8, 26], 11, 26, 5);
    addChaseArc([13.5, 4.6, 134], [0, 24, 6], [16, 62, 118], [0, 8, 24], 11.5, 28, 5);
    addLine([92, 62, 108], [0, 8, 36], 12, 20);
  } else if (id === 'brick-house') {
    addLine([30 * size, 11 * size + tall * 0.42, 37 * size + 3], [0, tall * 0.42, 3], 13, 20);
    addLine([48 * size, tall * 1.15, 62 * size], [0, tall * 0.44, 1], 14, 22);
    addLine([-4 * size, tall * 0.74, 46.5 * size], [0, tall * 0.46, 0], 13, 20);
    addLine([30 * size, tall * 1.4, 62 * size], [0, tall * 0.44, 0], 14, 22);
    addChaseArc([26, 3.5, 48], [0, 14, 0], [32, 18, 52], [0, 6, 0], 12, 18, 4);
    addLine([24 * size, tall * 1.05, 58 * size], [12, 5, 0], 13, 18);
  } else {
    addLine([30, 19.1, 40], [0, 8.1, 3], 13.5, 16);
    addLine([48, 22.1, 62], [0, 8.5, 1], 14.5, 18);
    addLine([-4, 14.2, 46.5], [0, 8.8, 0], 13.5, 16);
    addLine([30, 26.9, 62], [0, 8.5, 0], 14.5, 18);
    addLine([44, 27.8, 56], [0, 3.5, 11], 13.5, 14);
    addLine([56, 38.4, 82], [0, 3.0, 11], 14.5, 16);
    addLine([-15, 5.2, 14], [-29, 2.7, -1], 5.5, 8);
  }
  return lines;
}

/** Shared foliage material: volumetric crown-sphere shading, deep dark interior core AO, sunlit translucency, wind & blast shock. */
function makeFoliageMaterial(map, uniforms, key, atlas) {
  const mat = new THREE.MeshStandardMaterial({
    map,
    alphaTest: 0.44,
    alphaToCoverage: true, // fine leaves without steps at their edges
    side: THREE.DoubleSide,
    roughness: 0.74,
    metalness: 0.0,
    envMapIntensity: 0.70,
  });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = uniforms.uTime;
    Object.assign(sh.uniforms, SHAKE);
    sh.uniforms.uShockOrigin = uniforms.uShockOrigin;
    sh.uniforms.uShockParam = uniforms.uShockParam;
    sh.uniforms.uSunDir = uniforms.uSunDir;

    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', /* glsl */`#include <common>
attribute vec4 aCrown;    // xyz = crown-sphere normal, w = radial depth [0=dark inner core .. 1=bright outer shell]
attribute vec4 aLeafInfo; // xy = tree root xz, z = height factor [0..1], w = which spray of the picture + autumn [0..1)
uniform float uTime;
uniform vec2 uShockOrigin;
uniform vec4 uShockParam;
varying vec3 vCrownW;
varying vec3 vWorldP;
varying float vAutumn;
varying float vDustAmt;
varying float vLeafAO;
varying float vOuter;
${SHAKE_GLSL}`)
      .replace('#include <defaultnormal_vertex>', 'vec3 transformedNormal = normalMatrix * aCrown.xyz;')
      .replace('#include <begin_vertex>', /* glsl */`#include <begin_vertex>
  vec4 instW = instanceMatrix * vec4(transformed, 1.0);
  vec2 rootXZ = aLeafInfo.xy;
  float hFac = aLeafInfo.z;
  vAutumn = fract(aLeafInfo.w);
  vOuter = aCrown.w;
  ${atlas ? 'vMapUv = (vec2(uv.x, 1.0 - uv.y) + vec2(mod(floor(aLeafInfo.w), 2.0), floor(aLeafInfo.w / 2.0))) * 0.5;' : ''}
  // Multi-frequency breeze sway + fine leaf flutter
  float phase = rootXZ.x * 0.17 + rootXZ.y * 0.13;
  float gust = sin(uTime * 1.15 + phase) * 0.55 + sin(uTime * 2.3 + phase * 1.9) * 0.28;
  float flutter = sin(uTime * 4.8 + phase * 3.1 + position.x * 6.0 + position.y * 5.0) * 0.04;
  vec2 sway = vec2(gust * 0.14 + flutter, gust * 0.08 - flutter * 0.7) * (0.20 + hFac * 0.85) * (0.4 + 0.6 * vOuter);
  sway *= 0.55 + 0.45 * position.y; // the end of a twig moves more than its foot
  // Radial blast shock wave pushing canopies outward + damped spring rebound
  vec2 fromBlast = rootXZ - uShockOrigin;
  float bDist = max(2.0, length(fromBlast));
  vec2 bDir = fromBlast / bDist;
  float shockPower = uShockParam.x;
  float shockAge = uTime - uShockParam.y;
  float waveSpeed = uShockParam.z;
  float waveT = shockAge - bDist / max(1.0, waveSpeed);
  float shockPush = 0.0;
  if (shockPower > 0.01 && waveT > 0.0 && waveT < 5.5) {
    float env = exp(-waveT * 1.75) * smoothstep(0.0, 0.16, waveT);
    float falloff = 1.0 / (1.0 + bDist * bDist * 0.00055);
    float osc = 0.65 + 0.55 * sin(waveT * 11.5);
    shockPush = shockPower * env * falloff * osc * (0.4 + hFac * 1.15);
  }
  sway += bDir * shockPush;
  // the wave of a charge: the crown goes with it, swings back and forth, and the leaves flutter
  vec4 gale = shake(vec3(rootXZ.x, 5.0, rootXZ.y), 4.6 + phase - floor(phase), 1.0);
  float ruffle = length(gale.xz);
  sway += gale.xz * (0.16 + hFac * hFac * 1.5) * (0.7 + 0.3 * vOuter);
  if (gale.w > 0.0) sway += vec2(sin(gale.w * 38.0 + position.x * 9.0 + rootXZ.x + hFac * 40.0), cos(gale.w * 33.0 + position.y * 8.0 + hFac * 31.0)) * ruffle * 0.10 * position.y;
  vec4 wFinal = modelMatrix * instW;
  wFinal.xyz += vec3(sway.x, -abs(shockPush) * 0.18 + flutter * 0.3, sway.y);
  vWorldP = wFinal.xyz;
  vCrownW = normalize(mat3(modelMatrix) * aCrown.xyz);
  // Deep realistic crown depth: dark shady interior core + bright sunlit upper outer mantle
  float skyExpose = clamp(aCrown.y * 0.55 + 0.55, 0.0, 1.0);
  vLeafAO = mix(0.20, 1.12, vOuter * (0.42 + 0.58 * skyExpose));
  // Dust only reaches trees inside the expanding landing cloud radius (uShockParam.w encodes cloud reach & density)
  float cloudReach = max(1.0, uShockParam.w * 72.0);
  float inCloud = 1.0 - smoothstep(cloudReach * 0.45, cloudReach, bDist);
  vDustAmt = clamp(uShockParam.w * inCloud * (0.28 + 0.72 * max(0.0, vCrownW.y)), 0.0, 0.36);`)
      .replace('#include <project_vertex>', /* glsl */`
  vec4 mvPosition = viewMatrix * vec4(vWorldP, 1.0);
  gl_Position = projectionMatrix * mvPosition;`);

    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', /* glsl */`#include <common>
uniform vec3 uSunDir;
varying vec3 vCrownW;
varying vec3 vWorldP;
varying float vAutumn;
varying float vDustAmt;
varying float vLeafAO;
varying float vOuter;`)
      .replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
  if (vAutumn > 0.01) {
    float lum = dot(diffuseColor.rgb, vec3(0.28, 0.58, 0.14));
    vec3 warmGold = vec3(lum * 1.48, lum * 0.94, lum * 0.20);
    vec3 russet = vec3(lum * 1.32, lum * 0.54, lum * 0.16);
    vec3 autCol = mix(warmGold, russet, clamp((vAutumn - 0.5) * 2.0, 0.0, 1.0));
    diffuseColor.rgb = mix(diffuseColor.rgb, autCol, clamp(vAutumn * 1.35, 0.0, 0.95));
  }
  diffuseColor.rgb *= vLeafAO;
  { // a spray seen from its edge would draw its leaves into threads: near the eye it is left out, there the sky shows through
    float edge = abs(dot(normalize(cross(dFdx(vWorldP), dFdy(vWorldP))), normalize(cameraPosition - vWorldP)));
    float near = 1.0 - smoothstep(22.0, 48.0, distance(cameraPosition, vWorldP));
    diffuseColor.a *= mix(1.0, smoothstep(0.26, 0.48, edge), near);
  }
  // Earthy grey-brown demolition dust on upper leaves only when the cloud arrives — keeps green visible
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.36, 0.33, 0.29), vDustAmt);`)
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
      .replace('#include <emissivemap_fragment>', /* glsl */`#include <emissivemap_fragment>
  // Sunlit subsurface translucency on outer sun-kissed leaves (interior stays dark for crisp 3D depth)
  vec3 viewD = normalize(cameraPosition - vWorldP);
  float backLight = pow(max(0.0, 0.25 + 0.75 * dot(-viewD, uSunDir)), 2.0) * vOuter;
  float sunWrap = max(0.0, dot(normalize(vCrownW), uSunDir)) * vOuter;
  vec3 sssTint = mix(vec3(0.27, 0.50, 0.13), vec3(0.70, 0.40, 0.06), clamp(vAutumn, 0.0, 1.0));
  // light that comes through: yellow-green, on the side away from the sun and where one looks towards it
  float through = max(0.0, -dot(normalize(vCrownW), uSunDir)) * 0.35 + backLight;
  totalEmissiveRadiance += diffuseColor.rgb * (0.03 + sunWrap * 0.10) * (1.0 - vDustAmt * 0.7) + (sssTint * 1.6 + 0.35) * diffuseColor.rgb * through * vOuter * (1.0 - vDustAmt * 0.7);`);
  };
  mat.customProgramCacheKey = () => `foliage-v6-${key}`;
  return mat;
}

/**
 * Builds realistic multi-species trees and shrubs with full closed volumetric summer crowns,
 * warm grey-brown bark, distance LOD, wind sway, radial blast shock & strict obstacle/sightline avoidance.
 */
export function* buildTrees(M, rSite, {
  detail = 1,
  spots = [],
  shrubSpots = [],
  obstacles = {},
} = {}) {
  const out = new THREE.Group(), r = seeded(1 + ((rSite() * 1e6) | 0));
  const trunkGeos = [];
  const broadCards = [];
  const coniferCards = [];
  const placed = [];

  const lerp = (a, b, t) => a + (b - a) * t;
  const pickRange = ([lo, hi]) => lerp(lo, hi, r());

  const UP = new THREE.Vector3(0, 1, 0);
  /** a piece of wood from a to b, painted in its bark colour */
  const wood = (a, b, rBot, rTop, segs, sp) => {
    const dir = new THREE.Vector3().subVectors(b, a), len = dir.length();
    if (len < 0.04) return;
    const g = new THREE.CylinderGeometry(rTop, rBot, len + Math.min(0.08, len * 0.1), segs, sp.mottle && rBot > 0.08 ? 3 : 1, true); // a little longer: no slit where two pieces meet
    g.translate(0, len / 2, 0);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, dir.normalize()));
    g.translate(a.x, a.y, a.z);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * Math.max(1, len * 0.75));
    const n = g.toNonIndexed(); g.dispose();
    const c = new THREE.Color(sp.bark), m = new THREE.Color(sp.mottle ?? sp.bark), p = n.attributes.position.count, col = new Float32Array(p * 3);
    const at = n.attributes.position, hash = (x) => { const h = Math.sin(x) * 43758.5453; return h - Math.floor(h); };
    for (let i = 0; i < p; i++) { // one tone per corner, so that no triangle shows
      const h = hash(Math.round(at.getX(i) * 40) * 12.9 + Math.round(at.getY(i) * 40) * 78.2 + Math.round(at.getZ(i) * 40) * 37.7);
      const k = sp.mottle && h < 0.3 ? m : c, v = (0.85 + hash(h * 91) * 0.3) * (sp.pale ? 0.9 : 0.5); // street bark is dark; birch stays pale
      col[i * 3] = k.r * v; col[i * 3 + 1] = k.g * v; col[i * 3 + 2] = k.b * v;
    }
    n.setAttribute('color', new THREE.BufferAttribute(col, 3));
    trunkGeos.push(n);
  };
  const v3 = (x, y, z) => new THREE.Vector3(x, y, z);

  const emitTree = (x, z, scale = 1, kind = null, forceKeep = false) => {
    // no two alike beside each other: neither the kind nor the size of the nearest one
    const all = KINDS[kind] ?? (SPECIES[kind] ? [kind] : ANY);
    let beside = null, nearest = 18;
    for (const p of placed) { const d = Math.hypot(p.x - x, p.z - z); if (p.kind !== 'shrub' && d < nearest) { nearest = d; beside = p; } }
    const others = all.filter((n) => n !== beside?.kind), list = others.length ? others : all;
    const spName = list[(r() * list.length) | 0];
    const sp = SPECIES[spName];
    const big = beside ? beside.big < 0.5 : r() < 0.5, k0 = r() * 0.5 + (big ? 0.5 : 0);
    const s = scale * lerp(0.78, 1.2, k0);
    const rad = pickRange(sp.rad) * s, half = pickRange(sp.half) * s, mid = pickRange(sp.mid) * s;
    const fork = pickRange(sp.fork) * s, trunk = pickRange(sp.trunk) * s * (spName === 'shrub' ? 1 : 0.6);
    const totalH = mid + half * 1.1;
    if (!forceKeep && !isSpotClear(x, z, spName === 'shrub' ? rad * 0.65 : rad * 0.85, totalH, obstacles)) return false;

    const distOrig = Math.hypot(x, z);
    const lod = distOrig > 110 ? 2 : distOrig > 62 ? 1 : 0;
    const segs = lod ? 5 : detail < 1 ? 6 : 9;
    const masses = []; // [centre, radius, share of its leaves]
    const leanX = lerp(-0.45, 0.45, r()) * s, leanZ = lerp(-0.45, 0.45, r()) * s;
    // the stem: not straight, thinner after every limb
    const stemTop = spName === 'spruce' ? mid + half : spName === 'pine' ? mid + half * 0.4 : mid + half * 0.72;
    const wob = [r() * 6.3, r() * 6.3];
    const stem = (y) => { const k = y / stemTop; return v3(x + leanX * k * k + Math.sin(k * 5 + wob[0]) * 0.09 * s * k, y, z + leanZ * k * k + Math.sin(k * 4.3 + wob[1]) * 0.09 * s * k); };

    if (spName !== 'shrub') {
      wood(v3(x, -0.1, z), stem(0.32 * s), trunk * 1.75, trunk * 1.12, segs, sp);
      if (!lod) for (let k = 0, a = r() * 6.3; k < 4; k++, a += 1.6) wood(v3(x, 0.24 * s, z), v3(x + Math.cos(a) * trunk * 2.6, -0.04, z + Math.sin(a) * trunk * 2.6), trunk * 0.4, trunk * 0.12, 4, sp);
      const n = lod ? 3 : 7, wide = (y) => trunk * (y < fork ? 1.12 - 0.22 * (y / fork) : 0.9 * Math.pow(Math.max(0, 1 - (y - fork) / (stemTop - fork + 0.01)), 0.8) + 0.05);
      for (let i = 0; i < n; i++) { const a = 0.32 * s + ((stemTop - 0.32 * s) * i) / n, b = 0.32 * s + ((stemTop - 0.32 * s) * (i + 1)) / n; wood(stem(a), stem(b), wide(a), wide(b), segs, sp); }
    }

    if (spName === 'spruce') {
      // tiers of hanging boughs of unequal length, wide at the foot, a spire on top
      const tiers = lod ? 6 : 12, foot = 1.0 * s, height = mid + half - foot;
      for (let t = 0; t < tiers; t++) {
        const k = (t + r() * 0.5) / tiers, y = foot + k * height, n = lod ? 4 : 6;
        for (let b = 0, a = r() * 6.3; b < n; b++, a += (Math.PI * 2) / n) {
          const reach = rad * (1 - k * 0.88) * lerp(0.7, 1.12, r()), at = stem(y), aa = a + lerp(-0.25, 0.25, r());
          const tip = v3(at.x + Math.cos(aa) * reach, y - reach * lerp(0.12, 0.34, r()), at.z + Math.sin(aa) * reach);
          if (!lod) wood(v3(at.x, y + reach * 0.08, at.z), tip, trunk * 0.18 * (1 - k * 0.6), 0.012, 3, sp);
          for (const f of [0.4, 0.8]) masses.push([v3(lerp(at.x, tip.x, f), lerp(y + reach * 0.08, tip.y, f) - 0.05, lerp(at.z, tip.z, f)), Math.max(0.24, reach * 0.3) * (1.15 - f * 0.4), 1]);
        }
      }
      masses.push([stem(stemTop), 0.34 * s, 1]);
    } else {
      // limbs go off all the way up, each parting into boughs; the leaves sit in uneven masses at their ends, with air between them
      const limbs = Math.max(3, Math.round(sp.limbs * (lod === 2 ? 0.6 : 1) * lerp(0.85, 1.2, r()))), a0 = r() * 6.3, bare = r() * 6.3;
      const low = spName === 'shrub' ? 0.05 : fork, high = spName === 'shrub' ? 0.1 : stemTop * 0.96;
      const shape = (u) => { const q = Math.min(0.999, Math.max(0, u)) * (sp.shape.length - 1), i = q | 0; return lerp(sp.shape[i], sp.shape[i + 1] ?? sp.shape[i], q - i); };
      for (let i = 0; i < limbs; i++) {
        const up = (i + r() * 0.7) / limbs, a = a0 + i * 2.39996 + lerp(-0.35, 0.35, r());
        const from = spName === 'shrub' ? v3(x, 0.05, z) : stem(lerp(low, high, up * 0.92));
        const thin = Math.abs(Math.atan2(Math.sin(a - bare), Math.cos(a - bare))) < 0.7 ? 0.62 : 1; // one side is poorer
        const reach = rad * shape(up) * lerp(0.62, 1.12, r()) * thin * 0.86;
        const topY = lerp(mid - half * 0.62, mid + half * 0.8, up) + lerp(-0.14, 0.14, r()) * half - sp.droop * 0.25 * s;
        const end = v3(from.x + Math.cos(a) * reach, Math.max(from.y - reach * 0.35, topY), from.z + Math.sin(a) * reach);
        const bend = v3().lerpVectors(from, end, 0.5); bend.y += reach * 0.16; bend.x += lerp(-0.12, 0.12, r()) * reach; bend.z += lerp(-0.12, 0.12, r()) * reach;
        const w = trunk * (spName === 'shrub' ? 0.6 : sp.limbs > 10 ? 0.26 : 0.46) * (1 - up * 0.5);
        if (lod < 2) { wood(from, bend, w, w * 0.66, lod ? 4 : 6, sp); wood(bend, end, w * 0.66, w * 0.24, lod ? 4 : 5, sp); }
        const m = sp.clump * s * lerp(0.7, 1.25, r());
        masses.push([end.clone().add(v3(0, -sp.droop * 0.2 * s, 0)), m, 1]);
        const boughs = lod === 2 ? 1 : sp.limbs > 10 ? 1 : lod ? 2 : 3;
        for (let t = 0; t < boughs; t++) {
          const f = 0.3 + (t + r() * 0.6) * 0.26, side = a + (t % 2 ? 1 : -1) * lerp(0.55, 1.35, r());
          const twig = f < 0.5 ? v3().lerpVectors(from, bend, f * 2) : v3().lerpVectors(bend, end, f * 2 - 1), l = reach * lerp(0.3, 0.55, r());
          const tip = twig.clone().add(v3(Math.cos(side) * l, l * (lerp(0.15, 0.9, r()) - sp.droop * 0.7), Math.sin(side) * l));
          if (spName === 'pine') tip.y = twig.y + lerp(0.1, 0.6, r()) * s;
          if (!lod) { const half_ = v3().lerpVectors(twig, tip, 0.5); half_.y += l * 0.1; wood(twig, half_, w * 0.32, w * 0.2, 4, sp); wood(half_, tip, w * 0.2, 0.014, 4, sp); }
          masses.push([tip, m * lerp(0.55, 0.95, r()), 1]);
        }
      }
      if (spName !== 'pine' && spName !== 'shrub') { // the top, uneven too, and a little shade inside
        for (let i = 0; i < 3; i++) masses.push([stem(stemTop).add(v3(lerp(-0.3, 0.3, r()) * rad, lerp(-0.1, 0.24, r()) * half, lerp(-0.3, 0.3, r()) * rad)), sp.clump * s * lerp(0.55, 0.95, r()), 1]);
        for (let i = 0; i < 4; i++) masses.push([stem(lerp(mid - half * 0.4, mid + half * 0.5, i / 3)).add(v3(lerp(-0.3, 0.3, r()) * rad, 0, lerp(-0.3, 0.3, r()) * rad)), sp.clump * s * 0.8, 0.45]);
      }
    }

    // leaves: twigs that stand out of every mass, more above than below, lit as part of the mass and of the whole crown
    const isAutumn = !!sp.autumn && r() < sp.autumn;
    const pal = sp.leaves[(r() * sp.leaves.length) | 0];
    const autumnVal = isAutumn ? lerp(0.5, 0.95, r()) : 0;
    const share = (lod === 0 ? 1 : lod === 1 ? 0.42 : 0.13) * (detail < 1 ? 0.36 : 1);
    const count = Math.max(24, Math.round(sp.cards * share));
    const sizeMul = (lod === 0 ? 1 : lod === 1 ? 1.4 : 2.2) * (detail < 1 ? 1.45 : 1);
    const total = masses.reduce((a, c) => a + c[1] * c[1] * c[2], 0);
    const targetCards = sp.needle ? coniferCards : broadCards;
    let done = 0, sum = 0;
    for (const [c, cr, much] of masses) {
      sum += cr * cr * much;
      const n = Math.round((count * sum) / total) - done;
      done += n;
      const tone = lerp(0.84, 1.18, r()), hue = lerp(-0.014, 0.014, r()); // each mass its own green
      for (let i = 0; i < n; i++) {
        const u = Math.min(1, lerp(-0.62, 1.05, r())), a = r() * 6.283, f = Math.sqrt(Math.max(0, 1 - u * u)), d = lerp(0.25, 0.78, Math.sqrt(r()));
        const lx = c.x + f * Math.cos(a) * d * cr, ly = Math.max(0.1, c.y + u * d * cr * sp.flat), lz = c.z + f * Math.sin(a) * d * cr;
        const ox = (lx - x - leanX) / rad, oy = (ly - mid) / half, oz = (lz - z - leanZ) / rad;
        const outer = Math.max(0.1, Math.min(1, 0.06 + Math.min(1, Math.hypot(ox, oy * 0.9, oz)) * 0.62 + (u * 0.5 + 0.5) * 0.3 + d * 0.12));
        const dir = v3(f * Math.cos(a) * 0.8 + ox * 0.5, u * 0.8 + oy * 0.4 + 0.2, f * Math.sin(a) * 0.8 + oz * 0.5).normalize();
        const hNorm = Math.max(0, Math.min(1, (ly - mid + half) / (2 * half)));
        const col = new THREE.Color().setHSL(pal[0] + hue + lerp(-0.012, 0.012, r()), pal[1], Math.min(0.62, pal[2] * 1.22 * tone * lerp(0.9, 1.12, r())));
        if (sp.needle) col.setHSL(pal[0] + hue, pal[1] * 0.6, Math.min(0.9, (0.5 + pal[2] * 0.9) * tone));
        // a twig grows outwards from the middle of its mass, bent down by its leaves
        const grow = v3(f * Math.cos(a) + ox * 0.5 + lerp(-0.5, 0.5, r()), u * 0.75 + 0.25 - sp.droop * 0.9 + lerp(-0.4, 0.4, r()), f * Math.sin(a) + oz * 0.5 + lerp(-0.5, 0.5, r())).normalize();
        targetCards.push({ x: lx, y: ly, z: lz, grow, roll: r() * 6.283, scale: sp.card * s * sizeMul * lerp(0.72, 1.2, r()), dir, outer, color: col, rootX: x, rootZ: z, hNorm, autumn: autumnVal, spray: (r() * 4) | 0 });
      }
    }

    placed.push({ x, z, r: spName === 'shrub' ? rad * 0.65 : rad, trunkR: trunk, h: totalH, kind: spName, big: k0 });
    return true;
  };

  for (const spot of spots) {
    const [x, z, s = 1, kind = null, force = false] = spot;
    emitTree(x, z, s, kind, force);
    yield;
  }
  for (const sh of shrubSpots) {
    const [x, z, s = 1] = sh;
    emitTree(x, z, s, 'shrub', false);
    yield;
  }

  // all the wood of all trees is one mesh: the bark picture under each tree's own colour
  if (trunkGeos.length) {
    const barkMat = M.bark.clone();
    barkMat.vertexColors = true;
    barkMat.color = new THREE.Color(1.05, 1.0, 0.96); // the photo is dark: the vertex colour says what kind of bark
    barkMat.onBeforeCompile = M.bark.onBeforeCompile;
    barkMat.customProgramCacheKey = () => 'tree-bark' + M.bark.customProgramCacheKey();
    const mesh = new THREE.Mesh(mergeGeometries(trunkGeos), barkMat);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    out.add(mesh);
    for (const g of trunkGeos) g.dispose();
  }

  const uniforms = {
    uTime: { value: 0 },
    uShockOrigin: { value: new THREE.Vector2(0, 0) },
    uShockParam: { value: new THREE.Vector4(0, -100, 38, 0) },
    uSunDir: { value: SUN_DIR.clone() },
  };

  let lastRealMs = 0, simClock = 0, autoDust = 0;

  function shock(x = 0, z = 0, power = 1.0, time = null) {
    const t = time !== null && time !== undefined ? time : simClock;
    uniforms.uShockOrigin.value.set(x, z);
    // Blasts shake canopies outward; dust settles only later when the rolling landing cloud reaches the trees
    const curDust = uniforms.uShockParam.value.w;
    uniforms.uShockParam.value.set(Math.max(0.2, power * 1.45), t, 38.0, curDust);
  }

  function reset() {
    uniforms.uShockParam.value.set(0, -100, 38, 0);
    autoDust = 0;
  }

  // one spray: its twig begins at the origin and grows upwards, the blade a little hollow like a hand
  const makeSpray = () => {
    const g = new THREE.PlaneGeometry(1, 1, 2, 1);
    g.translate(0, 0.42, 0);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) if (p.getX(i) === 0) p.setZ(i, -0.12);
    return g;
  };

  const buildFoliageInst = function* (cards, tex, key, attachTick, atlas = false) {
    if (!cards.length) return;
    const geo = makeSpray();
    const mat = makeFoliageMaterial(tex, uniforms, key, atlas);
    const mesh = new THREE.InstancedMesh(geo, mat, cards.length);
    const crownArr = new Float32Array(cards.length * 4);
    const infoArr = new Float32Array(cards.length * 4);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), turn = new THREE.Quaternion(), pos = new THREE.Vector3(), sc = new THREE.Vector3();

    for (let i = 0; i < cards.length; i++) {
      if (i % 2000 === 1999) yield;
      const c = cards[i];
      q.setFromUnitVectors(UP, c.grow).multiply(turn.setFromAxisAngle(UP, c.roll));
      mesh.setMatrixAt(i, m4.compose(pos.set(c.x, c.y, c.z), q, sc.setScalar(c.scale)));
      mesh.setColorAt(i, c.color);
      crownArr[i * 4] = c.dir.x;
      crownArr[i * 4 + 1] = c.dir.y;
      crownArr[i * 4 + 2] = c.dir.z;
      crownArr[i * 4 + 3] = c.outer;
      infoArr[i * 4] = c.rootX;
      infoArr[i * 4 + 1] = c.rootZ;
      infoArr[i * 4 + 2] = c.hNorm;
      infoArr[i * 4 + 3] = c.spray + c.autumn;
    }
    geo.setAttribute('aCrown', new THREE.InstancedBufferAttribute(crownArr, 4));
    geo.setAttribute('aLeafInfo', new THREE.InstancedBufferAttribute(infoArr, 4));
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;

    if (attachTick) {
      mesh.onBeforeRender = (_renderer, scene) => {
        const now = performance.now();
        const dt = lastRealMs ? Math.min(0.05, Math.max(0.004, (now - lastRealMs) / 1000)) : 0.016;
        lastRealMs = now;
        simClock += dt;
        uniforms.uTime.value = simClock;

        if (scene) {
          const dm = scene.userData?.dustMesh;
          if (dm) {
            const cnt = dm.geometry?.instanceCount ?? 0;
            // Count actual rolling landing-cloud puffs (iData.w >= 3.5), never initial small charge puffs
            const dat = dm.geometry?.attributes?.iData?.array;
            let cloudPuffs = 0;
            if (dat && cnt > 60) {
              for (let k = 0; k < cnt; k += 4) if (dat[k * 4 + 3] >= 3.5) cloudPuffs += 4;
            }
            if (cloudPuffs > 80) {
              autoDust = Math.min(0.55, autoDust + dt * 0.18);
              uniforms.uShockParam.value.w = Math.max(uniforms.uShockParam.value.w, autoDust);
            } else if (cnt === 0 && autoDust > 0) {
              autoDust = 0;
              uniforms.uShockParam.value.w = 0;
            }
          }
        }
      };
    }
    out.add(mesh);
  };

  yield* buildFoliageInst(broadCards, sprayTexture(), 'broad', true, true);
  yield* buildFoliageInst(coniferCards, M.leafConiferTex, 'conifer', !broadCards.length);

  return { group: out, shock, reset, placed };
}
