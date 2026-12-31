// The big toys of the chaos mode (src/sim/toys.js says where they are): crane with a wrecking ball, UFO, tornado, giant foot. All of it built here.
// Each maker gives { group, pose(t, tick) }: t in seconds after the start of the toy. No state: slow motion and going back show the same.
import * as THREE from 'three';
import { once } from './breath.js';

const UP = new THREE.Vector3(0, 1, 0), { sin, cos, min, max, PI, sqrt, abs } = Math;
const mat = (color, more = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...more });
const add = (to, geo, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); to.add(o); return o; };
const solid = (g) => { g.traverse((o) => { if (o.isMesh && !o.material.transparent) o.castShadow = o.receiveShadow = true; }); return g; };
const soft = (a, b, v) => { const k = max(0, min(1, (v - a) / (b - a))); return k * k * (3 - 2 * k); };

// ---------------- the crane
function wrecker(r) {
  const group = new THREE.Group(), yellow = mat('#f2b010', { roughness: 0.45 }), dark = mat('#24272b'), steel = mat('#3b4148', { roughness: 0.32, metalness: 0.75 });
  const base = new THREE.Vector3(...r.base), tip0 = new THREE.Vector3(...r.pivot(0)), long = tip0.distanceTo(base), k = max(1, long / 46);
  const cab = new THREE.Group(); cab.position.copy(base); cab.scale.setScalar(k * 1.25); group.add(cab);
  for (const s of [-1, 1]) { add(cab, new THREE.BoxGeometry(1.1, 1.3, 7.4), dark, s * 2.1, 0.65, 0); for (const e of [-1, 1]) { const w = add(cab, new THREE.CylinderGeometry(0.66, 0.66, 1.14, 20), dark, s * 2.1, 0.66, e * 3.7); w.rotation.z = PI / 2; } }
  const top = new THREE.Group(); cab.add(top);
  add(top, new THREE.BoxGeometry(3.7, 2.2, 6), yellow, 0, 2.6, 1.2); add(top, new THREE.BoxGeometry(3.9, 1.9, 1.5), dark, 0, 2.5, 4.4); // engine and counterweight
  add(top, new THREE.BoxGeometry(1.5, 2.3, 2.1), yellow, -1.4, 3, -2.6); add(top, new THREE.BoxGeometry(1.56, 1.2, 1.6), mat('#20313d', { roughness: 0.08, metalness: 0.3 }), -1.4, 3.35, -2.95);
  // the boom: a lattice from the foot (0) to the tip (1), built standing up
  const boom = new THREE.Group(), bars = [], n = 15, wide = (u) => 0.95 * k * (u < 0.12 ? 0.35 + u / 0.12 * 0.65 : u > 0.8 ? 1 - (u - 0.8) / 0.2 * 0.62 : 1), at = (u, c) => new THREE.Vector3([-1, 1, 1, -1][c] * wide(u), u * long, [-1, -1, 1, 1][c] * wide(u));
  for (let i = 0; i < n; i++) for (let c = 0; c < 4; c++) { const a = i / n, b = (i + 1) / n; bars.push([at(a, c), at(b, c), 0.17], [at(i % 2 ? a : b, c), at(i % 2 ? b : a, (c + 1) % 4), 0.09]); }
  const lattice = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), yellow, bars.length), m = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3();
  bars.forEach(([a, b, t], i) => { v.subVectors(b, a); const l = v.length(); q.setFromUnitVectors(UP, v.normalize()); lattice.setMatrixAt(i, m.compose(v.addVectors(a, b).multiplyScalar(0.5), q, new THREE.Vector3(t * k, l, t * k))); });
  lattice.frustumCulled = false; boom.add(lattice); boom.position.copy(base).setY(1.6 * k); group.add(boom);
  const wheel = add(boom, new THREE.CylinderGeometry(0.9 * k, 0.9 * k, 0.5 * k, 24), dark, 0, long, 0); wheel.rotation.z = PI / 2;
  const cord = () => { const o = add(group, new THREE.CylinderGeometry(1, 1, 1, 8), dark); return (a, b, t) => { v.subVectors(b, a); const l = v.length(); o.position.addVectors(a, b).multiplyScalar(0.5); o.quaternion.setFromUnitVectors(UP, v.normalize()); o.scale.set(t, l, t); }; };
  const rope = cord(), stay = cord(), ball = new THREE.Group(), R = r.radius; group.add(ball);
  add(ball, new THREE.SphereGeometry(R, 48, 32), steel); add(ball, new THREE.CylinderGeometry(R * 0.34, R * 0.5, R * 0.4, 24), dark, 0, R * 1.02, 0); // the ball, its cap and its eye
  add(ball, new THREE.TorusGeometry(R * 0.24, R * 0.07, 10, 24), dark, 0, R * 1.36, 0); const band = add(ball, new THREE.CylinderGeometry(R * 1.004, R * 1.004, R * 0.2, 48, 1, true), yellow); band.scale.set(0.996, 1, 0.996);
  const tip = new THREE.Vector3(), p = new THREE.Vector3(), foot = new THREE.Vector3(), back = new THREE.Vector3();
  return { group: solid(group), pose(t) {
    t = max(0, t);
    tip.set(...r.pivot(t)); p.set(...r.at(t));
    foot.copy(boom.position); v.subVectors(tip, foot); const l = v.length();
    boom.quaternion.setFromUnitVectors(UP, v.normalize()); boom.scale.set(1, l / long, 1);
    top.rotation.y = Math.atan2(-(tip.x - base.x), -(tip.z - base.z));
    ball.position.copy(p); v.subVectors(tip, p).normalize(); ball.quaternion.setFromUnitVectors(UP, v);
    rope(p.clone().addScaledVector(v, R * 1.5), tip, 0.13 * k);
    back.set(0, 5.4, 4.2).applyAxisAngle(UP, top.rotation.y).multiplyScalar(k * 1.25).add(base); stay(back, tip, 0.07 * k);
  } };
}

