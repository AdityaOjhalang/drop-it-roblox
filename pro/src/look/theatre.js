// The old theatre for the eye. Outside: a rich front of warm stone and gold in its 16 pieces (theatre-front.js), plain brick for the rest.
// Inside: red seats, golden balconies, the painted ceiling, the big lamp, the curtain. Shapes: theatre-shapes.js, paint: theatre-paint.js.
// Walls and floors move with the body they belong to. What makes the hall has a number of its own and falls by itself: theatre-falls.js.
import * as THREE from 'three';
import { bar, box, raw, seeded } from './geo.js';
import { createFalls } from './theatre-falls.js';
import { theatreFront } from './theatre-front.js';
import { at, ball, belly, capital, folds, join, mask, shaft, turned } from './theatre-shapes.js';

const BRICK = 0xfff0e4, STONE = 0xe9cc9c, RED = 0x86161c, DARK = 0x4a1214, WALL = 0x8a2024, CREAM = 0xffe9c4;
const { PI, sin, cos, abs, min, max } = Math;

export function theatreHouse(building, fallsOf) {
  const { x: xs, z: zs, levels, height: H, storeys: F } = building.grid, r = seeded(1911);
  const parts = [], windows = [], own = [], members = new Map(), shade = (hex, k = 0.1) => new THREE.Color(hex).multiplyScalar(1 - r(k)).getHex();
  const floorOf = (y) => max(0, min(F - 1, levels.findIndex((l) => l > y + 0.05) - 1));
  const add = (p, bd, more) => parts.push({ ...p, id: null, f: p.c ? floorOf(p.c[1] - p.s[1] / 2) : 0, bd, skin: 0, ...more });
  for (const m of building.members) members.set(m.id, { id: m.id, kind: m.kind, floor: m.storey, body: m.body });

  building.bodies.forEach((b, i) => {
    const [x, y, z] = b.pos;
    for (const p of b.kind === 'front' || b.size[0] > 20 ? [] : b.parts) { // the wide roof of the hall: boards on trusses, further down
      const c = [x + p.pos[0], y + p.pos[1], z + p.pos[2]], [sx, sy, sz] = p.size;
      // roof: seen from above, also in the city
      const part = box(c[0] - sx / 2, c[1] - sy / 2, c[2] - sz / 2, c[0] + sx / 2, c[1] + sy / 2, c[2] + sz / 2, b.kind === 'slab' ? 'ceiling' : 'column', { t: shade(0xffe8c4) });
      add(part, i, b.kind === 'slab' ? { st: 'slab', f: b.storey, roof: +(y > levels[4] - 1) } : { st: 'column', id: b.member, f: b.storey });
    }
  });

  // ---------------- the brick walls round the house: each field hangs on the nearest floor above it on its side
  const slabs = building.bodies.map((b, i) => ({ b, i })).filter(({ b }) => b.kind === 'slab'), top = (z) => (z < zs[1] ? levels[F] : levels[4]);
  const owner = (x, y, z) => slabs.filter(({ b }) => abs(b.pos[0] - x) <= b.size[0] / 2 + 0.6 && abs(b.pos[2] - z) <= b.size[2] / 2 + 0.6 && b.pos[1] > y).sort((a, c) => a.b.pos[1] - c.b.pos[1])[0]?.i;
  const field = (x, z, along, len, y, h, roof) => {
    const bd = owner(x, y, z);
    if (bd === undefined) return;
    const a = along === 'x' ? [len, 0.3] : [0.3, len];
    add(box(x - a[0] / 2, y, z - a[1] / 2, x + a[0] / 2, y + h, z + a[1] / 2, 'oldBrick', { t: shade(BRICK, 0.12), seam: 1 }), bd, { skin: 0.35 + r(0.6), roof });
  };
  const rows = Math.round(H / 1.125);
  const wall = (along, at0, from, to, y0, y1) => {
    const n = Math.round((to - from) / 1.75), w = (to - from) / n;
    for (let y = y0; y < y1 - 0.1; y += H / rows) for (let k = 0; k < n; k++) {
      const u = from + (k + 0.5) * w, up = Math.round((y % H) / (H / rows)), hole = k % 4 === 2 && y > H && (up === 1 || up === 2);
      if (!hole) field(along === 'x' ? u : at0, along === 'x' ? at0 : u, along, w + 0.005, y, H / rows + 0.005, +(y >= levels[4]));
    }
  };
  const x0 = xs[0] - 0.48, x1 = xs.at(-1) + 0.48;
  for (const x of [x0, x1]) for (let k = 0; k < zs.length - 1; k++) wall('z', x, zs[k] - (k ? 0 : 0.4), zs[k + 1] + (k === zs.length - 2 ? 0.35 : 0), 0, top(zs[k]));
  wall('x', zs[0] - 0.48, x0, x1, 0, levels[F]);
  wall('x', zs[1] + 0.35, x0, x1, levels[4], levels[F]); // the stage tower over the roof of the hall
  /** a stone edge on the roofs */
  const edge = (a, b, c, d, y) => { const bd = owner((a + c) / 2, y - 0.4, (b + d) / 2); if (bd !== undefined) add(box(a, y - 0.1, b, c, y + 0.35, d, 'warmStone', { t: shade(STONE) }), bd, { skin: 0.6 + r(0.3), roof: 1, f: floorOf(y - 1) }); };
  for (let k = 0; k < 3; k++) { edge(xs[k], zs[0] - 0.7, xs[k + 1], zs[0] - 0.2, levels[F]); edge(xs[k], zs[1], xs[k + 1], zs[1] + 0.5, levels[F]); }
  for (const x of [x0, x1]) { edge(x - 0.25, zs[0] - 0.7, x + 0.25, zs[1] + 0.5, levels[F]); for (let k = 1; k < 4; k++) edge(x - 0.25, zs[k], x + 0.25, zs[k + 1], levels[4]); }

  theatreFront(building, { add, shade, windows, own });

  // ---------------- the hall: x from wall to wall, z from the curtain to the foyer
  const HX = 6, Z0 = -5.05, Z1 = 7.97, on = owner, roof = on(0, 15, -2.5), still = (p) => add(p, -1, { st: 'ground', f: 0 });
  /** a piece that falls by itself. kind: see theatre-falls.js; host: the body it hangs on; mid: its middle */
  const piece = (kind, host, mid, list) => { for (const p of list) add(p, 0, { own: own.length, st: 'decor', f: floorOf(mid[1] - 0.2), roof: +(kind === 'deck') }); own.push({ kind, host, at: mid }); };
  const gold = (...a) => box(...a, 'gilt', { t: shade(0xffffff, 0.12) }), gilt = (geo) => raw(geo, 'gilt', { t: shade(0xffffff, 0.08) });

  // red paper over a dark foot on the walls of hall and foyer
  const paper = (a, y, b, c, y1, d, t) => { const bd = on((a + c) / 2, y, (b + d) / 2); if (bd !== undefined) add(box(a, y, b, c, y1, d, t === RED || t === DARK ? 'hallPaper' : 'wallpaper', { t: shade(t, 0.06) }), bd, { f: floorOf(y) }); };
  for (let s = 0; s < 4; s++) for (const q of [-1, 1]) for (let k = 0; k < 4; k++) {
    const z = -6 + k * 3.5, a = q * 10.3, y = levels[s], bd = on(a, y + 2, z + 1.75);
    paper(min(a, a + q * 0.03), y + 1, z, max(a, a + q * 0.03), y + 4.05, z + 3.5, RED); paper(min(a, a + q * 0.05), y, z, max(a, a + q * 0.05), y + 1, z + 3.5, DARK);
    if (bd !== undefined) for (const [lo, hi] of [[1, 1.08], [3.9, 4.05]]) add(gold(a - 0.06, y + lo, z, a + 0.06, y + hi, z + 3.5), bd, { f: s, d: 1 });
  }
  for (let s = 0; s < 4; s++) for (let k = 0; k < 6; k++) { const x = -10.5 + k * 3.5; paper(x, levels[s], 11.4, x + 3.5, levels[s] + 4.05, 11.5, s ? RED : 0xc9a05c); }

  // carpet, tiles in the foyer, the stage with its row of lamps
  still(box(-10.3, 0, Z0, 10.3, 0.04, 8, 'velvet', { t: 0x5c1015 }));
  still(box(-10.3, 0, 8, 10.3, 0.04, 14, 'tile', { t: 0xffe9c8 }));
  still(box(-10.2, 0, -13.7, 10.2, 0.55, Z0 + 0.15, 'floor', { t: 0xe8c79a })); still(box(-HX, 0.02, Z0 + 0.15, HX, 0.62, Z0 + 0.3, 'gilt'));
  for (let k = 0; k < 11; k++) still(raw(ball(0.12, -5 + k, 0.62, Z0 + 0.42, [1, 0.8, 0.8]), 'bulb'));
  /** seat, back, a golden top, one arm */
  const chair = (list, x, y, z, turn) => {
    const c = cos(turn), s = sin(turn), b = (dx, dy, dz, w, h, d, m, t) => list.push({ k: 'box', c: [x + dx * c + dz * s, y + dy, z - dx * s + dz * c], s: [w, h, d], ry: turn, m, t: shade(t, 0.14) });
    b(0, 0.42, 0, 0.52, 0.14, 0.5, 'velvet', RED); b(0, 0.8, 0.27, 0.52, 0.72, 0.1, 'velvet', RED); b(0, 1.17, 0.27, 0.36, 0.09, 0.1, 'gilt', 0xffffff);
    b(0.29, 0.5, 0.03, 0.06, 0.34, 0.5, 'wood', 0x9a5a3a); b(0, 0.18, 0.05, 0.4, 0.36, 0.1, 'dark', 0xffffff);
  };
  // the stalls: rows in a bow, an aisle in the middle
  for (let k = 0; k < 11; k++) {
    const list = [], rad = 9 + k * 1.02;
    for (const q of [-1, 1]) for (let n = 0; n < 9; n++) { const a = (q * (0.75 + n * 0.62)) / rad, x = sin(a) * rad, z = -12.4 + cos(a) * rad; if (abs(x) < 5.75 && z < 7.4) chair(list, x, 0.04, z, a); }
    list.forEach(still);
  }

  // balconies on both sides and at the back, two floors
  for (const s of [0, 1]) {
    const y = levels[s + 1];
    /** the front of a balcony, its middle at x, z; it looks along `turn` */
    const rail = (x, z, turn, long) => {
      const g = (geo) => at(geo, x, y - 0.42, z, { ry: turn }), curls = [-0.5, 0, 0.5].map((k) => ball(k ? 0.13 : 0.2, k * long * 0.62, 0.52, 0.4, [1.2, 1, 0.45]));
      const bands = [[0, 0.1, 0.24], [1.1, 0.13, 0.3], [0.28, 0.05, 0.42], [0.82, 0.05, 0.42]].map(([v, h, out]) => new THREE.BoxGeometry(long, h, out).translate(0, v + h / 2, out / 2));
      piece('rail', on(x - sin(turn) * 0.5, y - 0.6, z - cos(turn) * 0.5), [x, y + 0.2, z], [raw(g(belly(-long / 2, long / 2, 0, 1.15)), 'warmStone', { t: shade(CREAM, 0.06) }), gilt(g(join([...bands, ...curls]))), raw(g(ball(0.13, -long / 2 + 0.05, 0.98, 0.5)), 'bulb')]);
    };
    for (const q of [-1, 1]) for (let k = 0; k < 8; k++) rail(q * HX, -5.1 + k * 1.72, (-q * PI) / 2, 1.72);
    for (let k = 0; k < 7; k++) rail(-5.15 + k * 1.717, Z1, PI, 1.717);
    for (const q of [-1, 1]) for (let k = 0; k < 2; k++) for (let n = 0; n < 4; n++) {
      const list = [], x = q * (6.95 + k * 1.15), z = -4.6 + n * 3.3;
      for (let m = 0; m < 3; m++) chair(list, x, y + k * 0.18, z + m * 0.68, (q * PI) / 2);
      piece('seats', on(x, y - 0.6, z + 0.7), [x, y + 0.5, z + 0.7], list);
    }
    for (let k = 0; k < 2; k++) for (let n = 0; n < 5; n++) {
      const list = [], x = -4.8 + n * 2.4, z = 9 + k * 1.1;
      for (let m = -1; m < 2; m++) chair(list, x + m * 0.66, y + k * 0.18, z, 0);
      piece('seats', on(x, y - 0.6, z), [x, y + 0.5, z], list);
    }
    for (const q of [-1, 1]) for (let k = 0; k < 4; k++) {
      const z = -3.4 + k * 3.45, x = q * (HX + 0.25), post = join([shaft(0.13, 0.11, 0.3, 3.6, 8), turned([[0.24, 0], [0.24, 0.12], [0.15, 0.3]], 10), at(capital(0.12), 0, 3.5, 0, { s: [1.2, 0.6, 1.2] })]);
      piece('post', on(x, y - 0.6, z), [x, y - 2.4, z], [gilt(at(post, x, y - 4.45, z))]);
    }
  }

  // round the stage: golden posts and an arch, red wall beside and over it
  const AX = 5.7, AY = 11.2, side = (q, k) => (k < 1 ? on(q * 8, 2, -4) : k < 3 ? on(q * 8, 6, -4) : roof);
  for (const q of [-1, 1]) for (let k = 0; k < 4; k++) {
    const y = 0.1 + k * 2.8, x = q * (AX + 0.45), post = join([shaft(0.27, 0.27, 0, 2.8, 10), turned([[0.36, 0], [0.4, 0.12], [0.34, 0.24]], 14), ball(0.2, 0, 1.4, 0.24, [1.3, 1.3, 0.5])]);
    piece('arch', side(q, k), [x, y + 1.4, Z0], [box(x - 0.45, y, Z0 - 0.25, x + 0.45, y + 2.8, Z0 + 0.2, 'warmStone', { t: CREAM }), gilt(at(post, x, y, Z0 + 0.3))]);
    for (const m of [0, 1]) { const a = (q < 0 ? -10.3 : AX + 0.9) + m * 1.85, v = k * 2.8; piece('plaster', side(q, k), [a + 0.925, v + 1.4, Z0], [box(a, v, Z0 - 0.08, a + 1.85, v + 2.8, Z0, 'hallPaper', { t: shade(WALL, 0.08) })]); }
  }
  for (let k = 0; k < 7; k++) {
    const x = -AX - 0.9 + (k + 0.5) * 1.886, h = 0.943;
    piece('arch', roof, [x, AY + 0.6, Z0], [box(x - h, AY, Z0 - 0.25, x + h, AY + 1.2, Z0 + 0.25, 'warmStone', { t: CREAM }), gold(x - h, AY - 0.05, Z0 + 0.2, x + h, AY + 0.2, Z0 + 0.5), gold(x - h, AY + 1.05, Z0 + 0.2, x + h, AY + 1.3, Z0 + 0.5), gilt(ball(0.3, x, AY + 0.62, Z0 + 0.3, [1.7, 1, 0.5]))]);
  }
  const [face, eyes] = mask(true).map((g) => at(g, 0, AY + 1.5, Z0 + 0.5, { s: 2 }));
  piece('lamp', roof, [0, AY + 1.6, Z0 + 0.5], [gilt(face), raw(eyes, 'dark')]);
  for (let k = 0; k < 12; k++) for (let n = 0; n < 3; n++) { const x = -10.3 + k * 1.717, y = AY + 1.2 + n * 1.72; piece('plaster', roof, [x + 0.858, y + 0.86, Z0], [box(x, y, Z0 - 0.08, x + 1.717, min(17.5, y + 1.72), Z0, 'hallPaper', { t: shade(WALL, 0.08) })]); }
  // the curtain: strips of red velvet with a golden hem, a short one over it
  for (let k = 0; k < 12; k++) for (let n = 0; n < 6; n++) {
    const x = -AX + k * 0.95, y = 0.62 + n * 1.77;
    piece('cloth', roof, [x + 0.475, y + 0.885, Z0 - 0.3], [raw(folds(x, x + 0.95, y, y + 1.77, Z0 - 0.3), 'velvet', { t: 0x96131c }), ...(n ? [] : [raw(folds(x, x + 0.95, y, y + 0.32, Z0 - 0.26), 'gilt')])]);
  }
  for (let k = 0; k < 6; k++) {
    const x = -AX + k * 1.9, low = AY - 1.1 - 0.25 * (k % 2);
    piece('cloth', roof, [x + 0.95, AY - 0.55, Z0 + 0.05], [raw(folds(x, x + 1.9, low, AY + 0.05, Z0 + 0.05, 0.1), 'velvet', { t: 0x7d0f17 }), raw(folds(x, x + 1.9, low - 0.2, low + 0.05, Z0 + 0.05, 0.12), 'gilt')]);
  }

  // the ceiling: painted boards under the roof
  for (let i = 0; i < 12; i++) for (let j = 0; j < 8; j++) {
    const w = 20.6 / 12, d = (8 - Z0) / 8, x = -10.3 + (i + 0.5) * w, z = Z0 + (j + 0.5) * d, g = new THREE.PlaneGeometry(w, d).rotateX(PI / 2), uv = g.attributes.uv;
    for (let k = 0; k < 4; k++) uv.setXY(k, (i + uv.getX(k)) / 12, (j + uv.getY(k)) / 8);
    piece('plaster', on(x, 15, z) ?? roof, [x, 17.46, z], [raw(at(g, x, 17.43, z), 'theatreSky'), box(x - w / 2, 17.435, z - d / 2, x + w / 2, 17.5, z + d / 2, 'warmStone', { t: 0xd8c8a8 })]);
  }
  // over it the roof: boards that fall in one by one, so that the hall opens; its trusses go down with it
  for (let i = 0; i < 10; i++) for (let j = 0; j < 8; j++) { const x = -10.45 + (i + 0.5) * 2.09, z = -6 + (j + 0.5) * 1.75; piece('deck', on(x, 15, z), [x, 17.8, z], [box(x - 1.05, 17.7, z - 0.88, x + 1.05, 18, z + 0.88, 'ceiling', { t: shade(0xe8dcc8, 0.18) })]); }
  for (const z of [-4.6, -2.5, -0.4, 2.4, 4.5, 6.6]) {
    const bd = on(0, 15, z), rod = (a, c, t) => add(bar([...a, z], [...c, z], t, 'steel', { t: 0x9a5a44 }), bd, { st: 'decor', f: 3 });
    rod([-10.4, 17.62], [10.4, 17.62], 0.1); rod([-10.4, 16.7], [10.4, 16.7], 0.09);
    for (let k = 0; k < 12; k++) { const x = -10.4 + k * 1.733; rod([x, k % 2 ? 16.7 : 17.62], [x + 1.733, k % 2 ? 17.62 : 16.7], 0.05); }
  }
  // the great lamp in its middle: three golden rings with lights
  const ly = 14.1, lz = 1.2, lamp = [bar([0, 17.4, lz], [0, ly, lz], 0.05, 'gilt'), gilt(at(turned([[0.02, -0.5], [0.2, -0.3], [0.1, -0.1], [0.3, 0.25], [0.12, 0.7], [0.2, 1], [0.05, 1.4]], 14), 0, ly, lz))];
  for (const [rad, y, n] of [[1.55, ly, 16], [1, ly + 0.75, 12], [0.5, ly + 1.35, 8]]) {
    lamp.push(gilt(at(new THREE.TorusGeometry(rad, 0.055, 6, 28), 0, y, lz, { rx: PI / 2 })));
    for (let k = 0; k < n; k++) {
      const a = (k / n) * PI * 2, x = cos(a) * rad, z = lz + sin(a) * rad;
      lamp.push(raw(ball(0.09, x, y + 0.24, z, [0.8, 1.5, 0.8]), 'bulb'), gilt(at(turned([[0.02, 0], [0.09, 0.05], [0.04, 0.14]], 7), x, y, z)), raw(ball(0.055, x, y - 0.16, z, [0.7, 1.7, 0.7]), 'enamel'));
      if (k % 2) lamp.push(bar([0, y + 0.75, lz], [x, y, z], 0.018, 'gilt'));
    }
  }
  piece('lamp', on(0, 15, lz) ?? roof, [0, ly + 0.5, lz], lamp);

  return { falls: fallsOf(parts), parts, members, windows, labels: [], levels, storey: H, size: { w: xs.at(-1) - xs[0], d: zs.at(-1) - zs[0] + 2.2, h: levels[F], roofTop: levels[F] + 1 }, xs, zs, bodies: building.bodies, core: { x: [0, 0], z: [0, 0] }, belts: null, style: 'old-theatre', own: createFalls(building, own) };
}
