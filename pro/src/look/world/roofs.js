// What stands on the flat roofs of the offices round the Glass Tower: stair houses, fans, ducts, water tanks, solar panels, masts, a
// maintenance crane now and then. Only boxes and bars in paint, so all roofs together are one draw call.
import { box, bar } from '../geo.js';

const paint = (t) => ({ t });
const GREY = [0xb9bcbd, 0xa3a7a9, 0xc9c6bd, 0x8b9094], M = 'paintflat';

/** a wooden water tank on steel legs */
export function tank(add, x, y, z, s = 1) {
  for (const dx of [-1, 1]) for (const dz of [-1, 1]) add(bar([x + dx * 1.25 * s, y, z + dz * 1.25 * s], [x + dx * 1.15 * s, y + 2.6 * s, z + dz * 1.15 * s], 0.09 * s, M, paint(0x3b3f42)));
  for (const k of [-1, 1]) { add(bar([x - 1.2 * s, y + 0.2, z + k * 1.2 * s], [x + 1.2 * s, y + 2.4 * s, z + k * 1.2 * s], 0.045 * s, M, paint(0x3b3f42))); add(bar([x + k * 1.2 * s, y + 0.2, z - 1.2 * s], [x + k * 1.2 * s, y + 2.4 * s, z + 1.2 * s], 0.045 * s, M, paint(0x3b3f42))); }
  add(box(x - 1.7 * s, y + 2.5 * s, z - 1.7 * s, x + 1.7 * s, y + 2.72 * s, z + 1.7 * s, M, paint(0x4a4e50)));
  add({ ...bar([x, y + 2.7 * s, z], [x, y + 6.1 * s, z], 1.72 * s, 'wood', paint(0xe2bf9c)), seg: 24 });
  for (const k of [0.4, 1.3, 2.2, 3.0]) add({ ...bar([x, y + (2.7 + k) * s, z], [x, y + (2.78 + k) * s, z], 1.76 * s, M, paint(0x35302c)), seg: 20 });
  add({ ...bar([x, y + 6.1 * s, z], [x, y + 7.5 * s, z], 1.9 * s, 'wood', paint(0x8b8078)), r1: 0.06, seg: 24 });
}

/** a jib crane for the window cleaners at the edge of a roof */
function davit(add, x, y, z, sx) {
  add(box(x - 1.1, y, z - 1.4, x + 1.1, y + 1.3, z + 1.4, M, paint(0xd8b23c)));
  add(bar([x, y + 1.2, z], [x, y + 3.6, z], 0.2, M, paint(0xd8b23c)));
  add(bar([x - sx * 2.2, y + 3.3, z], [x + sx * 6.5, y + 4.5, z], 0.14, M, paint(0xd8b23c)));
  add(box(x - sx * 2.6 - 0.5, y + 2.9, z - 0.5, x - sx * 2.6 + 0.5, y + 3.7, z + 0.5, M, paint(0x4a4e50)));
}

/** one roof. hole: a part of it that is built over, [x0, z0, x1, z1] */
export function furnishRoof(add, r, x0, z0, x1, z1, y, hole = null) {
  const inHole = (x, z, m) => hole && x > hole[0] - m && x < hole[2] + m && z > hole[1] - m && z < hole[3] + m, taken = [];
  const spot = (w, d, edge = 1.6) => {
    for (let i = 0; i < 12; i++) {
      const x = x0 + edge + w / 2 + r() * Math.max(0, x1 - x0 - w - 2 * edge), z = z0 + edge + d / 2 + r() * Math.max(0, z1 - z0 - d - 2 * edge), m = Math.max(w, d) / 2 + 0.4;
      if (inHole(x, z, m) || taken.some(([a, b, c]) => Math.hypot(a - x, b - z) < c + m)) continue;
      taken.push([x, z, m]); return [x, z];
    }
    return null;
  };
  const size = (x1 - x0) * (z1 - z0), many = Math.max(1, Math.round(size / 700));
  const put = (n, w, d, fn) => { for (let i = 0; i < n; i++) { const p = spot(w, d); if (p) fn(p[0], p[1], GREY[(r() * 4) | 0]); } };
  put(1, 5, 4, (x, z, t) => { add(box(x - 2.4, y, z - 1.8, x + 2.4, y + 2.9, z + 1.8, M, paint(t))); add(box(x - 2.6, y + 2.9, z - 2, x + 2.6, y + 3.1, z + 2, M, paint(0x5b5f62))); add(box(x - 0.5, y, z + 1.8, x + 0.5, y + 2.1, z + 1.86, M, paint(0x39474f))); });
  put(many * 3, 3.4, 2.4, (x, z, t) => { // a box with a fan
    const h = 1.2 + r() * 0.8, w = 1 + r() * 0.6;
    add(box(x - w, y + 0.25, z - 1, x + w, y + 0.25 + h, z + 1, M, paint(t))); add({ ...bar([x, y + 0.25 + h, z], [x, y + 0.5 + h, z], 0.75, M, paint(0x3d4245)), seg: 12 });
  });
  put(many, 9, 1.6, (x, z, t) => { const l = r() < 0.5; add(box(x - (l ? 4.3 : 0.4), y + 0.5, z - (l ? 0.4 : 4.3), x + (l ? 4.3 : 0.4), y + 1.15, z + (l ? 0.4 : 4.3), M, paint(t))); });
  if (r() < 0.5) put(1, 12, 8, (x, z) => { for (let k = -2; k <= 2; k++) add({ ...box(x - 5, y + 0.55, z + k * 1.7 - 0.6, x + 5, y + 0.62, z + k * 1.7 + 0.6, M, paint(0x1d2b45)), rx: 0.42 }); });
  if (r() < 0.45) put(1, 4, 4, (x, z) => tank(add, x, y, z, 0.8 + r() * 0.3));
  if (r() < 0.6) put(1, 1.4, 1.4, (x, z) => { const h = 5 + r() * 5; add(bar([x, y, z], [x, y + h, z], 0.09, M, paint(0xc7c9c8))); for (const k of [0.6, 0.75, 0.9]) add(bar([x - 0.8, y + h * k, z], [x + 0.8, y + h * k, z], 0.035, M, paint(0xc7c9c8))); });
  if (r() < 0.25) { const s = r() < 0.5 ? 1 : -1; davit(add, s > 0 ? x1 - 3 : x0 + 3, y, z0 + 5 + r() * Math.max(1, z1 - z0 - 10), s); }
}