// ---------------- the UFO
function ufo(r, H) {
  const group = new THREE.Group(), ship = new THREE.Group(), R = r.radius; group.add(ship);
  const pts = [[0, -0.17], [0.3, -0.17], [0.42, -0.12], [0.78, -0.05], [0.97, -0.012], [1, 0.012], [0.96, 0.04], [0.7, 0.115], [0.42, 0.19], [0.36, 0.2]].map(([x, y]) => new THREE.Vector2(x * R, y * R));
  add(ship, new THREE.LatheGeometry(pts, 72), new THREE.MeshPhysicalMaterial({ color: '#aeb8c2', roughness: 0.24, metalness: 0.85, clearcoat: 0.6, side: THREE.DoubleSide }));
  const trim = mat('#4c2a7a', { roughness: 0.35, metalness: 0.5 }), hull = add(ship, new THREE.TorusGeometry(R * 0.985, R * 0.022, 12, 72), trim); hull.rotation.x = PI / 2;
  const collar = add(ship, new THREE.TorusGeometry(R * 0.37, R * 0.03, 12, 48), trim, 0, R * 0.2, 0); collar.rotation.x = PI / 2;
  // the driver
  const green = mat('#6fce3a', { roughness: 0.45 }), black = mat('#08090a', { roughness: 0.05 }), who = new THREE.Group(); who.position.y = R * 0.2; ship.add(who);
  const head = add(who, new THREE.SphereGeometry(R * 0.135, 32, 24), green, 0, R * 0.17, 0); head.scale.set(1.1, 1, 0.95); add(who, new THREE.CylinderGeometry(R * 0.05, R * 0.12, R * 0.14, 20), green, 0, R * 0.02, 0);
  for (const s of [-1, 1]) { const eye = add(who, new THREE.SphereGeometry(R * 0.052, 20, 16), black, s * R * 0.062, R * 0.185, R * 0.105); eye.scale.set(0.85, 1.25, 0.5); eye.rotation.z = s * -0.45; const stalk = add(who, new THREE.CylinderGeometry(R * 0.008, R * 0.008, R * 0.09, 6), green, s * R * 0.06, R * 0.32, 0); stalk.rotation.z = s * -0.4; add(who, new THREE.SphereGeometry(R * 0.02, 10, 8), green, s * R * 0.078, R * 0.365, 0); }
  const glass = add(ship, new THREE.SphereGeometry(R * 0.36, 40, 20, 0, PI * 2, 0, PI / 2), new THREE.MeshPhysicalMaterial({ color: '#bff4ff', roughness: 0.03, transparent: true, opacity: 0.22, depthWrite: false, clearcoat: 1 }), 0, R * 0.19, 0); glass.scale.y = 1.22;
  const N = 18, lamps = new THREE.InstancedMesh(new THREE.SphereGeometry(R * 0.034, 14, 10), new THREE.MeshBasicMaterial({ toneMapped: false }), N), m = new THREE.Matrix4(), c = new THREE.Color();
  for (let i = 0; i < N; i++) { const a = i / N * PI * 2; lamps.setMatrixAt(i, m.makeTranslation(cos(a) * R * 0.85, R * 0.075, sin(a) * R * 0.85)); lamps.setColorAt(i, c); } ship.add(lamps);
  const lens = add(ship, new THREE.CylinderGeometry(R * 0.44, R * 0.42, R * 0.02, 40), new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }), 0, -R * 0.13, 0);
  // the beam: a cone of light with rings that climb it
  const high = H + r.lift + 13, light = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { on: { value: 0 }, t: { value: 0 }, high: { value: high } },
    vertexShader: 'varying vec2 vU; varying float vE; void main(){ vU = uv; vec4 p = modelViewMatrix * vec4(position, 1.0); vE = abs(dot(normalize(normalMatrix * normal), normalize(-p.xyz))); gl_Position = projectionMatrix * p; }',
    fragmentShader: `uniform float on, t, high; varying vec2 vU; varying float vE; void main(){ float ring = pow(0.5 + 0.5 * sin(vU.y * high * 0.75 - t * 11.0), 12.0), a = on * (0.07 + 0.12 * (1.0 - vE) + 0.26 * ring) * smoothstep(0.0, 0.06, vU.y);
      gl_FragColor = vec4(mix(vec3(0.25, 1.0, 0.55), vec3(0.85, 1.0, 0.9), ring) * 1.9, a); }`,
  });
  const cone = add(group, new THREE.CylinderGeometry(R * 0.5, R * 1.02, high, 64, 1, true), light); cone.renderOrder = 7;
  const spot = add(group, new THREE.CircleGeometry(R * 0.97, 56), new THREE.MeshBasicMaterial({ color: '#8dffb9', transparent: true, depthWrite: false, toneMapped: false })); spot.rotation.x = -PI / 2; spot.renderOrder = 6;
  return { group: solid(group), pose(t) {
    group.visible = t > 0 && t < r.end;
    const p = r.at(max(0, t)), b = r.at(max(0, t - 0.05)), [on, off] = r.beam;
    ship.position.set(...p); ship.rotation.set(max(-0.5, min(0.5, (p[2] - b[2]) * 0.09)), 0, max(-0.6, min(0.6, (b[0] - p[0]) * 0.09)));
    who.rotation.y = 0.6 + sin(t * 2.2) * 0.35; head.position.y = R * (0.17 + (t > on && t < off ? abs(sin(t * 9)) * 0.012 : 0));
    const k = soft(on, on + 0.18, t) * (1 - soft(off - 0.02, off + 0.1, t)) * (t > off - 0.7 ? 0.65 + 0.35 * sin(t * 70) : 1);
    light.uniforms.on.value = k; light.uniforms.t.value = t; cone.visible = spot.visible = k > 0.01; spot.material.opacity = 0.28 * k; lens.material.color.setRGB(0.4 + k * 2, 0.6 + k * 3, 0.5 + k * 2);
    cone.position.set(p[0], p[1] - R * 0.17 - high / 2, p[2]); spot.position.set(p[0], 0.25, p[2]);
    for (let i = 0; i < N; i++) { const lit = (i + Math.floor(t * 14)) % 3 === 0; lamps.setColorAt(i, lit ? c.setRGB(3.2, 1.6, 0.25) : c.setRGB(0.35, 0.1, 0.12)); }
    lamps.instanceColor.needsUpdate = true;
  } };
}

