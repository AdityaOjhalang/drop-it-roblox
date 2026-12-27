// BLOCKBUSTER of Brick House, seven pictures: the old quarter, its roofs, and the brick tower in it; a pack on a wall of the ground floor; from the
// street past the music school the two cut floors fire, the middle first; over the roof of the corner shop, slowly, the gap and the tower that begins
// to sink beside it; from far down the street, long lens, it goes down into itself between its little neighbours; the dust rolls out over the
// pavement; and from above the street, in silence, the pile and the two houses that stand.
// All cameras stand on the side of the corner shop (mirrored when it falls to that side). At a cut the time may leap forward.
import { read, runClock, camera, reel, HZ, near, max, min } from './shots.js';
import { lastView, sideOf } from './brick-onetake.js';

export function plan(run, building, place) {
  const f = read(run, building), tall = place.aspect < 1, held = f.stands, m = sideOf(f), clock = [], shots = [], wide = (a, b) => (tall ? b : a), P = (x, y, z) => [m * x, y, z];
  /** a shot: list of ticks, then the camera as places over 0..1 */
  function shot(name, ticks, places, more = {}) {
    const from = clock.length / HZ; clock.push(...ticks);
    const to = clock.length / HZ;
    shots.push({ name, from, to, keys: camera(from, to, places.map(([k, pos, at, fov]) => ({ t: from + (to - from) * k, pos, at, fov })), more.weight ?? 0.3), ...more });
  }
  const still = (tick, seconds) => new Array(Math.round(seconds * HZ)).fill(tick), last = () => clock.at(-1), high = max(...f.waves.map((w) => w.y)), end = f.roof(f.end);

  // 1. the old quarter: roofs near the lens, the tower among them
  const quarter = (k) => [P(58 - 2 * k, 27 - 0.5 * k, 92 - 3 * k), wide([-4 * m, 17, 0], [-1 * m, 19, 0]), wide(46, 62)];
  shot('quarter', still(0, 1.8), [[0, ...quarter(0)], [1, ...quarter(1)]], { shake: 0.1, weight: 0.2, hear: { wind: 0.5 } });

  // 2. a pack on a wall of the lowest cut floor, near the lens, and the bricks above it. The cut comes before it goes off
  const lowest = min(...f.blasts.map((e) => e.storey)), own = f.blasts.filter((e) => e.storey === lowest).sort((a, b) => b.z - a.z + m * (b.x - a.x) * 0.05)[0];
  const s = f.levels[own.storey], by = (dx, up, dz) => [own.x + m * dx, s + up, own.z + dz];
  shot('charge', runClock(0, f.b0 - 8, () => (f.b0 - 8) / 66), [[0, by(1.0, 0.55, 1.9), by(-0.2, wide(1.6, 2.0), 0.1), wide(62, 74)], [1, by(0.9, 0.6, 1.65), by(-0.2, wide(1.65, 2.05), 0.1), wide(62, 74)]], { look: 'inside', focus: 1.7, shake: 0.12, hear: { wind: 0.04, cut: { seconds: 0.03, room: 0.4 } } });

  // 3. from the lot before the tower, over the fence, school and shop at the edges: the cut floors, one after the other, the middle first
  const to3 = held ? f.end : f.b1 + 24, rate3 = min(1, max(0.5, (to3 - last()) / HZ / 2.3)), street = (k) => [P(-4 + 0.8 * k, 6.5 + 0.3 * k, 35 - 0.6 * k), P(0.5, 6 + high * 0.35, 2), wide(52, 72) + high * 0.3];
  shot('street', held ? [...runClock(last(), to3, () => 0.8), ...still(f.end, 1.6)] : runClock(last(), to3, () => rate3), [[0, ...street(0)], [1, ...street(1)]], { shake: 0.4, hear: { wind: 0.1, cut: { seconds: 0.12 } } });

  if (held) shot('stands', still(f.end, 3.4), [[0, P(40, 20, 52), [0, 18, 0], wide(50, 70)], [1, P(37, 22, 49), [0, 22, 0], wide(50, 70)]], { shake: 0.2 });
  else {
    // 4. slowly, over the roof of the corner shop: the gap of the upper cut, six metres of air to the shop, and the tower that begins to sink
    const to4 = max(last() + 60, f.fold.tick + 50), y = min(high, f.fold.y + 2), gap = (k) => [P(29 - 0.6 * k, 10.5 + y * 0.2, 13 + k), P(9, 4 + y * 0.7, 0), wide(58, 72)];
    const from4 = last(), n4 = Math.round(2.3 * HZ), even = Array.from({ length: n4 }, (_, i) => from4 + (to4 - from4) * (i + 1) / n4);
    shot('gap', even, [[0, ...gap(0)], [1, ...gap(1)]], { shake: 0.25 });

    // 5. from the far end of the street, a long lens over the open lot, the music school before it: it goes down between its neighbours
    const from5 = max(last(), f.when(0.8)), to5 = max(from5 + 70, f.when(0.25)), look = (tick) => { const r = f.roof(tick); return [r[0] * 0.4, max(8, r[1] * 0.5), 0]; };
    shot('fall', runClock(from5, to5, () => 1), [[0, P(-56, 3.2, 41), look(from5), wide(28, 44)], [0.5, P(-55.6, 3.2, 40.6), look((from5 + to5) / 2), wide(29, 45)], [1, P(-55.2, 3.2, 40.2), look(to5), wide(30, 46)]], { shake: 0.45, hear: { wind: 0.1 } });

    // 6. low in the street: the dust rolls out over the empty lot towards us, the shop beside it
    const roll = (k) => [P(15 + k, 4.6 + 0.4 * k, 46 + 0.5 * k), [end[0] * 0.3 - 3 * m, 6, 0], wide(60, 72)];
    shot('dust', runClock(last() + 10, max(last() + 70, min(f.end - 60, last() + 100)), () => 1), [[0, ...roll(0)], [1, ...roll(1)]], { shake: 0.3 });
  }

  // 7. silence. Above the street; the time runs faster, so the dust sinks and one sees what is left, and the neighbours whole
  const from7 = held ? f.end : max(last(), min(f.end, f.when(0.12) + 230)), n7 = 200, rest = lastView(f, tall);
  shot('after', new Array(n7).fill(0).map((_, i) => min(f.end, Math.round(from7 + i * (1 + 1.6 * min(1, i / 70))))), [[0, near(rest.pos, P(20, 26, 70), 0.25), rest.at, rest.fov], [1, rest.pos, rest.at, rest.fov]], { clear: held ? null : from7 / HZ - 1.5, shake: 0.1, weight: 0.25, hear: { wind: 0.7, loud: [0.12, 0.12, 0, 1], cut: { seconds: 0.02 } } });
  const [then, after] = shots.slice(-2); // a second in which nothing is heard, over the cut
  then.hear = { ...then.hear, still: [then.to - 0.35, 99] }; after.hear.still = [0, after.from + 0.7];
  clock.push(clock.at(-1));
  return reel(f, place, clock, shots, { cut: 'blockbuster', rest });
}
