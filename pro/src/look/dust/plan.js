// The course of the demolition dust: a pure function of the run and the time, so slow motion, pause and going back
// show the same picture for the same moment. Game values only, made up to look right.
import { seeded } from '../geo.js';

// How big, fast and long: the numbers of the course in one place. [low house, 28 m and more, tower from 50 m]
const COURSE = {
  wind: [-1.25, 0.5], // m/s, a light breeze
  size: [1.0, 1.35, 2.7], // times the size of one roll of dust
  reach: [19, 25, 56], // m the front runs out
  climb: [0.58, 0.48, 0.25], // share of the house height the billows reach
  long: [1, 1.15, 1.45], // times how long the thick cloud holds
  clear: 2.8, // s: once the result shows, what is left of the thick cloud thins to 1/e in this time
};
const PATH = 14;
const ease = (x) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };

/** A way along the ground from (x, z): where a house stands in it, it turns and goes on beside it. */
function way(high, x, z, dx, dz, length) {
  const points = new Float32Array((PATH + 1) * 2), step = length / PATH, turn = (x * 7 + z * 13) % 2 > 0 ? 1 : -1;
  points[0] = x; points[1] = z;
  for (let i = 1; i <= PATH; i++) {
    let gx = dx, gz = dz;
    for (const a of [0, 0.6, -0.6, 1.15, -1.15, 1.6, -1.6]) {
      const c = Math.cos(a * turn), s = Math.sin(a * turn);
      gx = dx * c - dz * s; gz = dx * s + dz * c;
      if (!high(x + gx * step * 1.6, z + gz * step * 1.6)) break;
    }
    if (high(x + gx * step, z + gz * step)) { gx = 0; gz = 0; }
    x += gx * step; z += gz * step;
    points[i * 2] = x; points[i * 2 + 1] = z;
  }
  return points;
}

