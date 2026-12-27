// ONE TAKE of Pencil Office: a drone, no cut. Low along the shops of the sunny street towards the house, up over the eaves of the row, and there one
// looks down at its foot when the charges run, row after row. Then the house falls like a tree along the strip, and the camera goes with it, over
// the roofs beside it, ahead of the falling top; and up in front of the strip, where one sees what lies there.
// It stays on the right side, against the low sun; when the house falls to the right it is all mirrored.
import { read, runClock, camera, reel, HZ, near, max, min } from './shots.js';

const LEAD = 4.7, MOST = 17.6, REST = 4.2; // seconds before the clock of the fall starts, longest film, seconds of the way up at the end

/** which side the camera works on: 1 right, -1 left. Never under the fall */
export const sideOf = (f) => { const [x, , z] = f.roof(f.end); return x > 14 && x > Math.abs(z) ? -1 : 1; };
/** over the end of the strip: all that lies there, or stands */
export function lastView(f, tall) {
  const m = sideOf(f), r = f.roof(f.end), far = max(0, min(60, r[2])), left = r[1];
  return { pos: [m * 12, 47 + left * 0.1, 100 + far * 0.72 + left * 0.3], at: [r[0] * 0.35, 2 + left * 0.46, 6 + far * 0.5], fov: (tall ? 64 : 50) + left * 0.1 };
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
  const high = max(...f.waves.map((w) => w.y)), k = max(0, min(1.4, (high - 2) / 25)); // charges high up: from further away, so that every cut floor is in the picture
  const fire = P(35 + 9 * k, 19 + 9 * k, 27 + 24 * k), foot = [0, fov(4, 6) + 14 * k, 1], wide = fov(50, 66) + 12 * k;
  const tGo = at(f.b1) + 0.35, tHit = held ? tGo + 3 : at(down), list = [], last = lastView(f, tall);
  if (!short) list.push(
    { t: -1.6, pos: P(19.4, 2.0, 126), at: P(5, 27, 0), fov: fov(60, 70) }, { t: 0, pos: P(19.4, 2.1, 108), at: P(5, 27, 0), fov: fov(60, 70) },
    { t: lead - 2.4, pos: P(19.4, 3.4, 76), at: P(4, 27, 0), fov: fov(63, 72) }, { t: lead - 1.3, pos: P(20.6, 11, 57), at: P(3, 20, 0), fov: fov(60, 72) },
  );
  list.push({ t: lead + (short ? -1 : 0.25), pos: near(fire, P(34, 21, 44), 0.12), at: near(foot, [0, 14, 0], 0.15), fov: wide }, { t: tGo, pos: near(fire, P(40, 24, 40), 0.18), at: foot, fov: wide });
  // with the fall: the eye follows what is left of the house, the camera goes ahead of the top
  const eye = (t) => { const r = f.roof(tickOf(t)); return [r[0] * 0.5, max(5, r[1] * 0.5), r[2] * 0.5]; }, far = held ? 0 : max(0, min(1, f.roof(f.end)[2] / 50));
  const way = [[0.4, P(43, 27, 52)], [0.75, P(35, 34, 74)], [1, P(20, 38, 87 + 3 * far)]];
  for (const [u, pos] of way) { const t = tGo + (tHit - tGo) * u; list.push({ t, pos, at: eye(t), fov: near([wide], [fov(66, 78)], min(1, u * 1.6))[0] }); }
  const up = max(tHit + 0.9, min(tUp, T - 2.4));
  list.push({ t: up, pos: near(P(18, 42, 99), last.pos, 0.18), at: near(eye(up), last.at, 0.6), fov: near([fov(66, 78)], [last.fov], 0.5)[0] }, { t: T - 0.7, pos: near(last.pos, P(12, 42, 90), 0.04), at: last.at, fov: last.fov }, { t: T, ...last }, { t: T + 1, ...last });
  const shots = [{ name: 'one take', from: 0, to: T, clear: held ? null : down / HZ + 2.2, keys: camera(0, T, list, 0.36), shake: 0.35, hear: { wind: 0.22, loud: [1, 0.2, up, T - 0.6] } }];
  return reel(f, place, clock, shots, { cut: 'onetake', short, settle: [T - 1.4, T], marks: { lead, go: tGo, hit: tHit, up } });
}
