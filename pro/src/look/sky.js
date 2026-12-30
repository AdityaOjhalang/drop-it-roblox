// A clear bright day sky painted by a shader. It also lights the scene: it is captured once into the environment map.
import * as THREE from 'three';
import { compileAll } from './warm.js';

export const SUN_DIR = new THREE.Vector3(0.46, 0.56, 0.69).normalize();

/** THE SWITCH for Pencil Office: 'new' is the low sun of the early morning, 'old' the high one that all levels had. `?sun=old` in the address does the same. */
export const PENCIL_SUN = 'new';
const pencilSun = () => (typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('sun')) ?? PENCIL_SUN;

/** The Glass Tower has a low warm sun in the evening, half behind the house as one sees it from its square. Pencil Office has a low cool-gold one in the
 * early morning, from the left, in front of the house, so its front is bright and every ledge throws a shadow. All other levels keep the high one.
 * Everything that asks for the sun (sky, environment, shadows, dust, charges, glass, leaves) reads SUN_DIR, so this comes first in a new view.
 * LIGHT.low: 0 or 1, a low sun with its air; morning: 0 or 1, that one is the sun of the morning; sun: colour and strength; ground: what its shadow picture covers. */
const HIGH = { low: 0, morning: 0 }, EVENING = { low: 1, morning: 0, sun: ['#ffc58a', 8.2], ground: { middle: [-30, 20], x: [-260, 190], z: [-190, 230] } };
const MORNING = { low: 1, morning: 1, sun: ['#ffdaa6', 12], ground: { middle: [0, 20], x: [-165, 150], z: [-130, 190] } };
export const LIGHT = { ...HIGH };
export function setLight(building) {
  Object.assign(LIGHT, building?.id === 'glass-tower' ? EVENING : building?.id === 'pencil-office' && pencilSun() !== 'old' ? MORNING : HIGH);
  if (LIGHT.morning) SUN_DIR.set(-0.74, 0.37, 0.58).normalize(); else if (LIGHT.low) SUN_DIR.set(0.86, 0.36, -0.36).normalize(); else SUN_DIR.set(0.46, 0.56, 0.69).normalize();
  AIR = LIGHT.morning ? MIST : HAZY;
}

/** The colours of the clear sky, the same over the levels and over the city of the menu: deep but never clipped
 * overhead, paler all the way down to a milky horizon. HAZE is the colour of the air: horizon and fog. */
export const HAZE = new THREE.Color(0.58, 0.75, 0.92);
export const SKY = /* glsl */`
      const vec3 ZENITH = vec3(0.040, 0.150, 0.50), MID = vec3(0.085, 0.285, 0.75), HAZE = vec3(0.58, 0.75, 0.92);
      vec3 clearSky(float up){ return mix(mix(MID, ZENITH, smoothstep(0.12, 0.85, up)), HAZE, exp(-up * 14.0)); }`;

/** The air between the eye and a thing `dist` metres away along `ray`, with a low sun: rgb its colour, a how much of it. Used by the picture (post.js) and by the dust. */
export let AIR = '';
const HAZY = /* glsl */`
      vec4 airOf(vec3 ray, float eye, float dist, vec3 sun) {
        float y = max(0.0, eye + ray.y * dist), thin = exp(-(max(0.0, eye) + y) * 0.5 / 260.0);
        float side = dot(normalize(ray.xz + 1e-5), normalize(sun.xz)) * 0.5 + 0.5, warm = side * side * side;
        vec3 c = mix(vec3(0.36, 0.52, 0.76), vec3(0.74, 0.47, 0.25), warm) + vec3(0.9, 0.55, 0.25) * pow(max(0.0, dot(ray, sun)), 10.0) * 0.25;
        return vec4(c, mix(1.0, 0.55, warm) * min(0.8, 1.0 - exp(-pow(dist * 0.00072 * thin * (0.85 + 0.5 * warm), 1.4))));
      }`;

