// What a charge leaves on the house: round every blown window it is burnt, dark and uneven, torn upwards, and its edge glows for a moment.
// It is no sheet in front of the wall but part of the colour of the house itself, worked out from where each point was before the fall: so it bends
// with the wall, breaks with it and lies in the pile with it. One small picture of all four sides (of a round house: unrolled) says where and when.
import * as THREE from 'three';
import { keep } from '../shared.js';

const W = 128, SIDES = 4, REACH = 2.6; // cells a side; how far (m) soot reaches from the edge of a hole at most
const u = { uBurnMap: { value: new THREE.DataTexture(new Uint8Array(4), 1, 1) }, uBurnBox: { value: new THREE.Vector4(1, 1, 1, 0) }, uBurnT: { value: new THREE.Vector3(-1, 1, 1.5) } }; // box: half width, height, half depth, radius of a round house; T: now, seconds; the last charge; how far (m) into the house it is burnt that 255 stands for
u.uBurnMap.value.needsUpdate = true; keep({ dispose: () => u.uBurnMap.value.dispose() });

const PARS = /* glsl */`
varying vec3 vBurnP; uniform sampler2D uBurnMap; uniform vec4 uBurnBox; uniform vec3 uBurnT;
float bh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }
float bn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(bh(i), bh(i + vec2(1, 0)), f.x), mix(bh(i + vec2(0, 1)), bh(i + vec2(1, 1)), f.x), f.y); }
vec2 burnt() { // how black, how much it glows
  if (uBurnT.x < 0.0 || vBurnP.y < 0.02) return vec2(0.0);
  vec4 b = vec4(0.0); vec3 p = vBurnP; float m;
  if (uBurnBox.w > 0.0) { b = texture2D(uBurnMap, vec2(atan(p.z, p.x) / 6.2832 + 0.5, p.y / uBurnBox.y)); b.r *= smoothstep(2.2, 1.2, abs(length(p.xz) - uBurnBox.w)); m = atan(p.z, p.x) * uBurnBox.w; }
  else {
    vec2 q = p.xz / uBurnBox.xz; m = p.x + p.z; // the plane of the wall is kept in b: a row of houses has walls inside the box too
    for (int s = 0; s < 4; s++) { bool xs = s < 2; float half1 = xs ? uBurnBox.x : uBurnBox.z, al = xs ? q.y : q.x; vec4 t = texture2D(uBurnMap, vec2((float(s) + clamp(al * 0.5 + 0.5, 0.004, 0.996)) * 0.25, p.y / uBurnBox.y));
      float w = (t.b * 2.4 - 1.2) * half1, in1 = (w - (xs ? p.x : p.z)) * sign(w); t.r *= smoothstep(1.5, 0.8, -in1) * smoothstep(uBurnT.z, uBurnT.z * 0.53, in1); if (t.r > b.r) b = t; }
  }
  float age = uBurnT.x - b.g * uBurnT.y; if (b.r < 0.01 || age < 0.0) return vec2(0.0);
  float r = (1.0 - b.r) * ${REACH.toFixed(1)}, n = bn(vec2(m, p.y * 0.42) * 1.7 + 9.0) * 0.6 + bn(vec2(m, p.y * 0.4) * 5.1) * 0.4;
  float black = max((1.0 - smoothstep(0.0, 0.16, r)) * 0.72, (1.0 - smoothstep(0.1, 1.9, r + (n - 0.45) * 1.9)) * (0.55 + 0.42 * n)) * (0.45 + 0.55 * b.a);
  float edge = smoothstep(0.0, 0.1, r) * (1.0 - smoothstep(0.12, 0.5, r + (n - 0.5) * 0.8));
  return vec2(clamp(black, 0.0, 0.93) * smoothstep(0.02, 0.25, age), edge * b.a * exp(-age / 0.7) * smoothstep(0.02, 0.1, age));
}`;

