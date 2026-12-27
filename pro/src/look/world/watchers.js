// People who watch, far outside the zone: on the roof terrace of a house half a kilometre away, behind a railing and a barrier tape.
// They stand still; some hold up a phone. Nobody is ever nearer. All of them together are one draw call, the terrace is a second one.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { box, bar, merge, seeded } from '../geo.js';
import { TERRACE } from './terrace.js';


const tint = (g, hex) => { const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g; };
const V = (p) => new THREE.Vector3(...p);
/** a limb from a to b, thick at a, thinner at b, round ends */
function limb(a, b, ra, rb, hex) {
  const A = V(a), B = V(b), d = B.clone().sub(A), l = d.length(), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  const g = [new THREE.CylinderGeometry(rb, ra, l, 12, 1, true).translate(0, l / 2, 0), new THREE.SphereGeometry(ra, 12, 8), new THREE.SphereGeometry(rb, 12, 8).translate(0, l, 0)];
  return g.map((o) => tint(o.applyQuaternion(q).translate(...a), hex));
}
/** looks along +z, stands at 0. pose: 'stand' | 'phone' | 'point' | 'arms' (folded). cap: colour of a helmet or a cap, or null */
function person({ pose = 'stand', coat = '#2c3947', legs = '#23262b', hair = '#2b1f18', skin = '#b98a6b', cap = null, tall = 1.74, wide = 1, long = false }) {
  const out = [], s = 1.74, w = 0.185 * wide;
  for (const k of [-1, 1]) { // the weight is on one leg
    const f = k > 0 ? 0.05 : -0.03, foot = [k * 0.115, 0.07, f];
    out.push(...limb([k * 0.09, 0.92, 0], [k * 0.1, 0.5, 0.025 + f * 0.5], 0.092 * wide, 0.066, legs), ...limb([k * 0.1, 0.5, 0.025 + f * 0.5], foot, 0.064, 0.047, legs));
    out.push(tint(new THREE.SphereGeometry(0.06, 12, 8).scale(0.8, 0.62, 2.1).translate(k * 0.12, 0.04, f + 0.06), '#17181a'));
  }
  // hips, waist, chest and shoulders in one turned shape, flat from front to back
  const line = [[0, 0.80], [0.150, 0.81], [0.168, 0.90], [0.152, 1.04], [0.166, 1.18], [w * 1.02, 1.32], [w * 1.03, 1.375], [w * 0.8, 1.44], [w * 0.45, 1.49], [0.05, 1.53], [0, 1.53]].map(([r, y]) => new THREE.Vector2(r * (y < 1.2 ? wide : 1), y));
  if (long) line.splice(0, 3, new THREE.Vector2(0, 0.55), new THREE.Vector2(0.2 * wide, 0.56), new THREE.Vector2(0.172 * wide, 0.9));
  out.push(tint(new THREE.LatheGeometry(line, 20).scale(1.14, 1, 0.68), coat));
  out.push(...limb([0, 1.46, 0], [0, 1.56, 0.015], 0.056, 0.052, skin));
  out.push(tint(new THREE.SphereGeometry(0.106, 18, 14).scale(0.8, 1.16, 0.96).translate(0, 1.625, 0.02), skin));
  out.push(tint(new THREE.SphereGeometry(0.113, 18, 12, 0, 6.3, 0, cap ? 1.5 : 1.95).rotateX(cap ? 0 : -0.42).scale(cap ? 0.98 : 0.86, 1.12, 1).translate(0, 1.638, cap ? 0.01 : 0), cap ?? hair));
  if (long) out.push(tint(new THREE.SphereGeometry(0.1, 14, 10).scale(0.95, 1.5, 0.55).translate(0, 1.55, -0.065), hair));
  if (cap) out.push(tint(new THREE.CylinderGeometry(0.112, 0.126, 0.018, 20).scale(0.98, 1, 1.22).translate(0, 1.648, 0.03), cap));
  const arm = (k, elbow, hand) => out.push(...limb([k * w * 1.06, 1.365, 0], elbow, 0.068, 0.05, coat), ...limb(elbow, hand, 0.045, 0.034, coat), tint(new THREE.SphereGeometry(0.043, 10, 8).scale(0.85, 1.2, 0.7).translate(...hand), skin));
  if (pose === 'phone') {
    arm(-1, [-0.25, 1.24, 0.2], [-0.06, 1.56, 0.36]); arm(1, [0.25, 1.24, 0.2], [0.06, 1.56, 0.36]);
    out.push(tint(new THREE.BoxGeometry(0.155, 0.078, 0.01).translate(0, 1.6, 0.385), '#0c0d0f'));
  } else if (pose === 'point') { arm(-1, [-0.27, 1.12, -0.02], [-0.25, 0.88, 0.06]); arm(1, [0.32, 1.4, 0.24], [0.36, 1.5, 0.5]); }
  else if (pose === 'arms') { arm(-1, [-0.27, 1.13, 0.06], [0.08, 1.17, 0.19]); arm(1, [0.27, 1.12, 0.06], [-0.08, 1.12, 0.2]); }
  else { arm(-1, [-0.265, 1.11, -0.03], [-0.255, 0.86, 0.05]); arm(1, [0.265, 1.11, -0.02], [0.25, 0.86, 0.06]); }
  const all = mergeGeometries(out.map((g) => (g.index ? g.toNonIndexed() : g)));
  return all.scale(tall / s, tall / s, tall / s);
}

