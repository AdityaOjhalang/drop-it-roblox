// A falling house tears a part of the house next door away. The drawn house stays as it is: its materials leave out what cut.js says is gone,
// and ruin.js puts in what is seen behind it: floors, rooms, falling pieces, a heap of rubble.
import * as THREE from 'three';
import { CUT_GLSL, makeCut } from './cut.js';
import { makeRuin } from './ruin.js';

const MOST = 3; // neighbours torn open at the same time

export function createBites() {
  // for each: frame = where u = 0 stands (x, z) and the way u runs (x, z); cut = at, half, deep, ph; size = length, height, on (0 or 1)
  const uniforms = { uBiteFrame: { value: Array.from({ length: MOST }, () => new THREE.Vector4()) }, uBiteCut: { value: Array.from({ length: MOST }, () => new THREE.Vector4()) }, uBiteSize: { value: Array.from({ length: MOST }, () => new THREE.Vector3()) } };
  const twins = new Map(), taken = Array(MOST).fill(false);
  const patch = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBiteP;').replace('#include <project_vertex>', `#include <project_vertex>
  { vec4 bp = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    bp = instanceMatrix * bp;
  #endif
    vBiteP = (modelMatrix * bp).xyz; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vBiteP; uniform vec4 uBiteFrame[${MOST}]; uniform vec4 uBiteCut[${MOST}]; uniform vec3 uBiteSize[${MOST}];\n${CUT_GLSL}`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
  for (int k = 0; k < ${MOST}; k++) if (uBiteSize[k].z > 0.5 && vBiteP.y > 0.12) {
    vec2 bq = vBiteP.xz - uBiteFrame[k].xy, bu = uBiteFrame[k].zw; float u = dot(bq, bu), d = dot(bq, vec2(bu.y, -bu.x)); // d: into the house
    if (u > -0.8 && u < uBiteSize[k].x + 0.8 && d > -1.4) { float gone = cutDepth(vec2(u, vBiteP.y), uBiteCut[k], uBiteSize[k].y); if (gone > 0.05 && d < gone) discard; }
  }`);
  };
  function twin(m) {
    if (!m?.isMaterial || m.isShaderMaterial) return m;
    if (!twins.has(m)) {
      const c = m.clone(), before = m.onBeforeCompile, key = m.customProgramCacheKey.call(m);
      c.onBeforeCompile = function (s, r) { before.call(this, s, r); patch(s); };
      c.customProgramCacheKey = () => `${key}+bite`;
      twins.set(m, c);
    }
    return twins.get(m);
  }
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); depth.onBeforeCompile = patch; depth.customProgramCacheKey = () => 'bite-depth';
  return {
    /** a tiny one far below, so that the page compiles its shaders while it loads */
    warmer() { const { group } = makeRuin(makeCut({ L: 4, H: 3, D: 4, at: 2, power: 0.1 })); group.position.y = -90; group.scale.setScalar(0.01); return group; },
    /** the meshes of the neighbours can be cut from now on (once, while the page loads) */
    ready(meshes) { for (const o of meshes) { if (o.customDepthMaterial) continue; o.material = Array.isArray(o.material) ? o.material.map(twin) : twin(o.material); o.customDepthMaterial = depth; } },
    /** n: its box; at: { face, x, z, normal } on the wall as it is drawn; hit: 0..1 */
    open(n, at, hit, seed) {
      const k = taken.indexOf(false); if (k < 0) return null;
      // u runs so that u x up points out of the house
      const [nx, nz] = at.normal, ux = nz, uz = -nx, alongX = nx === 0;
      const L = alongX ? n.x1 - n.x0 : n.z1 - n.z0, wide = alongX ? n.z1 - n.z0 : n.x1 - n.x0;
      const x0 = alongX ? (ux > 0 ? n.x0 : n.x1) : at.x, z0 = alongX ? at.z : uz > 0 ? n.z0 : n.z1;
      const behind = Math.abs(alongX ? at.z - (nz > 0 ? n.z1 : n.z0) : at.x - (nx > 0 ? n.x1 : n.x0)); // the drawn wall may stand inside its box
      const cut = makeCut({ L, H: n.height, D: wide - behind, at: n.frail ? L / 2 : (at.x - x0) * ux + (at.z - z0) * uz, power: Math.min(1, 0.35 + hit), seed, flat: !!n.frail });
      const ruin = makeRuin(cut, { style: n.height >= 15 ? 'concrete' : 'brick', seed });
      ruin.group.position.set(x0, 0, z0); ruin.group.rotation.y = Math.atan2(-uz, ux);
      uniforms.uBiteFrame.value[k].set(x0, z0, ux, uz); uniforms.uBiteCut.value[k].set(cut.at, cut.half, cut.deep, cut.ph); uniforms.uBiteSize.value[k].set(L, n.height, 1);
      taken[k] = true;
      const group = new THREE.Group(); group.name = 'bite'; group.add(ruin.group);
      group.userData = { cut, pose: ruin.pose, close() { ruin.group.traverse((o) => o.dispose?.()); taken[k] = false; uniforms.uBiteSize.value[k].z = 0; } };
      return group;
    },
  };
}