/** null: nothing comes down, no dust. high(x, z): is a house in the way there? */
export function planDust(run, H, high) {
  const end = run.pose(run.ticks);
  let dropped = 0, all = 0;
  H.bodies.forEach((b, i) => {
    const drop = Math.max(0, b.pos[1] - end[i * 7 + 1]), m = b.mass ?? 1;
    if (drop > 1.2) dropped += m * drop;
    all += m * Math.max(1, b.pos[1]) * 0.65;
  });
  const energy = Math.min(1, dropped / Math.max(1, all));
  const hits = run.events.filter((e) => e.type === 'impact' && e.y < 10 && e.strength > 0.22).sort((a, b) => a.tick - b.tick);
  if (energy < 0.04 || !hits.length) return null;
  const strength = Math.min(1, Math.pow(energy, 0.58));
  const isTower = H.size.h >= 50, halfW = H.size.w / 2, halfD = H.size.d / 2;
  const rnd = seeded(917), r = (a = 1, b = 0) => rnd(a, b);
  const fire = (run.fireTick ?? 0) / 60, endT = run.ticks / 60;

  // where the mass lands
  let sum = 0, cx = 0, cz = 0;
  const cum = hits.map((e) => { sum += e.strength; cx += e.x * e.strength; cz += e.z * e.strength; return sum; });
  cx /= sum; cz /= sum;
  let spanX = 0, spanZ = 0;
  for (const e of hits) { spanX += Math.abs(e.x - cx) * e.strength; spanZ += Math.abs(e.z - cz) * e.strength; }
  spanX = Math.max(halfW, (spanX / sum) * 1.7); spanZ = Math.max(halfD, (spanZ / sum) * 1.7);
  /** the impact at this share of all landed energy */
  const hitAt = (share) => {
    let lo = 0, hi = cum.length - 1;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (cum[mid] < share * sum) lo = mid + 1; else hi = mid; }
    return hits[lo];
  };
  const first = Math.max(fire + 0.7, hits[0].tick / 60);
  const main = Math.max(first, hitAt(0.35).tick / 60);

  const k = isTower ? 2 : H.size.h >= 28 ? 1 : 0, long = COURSE.long[k];
  const size = COURSE.size[k] * (0.7 + 0.3 * strength);
  const reach = COURSE.reach[k] * (0.5 + 0.5 * strength);
  const climb = H.size.h * COURSE.climb[k] * (0.5 + 0.5 * strength);
  const list = [];
  const add = (o) => list.push(Object.assign(o, { rank: (list.length * 0.61803398875) % 1 }));
  const N = isTower ? 420 : 360;
  for (let i = 0; i < N; i++) {
    const layer = i % 100 < 46 ? 0 : i % 100 < 84 ? 1 : 2; // front, billows, heart
    // spread evenly over the landed energy, so the cloud grows as long as storeys land
    const share = (i * 0.754877666) % 1, hit = hitAt(share);
    const t0 = Math.max(fire + 0.7, hit.tick / 60 + r(0.3, -0.08));
    const later = 0.72 + 0.4 * share; // what lands later is pressed out harder by all that is already there
    const grain = Math.pow(r(), 2.2); // many small, few large
    let x = cx * 0.35 + hit.x * 0.65, z = cz * 0.35 + hit.z * 0.65;
    const o = { layer, t0, alpha: 0, tone: r(0.34), y0: 0, climb: 0, r0: 0, r1: 0, tau: 1, reach: 0, hold: 0, fade: 1, count: 0, path: null, x, z, dx: 0, dz: 0, lift: 0 };
    if (layer === 0) {
      const a = r(Math.PI * 2);
      x = x * 0.4 + (cx + Math.cos(a) * spanX) * 0.6; z = z * 0.4 + (cz + Math.sin(a) * spanZ) * 0.6;
      let dx = (x - cx) / spanX + r(0.45, -0.45), dz = (z - cz) / spanZ + r(0.45, -0.45);
      const l = Math.hypot(dx, dz) || 1;
      dx /= l; dz /= l;
      o.reach = reach * later * r(1.25, 0.35);
      o.path = way(high, x, z, dx, dz, o.reach * 1.25);
      o.tau = r(1.5, 0.8); o.y0 = r(1.1, 0.5);
      o.climb = climb * r(0.34, 0.02); o.lift = 1.1;
      o.r0 = size * r(1.5, 0.8); o.r1 = size * (1.8 + 3.6 * grain);
      o.alpha = r(0.85, 0.5); o.hold = r(1.8, 0.8); o.fade = r(2.6, 1.4);
    } else if (layer === 1) {
      x += r(spanX, -spanX) * 0.7; z += r(spanZ, -spanZ) * 0.7;
      const dx = x - cx, dz = z - cz, l = Math.hypot(dx, dz) || 1;
      o.x = x; o.z = z; o.dx = dx / l + r(0.4, -0.4); o.dz = dz / l + r(0.4, -0.4);
      o.reach = reach * r(0.45, 0.08); o.tau = r(1.6, 0.9); o.y0 = r(2.0, 0.8);
      o.climb = climb * later * (0.08 + 0.92 * Math.pow(r(), 1.7)); o.lift = 0.25;
      o.r0 = size * r(1.6, 0.9); o.r1 = size * (1.7 + 3.8 * grain);
      o.alpha = r(0.8, 0.45); o.hold = r(2.2, 1.0); o.fade = r(3.0, 1.6);
    } else {
      x += r(spanX, -spanX) * 0.55; z += r(spanZ, -spanZ) * 0.55;
      o.x = x; o.z = z; o.dx = r(1, -1); o.dz = r(1, -1);
      o.reach = reach * 0.14; o.tau = 1.2; o.y0 = r(1.8, 0.6);
      o.climb = climb * r(0.3, 0.05);
      o.r0 = size * r(2.0, 1.2); o.r1 = size * r(4.0, 2.4);
      o.alpha = r(0.95, 0.65); o.hold = r(1.8, 0.9); o.fade = r(2.6, 1.5); o.tone = r(0.6, 0.2);
    }
    o.hold *= long; o.fade *= long;
    // the thick cloud: how long it counts as the landing cloud (it clears around the end of the run)
    o.count = Math.max(1.2, Math.min(endT + r(1.9, 1.2) - t0, (o.hold + o.fade * 1.1) * (isTower ? 2.2 : 1)));
    add(o);
  }

  // a thin haze stays over the pile, some of it for good
  for (let i = 0; i < 46; i++) {
    const x = cx + r(spanX, -spanX) * 1.25, z = cz + r(spanZ, -spanZ) * 1.25;
    add({ layer: 3, t0: main + r(1.4, -0.3), x, z, y0: r(2.6, 0.8), climb: climb * r(0.3, 0.05), r0: size * r(3.4, 2.2), r1: size * r(7.0, 4.0), alpha: r(0.2, 0.1) * (0.6 + 0.4 * strength), tone: r(0.25), phase: r(6.28), stays: i % 3 === 0 });
  }

  // dark smoke of the charges near the ground, turning pale as it mixes into the dust
  for (const e of run.events) {
    if (e.type !== 'blast' || e.y > (isTower ? 30 : 60)) continue;
    const dx = e.x, dz = e.z, l = Math.hypot(dx / halfW, dz / halfD) || 1;
    for (let k = 0; k < 2; k++) {
      add({ layer: 4, t0: e.tick / 60 + 0.45 + k * 0.2, x: e.x, z: e.z, y0: Math.max(0.8, e.y), dx: (dx / halfW / l) * r(4.5, 1.5) + r(1, -1), dz: (dz / halfD / l) * r(4.5, 1.5) + r(1, -1), climb: r(4.5, 1.5) * (1 + k), r0: size * r(1.2, 0.7), r1: size * r(3.2, 2.0), alpha: r(1.3, 0.9) / (1 + k * 0.4), tone: 1 });
    }
  }
  return { list, cx, cz, end: endT };
}