// ---------------- the tornado
const TWIST = /* glsl */`uniform float t, high, big, on; vec3 axis(float u){ return vec3(sin(u * 5.0 + t * 1.7) * u * big * 0.32, u * high, cos(u * 4.0 + t * 1.3) * u * big * 0.22); } float wide(float u){ return big * (0.16 + 0.2 * u + 0.72 * u * u * u + 0.22 * exp(-u * 16.0)); }`;
function cow() {
  const g = new THREE.Group(), white = mat('#f1ece2', { roughness: 0.9 }), black = mat('#1d1b1a', { roughness: 0.9 }), pink = mat('#e79a94', { roughness: 0.8 }), blob = (m, x, y, z, a, b, c) => { const o = add(g, new THREE.SphereGeometry(1, 18, 12), m, x, y, z); o.scale.set(a, b, c); return o; };
  blob(white, 0, 0, 0, 1.25, 0.68, 0.62); blob(black, 0.35, 0.2, 0.2, 0.55, 0.53, 0.5); blob(black, -0.7, 0.15, -0.18, 0.5, 0.52, 0.5); blob(white, 1.5, 0.5, 0, 0.42, 0.36, 0.33); blob(black, 1.36, 0.66, 0, 0.3, 0.26, 0.345); blob(pink, 1.85, 0.4, 0, 0.2, 0.22, 0.26); blob(pink, -0.6, -0.62, 0, 0.25, 0.2, 0.22);
  for (const x of [-0.8, 0.8]) for (const z of [-0.35, 0.35]) { const leg = add(g, new THREE.CylinderGeometry(0.15, 0.12, 1, 10), white, x * 1.12, -0.95, z * 1.2); leg.rotation.z = x * 0.45; add(leg, new THREE.CylinderGeometry(0.13, 0.15, 0.2, 10), black, 0, -0.55, 0); }
  for (const s of [-1, 1]) { const ear = blob(black, 1.36, 0.72, s * 0.4, 0.09, 0.12, 0.2); ear.rotation.x = s * 0.3; const horn = add(g, new THREE.ConeGeometry(0.06, 0.26, 8), mat('#d8c9a0'), 1.36, 0.92, s * 0.2); horn.rotation.x = s * 0.4; }
  const tail = add(g, new THREE.CylinderGeometry(0.04, 0.05, 0.9, 6), white, -1.5, 0.25, 0); tail.rotation.z = 0.9;
  return g;
}
function tornado(r, H, renderer) {
  const group = new THREE.Group(), uniforms = { t: { value: 0 }, high: { value: r.high }, big: { value: r.radius }, on: { value: 0 }, px: { value: 450 } }, N = 1500, seed = new Float32Array(N * 4);
  for (let i = 0; i < N * 4; i++) seed[i] = (sin(i * 127.1 + 311.7) * 43758.5453) % 1 / 2 + 0.5;
  // the skin of the funnel: streaks that run round and up
  const skin = add(group, new THREE.CylinderGeometry(1, 1, 1, 72, 48, true), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms,
    vertexShader: `${TWIST} varying vec2 vU; varying float vE; void main(){ float u = position.y + 0.5; vec3 a = axis(u), n = vec3(position.x, 0.0, position.z); vU = uv; vec4 p = modelViewMatrix * vec4(a + n * wide(u) * 0.86, 1.0); vE = abs(dot(normalize(normalMatrix * n), normalize(-p.xyz))); gl_Position = projectionMatrix * p; }`,
    fragmentShader: `uniform float t, on; varying vec2 vU; varying float vE; void main(){ float a = vU.x * 6.28318, s = vU.y; float w = sin(a * 3.0 + s * 34.0 - t * 15.0) * 0.5 + sin(a * 7.0 + s * 61.0 - t * 26.0) * 0.3 + sin(a * 2.0 - s * 19.0 - t * 9.0) * 0.35;
      float k = smoothstep(-0.7, 0.9, w), side = 0.5 + 0.5 * cos(a - 0.9); gl_FragColor = vec4(mix(vec3(0.13, 0.115, 0.10), vec3(0.50, 0.45, 0.38), k * 0.6 + side * 0.4), on * (0.34 + 0.4 * k) * smoothstep(0.02, 0.5, vE) * (1.0 - smoothstep(0.82, 1.0, s))); }`,
  }));
  skin.frustumCulled = false; skin.renderOrder = 6;
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3)); geo.setAttribute('seed', new THREE.BufferAttribute(seed, 4));
  const dust = new THREE.Points(geo, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms,
    vertexShader: `${TWIST} uniform float px; attribute vec4 seed; varying vec4 vC; varying vec2 vBit; void main(){
      float bit = step(0.86, seed.w), low = step(seed.w, 0.3), u = fract(seed.x + t * mix(0.16, 0.34, seed.y)); vBit = vec2(bit, t * (3.0 + seed.y * 9.0) + seed.x * 40.0);
      float out_ = wide(u) * mix(0.75, 1.15 + bit * 0.6, seed.z); if (low > 0.5) { u = u * 0.13; out_ = big * mix(0.3, 1.25, seed.z); }
      float a = seed.y * 6.28318 + seed.z * 40.0 - t * (low > 0.5 ? 3.2 : 13.0 / (1.0 + out_ * 0.12)); vec3 c = axis(u) + vec3(cos(a), 0.0, sin(a)) * out_; c.y += low * seed.x * 1.5 + 0.4;
      float ends = smoothstep(0.0, 0.05, u + low) * (1.0 - smoothstep(0.8, 1.0, u)) * (1.0 - low * smoothstep(0.75, 1.25, out_ / big)), shade = 0.62 + 0.38 * cos(a - 0.7);
      vC = vec4(mix(vec3(0.25, 0.205, 0.155), vec3(0.33, 0.30, 0.265), u) * shade, ends * on * mix(0.4, 0.95, bit)); if (bit > 0.5) vC.rgb = vec3(0.07, 0.055, 0.045) + 0.2 * vec3(seed.y, seed.y * 0.6, seed.y * 0.35);
      vec4 p = modelViewMatrix * vec4(c, 1.0); gl_Position = projectionMatrix * p; gl_PointSize = px * projectionMatrix[1][1] * (bit > 0.5 ? 0.5 + seed.z * 0.9 : (big * 0.26) * (0.7 + u * 1.1 + low * 0.4)) / -p.z; }`,
    fragmentShader: 'varying vec4 vC; varying vec2 vBit; void main(){ vec2 q = gl_PointCoord * 2.0 - 1.0; float c = cos(vBit.y), s = sin(vBit.y), d = 1.0 - dot(q, q), a = vBit.x > 0.5 ? step(abs(q.x * c + q.y * s), 0.24 + 0.1 * c) * step(abs(q.y * c - q.x * s), 0.62) : max(0.0, d) * max(0.0, d); if (a * vC.a < 0.004) discard; gl_FragColor = vec4(vC.rgb, a * vC.a); }',
  }));
  dust.frustumCulled = false; dust.renderOrder = 7; group.add(dust);
  const beast = cow(); beast.scale.setScalar(max(1.7, r.radius * 0.17)); group.add(beast);
  solid(beast);
  return { group, pose(t) {
    group.visible = t > 0 && t < r.end + 0.5;
    const p = r.at(max(0, t)); group.position.set(p[0], 0, p[2]);
    uniforms.t.value = t; uniforms.on.value = soft(0, 0.5, t) * (1 - soft(r.end - 0.5, r.end + 0.4, t)); uniforms.px.value = renderer.domElement.height / 2;
    const a = -t * 2.9, u = 0.5 + 0.12 * sin(t * 1.1), far = r.radius * 1.12; beast.position.set(cos(a) * far, u * min(r.high, 60), sin(a) * far); beast.rotation.set(sin(t * 1.9) * 0.7, -a + PI / 2, t * 1.6);
  } };
}