export function buildWatchers(M) {
  const out = new THREE.Group(), r = seeded(4711), { floor: Y } = TERRACE, parts = [], P = (t) => ({ t });
  // local: +z towards the tower. 20 m wide, 44 m long
  parts.push(box(-10, 0, -26, 10, Y - 0.02, 18, 'paintflat', P(0xb7a68c)));
  for (let y = 4; y < Y - 2; y += 3.6) for (const [a, b] of [[-9, -5.4], [-4.2, -0.6], [0.6, 4.2], [5.4, 9]]) { parts.push(box(a, y, 18, b, y + 2, 18.06, 'paintflat', P(0x2d3c49))); parts.push(box(a, y, -26.06, b, y + 2, -26, 'paintflat', P(0x2d3c49))); }
  parts.push(box(-10, Y - 0.02, -26, 10, Y, 18, 'paintflat', P(0x8d8578)));
  for (const [a, b, c, d] of [[-10, 17.7, 10, 18], [-10, -26, 10, -25.7], [-10, -26, -9.7, 18], [9.7, -26, 10, 18]]) parts.push(box(a, Y, b, c, Y + 0.45, d, 'paintflat', P(0xb7a68c)));
  // the railing at the edge, and a barrier tape two steps before it
  for (let x = -9.8; x <= 9.81; x += 1.4) parts.push(bar([x, Y + 0.4, 17.85], [x, Y + 1.12, 17.85], 0.022, 'paintflat', P(0x2f3437)));
  for (const y of [0.78, 1.12]) parts.push(bar([-9.8, Y + y, 17.85], [9.8, Y + y, 17.85], 0.024, 'paintflat', P(0x2f3437)));
  for (let x = -9; x <= 9.1; x += 3) { parts.push(bar([x, Y, 14.6], [x, Y + 1.0, 14.6], 0.028, 'paintflat', P(0xd9d5cc))); parts.push(bar([x, Y, 14.6], [x, Y + 0.04, 14.6], 0.19, 'paintflat', P(0x3a3d40))); }
  for (let x = -9, i = 0; x < 9; x += 0.3, i++) parts.push(box(x, Y + 0.9, 14.59, x + 0.3, Y + 0.98, 14.61, 'paintflat', P(i % 2 ? 0xf0ece2 : 0xc3342a)));
  const house = new THREE.Mesh(merge(parts, undefined, true), M.paintflat);
  house.castShadow = house.receiveShadow = false;
  const coats = ['#27313d', '#5a2f2a', '#3c4a3a', '#6b6252', '#1f2226', '#7a5a34', '#31455c', '#8c8273'], hairs = ['#1d1511', '#4a3220', '#7a5a36', '#2b2b2d', '#8d8a86'], skins = ['#c99a78', '#8a5f45', '#b98a6b', '#5d4030', '#d9ae8d'];
  const crowd = [], place = (x, z, turn, o) => crowd.push(person({ coat: coats[(r() * 8) | 0], hair: hairs[(r() * 5) | 0], skin: skins[(r() * 5) | 0], legs: r() < 0.5 ? '#22252b' : '#2f3a4a', tall: 1.6 + r() * 0.24, wide: 0.92 + r() * 0.2, long: r() < 0.25, ...o }).rotateY(turn).translate(x, Y, z));
  // in twos and threes with room between them; the middle, where the tower stands, stays free
  place(-4.3, 13.3, 0.1, { pose: 'phone' }); place(-3.72, 13.05, -0.12, { pose: 'arms' }); place(-2.7, 13.7, 0.2, { pose: 'stand', tall: 1.22, wide: 0.86 }); place(-2.25, 13.5, 0.05, { pose: 'stand', long: true });
  place(1.95, 13.6, -0.1, { pose: 'phone', tall: 1.7 }); place(2.62, 13.2, -0.2, { pose: 'point', tall: 1.8 });
  place(4.2, 13.4, 0.05, { pose: 'arms', cap: '#e8e3d5', coat: '#d07a22' }); place(5.0, 13.7, -0.25, { pose: 'stand', cap: '#e8e3d5', coat: '#d07a22' });
  place(-1.25, 13.9, 0.12, { pose: 'stand', tall: 1.66 }); place(3.25, 14.0, -0.1, { pose: 'phone', long: true });
  place(-6.4, 13.4, 0.15, { pose: 'stand' }); place(-7.1, 13.2, 0.1, { pose: 'phone' }); place(7.2, 13.2, -0.1, { pose: 'phone' });
  const people = new THREE.Mesh(mergeGeometries(crowd), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }));
  people.userData.crowd = true; // the film has people of its own there
  out.add(house, people);
  out.position.set(TERRACE.x, 0, TERRACE.z);
  out.rotation.y = Math.atan2(TERRACE.look[0], TERRACE.look[1]);
  return out;
}
