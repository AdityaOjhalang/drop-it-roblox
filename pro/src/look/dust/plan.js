// The course of the demolition dust: a pure function of the run and the time, so slow motion, pause and going back
// show the same picture for the same moment. Game values only, made up to look right.
import { seeded } from '../geo.js';
import { isWreck, planWreck } from '../wreck/plan.js';
import { planConcrete } from '../wreck/concrete/plan.js';
import { concreteDust } from '../wreck/concrete/dust.js';
import { cloudHeight, dustFront, dustLeft, jetReach, jetSpeed } from '../real.js';

// How the dust runs is taken from real demolitions (../real.js). Here is only how much the game bends it,
// so that the street fits and the pile can be read. [low house, 28 m and more, tower from 50 m]
const COURSE = {
  reach: [0.9, 0.75, 0.4], // share of the real run of the front
  most: [0.6, 0.55, 0.25], // billows: greatest share of the house height
  hurry: 12, // the haze thins this many times faster than in life
  wind: [-1.25, 0.5], // m/s, a light breeze
  size: [1.0, 1.35, 2.7], // times the size of one roll of dust
  long: [1, 1.15, 1.45], // times how long the thick cloud holds
  clear: [1.0, 4.0], // s: once the result shows, the thick cloud thins to 1/e in this time: over the pile, and far from it
  high: { reach: 1.6, most: 0.32, size: 3.4, long: 3, n: 1100 }, // the glass tower, 150 m: the front runs through the streets as in life, between the houses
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

/** Round the glass tower the front is pressed into two streets: into the avenue on the right towards the square's far end, and into the side street on
 * the left. Where the mass lands -> the way of the front as [x, z] corners. The films ask it too: there the camera flees before it. */
export const STREETS = {
  avenue: (cx, cz) => [[cx + 22, cz + 16], [66, cz + 44], [70, Math.max(cz + 60, 75)], [70, 330]],
  side: (cx, cz) => [[cx - 22, cz * 0.4 - 14], [-52, -46], [-70, -47.5], [-330, -47.5]],
};
export const HIGH = COURSE.high;
/** the point `s` metres along these corners */
export function along(list, s) {
  let i = 0, l = 0;
  for (; i < list.length - 1; i++) { l = Math.hypot(list[i + 1][0] - list[i][0], list[i + 1][1] - list[i][1]); if (s <= l || i === list.length - 2) break; s -= l; }
  const k = Math.min(1, s / l);
  return [list[i][0] + (list[i + 1][0] - list[i][0]) * k, list[i][1] + (list[i + 1][1] - list[i][1]) * k];
}
/** how much comes down, 0 to 1 */
export function fallen(run, bodies) {
  const end = run.pose(run.ticks);
  let dropped = 0, all = 0;
  bodies.forEach((b, i) => {
    const drop = Math.max(0, b.pos[1] - end[i * 7 + 1]), m = b.mass ?? 1;
    if (drop > 1.2) dropped += m * drop;
    all += m * Math.max(1, b.pos[1]) * 0.65;
  });
  return Math.min(1, dropped / Math.max(1, all));
}
export const strengthOf = (energy) => Math.min(1, Math.pow(energy, 0.58));
/** what comes down and where: the hits, their middle, and the second of the first and of the main one */
export function landing(run, bodies) {
  const hits = run.events.filter((e) => e.type === 'impact' && e.y < 10 && e.strength > 0.22).sort((a, b) => a.tick - b.tick);
  if (!hits.length) return null;
  let sum = 0, cx = 0, cz = 0;
  const cum = hits.map((e) => { sum += e.strength; cx += e.x * e.strength; cz += e.z * e.strength; return sum; });
  /** the impact at this share of all landed energy */
  const hitAt = (share) => {
    let lo = 0, hi = cum.length - 1;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (cum[mid] < share * sum) lo = mid + 1; else hi = mid; }
    return hits[lo];
  };
  const first = Math.max((run.fireTick ?? 0) / 60 + 0.7, hits[0].tick / 60);
  // when most of it comes down at once, and where that lies: from there the streets fill. A house that comes down twice: the last time
  const high = (t) => { const p = run.pose(Math.max(0, t)); let e = 0; bodies.forEach((o, i) => { e += (o.mass ?? 1) * p[i * 7 + 1]; }); return e; };
  const list = [], lost = [];
  for (let t = 0; t <= run.ticks; t += 15) { list.push(high(t)); lost.push(list[Math.max(0, list.length - 4)] - list.at(-1)); }
  const best = Math.max(...lost); let k = lost.length - 1;
  while (lost[k] < best * 0.6) k--;
  while (k > 0 && lost[k - 1] > lost[k]) k--;
  const at = k * 15;
  let w = 0, x = 0, z = 0;
  for (const e of hits) if (e.tick > at - 10 && e.tick < at + 60) { w += e.strength; x += e.x * e.strength; z += e.z * e.strength; }
  const crash = { t: at / 60, x: w ? x / w : cx / sum, z: w ? z / w : cz / sum };
  return { hits, sum, crash, cx: cx / sum, cz: cz / sum, hitAt, first, main: Math.max(first, hitAt(0.35).tick / 60) };
}

