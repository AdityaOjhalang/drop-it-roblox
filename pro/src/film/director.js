// The director: a finished run and the place in, a short film out. Pure data, no chance, no three.js: same plan, same film.
// It works like a crew on the ground: tripods, long lenses, a slow crane, once a drone. A camera stands somewhere real,
// follows with its head and its lens, and never runs. Metres, seconds, degrees; y up; the front of the building is +z.
//
//   plan(run, building, place) -> film          tickAt(film, t), poseAt(film, t), proof(film, ...)
//   place: { ground, aspect, free: [fx, fy], rest: { pos, at, fov } }   ground: see ground.js, rest: the view of the result sheet

import { plan as directTheatre } from './theatre.js';
import { plan as directDrum } from './drum.js';
import { plan as directTower } from './towers.js';
import { plan as directOneTake } from './onetake.js';
import { plan as directBlockbuster } from './blockbuster.js';
import { plan as pencilOneTake } from './pencil-onetake.js';
import { plan as pencilBlockbuster } from './pencil-blockbuster.js';
import { plan as brickOneTake } from './brick-onetake.js';
import { plan as brickBlockbuster } from './brick-blockbuster.js';
import { plan as harbourOneTake } from './harbour-onetake.js';
import { plan as harbourBlockbuster } from './harbour-blockbuster.js';

const { abs, atan, atan2, ceil, cos, exp, floor, hypot, log, max, min, PI, sin, sqrt, tan } = Math;
/** the levels with two films of their own */
const OWN = { 'brick-house': { onetake: brickOneTake, blockbuster: brickBlockbuster }, 'harbour-house': { onetake: harbourOneTake, blockbuster: harbourBlockbuster } };
const HZ = 60, STEP = 0.2, RAD = PI / 180;
const PRE = 0.68, TAIL = 0.7, SLOW = 0.34, LIVE = 0.7, KEEP = 0.9; // seconds before the clock of the fall starts, seconds after its end, slow motion, and how little of it in the fall itself (more looks as if it had stopped), distance of the big moment from a cut
const LEAP = 13; // ticks: more than this from one picture to the next is a cut in the time (blockbuster.js), not a speed
const FASTEST = 7; // m/s: a drone. A dolly and a crane are slower
const clamp = (v, a = 0, b = 1) => max(a, min(b, v));
const soft = (k) => { const t = clamp(k); return t * t * t * (t * (t * 6 - 15) + 10); };
const mix = (a, b, k) => a + (b - a) * k;
const mix3 = (a, b, k) => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
const away = (a, b) => hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

// ---------------- what happens in this run
/** The decisive moment: the first hinge after a storey let go. When nothing fell: the part that carried on. */
export function facts(run, building) {
  const { members, bodies, grid } = building, high = grid.levels.at(-1), xs = grid.x, zs = grid.z;
  const blasts = run.events.filter((e) => e.type === 'blast'), b0 = blasts[0]?.tick ?? null, b1 = blasts.at(-1)?.tick ?? null;
  const release = run.events.find((e) => e.type === 'release');
  const f = { b0, b1, high, end: run.ticks, blasts, side: run.result.side, half: [xs.at(-1), zs.at(-1)], floor: grid.height, stands: !release };
  if (release) {
    const hinge = run.log.find((l) => l.type === 'hinge' && l.tick >= release.tick);
    f.tick = hinge?.tick ?? release.tick + 20;
    f.at = hinge ? [...hinge.joint.at] : [0, grid.levels[release.storey + 1], 0];
    f.storey = hinge?.joint.storey ?? release.storey;
    f.kind = 'hinge';
  } else {
    // on the lowest storey that was fired at: the outer part with the most load. It is the one that said no
    const s = min(...blasts.map((e) => e.storey)), use = run.use(run.ticks), standing = new Set(run.result.standing);
    const outer = (m) => max(abs(m.pos[0]) / f.half[0], abs(m.pos[2]) / f.half[1]) > 0.75;
    const list = members.map((m, i) => ({ m, u: use[i] })).filter(({ m }) => m.storey === s && standing.has(m.id) && (m.kind === 'column' || m.kind === 'core' || m.kind === 'wall') && m.pos[2] > -f.half[1] * 0.5);
    const best = (list.some(({ m }) => outer(m)) ? list.filter(({ m }) => outer(m)) : list).sort((a, b) => b.u - a.u)[0]?.m;
    f.tick = min(run.ticks - 10, (b1 ?? 0) + 22);
    f.at = [...(best?.pos ?? [0, grid.height / 2, f.half[1]])];
    f.storey = s; f.kind = 'held'; f.member = best?.id ?? null;
  }
  // the corners of every storey stand for the whole house
  f.marks = [];
  for (let s = 0; s < grid.storeys; s++) for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    let at = -1, far = -Infinity;
    bodies.forEach((b, i) => { if (b.kind !== 'slab' || b.storey !== s) return; const d = b.pos[0] * sx + b.pos[2] * sz; if (d > far) { far = d; at = i; } });
    if (at >= 0) f.marks.push([at, sx * bodies[at].size[0] / 2, sz * bodies[at].size[2] / 2]);
  }
  // when the mass lands (two thirds of its height are gone), and when it lies still
  const all = bodies.reduce((n, b) => n + b.mass, 0), height = (t) => { const p = run.pose(t); return bodies.reduce((n, b, i) => n + b.mass * max(0, p[i * 7 + 1]), 0) / all; };
  const h0 = height(0), h1 = height(run.ticks);
  f.land = f.tick;
  if (release) while (f.land < run.ticks && height(f.land) > mix(h1, h0, 0.3)) f.land += 2;
  // still: for a second and a half less than a fifth of the weight moves; what slides after that slides behind the result
  let calm = 0;
  for (f.still = f.land; f.still < run.ticks - 10 && calm < 90; f.still += 10) {
    const a = run.pose(f.still), b = run.pose(f.still + 10); let moved = 0;
    for (let i = 0; i < bodies.length; i++) if (hypot(a[i * 7] - b[i * 7], a[i * 7 + 1] - b[i * 7 + 1], a[i * 7 + 2] - b[i * 7 + 2]) > 0.12) moved += bodies[i].mass;
    calm = moved < all * 0.2 ? calm + 10 : 0;
  }
  f.still = f.stands ? run.ticks : min(run.ticks, f.still, f.land + 330); // after that there is only dust to see
  return f;
}

