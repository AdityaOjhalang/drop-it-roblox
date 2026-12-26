// A clear bright day sky painted by a shader. It also lights the scene: it is captured once into the environment map.
import * as THREE from 'three';

export const SUN_DIR = new THREE.Vector3(0.46, 0.56, 0.69).normalize();

/** The colours of the clear sky, the same over the levels and over the city of the menu: deep but never clipped
 * overhead, paler all the way down to a milky horizon. HAZE is the colour of the air: horizon and fog. */
export const HAZE = new THREE.Color(0.58, 0.75, 0.92);
export const SKY = /* glsl */`
      const vec3 ZENITH = vec3(0.040, 0.150, 0.50), MID = vec3(0.085, 0.285, 0.75), HAZE = vec3(0.58, 0.75, 0.92);
      vec3 clearSky(float up){ return mix(mix(MID, ZENITH, smoothstep(0.12, 0.85, up)), HAZE, exp(-up * 14.0)); }`;

export function createSky(renderer, scene) {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { sun: { value: SUN_DIR }, ground: { value: HAZE.clone().multiplyScalar(0.82) }, ibl: { value: 0 } },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: /* glsl */`
      uniform vec3 sun, ground; uniform float ibl; varying vec3 vDir;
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
        if (d.y > 0.0) {
          // Smaller, crisper sculpted cumulus clouds with sharp cauliflower edges, sunlit rims & cool shadowed bases
          vec2 uv = d.xz / (d.y + 0.16);
          float base = fbm(uv * 1.95 + vec2(4.2, -1.8));
          float detail = fbm(uv * 5.2 - vec2(9.1, 3.4));
          float shape = base * 0.76 + detail * 0.24;
          float cloud = smoothstep(0.55, 0.635, shape);
          float wisp = smoothstep(0.64, 0.74, fbm(vec2(uv.x * 1.1, uv.y * 3.4) + 14.0)) * 0.22;
          float cover = clamp(cloud + wisp * (1.0 - cloud), 0.0, 1.0);
          // Directional self-shadowing: sample toward sun for crisp sunlit side vs cool sky-blue shadow base
          float towardSun = fbm((uv + sun.xz * 0.11) * 1.95 + vec2(4.2, -1.8));
          float sunEdge = clamp(0.52 + (shape - towardSun) * 4.2, 0.0, 1.0);
          float thickness = smoothstep(0.56, 0.74, shape);
          vec3 shadowCol = vec3(0.42, 0.55, 0.74);
          vec3 brightCol = vec3(1.18, 1.16, 1.10) + vec3(0.28, 0.24, 0.16) * pow(toSun, 4.0);
          vec3 lit = mix(shadowCol, brightCol, clamp(sunEdge * 0.78 + (1.0 - thickness) * 0.32, 0.0, 1.0));
          c = mix(c, lit, cover * smoothstep(0.025, 0.15, d.y));
        }
        c += vec3(1.0, 0.95, 0.85) * (pow(toSun, 850.0) * 3.2 + smoothstep(0.99960, 0.99974, toSun) * 18.0);
        // keep visible sky crisp blue, soften IBL sky slightly & warm ground bounce so shadows stay natural and detailed
        if (ibl > 0.5) {
          float lum = dot(c, vec3(0.25, 0.55, 0.2));
          c = mix(c, vec3(lum * 1.04, lum * 1.03, lum * 1.01), 0.34);
        }
        vec3 gcol = ibl > 0.5 ? vec3(0.45, 0.42, 0.36) : ground;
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
  const env = pm.fromScene(envScene, 0.02).texture;
  envSky.material.dispose();
  pm.dispose();
  scene.environment = env;
  scene.fog = new THREE.FogExp2(HAZE, 0.00185);
  return sky;
}
