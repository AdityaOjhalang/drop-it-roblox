// Five people with their backs to us on the roof terrace, large in the first and in the last picture of BLOCKBUSTER: dark against the light, the low
// sun on their edges. Each is one smooth body (rounded pieces that flow into each other), a head and two arms that move a little:
// the weight goes from foot to foot, a head turns, an arm with a phone sinks. They are shown in those two shots only.
import * as THREE from 'three';
import { SUN_DIR } from './sky.js';
import { TERRACE } from './world/terrace.js';

const { abs, cos, hypot, max, min, sin, sqrt } = Math;
const melt = (a, b, k) => { const h = max(0, k - abs(a - b)) / k; return min(a, b) - h * h * k / 4; };
/** a rod from a to b, thick ra at a and rb at b, flat (times f from front to back) */
const rod = (a, b, ra, rb, f = 1) => (x, y, z) => { const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2], t = max(0, min(1, (px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz + 1e-9))); return hypot(px - dx * t, py - dy * t, (pz - dz * t) / f) * min(1, f) - (ra + (rb - ra) * t) * min(1, f); };
const egg = (c, r) => (x, y, z) => { const k = hypot((x - c[0]) / r[0], (y - c[1]) / r[1], (z - c[2]) / r[2]); return (k - 1) * min(...r); };

/** the surface of a shape (less than 0 inside) in a box of cells: one point per cell that is cut, four of them make a face */
function skin(shape, lo, hi, step) {
  const n = lo.map((v, k) => Math.ceil((hi[k] - v) / step) + 1), at = (i, j, k) => i + n[0] * (j + n[1] * k), F = new Float32Array(n[0] * n[1] * n[2]), id = new Int32Array(F.length).fill(-1), pos = [], idx = [];
  for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) F[at(i, j, k)] = shape(lo[0] + i * step, lo[1] + j * step, lo[2] + k * step);
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) {
    const f = []; let inside = 0; for (let c = 0; c < 8; c++) { f[c] = F[at(i + (c & 1), j + (c >> 1 & 1), k + (c >> 2))]; if (f[c] < 0) inside++; }
    if (!inside || inside === 8) continue;
    const p = [0, 0, 0]; let m = 0;
    for (const [a, b] of E) if (f[a] < 0 !== f[b] < 0) { const t = f[a] / (f[a] - f[b]); p[0] += (a & 1) + t * ((b & 1) - (a & 1)); p[1] += (a >> 1 & 1) + t * ((b >> 1 & 1) - (a >> 1 & 1)); p[2] += (a >> 2) + t * ((b >> 2) - (a >> 2)); m++; }
    id[at(i, j, k)] = pos.length / 3; pos.push(lo[0] + (i + p[0] / m) * step, lo[1] + (j + p[1] / m) * step, lo[2] + (k + p[2] / m) * step);
  }
  const quad = (a, b, c, d, flip) => { if (min(a, b, c, d) >= 0) idx.push(...(flip ? [a, c, b, a, d, c] : [a, b, c, a, c, d])); };
  for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++) {
    const f = F[at(i, j, k)] < 0, g = (a, b, c) => id[at(i - a, j - b, k - c)];
    if (f !== F[at(i + 1, j, k)] < 0) quad(g(0, 1, 1), g(0, 0, 1), g(0, 0, 0), g(0, 1, 0), !f);
    if (f !== F[at(i, j + 1, k)] < 0) quad(g(1, 0, 1), g(1, 0, 0), g(0, 0, 0), g(0, 0, 1), !f);
    if (f !== F[at(i, j, k + 1)] < 0) quad(g(1, 1, 0), g(0, 1, 0), g(0, 0, 0), g(1, 0, 0), !f);
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
  return geo;
}
const join = (list, k) => (x, y, z) => list.reduce((d, f) => melt(d, f(x, y, z), k), 9);