/** the corners of the house as they lie at this tick; roof: metres of things that stand on the top */
function outline(run, f, tick) {
  const pose = run.pose(tick), out = [];
  for (const [i, dx, dz] of f.marks) {
    const k = i * 7, x = pose[k], y = pose[k + 1], z = pose[k + 2], qx = pose[k + 3], qy = pose[k + 4], qz = pose[k + 5], qw = pose[k + 6];
    const tx = 2 * qy * dz, ty = 2 * (qz * dx - qx * dz), tz = -2 * qy * dx; // the corner (dx, 0, dz) turned with its floor
    out.push([x + dx + qw * tx + qy * tz - qz * ty, max(0, y + qw * ty + qz * tx - qx * tz), z + dz + qw * tz + qx * ty - qy * tx]);
  }
  return out;
}

// ---------------- looking
/** From this place: where to point and how long a lens, so that all points are inside the free part of the picture. */
function look(pos, points, place, pad = 1.5) {
  const mid = [0, 0, 0];
  for (const p of points) for (let k = 0; k < 3; k++) mid[k] += p[k] / points.length;
  let dir = [mid[0] - pos[0], mid[1] - pos[1], mid[2] - pos[2]], half = 0.2;
  const dist = hypot(...dir) || 1;
  for (let round = 0; round < 3; round++) {
    const l = hypot(...dir), f = dir.map((v) => v / l), h = hypot(f[0], f[2]) || 1e-6, r = [-f[2] / h, 0, f[0] / h], u = [-r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1]];
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const p of points) {
      const d = [p[0] - pos[0], p[1] - pos[1], p[2] - pos[2]], z = max(2, d[0] * f[0] + d[1] * f[1] + d[2] * f[2]);
      const a = (d[0] * r[0] + d[2] * r[2]) / z, b = (d[0] * u[0] + d[1] * u[1] + d[2] * u[2]) / z, q = pad / z;
      x0 = min(x0, a - q); x1 = max(x1, a + q); y0 = min(y0, b - q); y1 = max(y1, b + q);
    }
    const a = (x0 + x1) / 2, b = (y0 + y1) / 2;
    dir = f.map((v, k) => v + r[k] * a + u[k] * b);
    half = max((y1 - y0) / 2 / place.free[1], (x1 - x0) / 2 / place.free[0] / place.aspect);
  }
  const l = hypot(...dir);
  return { at: dir.map((v, k) => pos[k] + v / l * dist), half };
}
/** a point in the picture: x and y from -1 to 1, and how high one metre is there (1: as high as the picture) */
export function project(cam, p, aspect) {
  const l = away(cam.at, cam.pos), f = cam.at.map((v, k) => (v - cam.pos[k]) / l), h = hypot(f[0], f[2]) || 1e-6, r = [-f[2] / h, 0, f[0] / h], u = [-r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1]];
  const d = p.map((v, k) => v - cam.pos[k]), z = d[0] * f[0] + d[1] * f[1] + d[2] * f[2], t = tan(cam.fov * RAD / 2) * z;
  return z > 0.1 ? { x: (d[0] * r[0] + d[2] * r[2]) / t / aspect, y: (d[0] * u[0] + d[1] * u[1] + d[2] * u[2]) / t, metre: 1 / (2 * t) } : { x: 9, y: 9, metre: 0 };
}

