// Realistic multi-species summer trees & shrubs: broad lime/plane/maple street trees, dense columnar hornbeams,
// dense conifers, young trees & shrubs. Full closed volumetric crowns with dark interior core, sunlit outer mantle,
// 8-10 cm photographic CC0 leaves, grey-brown bark, wind sway, radial blast shock & full-fall sightline checks.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SUN_DIR } from '../sky.js';

/**
 * Town trees. trunk: radius, fork: height of the first fork; crown: radius, half height and centre height (metres);
 * limbs: main branches; droop: how far the twigs hang; clump: size of a leaf mass; leaves: [hue, saturation, light] greens.
 */
const SPECIES = {
  lime: { trunk: [0.30, 0.42], fork: [2.6, 3.3], rad: [2.6, 3.4], half: [2.7, 3.4], mid: [5.4, 6.2], limbs: 5, droop: 0.0, clump: 0.95, card: 0.72, cards: 520, bark: 0x8d857a,
    leaves: [[0.21, 0.52, 0.37], [0.19, 0.46, 0.40], [0.26, 0.42, 0.30], [0.30, 0.34, 0.27]] },
  plane: { trunk: [0.38, 0.54], fork: [3.0, 3.8], rad: [3.2, 4.2], half: [2.5, 3.2], mid: [6.0, 7.0], limbs: 5, droop: 0.0, clump: 1.05, card: 0.80, cards: 540, bark: 0xaea690, mottle: 0x746b56,
    leaves: [[0.23, 0.40, 0.34], [0.26, 0.36, 0.31], [0.20, 0.44, 0.35]] },
  maple: { trunk: [0.26, 0.36], fork: [2.2, 2.8], rad: [2.5, 3.1], half: [2.2, 2.8], mid: [4.6, 5.4], limbs: 6, droop: 0.0, clump: 0.85, card: 0.70, cards: 500, bark: 0x6e655c,
    leaves: [[0.30, 0.45, 0.25], [0.33, 0.36, 0.23], [0.28, 0.50, 0.28]], autumn: 0.16 },
  birch: { trunk: [0.17, 0.24], fork: [3.0, 3.8], rad: [1.8, 2.4], half: [2.6, 3.4], mid: [5.6, 6.6], limbs: 4, droop: 0.55, clump: 0.62, card: 0.58, cards: 380, bark: 0xe6e2d8, pale: true, mottle: 0x3b3a36,
    leaves: [[0.21, 0.48, 0.40], [0.19, 0.42, 0.42]], autumn: 0.12 },
  poplar: { trunk: [0.24, 0.32], fork: [1.6, 2.2], rad: [1.3, 1.7], half: [3.6, 4.6], mid: [5.8, 6.8], limbs: 7, droop: -0.7, clump: 0.78, card: 0.66, cards: 440, bark: 0x7d7468,
    leaves: [[0.27, 0.42, 0.29], [0.30, 0.36, 0.26]] },
  pine: { trunk: [0.24, 0.34], fork: [4.4, 5.4], rad: [2.6, 3.4], half: [1.1, 1.5], mid: [6.6, 7.6], limbs: 6, droop: -0.1, clump: 0.95, card: 0.76, cards: 400, bark: 0x8a5f46, mottle: 0x5a3e30, needle: true,
    leaves: [[0.38, 0.30, 0.24], [0.36, 0.34, 0.27]] },
  spruce: { trunk: [0.22, 0.30], fork: [5.0, 6.5], rad: [1.9, 2.5], half: [3.4, 4.4], mid: [4.6, 5.6], limbs: 0, droop: 0.3, clump: 0.62, card: 0.82, cards: 420, bark: 0x6a5a4c, needle: true,
    leaves: [[0.39, 0.32, 0.21], [0.36, 0.36, 0.23]] },
  young: { trunk: [0.11, 0.15], fork: [1.9, 2.3], rad: [1.3, 1.7], half: [1.3, 1.8], mid: [3.3, 3.9], limbs: 4, droop: -0.2, clump: 0.55, card: 0.55, cards: 240, bark: 0x97897a,
    leaves: [[0.23, 0.52, 0.38], [0.26, 0.46, 0.35]] },
  shrub: { trunk: [0.04, 0.06], fork: [0.2, 0.3], rad: [0.8, 1.3], half: [0.5, 0.75], mid: [0.6, 0.85], limbs: 3, droop: 0, clump: 0.45, card: 0.46, cards: 90, bark: 0x6e6254,
    leaves: [[0.28, 0.40, 0.27], [0.23, 0.44, 0.31], [0.33, 0.34, 0.24], [0.18, 0.36, 0.33]] },
};
// what the old names of the site mean now
const KINDS = { broad: ['lime', 'plane', 'maple', 'lime', 'maple'], tall: ['poplar', 'birch'], conifer: ['spruce', 'spruce', 'pine'], young: ['young'], shrub: ['shrub'] };
const ANY = ['lime', 'plane', 'maple', 'birch', 'lime', 'maple', 'poplar', 'spruce', 'pine', 'young'];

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
    const g = new THREE.CylinderGeometry(rTop, rBot, len, segs, sp.mottle && rBot > 0.08 ? 3 : 1, true);
    g.translate(0, len / 2, 0);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, dir.normalize()));
    g.translate(a.x, a.y, a.z);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * Math.max(1, len * 0.75));
    const n = g.toNonIndexed(); g.dispose();
    const c = new THREE.Color(sp.bark), m = new THREE.Color(sp.mottle ?? sp.bark), p = n.attributes.position.count, col = new Float32Array(p * 3);
    for (let i = 0; i < p; i += 3) {
      const k = sp.mottle && r() < 0.28 ? m : c, v = (0.85 + r() * 0.3) * (sp.pale ? 0.9 : 0.45); // street bark is dark; birch stays pale
      for (let j = i; j < i + 3; j++) { col[j * 3] = k.r * v; col[j * 3 + 1] = k.g * v; col[j * 3 + 2] = k.b * v; }
    }
    n.setAttribute('color', new THREE.BufferAttribute(col, 3));
    trunkGeos.push(n);
  };
  const v3 = (x, y, z) => new THREE.Vector3(x, y, z);

  const emitTree = (x, z, scale = 1, kind = null, forceKeep = false) => {
    const list = KINDS[kind] ?? (SPECIES[kind] ? [kind] : ANY);
    const spName = list[(r() * list.length) | 0];
    const sp = SPECIES[spName];
    const s = scale * lerp(0.86, 1.14, r());
    const rad = pickRange(sp.rad) * s, half = pickRange(sp.half) * s, mid = pickRange(sp.mid) * s;
    const fork = pickRange(sp.fork) * s, trunk = pickRange(sp.trunk) * s * (spName === 'shrub' ? 1 : 0.68);
    const totalH = mid + half * 1.1;
    if (!forceKeep && !isSpotClear(x, z, spName === 'shrub' ? rad * 0.65 : rad * 0.85, totalH, obstacles)) return false;

    const distOrig = Math.hypot(x, z);
    const lod = distOrig > 110 ? 2 : distOrig > 62 ? 1 : 0;
    const segs = lod ? 5 : detail < 1 ? 6 : 9;
    const clumps = []; // [centre, radius]
    const leanX = lerp(-0.3, 0.3, r()) * s, leanZ = lerp(-0.3, 0.3, r()) * s;
    const base = v3(x, -0.1, z), knee = v3(x + leanX * 0.3, fork * 0.5, z + leanZ * 0.3), top = v3(x + leanX * 0.6, fork, z + leanZ * 0.6);
    const lead = v3(x + leanX, spName === 'spruce' ? mid + half : mid + half * 0.35, z + leanZ);

    if (spName !== 'shrub') {
      // flared foot, roots showing, then the bole up to the fork and a leader into the crown
      wood(base, v3(x, 0.32 * s, z), trunk * 1.75, trunk * 1.12, segs, sp);
      if (!lod) for (let k = 0, a = r() * 6.3; k < 4; k++, a += 1.6) wood(v3(x, 0.24 * s, z), v3(x + Math.cos(a) * trunk * 2.6, -0.04, z + Math.sin(a) * trunk * 2.6), trunk * 0.4, trunk * 0.12, 4, sp);
      wood(v3(x, 0.32 * s, z), knee, trunk * 1.12, trunk * 0.95, segs, sp);
      wood(knee, top, trunk * 0.95, trunk * 0.82, segs, sp);
      wood(top, lead, trunk * 0.72, trunk * 0.12, segs - 2, sp);
    }

    if (spName === 'spruce') {
      // tiers of hanging boughs, wide at the foot, a spire on top
      const tiers = lod ? 6 : 11, foot = 1.1 * s, height = mid + half - foot;
      for (let t = 0; t < tiers; t++) {
        const k = t / tiers, y = foot + k * height, reach = rad * (1 - k * 0.86);
        const n = lod ? 4 : 6;
        for (let b = 0, a = r() * 6.3; b < n; b++, a += (Math.PI * 2) / n) {
          const tip = v3(x + leanX * k + Math.cos(a) * reach, y - reach * 0.2, z + leanZ * k + Math.sin(a) * reach);
          if (!lod) wood(v3(x + leanX * k, y + reach * 0.1, z + leanZ * k), tip, trunk * 0.2 * (1 - k * 0.6), 0.015, 3, sp);
          for (const f of [0.45, 0.82]) clumps.push([v3(lerp(x, tip.x, f), lerp(y + reach * 0.1, tip.y, f) - 0.1, lerp(z, tip.z, f)), Math.max(0.28, reach * 0.3) * (1.15 - f * 0.4)]);
        }
      }
      clumps.push([v3(lead.x, mid + half - 0.3, lead.z), 0.45 * s]);
    } else {
      // limbs from the fork and along the leader, each parting again; leaf masses sit at the twig ends
      const limbs = Math.max(2, sp.limbs - (lod === 2 ? 2 : 0)), a0 = r() * 6.3;
      for (let i = 0; i < limbs; i++) {
        const a = a0 + i * 2.39996 + lerp(-0.3, 0.3, r()), up = i / Math.max(1, limbs - 1);
        const from = spName === 'shrub' ? v3(x, 0.05, z) : v3().lerpVectors(top, lead, spName === 'pine' ? up * 0.55 : up * 0.7).add(v3(0, -0.35 * s * (1 - up), 0));
        const reach = rad * (spName === 'pine' ? 0.92 : lerp(0.62, 0.95, r())) * (1 - up * 0.3);
        const rise = spName === 'pine' ? mid - half * 0.3 + up * half * 0.7 - from.y : lerp(-half * 0.55, half * 0.75, up) + mid - from.y;
        const end = v3(from.x + Math.cos(a) * reach, from.y + rise, from.z + Math.sin(a) * reach);
        const bend = v3().lerpVectors(from, end, 0.5); bend.y += reach * (0.22 - sp.droop * 0.1);
        const w = trunk * (spName === 'shrub' ? 0.6 : 0.46) * (1 - up * 0.35);
        if (lod < 2) { wood(from, bend, w, w * 0.66, lod ? 4 : 6, sp); wood(bend, end, w * 0.66, w * 0.24, lod ? 4 : 5, sp); }
        clumps.push([end.clone().add(v3(0, -sp.droop * 0.3, 0)), sp.clump * s * lerp(0.8, 1.15, r())]);
        for (let t = 0; t < 2; t++) {
          const side = a + (t ? 1 : -1) * lerp(0.7, 1.3, r());
          const twig = v3().lerpVectors(bend, end, 0.2 + t * 0.35);
          const tip = twig.clone().add(v3(Math.cos(side) * reach * 0.38, reach * (lerp(0.05, 0.45, r()) - sp.droop * 0.5), Math.sin(side) * reach * 0.38));
          if (spName === 'pine') tip.y = twig.y + lerp(0.1, 0.6, r()) * s;
          if (!lod) wood(twig, tip, w * 0.3, 0.02, 4, sp);
          clumps.push([tip, sp.clump * s * lerp(0.65, 1.0, r())]);
        }
      }
      // the crown's top and inside
      if (spName !== 'pine' && spName !== 'shrub') {
        clumps.push([v3(lead.x, mid + half * 0.72, lead.z), sp.clump * s]);
        for (let i = 0; i < 3; i++) clumps.push([v3(x + lerp(-0.35, 0.35, r()) * rad, mid + lerp(-0.25, 0.45, r()) * half, z + lerp(-0.35, 0.35, r()) * rad), sp.clump * s * 1.05]);
      }
      if (spName === 'poplar') for (let i = 0; i < 7; i++) clumps.push([v3(x + lerp(-0.2, 0.2, r()), mid + lerp(-0.75, 0.9, i / 6) * half, z + lerp(-0.2, 0.2, r())), rad * 0.62 * (i === 6 ? 0.6 : 1)]);
    }

    // close the crown: small masses over its surface, between the limbs' own
    if (spName !== 'pine' && spName !== 'spruce' && spName !== 'shrub' && spName !== 'poplar') {
      for (let i = 0, a = r() * 6.3; i < 14; i++, a += 2.39996) {
        const u = 0.9 - (i / 13) * 1.4, f = Math.sqrt(1 - u * u) * lerp(0.6, 0.78, r());
        clumps.push([v3(x + leanX + Math.cos(a) * f * rad, mid + u * half * 0.72, z + leanZ + Math.sin(a) * f * rad), sp.clump * s * 0.85]);
      }
    }

    // leaves: cards in every mass, lit as part of the mass and of the whole crown
    const isAutumn = !!sp.autumn && r() < sp.autumn;
    const pal = sp.leaves[(r() * sp.leaves.length) | 0];
    const autumnVal = isAutumn ? lerp(0.5, 0.95, r()) : 0;
    const share = (lod === 0 ? 1 : lod === 1 ? 0.4 : 0.14) * (detail < 1 ? 0.4 : 1);
    const count = Math.max(24, Math.round(sp.cards * share * (lod === 0 ? 1.6 : 1.25)));
    const sizeMul = lod === 0 ? 1 : lod === 1 ? 1.4 : 2.1;
    const total = clumps.reduce((a, c) => a + c[1] * c[1], 0);
    const targetCards = sp.needle ? coniferCards : broadCards;
    let done = 0, sum = 0;
    for (const [c, cr] of clumps) {
      sum += cr * cr;
      const n = Math.round((count * sum) / total) - done;
      done += n;
      const tone = lerp(0.82, 1.16, r()), hue = lerp(-0.016, 0.016, r()); // each mass its own green
      for (let i = 0; i < n; i++) {
        const u = lerp(-1, 1, r()), a = r() * 6.283, f = Math.sqrt(Math.max(0, 1 - u * u)), d = lerp(0.35, 1, Math.pow(r(), 0.45));
        const lx = c.x + f * Math.cos(a) * d * cr, ly = Math.max(0.12, c.y + u * d * cr * (spName === 'pine' || spName === 'spruce' ? 0.45 : 0.82)), lz = c.z + f * Math.sin(a) * d * cr;
        const ox = (lx - x) / rad, oy = (ly - mid) / half, oz = (lz - z) / rad;
        const outer = Math.min(1, Math.hypot(ox, oy, oz) * 0.75 + d * 0.3);
        const dir = v3(f * Math.cos(a) * 0.7 + ox * 0.6, u * 0.7 + oy * 0.5 + 0.25, f * Math.sin(a) * 0.7 + oz * 0.6).normalize();
        const hNorm = Math.max(0, Math.min(1, (ly - mid + half) / (2 * half)));
        const light = Math.min(0.9, (0.46 + pal[2] * 0.9) * tone * (0.78 + 0.3 * hNorm));
        const col = new THREE.Color().setHSL(pal[0] + hue + lerp(-0.012, 0.012, r()), pal[1] * 0.6, light);
        targetCards.push({
          x: lx, y: ly, z: lz,
          rx: lerp(-3.14, 3.14, r()), ry: lerp(-3.14, 3.14, r()), rz: lerp(-3.14, 3.14, r()),
          scale: sp.card * s * sizeMul * lerp(0.8, 1.25, r()) * (lod === 0 ? 0.8 : 0.92),
          dir, outer, color: col, rootX: x, rootZ: z, hNorm, autumn: autumnVal,
        });
      }
    }

    placed.push({ x, z, r: spName === 'shrub' ? rad * 0.65 : rad, trunkR: trunk, h: totalH, kind: spName });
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
