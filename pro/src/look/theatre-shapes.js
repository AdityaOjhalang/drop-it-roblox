// Stone, gold and cloth of the old theatre as ready geometry: walls with arches, columns, people of stone, masks, balusters, folds.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const { sin, cos, PI } = Math, V = (...a) => new THREE.Vector3(...a);
/** several shapes as one */
export const join = (list) => mergeGeometries(list.map((g) => { const o = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(o.attributes)) if (!['position', 'normal', 'uv'].includes(k)) o.deleteAttribute(k); return o; }));
export const at = (g, x, y, z, { rx = 0, ry = 0, rz = 0, s = 1 } = {}) => g.applyMatrix4(new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), Array.isArray(s) ? V(...s) : V(s, s, s)));

/** an opening: x of its middle, half its width, sill and top; arch: the top is round */
const outline = (path, { x, w, y0, y1, arch }) => { path.moveTo(x - w, y0); path.lineTo(x + w, y0); path.lineTo(x + w, arch ? y1 - w : y1); if (arch) path.absarc(x, y1 - w, w, 0, PI, false); else path.lineTo(x - w, y1); path.closePath(); return path; };
/** a wall from x0 to x1 with openings, d thick, its middle at z = 0 */
export function pierced(x0, x1, y0, y1, d, holes) {
  const s = new THREE.Shape([[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map((p) => new THREE.Vector2(...p)));
  for (const h of holes) s.holes.push(outline(new THREE.Path(), h));
  return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 9 }).translate(0, 0, -d / 2);
}
export const pane = (h) => new THREE.ShapeGeometry(outline(new THREE.Shape(), h), 9);
/** a flat stone frame round an opening */
export function surround(h, wide, d) {
  const s = outline(new THREE.Shape(), { ...h, w: h.w + wide, y0: h.y0, y1: h.y1 + wide });
  s.holes.push(outline(new THREE.Path(), { ...h, y0: h.y0 + 0.001 }));
  return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 9 });
}
/** any flat outline, d thick */
export const plate = (points, d) => new THREE.ExtrudeGeometry(new THREE.Shape(points.map((p) => new THREE.Vector2(...p))), { depth: d, bevelEnabled: false });
/** turned on a lathe: [radius, height] from the bottom up. fold: how deep its folds are at the bottom */
export function turned(profile, seg = 16, fold = 0, folds = 9) {
  const g = new THREE.LatheGeometry(profile.map((p) => new THREE.Vector2(...p)), seg), p = g.attributes.position, uv = g.attributes.uv, y0 = profile[0][1], y1 = profile.at(-1)[1];
  if (fold) for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), a = Math.atan2(z, x), k = 1 + fold * sin(a * folds) * (1 - (p.getY(i) - y0) / (y1 - y0)); p.setX(i, x * k); p.setZ(i, z * k); }
  for (let i = 0; i < p.count; i++) uv.setXY(i, uv.getX(i) * 6.28 * profile[0][0], p.getY(i));
  if (fold) g.computeVertexNormals();
  return g;
}
/** the shaft of a column with its flutes */
export function shaft(r0, r1, y0, y1, flutes = 16) {
  const g = new THREE.CylinderGeometry(1, 1, y1 - y0, flutes * 3, 1, true), p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const a = Math.atan2(p.getZ(i), p.getX(i)), r = (p.getY(i) > 0 ? r1 : r0) * (i % (flutes * 3 + 1) % 3 === 1 ? 0.9 : 1);
    p.setX(i, cos(a) * r); p.setZ(i, sin(a) * r); uv.setXY(i, uv.getX(i) * 6.28 * r0, p.getY(i));
  }
  g.computeVertexNormals();
  return g.translate(0, (y0 + y1) / 2, 0);
}
export const columnBase = (r) => join([new THREE.BoxGeometry(r * 2.9, 0.3, r * 2.9).translate(0, 0.15, 0), turned([[r * 1.4, 0.3], [r * 1.45, 0.4], [r * 1.36, 0.5], [r * 1.16, 0.56], [r * 1.24, 0.66], [r * 1.02, 0.74]], 20)]);
/** a bell with two rings of leaves and four curls, 0.85 high */
export function capital(r) {
  const list = [turned([[r, 0], [r * 1.06, 0.06], [r * 0.98, 0.12], [r * 1.02, 0.45], [r * 1.35, 0.7]], 16), new THREE.BoxGeometry(r * 2.9, 0.14, r * 2.9).translate(0, 0.78, 0)];
  for (let k = 0; k < 16; k++) { const a = (k / 8) * PI + (k > 7 ? PI / 8 : 0), up = k > 7; list.push(at(new THREE.ConeGeometry(r * 0.24, 0.34, 4), cos(a) * r * (up ? 1.22 : 1.12), up ? 0.52 : 0.26, sin(a) * r * (up ? 1.22 : 1.12), { ry: -a, rz: -0.42 })); }
  for (let k = 0; k < 4; k++) { const a = PI / 4 + (k * PI) / 2; list.push(at(new THREE.SphereGeometry(r * 0.27, 8, 6), cos(a) * r * 1.55, 0.62, sin(a) * r * 1.55)); }
  return join(list);
}
const limb = (a, b, r0, r1) => { const d = V(...b).sub(V(...a)), g = new THREE.CylinderGeometry(r1, r0, d.length(), 8); return g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.clone().normalize())).translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); };
const ball = (r, x, y, z, s = [1, 1, 1]) => at(new THREE.SphereGeometry(r, 12, 9), x, y, z, { s });
/** a figure in a long robe, 2.3 m high, that holds something. what: 'mask', 'lyre', 'torch', 'scroll', 'wreath' */
export function figure(what, turn = 0) {
  const up = what === 'torch' || what === 'wreath', list = [
    turned([[0.02, 0], [0.42, 0.01], [0.38, 0.35], [0.31, 0.85], [0.25, 1.2], [0.2, 1.38]], 36, 0.13, 11),
    ball(0.24, 0, 1.56, 0, [1, 1.15, 0.72]), ball(0.13, 0, 1.33, 0, [1.55, 0.5, 1.15]), limb([0, 1.75, 0], [0, 1.95, 0], 0.075, 0.065), ball(0.145, 0, 2.06, 0.01, [0.88, 1.12, 1]), ball(0.11, 0, 2.1, -0.13), ball(0.15, 0, 2.12, -0.02, [1.02, 0.8, 1.05]),
    limb([-0.23, 1.7, 0], [-0.36, 1.36, 0.08], 0.075, 0.06), limb([-0.36, 1.36, 0.08], [-0.16, 1.2, 0.3], 0.06, 0.045),
    // the cloth over one shoulder
    at(new THREE.TorusGeometry(0.31, 0.075, 6, 14, 4), 0, 1.5, 0.02, { rz: 0.9, s: [0.8, 1.1, 0.8] }), limb([-0.3, 1.32, 0.12], [-0.34, 0.45, 0.16], 0.09, 0.13),
    ...(up ? [limb([0.23, 1.7, 0], [0.45, 1.95, 0.05], 0.075, 0.06), limb([0.45, 1.95, 0.05], [0.42, 2.32, 0.1], 0.06, 0.045)] : [limb([0.23, 1.7, 0], [0.38, 1.4, 0.1], 0.075, 0.06), limb([0.38, 1.4, 0.1], [0.24, 1.42, 0.36], 0.06, 0.045)]),
  ];
  if (what === 'mask') list.push(ball(0.17, 0.24, 1.55, 0.42, [0.85, 1.15, 0.4]));
  if (what === 'torch') list.push(limb([0.42, 2.2, 0.1], [0.42, 2.62, 0.1], 0.03, 0.07), at(new THREE.ConeGeometry(0.1, 0.32, 7), 0.42, 2.78, 0.1));
  if (what === 'wreath') list.push(at(new THREE.TorusGeometry(0.19, 0.05, 6, 14), 0.42, 2.52, 0.1));
  if (what === 'scroll') list.push(limb([0.02, 1.36, 0.42], [0.42, 1.5, 0.36], 0.06, 0.06));
  if (what === 'lyre') list.push(at(new THREE.TorusGeometry(0.2, 0.035, 6, 12, 4.2), 0.12, 1.5, 0.4, { rz: -0.55 }), limb([-0.06, 1.68, 0.4], [0.3, 1.68, 0.4], 0.025, 0.025), ...[-0.06, 0, 0.06].map((x) => limb([0.12 + x, 1.32, 0.4], [0.12 + x, 1.68, 0.4], 0.008, 0.008)));
  return at(join(list), 0, 0, 0, { ry: turn });
}
/** a laughing or a weeping mask that looks along +z, 1 high: [gold, dark] */
export function mask(laughs) {
  const face = new THREE.SphereGeometry(0.5, 20, 14, 0, PI).scale(0.84, 1.08, 0.5), z = (x, y) => 0.5 * 0.5 * Math.sqrt(Math.max(0, 1 - (x / 0.42) ** 2 - (y / 0.54) ** 2));
  const bend = laughs ? 1 : -1, my = laughs ? -0.2 : -0.31;
  const gold = [face, ball(0.07, 0, 0, z(0, 0), [0.8, 1.7, 1]), at(new THREE.TorusGeometry(0.43, 0.05, 6, 24), 0, 0, 0, { s: [0.98, 1.24, 1] })];
  for (const s of [-1, 1]) gold.push(at(new THREE.TorusGeometry(0.12, 0.025, 5, 10, PI), s * 0.17, 0.16, z(0.17, 0.2) + 0.01, { rz: -s * bend * 0.25 }), ball(0.09, s * 0.23, -0.06, z(0.23, -0.06) - 0.03, [1, 1, 0.7]));
  const curve = new THREE.CatmullRomCurve3([-1, -0.5, 0, 0.5, 1].map((k) => { const x = k * 0.2, y = my + bend * 0.13 * k * k; return V(x, y, z(x, y) + 0.005); }));
  const dark = [new THREE.TubeGeometry(curve, 10, 0.045, 6), ...[-1, 1].map((s) => at(new THREE.SphereGeometry(0.075, 10, 7), s * 0.17, 0.14, z(0.17, 0.14) - 0.005, { rz: s * bend * -0.3, s: [1.25, 0.62, 0.4] }))];
  return [join(gold), join(dark)];
}
/** a heron with open wings, 2.6 high, that looks along +z */
export function heron() {
  const neck = new THREE.CatmullRomCurve3([V(0, 1.25, 0.2), V(0, 1.6, 0.5), V(0, 1.95, 0.32), V(0, 2.3, 0.3), V(0, 2.46, 0.5)]);
  const list = [ball(0.3, 0, 1.15, -0.05, [0.85, 0.85, 1.6]), new THREE.TubeGeometry(neck, 16, 0.075, 8), ball(0.11, 0, 2.47, 0.52, [0.8, 0.8, 1.3]), at(new THREE.ConeGeometry(0.05, 0.6, 6), 0, 2.44, 0.92, { rx: PI / 2 }), limb([0, 2.52, 0.42], [0, 2.55, 0.02], 0.03, 0.005), ...[-0.1, 0.1].map((x) => limb([x, 0, 0], [x, 1, -0.02], 0.04, 0.035)), at(new THREE.ConeGeometry(0.2, 0.6, 5), 0, 1.02, -0.65, { rx: -1.9 })];
  for (const s of [-1, 1]) for (let k = 0; k < 8; k++) { // each wing: eight feathers in a fan
    const a = 0.12 + k * 0.17, len = 1.75 - Math.abs(k - 3) * 0.13, x = cos(a) * len, y = sin(a) * len;
    list.push(at(new THREE.BoxGeometry(len, 0.2, 0.05), s * (0.2 + x / 2), 1.2 + y / 2, -0.1 - k * 0.015, { rz: s * a }));
  }
  return join(list);
}
export const baluster = (h) => turned([[0.09, 0], [0.09, 0.05], [0.05, 0.1], [0.1, h * 0.34], [0.06, h * 0.6], [0.045, h * 0.8], [0.09, h * 0.92], [0.09, h]], 8);
export const urn = () => join([turned([[0.26, 0], [0.26, 0.12], [0.1, 0.22], [0.12, 0.34], [0.42, 0.72], [0.44, 0.95], [0.3, 1.08], [0.34, 1.16], [0.2, 1.3], [0.06, 1.42], [0, 1.6]], 16)]);
/** a piece of hanging cloth from x0 to x1 and y0 to y1; the folds run on from piece to piece */
export function folds(x0, x1, y0, y1, z, deep = 0.14) {
  const n = 14, g = new THREE.PlaneGeometry(x1 - x0, y1 - y0, n, 2).translate((x0 + x1) / 2, (y0 + y1) / 2, z), p = g.attributes.position, uv = g.attributes.uv, c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), k = sin(x * 8.2) * 0.75 + sin(x * 19 + 1) * 0.25; p.setZ(i, z + k * deep); uv.setXY(i, x, p.getY(i)); c.fill(0.72 + 0.28 * k, i * 3, i * 3 + 3); }
  g.computeVertexNormals();
  return g.setAttribute('color', new THREE.BufferAttribute(c, 3));
}
/** the front of a balcony, round like a belly: along x from x0 to x1, the hall on +z */
export function belly(x0, x1, y0, h) {
  const s = new THREE.Shape(), n = 9; s.moveTo(0, 0);
  for (let i = 0; i <= n; i++) s.lineTo(0.14 + 0.3 * sin((i / n) * PI * 0.93) * (1.2 - 0.5 * (i / n)), (i / n) * h);
  s.lineTo(0, h); s.closePath();
  // the outline is (out, up); it is pushed along x
  const g = new THREE.ExtrudeGeometry(s, { depth: x1 - x0, bevelEnabled: false });
  return g.applyMatrix4(new THREE.Matrix4().makeBasis(V(0, 0, 1), V(0, 1, 0), V(-1, 0, 0))).translate(x1, y0, 0);
}
export { limb, ball };