/** The point of the outer skin where this place in the house is seen from there, and how squarely (0: only from behind). */
export function skin(f, at, pos) {
  const [hx, hz] = f.half, x = clamp(at[0], -hx, hx), z = clamp(at[2], -hz, hz), y = max(1.4, at[1]);
  // a hinge row is seen at the gable end, a fold at the front
  const row = f.side?.[0] === 'z' && f.kind === 'hinge';
  const faces = [[[x, y, hz], [0, 1], hz - z], [[hx, y, z], [1, 0], hx - x], [[-hx, y, z], [-1, 0], hx + x]];
  let best = null;
  for (const [p, [nx, nz], deep] of faces) {
    const dx = pos[0] - p[0], dz = pos[2] - p[2], l = hypot(dx, dz) || 1, facing = (dx * nx + dz * nz) / l;
    const worth = min(1, facing * 2) - (row && nx ? 0 : deep / (hx + hz) * 0.9);
    if (facing > 0.12 && (!best || worth > best.worth)) best = { p, facing, worth, deep: row && nx ? 0 : deep };
  }
  return best;
}

// ---------------- the ground: what stands around, as heights on a grid of one metre
const heightAt = (g, x, z) => { const i = floor(x - g.x0), j = floor(z - g.z0); return i < 0 || j < 0 || i >= g.w || j >= g.h ? 99 : g.data[j * g.w + i] * g.unit; };
/** a camera needs air around it */
function roomy(g, [x, y, z]) {
  if (y < 1.5) return false;
  for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) if (heightAt(g, x + dx, z + dz) > y - (abs(dx) < 2 && abs(dz) < 2 ? 1 : 0.4)) return false;
  return true;
}
/** can one see from a to b over everything that stands around? */
export function clear(g, a, b) {
  const d = hypot(b[0] - a[0], b[2] - a[2]), n = ceil(d / 0.8);
  for (let i = 1; i < n; i++) {
    const k = i / n;
    if ((1 - k) * d < 1.5) break;
    if (heightAt(g, mix(a[0], b[0], k), mix(a[2], b[2], k)) > mix(a[1], b[1], k) - 0.15) return false;
  }
  return true;
}
/** how much of the picture is a fence, a lamp or a car right in front of the camera */
function clutter(g, cam, aspect) {
  const l = away(cam.at, cam.pos), f = cam.at.map((v, k) => (v - cam.pos[k]) / l), h = hypot(f[0], f[2]) || 1e-6, r = [-f[2] / h, 0, f[0] / h], u = [-r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1]], t = tan(cam.fov * RAD / 2);
  let hits = 0;
  for (let i = -4; i <= 4; i++) for (let j = -3; j <= 2; j++) {
    const d = f.map((v, k) => v + r[k] * t * aspect * i / 4.2 + u[k] * t * j / 3.2);
    // a roof along the lower edge gives depth; the same thing in the middle is in the way
    for (let s = 1; s < 18; s += 0.7) { const y = cam.pos[1] + d[1] * s; if (y < 0.7) break; if (heightAt(g, cam.pos[0] + d[0] * s, cam.pos[2] + d[2] * s) > y) { hits += j < -1 ? 0.35 : 1; break; } }
  }
  return hits / 54;
}
/** how much of the picture is behind the smoke of the charges at this moment (0 to 1): a ball that grows in front of the wall and thins after a second and a half */
function smoky(f, cam, aspect, tick) {
  const balls = [];
  for (const e of f.blasts) {
    const age = (tick - e.tick) / HZ;
    if (age < 0.1 || age > 3.2) continue;
    const s = skin(f, [e.x, e.y, e.z], cam.pos)?.p ?? [e.x, e.y, e.z];
    balls.push([s[0], s[1] + age * 1.5, s[2], 7.5 * (1 - exp(-age / 0.35)), min(1, (3.2 - age) / 1.7)]);
  }
  if (!balls.length) return 0;
  const l = away(cam.at, cam.pos), w = cam.at.map((v, k) => (v - cam.pos[k]) / l), h = hypot(w[0], w[2]) || 1e-6, r = [-w[2] / h, 0, w[0] / h], u = [-r[2] * w[1], r[2] * w[0] - r[0] * w[2], r[0] * w[1]], t = tan(cam.fov * RAD / 2);
  let sum = 0;
  for (let i = -4; i <= 4; i++) for (let j = -3; j <= 3; j++) {
    const d = w.map((v, k) => v + r[k] * t * aspect * i / 4.5 + u[k] * t * j / 3.5), q = hypot(...d);
    let free = 1;
    for (const [x, y, z, size, thick] of balls) {
      const p = [x - cam.pos[0], y - cam.pos[1], z - cam.pos[2]], along = (p[0] * d[0] + p[1] * d[1] + p[2] * d[2]) / q;
      if (p[0] ** 2 + p[1] ** 2 + p[2] ** 2 - along * along < size * size) free *= 1 - 0.8 * thick;
    }
    sum += 1 - free;
  }
  return sum / 63;
}
/** the cloud: how far it has come from the rubble and how high it stands, as src/look/dust makes it, a little more to be sure */
function dusty(f, pile, pos, tick) {
  if (f.stands || tick < f.land - 40) return false;
  const age = (tick - f.land + 40) / HZ, grow = 1 - exp(-age / 1.1), tall = f.high > 50, reach = (tall ? 36 : f.high > 28 ? 25 : 20) * grow, up = (tall ? 0.36 : 0.6) * f.high * (1 - exp(-age / 1.6)) + 2;
  const dx = max(pile.x0 - pos[0], pos[0] - pile.x1, 0), dz = max(pile.z0 - pos[2], pos[2] - pile.z1, 0);
  return hypot(dx, dz) < reach && pos[1] < up * (1 - 0.6 * hypot(dx, dz) / max(1, reach));
}
/** no piece of the house comes nearer than this */
function untouched(run, building, pos, tick, gap = 3) {
  const pose = run.pose(tick), { bodies } = building;
  for (let i = 0; i < bodies.length; i++) {
    const s = bodies[i].size, r = hypot(s[0], s[1], s[2]) / 2 + gap, k = i * 7;
    if (abs(pose[k] - pos[0]) < r && abs(pose[k + 1] - pos[1]) < r && abs(pose[k + 2] - pos[2]) < r) return false;
  }
  return true;
}

