// ONE TAKE of Harbour House: a drone, no cut, low over the car park. From the street it skims over the asphalt towards the long low house, the
// bakery and the round church window behind it on the left; there it waits low and wide while the cut floors fire. The house folds in the middle;
// the camera climbs a little and drifts to the side of the bakery, and ends over the car park on the pile, with bakery and church whole behind it.
// When the house is laid into the car park, everything in front of it stands back by the length of the fall.
import { read, runClock, camera, reel, HZ, near, max, min } from './shots.js';

const LEAD = 4.4, MOST = 17.2, REST = 4.2; // seconds before the clock of the fall starts, longest film, seconds of the way up at the end

/** how far the house reaches into the car park at the end (0 when it stays in its place) */
export const reachOf = (f) => max(0, min(24, f.roof(f.end)[2] - 4));
/** over the car park: the pile, the bakery and the church window */
export function lastView(f, tall) {
  const r = f.roof(f.end), x = max(-20, min(20, r[0])), z = reachOf(f), left = max(0, r[1]);
  return tall ? { pos: [-8, 23 + left * 0.4, min(50, 49 + z * 0.1)], at: [-9 + x * 0.3, 2 + left * 0.4, -6 + z * 0.5], fov: 72 } : { pos: [-10, 17 + left * 0.4 + z * 0.3, min(50, 40 + z * 0.5)], at: [-8 + x * 0.3, 2 + left * 0.4, -5 + z * 0.5], fov: 50 };
}

export function plan(run, building, place, { short = false } = {}) {
  const f = read(run, building), tall = place.aspect < 1, held = f.stands, lead = short ? 0.5 : LEAD, fov = (a, b) => (tall ? b : a), z = reachOf(f), back = (p) => [p[0], p[1] + max(0, p[2] + z - 42) * 0.4, min(42, p[2] + z)];

  // ---------------- the clock: as in life; on the way up it runs faster, up to the end of the run: the dust thins
  const down = held ? f.end : f.when(0.15), end = held ? f.end : min(f.end, down + 75), clock = [...new Array(Math.round(lead * HZ)).fill(0), ...runClock(0, end, () => 1)];
  const tUp = (clock.length - 1) / HZ, T = min(MOST, max(short ? 8 : 12.6, tUp + REST)), n = Math.round(T * HZ) - clock.length + 1, more = f.end - end;
  for (let i = 1; i <= n; i++) clock.push(held ? f.end : Math.round(end + min(more, i + (more - n) * (i / n) ** 1.7)));
  for (let i = 1; i < clock.length; i++) clock[i] = max(clock[i], clock[i - 1]);
  const at = (tick) => { let i = 0; while (i < clock.length - 1 && clock[i] < tick) i++; return i / HZ; }, tickOf = (t) => clock[max(0, min(clock.length - 1, Math.round(t * HZ)))];

  // ---------------- the way
  const fire = back(tall ? [4, 4.6, 42] : [6, 3.4, 34]), wide = fov(50, 72), mid = [-3, tall ? 7 : 6, 0];
  const tGo = at(f.b1) + 0.35, tHit = held ? tGo + 3 : at(down), list = [], last = lastView(f, tall);
  if (!short) list.push(
    { t: -1.6, pos: [33, 3.9, 42], at: [-6, 5, -6], fov: fov(50, 70) }, { t: 0, pos: [30, 3.9, 41.5], at: [-6, 5, -6], fov: fov(50, 70) },
    { t: lead - 2.6, pos: back([19, 3.5, 37]), at: [-6, 6, -6], fov: fov(50, 72) }, { t: lead - 1.2, pos: back([12, 3.1, 34]), at: [-4, 6, -3], fov: fov(49, 72) },
  );
  list.push({ t: lead + (short ? -1 : 0.25), pos: near(fire, back([9, 3.2, 35]), 0.15), at: near(mid, [-4, 6, -2], 0.2), fov: wide }, { t: tGo, pos: near(fire, back([5, 3.4, 34]), 0.2), at: mid, fov: wide });
  // with the fold: the eye follows what is left of the house, the camera climbs a little towards the bakery
  const eye = (t) => { const r = f.roof(tickOf(t)); return [r[0] * 0.4 - 2, max(3, r[1] * 0.45), r[2] * 0.4]; };
  const way = [[0.5, back(tall ? [0, 7, 42] : [1, 5.5, 36])], [1, back(tall ? [-5, 13, 42] : [-5, 10, 38])]];
  for (const [u, pos] of way) { const t = tGo + (tHit - tGo) * u; list.push({ t, pos, at: eye(t), fov: wide }); }
  const up = max(tHit + 0.9, min(tUp, T - 2.4));
  list.push({ t: up, pos: near(back([-8, 14, 38]), last.pos, 0.5), at: near(eye(up), last.at, 0.6), fov: near([wide], [last.fov], 0.5)[0] }, { t: T - 0.7, pos: near(last.pos, [-9, 15, 37], 0.04), at: last.at, fov: last.fov }, { t: T, ...last }, { t: T + 1, ...last });
  const shots = [{ name: 'one take', from: 0, to: T, clear: held ? null : down / HZ + 2.2, keys: camera(0, T, list, 0.36), shake: 0.35, hear: { wind: 0.22, loud: [1, 0.2, up, T - 0.6] } }];
  return reel(f, place, clock, shots, { cut: 'onetake', short, settle: [T - 1.4, T], marks: { lead, go: tGo, hit: tHit, up } });
}
