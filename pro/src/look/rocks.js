// The meteor and the bowling ball of the chaos mode (src/sim/rocks.js says where they are at each tick).
import * as THREE from 'three';
import { MAKERS } from './toys.js';

const N = 90; // puffs of the tail
/** fire and smoke behind the meteor: soft round spots, the young ones white hot, the old ones dark */
function tail(scene) {
  const geo = new THREE.BufferGeometry(), at = new Float32Array(N * 3), age = new Float32Array(N);
  geo.setAttribute('position', new THREE.BufferAttribute(at, 3)); geo.setAttribute('age', new THREE.BufferAttribute(age, 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { high: { value: 900 }, big: { value: 1 } },
    vertexShader: 'attribute float age; uniform float high, big; varying float vA; void main(){ vA = age; vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; gl_PointSize = high * projectionMatrix[1][1] * (3.4 + age * 5.0) * big / -p.z; }',
    fragmentShader: `varying float vA; void main(){ vec2 q = gl_PointCoord * 2.0 - 1.0; float d = 1.0 - dot(q, q); if (d <= 0.0 || vA >= 1.0) discard;
      float hot = 1.0 - smoothstep(0.0, 0.55, vA), a = d * (1.0 - vA) * 0.55; vec3 fire = mix(vec3(1.0, 0.28, 0.03), vec3(1.0, 0.85, 0.45), hot * d) * hot * 5.0;
      gl_FragColor = vec4(fire * a + vec3(0.09, 0.08, 0.075) * a * (1.0 - hot), a * (1.0 - hot * 0.75)); }`,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false; points.renderOrder = 6; points.visible = false;
  scene.add(points);
  return { points, at, age, geo, mat };
}

export function createRocks(scene, renderer) {
  let shown = [], toys = [], trail = null;
  function clear() {
    for (const { group } of toys) { group.removeFromParent(); group.traverse((m) => { m.geometry?.dispose(); m.material?.dispose(); m.dispose?.(); }); }
    toys = [];
    for (const o of shown) { o.mesh.removeFromParent(); o.mesh.traverse((m) => { m.geometry?.dispose(); m.material?.dispose(); }); }
    shown = [];
    if (trail) trail.points.visible = false;
  }
  function meteor(radius) {
    const geo = new THREE.IcosahedronGeometry(radius, 5), p = geo.attributes.position, v = new THREE.Vector3(), glow = new Float32Array(p.count * 3), hot = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const n = Math.sin(v.x * 1.7 + 2) * Math.sin(v.y * 1.9 + 1) * Math.sin(v.z * 1.6) + 0.5 * Math.sin(v.x * 4.1) * Math.sin(v.y * 3.7 + 2) * Math.sin(v.z * 4.3 + 1);
      hot.setRGB(1, 0.32, 0.05).multiplyScalar(Math.max(0, 0.1 - Math.abs(n)) * 45);
      glow.set([hot.r + 0.10, hot.g + 0.07, hot.b + 0.06], i * 3);
      v.multiplyScalar(1 + n * 0.22); p.setXYZ(i, v.x, v.y, v.z);
    }
    geo.computeVertexNormals(); geo.setAttribute('color', new THREE.BufferAttribute(glow, 3));
    return new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }));
  }
  function ball(radius) {
    const g = new THREE.Group(), skin = new THREE.MeshPhysicalMaterial({ color: '#7a0f2b', roughness: 0.16, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.05 });
    g.add(new THREE.Mesh(new THREE.SphereGeometry(radius, 64, 40), skin));
    for (const [x, y] of [[-0.22, 0.2], [0.22, 0.2], [0, -0.22]]) { // the three holes
      const z = Math.sqrt(1 - x * x - y * y), hole = new THREE.Mesh(new THREE.CircleGeometry(radius * 0.11, 24), new THREE.MeshStandardMaterial({ color: '#0b0506', roughness: 1 }));
      hole.position.set(x, y, z).multiplyScalar(radius * 1.003); hole.lookAt(hole.position.clone().multiplyScalar(2)); g.add(hole);
    }
    g.traverse((m) => { m.castShadow = m.receiveShadow = true; });
    return g;
  }
  return {
    setRun(run, high) {
      clear();
      for (const r of run?.rocks ?? []) {
        if (MAKERS[r.kind]) { const o = MAKERS[r.kind](r, high, renderer); scene.add(o.group); toys.push({ r, ...o }); continue; }
        const mesh = r.kind === 'ball' ? ball(r.radius) : meteor(r.radius);
        scene.add(mesh); shown.push({ r, mesh });
        if (r.kind === 'meteor') trail ??= tail(scene);
      }
      this.pose(0);
    },
    get any() { return shown.length > 0; },
    pose(tick) {
      for (const { r, pose } of toys) pose((tick - r.start) / 60);
      for (const { r, mesh } of shown) {
        const at = (t) => { const k = Math.max(0, Math.floor(t)), u = Math.max(0, t) - k, end = r.gone && k + 1 >= r.gone ? k : k + 1; return [0, 1, 2].map((i) => r.track[k * 3 + i] * (1 - u) + (r.track[end * 3 + i] ?? 0) * u); }, p = at(tick);
        const there = r.kind === 'ball' ? true : tick > 1 && !(r.gone && tick >= r.gone);
        mesh.visible = there; mesh.position.set(...p);
        if (r.kind === 'ball') mesh.rotation.x = (p[2] - r.from[2]) / r.radius; else mesh.rotation.set(tick * 0.05, tick * 0.03, 0);
        if (r.kind !== 'meteor') continue;
        for (let i = 0; i < N; i++) { // one puff every third of a tick along the way it came
          const back = i * 0.42, t = tick - back, age = i / N, q = at(Math.min(t, r.gone ? r.gone - 1 : t));
          trail.at.set([q[0] + Math.sin(i * 12.9) * age * 2.6, q[1] + Math.cos(i * 7.7) * age * 2.6 + age * 1.5, q[2] + Math.sin(i * 5.3) * age * 2.6], i * 3);
          trail.age[i] = t < 32 || (r.gone && t > r.gone) ? 1 : age;
        }
        trail.geo.attributes.position.needsUpdate = trail.geo.attributes.age.needsUpdate = true;
        trail.mat.uniforms.big.value = r.big; trail.mat.uniforms.high.value = renderer.domElement.height / 2;
        trail.points.visible = tick > 1 && !(r.gone && tick > r.gone + 40);
      }
    },
    dispose() { clear(); trail?.geo.dispose(); trail?.mat.dispose(); },
  };
}
