// The pieces a charge throws out: concrete, glass, glowing bits, and leaves that the wave takes off the trees. Each flies on a way that
// follows from its data and the moment (air slows it, it falls, it lies still where it lands), all in the shader; fast ones are drawn long.
import * as THREE from 'three';

const MAX = 7000;
export function createBits({ scene }) {
  const geo = new THREE.InstancedBufferGeometry(), box = new THREE.BoxGeometry(1, 1, 1).toNonIndexed(), p = box.attributes.position;
  // corners cut unevenly: a broken piece, no brick
  for (let i = 0; i < p.count; i++) { const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)], k = Math.sin(x * 12.9 + y * 78.2 + z * 37.7) * 0.5; p.setXYZ(i, x * (1 - 0.34 * Math.abs(k)), y * (0.8 + 0.4 * k), z * (1 - 0.4 * Math.max(0, k))); }
  box.computeVertexNormals();
  geo.setAttribute('position', p); geo.setAttribute('normal', box.attributes.normal);
  const attr = (name) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); geo.setAttribute(name, a); return a; };
  const A = attr('bA'), B = attr('bB'), C = attr('bC'), D = attr('bD'); // place, start | speed, drag | size, seed | kind, shade, landing age, weight (below 0: it is gone at that age)
  geo.instanceCount = 0;
  const now = { value: -1 }, mat = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, envMapIntensity: 0.6 });
  mat.onBeforeCompile = (s) => {
    s.uniforms.uNow = now;
    s.vertexShader = s.vertexShader.replace('#include <common>', /* glsl */`#include <common>
      attribute vec4 bA, bB, bC, bD; uniform float uNow; varying vec2 vKind; varying float vGlint;
      vec3 spin(vec3 v, vec3 a, float w){ return v * cos(w) + cross(a, v) * sin(w) + a * dot(a, v) * (1.0 - cos(w)); }`)
      .replace('#include <beginnormal_vertex>', /* glsl */`
      float age = uNow - bA.w, lies = step(bD.z, age), at = min(age, bD.z), still = bC.w * 6.283;
      vec3 axis = normalize(vec3(sin(bC.w * 91.0), 0.4 + cos(bC.w * 57.0), sin(bC.w * 33.0 + 1.0)));
      float turns = lies > 0.5 ? 0.0 : at * (6.0 + 22.0 * fract(bC.w * 17.0)) + still;
      if (lies > 0.5) axis = vec3(0.0, 1.0, 0.0);
      vec3 objectNormal = spin(normal, axis, lies > 0.5 ? still : turns);
      vKind = vec2(bD.x, bD.y); vGlint = bD.x > 0.5 && bD.x < 1.5 && lies < 0.5 ? pow(max(0.0, sin(turns * 1.3 + bC.w * 40.0)), 12.0) : 0.0;`)
      .replace('#include <begin_vertex>', /* glsl */`
      float g = abs(bD.w), e = exp(-bB.w * at);
      vec3 go = vec3(bB.x * e, (bB.y + g / bB.w) * e - g / bB.w, bB.z * e) * (1.0 - lies);
      vec3 transformed = spin(position * bC.xyz, axis, lies > 0.5 ? still : turns);
      float fast = length(go); if (fast > 1.0) { vec3 w = go / fast; transformed += w * sign(dot(transformed, w)) * fast * (bD.x > 1.5 && bD.x < 2.5 ? 0.034 : 0.0065); }
      if (bD.x > 1.5 && bD.x < 2.5) vKind.y = exp(-age * bD.y);
      if (bD.x > 2.5) { transformed.x += 0.25 * sin(at * 5.0 + still) * (1.0 - e); transformed.z += 0.25 * cos(at * 4.0 + still) * (1.0 - e); }
      transformed += bA.xyz + vec3(bB.x * (1.0 - e) / bB.w, (bB.y + g / bB.w) * (1.0 - e) / bB.w - g / bB.w * at, bB.z * (1.0 - e) / bB.w);
      if (age < 0.0 || (bD.w < 0.0 && age > bD.z)) transformed = vec3(0.0, -900.0, 0.0);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vKind; varying float vGlint;')
      .replace('#include <color_fragment>', /* glsl */`
      if (vKind.x < 0.5) diffuseColor.rgb = vKind.y < 0.0 ? vec3(0.62, 0.30, 0.19) * -vKind.y * 2.0 : vec3(1.0, 0.95, 0.88) * vKind.y;
      else if (vKind.x < 1.5) diffuseColor.rgb = vec3(0.10, 0.17, 0.19);
      else if (vKind.x < 2.5) diffuseColor.rgb = vec3(0.03);
      else diffuseColor.rgb = vec3(0.16, 0.27, 0.05) * vKind.y;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n if (vKind.x > 0.5 && vKind.x < 1.5) roughnessFactor = 0.12;')
      .replace('#include <emissivemap_fragment>', 'if (vKind.x > 1.5 && vKind.x < 2.5) totalEmissiveRadiance += mix(vec3(0.5, 0.05, 0.0), vec3(5.5, 2.0, 0.16), vKind.y); totalEmissiveRadiance += vec3(1.6, 1.7, 1.7) * vGlint;');
  };
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.receiveShadow = true; scene.add(mesh);
  let ranks = [], share = 1;
  const amount = () => { let n = 0; while (n < ranks.length && ranks[n] <= share) n++; geo.instanceCount = n; };
  return {
    load(bits) {
      const list = bits.sort((a, b) => a.rank - b.rank).slice(0, MAX);
      ranks = list.map((b) => b.rank);
      list.forEach((b, i) => {
        // when it lands: the height falls all the time after its top, so halving finds it
        const y = (t) => b.y + (b.vy + b.g / b.drag) * (1 - Math.exp(-b.drag * t)) / b.drag - b.g / b.drag * t - 0.04;
        let lo = 0, hi = 0.25; while (y(hi) > 0 && hi < 60) { lo = hi; hi *= 1.6; }
        for (let k = 0; k < 18; k++) { const m = (lo + hi) / 2; if (y(m) > 0) lo = m; else hi = m; }
        A.array.set([b.x, b.y, b.z, b.t0], i * 4); B.array.set([b.vx, b.vy, b.vz, b.drag], i * 4); C.array.set([b.sx, b.sy, b.sz, b.seed], i * 4);
        D.array.set([b.kind, b.shade, b.life ? Math.min(b.life, hi) : hi, b.life ? -b.g : b.g], i * 4);
      });
      for (const a of [A, B, C, D]) a.needsUpdate = true;
      amount();
    },
    show(t) { now.value = t; mesh.visible = ranks.length > 0 && t > 0; },
    hide() { now.value = -1; },
    setQuality(q) { share = q > 0.75 ? 1 : q > 0.45 ? 0.6 : 0.3; amount(); },
  };
}
