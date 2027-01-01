// What moves in the city: water, crane, gulls, cars, a harbour boat, dust in the sun, warning lights. And the scaffolding
// round a contract that is not open yet.
import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { bar, box, merge, seeded } from '../look/geo.js';
import { HASH, LOW_SUN } from './dawn.js';
import { QUAY, carGeometry, carMaterial } from './town.js';

/** harbour water: it mirrors the city when `mirror` is on, otherwise only the colours of the sky */
export function createWater(mirror) {
  const shader = {
    name: 'harbour-water',
    uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, time: { value: 0 }, sun: { value: LOW_SUN }, mirror: { value: mirror ? 1 : 0 } },
    vertexShader: 'uniform mat4 textureMatrix; varying vec4 vUvM; varying vec3 vW; void main(){ vUvM = textureMatrix * vec4(position, 1.0); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: /* glsl */`
      uniform sampler2D tDiffuse; uniform float time, mirror; uniform vec3 sun; varying vec4 vUvM; varying vec3 vW; ${HASH}
      vec2 slope(vec2 p, float e){ return vec2(vn(p + vec2(e, 0.0)) - vn(p - vec2(e, 0.0)), vn(p + vec2(0.0, e)) - vn(p - vec2(0.0, e))) / (2.0 * e); }
      void main(){
        vec3 toEye = cameraPosition - vW; float dist = length(toEye); vec3 v = toEye / dist;
        vec2 p = vW.xz;
        float calm = 1.0 / (1.0 + dist * 0.006);
        vec2 s = slope(p * vec2(0.10, 0.22) + vec2(time * 0.10, time * 0.16), 0.5) * 0.55
               + slope(p * vec2(0.34, 0.70) + vec2(-time * 0.22, time * 0.30), 0.4) * 0.42 * calm
               + slope(p * vec2(1.2, 2.1) + vec2(time * 0.5, -time * 0.42), 0.35) * 0.24 * calm * calm;
        vec3 n = normalize(vec3(-s.x * 0.16, 1.0, -s.y * 0.16));
        float fres = 0.03 + 0.97 * pow(1.0 - max(dot(n, v), 0.0), 5.0);
        vec3 r = reflect(-v, n); r.y = abs(r.y);
        float side = dot(normalize(r.xz), normalize(sun.xz)) * 0.5 + 0.5;
        vec3 sky = mix(mix(vec3(0.42, 0.63, 0.94), vec3(0.78, 0.86, 0.96), side * side), vec3(0.05, 0.27, 0.80), smoothstep(0.02, 0.5, r.y));
        vec3 m = sky;
        if (mirror > 0.5) { vec2 uv = vUvM.xy / vUvM.w; uv += vec2(s.x * 0.022, abs(s.y) * 0.05); m = texture2D(tDiffuse, clamp(uv, 0.001, 0.999)).rgb; }
        vec3 deep = mix(vec3(0.006, 0.060, 0.095), vec3(0.025, 0.14, 0.18), clamp(0.5 + s.x * 0.6 + s.y * 0.5, 0.0, 1.0));
        vec3 c = mix(deep, m, clamp(fres * 1.15 + 0.05, 0.0, 1.0));
        float glint = pow(max(dot(normalize(v + sun), n), 0.0), 420.0);
        c += vec3(1.0, 0.92, 0.76) * glint * 7.0;
        c = mix(c, vec3(0.50, 0.68, 0.93), 1.0 - exp(-dist * dist * 0.0000008));
        gl_FragColor = vec4(c, 1.0);
      }`,
  };
  const geo = new THREE.PlaneGeometry(1600, 700);
  const water = mirror ? new Reflector(geo, { shader, textureWidth: 960, textureHeight: 540, clipBias: 0.02, multisample: 0 }) : new THREE.Mesh(geo, new THREE.ShaderMaterial(shader));
  if (!mirror) water.material.uniforms.textureMatrix.value = new THREE.Matrix4();
  const mirrored = water.onBeforeRender; let turn = 0; // the mirror draws the whole town once more: every second picture is enough for waves
  if (mirror) water.onBeforeRender = (...a) => { if (turn++ % 2 && !water.userData.empty) return; water.userData.empty = false; mirrored.apply(water, a); };
  water.rotation.x = -Math.PI / 2;
  water.position.set(60, -1.3, QUAY + 0.2 + 350);
  water.userData.tick = (t) => { water.material.uniforms.time.value = t; };
  return water;
}

const beam = (a, b, r, m, t) => bar(a, b, r, m, t ? { t } : undefined);
/** a square lattice mast or jib from a to b; axis 'y' or 'x' */
function lattice(out, axis, from, to, w, step, r, m) {
  const at = (u, s, v) => (axis === 'y' ? [s * w, u, v * w] : [u, s * w, v * w]);
  for (const s of [-1, 1]) for (const v of [-1, 1]) out.push(beam(at(from, s, v), at(to, s, v), r, m));
  for (let u = from, k = 0; u < to - 0.1; u += step, k++) {
    const e = Math.min(to, u + step), f = k % 2 ? 1 : -1;
    for (const s of [-1, 1]) { out.push(beam(at(u, s, -f), at(e, s, f), r * 0.55, m), beam(at(u, -f, s), at(e, f, s), r * 0.55, m), beam(at(e, s, -1), at(e, s, 1), r * 0.5, m), beam(at(e, -1, s), at(e, 1, s), r * 0.5, m)); }
  }
}
const meshes = (parts, M, cast = false) => {
  const g = new THREE.Group(), by = new Map();
  for (const p of parts) (by.get(p.m) ?? by.set(p.m, []).get(p.m)).push(p);
  for (const [m, list] of by) { const o = new THREE.Mesh(merge(list, undefined, true), M[m]); o.castShadow = cast; o.receiveShadow = true; g.add(o); }
  return g;
};

/** a tower crane at x, z: the top turns slowly, the load hangs and swings */
export function createCrane(M, x, z, height, reach) {
  const mast = [], top = [], load = [];
  lattice(mast, 'y', 0, height, 0.9, 2.2, 0.11, 'yellow');
  mast.push(box(-3, 0, -3, 3, 0.9, 3, 'paving'));
  lattice(top, 'x', 2, reach, 0.62, 2.4, 0.085, 'yellow');
  lattice(top, 'x', -15, -1.5, 0.62, 2.4, 0.085, 'yellow');
  lattice(top, 'y', 0.6, 8.4, 0.55, 2.0, 0.09, 'yellow');
  top.push(box(-15.5, -2.6, -1.3, -11.5, 0.8, 1.3, 'paving', { t: 0x9a958c }), box(1.0, -1.3, 0.9, 3.0, 1.1, 2.6, 'yellow'), box(1.4, -0.5, 0.84, 3.06, 0.8, 2.66, 'dark'), box(-1.4, -0.7, -1.4, 1.4, 0.6, 1.4, 'steel'));
  for (const v of [-0.4, 0.4]) top.push(beam([0, 8.4, v], [reach * 0.72, 0.7, v], 0.045, 'dark'), beam([0, 8.4, v], [-13, 0.7, v], 0.045, 'dark'));
  const hang = reach * 0.62, drop = height * 0.42;
  load.push(box(-0.9, 0.0, -0.6, 0.9, 0.35, 0.6, 'steel'), beam([-0.25, 0, 0], [-0.25, -drop, 0], 0.03, 'dark'), beam([0.25, 0, 0], [0.25, -drop, 0], 0.03, 'dark'), box(-0.4, -drop - 0.8, -0.3, 0.4, -drop, 0.3, 'yellow'));
  for (let i = 0; i < 6; i++) load.push(beam([-3, -drop - 3.4 + (i % 2) * 0.3, -0.5 + i * 0.2], [3, -drop - 3.4 + (i % 2) * 0.3, -0.5 + i * 0.2], 0.12, 'galv'));
  for (const s of [-2, 2]) load.push(beam([0, -drop - 0.8, 0], [s, -drop - 3.1, 0], 0.03, 'dark'));
  const out = new THREE.Group(), turn = new THREE.Group(), swing = new THREE.Group();
  out.add(meshes(mast, M, true), turn);
  turn.position.y = height + 0.7;
  turn.add(meshes(top, M), swing);
  swing.position.set(hang, -0.9, 0);
  swing.add(meshes(load, M));
  out.position.set(x, 0, z);
  out.userData.tick = (t) => {
    turn.rotation.y = 2.5 + Math.sin(t * 0.06) * 0.85;
    swing.position.x = hang + Math.sin(t * 0.09 + 1) * reach * 0.16;
    swing.rotation.set(Math.sin(t * 0.8) * 0.018, 0, Math.sin(t * 0.62 + 1) * 0.024);
  };
  out.userData.lamp = [0, 9.2, 0];
  out.userData.turn = turn;
  return out;
}

/** red lights on the highest points: they breathe, one after the other */
export function createLamps(points) {
  const mat = new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }), mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), mat, points.length);
  const m = new THREE.Matrix4(), c = new THREE.Color(), p = new THREE.Vector3();
  mesh.frustumCulled = false;
  mesh.userData.tick = (t, camera) => {
    points.forEach(({ at, follow }, i) => {
      p.set(...at);
      if (follow) follow.localToWorld(p);
      const on = Math.max(0, Math.sin(t * 1.9 - i * 1.3)) ** 6, far = Math.max(0.28, camera.position.distanceTo(p) * 0.0021);
      mesh.setMatrixAt(i, m.makeScale(far, far, far).setPosition(p));
      mesh.setColorAt(i, c.setRGB(0.5 + on * 26, 0.03 + on * 1.4, 0.02 + on * 0.8));
    });
    mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true;
  };
  return mesh;
}

export function createGulls(n) {
  const wing = new THREE.BufferGeometry();
  wing.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.26, 0, 0, -0.2, 0.62, 0.1, 0.1, 0.62, 0.1, -0.2, 1.35, 0, -0.22], 3));
  wing.setIndex([0, 2, 1, 1, 2, 3, 2, 4, 3]);
  wing.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ color: '#f1efe9', side: THREE.DoubleSide, roughness: 0.8, emissive: '#6b6258', emissiveIntensity: 0.35 });
  const wings = new THREE.InstancedMesh(wing, mat, n * 2), body = new THREE.SphereGeometry(0.16, 6, 5);
  body.scale(1, 0.9, 3.1);
  const bodies = new THREE.InstancedMesh(body, mat, n), out = new THREE.Group(), r = seeded(12);
  const birds = Array.from({ length: n }, (_, i) => ({ cx: r(90, -50), cz: r(70, 10), y: r(34, 9), rad: r(26, 9), sp: r(0.3, 0.17) * (i % 2 ? 1 : -1), ph: r(6.28), beat: r(7.5, 5.5) }));
  const base = new THREE.Matrix4(), side = new THREE.Matrix4(), flip = new THREE.Matrix4().makeScale(-1, 1, 1), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1.15, 1.15, 1.15), p = new THREE.Vector3();
  wings.frustumCulled = bodies.frustumCulled = false;
  out.add(wings, bodies);
  out.userData.tick = (t) => {
    birds.forEach((b, i) => {
      const a = b.ph + t * b.sp, glide = Math.sin(t * 0.7 + b.ph * 3) > 0.1, flap = glide ? 0.12 : Math.sin(t * b.beat + b.ph) * 0.62;
      p.set(b.cx + Math.cos(a) * b.rad * 1.5, b.y + Math.sin(a * 2 + b.ph) * 2.2, b.cz + Math.sin(a) * b.rad);
      const dx = -Math.sin(a) * 1.5 * Math.sign(b.sp), dz = Math.cos(a) * Math.sign(b.sp);
      base.compose(p, q.setFromEuler(e.set(0, Math.atan2(dx, dz), -0.35 * Math.sign(b.sp), 'YXZ')), one);
      bodies.setMatrixAt(i, base);
      wings.setMatrixAt(i * 2, side.makeRotationZ(flap).premultiply(base));
      wings.setMatrixAt(i * 2 + 1, side.makeRotationZ(-flap).multiply(flip).premultiply(base));
    });
    wings.instanceMatrix.needsUpdate = bodies.instanceMatrix.needsUpdate = true;
  };
  return out;
}

export function createTraffic(n) {
  const r = seeded(44), mesh = new THREE.InstancedMesh(carGeometry(), carMaterial(), n), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3();
  const list = Array.from({ length: n }, (_, i) => ({ x: r(760, 0), v: r(12, 8), dir: i % 2 ? 1 : -1 }));
  list.forEach((_, i) => mesh.setColorAt(i, new THREE.Color(['#d8d4cb', '#7a1f1a', '#26323e', '#8d9296', '#d6a63a'][i % 5])));
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  mesh.userData.tick = (t) => {
    list.forEach((c, i) => {
      const x = (((c.x + c.dir * c.v * t) % 760) + 760) % 760 - 200;
      mesh.setMatrixAt(i, m.compose(p.set(x, 0, c.dir > 0 ? 28.2 : 24.4), q.setFromAxisAngle(up, c.dir > 0 ? 0 : Math.PI), one));
    });
    mesh.instanceMatrix.needsUpdate = true;
  };
  return mesh;
}

/** a small harbour ferry with its wake */
export function createBoat(M) {
  const shape = new THREE.Shape([[-9, -2.3], [6, -2.3], [10.5, 0], [6, 2.3], [-9, 2.3]].map((v) => new THREE.Vector2(...v)));
  const hull = new THREE.ExtrudeGeometry(shape, { depth: 2.2, bevelEnabled: false });
  hull.rotateX(-Math.PI / 2);
  const out = new THREE.Group(), low = new THREE.Mesh(hull, new THREE.MeshStandardMaterial({ color: '#8e2f22', roughness: 0.5 }));
  low.position.y = -1.9;
  const white = { t: 0xf2ece0 }, red = { t: 0xc63d22 };
  const deck = meshes([
    box(-8.7, 0.25, -2.1, 6, 0.5, 2.1, 'wood'), box(-5.5, 0.5, -1.7, 3.2, 2.7, 1.7, 'paintflat', white), box(-5.55, 1.3, -1.74, 3.25, 2.2, 1.74, 'dark'), box(-5.9, 2.7, -2.0, 3.6, 2.85, 2.0, 'paintflat', white),
    box(0.2, 2.85, -1.2, 2.8, 4.7, 1.2, 'paintflat', white), box(0.15, 3.6, -1.24, 2.86, 4.4, 1.24, 'dark'), box(-0.1, 4.7, -1.4, 3.1, 4.85, 1.4, 'paintflat', red),
    bar([-3.4, 2.8, 0], [-3.7, 5.2, 0], 0.42, 'paintflat', red), bar([1.4, 4.8, 0], [1.4, 7.4, 0], 0.05, 'dark'),
    ...[-8.4, -6.8, 4.2, 5.8].map((x) => bar([x, 0.5, 2.0], [x, 1.4, 2.0], 0.04, 'galv')), bar([-8.4, 1.4, 2.0], [-6.8, 1.4, 2.0], 0.04, 'galv'),
  ], M);
  const c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const g = c.getContext('2d'), r = seeded(3);
  for (let i = 0; i < 900; i++) {
    const x = r(256), w = 6 + (256 - x) * 0.1, edge = r() < 0.7 ? (r() < 0.5 ? -1 : 1) * w * (0.75 + r(0.2)) : r(w, -w);
    g.fillStyle = `rgba(255,250,240,${(x / 256) * r(0.5, 0.1)})`;
    g.beginPath(); g.ellipse(x, 32 + edge * 0.9, r(7, 2), r(1.6, 0.6), 0, 0, 7); g.fill();
  }
  const foam = new THREE.Mesh(new THREE.PlaneGeometry(46, 13), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, color: '#fff1de' }));
  foam.rotation.x = -Math.PI / 2;
  foam.position.set(-20, -1.22, 0);
  out.add(low, deck, foam);
  out.userData.tick = (t) => { const x = ((t * 3.4 + 150) % 460) - 200; out.position.set(x, 0.1 + Math.sin(t * 0.9) * 0.07, 82); low.rotation.x = deck.rotation.x = Math.sin(t * 0.7) * 0.014; };
  return out;
}

/** dust that floats in the low sun near the camera */
export function createDust(n) {
  const r = seeded(8), at = new Float32Array(n * 3);
  for (let i = 0; i < n * 3; i++) at[i] = r();
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(at, 3));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { time: { value: 0 }, eye: { value: new THREE.Vector3() }, sun: { value: LOW_SUN } },
    vertexShader: /* glsl */`uniform float time; uniform vec3 eye, sun; varying float vA;
      void main(){
        vec3 b = vec3(70.0, 34.0, 70.0), p = position * b + vec3(time * 0.5, sin(time * 0.21 + position.x * 40.0) * 1.4 + time * 0.12, time * 0.2);
        p = mod(p - eye + b * 0.5, b) - b * 0.5 + eye;
        vec4 v = viewMatrix * vec4(p, 1.0);
        float d = -v.z, blink = sin(time * 0.6 + position.y * 60.0);
        vA = smoothstep(3.0, 9.0, d) * (1.0 - smoothstep(22.0, 35.0, d)) * (0.35 + 0.65 * blink * blink);
        vA *= 0.35 + 1.1 * pow(max(dot(normalize(p - eye), sun) * 0.5 + 0.5, 0.0), 2.0);
        gl_PointSize = (1.0 + position.z) * 46.0 / max(d, 1.0);
        gl_Position = projectionMatrix * v;
      }`,
    fragmentShader: 'varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vec3(1.0, 0.80, 0.52) * smoothstep(0.5, 0.0, d) * vA * 0.55, 1.0); }',
  });
  const p = new THREE.Points(g, m);
  p.frustumCulled = false;
  p.userData.tick = (t, camera) => { m.uniforms.time.value = t; m.uniforms.eye.value.copy(camera.position); };
  return p;
}

/** tubes, boards and sheeting round a building that is still closed. size: { w, d, h } */
export function createScaffold(M, { w, d, h }) {
  const parts = [], off = 1.9, X = w / 2 + off, Z = d / 2 + off, step = h > 60 ? 4 : 2.1, bay = 2.6, H = h + 2.2;
  const faces = [[-X, Z, X, Z], [X, Z, X, -Z], [X, -Z, -X, -Z], [-X, -Z, -X, Z]];
  for (const [ax, az, bx, bz] of faces) {
    const len = Math.hypot(bx - ax, bz - az), n = Math.round(len / bay), ux = (bx - ax) / len, uz = (bz - az) / len, nx = -uz, nz = ux; // n points outwards
    for (let i = 0; i <= n; i++) {
      const t = (i / n) * len, x = ax + ux * t, z = az + uz * t;
      parts.push(beam([x, 0.1, z], [x, H, z], 0.045, 'galv'), beam([x - nx * 1.1, 0.1, z - nz * 1.1], [x - nx * 1.1, H, z - nz * 1.1], 0.045, 'galv'));
    }
    for (let y = step, k = 0; y < H; y += step, k++) {
      const cx = (ax + bx) / 2, cz = (az + bz) / 2, ry = Math.atan2(-uz, ux);
      parts.push({ k: 'box', c: [cx - nx * 0.55, y, cz - nz * 0.55], s: [len, 0.07, 1.05], ry, m: 'wood', t: 0xd8b98a });
      for (const v of [0.55, 1.05]) parts.push(beam([ax, y + v, az], [bx, y + v, bz], 0.035, 'galv'));
      const i = (k * 3) % n, t0 = (i / n) * len, t1 = ((i + 1) / n) * len;
      parts.push(beam([ax + ux * t0, y - step + 0.1, az + uz * t0], [ax + ux * t1, y, az + uz * t1], 0.03, 'galv'));
    }
  }
  const out = meshes(parts, M);
  // the sheeting: laced panels that belly in the wind; some are missing, more towards the top, so the building is still seen
  const pos = [], uv = [], nor = [], idx = [], r = seeded(Math.round(w * 7 + h)), pw = 5.2, ph = step * 3;
  for (const [ax, az, bx, bz] of faces) {
    const len = Math.hypot(bx - ax, bz - az), cols = Math.round(len / pw), rows = Math.max(2, Math.round((H - 3) / ph)), ux = (bx - ax) / len, uz = (bz - az) / len, nx = -uz, nz = ux;
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      if (r() < (h > 60 ? (j > rows * 0.36 ? 0.95 : 0.12) : j > rows * 0.6 ? 0.6 : 0.14)) continue; // a tower is closed at its foot only
      const t0 = (i / cols) * len + 0.05, t1 = ((i + 1) / cols) * len - 0.05, y0 = 2.6 + (j / rows) * (H - 3), y1 = 2.6 + ((j + 1) / rows) * (H - 3) - 0.06, k = pos.length / 3;
      for (const [t, y, u, v] of [[t0, y0, 0, 0], [t1, y0, 1, 0], [t1, y1, 1, 1], [t0, y1, 0, 1]]) { pos.push(ax + ux * t + nx * 0.12, y, az + uz * t + nz * 0.12); uv.push(u, v); nor.push(nx, 0, nz); }
      idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  const mat = new THREE.MeshStandardMaterial({ color: '#6f8d82', roughness: 0.92, side: THREE.DoubleSide, transparent: true, opacity: 0.56 });
  mat.userData.time = { value: 0 };
  mat.onBeforeCompile = (s) => {
    s.uniforms.time = mat.userData.time;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vP; varying vec3 vO;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vP = uv; vO = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform float time; varying vec2 vP; varying vec3 vO; ${HASH}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 e = min(vP, 1.0 - vP); float hem = 1.0 - smoothstep(0.012, 0.03, min(e.x, e.y * 0.8));
        diffuseColor.rgb *= 0.88 + 0.16 * fbm(vP * vec2(9.0, 3.0) + vO.xz);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.66, 0.74, 0.69), hem * 0.6); diffuseColor.a = mix(diffuseColor.a, 0.9, hem);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec2 b = vec2(cos(vP.x * 3.1416), cos(vP.y * 3.1416)) * 0.16;
          b += vec2(sin(vP.x * 11.0 + vP.y * 5.0 + time * 1.3 + vO.y), sin(vP.y * 9.0 - time * 1.1 + vO.x)) * 0.09;
          vec3 up = normalize(vec3(viewMatrix[1])), t = normalize(cross(up, normal));
          normal = normalize(normal - t * b.x - up * b.y * 0.8); }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * vec3(0.13, 0.10, 0.07);');
  };
  mat.customProgramCacheKey = () => 'menu-sheeting';
  const sheets = new THREE.Mesh(g, mat);
  sheets.castShadow = sheets.receiveShadow = true;
  out.add(sheets);
  out.userData.tick = (t) => { mat.userData.time.value = t; };
  return out;
}
