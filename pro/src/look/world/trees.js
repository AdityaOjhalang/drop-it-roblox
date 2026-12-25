// Realistic multi-species trees and shrubs: broadleaf street trees, tall narrow poplars, conifers, young trees & shrubs.
// Built with CC0 bark PBR + CC0 multi-leaf alpha sprays, backlit foliage translucency, wind sway, radial blast shock & dust settling.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SUN_DIR } from '../sky.js';

/** Species profiles: crown dimensions, branch architecture, leaf type, and natural green + occasional autumn palettes. */
const SPECIES = {
  broad: {
    trunkH: [2.8, 3.8], trunkR: [0.22, 0.30], crownR: [2.6, 3.5], crownH: [2.5, 3.3], crownY: [4.3, 5.4],
    branches: 6, subBranches: 2, leafKind: 'broad', cardSize: 1.28, nearCards: 150, farCards: 32,
    greens: [
      [0.31, 0.44, 0.28], [0.29, 0.48, 0.32], [0.33, 0.42, 0.25], [0.27, 0.46, 0.31], [0.34, 0.38, 0.27],
    ],
    autumns: [
      [0.10, 0.68, 0.42], [0.06, 0.64, 0.38], [0.13, 0.72, 0.46],
    ],
    autumnChance: 0.18,
  },
  tall: {
    trunkH: [3.6, 5.0], trunkR: [0.17, 0.23], crownR: [1.35, 1.80], crownH: [4.4, 5.8], crownY: [5.2, 6.6],
    branches: 7, subBranches: 1, leafKind: 'broad', cardSize: 1.10, nearCards: 125, farCards: 26,
    greens: [
      [0.30, 0.45, 0.30], [0.33, 0.40, 0.27], [0.28, 0.47, 0.33], [0.31, 0.42, 0.26],
    ],
    autumns: [
      [0.13, 0.76, 0.48], [0.11, 0.72, 0.44],
    ],
    autumnChance: 0.22,
  },
  conifer: {
    trunkH: [6.4, 9.0], trunkR: [0.18, 0.25], crownR: [1.85, 2.50], crownH: [5.8, 7.8], crownY: [4.2, 5.6],
    branches: 9, subBranches: 0, leafKind: 'conifer', cardSize: 1.42, nearCards: 140, farCards: 30,
    greens: [
      [0.37, 0.40, 0.22], [0.35, 0.44, 0.24], [0.40, 0.34, 0.23], [0.36, 0.42, 0.20],
    ],
    autumns: [],
    autumnChance: 0,
  },
  young: {
    trunkH: [2.0, 2.8], trunkR: [0.08, 0.12], crownR: [1.35, 1.85], crownH: [1.60, 2.10], crownY: [2.9, 3.6],
    branches: 5, subBranches: 1, leafKind: 'broad', cardSize: 0.94, nearCards: 85, farCards: 20,
    greens: [
      [0.26, 0.52, 0.36], [0.28, 0.48, 0.34], [0.30, 0.46, 0.31], [0.25, 0.50, 0.35],
    ],
    autumns: [
      [0.12, 0.74, 0.47], [0.08, 0.68, 0.43],
    ],
    autumnChance: 0.20,
  },
  shrub: {
    trunkH: [0.32, 0.50], trunkR: [0.035, 0.055], crownR: [0.78, 1.28], crownH: [0.68, 1.08], crownY: [0.58, 0.85],
    branches: 4, subBranches: 0, leafKind: 'broad', cardSize: 0.74, nearCards: 36, farCards: 10,
    greens: [
      [0.32, 0.46, 0.24], [0.30, 0.48, 0.28], [0.35, 0.42, 0.22], [0.28, 0.44, 0.27],
    ],
    autumns: [
      [0.07, 0.62, 0.34],
    ],
    autumnChance: 0.08,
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
  const crownPad = Math.max(0.8, rad * 0.55);
  for (const b of buildings) {
    // Keep trunks well outside every building wall and crowns from clipping into facades/roofs
    if (x >= b.x0 - crownPad && x <= b.x1 + crownPad && z >= b.z0 - crownPad && z <= b.z1 + crownPad) return false;
  }
  for (const rd of roads) {
    // Never stand on asphalt; keep small kerb margin so trunks stand on grass/verge/pavement
    if (x >= rd.x0 - trunkR - 0.55 && x <= rd.x1 + trunkR + 0.55 && z >= rd.z0 - trunkR - 0.55 && z <= rd.z1 + trunkR + 0.55) return false;
  }
  for (const zn of zones) {
    if (x >= zn.x0 - trunkR && x <= zn.x1 + trunkR && z >= zn.z0 - trunkR && z <= zn.z1 + trunkR) return false;
  }
  for (const sl of sightlines) {
    // Test 3D line-of-sight from camera to target building: reject if tree cylinder intersects the viewing cone
    const [cx, cy, cz] = sl.from, [tx, ty, tz] = sl.to;
    const dx = tx - cx, dy = ty - cy, dz = tz - cz;
    const len2 = dx * dx + dz * dz;
    if (len2 < 1) continue;
    const t = ((x - cx) * dx + (z - cz) * dz) / len2;
    if (t < -0.02 || t > 1.02) continue;
    const tc = Math.max(0, Math.min(1, t));
    const px = cx + dx * tc, pz = cz + dz * tc;
    const rayY = cy + dy * tc;
    // Camera beam width widens toward the building (and keeps tight clearance right near the lens!)
    const halfWidth = (sl.halfW ?? 7.5) * (0.28 + 0.72 * tc) + rad + 1.2;
    const distXZ = Math.hypot(x - px, z - pz);
    if (distXZ < halfWidth && h + 1.2 > Math.max(0, rayY - (sl.lowPad ?? 12))) return false;
  }
  if (extraSkip && extraSkip(x, z, rad)) return false;
  return true;
}

/** Build all camera sightlines (start, street/fall, result) for PC and phone across every job of a building. */
export function buildSightlines(building) {
  const id = building?.id ?? 'harbour-house';
  const xs = building?.grid?.x ?? [-15, 15];
  const zs = building?.grid?.z ?? [-6.3, 6.3];
  const levels = building?.grid?.levels;
  const tall = levels ? levels[levels.length - 1] : (building?.grid?.storeys ?? 6) * (building?.grid?.height ?? 3.2);
  const wide = xs[xs.length - 1] - xs[0];
  const size = Math.max(wide / 30, tall / 19.2);
  const lines = [];
  const addLine = (from, to, halfW = Math.min(15, wide * 0.42), lowPad = 14) => lines.push({ from, to, halfW, lowPad });

  if (id === 'glass-tower' || tall > 100) {
    // PC & phone low 3/4 street/home cameras + result inspect views
    addLine([-46, 2.0, 104], [0, 32, 0], 12.5, 36);
    addLine([-48, 2.1, 106], [0, 32, 2], 12.5, 36);
    addLine([-50, 2.2, 158], [0, 34, 0], 13.5, 38);
    addLine([-50, 2.4, 128], [0, 34, 6], 13.5, 38);
    addLine([-48, 56, 108], [0, 10, 0], 15, 22);
    addLine([65, 62, 95], [0, 10, 35], 14, 22);
  } else if (id === 'pencil-office' || tall > 50) {
    // PC & phone lookUp, street fall, and lay-result views
    addLine([-6, 4.0, 118], [0, 22, 0], 9.5, 24);
    addLine([-5, 4.0, 148], [0, 24, 0], 10.5, 26);
    addLine([23.5, 4.6, 118], [-1.5, 22, 14], 9.5, 24);
    addLine([13.5, 4.6, 134], [0, 22, 6], 10.5, 26);
    addLine([92, 62, 108], [0, 8, 36], 11, 18);
  } else if (id === 'brick-house') {
    // PC & phone home, street, low fall, and away-result views
    addLine([30 * size, 11 * size + tall * 0.42, 37 * size + 3], [0, tall * 0.42, 3], 12, 18);
    addLine([48 * size, tall * 1.15, 62 * size], [0, tall * 0.44, 1], 13, 20);
    addLine([-4 * size, tall * 0.74, 46.5 * size], [0, tall * 0.46, 0], 12, 18);
    addLine([30 * size, tall * 1.4, 62 * size], [0, tall * 0.44, 0], 13, 20);
    addLine([26, 3.5, 48], [0, 14, 0], 11, 16);
    addLine([24 * size, tall * 1.05, 58 * size], [12, 5, 0], 12, 16);
  } else {
    // Harbour House: PC & phone home, street, carpark-result, bakery neighbour view
    addLine([30, 19.1, 40], [0, 8.1, 3], 13, 14);
    addLine([48, 22.1, 62], [0, 8.5, 1], 14, 16);
    addLine([-4, 14.2, 46.5], [0, 8.8, 0], 13, 14);
    addLine([30, 26.9, 62], [0, 8.5, 0], 14, 16);
    addLine([44, 27.8, 56], [0, 3.5, 11], 13, 12);
    addLine([56, 38.4, 82], [0, 3.0, 11], 14, 14);
    addLine([-15, 5.2, 14], [-29, 2.7, -1], 5, 6);
  }
  return lines;
}

/** Shared foliage material with crown-sphere shading, backlit translucency, autumn remap, wind sway, blast shock & dust settling. */
function makeFoliageMaterial(map, uniforms, key) {
  const mat = new THREE.MeshStandardMaterial({
    map,
    alphaTest: 0.42,
    side: THREE.DoubleSide,
    roughness: 0.72,
    metalness: 0.0,
    envMapIntensity: 0.75,
  });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = uniforms.uTime;
    sh.uniforms.uShockOrigin = uniforms.uShockOrigin;
    sh.uniforms.uShockParam = uniforms.uShockParam; // (power, startTime, speed, dustAmount)
    sh.uniforms.uSunDir = uniforms.uSunDir;

    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', /* glsl */`#include <common>
attribute vec3 aCrown;
attribute vec4 aLeafInfo; // xy = tree root xz, z = height factor [0..1], w = autumn [0..1]
uniform float uTime;
uniform vec2 uShockOrigin;
uniform vec4 uShockParam;
varying vec3 vCrownW;
varying vec3 vWorldP;
varying float vAutumn;
varying float vDustAmt;
varying float vLeafAO;`)
      .replace('#include <defaultnormal_vertex>', 'vec3 transformedNormal = normalMatrix * aCrown;')
      .replace('#include <begin_vertex>', /* glsl */`#include <begin_vertex>
  vec4 instW = instanceMatrix * vec4(transformed, 1.0);
  vec2 rootXZ = aLeafInfo.xy;
  float hFac = aLeafInfo.z;
  vAutumn = aLeafInfo.w;
  // Gentle multi-frequency wind sway (stronger high up + leaf tip flutter)
  float phase = rootXZ.x * 0.17 + rootXZ.y * 0.13;
  float gust = sin(uTime * 1.15 + phase) * 0.55 + sin(uTime * 2.3 + phase * 1.9) * 0.28;
  float flutter = sin(uTime * 4.8 + phase * 3.1 + position.x * 6.0 + position.y * 5.0) * 0.045;
  vec2 sway = vec2(gust * 0.16 + flutter, gust * 0.09 - flutter * 0.7) * (0.25 + hFac * 0.95);
  // Radial blast shock wave pushing canopies outward + damped rebound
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
  // Apply wind & blast offset in world space, converted back to instance-local transformed space
  vec3 worldOff = vec3(sway.x, -abs(shockPush) * 0.18 + flutter * 0.35, sway.y);
  // Store world pos and AO estimate for fragment translucency & dust
  vec4 wFinal = modelMatrix * instW;
  wFinal.xyz += worldOff;
  vWorldP = wFinal.xyz;
  vCrownW = normalize(mat3(modelMatrix) * aCrown);
  vLeafAO = clamp(0.45 + 0.55 * clamp(aCrown.y * 0.55 + 0.5, 0.0, 1.0), 0.35, 1.0);
  float dustFalloff = 1.0 / (1.0 + bDist * bDist * 0.00045);
  vDustAmt = clamp(uShockParam.w * dustFalloff * (0.35 + 0.65 * max(0.0, vCrownW.y)), 0.0, 0.68);`)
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
varying float vLeafAO;`)
      .replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
  // Natural autumn remap: turn photographic green leaves into glowing amber/gold/russet without muddiness
  if (vAutumn > 0.01) {
    float lum = dot(diffuseColor.rgb, vec3(0.28, 0.58, 0.14));
    vec3 warmGold = vec3(lum * 1.48, lum * 0.94, lum * 0.20);
    vec3 russet = vec3(lum * 1.32, lum * 0.54, lum * 0.16);
    vec3 autCol = mix(warmGold, russet, clamp((vAutumn - 0.5) * 2.0, 0.0, 1.0));
    diffuseColor.rgb = mix(diffuseColor.rgb, autCol, clamp(vAutumn * 1.35, 0.0, 0.95));
  }
  // Crown interior ambient occlusion + subtle settling demolition dust on top faces
  diffuseColor.rgb *= vLeafAO;
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.68, 0.65, 0.59), vDustAmt);`)
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
      .replace('#include <emissivemap_fragment>', /* glsl */`#include <emissivemap_fragment>
  // Sunlit translucency / subsurface glow when sunlight shines through leaves
  vec3 viewD = normalize(cameraPosition - vWorldP);
  float backLight = pow(max(0.0, dot(-viewD, uSunDir)), 2.5);
  float sunWrap = max(0.0, dot(normalize(vCrownW), uSunDir) * 0.5 + 0.5);
  vec3 sssTint = mix(vec3(0.42, 0.58, 0.14), vec3(0.75, 0.44, 0.08), clamp(vAutumn, 0.0, 1.0));
  totalEmissiveRadiance += diffuseColor.rgb * (0.08 + sunWrap * 0.10 + backLight * 0.38) * (1.0 - vDustAmt * 0.7) + sssTint * diffuseColor.rgb * backLight * 0.24;`);
  };
  mat.customProgramCacheKey = () => `foliage-v2-${key}`;
  return mat;
}

/**
 * Builds all realistic multi-species trees and shrubs for a level, strictly avoiding buildings, roads, zones & sightlines.
 * Returns { group, shock(x, z, power, time), reset(), placed } where placed lists every tree/shrub position for tests.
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
    const spName = kind ?? (['broad', 'broad', 'tall', 'conifer', 'young'][(r() * 5) | 0]);
    const sp = SPECIES[spName] ?? SPECIES.broad;
    const s = scale * lerp(0.86, 1.16, r());
    const crownR = pickRange(sp.crownR) * s;
    const crownH = pickRange(sp.crownH) * s;
    const crownY = pickRange(sp.crownY) * s;
    const trunkH = pickRange(sp.trunkH) * s;
    const trunkR = pickRange(sp.trunkR) * s;
    const totalH = crownY + crownH * 0.65;

    if (!forceKeep && !isSpotClear(x, z, spName === 'shrub' ? crownR * 0.65 : crownR * 0.85, totalH, obstacles)) {
      return false;
    }

    const far = Math.hypot(x, z) > 95;
    const isYoung = spName === 'young';
    const targetTrunks = isYoung ? youngTrunkGeos : trunkGeos;
    const segs = far ? 5 : detail < 1 ? 5 : 7;

    // 1. Multi-segment organic trunk with subtle lean + flared root collar + real primary & secondary branches
    if (spName !== 'shrub') {
      const leanX = lerp(-0.14, 0.14, r()) * s;
      const leanZ = lerp(-0.14, 0.14, r()) * s;
      const midY = trunkH * 0.55;
      // Flared base
      addBranch(targetTrunks, x, -0.08, z, x + leanX * 0.45, midY, z + leanZ * 0.45, trunkR * 1.25, trunkR * 0.78, segs);
      // Upper trunk
      addBranch(targetTrunks, x + leanX * 0.45, midY, z + leanZ * 0.45, x + leanX, trunkH, z + leanZ, trunkR * 0.78, trunkR * (spName === 'conifer' ? 0.14 : 0.44), segs);

      // Branches (fewer for far LOD)
      const nBr = far ? Math.max(3, sp.branches >> 1) : sp.branches;
      const baseAngle = r() * Math.PI * 2;
      for (let b = 0; b < nBr; b++) {
        const frac = (b + 0.5) / nBr;
        const ang = baseAngle + b * 2.39996 + lerp(-0.28, 0.28, r());
        if (spName === 'conifer') {
          // Tiered horizontal/slightly drooping conifer whorls (kept neatly inside needle canopy)
          const by = lerp(trunkH * 0.22, trunkH * 0.88, frac);
          const brLen = crownR * (0.78 - frac * 0.56) * lerp(0.85, 1.10, r());
          const bx = x + leanX * (by / trunkH), bz = z + leanZ * (by / trunkH);
          const ex = bx + Math.cos(ang) * brLen, ez = bz + Math.sin(ang) * brLen;
          const ey = by - brLen * 0.14;
          addBranch(targetTrunks, bx, by, bz, ex, ey, ez, trunkR * 0.22 * (1.1 - frac * 0.6), trunkR * 0.06, 4);
        } else {
          // Upward-spreading broadleaf / poplar / young branches (tucked naturally inside lush crown)
          const by = lerp(trunkH * 0.60, trunkH * 0.96, frac);
          const bx = x + leanX * (by / trunkH), bz = z + leanZ * (by / trunkH);
          const spread = spName === 'tall' ? crownR * 0.48 : crownR * 0.62;
          const rise = spName === 'tall' ? crownH * 0.36 : crownH * 0.32;
          const ex = bx + Math.cos(ang) * spread * lerp(0.75, 1.05, r());
          const ez = bz + Math.sin(ang) * spread * lerp(0.75, 1.05, r());
          const ey = by + rise * lerp(0.7, 1.10, r());
          const r0 = trunkR * lerp(0.24, 0.36, 1 - frac * 0.5);
          addBranch(targetTrunks, bx, by, bz, ex, ey, ez, r0, r0 * 0.32, 5);
          // Secondary forks for near trees
          if (!far && detail >= 1 && sp.subBranches > 0) {
            for (let sb = 0; sb < sp.subBranches; sb++) {
              const sAng = ang + (sb === 0 ? 0.65 : -0.65) + lerp(-0.2, 0.2, r());
              const mx = lerp(bx, ex, 0.58), my = lerp(by, ey, 0.58), mz = lerp(bz, ez, 0.58);
              const slen = crownR * 0.30;
              addBranch(targetTrunks, mx, my, mz, mx + Math.cos(sAng) * slen, my + crownH * 0.16, mz + Math.sin(sAng) * slen, r0 * 0.38, r0 * 0.12, 4);
            }
          }
        }
      }
    } else {
      // Woody shrub stems
      for (let b = 0; b < 3; b++) {
        const a = b * 2.1 + r();
        addBranch(targetTrunks, x, 0, z, x + Math.cos(a) * crownR * 0.45, crownH * 0.55, z + Math.sin(a) * crownR * 0.45, 0.04 * s, 0.015 * s, 4);
      }
    }

    // 2. Choose natural colour palette (true rich greens, or occasional golden/amber autumn tree)
    const isAutumn = sp.autumns.length > 0 && r() < sp.autumnChance;
    const pal = isAutumn ? sp.autumns[(r() * sp.autumns.length) | 0] : sp.greens[(r() * sp.greens.length) | 0];
    const autumnVal = isAutumn ? lerp(0.55, 1.0, r()) : 0;

    // 3. Emit dense overlapping photographic foliage sprays arranged organically around branch lobes
    const baseCount = far ? sp.farCards : sp.nearCards;
    const cardCount = Math.max(8, Math.round(baseCount * (detail < 1 ? 0.34 : 1.0)));
    const targetCards = sp.leafKind === 'conifer' ? coniferCards : broadCards;
    const lobePhase = r() * 6.283;

    for (let i = 0; i < cardCount; i++) {
      let lx, ly, lz, nx, ny, nz, hNorm;
      if (spName === 'conifer') {
        // Tiered conical spruce/cedar silhouette (dense whorls tapering to a pointed crown tip)
        const hFrac = Math.pow(r(), 0.78); // slightly more mass lower down
        const tierR = crownR * (1.06 - hFrac * 0.90) * (0.85 + 0.25 * Math.sin(hFrac * 18.0 + lobePhase));
        const rad = tierR * Math.pow(r(), 0.38);
        const a = r() * Math.PI * 2;
        lx = x + Math.cos(a) * rad;
        lz = z + Math.sin(a) * rad;
        ly = Math.max(0.55, trunkH * 0.18 + hFrac * crownH);
        hNorm = hFrac;
        nx = Math.cos(a) * 0.75; ny = 0.45 + hFrac * 0.35; nz = Math.sin(a) * 0.75;
      } else if (spName === 'tall') {
        // Tall columnar poplar silhouette: tapered spindle with gentle organic lobes
        const u = lerp(-1, 1, r());
        const a = r() * Math.PI * 2;
        const profile = Math.pow(Math.max(0.05, 1 - u * u * 0.88), 0.55) * (u > 0.4 ? 1 - (u - 0.4) * 0.45 : 1);
        const lobe = 1 + 0.16 * Math.sin(a * 3 + lobePhase) + 0.1 * Math.cos(u * 6 + a * 2);
        const rad = crownR * profile * lobe * Math.pow(r(), 0.35);
        lx = x + Math.cos(a) * rad;
        lz = z + Math.sin(a) * rad;
        ly = crownY + u * crownH * 0.52;
        hNorm = (u + 1) * 0.5;
        nx = Math.cos(a) * 0.82; ny = u * 0.55 + 0.28; nz = Math.sin(a) * 0.82;
      } else if (spName === 'shrub') {
        // Organic mounded shrub clump
        const u = lerp(-0.35, 1.0, r());
        const a = r() * Math.PI * 2;
        const f = Math.sqrt(Math.max(0.05, 1 - u * u * 0.75));
        const rad = crownR * f * Math.pow(r(), 0.35);
        lx = x + Math.cos(a) * rad;
        lz = z + Math.sin(a) * rad;
        ly = Math.max(0.22, crownY * 0.6 + u * crownH * 0.58);
        hNorm = Math.max(0, u);
        nx = Math.cos(a) * f; ny = u * 0.7 + 0.35; nz = Math.sin(a) * f;
      } else {
        // Broad / young canopy: multi-lobed natural crown (3-5 distinct sub-lobes so it never looks like a geometric ball)
        const u = lerp(-0.92, 1.0, r());
        const a = r() * Math.PI * 2;
        const f = Math.sqrt(Math.max(0.02, 1 - u * u));
        const lobe = 1 + 0.22 * Math.sin(a * 3 + lobePhase) + 0.14 * Math.sin(a * 5 - u * 3 + lobePhase) + 0.10 * Math.cos(u * 4);
        const rad = Math.pow(r(), 0.34) * lobe;
        lx = x + f * Math.cos(a) * rad * crownR;
        lz = z + f * Math.sin(a) * rad * crownR;
        ly = crownY + u * rad * crownH * 0.56;
        hNorm = (u + 1) * 0.5;
        nx = f * Math.cos(a); ny = u * 0.72 + 0.32; nz = f * Math.sin(a);
      }

      const dir = new THREE.Vector3(nx, ny, nz).normalize();
      const cardScale = sp.cardSize * s * (far ? 1.75 : 1.0) * lerp(0.82, 1.24, r());
      const shadeFactor = 0.64 + 0.48 * Math.max(0, hNorm);
      const col = new THREE.Color();
      if (isAutumn) {
        col.setHSL(pal[0] + lerp(-0.02, 0.02, r()), pal[1] * 0.55, Math.min(0.88, pal[2] * 1.45 * shadeFactor));
      } else {
        col.setHSL(pal[0] + lerp(-0.025, 0.025, r()), pal[1] * 0.68, Math.min(0.90, (0.56 + pal[2] * 0.88) * shadeFactor));
      }

      targetCards.push({
        x: lx, y: ly, z: lz,
        rx: lerp(-3.14, 3.14, r()), ry: lerp(-3.14, 3.14, r()), rz: lerp(-3.14, 3.14, r()),
        scale: cardScale,
        dir,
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

  // Merge trunks (bark PBR for mature trees, pale birch-tinted bark for young trees)
  if (trunkGeos.length) {
    const mesh = new THREE.Mesh(mergeGeometries(trunkGeos), M.bark);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    out.add(mesh);
    for (const g of trunkGeos) g.dispose();
  }
  if (youngTrunkGeos.length) {
    const youngMat = M.bark.clone();
    youngMat.color = new THREE.Color('#c8c1b4');
    const mesh = new THREE.Mesh(mergeGeometries(youngTrunkGeos), youngMat);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    out.add(mesh);
    for (const g of youngTrunkGeos) g.dispose();
  }

  // Shared animation & shock uniforms (updated cleanly via onBeforeRender + site.shock)
  const uniforms = {
    uTime: { value: 0 },
    uShockOrigin: { value: new THREE.Vector2(0, 0) },
    uShockParam: { value: new THREE.Vector4(0, -100, 38, 0) }, // power, startTime, speed, dustAmount
    uSunDir: { value: SUN_DIR.clone() },
  };

  let lastRealMs = 0, simClock = 0, lastLightEnergy = 0, autoDust = 0;

  /** Trigger a radial blast shock wave outward from (x, z) and settle dust on nearby canopies. */
  function shock(x = 0, z = 0, power = 1.0, time = null) {
    const t = time !== null && time !== undefined ? time : simClock;
    uniforms.uShockOrigin.value.set(x, z);
    const curDust = uniforms.uShockParam.value.w;
    const nextDust = Math.min(0.65, curDust + Math.min(0.28, power * 0.14));
    uniforms.uShockParam.value.set(Math.max(0.2, power * 1.45), t, 38.0, nextDust);
  }

  function reset() {
    uniforms.uShockParam.value.set(0, -100, 38, 0);
    autoDust = 0;
    lastLightEnergy = 0;
  }

  // Crossed-card geometry (2 angled planes in 1 instance = rich 3D volume from every angle, zero flat billboard edge-on!)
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
    const crownArr = new Float32Array(cards.length * 3);
    const infoArr = new Float32Array(cards.length * 4);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), eu = new THREE.Euler(), pos = new THREE.Vector3(), sc = new THREE.Vector3();

    for (let i = 0; i < cards.length; i++) {
      const c = cards[i];
      q.setFromEuler(eu.set(c.rx, c.ry, c.rz));
      mesh.setMatrixAt(i, m4.compose(pos.set(c.x, c.y, c.z), q, sc.setScalar(c.scale)));
      mesh.setColorAt(i, c.color);
      c.dir.toArray(crownArr, i * 3);
      infoArr[i * 4] = c.rootX;
      infoArr[i * 4 + 1] = c.rootZ;
      infoArr[i * 4 + 2] = c.hNorm;
      infoArr[i * 4 + 3] = c.autumn;
    }
    geo.setAttribute('aCrown', new THREE.InstancedBufferAttribute(crownArr, 3));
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

        // Auto-detect active blast PointLights or rolling landing dust in scene so shock & dust settling work seamlessly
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
            if (cnt > 80) {
              autoDust = Math.min(0.55, autoDust + dt * 0.14);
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