// ---------------- the clock of the film
function clockOf(f, slowly, whole, short) {
  const calm = min(f.end, f.still + 20), waits = !short && !f.stands && f.high > 50 && f.high <= 100;
  const list = [], last = whole ? f.end : waits ? min(f.end, max(calm, min(calm + 4 * HZ, f.land + 8 * HZ - TAIL * HZ))) : calm, wide = f.stands ? 16 : 26;
  const from = slowly ? f.tick - wide * 0.45 : 1e9;
  for (let i = 0; i < (short ? 0.05 : PRE) * HZ; i++) list.push(0); // a silence before the first charge; a second try waits no longer than without a film
  for (let tick = 0; tick < last;) {
    // softly in, a moment of slow motion, softly out
    const k = min(soft((tick - from + 14) / 18), soft((from + wide - tick + 14) / 18));
    tick = min(f.end, tick + 1 - (1 - (short ? LIVE : SLOW)) * k);
    list.push(tick);
  }
  for (let i = 0; i < (f.stands ? 1.5 : whole ? min(2, f.end / HZ + 2.95 - list.length / HZ) : TAIL) * HZ - 0.5; i++) list.push(min(f.end, list.at(-1) + 1));
  return Float32Array.from(list);
}
export const tickAt = (film, t) => { const c = film.clock, x = clamp(t * HZ + 1e-6, 0, c.length - 1), i = floor(x); return i + 1 < c.length && c[i + 1] - c[i] < LEAP ? mix(c[i], c[i + 1], x - i) : c[i]; };
const whenOf = (clock, tick) => { let i = 0; while (i < clock.length - 1 && clock[i] < tick) i++; return i / HZ; };

/** The camera at a moment: a cubic B-spline through the keys, so neither place nor speed ever jumps inside a shot. */
export function poseAt(film, t) {
  const shot = film.shots.find((s) => t < s.to) ?? film.shots.at(-1), { keys } = shot, n = keys.length - 1;
  const x = clamp((t - shot.from) / (shot.to - shot.from)) * n, i = min(n - 1, floor(x)), k = x - i;
  const get = (j, c) => (j < 0 ? 2 * keys[0][c] - keys[1][c] : j > n ? 2 * keys[n][c] - keys[n - 1][c] : keys[j][c]);
  const w = [(1 - k) ** 3 / 6, (3 * k ** 3 - 6 * k * k + 4) / 6, (-3 * k ** 3 + 3 * k * k + 3 * k + 1) / 6, k ** 3 / 6];
  const v = [0, 1, 2, 3, 4, 5, 6].map((c) => w[0] * get(i - 1, c) + w[1] * get(i, c) + w[2] * get(i + 1, c) + w[3] * get(i + 2, c));
  return { pos: v.slice(0, 3), at: v.slice(3, 6), fov: 2 * atan(exp(v[6])) / RAD, shot };
}

/** the tools of this crew, for the films of a street, a theatre and a drum */
export const kit = { LIVE, clamp, soft, mix, mix3, away, look, outline, project, roomy, clear, clutter, dusty, untouched, whenOf };

// ---------------- the film
const TASTE = [ // what the three versions of a film like: low tripods; from above, a crane or a drone; far away with a long lens
  { side: 1, tall: 0.0, far: 1.0 }, { side: -1, tall: 1.0, far: 1.05 }, { side: 1, tall: 0.25, far: 1.7 },
];
const SLIM = [TASTE[1], TASTE[0], TASTE[2]]; // a slim tower tips: the first film sees that from the air beside it