/** null: nothing comes down, no dust. high(x, z): is a house in the way there? */
export function planDust(run, H, high, { seed = 917, n = 0 } = {}) {
  const energy = fallen(run, H.bodies);
  const land = landing(run, H.bodies);
  if (energy < 0.04 || !land) return null;
  const strength = strengthOf(energy);
  const isTower = H.size.h >= 50, halfW = H.size.w / 2, halfD = H.size.d / 2;
  const rnd = seeded(seed), r = (a = 1, b = 0) => rnd(a, b);
  const fire = (run.fireTick ?? 0) / 60, endT = run.ticks / 60;

  // where the mass lands
  const { hits, sum, cx, cz, crash, hitAt, first, main } = land;
  let spanX = 0, spanZ = 0;
  for (const e of hits) { spanX += Math.abs(e.x - cx) * e.strength; spanZ += Math.abs(e.z - cz) * e.strength; }
  spanX = Math.max(halfW, (spanX / sum) * 1.7); spanZ = Math.max(halfD, (spanZ / sum) * 1.7);

  const h0 = H.size.h, k = isTower ? 2 : H.size.h >= 28 ? 1 : 0, high_ = h0 > 100 ? COURSE.high : null, long = high_?.long ?? COURSE.long[k];
  const size = (high_?.size ?? COURSE.size[k]) * (0.7 + 0.3 * strength);
  const h = H.size.h, flow = { energy: strength, reach: high_?.reach ?? COURSE.reach[k] }, top = { energy: strength, most: high_?.most ?? COURSE.most[k] };
  const reach = dustFront(4, h, flow).r, climb = cloudHeight(4, h, top);
  const list = [];
  const add = (o) => list.push(Object.assign(o, { rank: (list.length * 0.61803398875) % 1 }));
  const N = n || high_?.n || (isTower ? 420 : 360);
  for (let i = 0; i < N; i++) {
    const layer = i % 100 < 46 ? 0 : i % 100 < 84 ? 1 : 2; // front, billows, heart
    // spread evenly over the landed energy, so the cloud grows as long as storeys land
    const share = (i * 0.754877666) % 1, hit = hitAt(share);
    const t0 = Math.max(fire + 0.7, hit.tick / 60 + r(0.3, -0.08));
    const later = high_ ? 0.15 + 1.05 * share : 0.72 + 0.4 * share; // what lands later is pressed out harder by all that is already there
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
      o.share = r(1.1, 0.3) * later;
      o.run = dustFront(14, h, flow).r * o.share;
      o.path = way(high, x, z, dx, dz, o.run);
      o.h = h; o.flow = flow; o.y0 = r(1.1, 0.5);
      o.climb = climb * r(0.34, 0.02); o.lift = 1.1; o.top = top; o.frac = r(0.34, 0.02);
      o.r0 = size * r(1.5, 0.8); o.r1 = size * (1.8 + 3.6 * grain);
      o.alpha = r(0.85, 0.5); o.hold = r(1.8, 0.8); o.fade = r(2.6, 1.4);
    } else if (layer === 1) {
      x += r(spanX, -spanX) * 0.7; z += r(spanZ, -spanZ) * 0.7;
      const dx = x - cx, dz = z - cz, l = Math.hypot(dx, dz) || 1;
      o.x = x; o.z = z; o.dx = dx / l + r(0.4, -0.4); o.dz = dz / l + r(0.4, -0.4);
      o.reach = reach * r(0.45, 0.08); o.tau = r(1.6, 0.9); o.y0 = r(2.0, 0.8);
      o.frac = Math.min(1.1, later * (0.1 + 0.9 * Math.pow(r(), 1.5))); o.h = h; o.top = top; o.lift = 0.25;
      if (high_) o.frac *= 1 - 0.8 * ease((Math.hypot(x + o.dx * o.reach - cx, z + o.dz * o.reach - cz) - 38) / 30); // far out it stays low: one alone over a roof looks as if that house burnt
      o.r0 = size * r(1.6, 0.9); o.r1 = size * (1.7 + 3.8 * grain);
      o.alpha = r(0.8, 0.45); o.hold = r(2.2, 1.0); o.fade = r(3.0, 1.6);
    } else {
      x += r(spanX, -spanX) * 0.55; z += r(spanZ, -spanZ) * 0.55;
      o.x = x; o.z = z; o.dx = r(1, -1); o.dz = r(1, -1);
      o.reach = reach * 0.14; o.tau = 1.2; o.y0 = r(1.8, 0.6);
      o.frac = r(0.3, 0.05); o.h = h; o.top = top;
      o.r0 = size * r(2.0, 1.2); o.r1 = size * r(4.0, 2.4);
      o.alpha = r(0.95, 0.65); o.hold = r(1.8, 0.9); o.fade = r(2.6, 1.5); o.tone = r(0.6, 0.2);
    }
    if (high_) o.alpha *= Math.min(1, share * 6); // the first few would stand there as single balls: the ring below comes first
    o.hold *= long; o.fade *= long;
    // the thick cloud: how long it counts as the landing cloud (it clears around the end of the run)
    o.count = Math.max(1.2, Math.min(endT + r(1.9, 1.2) - t0, (o.hold + o.fade * 1.1) * (isTower ? 1.6 : 1)));
    add(o);
  }

  // the first dust at its foot is one low ring, closed all round, its edge torn
  if (high_) for (let i = 0; i < 320; i++) {
    const u = seeded(seed + 100 + i), a = i * 2.39996, ca = Math.cos(a), sa = Math.sin(a), share = (0.03 + 0.35 * Math.sqrt((i * 0.618034) % 1)) * (0.94 + 0.05 * Math.sin(a * 5) + 0.04 * Math.sin(a * 11 + 1)), run14 = dustFront(14, h, flow).r * share, x = ca * halfW * 0.95, z = sa * halfD * 0.95;
    add({ layer: 0, kept: true, t0: first - 0.35 + u(0.3), alpha: u(0.6, 0.4), tone: u(0.2), y0: u(0.9, 0.4), climb: 0, r0: u(3, 2), r1: u(5.4, 4), tau: 1, reach: 0, hold: u(2.4, 1.7), fade: u(1.6, 1.1), count: 5, path: way(high, x, z, ca, sa, run14), x, z, dx: 0, dz: 0, lift: 0.8, share, run: run14, h, flow, top, frac: u(0.05, 0.01) });
  }

  // the streets of the glass tower: one front from house to house, on the ground, low at its head and higher behind it, so the fall stays in sight.
  // Between the avenue and the other side of the square the same front runs over the open ground: no lump that comes alone
  if (high_) {
    const own = seeded(seed + 3), u = (a = 1, b = 0) => own(a, b), run14 = dustFront(14, h, flow).r;
    const roll = (share, path) => {
      const grain = u();
      add({ layer: 0, lone: false, kept: true, street: true, t0: crash.t + u(0.25, -0.1), alpha: u(0.85, 0.5) * Math.min(1, strength * 1.3), tone: u(0.2), y0: u(1.4, 0.6), climb: 0, r0: u(3.0, 1.8), r1: 3.4 + 3.6 * grain, tau: 1, reach: 0, hold: u(3.8, 2.6), fade: u(2, 1.2), count: 6, path, x: path[0], z: path[1], dx: 0, dz: 0, lift: 0.2, share, run: run14 * share, h, flow, top, frac: u(0.42, 0.01) * (1.1 - share) + u(0.05) });
    };
    for (const street of Object.values(STREETS)) for (let i = 0; i < 180; i++) {
      const beside = (i + u()) / 90 - 1, share = (1 - 0.66 * u() ** 1.3) * (0.95 + 0.05 * Math.sin(beside * 7 + i % 3)), corners = street(crash.x, crash.z), path = new Float32Array((PATH + 1) * 2);
      for (let k = 0; k <= PATH; k++) { const [x, z] = along(corners, run14 * share * k / PATH), wide = Math.min(1, k / 3) * 11.5 * beside; path[k * 2] = x + (street === STREETS.avenue ? wide : 0); path[k * 2 + 1] = z + (street === STREETS.side ? wide : 0); }
      roll(share, path);
    }
    for (let i = 0; i < 230; i++) {
      const across = (i + u()) / 230, share = (1 - 0.7 * u() ** 1.4) * (0.86 + 0.05 * Math.sin(across * 17) + 0.03 * Math.sin(across * 41)), far = run14 * share, path = new Float32Array((PATH + 1) * 2);
      const x0 = crash.x + (across - 0.5) * 36, x1 = -62 + 124 * across, z0 = crash.z + 12;
      for (let k = 0; k <= PATH; k++) { const l = far * k / PATH, out = 1 - Math.exp(-l / 38); path[k * 2] = x0 + (x1 - x0) * out; path[k * 2 + 1] = z0 + Math.sqrt(Math.max(0, l * l - ((x1 - x0) * out) ** 2 * 0.55)); }
      roll(share, path);
    }
  }

  // a thin haze stays over the pile, some of it for good
  for (let i = 0; i < 46; i++) {
    const x = cx + r(spanX, -spanX) * 1.25, z = cz + r(spanZ, -spanZ) * 1.25;
    add({ layer: 3, t0: main + r(1.4, -0.3), x, z, y0: r(2.6, 0.8), climb: climb * r(0.3, 0.05), r0: size * r(3.4, 2.2), r1: size * r(7.0, 4.0), alpha: r(0.22, 0.12) * (0.6 + 0.4 * strength) * [1, 0.8, 0.22][k], tone: r(0.25), phase: r(6.28), stays: i % (k === 2 ? 6 : 3) === 0 }); // the big tower cloud must not veil its pile
  }

  // where a storey closes, the air in it shoots out of the openings and takes its dust along
  const broken = isWreck(H) && run.done ? planWreck(run, { bodies: H.bodies, grid: { levels: H.levels, x: H.xs, z: H.zs } }) : null;
  if (broken) {
    // the Glass Tower. Floor after floor, bay after bay: a hard, thin jet at every window row of a floor that closes, and its breath
    const low = (y) => ease((44 - y) / 22);
    // the crush front: where the upper part stands on the floors below. Air and dust shoot out all round at that one height, thick and fast; the
    // height moves down with the fall, and what came out hangs behind it and sinks
    const half = halfW;
    for (const f of broken.front) for (let n = 0; n < 8; n++) {
      if (f.y < 3 || (f.tick < broken.knocks[0] - 30 && n > 3)) continue;
      const side = (n + (f.tick >> 1)) % 4, [dx, dz] = [[0, 1], [1, 0], [-1, 0], [0, -1]][side], u = r(1.02, -1.02) * half, a = u / half * 0.45 + r(0.25, -0.25), v = Math.min(34, 13 + f.fall * 0.75) * r(1.1, 0.5), big = r() < 0.5;
      // not one even ring: some windows blow hard and far, others hardly, and each for a moment only; the weak ones trail down
      const at = Math.sin(Math.floor((u + half) / 3.2) * 12.99 + side * 7.3 + Math.floor(f.tick / 16 + side * 0.4) * 4.1) * 43.7, k = at - Math.floor(at); if (k < 0.3 && r() < 0.6) continue;
      const hard = 0.4 + 1.15 * k * k, trail = k < 0.55 && r() < 0.6;
      add({ layer: 5, t0: f.tick / 60 + r(0.03), x: f.x + dx * half * 0.8 + dz * u, z: f.z + dz * half * 0.8 + dx * u, y0: f.y + r(1.5, -3), dx: dx + dz * a, dz: dz + dx * a, v: v * hard * (big ? 0.6 : 1.1), r0: big ? r(2.8, 1.5) : r(1.6, 0.8), r1: (big ? r(8.8, 5) : r(5, 2.4)) * (0.72 + 0.45 * k), alpha: r(1.05, 0.65), tone: r(0.35), life: big ? r(1.7, 1.1) : r(1.2, 0.7), brief: big ? 2 : 1.4, sink: trail ? r(13, 7) : r(3.4, 1.2) });
    }
    // where the parts gap and where a corner breaks off
    for (const o of broken.seams) for (let n = o.corner ? 1 : 0; n < 2; n++) add({ layer: 5, t0: o.tick / 60 + r(0.12), x: o.x, z: o.z, y0: o.y + r(1.5, -1.5), dx: o.dx + r(0.3, -0.3), dz: o.dz + r(0.3, -0.3), v: r(16, 7) * (o.corner ? 0.6 : 1), r0: r(1.6, 0.9), r1: r(5, 2.8) * (o.corner ? 1.3 : 1), alpha: r(0.95, 0.55), tone: r(0.4), life: r(1.1, 0.6), brief: 1.2, sink: r(4, 2) });
    // and every floor that closes, at its windows
    for (const j of broken.jets) {
      const t0 = j.tick / 60, v = Math.max(9, jetSpeed(Math.max(4, j.fall), 64, 26)), a = r(0.5, -0.5), k = low(j.y);
      if (j.y < 4 || (k > 0.5 && r() < 0.5)) continue; // low down it is all one with the cloud
      add({ layer: 5, t0: t0 - 0.12, x: j.x, z: j.z, y0: j.y, dx: j.dx + j.dz * a * 0.7, dz: j.dz + j.dx * a * 0.7, v: v * r(1, 0.5), r0: r(1.4, 0.8), r1: r(4.6, 2.4), alpha: r(1, 0.6), tone: r(0.3), life: r(1.1, 0.6), brief: 1.3, sink: r(3, 1.2) });
      if (r() < 0.6) add({ layer: 5, t0: t0 + r(0.2, 0.04), x: j.x - j.dx * 2 + j.dz * r(3, -3), z: j.z - j.dz * 2 + j.dx * r(3, -3), y0: j.y - r(2, -1), dx: j.dx + j.dz * a, dz: j.dz + j.dx * a, v: v * r(0.6, 0.3), r0: r(2.6, 1.6), r1: r(7, 3.6), alpha: r(0.9, 0.5), tone: r(0.45, 0.1), life: r(1.6, 0.9), brief: 1.7, sink: r(3, 1.4) });
    }
  }
  const concrete = H.concrete && run.done ? planConcrete(run, H.concrete) : null; if (concrete) concreteDust(concrete, list, add, r);
  const floors = [];
  H.bodies.forEach((b, i) => { if (b.kind === 'slab') (floors[b.storey] ??= []).push(i); });
  const level = (s, pose) => floors[s].reduce((a, i) => a + (pose ? pose[i * 7 + 1] : H.bodies[i].pos[1]), 0) / floors[s].length;
  const shut = new Set();
  let before = run.pose(run.fireTick ?? 0);
  if (!broken && !concrete) for (let t = (run.fireTick ?? 0) + 6; t <= run.ticks; t += 6) {
    const now = run.pose(t);
    for (let s = 0; s < floors.length; s++) {
      if (!floors[s] || shut.has(s) || (s && !floors[s - 1])) continue;
      const tall = level(s) - (s ? level(s - 1) : 0), gap = level(s, now) - (s ? level(s - 1, now) : 0);
      if (gap > tall * 0.6) continue;
      shut.add(s);
      const y = (s ? level(s - 1, now) : 0) + gap * 0.5, was = level(s, before) - (s ? level(s - 1, before) : 0);
      if (y < 5) continue; // lower down it is all one with the cloud
      const v = jetSpeed((was - gap) * 10, H.size.w * H.size.d, 0.3 * 2 * (H.size.w + H.size.d) * tall);
      if (v < 3) continue;
      let x = 0, z = 0;
      for (const i of floors[s]) { x += now[i * 7]; z += now[i * 7 + 2]; }
      x /= floors[s].length; z /= floors[s].length;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        // several uneven ones side by side: a single one would hang there as a ball
        for (let m = isTower ? 1 : 3; m > 0; m--) {
          const off = isTower ? r(0.7, -0.7) : (m - 2) * 0.6 + r(0.28, -0.28), part = isTower ? 1 : r(1.05, 0.5), in_ = H.style === 'drum' ? Math.sqrt(1 - Math.min(0.8, off * off)) : 1;
          add({ layer: 5, t0: t / 60 + r(isTower ? 0.1 : 0.28), x: x + dx * halfW * 0.9 * in_ + dz * off * halfW, z: z + dz * halfD * 0.9 * in_ + dx * off * halfD, y0: y, dx, dz, v: v * r(1, isTower ? 0.55 : 0.3), r0: r(1.4, 0.8), r1: part * r(4.2, 2.4) * (isTower ? 1.3 : 0.8) * (y > 30 ? 1.7 : 1), alpha: (isTower ? 1 : 0.8) * r(0.85, 0.45) * (y > 30 ? 0.55 : 1), tone: 0 });
        }
      }
    }
    before = now;
  }

  // the falling storeys drag a curtain of dust that hangs behind and beside the house; its front stays clear to watch
  if (isTower && !broken && !concrete) {
    for (let s = 1; s < floors.length; s++) {
      if (!floors[s]) continue;
      let mark = level(s), last = mark;
      for (let t = (run.fireTick ?? 0) + 12; t <= run.ticks; t += 12) {
        const y = level(s, run.pose(t)), speed = (last - y) * 5;
        last = y;
        if (y < 8) break;
        if (mark - y < 7 || speed < 4) continue;
        mark = y;
        const side = r(1) < 0.5 ? -1 : 1, back = r(1) < 0.55;
        add({ layer: 5, t0: t / 60 + r(0.3), x: back ? r(halfW, -halfW) : side * halfW * 1.15, z: back ? -halfD * 1.25 : r(halfD * 0.4, -halfD), y0: y + r(5, 1), dx: back ? r(0.5, -0.5) : side, dz: back ? -1 : -r(0.5), v: r(7, 2), sink: 1.3, r0: r(3.6, 2.6), r1: r(9, 6), alpha: r(0.4, 0.24), tone: 0 });
      }
    }
  }

  // dust of the charges near the ground: a little greyer at first. The glass tower has its own (blast/course.js)
  if (!high_) for (const e of run.events) {
    if (e.type !== 'blast' || e.y > (isTower ? 30 : 60) || (H.concrete?.id === 'brick-house' && e.y > 4)) continue; // Brick House: up there they came through the closed side wall and hung on it like cotton
    const dx = e.x, dz = e.z, l = Math.hypot(dx / halfW, dz / halfD) || 1;
    for (let k = 0; k < 2; k++) {
      add({ layer: 4, t0: e.tick / 60 + 0.2 + k * 0.25, x: e.x, z: e.z, y0: Math.max(0.8, e.y), dx: (dx / halfW / l) * r(4.5, 1.5) + r(1, -1), dz: (dz / halfD / l) * r(4.5, 1.5) + r(1, -1), climb: r(1.6, 0.4) * (1 + k), r0: size * r(1.2, 0.7), r1: size * r(3.2, 2.0), alpha: r(0.9, 0.6) / (1 + k * 0.4), tone: 0.6 });
    }
  }
  /** how far the dust has come over the ground at time t: the street, cars and roofs turn pale that far */
  const ground = (t) => {
    const age = t - main;
    return age <= 0 ? { x: cx, z: cz, radius: 0, amount: 0 } : { x: cx, z: cz, radius: Math.max(spanX, spanZ) + dustFront(age, h, flow).r * 0.5, amount: strength * (1 - Math.exp(-age / 4)) };
  };
  // a slim tower of the middle height lies still long before its run ends: its cloud starts to thin by the landing, so the pile shows. The high one: when nearly all of it is down
  const clearFrom = isTower ? Math.min(endT, high_ ? hitAt(0.9).tick / 60 + 1 : main + 1.5) : endT;
  const plan = { list, cx, cz, spanX, spanZ, end: endT, clearFrom, ground, strength, crash, late: isTower ? main + 3.5 : Infinity, low: !!high_ };
  if (broken) { const o = broken.near(broken.S - 1, 0, 0) * 7 + 1, over = 8; plan.roof = Array.from({ length: Math.ceil(run.ticks / 6) + 1 }, (_, k) => run.pose(Math.min(run.ticks, k * 6))[o] + over); } // how high the house stands, every tenth of a second

  // a roll that ran off on its own would stay as one white ball on the square: it fades once it has left the others
  const q = {};
  for (const at of high_ ? [first + 0.8, first + 1.6, first + 2.4, endT - 3, endT, endT + 2] : [endT - 3, endT, endT + 2]) {
    const all = [];
    for (const p of list) if (p.layer < 3 && dustAt(p, at, false, q, plan)) all.push({ p, x: q.x, z: q.z, r: q.r, a: q.a });
    for (const o of all) {
      if (o.a < 0.05) continue;
      let near = 0;
      for (const n of all) if (n !== o && !n.p.lone && Math.hypot(o.x - n.x, o.z - n.z) < 13) near += n.a;
      if (near < 2 && !o.p.kept) o.p.lone = true;
    }
  }
  return plan;
}

