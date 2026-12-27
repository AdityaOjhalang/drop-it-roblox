// What the two films of the Glass Tower share (onetake.js, blockbuster.js): what happens in this run and when, a clock that changes its speed
// softly, and a camera with weight: rough places on a way, joined without overshoot, then smoothed as if a heavy thing had to follow them.
// Pure data, no three.js: same plan, same film.
import { facts, kit } from './director.js';
import { along, fallen, HIGH, landing, STREETS, strengthOf } from '../look/dust/plan.js';
import { dustFront } from '../look/real.js';

const { abs, exp, floor, log, max, min, PI, round, tan } = Math;
export const HZ = 60, STEP = 0.1, RAD = PI / 180;
export const lens = (fov) => log(tan(fov * RAD / 2));

/** the facts of the director, and: the roof at a tick, when it has come down to a share of its height, the floors that are fired, the first break */
export function read(run, building) {
  const f = facts(run, building), levels = building.grid.levels, memo = new Map();
  const corners = (tick) => { const k = floor(min(tick, f.end) / 2) * 2; if (!memo.has(k)) memo.set(k, kit.outline(run, f, k)); return memo.get(k); };
  const mean = (list) => [0, 1, 2].map((k) => list.reduce((s, p) => s + p[k], 0) / list.length);
  const roof = (tick) => mean(corners(tick).slice(-4));
  const when = (share) => { let t = 0; while (t < f.end && roof(t)[1] > f.high * share) t += 2; return t; };
  // the floors that are fired, in their order: tick of the first and of the last charge, height
  const waves = [];
  for (const e of f.blasts) { let w = waves.find((o) => o.storey === e.storey); if (!w) waves.push(w = { storey: e.storey, tick: e.tick, outer: e.tick, y: levels[e.storey] + 2 }); w.outer = e.tick; }
  // the first break: two storeys are pressed together, or the floors above lean. Its tick and its height
  const storeys = corners(0).length / 4, level = (p, s) => mean(p.slice(s * 4, s * 4 + 4))[1], full = corners(0);
  let fold = { tick: f.tick, y: f.at[1] };
  if (!f.stands) for (let t = f.b0; t < f.end; t += 4) {
    const p = corners(t), shut = [];
    for (let s = 1; s < storeys; s++) if (level(p, s) - level(p, s - 1) < 0.75 * (level(full, s) - level(full, s - 1))) shut.push(level(p, s));
    const top = p.slice(-4), lean = max(...top.map((q) => q[1])) - min(...top.map((q) => q[1]));
    if (shut.length > 1 || lean > 2.2) { fold = { tick: t, y: shut.length ? shut.reduce((a, b) => a + b, 0) / shut.length : f.at[1] }; break; }
  }
  // the great crash: its tick and its place. From there the dust runs through the avenue and through the side street; front(street, tick): how far
  const land = !f.stands && landing(run, building.bodies), crash = land ? { ...land.crash, tick: round(land.crash.t * 60) } : { tick: f.b1 + 60, x: 0, z: 0 }, flow = { energy: strengthOf(fallen(run, building.bodies)), reach: HIGH.reach };
  const front = (street, tick) => along(STREETS[street](crash.x, crash.z), dustFront(max(0, (tick - crash.tick) / 60), f.high, flow).r * (1 - exp(-max(0, (tick - crash.tick) / 60) / 0.45)));
  return Object.assign(f, { crash, front, corners, roof, when, waves, fold, levels });
}

/** ticks from..to at the speed rate(tick), 1: as in life. The speed itself is smoothed, so slow motion comes and goes softly */
export function runClock(from, to, rate) {
  const n = max(1, to - from), raw = Array.from({ length: n + 1 }, (_, i) => rate(from + i)), S = 9, soft = raw.map((_, i) => { let s = 0, w = 0; for (let d = -3 * S; d <= 3 * S; d += 3) { const g = exp(-d * d / (2 * S * S)), v = raw[max(0, min(n, i + d))]; s += g / v; w += g; } return w / s; });
  const out = [];
  for (let t = from; t < to;) { t += soft[min(n, max(0, round(t - from)))]; out.push(min(to, t)); }
  return out;
}

/** a way through places [{ t, pos, at, fov }]: between two of them never further than either (Fritsch and Carlson) */
function way(list) {
  const P = list.map((o) => [...o.pos, ...o.at, lens(o.fov)]), T = list.map((o) => o.t), n = T.length;
  const D = P.slice(1).map((p, i) => p.map((v, k) => (v - P[i][k]) / (T[i + 1] - T[i])));
  const M = P.map((p, i) => p.map((_, k) => {
    if (i === 0) return D[0][k]; if (i === n - 1) return D[n - 2][k];
    const a = D[i - 1][k], b = D[i][k]; if (a * b <= 0) return 0;
    const h0 = T[i] - T[i - 1], h1 = T[i + 1] - T[i];
    return 3 * (h0 + h1) / ((2 * h1 + h0) / a + (h1 + 2 * h0) / b);
  }));
  return (t) => {
    if (t <= T[0]) return P[0].map((v, k) => v + M[0][k] * (t - T[0]));
    if (t >= T[n - 1]) return P[n - 1].map((v, k) => v + M[n - 1][k] * (t - T[n - 1]));
    let i = 0; while (T[i + 1] < t) i++;
    const h = T[i + 1] - T[i], u = (t - T[i]) / h, u2 = u * u, u3 = u2 * u;
    return P[i].map((v, k) => v * (2 * u3 - 3 * u2 + 1) + M[i][k] * h * (u3 - 2 * u2 + u) + P[i + 1][k] * (3 * u2 - 2 * u3) + M[i + 1][k] * h * (u3 - u2));
  };
}
/** The keys of a shot from..to. places: a list for way(), or a function t -> [pos, at, lens] (7 numbers). weight: seconds, how slowly it follows */
export function camera(from, to, places, weight = 0.3) {
  const raw = typeof places === 'function' ? places : way(places), n = max(4, round((to - from) / STEP)), keys = [], W = 12;
  const memo = new Map(), at = (t) => { const k = round(t * 1000); if (!memo.has(k)) memo.set(k, raw(t)); return memo.get(k); };
  for (let i = 0; i <= n; i++) {
    const t = from + (to - from) * i / n, sum = new Array(7).fill(0); let w = 0;
    for (let d = -W; d <= W; d++) { const u = d / W * 3, g = exp(-u * u / 2), p = at(t + u * weight); w += g; for (let k = 0; k < 7; k++) sum[k] += p[k] * g; }
    keys.push(sum.map((v) => v / w));
  }
  return keys;
}
/** the film as the page wants it. The result is looked at from the place of the last picture, or from `rest` */
export function reel(f, place, clock, shots, more) {
  const seconds = (clock.length - 1) / HZ, when = (tick) => kit.whenOf(clock, tick), last = shots.at(-1).keys.at(-1);
  const rest = more.rest ?? { pos: last.slice(0, 3), at: last.slice(3, 6), fov: 2 * Math.atan(exp(last[6])) / RAD };
  return { clock: Float32Array.from(clock), seconds, shots, facts: f, take: 0, short: false, movie: true, t: { b0: when(f.b0), b1: when(f.b1), big: when(f.fold.tick), land: when(f.land) }, focus: { t: when(f.fold.tick), tick: f.fold.tick, kind: f.kind, storey: f.storey, member: null, at: f.at, size: f.floor * 7 }, ...more, place: { ...place, rest }, rest: more.settle ?? [seconds + 1, seconds + 2] };
}
export const near = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
export { kit, abs, max, min };
