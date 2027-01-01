// The golf course of Hole in One: a ball with dimples, as big as a house, and on the ground a green with a hole and a flag. src/sim/golf.js says where the ball is.
import * as THREE from 'three';
import { seeded } from './geo.js';
import { canvasTexture } from './materials.js';

const { abs, acos, cos, floor, max, min, PI, sin, sqrt } = Math, TAU = PI * 2;

/** a round ball with dimples pressed into it, and a red line around it, so that one sees it roll */
function ballGeometry(R, detail) {
  const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, n = g.attributes.normal, COUNT = 252, wide = 0.112, deep = 0.021;
  const at = Array.from({ length: COUNT }, (_, k) => { const y = 1 - (k + 0.5) / COUNT * 2, r = sqrt(1 - y * y), a = k * 2.399963; return [cos(a) * r, y, sin(a) * r]; });
  const v = new THREE.Vector3(), c = new THREE.Vector3(), side = new THREE.Vector3(), color = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    let best = -1, near = null;
    for (const o of at) { const d = o[0] * v.x + o[1] * v.y + o[2] * v.z; if (d > best) { best = d; near = o; } }
    const t = acos(min(1, best)) / wide, in1 = max(0, 1 - t * t), h = -deep * in1 * in1, slope = 4 * deep * t * in1 / wide;
    c.set(...near); side.copy(c).addScaledVector(v, -best); if (side.lengthSq() > 1e-9) side.normalize();
    n.setXYZ(i, ...v.clone().addScaledVector(side, slope).normalize().toArray()); // towards the middle of the dimple the ground falls away
    const line = abs(v.x * 0.94 + v.y * 0.34) < 0.045, k = 1 - in1 * 0.16; color.set(line ? [0.8 * k, 0.06 * k, 0.05 * k] : [0.94 * k, 0.94 * k, 0.92 * k], i * 3);
    v.multiplyScalar(R * (1 + h)); p.setXYZ(i, v.x, v.y, v.z);
  }
  g.setAttribute('color', new THREE.BufferAttribute(color, 3));
  g.computeBoundingSphere();
  return g;
}

/** mown grass: light and dark stripes, a few metres wide */
const grass = (light, dark, seed) => canvasTexture(256, 256, (g, s) => {
  const r = seeded(seed);
  g.fillStyle = light; g.fillRect(0, 0, s, s); g.fillStyle = dark; g.fillRect(0, 0, s / 2, s);
  for (let i = 0; i < 5200; i++) { g.fillStyle = r() < 0.5 ? 'rgba(255,255,210,.05)' : 'rgba(0,30,0,.07)'; g.fillRect(r(s), r(s), 1.5, r(5, 2)); }
});
/** a flat shape on the ground with soft corners */
function patch(pts, y, mat, tile) {
  const shape = new THREE.Shape(new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0, z)), true).getPoints(90).map((o) => new THREE.Vector2(o.x, -o.z)));
  const g = new THREE.ShapeGeometry(shape), p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / tile, p.getY(i) / tile);
  const m = new THREE.Mesh(g.rotateX(-PI / 2), mat); m.position.y = y; m.receiveShadow = true;
  return m;
}
const around = (x, z, r, wave = 0) => Array.from({ length: 16 }, (_, k) => { const a = k / 16 * TAU, d = r * (1 + wave * sin(a * 3 + 1)); return [x + cos(a) * d, z + sin(a) * d]; });

/** the ball alone, as the city shows it */
export function golfBall(R, detail = 26) {
  const m = new THREE.Mesh(ballGeometry(R, detail), new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.38, clearcoat: 0.6, clearcoatRoughness: 0.25 }));
  m.castShadow = m.receiveShadow = true;
  return m;
}