/** opts: { cut: A or B, the two ways to film a high house (towers.js), take: 0, 1, 2 (watch again), short: one moving wide shot, slow: slow motion at the big moment } */
export function plan(run, building, place, opts = {}) {
  const { take = 0, short = false, slow = true } = opts, pencil = building.id === 'pencil-office', own = OWN[building.id], high = pencil || own || building.id === 'glass-tower';
  // the Glass Tower and Pencil Office have two films of their own: ONE TAKE, and with "watch again" BLOCKBUSTER, in turns. A plan that is tried again gets the second half of ONE TAKE
  const cut = opts.cut ?? (high ? (take % 2 && !short ? 'blockbuster' : 'onetake') : 'A');
  if (cut === 'onetake' || cut === 'blockbuster') return (own ? own[cut] : pencil ? (cut === 'onetake' ? pencilOneTake : pencilBlockbuster) : cut === 'onetake' ? directOneTake : directBlockbuster)(run, building, place, { short });
  if (building.front) return directTheatre(run, building, place, { take, short, slow });
  if (building.ring) return directDrum(run, building, place, { take, short, slow });
  if (building.grid.height * building.grid.storeys > 50 && !short && take === 0) { const film = directTower(run, building, place, { take, slow, cut }); if (film) return film; }
  const f = facts(run, building);
  // the cloud of the highest tower thins only when its fall is over: when that is soon, the film waits for the pile
  const whole = !short && !f.stands && f.high > 100 && f.end - f.still < 450, clock = clockOf(f, slow, whole, short), seconds = (clock.length - 1) / HZ, slim = f.high > 50 && f.high <= 100, taste = (slim ? SLIM : TASTE)[take % 3];
  const g = place.ground, t = { b0: f.b0 === null ? 0 : whenOf(clock, f.b0), b1: f.b1 === null ? 0 : whenOf(clock, f.b1), big: whenOf(clock, f.tick), land: whenOf(clock, f.land) };
  const film = { place, clock, seconds, shots: [], facts: f, t, take, short, rest: [seconds, seconds] };
  const size = max(f.high, f.half[0] * 1.4), tower = f.high > 50;
  const last = outline(run, f, f.end), pile = { x0: min(...last.map((p) => p[0])), x1: max(...last.map((p) => p[0])), z0: min(...last.map((p) => p[2])), z1: max(...last.map((p) => p[2])), y1: max(...last.map((p) => p[1])) };
  const ticks = (at) => clock[min(clock.length - 1, floor(at * HZ))];
  const shapes = new Map(), shape = (tick) => { const k = floor(tick / 2) * 2; if (!shapes.has(k)) shapes.set(k, outline(run, f, k)); return shapes.get(k); };
  const cube = (p, r) => [[p[0] - r, p[1] - r, p[2]], [p[0] + r, p[1] - r, p[2]], [p[0] - r, p[1] + r, p[2]], [p[0] + r, p[1] + r, p[2]], [p[0], p[1], p[2] - r], [p[0], p[1], p[2] + r]];
  const focusSize = max(f.floor * 1.6, f.high * 0.05);
  film.focus = { t: t.big, tick: f.tick, kind: f.kind, storey: f.storey, member: f.member ?? null, at: f.at, size: slim && !f.stands ? f.floor * 5 : focusSize * 2 }; // a slim tower: the five storeys round the hinge, so that all of it fits in the picture

  // ---------------- the scenes: when, what is in the picture, where the camera may stand
  const lastCut = seconds;
  const cuts = [0], held = f.stands;
  // the close look at the first charge ends just before it goes off: from so near its fire fills the whole picture, and one
  // could not tell which floor it was. The bang is seen from the next place, with the house round it
  const opening = !short && f.b0 !== null;
  const c1 = min(t.b0 - 0.08, t.big - KEEP - 0.05);
  if (opening && c1 > 0.75) cuts.push(c1);
  // the view of the result is near: a crane goes there. It is far: a last picture of its own, that comes to rest there
  const near = away(place.rest.pos, place.rest.at) < 75 && !held, end = seconds - (held ? 1.4 : whole ? 4.8 : 2.6);
  if (!short && !held) {
    // the pile and the dust: from a moment before the mass lands
    const c3 = min(max(t.big + KEEP + 0.4, t.land - (tower ? 1.5 : 0.9)), (near ? seconds : end) - 2.4);
    if (c3 - t.big > 3.2 && !slim) cuts.push(t.big + 1.3); // a long fall has time for one more place
    if (c3 > t.big + KEEP) cuts.push(c3);
  }
  // a short film is one shot; only when the house still stands and its result is seen from far away it takes two
  if ((!short || (held && away(place.rest.pos, place.rest.at) > 75)) && !near && end > max(cuts.at(-1) + 1, t.big + KEEP)) cuts.push(end);
  cuts.push(lastCut);
  const scenes = cuts.slice(0, -1).map((from, i) => ({ from, to: cuts[i + 1] }));
  if (opening && scenes.length > 1 && scenes[0].to <= c1 + 1e-6) scenes[0].name = 'charge';
  for (const s of scenes) s.name ??= s.from <= t.big && s.to >= t.big ? 'break' : s.from === end ? 'after' : s.from >= t.land - 1.6 ? 'landing' : 'fall';

  // ---------------- one scene from one place
  const restKey = [...place.rest.pos, ...place.rest.at, log(tan(place.rest.fov * RAD / 2))];
  const first = f.b0 === null ? null : firstCharge(f), lifted = first?.[1] > 20;
  /** the keys of a scene for a camera that goes from a to b while its head follows */
  function shoot(scene, a, b, tight) {
    if (scene.name === 'after') {
      const keys = [], { pos, at } = place.rest, d = away(pos, at), g = min(d * 0.08, (scene.to - scene.from) * 2.6), from = [mix(pos[0], at[0], g / d), pos[1] - g * 0.35, mix(pos[2], at[2], g / d)], n = Math.round((scene.to - scene.from) / STEP);
      for (let i = 0; i <= n; i++) keys.push([...mix3(from, pos, 1 - (1 - i / n) ** 2.5), ...at, restKey[6]]);
      film.rest = [scene.from, scene.to];
      return { ...scene, keys };
    }
    const n = max(3, Math.round((scene.to - scene.from) / STEP)), keys = [], ends = scene.to === lastCut;
    // the way into the result: one slow move, as long as it has to be for its length
    const length = away(b, place.rest.pos), need = clamp(length * 1.9 / FASTEST, 2, 14), start = max(scene.from + 0.25, scene.from < t.big ? t.big + (held ? 0.3 : 0.6) : 0, scene.to - need);
    const go = (at) => (ends ? soft((at - start) / (scene.to - 0.1 - start)) : 0);
    if (ends) film.rest = [start, scene.to];
    let from = null; // how close the lens is at the start: a zoom takes its time
    const fMax = scene.name === 'charge' ? 46 : place.aspect < 1 ? 74 : 56;
    for (let i = 0; i <= n; i++) {
      const at = scene.from + (scene.to - scene.from) * i / n, tick = ticks(at), u = i / n, pos = mix3(a, b, u);
      let aim, half;
      if (scene.name === 'charge') { const s = skin(f, first, pos)?.p ?? first; ({ at: aim, half } = look(pos, cube(s, (lifted ? 13 : 1.7) * mix(1.1, 0.85, u)), place, 0.2)); }
      else {
        // a cameraman looks a moment ahead, and leaves room for the dust
        const now = shape(tick), later = shape(min(f.end, tick + (tower ? 24 : 14)));
        ({ at: aim, half } = look(pos, [...now, ...later, ...cloud(tick)], place, tower ? 4 : 2.5));
        const s = scene.name === 'break' ? skin(f, f.at, pos) : null;
        if (s) {
          const c = look(pos, cube(s.p, focusSize * (held ? 1.05 : 1.5)), place, 0);
          if (tower && !slim && !held && !short) c.half = max(c.half, tan(13 * RAD)); // the storeys above and below the cut, and sky beside them
          const most = short ? (tight ? 0.8 : tower ? 0.5 : 0.4) : held ? 1 : tower ? 0.85 : 0.6, time = max(0.5, t.big - scene.from);
          from ??= short ? 0 : clamp(most - time * 0.75 / max(0.1, log(half / c.half)), 0.25, most);
          const near = mix(from, most, soft((at - scene.from) / time)) * (short ? 1 - soft((at - t.big - 0.4) / 2.4) : 1);
          // a slim tower stays in the picture as a whole: which way it goes is seen at its top
          if (!slim || held || short) aim = mix3(aim, c.at, near), half = exp(mix(log(half), log(c.half), near));
        }
      }
      half = clamp(half, tan(2.2 * RAD), tan(fMax * RAD / 2));
      const w = go(at), key = [...pos, ...aim, log(half)];
      keys.push(w ? key.map((v, k) => mix(v, restKey[k], w)) : key);
    }
    if (ends) keys[n] = restKey;
    return { ...scene, keys };
  }
  /** the corners of the cloud that is coming */
  function cloud(tick) {
    if (held || tick < f.land - 20) return [];
    const k = 0.75 * (1 - exp(-(tick - f.land + 20) / HZ / 1.3)), r = (tower ? 17 : f.high > 28 ? 14 : 12) * k, y = (tower ? 0.45 : 0.6) * f.high * k; // its thin edge may leave the picture, its top may not
    return [[pile.x0 - r, 0, pile.z0 - r], [pile.x1 + r, 0, pile.z0 - r], [pile.x0 - r, 0, pile.z1 + r], [pile.x1 + r, 0, pile.z1 + r], [pile.x0, y, pile.z0], [pile.x1, y, pile.z0], [pile.x0, y, pile.z1], [pile.x1, y, pile.z1]];
  }
  /** is anything wrong with it? 0: it cannot be used; else how good it is */
  function judge(shot, crowd, why) {
    const tight = short && crowd > 0.2; // the only wide place is far away: then the lens has to do it
    const probe = { shots: [shot] }, n = ceil((shot.to - shot.from) / 0.2), bad = (text) => { why?.push(text); return 0; };
    let seen = 0, all = 0, lens = 0, near = 0;
    const cut = shot.to - 1e-6;
    for (let i = 1; i < shot.keys.length; i++) if (away(shot.keys[i], shot.keys[i - 1]) / (shot.to - shot.from) * (shot.keys.length - 1) > FASTEST * 1.2) return bad('too fast');
    for (let i = 0; i <= n; i++) {
      const at = min(cut, shot.from + (shot.to - shot.from) * i / n), c = poseAt(probe, at), tick = ticks(at), arriving = at > film.rest[0] + (film.rest[1] - film.rest[0]) * 0.75 && shot.to === lastCut;
      if (!arriving && !roomy(g, c.pos)) return bad(`no room at ${at.toFixed(1)}`);
      if (!untouched(run, building, c.pos, tick)) return bad(`too near to the house at ${at.toFixed(1)}`);
      if (!arriving && dusty(f, pile, c.pos, tick)) return bad(`in the dust at ${at.toFixed(1)}`);
      if (slim && !held && !short && shot.name === 'break' && shape(tick).some((p) => abs(project(c, p, place.aspect).y) > 0.98)) return bad('the top is cut off');
      lens += c.fov / (n + 1);
      if (!arriving && i % 3 === 0) near = max(near, clutter(g, c, place.aspect));
      if (near > crowd) return bad(`things in front of it at ${at.toFixed(1)}`);
      if (shot.name === 'charge') { const s = skin(f, first, c.pos); all++; if (s && clear(g, c.pos, s.p)) seen++; continue; }
      const marks = shape(tick), every = marks.length > 40 ? 5 : 3;
      for (let k = 0; k < marks.length; k += every) { const p = project(c, marks[k], place.aspect); all++; if ((shot.name === 'break' && !short || (abs(p.x) < 1 && abs(p.y) < 1)) && clear(g, c.pos, [marks[k][0], marks[k][1] + 0.5, marks[k][2]])) seen++; }
    }
    if (seen / all < (shot.name === 'charge' ? 0.99 : crowd < 0.2 && !short ? 0.8 : tight ? 0.3 : 0.66)) return bad(`only ${(seen / all).toFixed(2)} seen`);
    let good = 2 * seen / all - near * 5;
    if (shot.from <= t.big && shot.to >= t.big) {
      const p = proof({ ...film, shots: [shot] }, place);
      if (!p.inside || !p.open || p.share < 0.11) return bad(`big moment ${JSON.stringify(p)}`);
      const grey = smoky(f, poseAt(probe, t.big), place.aspect, f.tick);
      if (grey > (crowd < 0.2 ? 0.45 : 0.6)) return bad(`smoke in front of it ${grey.toFixed(2)}`);
      good += min(1, p.share * 2.5) + p.facing * 0.8 - grey * 1.6;
    }
    return good - abs(log(lens / (shot.name === 'charge' ? 14 : 34))) * 0.35;
  }

  // ---------------- choosing: every place round the front half that has room, the best one wins
  const restYaw = atan2(place.rest.pos[0], place.rest.pos[2]), hand = (restYaw < 0 ? -1 : 1) * taste.side;
  let before = null;
  for (const scene of scenes) {
    if (scene.name === 'after') { film.shots.push(shoot(scene)); continue; }
    const list = [], home = scene.name === 'charge' ? first : [clamp(scene.name === 'landing' ? (pile.x0 + pile.x1) / 2 : 0, -40, 60), 0, scene.name === 'break' ? 0 : clamp((pile.z0 + pile.z1) / 2, -20, 50)];
    const lift = scene.name === 'charge' ? first[1] : 0;
    const spots = scene.name === 'charge' ? [] : [...place.spots], { pos: rp, at: ra } = place.rest;
    // from near the view of the result, a little closer or lower: where nothing else is free
    if (scene.name !== 'charge') for (const k of [0, 0.12, 0.25]) for (const low of [1, 0.85, 0.65]) spots.push([mix(rp[0], ra[0], k), max(2, mix(rp[1], ra[1], k) * low), mix(rp[2], ra[2], k)]);
    for (let deg = -82; deg <= 82; deg += 8) for (const far of reaches(scene.name, lift)) for (const y of heights(scene.name, lift)) spots.push([home[0] + sin(deg * RAD * hand) * far, y, home[2] + cos(deg * RAD * hand) * far]);
    for (const a of spots) {
      const y = a[1], far = hypot(a[0] - home[0], a[2] - home[2]), yaw = atan2(a[0] - home[0], a[2] - home[2]);
      if (a[2] < f.half[1] * 0.4 || !roomy(g, a)) continue;
      // what it would be like, before it is worked out
      let like = -abs(y / size - taste.tall * 0.8) * (scene.name === 'charge' ? 0.3 : 1.1) - abs(log(far / (reaches(scene.name, lift)[2] * taste.far))) * 0.5;
      const fall = f.side?.[0] === 'z' ? abs(sin(yaw)) : f.side ? abs(cos(yaw)) : 0.8;
      if (scene.name !== 'charge') like += fall * 0.9;
      if (scene.name === 'charge') { const s = skin(f, first, a); if (!s) continue; like += s.facing * 0.6; }
      else like -= (1 - free(scene.name, a)) * 3; // no fence, lamp or roof before the place where it happens
      if (before) { const turn = abs(atan2(a[0], a[2]) - before); like -= turn > 1.6 ? (turn - 1.6) * 1.5 : 0; if (turn < 0.2) like -= 0.4; } // a cut needs a new angle, but stays on its side
      if (scene.name !== 'charge') like += (yaw * hand > 0 ? 0.15 : 0) + (abs(yaw - 0.59) < 1.2 ? 0.1 : 0); // its side; the sun behind the camera
      if (scene.name !== 'charge' && f.side?.[0] === 'z' && a[0] * rp[0] < 0) like -= abs(sin(yaw)) * 1.8; // it falls towards us: all from the side of the result, or left becomes right
      if (scene.to === lastCut) like -= max(0, away(a, place.rest.pos) - 10) / FASTEST / max(2, scene.to - scene.from - 0.6) * 1.9;
      list.push({ a, like });
    }
    list.sort((p, q) => q.like - p.like);
    let best = null, tried = 0;
    // first the picture must be free; in a narrow street something may stand at its edge
    for (const crowd of [0.13, 0.26]) for (const { a, like } of best ? [] : (tried = 0, list)) {
      if ((tried > 46 && (best || crowd < 0.2)) || (best && like + 3.8 < best.good)) break;
      tried++;
      const s = scene.name === 'charge' ? first : [home[0], a[1], home[2]], d = away(a, s), go = min(d * 0.07, (scene.to - scene.from) * 0.9);
      const b = [mix(a[0], s[0], go / d), a[1] + (scene.name === 'charge' ? 0 : min(1.6, go * 0.4)), mix(a[2], s[2], go / d)]; // a slow push in
      const rest = film.rest, shot = shoot(scene, a, b, crowd > 0.2), good = judge(shot, crowd, place.why);
      if (good && (!best || good + like > best.good)) best = { good: good + like, shot, rest: film.rest, yaw: atan2(a[0], a[2]) };
      film.rest = best?.rest ?? rest;
    }
    if (!best && scene.name === 'charge') { scenes[1].from = scene.from; continue; } // no good place near the charge: the next shot starts earlier
    if (!best) { // the safe wide view: the one of the result, which is known to be free
      const p = place.rest.pos;
      best = { shot: { ...shoot(scene, p, p, true), safe: true }, rest: film.rest, yaw: restYaw };
    }
    film.shots.push(best.shot); film.rest = best.rest; before = best.yaw;
  }
  return film;

  /** how much of the feet of the house (at the break: of the charges that are fired) is open from here */
  function free(name, a) {
    let points = [-1, -0.5, 0, 0.5, 1].map((k) => [f.half[0] * k, 1, f.half[1] + 0.3]);
    if (name === 'break') { const list = f.blasts.map((e) => skin(f, [e.x, e.y, e.z], a)?.p).filter(Boolean).map((p) => [p[0], min(p[1], 1.4 + max(0, p[1] - 1.8)), p[2]]); if (list.length) points = list; }
    return points.filter((p) => clear(g, a, p)).length / points.length;
  }
  function reaches(name, lift) {
    if (name === 'charge') return lift > 20 ? [f.half[1] + 22, f.half[1] + 34, f.half[1] + 48, f.half[1] + 70] : [f.half[1] + 9, f.half[1] + 13, f.half[1] + 18, f.half[1] + 26, f.half[1] + 36];
    const s = size * (name === 'landing' ? 0.95 : 1.05) + 18;
    return tower ? [s * 0.55, s * 0.72, s * 0.9, s * 1.1] : [s * 0.8, s * 1.0, s * 1.25, s * 1.55, s * 2];
  }
  function heights(name, lift) {
    if (name === 'charge') return lift > 20 ? [1.8, 4] : [1.7, 2.6, 4.5, 8];
    return [1.8, 3.2, 5, 8, 12, 18, 26, 38, 54, 72].filter((y) => y < size * 1.5);
  }
}
/** the first charge: of those that go in the first tenth of a second the one nearest to the front */
function firstCharge(f) {
  const list = f.blasts.filter((e) => e.tick <= f.b0 + 6), depth = (e) => min(f.half[1] - e.z, f.half[0] - abs(e.x));
  const e = [...list].sort((a, b) => depth(a) - depth(b) || abs(a.x) - abs(b.x))[0];
  return [e.x, max(1.6, e.y), e.z];
}

/** Does one see why it fell? The decisive moment in the picture: inside, how large, open, how far from a cut. */
export function proof(film, place) {
  const { focus, facts: f } = film, c = poseAt(film, focus.t), s = focus.skin ? { p: focus.skin, facing: 1 } : skin(f, focus.at, c.pos);
  if (!s) return { inside: false, open: false, share: 0, facing: 0, gap: 0 };
  const p = project(c, s.p, place.aspect), cuts = film.shots.slice(1).map((o) => o.from);
  const edge = film.cut ? 0.95 : 0.8; // towers.js fills the picture
  return { inside: abs(p.x) < edge && abs(p.y) < edge, x: p.x, y: p.y, share: p.metre * focus.size, open: clear(place.ground, c.pos, s.p), facing: s.facing, gap: min(focus.t, film.seconds - focus.t, ...cuts.map((v) => abs(v - focus.t))) };
}