/** a material of the house that can burn; before bodies.patch(), so that the pieces of the wreck, which take over the material, have it too */
export function burns(m) {
  if (!m.isMeshStandardMaterial) return m;
  const prev = m.onBeforeCompile, key = m.customProgramCacheKey.call(m);
  m.onBeforeCompile = function (s, r) {
    prev?.call(m, s, r);
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBurnP;').replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef USE_INSTANCING\n vBurnP = vec3(0.0, -1.0, 0.0);\n#else\n vBurnP = position;\n#endif');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${PARS}`)
      .replace('#include <color_fragment>', '#include <color_fragment>\n vec2 burn1 = burnt(); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.012, 0.010, 0.009), burn1.x);\n #ifdef OPAQUE\n #else\n diffuseColor.a = max(diffuseColor.a, burn1.x * 0.85);\n #endif')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, 1.0, burn1.x);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance = totalEmissiveRadiance * (1.0 - burn1.x) + vec3(2.6, 0.62, 0.04) * burn1.y;');
  };
  m.customProgramCacheKey = () => `burn-${key}`;
  return m;
}

export function createBurns(H, deep = 1.5) {
  u.uBurnT.value.z = deep;
  const hw = H.size.w / 2, hd = H.size.d / 2, ring = H.ring?.radius ?? 0, rows = Math.min(640, Math.max(32, Math.ceil(H.size.h / 0.25))), cols = W * SIDES;
  const data = new Uint8Array(cols * rows * 4), map = new THREE.DataTexture(data, cols, rows);
  map.magFilter = map.minFilter = THREE.LinearFilter; if (ring) map.wrapS = THREE.RepeatWrapping;
  return {
    /** holes: [{ x, y, z, nx, nz, w, h, t, k }] */
    load(holes) {
      data.fill(0);
      const last = Math.max(1, ...holes.map((h) => h.t)) * 1.02;
      for (const h of holes) {
        const side = h.nx > 0.5 ? 0 : h.nx < -0.5 ? 1 : h.nz > 0 ? 2 : 3, half = ring ? Math.PI * ring : side < 2 ? hd : hw, wide = ring ? cols : W;
        const at = ring ? Math.atan2(h.cz ?? h.z, h.cx ?? h.x) * ring : side < 2 ? h.z : h.x, plane = ring ? 0.5 : ((side < 2 ? h.x / hw : h.z / hd) + 1.2) / 2.4;
        const reach = h.w / 2 + REACH, u0 = Math.floor((at - reach + half) / (2 * half) * wide), u1 = Math.ceil((at + reach + half) / (2 * half) * wide), v0 = Math.max(0, Math.floor((h.y - h.h / 2 - 2) / H.size.h * rows)), v1 = Math.min(rows - 1, Math.ceil((h.y + h.h / 2 + 4.3) / H.size.h * rows));
        for (let v = v0; v <= v1; v++) for (let c = u0; c <= u1; c++) {
          if (!ring && (c < 0 || c >= W)) continue;
          const du = Math.max(0, Math.abs((c + 0.5) / wide * 2 * half - half - at) - h.w / 2), y = (v + 0.5) / rows * H.size.h - h.y, dv = Math.max(0, Math.abs(y) - h.h / 2) * (y > 0 ? 0.62 : 1.5);
          const f = Math.max(0, 1 - Math.hypot(du, dv) / REACH) * 255, i = (((c + cols) % cols) + (ring ? 0 : side * W) + v * cols) * 4;
          if (f > data[i]) { data[i] = f; data[i + 1] = h.t / last * 255; data[i + 2] = plane * 255; data[i + 3] = Math.min(1, h.k) * 255; }
        }
      }
      u.uBurnMap.value = map; map.needsUpdate = true; u.uBurnT.value.y = last; u.uBurnBox.value.set(hw, H.size.h, hd, ring);
    },
    show(t) { u.uBurnT.value.x = t; },
    hide() { u.uBurnT.value.x = -1; },
  };
}