/** Puts particle p at time t into out; false when it is not there. water: smaller and shorter. */
export function dustAt(p, t, water, out, end = 1e9) {
  const age = t - p.t0;
  if (age <= 0) return false;
  const size = water ? 0.76 : 1, far = water ? 0.68 : 1, long = water ? 0.7 : 1;
  const wind = Math.max(0, age - 1.3), blown = wind - 2.5 * (1 - Math.exp(-wind / 2.5));
  const fadeIn = ease(age / (p.layer === 3 ? 2.5 : 0.35));
  let x, y, z, r, a, tone = p.tone;
  if (p.layer === 3) {
    r = (p.r0 + (p.r1 - p.r0) * (1 - Math.exp(-age / 6))) * size;
    x = p.x + Math.sin(age * 0.11 + p.phase) * 2.2 + COURSE.wind[0] * blown * 0.12;
    z = p.z + Math.cos(age * 0.09 + p.phase) * 1.6 + COURSE.wind[1] * blown * 0.12;
    y = p.y0 + p.climb * far * (1 - Math.exp(-age / 5));
    a = p.alpha * fadeIn * (p.stays ? 0.55 + 0.45 * Math.exp(-age / 14) : Math.exp(-age / (11 * long)));
  } else if (p.layer === 4) {
    const go = 1 - Math.exp(-age * 1.4);
    r = (p.r0 + (p.r1 - p.r0) * go + age * 0.18) * size;
    x = p.x + p.dx * go * far + COURSE.wind[0] * blown;
    z = p.z + p.dz * go * far + COURSE.wind[1] * blown;
    y = p.y0 + p.climb * go * far;
    a = p.alpha * fadeIn * Math.exp(-Math.max(0, age - 0.8) / (2.6 * long));
    tone = Math.max(0.1, 1 - age / 3.2);
  } else {
    const go = 1 - Math.exp(-age / (p.tau * 0.75));
    r = (p.r0 + (p.r1 - p.r0) * (1 - Math.exp(-age / 1.3)) + age * 0.22) * size;
    if (p.path) {
      const at = Math.min(PATH - 0.001, (go * far + Math.min(0.25, age * 0.018)) * (PATH / 1.25)), i = at | 0, f = at - i;
      x = p.path[i * 2] * (1 - f) + p.path[i * 2 + 2] * f;
      z = p.path[i * 2 + 1] * (1 - f) + p.path[i * 2 + 3] * f;
    } else {
      x = p.x + p.dx * p.reach * go * far; z = p.z + p.dz * p.reach * go * far;
    }
    x += COURSE.wind[0] * blown; z += COURSE.wind[1] * blown;
    // the front stays low while it is pressed out, then it climbs
    y = p.y0 + p.climb * far * (1 - Math.exp(-Math.max(0, age - p.lift) / 1.5)) + age * 0.12;
    y = Math.max(r * 0.28, y);
    a = p.alpha * fadeIn * Math.exp(-Math.max(0, age - p.hold * long) / (p.fade * long)) * Math.exp(-Math.max(0, t - end + 1) / COURSE.clear);
    // old dust spreads out into a veil, it does not stay behind as small balls
    const spread = Math.max(0, age - p.hold * long * 0.7);
    r *= 1 + spread * 0.1;
    a /= (1 + spread * 0.1) ** 3.2; // the same dust in more room
  }
  if (a < 0.006) return false;
  out.x = x; out.y = y; out.z = z; out.r = r; out.a = a * (water ? 0.85 : 1); out.tone = tone;
  return true;
}