// ---------------- the foot
/** a smooth body from a distance function (surface nets): one point in every cell that the surface crosses, the normal from the slope */
function* sculpt(dist, lo, hi, step) {
  const [nx, ny, nz] = lo.map((v, i) => Math.ceil((hi[i] - v) / step) + 1), val = new Float32Array(nx * ny * nz), at = (i, j, k) => i + nx * (j + ny * k), id = new Int32Array(val.length).fill(-1), pos = [], nor = [], tri = [];
  for (let k = 0; k < nz; k++, yield) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) val[at(i, j, k)] = dist(lo[0] + i * step, lo[1] + j * step, lo[2] + k * step);
  for (let k = 0; k < nz - 1; k++, yield) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let n = 0, x = 0, y = 0, z = 0;
    for (let e = 0; e < 12; e++) {
      const ax = e >> 2, s = e & 1, u = e >> 1 & 1, a = ax === 0 ? [0, s, u] : ax === 1 ? [s, 0, u] : [s, u, 0], b = [...a]; b[ax] = 1;
      const va = val[at(i + a[0], j + a[1], k + a[2])], vb = val[at(i + b[0], j + b[1], k + b[2])];
      if (va < 0 === vb < 0) continue;
      const f = va / (va - vb); n++; x += a[0] + (b[0] - a[0]) * f; y += a[1] + (b[1] - a[1]) * f; z += a[2] + (b[2] - a[2]) * f;
    }
    if (!n) continue;
    id[at(i, j, k)] = pos.length / 3;
    const p = [lo[0] + (i + x / n) * step, lo[1] + (j + y / n) * step, lo[2] + (k + z / n) * step], h = 0.02, g = [dist(p[0] + h, p[1], p[2]) - dist(p[0] - h, p[1], p[2]), dist(p[0], p[1] + h, p[2]) - dist(p[0], p[1] - h, p[2]), dist(p[0], p[1], p[2] + h) - dist(p[0], p[1], p[2] - h)], l = Math.hypot(...g) || 1;
    pos.push(...p); nor.push(g[0] / l, g[1] / l, g[2] / l);
  }
  const quad = (a, b, c, d, flip) => { if (min(a, b, c, d) >= 0) tri.push(...(flip ? [a, c, b, a, d, c] : [a, b, c, a, c, d])); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const v = val[at(i, j, k)] < 0;
    if (v !== val[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], !v);
    if (v !== val[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], !v);
    if (v !== val[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], !v);
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); geo.setIndex(tri);
  return geo;
}
// ten units long, the sole on y = 0, the toes to +x, the big one at +z
const TOES = [[4.35, 1.32, 0.72], [4.5, 0.25, 0.5], [4.2, -0.52, 0.46], [3.8, -1.17, 0.42], [3.3, -1.72, 0.4]]; // tip x, z, thickness
const flesh = once(function* () {
  const ball = (x, y, z, c, s) => { const a = (x - c[0]) / s[0], b = (y - c[1]) / s[1], d = (z - c[2]) / s[2], l = sqrt(a * a + b * b + d * d); return (l - 1) * min(...s) ; };
  const bone = (x, y, z, a, b, ra, rb) => { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], k = max(0, min(1, ((x - a[0]) * d[0] + (y - a[1]) * d[1] + (z - a[2]) * d[2]) / (d[0] * d[0] + d[1] * d[1] + d[2] * d[2]))); return Math.hypot(x - a[0] - d[0] * k, y - a[1] - d[1] * k, z - a[2] - d[2] * k) - ra - (rb - ra) * k; };
  const melt = (a, b, k) => { const h = max(0, k - abs(a - b)) / k; return min(a, b) - h * h * k / 4; };
  const dist = (x, y, z) => {
    let d = ball(x, y, z, [-3.7, 1.15, 0], [1.3, 1.25, 1.3]);
    d = melt(d, bone(x, y, z, [-3, 1.7, 0], [1.6, 0.95, 0], 1.3, 1.0), 0.9);
    d = melt(d, ball(x, y, z, [1.9, 0.75, -0.1], [1.7, 0.95, 2.0]), 0.9);
    d = melt(d, bone(x, y, z, [-3.0, 3.0, 0], [1.4, 1.35, 0.35], 1.15, 0.75), 0.9);
    d = melt(d, bone(x, y, z, [-3.05, 1.6, 0], [-3.05, 7.5, 0], 1.12, 1.42), 0.8);
    for (const s of [-1, 1]) d = melt(d, ball(x, y, z, [-2.95, 2.75, s * 1.05], [0.5, 0.5, 0.42]), 0.4);
    let toes = 9;
    for (const [tx, tz, t] of TOES) { const toe = melt(bone(x, y, z, [2.4, t * 1.1, tz * 0.92], [tx - t * 0.2, t * 0.92, tz], t * 0.82, t * 0.8), ball(x, y, z, [tx, t * 0.95, tz], [t * 0.98, t * 0.95, t]), 0.3); toes = melt(toes, toe, 0.09); }
    return max(melt(d, toes, 0.32), -y);
  };
  const geo = yield* sculpt(dist, [-5.4, -0.25, -2.6], [5.5, 6.2, 2.6], 0.125), p = geo.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color(), rosy = new THREE.Color('#b8503a'), skin = new THREE.Color('#c98460'), dirty = new THREE.Color('#8d6a52');
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); c.copy(skin).lerp(rosy, 0.55 * max(soft(3.1, 4.9, x), soft(-4.3, -5, x) * 0.8, 0.5 * soft(0.5, 0.1, Math.hypot(x + 2.95, y - 2.75, abs(z) - 1.3)))).lerp(dirty, 0.75 * (1 - soft(0, 0.35, y))); col.set([c.r, c.g, c.b], i * 3); }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
});
function foot(r) {
  const group = new THREE.Group(), body = new THREE.Group(), k = r.length / 10; group.add(body); body.scale.set(k, k, -k); /* the small toes to the player: one sees all five */ body.rotation.y = r.along ? -PI / 2 : 0;
  add(body, flesh().clone(), new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.62, sheen: 0.4, sheenColor: new THREE.Color('#ff9d80'), sheenRoughness: 0.5 }));
  const nail = mat('#f6d3c4', { roughness: 0.25 });
  for (const [x, z, t] of TOES) { const o = add(body, new THREE.SphereGeometry(1, 20, 14), nail, x + t * 0.42, t * 1.62, z); o.scale.set(t * 0.46, t * 0.13, t * 0.56); o.rotation.z = -0.62; }
  // the leg goes on for ever: a trouser leg with a turn-up
  const cloth = mat('#1b2740', { roughness: 0.95, side: THREE.DoubleSide }), leg = add(body, new THREE.CylinderGeometry(3.6, 2.15, 60, 48, 1, true), cloth, -3.05, 34.6, 0); add(body, new THREE.CylinderGeometry(2.34, 2.3, 1.25, 48, 1, true), mat('#2b3c5e', { roughness: 0.95, side: THREE.DoubleSide }), -3.05, 5.1, 0);
  for (const y of [4.48, 5.72]) { const o = add(body, new THREE.TorusGeometry(2.3, 0.07, 8, 48), cloth, -3.05, y, 0); o.rotation.x = PI / 2; }
  leg.frustumCulled = false;
  return { group: solid(group), pose(t) {
    group.visible = t > 0 && t < r.end;
    group.position.set(...r.at(max(0, t)));
    const wait = soft(0.5, 0.95, t) * (1 - soft(r.hang + 0.3, r.hang + 0.68, t)), after = t - r.land;
    body.rotation.z = 0.2 * wait + (after > 0 ? 0.16 * soft(r.off, r.off + 0.5, t) : 0); // toes up before the stomp, and it twists as one does on a cigarette end
    group.rotation.y = after > 0.2 && t < r.off ? sin((after - 0.2) / (r.off - r.land - 0.2) * PI * 3) * 0.13 : 0;
  } };
}

