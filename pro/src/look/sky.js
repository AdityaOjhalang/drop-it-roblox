// A clear bright day sky painted by a shader. It also lights the scene: it is captured once into the environment map.
import * as THREE from 'three';

export const SUN_DIR = new THREE.Vector3(0.3, 0.68, 0.67).normalize();

export function createSky(renderer, scene) {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { sun: { value: SUN_DIR }, ground: { value: new THREE.Color('#74726c') }, ibl: { value: 0 } },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: /* glsl */`
      uniform vec3 sun, ground; uniform float ibl; varying vec3 vDir;
      float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
        return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
      float fbm(vec2 p){ float a = 0.5, s = 0.0; for(int i=0;i<5;i++){ s += a*vn(p); p = p*2.13 + 7.7; a *= 0.5; } return s; }
      void main(){
        vec3 d = normalize(vDir);
        float up = max(d.y, 0.0), toSun = max(dot(d, sun), 0.0);
        vec3 zenith = vec3(0.015, 0.10, 0.46), mid = vec3(0.10, 0.31, 0.76), haze = vec3(0.56, 0.70, 0.90);
        vec3 c = mix(mid, zenith, smoothstep(0.08, 0.55, up));
        c = mix(haze, c, smoothstep(0.0, 0.17, up));
        c += vec3(1.0, 0.95, 0.85) * pow(toSun, 8.0) * 0.18 * (1.0 - up);
        if (d.y > 0.0) {
          vec2 uv = d.xz / (d.y + 0.12);
          float n = fbm(uv * 0.9 + vec2(3.0, 1.0));
          float wisps = fbm(vec2(uv.x * 0.5, uv.y * 2.2) + 20.0);
          float cloud = smoothstep(0.56, 0.78, n) * 0.95 + smoothstep(0.62, 0.9, wisps) * 0.3;
          float thick = smoothstep(0.58, 0.9, n);
          float facing = clamp(0.5 + (n - fbm((uv - sun.xz * 0.14) * 0.9 + vec2(3.0, 1.0))) * -3.0, 0.0, 1.0);
          vec3 lit = mix(vec3(0.55, 0.64, 0.80), vec3(1.15, 1.14, 1.12), 1.0 - thick * 0.7);
          lit = mix(lit * 0.8, lit * 1.15, facing) + vec3(1.0, 0.92, 0.8) * pow(toSun, 4.0) * 0.3;
          c = mix(c, lit, clamp(cloud, 0.0, 1.0) * smoothstep(0.015, 0.16, d.y));
        }
        c += vec3(1.0, 0.95, 0.86) * (pow(toSun, 900.0) * 3.0 + smoothstep(0.99962, 0.99975, toSun) * 18.0);
        // keep visible sky crisp blue, but soften sky chroma and warm ground bounce in the env map so shadows stay natural
        if (ibl > 0.5) {
          float lum = dot(c, vec3(0.25, 0.55, 0.2));
          c = mix(c, vec3(lum * 1.05, lum * 1.03, lum), 0.38);
        }
        vec3 gcol = ibl > 0.5 ? vec3(0.42, 0.39, 0.34) : ground;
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
  scene.fog = new THREE.FogExp2(new THREE.Color(0.58, 0.69, 0.86), 0.0022);
  return sky;
}
