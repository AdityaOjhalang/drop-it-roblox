// The course of the charges, worked out once per run: which dust, which pieces and which waves, where from, how fast, from when on. Pure data and
// no state: the pictures (smoke.js, bits.js, shock.js) are functions of these lists and the moment. Game values that look right.
import { seeded } from '../geo.js';
import { shockTime } from '../real.js';

const TAU = 0.21; // s: dust shot out stands nearly still after this [R: two thirds of the way in 0.2 s]
const FLOOR = 3.4;

/** Fire and soot only where a charge is, on its own floor. charges: [{ e, t, power, openings, nx, nz, size }]; high(x, z): is there a house; trees: [{ x, z, h }] */
export function planCourse({ charges, H, sunAt, trees = [], high = () => false, sky = false, tower = false, brick = false }) {
  const r = seeded(1811), puffs = [], bits = [], fires = [], holes = [], hx = H.size.w / 2, hz = H.size.d / 2;
  const puff = (o) => { puffs.push({ vx: 0, vy: 0, vz: 0, tau: 0.3, sink: 0.25, tone: 0.5, alpha: 0.6, life: 3, seed: r(), lit: 1, rank: r(), mx: 0, my: -900, mz: 0, tc: -99, ...o }); };
  /** a fireball: r metres at its greatest, thrown so far (dx, dy, dz), burn: seconds of fire, life: until its dust is gone, rise and wide: shape, small: no lamp of its own */
  const fire = (o) => fires.push({ dx: 0, dy: 0, dz: 0, burn: 0.6, life: 3, seed: r(), rise: 1, thick: 0.8, wide: 1, tongue: 0, rank: 0, small: false, lit: sunAt(o.x + (o.dx ?? 0) * 1.5, o.y + 2, o.z + (o.dz ?? 0) * 1.5), ...o });
  const FIRE = sky ? { up: 6.4, foot: 9 } : tower ? { up: 3.4, foot: 5.4 } : { up: 2.9, foot: 3.7 };
  const crowd = Math.min(1, 24 / Math.max(1, charges.length)); // very many charges share the dust
  for (const c of charges) {
    const { t, power, size } = c;
    // the fire: one ball for each side the charge looks out of; at the foot it also runs along the ground to both sides
    const foot = c.y < 7, middle = c.openings.length > 5, seen = sky ? (middle ? c.openings.map((o) => ({ ...o, k: 0.72 })) : [c.openings[0]]) : c.openings.filter((o) => o.k > 0.5);
    for (const o of seen) {
      const R = (foot ? FIRE.foot : FIRE.up) * o.k ** 0.5 * r(1.2, 0.84) * (0.8 + 0.2 * power) * (sky ? 1 : 0.7 + 0.3 * crowd), burn = (foot ? 0.85 : 0.62) * r(1.15, 0.88) * (sky ? 1 : 0.8), life = (sky ? (foot ? 7 : 9.5) : 3.2) * r(1.15, 0.85), clear = (sky && foot ? 2.8 : 1.35) * r(1.15, 0.85), side = r(0.35, -0.35), at = { x: o.x, z: o.z, t0: t + o.late, burn, life };
      fire({ ...at, y: Math.max(o.y, foot ? R * 0.3 : 0), r: R, life: clear, thick: 0.55, dx: (o.nx - o.nz * side) * R * 0.72, dy: R * r(0.24, 0.06), dz: (o.nz + o.nx * side) * R * 0.72, wide: foot ? 1.25 : 1.1 }); // its dust is soon gone: one must see the floor that was cut
      // dark smoke rolls out of the fire, goes up in front of the floors above, and at the foot to both sides; it leaves the cut free
      for (let i = 0, m = foot && sky ? 3 : 1; i < m; i++) { const k = R * r(0.78, 0.5), s = foot ? (sky ? [-1, 1, r(0.5, -0.5)][i] : r() < 0.5 ? -1 : 1) * r(1.6, 1.1) : r(0.8, -0.8), up = foot ? r(1.1, 0.5) : r(1.7, 1.15); fire({ ...at, t0: at.t0 + r(0.22, 0.08), y: Math.max(o.y, k * 0.5), r: k, dx: o.nx * R * r(1.3, 0.8) - o.nz * s * R, dy: up * R, dz: o.nz * R * r(1.3, 0.8) + o.nx * s * R, burn: 0.13, life: life * (sky ? 1 : 0.75) * r(1.1, 0.8), rise: foot ? 3.2 : 4.6, thick: 0.75, tongue: 2, small: true, rank: r(0.9) }); }
      if (foot) for (const s of [-1, 1]) { const k = R * r(0.68, 0.5); fire({ ...at, t0: at.t0 + r(0.07, 0.03), y: k * 0.35, r: k, dx: o.nx * R * r(1.25, 0.8) - o.nz * s * R * r(1.1, 0.7), dz: o.nz * R * r(1.25, 0.8) + o.nx * s * R * r(1.1, 0.7), dy: 0, burn: burn * 0.8, life: clear, thick: 0.6, rise: 0.5, wide: 1.3 }); }
    }
    // and out of the windows beside it, on this floor only: fingers of fire straight away from the wall, each of its own length
    if (sky && !middle) for (const o of c.openings.slice(1)) { const R = (foot ? 6.5 : 5) * r(1.1, 0.6), slant = r(0.35, -0.35); fire({ x: o.x, y: o.y, z: o.z, t0: t + o.late + r(0.05), r: R, dx: (o.nx - o.nz * slant) * R * 0.95, dy: r(0.28, 0.04) * R, dz: (o.nz + o.nx * slant) * R * 0.95, tongue: r(1, 0.8), burn: r(0.55, 0.36), life: r(1.2, 0.85), thick: 0.45, small: true, rank: r(0.9) }); }
    for (const [oi, o] of c.openings.entries()) {
      const [tx, tz] = [-o.nz, o.nx], turn = r(0.26, -0.26), cs = Math.cos(turn), sn = Math.sin(turn), dx = o.nx * cs - o.nz * sn, dz = o.nx * sn + o.nz * cs;
      const own = size * o.k * r(1.25, 0.72), V = (sky ? 82 : 62) * own ** 0.8, late = t + o.late + r(0.02), rise = r(0.12, -0.1) + (c.y < 7 ? 0.2 : 0.04), lit = sunAt(o.x + o.nx * 5, o.y, o.z + o.nz * 5), dark = r(0.5);
      const mouth = { mx: o.x + o.nx * 0.4, my: o.y, mz: o.z + o.nz * 0.4, tc: late };
      // what was a window is a burnt hole: soot round it, and thin smoke comes out for some seconds
      holes.push({ x: o.x, y: o.y, z: o.z, nx: o.nx, nz: o.nz, cx: c.x, cz: c.z, w: o.w, h: sky ? 4.4 : o.h, t: late, k: sky ? 1 : o.k });
      for (let i = 0, m = Math.round(8 * crowd); i < m; i++) puff({ x: o.x + tx * r(o.w * 0.4, -o.w * 0.4), y: o.y + r(o.h * 0.4, -o.h * 0.1), z: o.z + tz * r(o.w * 0.4, -o.w * 0.4), vx: o.nx * r(3, 1), vy: r(1.8, 0.5), vz: o.nz * r(3, 1), tau: 0.8, t0: late + 0.7 + i * r(0.6, 0.35), r0: 0.35, r1: r(2.0, 1.1), life: r(3.4, 2), tone: r(1, 0.75), alpha: 0.26, sink: -1.2, lit: lit * 0.6 });
      // the flash in the opening
      puff({ ...mouth, x: o.x + o.nx * 0.5, y: o.y, z: o.z + o.nz * 0.5, t0: late, r0: (sky ? 3.4 : 2) * own + 0.8, r1: (sky ? 6 : 3.4) * own + 0.9, life: 0.1, tone: -1, alpha: (o.k > 0.6 ? 1 : 0.55) * (brick ? 0.6 : 1), rank: 0, sink: 0 });
      // the jet: from the mouth to the tip, thin and fast in front, thick and slow behind; it frays into fingers
      const fan = sky ? 0.9 : 1, fingers = Array.from({ length: 4 }, () => ({ a: r(0.42, -0.42) * fan, b: r(0.24, -0.16) * fan, k: r(1.2, 0.35), s: r(o.w * 0.42, -o.w * 0.42), h: r(o.h * 0.36, -o.h * 0.36) }));
      const n = Math.round((sky ? 40 : 50) * crowd * (0.45 + 0.55 * o.k));
      for (let i = 0; i < n; i++) {
        const f = fingers[i % 4], far = ((i + r()) / n) ** 0.85, v = V * f.k * (0.05 + 0.95 * far), wide = 0.10 + 0.10 * (1 - far), a = f.a + r(wide, -wide), b = f.b + rise + r(wide, -wide) * 0.8;
        const r1 = (0.6 + 1.5 * (1 - far) + r(0.8) * r()) * (0.75 + 0.45 * own) * (sky ? 1.25 : 1.1);
        puff({ ...mouth, x: o.x + tx * f.s - o.nx * 0.5, y: o.y + f.h, z: o.z + tz * f.s - o.nz * 0.5, vx: (dx + tx * a) * v, vy: b * v, vz: (dz + tz * a) * v, tau: TAU * r(1.2, 0.85), t0: late + 0.012 + r(0.03) * (1 - far),
          r0: 0.38 + 0.3 * (1 - far), r1, life: sky && c.y >= 7 ? r(1.3, 0.7) : (sky ? r(5, 2.2) : r(2.6, 1.2)) * (0.28 + 0.9 * (1 - far)), tone: Math.min(1, dark + r(0.45)), alpha: r(0.9, 0.6) * (1 - 0.25 * far), sink: r(1.3, 0.4), lit });
      }
      // pieces: concrete, dark steel and glass, most of them small
      for (let i = 0, m = Math.round((sky ? 7 : 16) * crowd * o.k); i < m; i++) {
        const glass = r() < (sky ? 0.5 : 0.3), a = r(0.5, -0.5), v = r(1, 0.25) ** 1.3 * (glass ? 34 : 40) * (0.7 + 0.4 * own), s = glass ? r(0.3, 0.07) : 0.05 + 0.34 * r() ** 3.2;
        bits.push({ x: o.x + tx * r(o.w * 0.45, -o.w * 0.45), y: o.y + r(o.h * 0.42, -o.h * 0.42), z: o.z + tz * r(o.w * 0.45, -o.w * 0.45), vx: (dx + tx * a) * v, vy: r(0.30, -0.16) * v, vz: (dz + tz * a) * v, t0: late + r(0.03), drag: glass ? (sky ? r(0.75, 0.4) : r(1.6, 0.7)) : sky ? r(0.5, 0.15) : r(0.8, 0.2), g: 9.8,
          sx: s * r(1.8, 0.8), sy: glass ? 0.012 : s * r(0.9, 0.4), sz: s, seed: r(), kind: glass ? 1 : 0, shade: glass ? 1 : brick && r() < 0.6 ? -r(0.5, 0.3) : r(0.3, 0.09), rank: r(), life: sky && s < 0.2 ? r(1.5, 0.7) : 0 }); // the small ones are gone before they hang in the sky as dots
      }
      // glowing bits: burning lumps with a short tail, few and thick, that fall in a bow and go dark
      for (let i = 0, m = Math.round((sky ? 9 : 5) * crowd * o.k); i < m; i++) { const a = r(0.9, -0.9), v = r(44, 14) * (sky ? 1 : 0.62), s = (sky ? 0.12 : 0.06) * r(2, 0.6); bits.push({ x: o.x, y: o.y, z: o.z, vx: (dx + tx * a) * v, vy: r(0.6, -0.15) * v, vz: (dz + tz * a) * v, t0: late, drag: r(1.5, 0.7), g: 9.8, sx: s, sy: s, sz: s, seed: r(), kind: 2, shade: r(2.6, 1.1), rank: r(), life: r(1.2, 0.5) }); }
      // the glass round it bursts outward in a ring, as the wave comes to it
      if (oi === 0) for (let i = 0, m = Math.round((sky ? 16 : 14) * crowd); i < m; i++) { const w = r(6.283), d = r(sky ? 11 : 5, 1.5), ca = Math.cos(w), sa = Math.sin(w), y = o.y + sa * d; if (y < 0.4) continue; const v = r(17, 6), s = r(0.42, 0.12); bits.push({ x: o.x + tx * ca * d, y, z: o.z + tz * ca * d, vx: o.nx * v + tx * ca * v * 0.7, vy: sa * v * 0.6, vz: o.nz * v + tz * ca * v * 0.7, t0: late + shockTime(d, power), drag: r(0.8, 0.4), g: 9.8, sx: s, sy: 0.012, sz: s * r(1.6, 0.7), seed: r(), kind: 1, shade: 1, rank: r(), life: sky ? r(1.5, 0.7) : 0 }); }
      if (oi === 0 && c.y < 7) {
        // near the ground the push goes on flat over the square: a low roll of dust
        for (let i = 0, m = Math.round(90 * crowd); i < m; i++) {
          const a = r(1.25, -1.25), ca = Math.cos(a), sa = Math.sin(a), v = r(38, 9) * (0.6 + 0.5 * size), gx = o.nx * ca - o.nz * sa, gz = o.nx * sa + o.nz * ca;
          puff({ x: o.x + o.nx, y: r(0.4, 0.1), z: o.z + o.nz, vx: gx * v, vy: r(1.2, 0.1), vz: gz * v, tau: r(0.85, 0.5), t0: late + 0.02 + r(0.05), r0: 0.4, r1: r(2.4, 1.1), life: r(3.8, 2), tone: r(0.3), alpha: r(0.7, 0.4), sink: 0.1, mx: 0.6, lit: sunAt(o.x + gx * 14, 1, o.z + gz * 14) });
        }
      }
    }
  }

  // ---------------- the waves: charges that belong together (one floor within half a second) push the town as one
  const waves = [];
  for (const c of [...charges].sort((a, b) => a.t - b.t)) {
    const w = waves.find((o) => c.t - o.t < 0.42 && Math.hypot(c.x - o.x, c.y - o.y, c.z - o.z) < 26);
    if (w) w.power = Math.min(1.7, w.power + 0.09 * c.power); else waves.push({ x: c.x, y: c.y, z: c.z, t: c.t, power: c.power * 0.95 });
  }
  waves.sort((a, b) => b.power - a.power); waves.length = Math.min(6, waves.length); waves.sort((a, b) => a.t - b.t);
  // a low ring of dust that the wave from the foot drives over the square
  const foot = sky && waves.filter((w) => w.y < 7).sort((a, b) => b.power - a.power)[0];
  if (foot) for (let i = 0; i < 420; i++) {
    const a = i * 2.39996, ca = Math.cos(a), sa = Math.sin(a), v = r(66, 50) * (0.93 + 0.07 * Math.sin(a * 5)), x = ca * hx * 1.15, z = sa * hz * 1.15;
    puff({ x, y: r(0.7, 0.1), z, vx: ca * v, vy: r(0.8), vz: sa * v, tau: r(1, 0.8), t0: foot.t + 0.05 + r(0.06), r0: 0.5, r1: r(4.6, 2.8), life: r(3, 1.6), tone: r(0.2), alpha: r(0.5, 0.3), sink: 0.1, mx: 0.6, lit: sunAt(x + ca * 30, 1, z + sa * 30) });
  }
  /** the first charge that is felt here: [when, how strong] */
  const first = (x, y, z, reach) => { let best = null; for (const c of charges) { const d = Math.hypot(c.x - x, c.y - y, c.z - z); if (d > reach) continue; const w = c.t + shockTime(d, c.power), k = c.power * (1 - d / reach); if (!best || w < best[0]) best = [w, k]; } return best; };

  // dust that jumps off the front: thin sheets along the edges of the floors
  if (sky || H.size.h > 20) for (let y = sky ? FLOOR : 3.2; y < H.size.h - 1; y += sky ? FLOOR : 3.2) for (const [nx, nz] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) for (let u = -1; u <= 1; u += 3.1 / (nx ? hz : hx)) {
    const v = Math.max(-1, Math.min(1, u + r(0.1, -0.1))), x = nx ? nx * (hx + 0.15) : v * hx, z = nz ? nz * (hz + 0.15) : v * hz, w = first(x, y, z, 13);
    if (!w || r() > 0.4 + w[1]) continue;
    puff({ x, y: y - r(0.3), z, vx: nx * r(5, 1.5) * (0.4 + w[1]), vy: r(0.6, -0.6), vz: nz * r(5, 1.5) * (0.4 + w[1]), tau: 0.35, t0: w[0], r0: 0.25, r1: r(1.5, 0.7), life: sky ? r(1, 0.6) : r(2.2, 0.9), tone: r(0.2), alpha: 0.10 + 0.42 * w[1], sink: r(1.6, 0.6), lit: sunAt(x + nx, y, z + nz), mx: 0.45 });
  }
  // dust that jumps off the ground, in the instant the wave runs over it
  const R = sky ? 92 : 46;
  for (let i = 0, n = sky ? 2300 : 700; i < n; i++) {
    const a = i * 2.39996, d = 3 + (R - 3) * ((i + r()) / n) ** 0.62, x = Math.cos(a) * (hx * 0.8 + d), z = Math.sin(a) * (hz * 0.8 + d);
    if (high(x, z)) continue;
    const w = first(x, 0, z, R * 1.25); if (!w) continue;
    const ox = Math.cos(a), oz = Math.sin(a), k = w[1];
    puff({ x, y: 0.1, z, vx: ox * r(9, 2) * k, vy: r(sky ? 5 : 3.4, 0.7) * k, vz: oz * r(9, 2) * k, tau: 0.4, t0: w[0], r0: 0.3, r1: (sky ? r(5.5, 3.5) : r(2.0, 0.9)) * (0.6 + 0.7 * k), life: r(2.4, 1.0), tone: r(0.12), alpha: Math.min(sky ? 0.2 : 0.31, (sky ? 0.42 : 0.4) * k), sink: 0.35, mx: 0.62, lit: sunAt(x, 0.5, z) });
  }
  // leaves
  for (const q of trees) {
    const w = first(q.x, q.h * 0.6, q.z, 95); if (!w || w[1] < 0.12) continue;
    const l = Math.hypot(q.x, q.z) || 1;
    for (let i = 0, n = 6 + 26 * w[1]; i < n; i++) { const v = r(11, 3) * (0.35 + w[1]); bits.push({ x: q.x + r(1.8, -1.8), y: q.h * r(0.95, 0.4), z: q.z + r(1.8, -1.8), vx: q.x / l * v + r(1.5, -1.5), vy: r(2.5, -0.5), vz: q.z / l * v + r(1.5, -1.5), t0: w[0] + r(0.25), drag: r(1.6, 0.8), g: r(2.2, 1.2), sx: r(0.11, 0.06), sy: 0.004, sz: r(0.09, 0.05), seed: r(), kind: 3, shade: r(1, 0.5), rank: r() }); }
  }
  return { puffs, bits, fires, holes, waves };
}
