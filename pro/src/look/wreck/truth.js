// The picture says what the verdict says. What the simulation leaves inside the landing zone lies there as pieces too; what lies outside for the simulation
// may lie outside, a little further at most. Only small bits run out onto the street.
const { max, min } = Math;
/** where a piece of a body that ends at (bx, bz) comes to lie, if its own way would end at (x, z). big: its size in m, 0 for small bits */
export function keep(Z, bx, bz, big, x, z, rr) {
  const one = (u, lo, hi, b) => {
    const more = big ? -0.6 : 5, a = min(lo, b < lo ? b - 3 : lo) - more, c = max(hi, b > hi ? b + 3 : hi) + more, back = rr() ** 1.5 * 7 + (big ? min(2.5, big) / 2 : 0);
    return u < a ? min(a + back, (a + c) / 2) : u > c ? max(c - back, (a + c) / 2) : u;
  };
  return Z ? [one(x, Z.x0, Z.x1, bx), one(z, Z.z0, Z.z1, bz)] : [x, z];
}
/** 1 inside the zone, 0 outside: the slope of a heap ends there */
export const inside = (Z, x, z, deep = 5) => { if (!Z) return 1; const t = min(1, max(0, (max(Z.x0 - x, x - Z.x1, Z.z0 - z, z - Z.z1) + deep) / (deep + 2))); return 1 - t * t * (3 - 2 * t); };
export const zoneOf = (building, run) => building.zones?.[run.goal];
/** changes the speed v of a piece that starts at p so that it comes down on (x, z), or as near as it gets without a jerk. ground(x, z, s): how high its
    middle lies there. b: when it lands now. near, far: how much its speed may change, in m/s, close to the ground and high up
    Returns when it lands then, in s */
export function aim(p, v, drag, b, x, z, ground, near = 30, far = 15) {
  const g = 9.81 * drag, e = (s) => drag * (1 - Math.exp(-s / drag)), y = (s) => p[1] + (v[1] + g) * e(s) - g * s;
  for (let k = 0; k < 4; k++) {
    let G = ground(x, z, b); const top = v[1] > 0 ? drag * Math.log((v[1] + g) / g) : 0;
    if (y(top) < G + 0.1) { b = max(b, 0.75); G = max(ground(1e5, 1e5, b), min(G, p[1] + 2.4)); v[1] += (G - y(b)) / e(b); } // in the heap already
    else { let lo = top, hi = 14; for (let n = 0; n < 16; n++) { b = (lo + hi) / 2; if (y(b) <= G) hi = b; else lo = b; } }
    const dx = (x - p[0]) / e(b) - v[0], dz = (z - p[2]) / e(b) - v[2], most = p[1] - G < 9 ? near : far, f = min(1, most / (Math.hypot(dx, dz) || 1));
    if (k === 3) { v[0] += dx * f; v[2] += dz * f; } else if (f < 1) { x = p[0] + (v[0] + dx * f) * e(b); z = p[2] + (v[2] + dz * f) * e(b); }
  }
  v[1] += (ground(p[0] + v[0] * e(b), p[2] + v[2] * e(b), b) - y(b)) / e(b); // cut short on its way: onto what lies there
  return b;
}