/** looks along +z, 1.75 m. hair: 'short' | 'tail' | 'long' | 'cap' | 'hood'. coat: how far down it goes. slim: narrower shoulders */
function parts({ hair = 'short', coat = 0.86, slim = 1, arms = ['down', 'down'] }) {
  const w = 0.165 * slim, S = 0.026;
  const body = [rod([-w * 0.95, 1.4, 0], [w * 0.95, 1.4, 0], 0.062, 0.062), egg([0, 1.24, 0.005], [0.172 * slim, 0.24, 0.12]), rod([0, 1.1, 0], [0, coat + 0.05, 0], 0.145 * slim, 0.168 * slim, 0.68), rod([0, 1.42, -0.01], [0, 1.53, 0.012], 0.07, 0.05),
    rod([-0.085, 0.9, 0], [-0.1, 0.5, 0.01], 0.088, 0.066), rod([-0.1, 0.5, 0.01], [-0.115, 0.09, -0.01], 0.064, 0.05), rod([0.085, 0.9, 0], [0.105, 0.5, 0.03], 0.088, 0.066), rod([0.105, 0.5, 0.03], [0.13, 0.09, 0.03], 0.064, 0.05), rod([-0.115, 0.045, -0.03], [-0.125, 0.04, 0.12], 0.045, 0.04), rod([0.13, 0.045, 0.0], [0.15, 0.04, 0.16], 0.045, 0.04)];
  if (hair === 'hood') body.push(egg([0, 1.49, -0.07], [0.11, 0.075, 0.075]));
  else body.push(rod([-0.06, 1.475, -0.03], [0.06, 1.475, -0.03], 0.04, 0.04)); // a collar
  const head = [egg([0, 1.635, 0.02], [0.073, 0.112, 0.092]), rod([0, 1.52, 0.005], [0, 1.6, 0.01], 0.049, 0.05), egg([-0.077, 1.63, 0.012], [0.012, 0.03, 0.02]), egg([0.077, 1.63, 0.012], [0.012, 0.03, 0.02])];
  if (hair === 'short') head.push(egg([0, 1.672, -0.006], [0.085, 0.092, 0.1]));
  if (hair === 'tail') head.push(egg([0, 1.668, -0.004], [0.083, 0.09, 0.1]), rod([0, 1.69, -0.095], [0.012, 1.5, -0.125], 0.034, 0.018));
  if (hair === 'long') head.push(egg([0, 1.665, -0.008], [0.092, 0.096, 0.105]), rod([-0.035, 1.62, -0.05], [-0.05, 1.42, -0.07], 0.06, 0.045), rod([0.035, 1.62, -0.05], [0.05, 1.43, -0.07], 0.06, 0.045));
  if (hair === 'cap') head.push(egg([0, 1.678, 0.005], [0.088, 0.078, 0.104]), rod([-0.035, 1.68, 0.12], [0.035, 1.68, 0.12], 0.02, 0.02));
  if (hair === 'hood') head.push(egg([0, 1.67, -0.005], [0.087, 0.094, 0.101]));
  const arm = (k, pose) => { // round its shoulder
    const [e, h] = pose === 'phone' ? [[k * 0.1, -0.17, 0.2], [k * -0.02, 0.17, 0.33]] : pose === 'folded' ? [[k * 0.085, -0.27, 0.05], [k * -0.16, -0.24, 0.17]] : pose === 'pocket' ? [[k * 0.12, -0.26, -0.05], [k * 0.02, -0.46, 0.06]] : [[k * 0.055, -0.28, -0.02], [k * 0.05, -0.54, 0.04]];
    const list = [rod([0, 0, 0], e, 0.06, 0.05), rod(e, h, 0.05, 0.037), egg(h, [0.034, 0.05, 0.036])], all = [[0, 0, 0], e, h], r = 0.1;
    return { geo: skin(join(list, 0.03), [0, 1, 2].map((i) => min(...all.map((p) => p[i])) - r), [0, 1, 2].map((i) => max(...all.map((p) => p[i])) + r), S * 0.85), at: [k * (w + 0.012), 1.39, 0], hand: pose === 'phone' ? h : null };
  };
  return { body: skin(join(body, 0.07), [-0.36, -0.03, -0.24], [0.36, 1.62, 0.26], S), head: skin(join(head, 0.035), [-0.15, 1.38, -0.2], [0.15, 1.82, 0.2], 0.0155), arms: [arm(-1, arms[0]), arm(1, arms[1])] };
}

const vert = 'attribute vec3 aTint; varying vec3 vN, vW, vL; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vL = position; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }';
const frag = /* glsl */`
  uniform vec3 sun, tint; uniform float glow; varying vec3 vN, vW, vL;
  void main(){
    vec3 n = normalize(vN), v = normalize(cameraPosition - vW);
    float edge = pow(1.0 - max(0.0, dot(n, v)), 2.6), side = smoothstep(-0.3, 0.55, dot(n, sun));
    // folds of the cloth, soft
    float fold = 0.5 + 0.5 * sin(vL.y * 31.0 + sin(vL.x * 19.0 + vL.y * 7.0) * 1.7);
    vec3 c = tint * (0.55 + 0.5 * n.y) * (0.8 + 0.2 * fold) * vec3(0.30, 0.34, 0.46);
    c += (tint * 1.8 + 0.10) * vec3(1.0, 0.52, 0.22) * side * edge * 5.0 + vec3(0.55, 0.42, 0.42) * edge * 0.10;
    gl_FragColor = vec4(mix(c, vec3(0.75, 0.85, 1.0), glow), 1.0);
  }`;

