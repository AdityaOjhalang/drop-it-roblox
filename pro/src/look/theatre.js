// The old theatre for the eye, plain: columns, floors, brick walls that hang on the floors, and the front wall in its 16 pieces.
// Everything moves with the body it belongs to; the walls are cut into small fields, so that they come off piece by piece.
import * as THREE from 'three';
import { box, seeded } from './geo.js';

const BRICK = 0xd9b9a6, STONE = 0xf1e4c8;

export function theatreHouse(building, fallsOf) {
  const { x: xs, z: zs, levels, height: H, storeys: F } = building.grid, f0 = building.front, r = seeded(1911);
  const parts = [], members = new Map(), shade = (hex, k = 0.1) => new THREE.Color(hex).multiplyScalar(1 - r(k)).getHex();
  const floorOf = (y) => Math.max(0, Math.min(F - 1, levels.findIndex((l) => l > y + 0.05) - 1));
  const add = (p, bd, more) => parts.push({ ...p, id: null, f: floorOf(p.c[1] - p.s[1] / 2), bd, skin: 0, ...more });
  for (const m of building.members) members.set(m.id, { id: m.id, kind: m.kind, floor: m.storey, body: m.body });

  building.bodies.forEach((b, i) => {
    const [x, y, z] = b.pos;
    for (const p of b.kind === 'front' ? [] : b.parts) {
      const c = [x + p.pos[0], y + p.pos[1], z + p.pos[2]], [sx, sy, sz] = p.size;
      // roof: seen from above, also in the city
      const part = box(c[0] - sx / 2, c[1] - sy / 2, c[2] - sz / 2, c[0] + sx / 2, c[1] + sy / 2, c[2] + sz / 2, b.kind === 'slab' ? 'ceiling' : 'column', { t: shade(0xffffff) });
      add(part, i, b.kind === 'slab' ? { st: 'slab', f: b.storey, roof: +(y > levels[4] - 1) } : { st: 'column', id: b.member, f: b.storey });
    }
  });

  // ---------------- the brick walls round the house: each field hangs on the nearest floor above it on its side
  const slabs = building.bodies.map((b, i) => ({ b, i })).filter(({ b }) => b.kind === 'slab'), top = (z) => (z < zs[1] ? levels[F] : levels[4]);
  const owner = (x, y, z) => slabs.filter(({ b }) => Math.abs(b.pos[0] - x) <= b.size[0] / 2 + 0.6 && Math.abs(b.pos[2] - z) <= b.size[2] / 2 + 0.6 && b.pos[1] > y).sort((a, c) => a.b.pos[1] - c.b.pos[1])[0]?.i;
  const field = (x, z, along, len, y, h, roof, m = 'brick', t = BRICK) => {
    const bd = owner(x, y, z);
    if (bd === undefined) return;
    const a = along === 'x' ? [len, 0.3] : [0.3, len];
    add(box(x - a[0] / 2, y, z - a[1] / 2, x + a[0] / 2, y + h, z + a[1] / 2, m, { t: shade(t, 0.07), seam: 1 }), bd, { skin: 0.35 + r(0.6), roof });
  };
  const rows = Math.round(H / 1.125);
  const wall = (along, at, from, to, y0, y1) => {
    const n = Math.round((to - from) / 1.75), w = (to - from) / n;
    for (let y = y0; y < y1 - 0.1; y += H / rows) for (let k = 0; k < n; k++) {
      const u = from + (k + 0.5) * w, up = Math.round((y % H) / (H / rows)), hole = k % 4 === 2 && y > H && (up === 1 || up === 2);
      if (!hole) field(along === 'x' ? u : at, along === 'x' ? at : u, along, w + 0.005, y, H / rows + 0.005, +(y >= levels[4]));
    }
  };
  const x0 = xs[0] - 0.48, x1 = xs.at(-1) + 0.48;
  for (const x of [x0, x1]) for (let k = 0; k < zs.length - 1; k++) wall('z', x, zs[k] - (k ? 0 : 0.4), zs[k + 1] + (k === zs.length - 2 ? 0.35 : 0), 0, top(zs[k]));
  wall('x', zs[0] - 0.48, x0, x1, 0, levels[F]);
  wall('x', zs[1] + 0.35, x0, x1, levels[4], levels[F]); // the stage tower over the roof of the hall

  // ---------------- the front wall: piers, arches of windows, a door in the middle, bands of stone
  building.bodies.forEach((b, i) => {
    if (b.kind !== 'front') return;
    const [x, y, z] = b.pos, [w, h, d] = b.size, y0 = y - h / 2, y1 = y + h / 2, zf = z + d / 2, zb = z - d / 2, mid = b.strip === 1 || b.strip === 2;
    const put = (a, c, lo, hi, za, zc, m = 'render', t = STONE) => add(box(x + a, lo, za, x + c, hi, zc, m, { t: shade(t, 0.05) }), i);
    const door = b.storey === 0 && mid, sill = door ? y0 : y0 + 1.1, head = y1 - (door ? 0.8 : 1), holes = [-1.72, 1.72], half = door ? 1.05 : 0.85;
    let from = -w / 2;
    for (const c of holes) { put(from, c - half, y0, y1, zb, zf); from = c + half; }
    put(from, w / 2, y0, y1, zb, zf);
    for (const c of holes) {
      put(c - half, c + half, head, y1, zb, zf);
      if (!door) { put(c - half, c + half, y0, sill, zb, zf); put(c - half - 0.12, c + half + 0.12, sill - 0.14, sill, zf - 0.05, zf + 0.16, 'stone'); }
      put(c - half - 0.14, c + half + 0.14, head, head + 0.22, zf - 0.02, zf + 0.1, 'stone');
      put(c - 0.04, c + 0.04, sill, head, z - 0.03, z + 0.03, 'enamel', 0xffffff); put(c - half, c + half, (sill + head) / 2, (sill + head) / 2 + 0.07, z - 0.03, z + 0.03, 'enamel', 0xffffff);
    }
    put(-w / 2, w / 2, y1 - 0.3, y1 - 0.02, zf - 0.02, zf + 0.22, 'stone');
    for (const c of [-w / 2 + 0.3, 0, w / 2 - 0.3]) put(c - 0.26, c + 0.26, y0, y1 - 0.3, zf - 0.02, zf + 0.14, 'stone');
    if (b.storey === 1 && mid) { put(-w / 2, w / 2, y0 - 0.1, y0 + 0.22, zf, zf + 2.1, 'stone', 0xd8cbb2); for (const c of [-w / 2 + 0.06, w / 2 - 0.06]) put(c - 0.05, c + 0.05, y0 + 0.2, y0 + 1.1, zf, zf + 2.05, 'steel'); put(-w / 2, w / 2, y0 + 1.02, y0 + 1.1, zf + 2, zf + 2.08, 'steel'); }
    if (b.storey === 3) {
      put(-w / 2, w / 2, y1 - 0.02, y1 + 0.35, zb - 0.1, zf + 0.7, 'stone');
      put(-w / 2 + 0.2, w / 2 - 0.2, y1 + 0.35, y1 + (mid ? 1.7 : 1), zb + 0.1, zf + 0.1);
      if (mid) for (const c of [-1.9, 0, 1.9]) { put(c - 0.38, c + 0.38, y1 + 1.7, y1 + 3.1, zf - 0.6, zf + 0.25, 'stone'); put(c - 0.22, c + 0.22, y1 + 3.1, y1 + 3.6, zf - 0.4, zf + 0.05, 'stone'); }
    }
  });

  return { falls: fallsOf(parts), parts, members, windows: [], labels: [], levels, storey: H, size: { w: xs.at(-1) - xs[0], d: zs.at(-1) - zs[0] + 2.2, h: levels[F], roofTop: levels[F] + 1 }, xs, zs, bodies: building.bodies, core: { x: [0, 0], z: [0, 0] }, belts: null, style: 'old-theatre' };
}