/** Puts particle p at time t into out; false when it is not there. water: smaller and shorter. */
export function dustAt(p, t, water, out, plan) {
  plan = p.own ?? plan; // in a street every house has its own cloud
  const age = t - p.t0;
  if (age <= 0) return false;
  const size = water ? 0.76 : 1, far = water ? 0.68 : 1, long = water ? 0.7 : 1;
  const wind = Math.max(0, age - 1.3), blown = wind - 2.5 * (1 - Math.exp(-wind / 2.5));
  const fadeIn = ease(age / (p.layer === 3 ? 2.5 : p.life ? 0.1 : 0.35));
  let x, y, z, r, a, tone = p.tone;
  if (p.layer === 3) {
    r = (p.r0 + (p.r1 - p.r0) * (1 - Math.exp(-age / 6))) * size;
    x = p.x + Math.sin(age * 0.11 + p.phase) * 2.2 + COURSE.wind[0] * blown * 0.12;
    z = p.z + Math.cos(age * 0.09 + p.phase) * 1.6 + COURSE.wind[1] * blown * 0.12;
    y = p.y0 + p.climb * far * (1 - Math.exp(-age / 5));
    const left = dustLeft(age / long, COURSE.hurry);
    a = p.alpha * fadeIn * (p.stays ? 0.55 + 0.45 * left : 0.3 * Math.exp(-age / 30) + 0.7 * left);
  } else if (p.layer === 4) {
    const go = 1 - Math.exp(-age * 1.4);
    r = (p.r0 + (p.r1 - p.r0) * go + age * 0.18) * size;
    x = p.x + p.dx * go * far + COURSE.wind[0] * blown;
    z = p.z + p.dz * go * far + COURSE.wind[1] * blown;
    y = p.y0 + p.climb * go * far;
    a = p.alpha * fadeIn * Math.exp(-Math.max(0, age - 0.6) / (1.5 * long));
    tone = p.tone * Math.exp(-age / 1.5);
  } else if (p.layer === 5) {
    const out1 = jetReach(age, p.v) * far;
    r = (p.r0 + (p.r1 - p.r0) * (1 - Math.exp(-age / 1.1)) + age * 0.2) * size;
    x = p.x + p.dx * out1 + COURSE.wind[0] * blown;
    z = p.z + p.dz * out1 + COURSE.wind[1] * blown;
    y = Math.max(r * 0.3, p.y0 - age * age * (p.sink ?? 0.35)); // the hanging curtain sinks
    const above = plan?.roof ? Math.max(0, y + r * 0.5 - plan.roof[Math.min(plan.roof.length - 1, Math.max(0, Math.round(t * 10)))]) : 0;
    y -= above * 0.6; // the falling house draws it down: nothing stays in the air over the roof
    a = p.alpha * fadeIn * Math.exp(-age / (p.life ?? (p.sink ? 2.2 : 1.4) * long) - above / 5) * (p.brief ? 1 - ease(age / p.brief - 0.25) : 1);
  } else {
    const go = 1 - Math.exp(-age / (p.tau * 0.75)), ease0 = 1 - Math.exp(-age / 0.6);
    r = (p.r0 + (p.r1 - p.r0) * (1 - Math.exp(-age / 1.3)) + age * 0.22) * size;
    if (p.path) {
      const gone = (dustFront(age, p.h, p.flow).r * (1 - Math.exp(-age / 0.45)) * p.share * far) / p.run;
      const at = Math.min(PATH - 0.001, gone * PATH), i = at | 0, f = at - i;
      x = p.path[i * 2] * (1 - f) + p.path[i * 2 + 2] * f;
      z = p.path[i * 2 + 1] * (1 - f) + p.path[i * 2 + 3] * f;
    } else {
      x = p.x + p.dx * p.reach * go * far; z = p.z + p.dz * p.reach * go * far;
    }
    x += COURSE.wind[0] * blown; z += COURSE.wind[1] * blown;
    // the front stays low while it is pressed out, then it climbs
    y = p.y0 + cloudHeight(age, p.h, p.top) * p.frac * far * ease0 * (p.path ? ease((age - p.lift) / 2) : 1) + age * 0.1;
    y = Math.max(r * 0.28, y);
    a = p.alpha * fadeIn * Math.exp(-Math.max(0, age - p.hold * long) / (p.fade * long)) * Math.exp(-Math.max(0, t - plan.clearFrom + 1) / (plan.slow ?? 1) / (COURSE.clear[0] + (COURSE.clear[1] - COURSE.clear[0]) * ease(Math.hypot((x - plan.cx) / plan.spanX, (z - plan.cz) / plan.spanZ) - 1.2)));
    // old dust spreads out into a veil, it does not stay behind as small balls
    const spread = Math.max(0, age - p.hold * long * 0.7);
    r *= 1 + spread * 0.1;
    a /= (1 + spread * 0.1) ** 3.2; // the same dust in more room
  }
  if (p.own && t > plan.clearFrom) a *= Math.exp((plan.clearFrom - t) / 0.9); // a street: all of it thins, so that the pile is clear in the last picture
  if (p.lone) a *= Math.max(0, 1 - Math.max(0, age - 0.5) / 1.5);
  // late in the tower's cloud the wind takes hold of it: the upper part is pulled further, and thins first
  if (t > plan.late && p.layer !== 5) {
    const l = t - plan.late, pull = (l * l) / (l + 4), up = Math.min(1.5, y / 18);
    x += COURSE.wind[0] * pull * (0.4 + 1.7 * up); z += COURSE.wind[1] * pull * (0.4 + 1.7 * up);
    a *= Math.exp(-pull * up * up * (plan.low ? 0.5 : 0.2));
  }
  if (a < 0.006) return false;
  out.x = x; out.y = y; out.z = z; out.r = r; out.a = a * (water ? 0.85 : 1); out.tone = tone;
  return true;
}
