// Four parked cars with a real outline, for streets in which the camera comes near: body with wheel arches, a cabin that leans in, rims, lamps.
// White parts take the colour of the instance. Used by props.js (option fine); the simple boxes stay for cars far away.
import * as THREE from 'three';
import { ConvexGeometry } from 'three/examples/jsm/geometries/ConvexGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const tint = (g, hex) => {
  if (g.index) g = g.toNonIndexed();
  const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv');
  return g;
};
const block = (x0, y0, z0, x1, y1, z1, hex) => tint(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), hex);
const PAINT = '#ffffff', GLASS = '#141c22', DARK = '#1a1c1e';

/** line: the upper edge of the body from the tail to the nose [x, y]. axles: x of the wheels. cabin: [back foot, back top, front top, front foot, y foot, y top] */
function car({ line, axles, cabin, w = 0.86, r = 0.33, low = 0.3, box = null }) {
  const s = new THREE.Shape(), a0 = r + 0.07;
  s.moveTo(line[0][0], low);
  for (const [x, y] of line) s.lineTo(x, y);
  s.lineTo(line.at(-1)[0], low);
  for (const x of [...axles].sort((a, b) => b - a)) { s.lineTo(x + a0, low); s.absarc(x, r, a0, -0.08, Math.PI + 0.08, false); s.lineTo(x - a0, low); }
  s.closePath();
  const bevel = 0.05, body = new THREE.ExtrudeGeometry(s, { depth: 2 * (w - bevel), bevelEnabled: true, bevelThickness: bevel, bevelSize: 0.035, bevelSegments: 1, curveSegments: 5 }).translate(0, 0, -(w - bevel));
  const out = [tint(body, PAINT), block(line[0][0] + 0.1, low - 0.08, -w + 0.1, line.at(-1)[0] - 0.1, low + 0.3, w - 0.1, DARK)];
  const hull = (b0, b1, f1, f0, y0, y1, z0, z1, hex) => tint(new ConvexGeometry([[b0, y0], [f0, y0], [b1, y1], [f1, y1]].flatMap(([x, y], i) => [-1, 1].map((k) => new THREE.Vector3(x, y, k * (i < 2 ? z0 : z1))))), hex);
  const [b0, b1, f1, f0, y0, y1] = cabin, z0 = w - 0.05, z1 = w - 0.2;
  out.push(hull(b0, b1, f1, f0, y0 - 0.02, y1, z0, z1, GLASS), hull(b1 - 0.03, b1 + 0.12, f1 - 0.12, f1 + 0.03, y1 - 0.02, y1 + 0.055, z1 + 0.02, z1 - 0.08, PAINT));
  const mid = (b1 + f1) / 2 - 0.05; // the post between the doors
  for (const k of [-1, 1]) out.push(tint(new ConvexGeometry([[mid - 0.05, y0, z0], [mid + 0.05, y0, z0], [mid - 0.05, y1, z1], [mid + 0.05, y1, z1]].flatMap(([x, y, z]) => [new THREE.Vector3(x, y, k * (z + 0.012)), new THREE.Vector3(x, y, k * (z - 0.03))])), PAINT));
  if (box) out.push(tint(new ConvexGeometry(box.flatMap(([x, y]) => [-1, 1].map((k) => new THREE.Vector3(x, y, k * (y > 1.5 ? w - 0.1 : w - 0.01))))), PAINT));
  for (const x of axles) for (const k of [-1, 1]) {
    out.push(tint(new THREE.CylinderGeometry(r, r, 0.22, 14).rotateX(Math.PI / 2).translate(x, r, k * (w - 0.12)), '#101112'));
    out.push(tint(new THREE.CylinderGeometry(r * 0.62, r * 0.62, 0.02, 10).rotateX(Math.PI / 2).translate(x, r, k * (w - 0.005)), '#8d9296'));
  }
  const back = line[0][0], nose = line.at(-1)[0], yb = line[1][1] - 0.3, yn = line.at(-2)[1] - 0.22;
  for (const k of [-1, 1]) { out.push(block(back - 0.045, yb, k * (w - 0.2) - 0.13, back + 0.04, yb + 0.15, k * (w - 0.2) + 0.13, '#8f1b16')); out.push(block(nose - 0.06, yn, k * (w - 0.22) - 0.15, nose + 0.045, yn + 0.13, k * (w - 0.22) + 0.15, '#e9e6da')); }
  out.push(block(back - 0.05, 0.42, -0.26, back + 0.02, 0.54, 0.26, '#d8d6cc'), block(nose - 0.02, 0.36, -0.42, nose + 0.05, 0.5, 0.42, DARK));
  return mergeGeometries(out);
}

export const fineCars = () => [
  car({ line: [[-2.16, 0.55], [-2.1, 0.94], [-1.5, 0.99], [0.95, 0.95], [1.95, 0.8], [2.16, 0.6]], axles: [-1.32, 1.34], cabin: [-1.62, -1.02, 0.18, 1.0, 0.96, 1.4] }),
  car({ line: [[-1.84, 0.5], [-1.86, 0.92], [-1.5, 0.98], [0.8, 0.95], [1.62, 0.82], [1.84, 0.58]], axles: [-1.16, 1.18], cabin: [-1.78, -1.42, 0.05, 0.86, 0.96, 1.45], w: 0.84, r: 0.31 }),
  car({ line: [[-2.2, 0.6], [-2.22, 1.02], [-1.9, 1.07], [0.95, 1.05], [1.98, 0.94], [2.22, 0.7]], axles: [-1.38, 1.38], cabin: [-2.14, -1.9, 0.2, 0.98, 1.05, 1.62], w: 0.91, r: 0.38, low: 0.36 }),
  car({ line: [[-2.36, 0.6], [-2.38, 1.1], [-2.0, 1.12], [1.5, 1.1], [2.12, 0.96], [2.3, 0.7]], axles: [-1.45, 1.42], cabin: [0.5, 0.52, 1.0, 1.66, 1.08, 1.86], w: 0.94, r: 0.36, low: 0.36, box: [[-2.36, 1.08], [0.7, 1.08], [-2.32, 1.96], [0.74, 1.96]] }),
];
