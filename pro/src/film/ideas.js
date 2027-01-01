// The films of the two jobs that turn the game round. Hole in One: the camera stands beside the fairway and goes with the ball, so that one sees it fly, roll
// and stop. The Wobbly Tower: it hardly moves, the frame is straight, so that every centimetre of the lean shows. Pure data: same plan, same film.
import { facts, kit } from './director.js';
import { HZ, runClock } from './shots.js';

const { abs, ceil, exp, log, max, min, PI, round, tan } = Math, { look, mix3, roomy, soft, outline, clutter } = kit, RAD = PI / 180, STEP = 0.1;
const SIDES = [1, -1, 1];

export function plan(run, building, place, { take = 0, short = false } = {}) {
  const f = facts(run, building), g = place.ground, k = max(0, take) % 3, golf = building.golf, ball = run.ball, lead = short ? 0 : 1, high = f.high + (golf ? golf.radius * 2 : 0);
  const end = run.ticks, clock = [...new Array(round(lead * HZ) + 1).fill(0), ...runClock(0, end, () => 1)];
  while (clock.length - 1 < (lead + 5) * HZ) clock.push(end);
  const seconds = (clock.length - 1) / HZ, tick = (t) => clock[max(0, min(clock.length - 1, round(t * HZ)))], at = (t) => [0, 1, 2].map((n) => ball.track[t * 7 + n]), restKey = [...place.rest.pos, ...place.rest.at, log(tan(place.rest.fov * RAD / 2))];
  const cube = ([x, y, z], r) => [[x - r, y - r, z - r], [x + r, y + r, z + r], [x - r, y + r, z + r], [x + r, y - r, z - r]];
  /** the first place that has room, going up */
  const stand = (x, y, z) => { let h = y; while (h < 60 && !roomy(g, [x, h, z])) h += 2; return [x, h, z]; };
  let from, to, points;
  if (golf) {
    const { x, z } = ball.green, side = SIDES[k], far = k === 2 ? 1.35 : 1, on = (a, b) => (x ? [a, b] : [b * side, a]), put = (a, y, b) => { const [px, pz] = on(a, b * far); return stand(px, y, pz); };
    from = put(22, k === 1 ? 26 : 17, 64); to = put(50, k === 1 ? 24 : 15, 52);
    const tower = [[building.grid.x[0], 0], [building.grid.x.at(-1), 0]].flatMap(([a]) => [[a, 1, building.grid.z[0]], [a, high + 1, building.grid.z.at(-1)], [a, 1, building.grid.z.at(-1)]]), off = ball.off || end + 1, green = [[x, 0, z], [x + (x ? 6 : 0), 8, z + (x ? 0 : 6)]];
    points = (t) => { const now = at(t), next = at(min(end, t + 20)), w = soft((t - off - 10) / 70); return { all: [...tower, ...cube(now, 6), ...green], near: [...cube(now, 9), ...cube(next, 7), ...green], w }; };
  } else {
    const side = [0.24, -0.5, 0.9][k], d = f.high * 1.75 + 14, y = [0.16, 0.5, 0.1][k] * f.high + 3, X = building.grid.x.at(-1) + 4, whole = [[-X, 0, 5], [X, 0, 5], [-X, f.high + 3, 0], [X, f.high + 3, 0]], release = run.events.find((e) => e.type === 'release')?.tick ?? end + 1;
    // the best place near there: nothing in front of the lens, and no roof to climb on
    let best = Infinity;
    for (const turn of [0, 0.1, -0.1, 0.2, -0.2, 0.32, -0.32]) for (const near of [1, 0.9, 0.8]) {
      const a = side + turn, p = stand(Math.sin(a) * d * near, y, Math.cos(a) * d * near), cost = clutter(g, { pos: p, ...look(p, whole, place, 1), fov: 34 }, place.aspect) * 4 + (p[1] - y) * 0.03 + abs(turn) * 0.5 + (1 - near) * 0.5;
      if (cost < best) { best = cost; from = p; }
    }
    to = mix3(from, [0, from[1], 0], 0.13); to[1] = from[1];
    points = (t) => ({ all: whole, near: [...outline(run, f, t), [-X, 0, 8], [X, 0, 8]], w: soft((t - release) / 100) });
  }
  // the last seconds: over to the view of the result
  const go = golf ? 2.6 : 2.2, keys = [], n = ceil(seconds / STEP), raw = Array.from({ length: n + 1 }, (_, i) => {
    const t = i * seconds / n, { all, near, w } = points(tick(t)), pos = mix3(from, to, soft(t / max(3, seconds - go))), a = look(pos, all, place, 1), b = w > 0 ? look(pos, near, place, 1.5) : a;
    return [...pos, ...mix3(a.at, b.at, w), log(max(tan(6 * RAD), min(tan((place.aspect < 1 ? 78 : 60) * RAD / 2), exp(log(a.half) + (log(b.half) - log(a.half)) * w))))];
  });
  for (let i = 0; i <= n; i++) { // a heavy head: what it follows comes a little smoothed
    const sum = new Array(7).fill(0); let all = 0;
    for (let d = -6; d <= 6; d++) { const w = exp(-d * d / 9), p = raw[max(0, min(n, i + d))]; all += w; for (let c = 0; c < 7; c++) sum[c] += p[c] * w; }
    const w = soft((i * seconds / n - (seconds - go)) / (go - 0.1)); keys.push(sum.map((v, c) => v / all * (1 - w) + restKey[c] * w));
  }
  keys[n] = restKey;
  const t = { b0: lead + (f.b0 ?? 0) / HZ, b1: lead + (f.b1 ?? 0) / HZ, big: lead + f.tick / HZ, land: lead + f.land / HZ };
  return { place, clock: Float32Array.from(clock), seconds, shots: [{ name: 'break', from: 0, to: seconds, keys }], facts: f, t, take, short, rest: [seconds - go, seconds], focus: { t: t.big, tick: f.tick, kind: f.kind, storey: f.storey, member: f.member ?? null, at: f.at, size: f.floor * 5 } };
}
