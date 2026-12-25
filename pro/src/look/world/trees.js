// Realistic multi-species summer trees & shrubs: broad lime/plane/maple street trees, dense columnar hornbeams,
// dense conifers, young trees & shrubs. Full closed volumetric crowns with dark interior core, sunlit outer mantle,
// 8-10 cm photographic CC0 leaves, grey-brown bark, wind sway, radial blast shock & full-fall sightline checks.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SUN_DIR } from '../sky.js';

/** Species profiles tuned to real urban trees (lime, plane, maple, hornbeam, spruce, young birch). */
const SPECIES = {
  broad: {
    trunkH: [2.7, 3.6], trunkR: [0.22, 0.30], crownR: [2.7, 3.6], crownH: [2.9, 3.8], crownY: [4.7, 5.8],
    branches: 5, leafKind: 'broad', cardSize: 1.38, nearCards: 210, midCards: 95, farCards: 34,
    greens: [
      [0.30, 0.46, 0.27], [0.28, 0.48, 0.30], [0.32, 0.42, 0.24], [0.27, 0.46, 0.29], [0.33, 0.39, 0.26],
    ],
    autumns: [
      [0.10, 0.70, 0.43], [0.06, 0.66, 0.38], [0.13, 0.74, 0.46],
    ],
    autumnChance: 0.16,
  },
  tall: {
    // Dense columnar hornbeam / Lombardy poplar — full closed teardrop crown from 2.2 m up, zero bare pole!
    trunkH: [2.5, 3.4], trunkR: [0.17, 0.23], crownR: [1.55, 2.05], crownH: [4.8, 6.2], crownY: [5.4, 6.8],
    branches: 5, leafKind: 'broad', cardSize: 1.24, nearCards: 185, midCards: 85, farCards: 30,
    greens: [
      [0.30, 0.46, 0.28], [0.32, 0.42, 0.25], [0.28, 0.48, 0.31], [0.31, 0.44, 0.26],
    ],
    autumns: [
      [0.13, 0.76, 0.47], [0.11, 0.72, 0.44],
    ],
    autumnChance: 0.20,
  },
  conifer: {
    // Full dense spruce / cedar skirt from 1.2 m to pointed top — zero bare trunk gaps!
    trunkH: [4.8, 6.6], trunkR: [0.18, 0.24], crownR: [1.95, 2.55], crownH: [6.2, 8.2], crownY: [4.2, 5.4],
    branches: 6, leafKind: 'conifer', cardSize: 1.48, nearCards: 195, midCards: 90, farCards: 32,
    greens: [
      [0.37, 0.42, 0.21], [0.35, 0.44, 0.23], [0.39, 0.36, 0.22], [0.36, 0.42, 0.19],
    ],
    autumns: [],
    autumnChance: 0,
  },
  young: {
    // Compact rounded street sapling / young maple (foliage meets fork cleanly)
    trunkH: [1.7, 2.2], trunkR: [0.09, 0.12], crownR: [1.45, 1.90], crownH: [1.85, 2.35], crownY: [2.7, 3.3],
    branches: 4, leafKind: 'broad', cardSize: 1.08, nearCards: 135, midCards: 64, farCards: 24,
    greens: [
      [0.26, 0.52, 0.34], [0.28, 0.48, 0.32], [0.30, 0.46, 0.30], [0.25, 0.50, 0.33],
    ],
    autumns: [
      [0.12, 0.74, 0.46], [0.08, 0.68, 0.42],
    ],
    autumnChance: 0.18,
  },
  shrub: {
    trunkH: [0.28, 0.44], trunkR: [0.03, 0.05], crownR: [0.82, 1.32], crownH: [0.72, 1.12], crownY: [0.58, 0.86],
    branches: 3, leafKind: 'broad', cardSize: 0.84, nearCards: 48, midCards: 24, farCards: 12,
    greens: [
      [0.32, 0.46, 0.24], [0.30, 0.48, 0.27], [0.35, 0.42, 0.22], [0.28, 0.44, 0.26],
    ],
    autumns: [
      [0.07, 0.62, 0.34],
    ],
    autumnChance: 0.06,
  },
};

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
function makeFoliageMaterial(map, uniforms, key) {
  const mat = new THREE.MeshStandardMaterial({
    map,
    alphaTest: 0.44,
    side: THREE.DoubleSide,
    roughness: 0.74,
    metalness: 0.0,
    envMapIntensity: 0.70,
  });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = uniforms.uTime;
    sh.uniforms.uShockOrigin = uniforms.uShockOrigin;
    sh.uniforms.uShockParam = uniforms.uShockParam;
    sh.uniforms.uSunDir = uniforms.uSunDir;

    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', /* glsl */`#include <common>
attribute vec4 aCrown;    // xyz = crown-sphere normal, w = radial depth [0=dark inner core .. 1=bright outer shell]
attribute vec4 aLeafInfo; // xy = tree root xz, z = height factor [0..1], w = autumn [0..1]
uniform float uTime;
uniform vec2 uShockOrigin;
uniform vec4 uShockParam;
varying vec3 vCrownW;
varying vec3 vWorldP;
varying float vAutumn;
varying float vDustAmt;
varying float vLeafAO;
varying float vOuter;`)
      .replace('#include <defaultnormal_vertex>', 'vec3 transformedNormal = normalMatrix * aCrown.xyz;')
      .replace('#include <begin_vertex>', /* glsl */`#include <begin_vertex>
  vec4 instW = instanceMatrix * vec4(transformed, 1.0);
  vec2 rootXZ = aLeafInfo.xy;
  float hFac = aLeafInfo.z;
  vAutumn = aLeafInfo.w;
  vOuter = aCrown.w;
  // Multi-frequency breeze sway + fine leaf flutter
  float phase = rootXZ.x * 0.17 + rootXZ.y * 0.13;
  float gust = sin(uTime * 1.15 + phase) * 0.55 + sin(uTime * 2.3 + phase * 1.9) * 0.28;
  float flutter = sin(uTime * 4.8 + phase * 3.1 + position.x * 6.0 + position.y * 5.0) * 0.04;
  vec2 sway = vec2(gust * 0.14 + flutter, gust * 0.08 - flutter * 0.7) * (0.20 + hFac * 0.85) * (0.4 + 0.6 * vOuter);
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
  vec4 wFinal = modelMatrix * instW;
  wFinal.xyz += vec3(sway.x, -abs(shockPush) * 0.18 + flutter * 0.3, sway.y);
  vWorldP = wFinal.xyz;
  vCrownW = normalize(mat3(modelMatrix) * aCrown.xyz);
  // Deep realistic crown depth: dark shady interior core + bright sunlit upper outer mantle
  float skyExpose = clamp(aCrown.y * 0.55 + 0.55, 0.0, 1.0);
  vLeafAO = mix(0.24, 1.05, vOuter * (0.42 + 0.58 * skyExpose));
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
  // Earthy grey-brown demolition dust on upper leaves only when the cloud arrives — keeps green visible
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.36, 0.33, 0.29), vDustAmt);`)
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
      .replace('#include <emissivemap_fragment>', /* glsl */`#include <emissivemap_fragment>
  // Sunlit subsurface translucency on outer sun-kissed leaves (interior stays dark for crisp 3D depth)
  vec3 viewD = normalize(cameraPosition - vWorldP);
  float backLight = pow(max(0.0, dot(-viewD, uSunDir)), 2.8) * vOuter;
  float sunWrap = max(0.0, dot(normalize(vCrownW), uSunDir)) * vOuter;
  vec3 sssTint = mix(vec3(0.36, 0.52, 0.10), vec3(0.70, 0.40, 0.06), clamp(vAutumn, 0.0, 1.0));
  totalEmissiveRadiance += diffuseColor.rgb * (0.04 + sunWrap * 0.14 + backLight * 0.34) * (1.0 - vDustAmt * 0.7) + sssTint * diffuseColor.rgb * backLight * 0.22;`);
  };
  mat.customProgramCacheKey = () => `foliage-v3-${key}`;
  return mat;
}

/**
 * Builds realistic multi-species trees and shrubs with full closed volumetric summer crowns,
 * warm grey-brown bark, distance LOD, wind sway, radial blast shock & strict obstacle/sightline avoidance.
 */
export function buildTrees(M, r, {
  detail = 1,
  spots = [],
  shrubSpots = [],
  obstacles = {},
} = {}) {
  const out = new THREE.Group();
  const trunkGeos = [];
  const youngTrunkGeos = [];
  const broadCards = [];
  const coniferCards = [];
  const placed = [];

  const lerp = (a, b, t) => a + (b - a) * t;
  const pickRange = ([lo, hi]) => lerp(lo, hi, r());

  const addBranch = (arr, x0, y0, z0, x1, y1, z1, rBot, rTop, segs) => {
    const dir = new THREE.Vector3(x1 - x0, y1 - y0, z1 - z0);
    const len = dir.length();
    if (len < 0.05) return;
    const g = new THREE.CylinderGeometry(rTop, rBot, len, segs, 1);
    g.translate(0, len / 2, 0);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    g.applyQuaternion(q);
    g.translate(x0, y0, z0);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * Math.max(1, len * 0.75));
    arr.push(g.index ? g.toNonIndexed() : g);
  };

  const emitTree = (x, z, scale = 1, kind = null, forceKeep = false) => {
    const spName = kind ?? (['broad', 'broad', 'broad', 'tall', 'conifer', 'young'][(r() * 6) | 0]);
    const sp = SPECIES[spName] ?? SPECIES.broad;
    const s = scale * lerp(0.88, 1.15, r());
    const crownR = pickRange(sp.crownR) * s;
    const crownH = pickRange(sp.crownH) * s;
    const crownY = pickRange(sp.crownY) * s;
    const trunkH = pickRange(sp.trunkH) * s;
    const trunkR = pickRange(sp.trunkR) * s;
    const totalH = crownY + crownH * 0.65;

    if (!forceKeep && !isSpotClear(x, z, spName === 'shrub' ? crownR * 0.65 : crownR * 0.85, totalH, obstacles)) {
      return false;
    }

    const distOrig = Math.hypot(x, z);
    const lod = distOrig > 110 ? 2 : distOrig > 58 ? 1 : 0; // 0=near, 1=mid, 2=far
    const isYoung = spName === 'young';
    const targetTrunks = isYoung ? youngTrunkGeos : trunkGeos;
    const segs = lod === 2 ? 5 : detail < 1 ? 5 : 7;

    // 1. Trunk visible cleanly BELOW the crown; short structural forks stay buried INSIDE the dense leaf core!
    if (spName !== 'shrub') {
      const leanX = lerp(-0.10, 0.10, r()) * s;
      const leanZ = lerp(-0.10, 0.10, r()) * s;
      const midY = trunkH * 0.52;
      addBranch(targetTrunks, x, -0.10, z, x + leanX * 0.45, midY, z + leanZ * 0.45, trunkR * 1.24, trunkR * 0.80, segs);
      addBranch(targetTrunks, x + leanX * 0.45, midY, z + leanZ * 0.45, x + leanX, trunkH + crownH * 0.16, z + leanZ, trunkR * 0.80, trunkR * 0.36, segs);

      // Short interior scaffold limbs (tucked firmly inside the dense leaf core!)
      if (lod < 2) {
        const nBr = sp.branches;
        const baseA = r() * Math.PI * 2;
        for (let b = 0; b < nBr; b++) {
          const ang = baseA + b * 2.39996 + lerp(-0.22, 0.22, r());
          const by = lerp(trunkH * 0.86, trunkH * 1.04, b / Math.max(1, nBr - 1));
          const bx = x + leanX * Math.min(1, by / trunkH), bz = z + leanZ * Math.min(1, by / trunkH);
          const spread = crownR * (spName === 'tall' ? 0.24 : 0.30);
          const rise = crownH * 0.18;
          addBranch(targetTrunks, bx, by, bz, bx + Math.cos(ang) * spread, by + rise, bz + Math.sin(ang) * spread, trunkR * 0.26, trunkR * 0.08, 4);
        }
      }
    } else {
      for (let b = 0; b < 3; b++) {
        const a = b * 2.1 + r();
        addBranch(targetTrunks, x, 0, z, x + Math.cos(a) * crownR * 0.32, crownH * 0.45, z + Math.sin(a) * crownR * 0.32, 0.03 * s, 0.012 * s, 4);
      }
    }

    // 2. Natural colour palette
    const isAutumn = sp.autumns.length > 0 && r() < sp.autumnChance;
    const pal = isAutumn ? sp.autumns[(r() * sp.autumns.length) | 0] : sp.greens[(r() * sp.greens.length) | 0];
    const autumnVal = isAutumn ? lerp(0.55, 1.0, r()) : 0;

    // 3. Full closed volumetric crown: 32% dark interior core + 68% lush billowing outer mantle
    const baseCount = lod === 0 ? sp.nearCards : lod === 1 ? sp.midCards : sp.farCards;
    const cardCount = Math.max(10, Math.round(baseCount * (detail < 1 ? 0.38 : 1.0)));
    const sizeMul = lod === 0 ? 1.0 : lod === 1 ? 1.28 : 1.72;
    const targetCards = sp.leafKind === 'conifer' ? coniferCards : broadCards;
    const lobePhase = r() * 6.283;
    const coreCount = Math.round(cardCount * 0.32);

    // Pre-generate 4 organic billowing sub-lobe centers for broad/young trees (natural lime/plane/maple canopy silhouette)
    const lobes = [];
    if (spName === 'broad' || spName === 'young') {
      lobes.push([0, crownH * 0.16, 0, 0.72]); // central upper dome
      const nL = 4;
      for (let l = 0; l < nL; l++) {
        const la = lobePhase + (l / nL) * Math.PI * 2 + lerp(-0.25, 0.25, r());
        lobes.push([Math.cos(la) * crownR * 0.36, lerp(-0.14, 0.12, r()) * crownH, Math.sin(la) * crownR * 0.36, lerp(0.62, 0.76, r())]);
      }
    }

    for (let i = 0; i < cardCount; i++) {
      const isCore = i < coreCount;
      let lx, ly, lz, nx, ny, nz, hNorm, outer;

      if (spName === 'conifer') {
        // Dense tiered conical spruce/cedar from 1.2 m up to spire tip
        const hFrac = Math.pow(r(), 0.76);
        const tierWave = 0.90 + 0.16 * Math.sin(hFrac * 22.0 + lobePhase);
        const tierR = crownR * (1.06 - hFrac * 0.94) * tierWave;
        const radial = isCore ? lerp(0.10, 0.56, r()) : lerp(0.56, 1.0, Math.pow(r(), 0.55));
        const a = r() * Math.PI * 2;
        lx = x + Math.cos(a) * tierR * radial;
        lz = z + Math.sin(a) * tierR * radial;
        ly = Math.max(0.85, 1.15 * s + hFrac * crownH);
        hNorm = hFrac;
        outer = radial;
        nx = Math.cos(a) * 0.78; ny = 0.42 + hFrac * 0.38; nz = Math.sin(a) * 0.78;
      } else if (spName === 'tall') {
        // Closed lush columnar hornbeam / Lombardy poplar spindle (continuous volume from base to crown tip!)
        const u = lerp(-1, 1, r());
        const a = r() * Math.PI * 2;
        const profile = Math.pow(Math.max(0.04, 1 - u * u * 0.92), 0.48) * (u > 0.35 ? 1 - (u - 0.35) * 0.36 : 1);
        const lobe = 1 + 0.12 * Math.sin(a * 3 + lobePhase) + 0.08 * Math.cos(u * 5 + a * 2);
        const radial = isCore ? lerp(0.08, 0.58, r()) : lerp(0.58, 1.0, Math.pow(r(), 0.52));
        lx = x + Math.cos(a) * crownR * profile * lobe * radial;
        lz = z + Math.sin(a) * crownR * profile * lobe * radial;
        ly = crownY + u * crownH * 0.54;
        hNorm = (u + 1) * 0.5;
        outer = radial;
        nx = Math.cos(a) * 0.85; ny = u * 0.52 + 0.30; nz = Math.sin(a) * 0.85;
      } else if (spName === 'shrub') {
        const u = lerp(-0.30, 1.0, r());
        const a = r() * Math.PI * 2;
        const f = Math.sqrt(Math.max(0.05, 1 - u * u * 0.75));
        const radial = isCore ? lerp(0.12, 0.56, r()) : lerp(0.56, 1.0, Math.pow(r(), 0.55));
        lx = x + Math.cos(a) * crownR * f * radial;
        lz = z + Math.sin(a) * crownR * f * radial;
        ly = Math.max(0.20, crownY * 0.58 + u * crownH * 0.56);
        hNorm = Math.max(0, u);
        outer = radial;
        nx = Math.cos(a) * f; ny = u * 0.72 + 0.34; nz = Math.sin(a) * f;
      } else {
        // Broad / young street tree: full closed billowing summer dome made of overlapping organic lobes
        const u = lerp(-0.82, 1.0, r());
        const a = r() * Math.PI * 2;
        const f = Math.sqrt(Math.max(0.02, 1 - u * u));
        if (isCore) {
          // Solid shady core filling inner crown so NO bare sticks or hollow holes ever show through!
          const radial = lerp(0.08, 0.62, Math.pow(r(), 0.65));
          lx = x + f * Math.cos(a) * radial * crownR;
          lz = z + f * Math.sin(a) * radial * crownR;
          ly = crownY + u * radial * crownH * 0.52;
          outer = radial * 0.72;
        } else {
          // Billowing rounded outer mantle clustered smoothly over the 5 sub-lobes
          const lb = lobes[i % lobes.length];
          const radial = lerp(0.62, 1.02, Math.pow(r(), 0.50));
          lx = x + lb[0] + f * Math.cos(a) * radial * crownR * lb[3];
          lz = z + lb[2] + f * Math.sin(a) * radial * crownR * lb[3];
          ly = crownY + lb[1] + u * radial * crownH * 0.46 * lb[3];
          outer = radial;
        }
        hNorm = Math.max(0, Math.min(1, (ly - (crownY - crownH * 0.55)) / Math.max(0.5, crownH * 1.1)));
        nx = (lx - x) / Math.max(0.2, crownR);
        ny = ((ly - crownY) / Math.max(0.2, crownH * 0.55)) * 0.75 + 0.30;
        nz = (lz - z) / Math.max(0.2, crownR);
      }

      const dir = new THREE.Vector3(nx, ny, nz).normalize();
      const cardScale = sp.cardSize * s * sizeMul * (isCore ? 1.15 : lerp(0.84, 1.16, r()));
      const shadeFactor = (isCore ? 0.52 : 0.72) + 0.36 * Math.max(0, hNorm);
      const col = new THREE.Color();
      if (isAutumn) {
        col.setHSL(pal[0] + lerp(-0.02, 0.02, r()), pal[1] * 0.55, Math.min(0.86, pal[2] * 1.42 * shadeFactor));
      } else {
        col.setHSL(pal[0] + lerp(-0.022, 0.022, r()), pal[1] * 0.65, Math.min(0.88, (0.52 + pal[2] * 0.86) * shadeFactor));
      }

      targetCards.push({
        x: lx, y: ly, z: lz,
        rx: lerp(-3.14, 3.14, r()), ry: lerp(-3.14, 3.14, r()), rz: lerp(-3.14, 3.14, r()),
        scale: cardScale,
        dir,
        outer: Math.max(0, Math.min(1, outer)),
        color: col,
        rootX: x, rootZ: z,
        hNorm,
        autumn: autumnVal,
      });
    }

    placed.push({ x, z, r: spName === 'shrub' ? crownR * 0.65 : crownR, trunkR, h: totalH, kind: spName });
    return true;
  };

  for (const spot of spots) {
    const [x, z, s = 1, kind = null, force = false] = spot;
    emitTree(x, z, s, kind, force);
  }
  for (const sh of shrubSpots) {
    const [x, z, s = 1] = sh;
    emitTree(x, z, s, 'shrub', false);
  }

  // Merge trunks (warm grey-brown bark, pale birch-grey for young trees)
  if (trunkGeos.length) {
    const mesh = new THREE.Mesh(mergeGeometries(trunkGeos), M.bark);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    out.add(mesh);
    for (const g of trunkGeos) g.dispose();
  }
  if (youngTrunkGeos.length) {
    const youngMat = M.bark.clone();
    youngMat.color = new THREE.Color('#ece5da');
    youngMat.onBeforeCompile = M.bark.onBeforeCompile;
    youngMat.customProgramCacheKey = M.bark.customProgramCacheKey;
    const mesh = new THREE.Mesh(mergeGeometries(youngTrunkGeos), youngMat);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    out.add(mesh);
    for (const g of youngTrunkGeos) g.dispose();
  }

  const uniforms = {
    uTime: { value: 0 },
    uShockOrigin: { value: new THREE.Vector2(0, 0) },
    uShockParam: { value: new THREE.Vector4(0, -100, 38, 0) },
    uSunDir: { value: SUN_DIR.clone() },
  };

  let lastRealMs = 0, simClock = 0, lastLightEnergy = 0, autoDust = 0;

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
    lastLightEnergy = 0;
  }

  // 2-plane crossed card for crisp 3D volume from all viewing angles
  const makeCrossQuad = () => {
    const p1 = new THREE.PlaneGeometry(1, 1);
    const p2 = new THREE.PlaneGeometry(1, 1);
    p2.rotateY(Math.PI * 0.48);
    p2.rotateX(0.24);
    const merged = mergeGeometries([p1.toNonIndexed(), p2.toNonIndexed()]);
    p1.dispose(); p2.dispose();
    return merged;
  };

  const buildFoliageInst = (cards, tex, key, attachTick) => {
    if (!cards.length) return;
    const geo = makeCrossQuad();
    const mat = makeFoliageMaterial(tex, uniforms, key);
    const mesh = new THREE.InstancedMesh(geo, mat, cards.length);
    const crownArr = new Float32Array(cards.length * 4);
    const infoArr = new Float32Array(cards.length * 4);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), eu = new THREE.Euler(), pos = new THREE.Vector3(), sc = new THREE.Vector3();

    for (let i = 0; i < cards.length; i++) {
      const c = cards[i];
      q.setFromEuler(eu.set(c.rx, c.ry, c.rz));
      mesh.setMatrixAt(i, m4.compose(pos.set(c.x, c.y, c.z), q, sc.setScalar(c.scale)));
      mesh.setColorAt(i, c.color);
      crownArr[i * 4] = c.dir.x;
      crownArr[i * 4 + 1] = c.dir.y;
      crownArr[i * 4 + 2] = c.dir.z;
      crownArr[i * 4 + 3] = c.outer;
      infoArr[i * 4] = c.rootX;
      infoArr[i * 4 + 1] = c.rootZ;
      infoArr[i * 4 + 2] = c.hNorm;
      infoArr[i * 4 + 3] = c.autumn;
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
          let maxL = 0, lx = 0, lz = 0;
          for (let i = 0; i < scene.children.length; i++) {
            const ch = scene.children[i];
            if (ch.isPointLight && ch.intensity > maxL) {
              maxL = ch.intensity;
              lx = ch.position.x; lz = ch.position.z;
            }
          }
          if (maxL > 4.0 && maxL > lastLightEnergy + 2.0) {
            shock(lx, lz, Math.min(2.2, 0.75 + maxL * 0.04), simClock);
          }
          lastLightEnergy = maxL;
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

  buildFoliageInst(broadCards, M.leafBroadTex, 'broad', true);
  buildFoliageInst(coniferCards, M.leafConiferTex, 'conifer', !broadCards.length);

  return { group: out, shock, reset, placed };
}
