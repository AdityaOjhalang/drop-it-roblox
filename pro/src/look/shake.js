// What a pressure wave does to the things around: one small set of uniforms for all shaders, and the same formula for the camera.
// A wave: { x, y, z, t, power } with t in seconds of the run. Everything is a function of the moment of the run (no state), so slow motion,
// going back and jumping show the same. The wave arrives at shockTime(distance, power), see real.js.
import * as THREE from 'three';
import { SOUND, shockSize, shockTime } from './real.js';

export const MOST = 6; // waves that the town feels in one run; charges close together in place and time are one
const at = { value: Array.from({ length: MOST }, () => new THREE.Vector4(0, -900, 0, 1e6)) }, power = { value: new Float32Array(MOST) }, now = { value: 0 };
export const SHAKE = { uShkAt: at, uShkP: power, uShkT: now };

/** how strongly a thing d metres away feels it: 1 within some burst sizes, then less and less. [E] */
export const felt = (d, p) => Math.min(1.2, p / (0.55 + (d / 34) ** 1.35));

/** GLSL: vec4 shake(where, turns, calm): xyz the push away from the wave (it swings back and dies away; about 1 near by), w: seconds since the first wave came, or -1 */
export const SHAKE_GLSL = /* glsl */`
uniform vec4 uShkAt[${MOST}]; uniform float uShkP[${MOST}]; uniform float uShkT;
vec4 shake(vec3 where, float turns, float calm){
  vec4 s = vec4(0.0, 0.0, 0.0, -1.0);
  for (int i = 0; i < ${MOST}; i++) {
    float p = uShkP[i]; if (p <= 0.0) continue;
    vec3 d = where - uShkAt[i].xyz; float l = max(1.0, length(d)), a = uShkT - uShkAt[i].w - l / ${SOUND.toFixed(1)};
    if (a <= 0.0) continue;
    s.w = max(s.w, a);
    if (a * calm > 6.0) continue;
    float f = min(1.2, p / (0.55 + pow(l / 34.0, 1.35)));
    s.xyz += d / l * f * exp(-a * calm) * sin(min(a * turns, 1.0) * 1.5708) * cos(max(0.0, a * turns - 1.0) * 1.5708);
  }
  return s;
}`;

export function setWaves(list) {
  for (let i = 0; i < MOST; i++) { const w = list[i]; at.value[i].set(w?.x ?? 0, w?.y ?? -900, w?.z ?? 0, w?.t ?? 1e6); power.value[i] = w?.power ?? 0; }
}
export function setMoment(t) { now.value = t; }

/** the soft push the camera gets at time t: away from the charge, greatest after 0.04 s, gone after 0.3 s. Metres, into out; returns how strong (0 to about 1) */
export function pushOf(list, t, eye, out) {
  let most = 0;
  out.set(0, 0, 0);
  for (const w of list) {
    const dx = eye.x - w.x, dy = eye.y - w.y, dz = eye.z - w.z, d = Math.hypot(dx, dy, dz) || 1, a = (t - w.t - shockTime(d, w.power)) / 0.04;
    if (a <= 0 || a > 9) continue;
    const k = felt(d, w.power) * a * Math.exp(1 - a);
    out.x += dx / d * k; out.y += dy / d * k * 0.6; out.z += dz / d * k;
    most = Math.max(most, k);
  }
  return most;
}
export { shockSize };