// place to the right of the middle, metres in front of the camera of that shot, turn, and what they do
const WHO = [
  { x: -1.33, z: 6.2, turn: 0.10, tall: 1.8, coat: '#1d2a3d', hair: 'short', arms: ['down', 'pocket'], long: 0.84 },
  { x: -0.86, z: 7.7, turn: 0.22, tall: 1.66, coat: '#5a2a22', hair: 'long', arms: ['folded', 'folded'], slim: 0.88, long: 0.7 },
  { x: -1.72, z: 8.2, turn: 0.05, tall: 1.72, coat: '#3d4636', hair: 'hood', arms: ['pocket', 'pocket'], long: 0.84 },
  { x: 0.98, z: 6.9, turn: -0.14, tall: 1.75, coat: '#4a3a26', hair: 'cap', arms: ['phone', 'down'], long: 0.86 },
  { x: 1.62, z: 7.9, turn: -0.24, tall: 1.63, coat: '#2a2630', hair: 'tail', arms: ['down', 'folded'], slim: 0.88, long: 0.8 },
];
const ease = (k) => { const t = max(0, min(1, k)); return t * t * t * (t * (t * 6 - 15) + 10); };

export function createPeople() {
  const root = new THREE.Group(), list = [], { x, z, floor, look } = TERRACE;
  root.position.set(x, floor, z); root.rotation.y = Math.atan2(look[0], look[1]); root.visible = false;
  const paint = (hex, glow = 0) => new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, uniforms: { sun: { value: SUN_DIR }, tint: { value: new THREE.Color(hex) }, glow: { value: glow } } });
  for (const [i, o] of WHO.entries()) {
    const p = parts({ hair: o.hair, coat: o.long, slim: o.slim, arms: o.arms }), man = new THREE.Group(), cloth = paint(o.coat), s = o.tall / 1.75;
    man.scale.setScalar(s); man.position.set(-o.x, 0, o.z - 6.4); man.rotation.y = -o.turn; // seen from behind the right is -x
    const head = new THREE.Group(); head.position.y = 1.53; head.add(new THREE.Mesh(p.head.translate(0, -1.53, 0), paint(o.hair === 'cap' ? '#6b6257' : ['#1a1410', '#3a2416', '#14110f', '#2a1b12', '#2c1a10'][i])));
    const arms = p.arms.map((a) => { const g = new THREE.Group(); g.position.set(...a.at); g.add(new THREE.Mesh(a.geo, cloth)); if (a.hand) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.155, 0.009), paint('#050506')), lit = new THREE.Mesh(new THREE.PlaneGeometry(0.07, 0.142).rotateY(Math.PI), paint('#000000', 0.6)); m.position.set(a.hand[0], a.hand[1] + 0.055, a.hand[2] + 0.03); lit.position.set(0, 0, -0.006); m.add(lit); g.add(m); } man.add(g); return g; });
    man.add(new THREE.Mesh(p.body, cloth), head); root.add(man);
    list.push({ man, head, arms, turn: man.rotation.y, x: -o.x });
  }
  root.traverse((o) => { o.frustumCulled = false; o.castShadow = false; });
  return {
    root,
    /** t: seconds of the film; late: 0 before the fall, 1 after it */
    pose(t, late, narrow) { // narrow: a phone held upright, they stand closer together
      list.forEach((p, i) => {
        const a = t * (0.55 + 0.07 * i) + i * 2.1, sway = sin(a) + 0.35 * sin(a * 2.3 + i);
        p.man.position.x = p.x * (narrow ? 0.52 : 1) + sway * 0.016; p.man.rotation.z = -sway * 0.011; p.man.rotation.y = p.turn + 0.03 * sin(a * 0.7 + 1);
        p.head.rotation.set(0.02 * sin(a * 1.1) + (late ? 0.05 : -0.05), 0.07 * sin(a * 0.8 + i * 1.7), 0.03 * sin(a * 0.9));
        p.arms[0].rotation.set(0.02 * sin(a * 1.2), 0, 0); p.arms[1].rotation.set(0.02 * sin(a * 1.2 + 1), 0, 0);
      });
      // before: the second one turns to the neighbour. After: the phone sinks, and the first one looks aside
      list[1].head.rotation.y += late ? -0.15 : 0.75 * ease((t - 0.5) / 1.1) - 0.5 * ease((t - 2.2) / 0.8);
      list[4].head.rotation.y += late ? 0.9 * ease((late - 1.3) / 1.1) : -0.1;
      list[0].head.rotation.y += late ? -0.7 * ease((late - 0.9) / 1.2) : 0;
      list[3].arms[0].rotation.x += late ? 1.0 * ease((late - 0.7) / 1.5) : 0;
      list[3].head.rotation.x += late ? 0.1 : 0;
    },
  };
}