// ---------------- the giant cat: it sits behind the house and looks over the roof. It stays: somebody has to look at the mess
/** paints a body made by sculpt(): tint(x, y, z, color) */
const painted = (geo, tint) => { const p = geo.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color(); for (let i = 0; i < p.count; i++) { tint(p.getX(i), p.getY(i), p.getZ(i), c); col.set([c.r, c.g, c.b], i * 3); } geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); return geo; };
const catShapes = once(function* () {
  const ball = (x, y, z, c, s) => { const l = Math.hypot((x - c[0]) / s[0], (y - c[1]) / s[1], (z - c[2]) / s[2]); return (l - 1) * min(...s); }, melt = (a, b, k) => { const h = max(0, k - abs(a - b)) / k; return min(a, b) - h * h * k / 4; };
  const ginger = new THREE.Color('#d9782a'), dark = new THREE.Color('#8f4312'), cream = new THREE.Color('#f8ead2'), line = (v, w) => max(0, 1 - abs(v) / w), wave = (v) => soft(0.35, 0.75, sin(v));
  // the head, about one unit in each direction, looking to +z
  const head = painted(yield* sculpt((x, y, z) => {
    let d = ball(x, y, z, [0, 0, 0], [1.08, 0.9, 0.88]);
    for (const s of [-1, 1]) { d = melt(d, ball(x, y, z, [s * 0.58, -0.3, 0.3], [0.5, 0.44, 0.48]), 0.35); d = melt(d, ball(x, y, z, [s * 0.19, -0.34, 0.86], [0.27, 0.21, 0.22]), 0.12); } // cheeks, and the two cushions of the muzzle
    d = melt(d, ball(x, y, z, [0, -0.08, 0.84], [0.17, 0.2, 0.2]), 0.2);
    return melt(d, ball(x, y, z, [0, -0.58, 0.68], [0.25, 0.17, 0.2]), 0.14);
  }, [-1.35, -1.1, -1.05], [1.35, 1.1, 1.3], 0.055), (x, y, z, c) => {
    const brow = y > 0.32 ? max(line(x, 0.07), line(abs(x) - 0.27 - (y - 0.32) * 0.12, 0.065)) * soft(0.32, 0.45, y) : 0, cheek = abs(x) > 0.72 ? wave(y * 15 + abs(x) * 3) * soft(0.72, 0.85, abs(x)) : 0;
    c.copy(ginger).lerp(dark, 0.9 * min(1, max(soft(0.2, 0.7, brow), cheek, z < 0 ? wave(z * 9) * 0.8 : 0))).lerp(cream, max(soft(0.62, 0.8, z) * soft(-0.1, -0.24, y), soft(-0.55, -0.75, y)));
  });
  // a paw, one unit thick, the toes to +z
  const paw = painted(yield* sculpt((x, y, z) => { let d = ball(x, y, z, [0, 0.02, -0.1], [0.92, 0.74, 1.0]); for (const [tx, tz] of [[-0.63, 0.62], [-0.22, 0.8], [0.22, 0.8], [0.63, 0.62]]) d = melt(d, ball(x, y, z, [tx, -0.1, tz], [0.27, 0.42, 0.42]), 0.12); return d; }, [-1.15, -0.95, -1.3], [1.15, 0.95, 1.4], 0.06), (x, y, z, c) => {
    c.copy(cream).lerp(ginger, soft(0.05, -0.35, z)).lerp(dark, z > 0.6 ? 0.75 * max(...[-0.43, 0, 0.43].map((l) => line(x - l, 0.05))) : 0);
  });
  // what sits below the head: one unit high, the chest to +z
  const body = painted(new THREE.LatheGeometry([[0, 0], [1.25, 0], [1.34, 0.12], [1.28, 0.35], [1.05, 0.62], [0.82, 0.85], [0.62, 1]].map(([x, y]) => new THREE.Vector2(x, y)), 56), (x, y, z, c) => {
    c.copy(ginger).lerp(dark, 0.85 * wave(y * 44 + abs(x) * 2) * soft(0.35, 0.6, abs(x))).lerp(cream, soft(0.52, 0.36, abs(x)) * soft(0.2, 0.4, z));
  });
  // the leg: from the shoulder (0) to the paw (1), standing up; the tail likewise
  const fur = (geo, n) => painted(geo, (x, y, z, c) => c.copy(ginger).lerp(dark, 0.85 * wave(y * n)));
  const leg = fur(new THREE.CylinderGeometry(0.74, 1.05, 1, 32, 40, true).translate(0, 0.5, 0), 30);
  const tail = fur(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0, -1.6, 0], [-0.7, -0.9, 0], [-1.05, 0, 0], [-0.8, 0.8, 0], [-0.95, 1.5, 0], [-1.45, 1.75, 0]].map((p) => new THREE.Vector3(...p))), 60, 0.2, 18), 7);
  return { head, paw, body, leg, tail };
});
function cat(r) {
  const catBits = catShapes();
  const group = new THREE.Group(), head = new THREE.Group(), paw = new THREE.Group(), big = r.big, S = new THREE.SphereGeometry(1, 36, 26), HALF = new THREE.SphereGeometry(1, 36, 14, 0, PI * 2, 0, PI / 2);
  const fur = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.78, sheen: 0.5, sheenColor: new THREE.Color('#ffb070'), sheenRoughness: 0.5 }), ginger = mat('#d9782a', { roughness: 0.78 }), pink = mat('#ef8f8a', { roughness: 0.5 }), ink = mat('#1c120c', { roughness: 0.3 });
  const body = add(group, catBits.body.clone(), fur), tail = add(group, catBits.tail.clone(), fur), leg = add(group, catBits.leg.clone(), fur), joint = add(group, S, ginger); add(tail, S, ginger, -1.45, 1.75, 0).scale.setScalar(0.2);
  add(head, catBits.head.clone(), fur); group.add(head, paw);
  for (const s of [-1, 1]) for (const [m, k, z] of [[ginger, 1, 0], [pink, 0.66, 0.13]]) { const ear = add(head, new THREE.ConeGeometry(0.4 * k, 0.82 * k, 28), m, s * 0.66, 0.92 - (1 - k) * 0.2, 0.02 + z); ear.scale.z = 0.45; ear.rotation.set(-0.08, s * 0.25, s * -0.36); }
  const nose = add(head, S, pink, 0, -0.15, 1.05); nose.scale.set(0.115, 0.075, 0.07);
  for (const s of [-1, 1]) { const smile = add(head, new THREE.TorusGeometry(0.13, 0.017, 8, 20, PI), ink, s * 0.13, -0.33, 1.085); smile.rotation.set(0.1, s * 0.3, PI); for (let i = -1; i <= 1; i++) { const w = add(head, new THREE.CylinderGeometry(0.004, 0.013, 1.15, 6).translate(0, 0.575, 0), mat('#ffffff'), s * 0.34, -0.3 + i * 0.06, 1.0); w.rotation.set(0.35, 0, s * (-PI / 2 + i * -0.2 * 1)); } }
  const eyes = [-1, 1].map((s) => {
    const eye = new THREE.Group(); eye.position.set(s * 0.43, 0.14, 0.7); eye.rotation.y = s * 0.26; eye.scale.setScalar(0.27); head.add(eye);
    const look = new THREE.Group(); eye.add(look); add(look, S, mat('#8fd12c', { roughness: 0.08, emissive: '#3c6a08', emissiveIntensity: 0.35 }));
    const pupil = add(look, S, mat('#050505', { roughness: 0.05 }), 0, 0, 0.62), shine = add(eye, S, new THREE.MeshBasicMaterial({ color: '#ffffff' }), -0.3, 0.38, 0.9); shine.scale.setScalar(0.13);
    const upper = add(eye, HALF, ginger), lower = add(eye, HALF, ginger); upper.scale.setScalar(1.07); lower.scale.setScalar(1.06);
    const arc = add(eye, new THREE.TorusGeometry(0.72, 0.09, 8, 28, PI), ink, 0, -0.35, 1.0); // shut, and glad
    return { look, pupil, shine, upper, lower, arc };
  });
  add(paw, catBits.paw.clone(), fur);
  const claws = [-0.63, -0.22, 0.22, 0.63].map((x, i) => { const o = add(paw, new THREE.ConeGeometry(0.075, 0.5, 12), mat('#f3ead9', { roughness: 0.25 }), x, -0.16, i % 3 ? 1.3 : 1.12); o.rotation.x = PI / 2 + 0.25; return o; });
  const p = new THREE.Vector3(), h = new THREE.Vector3(), a = new THREE.Vector3(), d = new THREE.Vector3(), z = new THREE.Vector3(0, 0, 1);
  leg.frustumCulled = body.frustumCulled = false;
  return { group: solid(group), paw, head, pose(t) {
    group.visible = t > 0;
    t = max(0, t); p.set(...r.at(t)); h.set(...r.head(t));
    const [s0, s1] = r.swipe, swipe = soft(s0 - 0.15, s0 + 0.05, t) * (1 - soft(s1 + 0.2, s1 + 0.7, t)), down = soft(0.7, 1, t) * (1 - soft(1.9, 2.15, t)) + soft(s1 + 0.05, s1 + 0.4, t) * (1 - soft(r.end, r.end + 0.5, t)), glad = soft(s1 + 0.3, s1 + 0.45, t) * (1 - soft(r.end - 0.3, r.end, t));
    head.position.copy(h); head.scale.setScalar(big);
    head.rotation.set(0.08 + 0.34 * down, 0.22 * (soft(0.9, 1.2, t) * (1 - soft(1.9, 2.2, t))), 0.2 * soft(1.95, 2.3, t) * (1 - soft(s1, s1 + 0.4, t)) - 0.14 * soft(0.95, 1.2, t) * (1 - soft(1.9, 2.2, t))); // it tilts the head when it plays innocent
    const wide = 0.2 + 0.55 * soft(1.95, 2.35, t) * (1 - soft(s1, s1 + 0.3, t)), late = t > r.end ? (t - r.end) % 3.2 : 9, blink = max(0, 1 - abs(t - 2.45) / 0.16, 1 - abs(late - 1.5) / 0.12), shut = max(blink, glad);
    for (const e of eyes) {
      e.look.rotation.set(0.5 * down, 0, 0); e.pupil.scale.set(wide, 0.78, 0.42); e.shine.visible = shut < 0.5; e.look.visible = shut < 0.93; e.arc.visible = glad > 0.6;
      e.upper.rotation.x = -0.75 + 0.35 * down + shut * (1.75 - 0.35 * down); e.lower.rotation.x = PI + 0.75 - shut * 0.6;
    }
    paw.position.copy(p); paw.scale.setScalar(r.radius);
    a.set(r.shoulder[0], h.y - big * 1.15, r.shoulder[2]); d.subVectors(p, a); const long = d.length(); d.normalize();
    leg.position.copy(a); leg.quaternion.setFromUnitVectors(UP, d); leg.scale.set(r.radius * 0.8, long, r.radius * 0.8); joint.position.copy(a); joint.scale.setScalar(r.radius * 0.86);
    d.y *= 0.4; d.x -= swipe * 1.6; d.normalize(); paw.quaternion.setFromUnitVectors(z, d); // in the swipe the toes go first
    for (const c of claws) c.visible = swipe > 0.5;
    body.position.set(h.x, h.y - big * 0.5 - r.tall, h.z - big * 0.25); body.scale.set(big, r.tall, big * 0.9);
    tail.position.set(h.x - big * 1.15, h.y - big * 0.55, h.z - big * 0.5); tail.scale.setScalar(big * 0.95); tail.rotation.z = 0.16 * sin(t * 2.1);
  } };
}