const done = new WeakSet();
/** a material of the town whose things move when a wave passes. move: GLSL after begin_vertex, with shake() at hand; more: further replacements [vertex or fragment, text, by] */
export function moves(m, name, move, more = []) {
  if (!m || done.has(m)) return m;
  done.add(m);
  const before = m.onBeforeCompile, key = m.customProgramCacheKey.call(m);
  m.onBeforeCompile = function (s, r) {
    before.call(this, s, r);
    Object.assign(s.uniforms, SHAKE);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${SHAKE_GLSL}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${move}`);
    for (const [where, a, b] of more) s[where] = s[where].replace(a, b);
  };
  m.customProgramCacheKey = () => `${key}+${name}`;
  return m;
}
/** a lamp on its post: the higher the further, it swings some seconds */
export const swaying = (m) => moves(m, 'sway', /* glsl */`
  { float up = clamp(transformed.y / 7.0, 0.0, 1.2); vec4 s = shake(vec3(transformed.x, 4.0, transformed.z), 6.5, 1.5); transformed.xz += s.xz * up * up * 0.26; }`);
/** a parked car rolls on its springs; one of three has an alarm, its lights blink after the bang */
export const rocking = (m) => moves(m, 'rock', /* glsl */`
  vBlink = 0.0;
  #ifdef USE_INSTANCING
  { vec4 s = shake(instanceMatrix[3].xyz, 8.0, 2.4); vec3 to = s.xyz * mat3(instanceMatrix);
    transformed.z += to.z * transformed.y * 0.075; transformed.x += to.x * transformed.y * 0.03; transformed.y -= to.z * transformed.z * 0.075 * step(0.45, transformed.y);
    float own = fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898, 78.233))) * 43758.5453);
    bool light = min(min(distance(color.rgb, vec3(0.275, 0.011, 0.008)), distance(color.rgb, vec3(0.319, 0.016, 0.012))), min(distance(color.rgb, vec3(0.815, 0.791, 0.701)), distance(color.rgb, vec3(1.0, 0.888, 0.624)))) < 0.03;
    if (light && own < 0.34 && s.w > 0.2 + own) vBlink = step(fract((s.w - 0.2 - own) * 1.5), 0.5); }
  #endif`, [['vertexShader', '#include <common>', '#include <common>\nvarying float vBlink;'], ['fragmentShader', '#include <common>', '#include <common>\nvarying float vBlink;'],
  ['fragmentShader', '#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += vBlink * vec3(3.2, 1.05, 0.06);']]);
/** a board on a wall trembles */
export const trembling = (m) => moves(m, 'tremble', /* glsl */`
  { vec4 s = shake(transformed, 34.0, 5.0); transformed += s.xyz * 0.035; }`);
/** water: rings run out from where the wave comes */
export const rippling = (m) => moves(m, 'ripple', 'vRip = (modelMatrix * vec4(transformed, 1.0)).xyz;', [
  ['vertexShader', '#include <common>', '#include <common>\nvarying vec3 vRip;'],
  ['fragmentShader', '#include <common>', `#include <common>\nvarying vec3 vRip;\n${SHAKE_GLSL}`],
  ['fragmentShader', '#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  for (int i = 0; i < ${MOST}; i++) { if (uShkP[i] <= 0.0) continue; vec3 d = vRip - uShkAt[i].xyz; float l = length(d), a = uShkT - uShkAt[i].w - l / ${SOUND.toFixed(1)}; if (a <= 0.0 || a > 5.0) continue;
    float f = min(1.2, uShkP[i] / (0.55 + pow(l / 34.0, 1.35))) * exp(-a * 0.9) * smoothstep(0.0, 0.05, a);
    vec2 to = d.xz / max(1.0, length(d.xz)), side = vec2(-to.y, to.x); float along = dot(vRip.xz, to), over = dot(vRip.xz, side);
    vec2 n = to * cos(along * 7.0 - a * 16.0 + sin(over * 1.3)) + side * 0.6 * cos(over * 9.0 + a * 12.0 + sin(along * 2.1));
    normal = normalize(normal + (viewMatrix * vec4(n.x, 0.0, n.y, 0.0)).xyz * f * 0.16); }`]]);
/** GLSL for a pane in a fragment shader: how far its normal swings at `where`; 0 when no wave is about */
export const PANE_GLSL = /* glsl */`${SHAKE_GLSL}
vec3 paneShake(vec3 where, float own){ if (uShkT < uShkAt[0].w || uShkP[0] <= 0.0) return vec3(0.0); vec4 s = shake(where, 40.0 + own * 30.0, 4.5); return s.xyz * (0.09 + 0.13 * own); }`;
