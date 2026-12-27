// The roof house of the Glass Tower with its mast, as it is seen while the tower comes down, and what hangs out of the corners that break off.
// The house's own crown is a clean box behind glass; under that glass stands this one: panels, louvres, a door, pipes, and a lower edge
// that is torn where it leaves the roof. It is never taken away: it falls, goes down into the dust and stays, half sunk, on the pile.
import * as THREE from 'three';
import { bar, box, merge, seeded } from '../geo.js';

const id4 = new THREE.Matrix4(), e4 = new THREE.Euler();
const put = (g, x, y, z, rx = 0, ry = 0, rz = 0) => g.applyMatrix4(id4.makeRotationFromEuler(e4.set(rx, ry, rz)).setPosition(x, y, z));

/** kit: plate, stub, bars, section of pieces.js and join, tint of index.js. like: a material of the house as it was before bodies.js changed it */
export function createCrown({ group, H, building, body, like, kit }) {
  const { plate, stub, bars, section, join, tint } = kit, r = seeded(6120), at = building.bodies[body].pos, own = H.parts.filter((p) => p.bd === body && p.roof), find = (m) => own.find((p) => p.m === m && p.k === 'box');
  const low = find('louvre'), high = find('skySpandrel'), top = low.c[1] - low.s[1] / 2, y1 = high.c[1] - high.s[1] / 2, y2 = high.c[1] + high.s[1] / 2, tip = Math.max(...own.filter((p) => p.k === 'cyl').map((p) => Math.max(p.a[1], p.b[1]))), knee = y2 + 5.8;
  const root = new THREE.Group(), mast = new THREE.Group(), show = (geo, material, to, name) => { const m = new THREE.Mesh(geo, material); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.name = name; to.add(m); return m; };
  // dust settles on it while the tower breaks, and the pale cloud all round lights what the sun does not reach
  const grey = { value: 0 };
  const dusted = (m) => {
    const first = m.onBeforeCompile, key = m.customProgramCacheKey();
    m.onBeforeCompile = (s, rd) => { first.call(m, s, rd); s.uniforms.wGrey = grey; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float wGrey;').replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.40, 0.39, 0.37) * (0.55 + 1.1 * sqrt(dot(diffuseColor.rgb, vec3(0.33)))), wGrey * 0.62);').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n  metalnessFactor *= 1.0 - 0.85 * wGrey;').replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix(roughnessFactor, 0.9, wGrey);').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance = totalEmissiveRadiance * (1.0 - wGrey) + diffuseColor.rgb * wGrey * 0.38;'); };
    m.customProgramCacheKey = () => `dusted-${key}`;
    return m;
  };
  const build = (parts, to, name, dy) => { const by = new Map(); for (const p of parts) (by.get(p.m) ?? by.set(p.m, []).get(p.m)).push(p); for (const [m, l] of by) { const g = merge(l.map((p) => ({ ...p, bd: -1, skin: 0, glass: 0 }))); g.translate(-at[0], -dy, -at[2]); show(g, dusted(like(m)), to, name); } };

  const parts = own.filter((p) => !p.glass && p !== high && p.m !== 'crownGlow' && p.m !== 'paintflat' && !(p.k === 'cyl' && p.a[0] === 0) && !(p.k === 'box' && p.c[1] > y2 + 3)).map((p) => (p.m === 'beltSteel' ? { ...p, t: 0x9a9c9a } : p));
  // the upper box: panels of sheet metal, no two quite alike, with a band of louvres and, on one side, a door
  const w = high.s[0] / 2, d = high.s[2] / 2, tall = y2 - y1, sheet = (a, b) => { const k = r(a, b); return new THREE.Color(k, k * 1.01, k * 1.0).getHex(); };
  parts.push(box(-w + 0.12, y1, -d + 0.12, w - 0.12, y2, d - 0.12, 'skySteel'));
  for (const [axis, sign] of [[0, 1], [0, -1], [2, 1], [2, -1]]) {
    const half = axis ? w : d, deep = axis ? d : w, n = 6, on = (u0, u1, a, b, out, m, t) => (axis ? box(u0, a, sign * (deep - 0.14), u1, b, sign * (deep + out), m, { t }) : box(sign * (deep - 0.14), a, u0, sign * (deep + out), b, u1, m, { t }));
    for (let k = 0; k < n; k++) {
      const u0 = (k / n * 2 - 1) * half + 0.05, u1 = ((k + 1) / n * 2 - 1) * half - 0.05, mid = y1 + tall * 0.52, door = axis && k === 1, vent = k === 3 || k === 4;
      if (door) { parts.push(on(u0 + 0.5, u1 - 0.5, y1 + 0.1, y1 + 2.4, -0.05, 'paintflat', 0x4a5a55), on(u0 + 0.38, u0 + 0.5, y1, y1 + 2.5, 0.05, 'galv', 0x9a9a96), on(u1 - 0.5, u1 - 0.38, y1, y1 + 2.5, 0.05, 'galv', 0x9a9a96), on(u0 + 0.38, u1 - 0.38, y1 + 2.4, y1 + 2.52, 0.05, 'galv', 0x9a9a96), on(u0, u1, y1 + 2.6, y2 - 0.35, 0, 'panel', sheet(0.62, 0.45))); continue; }
      parts.push(on(u0, u1, y1 + 0.08, mid - 0.05, r(0.02), 'panel', sheet(0.68, 0.42)));
      parts.push(vent ? on(u0 + 0.1, u1 - 0.1, mid + 0.2, y2 - 0.6, 0.03, 'louvre', 0x59605f) : on(u0, u1, mid + 0.05, y2 - 0.35, r(0.02), 'panel', sheet(0.68, 0.42)));
    }
    parts.push(on(-half * 0.95, half * 0.2, y1 + tall * 0.3, y1 + tall * 0.3 + 0.1, 0.12, 'galv', 0x8c8c88)); // a cable tray
  }
  // the roof of it: grey felt, a hatch, two fans, pipes
  parts.push(box(-w - 0.2, y2 + 0.12, -d - 0.2, w + 0.2, y2 + 0.3, d + 0.2, 'panel', { t: 0x55575a }), box(-w - 0.24, y2 + 0.2, -d - 0.24, w + 0.24, y2 + 0.42, -d + 0.02, 'crownGlow', { t: 0x8f999c }), box(-w - 0.24, y2 + 0.2, d - 0.02, w + 0.24, y2 + 0.42, d + 0.24, 'crownGlow', { t: 0x8f999c }));
  for (const [x, z, a, b, h] of [[-w * 0.55, -d * 0.45, 1.6, 1.2, 0.9], [w * 0.5, d * 0.55, 1.3, 1.3, 1.1], [w * 0.55, -d * 0.5, 0.8, 0.8, 0.35]]) parts.push(box(x - a, y2 + 0.3, z - b, x + a, y2 + 0.3 + h, z + b, 'louvre', { t: 0x6b7170 }));
  for (const [z, q, t] of [[d * 0.1, 0.14, 0x7d7f7c], [d * 0.18, 0.1, 0x8a5a44], [-d * 0.12, 0.18, 0x868a8a]]) parts.push(bar([-w * 0.9, y2 + 0.55, z], [w * 0.85, y2 + 0.55, z], q, 'galv', { t }), bar([w * 0.85, y2 + 0.55, z], [w * 0.85, y1 - 1.2, z + 0.4], q, 'galv', { t }));
  for (const s of [-1, 1]) parts.push(bar([s * w * 0.6, y1 - 0.3, d + 0.25], [s * w * 0.6, y2 + 0.2, d + 0.25], 0.13, 'galv', { t: 0x82857f }), bar([s * w * 0.68, top - 1.6, d + 0.3], [s * w * 0.68, y2 - 1, d + 0.3], 0.08, 'galv', { t: 0x7a4c39 }));
  parts.push(bar([0, y2, 0], [0, knee, 0], 0.42, 'beltSteel', { r1: 0.3, t: 0x9a9c9a }));
  build(parts, root, 'crown', at[1]);
  build([bar([0, knee, 0], [0, y2 + (tip - y2) * 0.52, 0], 0.3, 'beltSteel', { r1: 0.2 }), ...own.filter((p) => (p.k === 'cyl' && p.a[0] === 0 && p.a[1] > y2 + 3) || (p.k === 'box' && p.c[1] > y2 + 3))], mast, 'mast', knee);

  // ---------------- what a break looks like: concrete with a ragged edge, columns broken at different heights, bent steel
  const stone = like('broken'), steel = like('broken');
  stone.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb = vec3(1.0, 0.98, 0.94) * dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1)) * 3.0;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += diffuseColor.rgb * 0.42;'); };
  stone.customProgramCacheKey = () => 'crown-stone';
  steel.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb = vColor.rgb;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += diffuseColor.rgb * 0.42;'); };
  steel.customProgramCacheKey = () => 'crown-steel';
  const RUST = [0.40, 0.25, 0.18];
  /** a torn end, hanging down from y = 0, over an area 2w x 2d */
  function torn(w, d, deep, n) {
    const a = [], b = [];
    for (let k = 0; k < n; k++) {
      const u = (k + r()) / n * 4, side = Math.floor(u), f = (u % 1) * 2 - 1, x = side === 0 ? w : side === 2 ? -w : f * w, z = side === 1 ? d : side === 3 ? -d : f * d, turned = side % 2 ? 0 : Math.PI / 2, h = deep * r(1, 0.25);
      a.push(put(plate(r, r(3.4, 1.6), h * 2, 0.32, 0.5), x * 0.97, -h * 0.35, z * 0.97, Math.PI / 2 + r(0.25, -0.25), 0, turned)); // a wall broken off at its own height
      if (r() < 0.7) b.push(tint(put(bars(r, 4, 1.8, [0, -1, 0], -0.2, 0.7), x * 0.95, -h * 0.9, z * 0.95), ...RUST));
      if (r() < 0.4) b.push(tint(put(section(r, h * 2.4, 0.3, 1.1), x, -h * 0.8, z, r(0.4, -0.4), 0, Math.PI / 2 + r(0.5, -0.5)), 0.36, 0.36, 0.36));
    }
    for (let k = 0; k < 3; k++) a.push(put(plate(r, w * 2.05, d * 2.05, 0.4, 0.16), 0, -0.15 - k * 0.3, 0, r(0.05, -0.05), 0, r(0.05, -0.05)));
    for (let k = 0; k < n / 3; k++) a.push(put(plate(r, r(5, 2.5), r(4, 2), 0.34, 0.5), r(w * 0.6, -w * 0.6), -r(deep * 0.6), r(d * 0.6, -d * 0.6), r(0.5, -0.5), r(3), r(0.5, -0.5)));
    return [join(a), join(b)];
  }
  { const [a, b] = torn(low.s[0] / 2, low.s[2] / 2, 2.2, 22); for (const [g, m] of [[a, stone], [b, steel]]) show(g.translate(0, top - at[1] + 0.35, 0), m, root, 'crown'); }

  /** the lower and upper end of a corner that breaks off: slab edges, three column stumps, steel */
  const ends = Array.from({ length: 6 }, () => {
    const g = new THREE.Group(), [a, b] = torn(3.7, 3.7, 3, 11), more = [a], bent = [b];
    for (const [x, z] of [[-3.4, 3.2], [3.3, -3.3], [3.4, 3.4]]) { const l = r(5.5, 2); more.push(put(stub(r, l, 0.8, 0.8, 0.5), x, -l / 2, z, 0, 0, Math.PI / 2 + r(0.12, -0.12))); bent.push(tint(put(bars(r, 6, 1.6, [0, -1, 0], 0.1, 0.5), x, -l, z), ...RUST)); }
    for (let k = 0; k < 3; k++) { const l = r(7, 4); bent.push(tint(put(section(r, l, 0.42, 1.6), r(3.6, -3.6), -l * 0.36, r(3.6, -3.6), r(0.5, -0.5), r(3), Math.PI / 2 + r(0.6, -0.6)), 0.42, 0.4, 0.38)); }
    show(join(more), stone, g, 'corner'); show(join(bent), steel, g, 'corner'); group.add(g);
    return g;
  });
  group.add(root, mast);

  const joint = new THREE.Vector3(0, knee - at[1], 0), v = [0, 0, 0];
  return {
    pose(plan, run, tick) {
      grey.value = plan.falls ? Math.min(1, Math.max(0, (tick - plan.knocks[1] + 20) / 60)) : Math.min(1, Math.max(0, (at[1] - run.pose(Math.min(run.ticks, Math.round(tick)))[body * 7 + 1] - 20) / 60));
      const c = plan.crownAt(tick); root.position.set(...c.p); root.quaternion.set(...c.q);
      mast.position.copy(joint).applyQuaternion(root.quaternion).add(root.position); mast.quaternion.set(...c.mast);
      ends.forEach((g, k) => {
        const o = plan.corners[k]; g.visible = !!o && tick > o.t + 3; if (!g.visible) return;
        const i = o.foot, a = Math.min(run.ticks, Math.floor(tick)), p = run.pose(a), n = run.pose(Math.min(run.ticks, a + 1)), f = tick - Math.floor(tick); for (let m = 0; m < 3; m++) v[m] = p[i * 7 + m] + (n[i * 7 + m] - p[i * 7 + m]) * f;
        const q = plan.flex(i, v, tick); g.position.set(...v); g.quaternion.set(...q).multiply(new THREE.Quaternion(p[i * 7 + 3], p[i * 7 + 4], p[i * 7 + 5], p[i * 7 + 6]));
      });
    },
  };
}