// ---------------- the rubber duck: one unit is its radius, it stands on y = -1 and looks to +z
const duckShapes = once(function* () {
  const ball = (x, y, z, c, s) => { const l = Math.hypot((x - c[0]) / s[0], (y - c[1]) / s[1], (z - c[2]) / s[2]); return (l - 1) * min(...s); }, melt = (a, b, k) => { const h = max(0, k - abs(a - b)) / k; return min(a, b) - h * h * k / 4; };
  const yellow = new THREE.Color('#ffb400'), deep = new THREE.Color('#f09a00'), orange = new THREE.Color('#ff6a14'), red = new THREE.Color('#b8380c');
  const body = painted(yield* sculpt((x, y, z) => {
    let d = ball(x, y, z, [0, -0.3, -0.1], [0.98, 0.72, 1.2]);
    d = melt(d, ball(x, y, z, [0, 0.12, -1.18], [0.34, 0.3, 0.42]), 0.45); // the tail, up
    d = melt(d, ball(x, y, z, [0, 0.42, -1.42], [0.16, 0.22, 0.2]), 0.25);
    d = melt(d, ball(x, y, z, [0, 0.86, 0.42], [0.7, 0.68, 0.68]), 0.32);
    for (const s of [-1, 1]) { d = melt(d, ball(x, y, z, [s * 0.92, -0.2, -0.2], [0.17, 0.4, 0.66]), 0.09); d = melt(d, ball(x, y, z, [s * 0.98, 0.06, -0.78], [0.12, 0.2, 0.3]), 0.12); }
    return max(d, -0.985 - y); // flat below
  }, [-1.3, -1.05, -1.75], [1.3, 1.7, 1.35], 0.06), (x, y, z, c) => c.copy(yellow).lerp(deep, 0.55 * max(soft(-0.45, -1, y), 0.7 * soft(0.3, 0, abs(y - 0.28)) * soft(-0.2, 0.3, z))));
  const beak = painted(yield* sculpt((x, y, z) => {
    const up = ball(x, y, z, [0, 0.05 + max(0, z - 0.1) * 0.35, 0.12], [0.36, 0.1, 0.4]), low = ball(x, y, z, [0, -0.1, 0.06], [0.27, 0.07, 0.3]);
    return melt(min(up, low), ball(x, y, z, [0, 0, -0.15], [0.3, 0.17, 0.2]), 0.1);
  }, [-0.5, -0.32, -0.45], [0.5, 0.45, 0.7], 0.03), (x, y, z, c) => c.copy(orange).lerp(red, 0.8 * soft(0.05, 0, abs(y + 0.035 - max(0, z - 0.1) * 0.12)) * soft(0, 0.15, z)));
  return { body, beak };
});
function duck(r) {
  const duckBits = duckShapes();
  const group = new THREE.Group(), S = new THREE.SphereGeometry(1, 32, 24), rubber = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.34, clearcoat: 0.7, clearcoatRoughness: 0.22 }), ink = mat('#0a0a0a', { roughness: 0.05 }), white = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  add(group, duckBits.body.clone(), rubber); const beak = add(group, duckBits.beak.clone(), rubber, 0, 0.76, 1.1);
  const eyes = [-1, 1].map((s) => { const e = new THREE.Group(); e.position.set(s * 0.33, 1.04, 0.955); e.rotation.set(-0.2, s * 0.5, 0); group.add(e); add(e, S, mat('#fffdf5', { roughness: 0.2 })).scale.set(0.155, 0.19, 0.07); add(e, S, ink, -s * 0.03, 0, 0.035).scale.set(0.105, 0.135, 0.06); add(e, S, white, -0.02, 0.065, 0.088).scale.setScalar(0.034); return e; });
  return { group: solid(group), pose(t) {
    group.visible = t > 0;
    t = max(0, t); const p = r.at(t), k = r.squash(t), R = r.radius, late = t > r.end ? t - r.end : 0, last = r.lands.findLast((l) => l <= t), since = last === undefined ? 9 : t - last;
    group.position.set(p[0], p[1] - R * k, p[2]); group.scale.set(R * (1 + k * 0.55), R * (1 - k), R * (1 + k * 0.55)); // the foot stays on what it hits
    group.rotation.set(0, r.turn(t), sin(late * 1.7) * 0.05 * min(1, late) + (t < r.end ? sin(t * 5) * 0.12 * (1 - soft(r.lands.at(-1) - 0.2, r.end, t)) : 0));
    beak.scale.y = 1 + 0.7 * soft(0.3, 0.05, since); // it squeaks
    const blink = max(0, 1 - abs(late % 3.4 - 1.6) / 0.1); for (const e of eyes) e.scale.y = 1 - 0.92 * blink;
  } };
}

/** the bodies that take long to make, in pieces, before their toy comes */
export const SHAPES = { foot: flesh, cat: catShapes, duck: duckShapes };
export const MAKERS = { wrecker, ufo, tornado, foot, cat, duck };
