// The town under the settled dust: one value 0..1, laid on everything inside a circle, most on what looks up.
// site.setDust(x, z, radius, amount) is all a caller needs; amount 0 cleans it again.
import * as THREE from 'three';

// one for all levels: some materials outlive a level (hurt.js) and must take the dust only once
const disc = { value: new THREE.Vector4(0, 0, 1, 0) }; // x, z, radius, amount
const done = new WeakSet();

export function createDust() {
  disc.value.w = 0;
  function dustify(m) {
    if (!m?.isMeshStandardMaterial || done.has(m)) return;
    done.add(m);
    const before = m.onBeforeCompile, key = m.customProgramCacheKey.call(m);
    m.onBeforeCompile = function (s, renderer) {
      before.call(this, s, renderer);
      s.uniforms.uTownDust = disc;
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vDustP; varying float vDustUp;')
        .replace('#include <fog_vertex>', `#include <fog_vertex>
  { vec4 dp = vec4(transformed, 1.0); vec3 dn = objectNormal;
  #ifdef USE_INSTANCING
    dp = instanceMatrix * dp; dn = mat3(instanceMatrix) * dn;
  #endif
    vDustP = (modelMatrix * dp).xyz; vDustUp = normalize(mat3(modelMatrix) * dn).y; }`);
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>\nuniform vec4 uTownDust; varying vec3 vDustP; varying float vDustUp;
float dustN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  vec2 k = vec2(127.1, 311.7);
  float a = fract(sin(dot(i, k)) * 43758.5), b = fract(sin(dot(i + vec2(1, 0), k)) * 43758.5), c = fract(sin(dot(i + vec2(0, 1), k)) * 43758.5), d = fract(sin(dot(i + 1.0, k)) * 43758.5);
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y); }`)
        .replace('#include <roughnessmap_fragment>', `if (uTownDust.w > 0.001) {
    float reach = length(vDustP.xz - uTownDust.xy) / max(1.0, uTownDust.z);
    float n = dustN(vDustP.xz * 0.35) * 0.6 + dustN(vDustP.xz * 2.3 + vDustP.y) * 0.4;
    // thickest by the pile, thinner and thinner outwards, with a torn edge and bare patches
    float torn = dustN(vDustP.xz * 0.11);
    float lie = uTownDust.w * (1.0 - smoothstep(0.12, 1.0, reach + (n - 0.5) * 0.35 + (torn - 0.5) * 0.7))
      * (0.22 + 0.78 * smoothstep(0.1, 0.9, vDustUp)) * (1.0 - 0.6 * smoothstep(8.0, 40.0, vDustP.y));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.35, 0.315, 0.27) * (0.8 + 0.4 * n), clamp(lie * (0.15 + 1.1 * n + 0.6 * torn), 0.0, 0.72));
  }
#include <roughnessmap_fragment>`);
    };
    m.customProgramCacheKey = () => `${key}+dust`;
  }
  return {
    /** every material under this group takes the dust */
    cover(group) { group.traverse((o) => { for (const m of [o.material].flat()) dustify(m); }); },
    set(x, z, radius, amount) { disc.value.set(x, z, Math.max(1, radius), Math.max(0, Math.min(1, amount))); },
  };
}