export function createGolf(scene, building, goal, detail = 1) {
  const { golf, grid } = building, R = golf.radius, home = [golf.x ?? 0, grid.levels.at(-1) + R, golf.z ?? 0], all = new THREE.Group(), greens = {};
  const std = (color, roughness = 0.9, more) => new THREE.MeshStandardMaterial({ color, roughness, ...more });
  const ball = golfBall(R, detail > 0.6 ? 44 : 26); ball.position.set(...home);
  scene.add(ball, all);
  const offset = (k) => ({ polygonOffset: true, polygonOffsetFactor: -k, polygonOffsetUnits: -k * 2 });
  const fair = std(0xffffff, 1, { map: grass('#6fa244', '#63963c', 5), ...offset(1) }), fine = std(0xffffff, 1, { map: grass('#8fd05c', '#7fc450', 9), ...offset(3) }), edge = std(0x4d7d30, 1, offset(2));
  const dark = new THREE.ShaderMaterial({ ...offset(4), uniforms: {}, vertexShader: 'varying vec2 q; void main(){ q = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying vec2 q; void main(){ float d = length(q); gl_FragColor = vec4(mix(vec3(0.004, 0.006, 0.003), vec3(0.05, 0.045, 0.03), smoothstep(0.55, 1.0, d)), 1.0); }' });
  const white = std(0xf6f3ea, 0.5), red = std(0xd8282c, 0.7, { side: THREE.DoubleSide }), stone = std(0xb8674a, 0.95);
  const flags = [];
  for (const [name, { x, z, r, hole, wall }] of Object.entries(golf.greens)) {
    const g = (greens[name] = new THREE.Group()), put = (geo, mat, px, py, pz) => { const m = new THREE.Mesh(geo, mat); m.position.set(px, py, pz); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
    const along = x ? [1, 0] : [0, 1], far = (x || z), on = (a, b) => [along[0] * a + along[1] * b, along[1] * a + along[0] * b]; // a: away from the tower, b: to the side
    g.add(patch([[10, -13], [24, -17], [40, -23], [far, -25.5], [far + 15, -22], [far + 21, -8], [far + 21, 8], [far + 15, 22], [far, 25.5], [40, 23], [24, 17], [10, 13], [9, 0]].map(([a, b]) => on(a, b)), 0.05, fair, 9));
    g.add(patch(around(x, z, r + 1.2, 0.02), 0.07, edge, 9), patch(around(x, z, r, 0.02), 0.09, fine, 6));
    const pit = new THREE.Mesh(new THREE.CircleGeometry(hole, 48).rotateX(-PI / 2), dark); pit.position.set(x, 0.12, z); g.add(pit);
    put(new THREE.TorusGeometry(hole + 0.1, 0.22, 8, 64).rotateX(PI / 2), white, x, 0.12, z);
    const [fx, fz] = on(far + hole + 1, 0); // the flag stands behind the hole: the ball would knock it over
    put(new THREE.CylinderGeometry(0.2, 0.26, 17, 12), white, fx, 8.5, fz); put(new THREE.SphereGeometry(0.45, 16, 12), white, fx, 17.1, fz);
    const cloth = new THREE.PlaneGeometry(7.4, 4.4, 14, 4).translate(3.7, 0, 0), flat = cloth.attributes.position.array.slice();
    for (let i = 0; i < flat.length; i += 3) flat[i + 1] *= 1 - flat[i] / 7.4 * 0.72;
    const m = put(cloth, red, fx + 0.1, 14.4, fz); flags.push({ m, flat });
    if (wall) {
      const w = wall.x1 - wall.x0, d = wall.z1 - wall.z0, cx = (wall.x0 + wall.x1) / 2, cz = (wall.z0 + wall.z1) / 2, r0 = seeded(31), bricks = [], m4 = new THREE.Matrix4(), rows = 4, high = wall.height / rows, long = 2.1;
      for (let k = 0; k < rows; k++) for (let u = -d / 2 - (k % 2) * long / 2; u < d / 2 - 0.05; u += long) { const a = max(-d / 2, u), b = min(d / 2, u + long); if (b - a > 0.2) bricks.push([cx, (k + 0.5) * high, cz + (a + b) / 2, w, high - 0.07, b - a - 0.07, r0(1.1, 0.78)]); }
      const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), stone, bricks.length), tint = new THREE.Color();
      bricks.forEach(([bx, by, bz, sx, sy, sz, t], i) => { mesh.setMatrixAt(i, m4.makeScale(sx, sy, sz).setPosition(bx, by, bz)); mesh.setColorAt(i, tint.setRGB(t, t, t)); });
      mesh.castShadow = mesh.receiveShadow = true; g.add(mesh); put(new THREE.BoxGeometry(w + 0.5, 0.35, d + 0.4), white, cx, wall.height + 0.1, cz); put(new THREE.BoxGeometry(w - 0.15, wall.height, d - 0.1), std(0xcfc4b0), cx, wall.height / 2, cz);
    }
    all.add(g);
  }
  const show = () => { for (const k in greens) greens[k].visible = k === goal; };
  show();
  let run = null, moves = false;
  const a = new THREE.Quaternion(), b = new THREE.Quaternion();
  return {
    ball,
    setGoal(next) { goal = next; show(); },
    setRun(next) { run = next?.ball ? next : null; if (!run) { ball.position.set(...home); ball.quaternion.identity(); } },
    /** true: it moves */
    pose(tick) {
      if (!run) return false;
      const T = run.ball.track, i = max(0, min(run.ticks ?? T.length / 7 - 1, floor(tick))), j = min(i + 1, run.ticks ?? i), k = min(1, tick - i), o = i * 7, q = j * 7;
      ball.position.set(...[0, 1, 2].map((n) => T[o + n] + (T[q + n] - T[o + n]) * k));
      ball.quaternion.copy(a.set(T[o + 3], T[o + 4], T[o + 5], T[o + 6]).slerp(b.set(T[q + 3], T[q + 4], T[q + 5], T[q + 6]), k));
      return (moves = abs(T[q] - T[o]) + abs(T[q + 1] - T[o + 1]) + abs(T[q + 2] - T[o + 2]) > 1e-4);
    },
    get moves() { return moves; },
    /** how fast it rolls on the ground, m/s; 0 in the air */
    rolling(tick) { if (!run || tick < 2) return 0; const T = run.ball.track, o = floor(min(tick, run.ticks)) * 7; return T[o + 1] < R + 0.7 && T[o + 1] > R - 2 ? sqrt((T[o] - T[o - 7]) ** 2 + (T[o + 2] - T[o - 5]) ** 2) * 60 : 0; },
    /** the wind in the flag */
    wave(s) {
      for (const { m, flat } of flags) if (m.parent.visible) { const p = m.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const x = flat[i * 3], y = flat[i * 3 + 1]; p.setZ(i, sin(x * 0.9 - s * 4.2 + y * 0.3) * x * 0.09); p.setY(i, y - x * 0.05 * (1 + sin(s * 1.3) * 0.4)); } p.needsUpdate = true; m.geometry.computeVertexNormals(); }
    },
    dispose() { for (const o of [ball, all]) { o.removeFromParent(); o.traverse((m) => { m.geometry?.dispose(); m.material?.map?.dispose(); m.material?.dispose(); m.dispose?.(); }); } },
  };
}
