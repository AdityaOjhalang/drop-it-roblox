// Early morning over the harbour: a sky with a low sun on the left. Painted by a shader, and used once to light the city.
import * as THREE from 'three';

export const LOW_SUN = new THREE.Vector3(-0.78, 0.3, 0.42).normalize();
export const HAZE = new THREE.Color(0.78, 0.73, 0.72);

export const HASH = /* glsl */`
  float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
    return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
  float fbm(vec2 p){ float a = 0.5, s = 0.0; for(int i=0;i<5;i++){ s += a*vn(p); p = p*2.07 + 5.3; a *= 0.5; } return s; }`;

export function dawnSky() {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { sun: { value: LOW_SUN }, time: { value: 0 }, ibl: { value: 0 } },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: /* glsl */`
      uniform vec3 sun; uniform float time, ibl; varying vec3 vDir; ${HASH}
      void main(){
        vec3 d = normalize(vDir);
        float up = max(d.y, 0.0), toSun = max(dot(d, sun), 0.0);
        vec2 flat2 = normalize(d.xz + 1e-5), sun2 = normalize(sun.xz);
        float side = dot(flat2, sun2) * 0.5 + 0.5;               // 1 towards the sun, 0 away from it
        vec3 zenith = vec3(0.05, 0.17, 0.46), mid = mix(vec3(0.17, 0.36, 0.68), vec3(0.40, 0.50, 0.66), side);
        vec3 low = mix(vec3(0.62, 0.60, 0.70), vec3(1.25, 0.76, 0.40), side * side);
        vec3 c = mix(mid, zenith, smoothstep(0.16, 0.75, up));
        c = mix(low, c, smoothstep(0.0, 0.30, up));
        c += vec3(1.3, 0.78, 0.36) * pow(toSun, 6.0) * 0.55;
        // long thin clouds, lit from below by the low sun
        if (d.y > 0.0) {
          vec2 uv = d.xz / (d.y + 0.16) + vec2(time * 0.004, 0.0);
          float a = fbm(vec2(uv.x * 0.55 + 4.0, uv.y * 1.5 + 2.0)), b = fbm(uv * 2.3 + 9.0);
          float cloud = smoothstep(0.50, 0.78, a * 0.78 + b * 0.24);
          float ahead = fbm(vec2((uv.x - sun.x * 0.22) * 0.55 + 4.0, (uv.y - sun.z * 0.22) * 1.5 + 2.0));
          float lit = clamp(0.55 + (a - ahead) * 5.0, 0.0, 1.0);
          vec3 shade = mix(vec3(0.42, 0.42, 0.56), vec3(0.66, 0.52, 0.52), side);
          vec3 glow = mix(vec3(1.05, 0.86, 0.80), vec3(1.75, 1.10, 0.62), side);
          c = mix(c, mix(shade, glow, lit), cloud * smoothstep(0.02, 0.14, d.y) * 0.85);
        }
        c += vec3(1.0, 0.80, 0.52) * (pow(toSun, 700.0) * 4.0 + smoothstep(0.9992, 0.9995, toSun) * 26.0) * (1.0 - ibl);
        if (ibl > 0.5) c = mix(c, vec3(dot(c, vec3(0.25, 0.55, 0.2))), 0.18);
        c = mix(c, ibl > 0.5 ? vec3(0.34, 0.31, 0.28) : vec3(0.78, 0.73, 0.72), smoothstep(0.0, -0.08, d.y));
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 28), material);
  sky.frustumCulled = false;
  sky.renderOrder = -10;
  return sky;
}

/** the light of the sky as an environment map; belongs to this renderer */
export function skyLight(renderer, sky) {
  const pm = new THREE.PMREMGenerator(renderer), scene = new THREE.Scene(), copy = sky.clone();
  copy.material = sky.material.clone();
  copy.material.uniforms.ibl.value = 1;
  scene.add(copy);
  const target = pm.fromScene(scene, 0.02);
  copy.material.dispose();
  pm.dispose();
  return target;
}
