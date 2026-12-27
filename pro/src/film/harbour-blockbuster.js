// BLOCKBUSTER of Harbour House, seven pictures: from the street corner the long low house, the bakery beside it and the church behind; a pack on a
// column at its front; from the far end, past the excavator, the cut floors fire along the whole length, the middle first; straight in front, slowly,
// the middle sinks and both ends fold in towards it; a long lens from the street: it comes down before the church window; the dust runs over the
// asphalt of the car park towards us; and over the car park, in silence, the pile, the bakery and the church.
// When the house is laid into the car park, the cameras in front of it stand back by the length of the fall. At a cut the time may leap forward.
import { read, runClock, camera, reel, HZ, near, max, min } from './shots.js';
import { lastView, reachOf } from './harbour-onetake.js';

export function plan(run, building, place) {
  const f = read(run, building), tall = place.aspect < 1, held = f.stands, clock = [], shots = [], wide = (a, b) => (tall ? b : a), z = reachOf(f), back = (p) => [p[0], p[1] + max(0, p[2] + z - 42) * 0.4, min(42, p[2] + z)];
  /** a shot: list of ticks, then the camera as places over 0..1 */
  function shot(name, ticks, places, more = {}) {
    const from = clock.length / HZ; clock.push(...ticks);
    const to = clock.length / HZ;
    shots.push({ name, from, to, keys: camera(from, to, places.map(([k, pos, at, fov]) => ({ t: from + (to - from) * k, pos, at, fov })), more.weight ?? 0.3), ...more });
  }
  const still = (tick, seconds) => new Array(Math.round(seconds * HZ)).fill(tick), last = () => clock.at(-1), high = max(...f.waves.map((w) => w.y)), end = f.roof(f.end);

  // 1. the street corner: the long low house, the bakery near it, the church behind
  const corner = (k) => [[-53 + 1.5 * k, 13 - 0.3 * k, 45 - k], wide([-6, 5, -4], [-14, 6, -8]), wide(44, 64)];
  shot('corner', still(0, 1.8), [[0, ...corner(0)], [1, ...corner(1)]], { shake: 0.1, weight: 0.2, hear: { wind: 0.5 } });

  // 2. a pack on a front column of the lowest cut floor, near the lens. The cut comes before it goes off
  const lowest = min(...f.blasts.map((e) => e.storey)), own = f.blasts.filter((e) => e.storey === lowest).sort((a, b) => b.z - a.z + (a.tick - b.tick) * 0.01)[0];
  const s = f.levels[own.storey], side = own.x > 0 ? -1 : 1, by = (dx, up, dz) => [own.x + side * dx, s + up, own.z + dz];
  shot('charge', runClock(0, f.b0 - 8, () => (f.b0 - 8) / 66), [[0, by(1.0, 0.55, 1.9), by(-0.2, wide(1.6, 2.0), 0.1), wide(62, 74)], [1, by(0.9, 0.6, 1.65), by(-0.2, wide(1.65, 2.05), 0.1), wide(62, 74)]], { look: 'inside', focus: 1.7, shake: 0.12, hear: { wind: 0.04, cut: { seconds: 0.03, room: 0.4 } } });

  // 3. from the far end, low, past the excavator: the cut floors fire along the whole house, the middle first
  const to3 = held ? f.end : f.b1 + 24, rate3 = min(1, max(0.5, (to3 - last()) / HZ / 2.3)), along = (k) => [[39 - k, 4.6 + 0.2 * k, 29 - 0.5 * k + z * 0.4], [-3, 4 + high * 0.3, 0], wide(46, 66)];
  shot('along', held ? [...runClock(last(), to3, () => 0.8), ...still(f.end, 1.6)] : runClock(last(), to3, () => rate3), [[0, ...along(0)], [1, ...along(1)]], { shake: 0.4, hear: { wind: 0.1, cut: { seconds: 0.12 } } });

  if (held) shot('stands', still(f.end, 3.4), [[0, [8, 9, 44], [0, 8, 0], wide(48, 70)], [1, [6, 10, 42], [0, 9, 0], wide(48, 70)]], { shake: 0.2 });
  else {
    // 4. straight in front, slowly: the middle sinks, both ends fold in
    const to4 = max(last() + 60, f.fold.tick + 60), fold = (k) => [back([1 - k, 6.5 + 0.3 * k, 33 - k]), [0, 4.5, 0], wide(54, 76)];
    const from4 = last(), n4 = Math.round(2.4 * HZ), even = Array.from({ length: n4 }, (_, i) => from4 + (to4 - from4) * (i + 1) / n4);
    shot('fold', even, [[0, ...fold(0)], [1, ...fold(1)]], { shake: 0.25 });

    // 5. a long lens from the street: it comes down before the church window and the bakery
    const from5 = max(last(), f.when(0.7)), to5 = max(from5 + 70, f.when(0.2)), look = (tick) => { const r = f.roof(tick); return [r[0] * 0.3 - 7, max(5, r[1] * 0.5 + 2), r[2] * 0.3 - 6]; };
    shot('church', runClock(from5, to5, () => 1), [[0, [7, 4.8, 46], look(from5), wide(26, 40)], [0.5, [6.6, 4.8, 45.8], look((from5 + to5) / 2), wide(26.5, 41)], [1, [6.2, 4.8, 45.6], look(to5), wide(27, 42)]], { shake: 0.45, hear: { wind: 0.1 } });

    // 6. the dust runs over the asphalt towards us
    const run6 = (k) => [back([17 + k, 3.6 + 0.3 * k, 27 + k]), [end[0] * 0.3 - 4, 3.5, end[2] * 0.3], wide(58, 72)];
    shot('dust', runClock(last() + 10, max(last() + 70, min(f.end - 60, last() + 100)), () => 1), [[0, ...run6(0)], [1, ...run6(1)]], { shake: 0.3 });
  }

  // 7. silence. Over the car park; the time runs faster, so the dust sinks and one sees what is left, and the bakery and the church whole
  const from7 = held ? f.end : max(last(), min(f.end, f.when(0.15) + 230)), n7 = max(200, Math.round(12.6 * HZ) - clock.length), rest = lastView(f, tall); // a low house falls fast: the last picture stays longer
  shot('after', new Array(n7).fill(0).map((_, i) => min(f.end, Math.round(from7 + i * (1 + 1.6 * min(1, i / 70))))), [[0, near(rest.pos, [-2, rest.pos[1] + 3, rest.pos[2]], 0.5), rest.at, rest.fov], [1, rest.pos, rest.at, rest.fov]], { clear: held ? null : from7 / HZ - 1.5, shake: 0.1, weight: 0.25, hear: { wind: 0.7, loud: [0.12, 0.12, 0, 1], cut: { seconds: 0.02 } } });
  const [then, after] = shots.slice(-2); // a second in which nothing is heard, over the cut
  then.hear = { ...then.hear, still: [then.to - 0.35, 99] }; after.hear.still = [0, after.from + 0.7];
  clock.push(clock.at(-1));
  return reel(f, place, clock, shots, { cut: 'blockbuster', rest });
}
