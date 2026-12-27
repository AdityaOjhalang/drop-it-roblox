// ONE TAKE of Brick House: a drone, no cut. Low along the front of the corner shop, past its awning, then up and back so that the narrow gap between
// shop and tower opens; there it waits, wide, the music school on the other side in the picture too, while the two cut floors fire. The old tower
// sinks into itself between its little neighbours; the camera rises with the dust and ends high over the street, on the pile and the two houses that stand.
// It works on the side of the corner shop; when the tower falls to that side it is all mirrored.
import { read, runClock, camera, reel, HZ, near, max, min } from './shots.js';

const LEAD = 4.6, MOST = 17.4, REST = 4.4; // seconds before the clock of the fall starts, longest film, seconds of the way up at the end

/** which side the camera works on: 1 the corner shop (+x), -1 the music school. Never under the fall */
export const sideOf = (f) => (f.roof(f.end)[0] > 6 ? -1 : 1);
/** over the street: the pile and both neighbours, whole */
export function lastView(f, tall) {
  const m = sideOf(f), r = f.roof(f.end), x = max(-20, min(20, r[0])), left = max(0, r[1]);
  return tall ? { pos: [m * 8, 44 + left * 0.3, 72 + left * 0.4], at: [x * 0.4, 2 + left * 0.45, 0], fov: 70 + left * 0.1 } : { pos: [m * 14, 28 + left * 0.3, 62 + left * 0.3], at: [x * 0.4, 3.5 + left * 0.45, 0], fov: 44 + left * 0.15 };
}

export function plan(run, building, place, { short = false } = {}) {
  const f = read(run, building), tall = place.aspect < 1, held = f.stands, lead = short ? 0.5 : LEAD, m = sideOf(f), P = (x, y, z) => [m * x, y, z], fov = (a, b) => (tall ? b : a);

  // ---------------- the clock: as in life; on the way up it runs faster, up to the end of the run: the dust thins
  const down = held ? f.end : f.when(0.12), end = held ? f.end : min(f.end, down + 75), clock = [...new Array(Math.round(lead * HZ)).fill(0), ...runClock(0, end, () => 1)];
  const tUp = (clock.length - 1) / HZ, T = min(MOST, max(short ? 8 : 12.6, tUp + REST)), n = Math.round(T * HZ) - clock.length + 1, more = f.end - end;
  for (let i = 1; i <= n; i++) clock.push(held ? f.end : Math.round(end + min(more, i + (more - n) * (i / n) ** 1.7)));
  for (let i = 1; i < clock.length; i++) clock[i] = max(clock[i], clock[i - 1]);
  const at = (tick) => { let i = 0; while (i < clock.length - 1 && clock[i] < tick) i++; return i / HZ; }, tickOf = (t) => clock[max(0, min(clock.length - 1, Math.round(t * HZ)))];

  // ---------------- the way
  const fire = tall ? P(16, 14, 49) : P(20, 10, 48), wide = fov(44, 68), mid = [0, tall ? 15 : 13, 0];
  const tGo = at(f.b1) + 0.35, tHit = held ? tGo + 3 : at(down), list = [], last = lastView(f, tall);
  if (!short) list.push(
    { t: -1.6, pos: P(46, 2.0, 22.5), at: P(14, 15, 0), fov: fov(54, 70) }, { t: 0, pos: P(43, 2.1, 22), at: P(14, 15, 0), fov: fov(54, 70) },
    { t: lead - 2.6, pos: P(31, 3.2, 19.5), at: P(9, 17, 0), fov: fov(56, 72) }, { t: lead - 1.2, pos: P(24, 7, 32), at: P(4, 15, 0), fov: fov(50, 70) },
  );
  list.push({ t: lead + (short ? -1 : 0.25), pos: near(fire, P(22, 8, 40), 0.12), at: near(mid, [0, 14, 0], 0.15), fov: wide }, { t: tGo, pos: near(fire, P(22, 12, 49), 0.1), at: mid, fov: wide });
  // with the fall: the eye follows what is left of the tower, the camera climbs and steps back
  const eye = (t) => { const r = f.roof(tickOf(t)); return [r[0] * 0.5, max(4, r[1] * 0.45), r[2] * 0.4]; };
  const way = [[0.45, near(fire, P(19.5, 14, 50), 0.7)], [1, near(fire, P(18, 21, 51), 0.85)]]; // the street ends at z 50: higher than the roofs before going on
  for (const [u, pos] of way) { const t = tGo + (tHit - tGo) * u; list.push({ t, pos, at: eye(t), fov: wide }); }
  const up = max(tHit + 0.9, min(tUp, T - 2.4));
  list.push({ t: up, pos: near(P(16, 26, 56), last.pos, 0.4), at: near(eye(up), last.at, 0.6), fov: near([wide], [last.fov], 0.5)[0] }, { t: T - 0.7, pos: near(last.pos, P(14, 28, 58), 0.04), at: last.at, fov: last.fov }, { t: T, ...last }, { t: T + 1, ...last });
  const shots = [{ name: 'one take', from: 0, to: T, clear: held ? null : down / HZ + 2.2, keys: camera(0, T, list, 0.36), shake: 0.35, hear: { wind: 0.22, loud: [1, 0.2, up, T - 0.6] } }];
  return reel(f, place, clock, shots, { cut: 'onetake', short, settle: [T - 1.4, T], marks: { lead, go: tGo, hit: tHit, up } });
}