/** the same for the morning: clear near the house, then thin mist that lies between the far houses, their roofs stand out of it. Gold towards the sun, blue away from it */
const MIST = /* glsl */`
      vec4 airOf(vec3 ray, float eye, float dist, vec3 sun) {
        float y = max(0.0, eye + ray.y * dist), e = max(0.0, eye), d = abs(y - e);
        float low = d < 1.0 ? exp(-e / 26.0) : (exp(-min(e, y) / 26.0) - exp(-max(e, y) / 26.0)) * 26.0 / d; // how much of the way lies in the mist near the ground
        float side = dot(normalize(ray.xz + 1e-5), normalize(sun.xz)) * 0.5 + 0.5, warm = side * side * side;
        vec3 c = mix(vec3(0.42, 0.61, 0.88), vec3(1.22, 0.98, 0.70), warm) + vec3(1.0, 0.76, 0.42) * pow(max(0.0, dot(ray, sun)), 10.0) * 0.35;
        float far = max(0.0, dist - 125.0);
        return vec4(c, min(0.86, 1.0 - exp(-far * (0.00045 + 0.0031 * low) * (0.95 - 0.2 * warm))));
      }`;

export async function createSky(renderer, scene) {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, defines: LIGHT.morning ? { MORNING: 1 } : {},
    uniforms: { sun: { value: SUN_DIR }, ground: { value: HAZE.clone().multiplyScalar(0.82) }, ibl: { value: 0 }, low: { value: LIGHT.low }, dusk: { value: 0 } },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: /* glsl */`
      uniform vec3 sun, ground; uniform float ibl, low, dusk; varying vec3 vDir; // dusk: the evening of BLOCKBUSTER, the same in all its shots; 1: seen from far away against the sun
      float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
        return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
      float fbm(vec2 p){ float a = 0.5, s = 0.0; for(int i=0;i<6;i++){ s += a*vn(p); p = p*2.11 + vec2(7.7, 3.3); a *= 0.48; } return s; }
      ${SKY}
      void main(){
        vec3 d = normalize(vDir);
        float up = max(d.y, 0.0), toSun = max(dot(d, sun), 0.0);
        vec3 c = clearSky(up);
        c += vec3(1.0, 0.94, 0.82) * pow(toSun, 7.0) * 0.20 * (1.0 - up * 0.75);
        // low sun: the air near the horizon glows on its side, and stays clear and blue on the other
        float side = dot(normalize(d.xz + 1e-5), normalize(sun.xz)) * 0.5 + 0.5;
        #ifdef MORNING
        c = mix(c, vec3(1.12, 0.84, 0.52), (0.14 + 0.82 * side * side) * exp(-up * 4.6));
        c += vec3(1.0, 0.80, 0.52) * pow(toSun, 9.0) * 0.45;
        #else
        c = mix(c, vec3(1.08, 0.66, 0.29), low * (0.03 + 0.95 * side * side * side * side) * exp(-up * 3.0));
        c += low * vec3(1.0, 0.72, 0.42) * pow(toSun, 9.0) * 0.55;
        #endif
        if (dusk > 0.0) {
          // warm haze round the sun, away from it the softer, paler blue of the same evening; from far away against the sun there is more fire in it
          float fire = smoothstep(0.8, 1.0, dusk) * 0.72, k = min(1.0, dusk / 0.8);
          vec3 e = mix(mix(vec3(0.46, 0.42, 0.50), vec3(0.21, 0.26, 0.42), smoothstep(0.05, 0.8, up)), mix(vec3(0.84, 0.62, 0.50), vec3(1.04, 0.68, 0.40), side * side), exp(-up * mix(4.2, 2.4, side * side)));
          vec3 band = mix(vec3(1.22, 0.55, 0.20), vec3(0.98, 0.40, 0.27), smoothstep(0.0, 0.09, up));
          band = mix(mix(band, vec3(0.58, 0.36, 0.46), smoothstep(0.08, 0.2, up)), vec3(0.20, 0.27, 0.50), smoothstep(0.17, 0.42, up));
          c = mix(c, mix(e, band * (0.42 + 0.42 * side * side), fire), 0.93 * k) + k * vec3(1.0, 0.55, 0.22) * (pow(toSun, 160.0) * 0.30 + pow(toSun, 1500.0) * 0.45);
        }
        if (d.y > 0.0) {
          // Smaller, crisper sculpted cumulus clouds with sharp cauliflower edges, sunlit rims & cool shadowed bases
          vec2 uv = d.xz / (d.y + 0.16);
          float base = fbm(uv * 1.95 + vec2(4.2, -1.8));
          float detail = fbm(uv * 5.2 - vec2(9.1, 3.4));
          float shape = base * 0.76 + detail * 0.24;
          float cloud = smoothstep(0.55, 0.635, shape);
          float wisp = smoothstep(0.64, 0.74, fbm(vec2(uv.x * 1.1, uv.y * 3.4) + 14.0)) * 0.22;
          float cover = clamp(cloud + wisp * (1.0 - cloud), 0.0, 1.0);
          if (dusk > 0.0) cover *= smoothstep(0.018, 0.035, 1.0 - dot(d, vec3(-0.162, 0.859, -0.486))); // seen from the street this one stood behind the top of the tower and looked like smoke
          else cover *= smoothstep(0.016, 0.04, 1.0 - dot(d, vec3(-0.240, 0.390, -0.889))); // and by day this one, beside it and above the falling top
          // Directional self-shadowing: sample toward sun for crisp sunlit side vs cool sky-blue shadow base
          float towardSun = fbm((uv + sun.xz * 0.11) * 1.95 + vec2(4.2, -1.8));
          float sunEdge = clamp(0.52 + (shape - towardSun) * 4.2, 0.0, 1.0);
          float thickness = smoothstep(0.56, 0.74, shape);
          vec3 shadowCol = vec3(0.42, 0.55, 0.74);
          vec3 brightCol = vec3(1.18, 1.16, 1.10) + vec3(0.28, 0.24, 0.16) * pow(toSun, 4.0);
          vec3 lit = mix(shadowCol, brightCol, clamp(sunEdge * 0.78 + (1.0 - thickness) * 0.32, 0.0, 1.0));
          lit = mix(lit, mix(vec3(0.44, 0.37, 0.44), vec3(1.28, 0.88, 0.60), sunEdge), dusk);
          c = mix(c, lit, cover * smoothstep(0.025, 0.15, d.y) * (1.0 - 0.35 * dusk));
        }
        c += mix(vec3(1.0, 0.95, 0.85) * (pow(toSun, 850.0) * 3.2 + smoothstep(0.99960, 0.99974, toSun) * 18.0), vec3(1.0, 0.66, 0.30) * (pow(toSun, 5000.0) * 1.0 + smoothstep(0.99986, 0.99991, toSun) * 6.0), dusk);
        // keep visible sky crisp blue, soften IBL sky slightly & warm ground bounce so shadows stay natural and detailed
        if (ibl > 0.5) {
          float lum = dot(c, vec3(0.25, 0.55, 0.2));
          c = mix(c, vec3(lum * 1.04, lum * 1.03, lum * 1.01), 0.34);
        }
        vec3 gcol = ibl > 0.5 ? vec3(0.45, 0.42, 0.36) : mix(ground, vec3(0.80, 0.58, 0.36), low * side * side * side * 0.8);
        c = mix(c, gcol, smoothstep(0.0, -0.12, d.y));
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 24), material);
  sky.frustumCulled = false;
  sky.renderOrder = -10;
  scene.add(sky);
  const pm = new THREE.PMREMGenerator(renderer), envScene = new THREE.Scene();
  const envSky = sky.clone();
  envSky.material = material.clone();
  envSky.material.uniforms.ibl.value = 1;
  envScene.add(envSky);
  await compileAll(renderer, [envSky], new THREE.PerspectiveCamera(), envScene, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType }));
  const env = pm.fromScene(envScene, 0.02).texture;
  envSky.material.dispose();
  pm.dispose();
  scene.environment = env;
  scene.fog = new THREE.FogExp2(HAZE, 0.00185);
  return sky;
}
