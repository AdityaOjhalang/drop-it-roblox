// BLOCKBUSTER of Pencil Office, eight pictures: the town in the morning, and the house in it; a charge at a foot of it; from the street the rows fire one after the
// other; close at the gap, slowly, how the house begins to tip; from the end of the strip it comes down towards us like a tree; from straight above it
// lies down between the two rows of houses; the dust rises over their roofs like surf; and from the first place, in silence, the gap in the town.
// All cameras stand to the right of the way of the fall (mirrored when it falls to the right). At a cut the time may leap forward.
import { read, runClock, camera, reel, HZ, near, abs, max, min } from './shots.js';
import { lastView, sideOf } from './pencil-onetake.js';

export function plan(run, building, place) {
  const f = read(run, building), tall = place.aspect < 1, held = f.stands, m = sideOf(f), clock = [], shots = [], wide = (a, b) => (tall ? b : a), P = (x, y, z) => [m * x, y, z];
  /** a shot: list of ticks, then the camera as places over 0..1 */
  function shot(name, ticks, places, more = {}) {
    const from = clock.length / HZ; clock.push(...ticks);
    const to = clock.length / HZ;
    shots.push({ name, from, to, keys: camera(from, to, places.map(([k, pos, at, fov]) => ({ t: from + (to - from) * k, pos, at, fov })), more.weight ?? 0.3), ...more });
  }
  const still = (tick, seconds) => new Array(Math.round(seconds * HZ)).fill(tick), last = () => clock.at(-1), high = max(...f.waves.map((w) => w.y)), end = f.roof(f.end), far = max(0, min(60, end[2]));

  // 1. the house stands in the morning
  const dawn = (k) => [P(71.5 - k, 46 - k, 98 - 2 * k), wide([-5 * m, 31, 15], [-1 * m, 34, 6]), wide(52, 60)];
  shot('dawn', still(0, 1.8), [[0, ...dawn(0)], [1, ...dawn(1)]], { shake: 0.1, weight: 0.2, hear: { wind: 0.5 } });

  // 2. at a corner of the foot: a charge near the lens, and the whole house above it. The cut comes before the first one goes off
  const outer = f.blasts.filter((e) => max(abs(e.x), abs(e.z)) > 6), first = min(...outer.map((e) => e.storey)), own = outer.filter((e) => e.storey === first).sort((a, b) => b.z + m * b.x * 0.4 - (a.z + m * a.x * 0.4))[0];
  const s = f.levels[own.storey], face = abs(own.z) >= abs(own.x) ? [0, Math.sign(own.z)] : [Math.sign(own.x), 0], side = face[0] ? -Math.sign(own.z || 1) : -Math.sign(own.x || 1), by = (out, along, up) => [own.x + face[0] * out + (face[0] ? 0 : -along * side), s + up, own.z + face[1] * out + (face[0] ? -along * side : 0)];
  shot('inside', runClock(0, f.b0 - 8, () => (f.b0 - 8) / 66), [[0, by(1.95, 0.95, 0.5), by(0.3, wide(-0.5, -0.1), 1.95), wide(64, 74)], [1, by(1.7, 0.85, 0.52), by(0.3, wide(-0.5, -0.1), 2.0), wide(64, 74)]], { look: 'inside', focus: 1.7, shake: 0.12, hear: { wind: 0.04, cut: { seconds: 0.03, room: 0.4 } } });

  // 3. from the street: the cuts of the plan one after the other, each on its own floor
  const to3 = held ? f.end : f.b1 + 24, rate3 = min(1, max(0.5, (to3 - last()) / HZ / 2.3)), street = (z) => [P(21, 2.5, z), P(2, 13 + high * 0.36, 0), wide(66, 76) + high * 0.12];
  shot('street', held ? [...runClock(last(), to3, () => 0.8), ...still(f.end, 1.6)] : runClock(last(), to3, () => rate3), [[0, ...street(47)], [1, ...street(45)]], { shake: 0.4, hear: { wind: 0.1, cut: { seconds: 0.12 } } });

  if (held) shot('stands', still(f.end, 3.4), [[0, P(60, 27, 40), [0, 26, 0], wide(60, 72)], [1, P(56, 29, 37), [0, 34, 0], wide(60, 72)]], { shake: 0.2 });
  else {
    // 4. slowly: the gap, and what stands on it begins to tip
    const to4 = max(last() + 60, f.fold.tick + 50), y = f.fold.y, gap = (k) => [P(21.4 - 0.5 * k, 3.4 + y * 0.5, -20 + k), [1 * m, 6 + y * 0.9, 5], wide(60, 72)];
    const from4 = last(), n4 = Math.round(2.3 * HZ), even = Array.from({ length: n4 }, (_, i) => from4 + (to4 - from4) * (i + 1) / n4); // evenly to the last picture
    shot('gap', even, [[0, ...gap(0)], [1, ...gap(1)]], { shake: 0.25 });

    // 5. from the end of the strip: the tree falls towards us. When the workshop stands on the strip: over its roof
    const { x0, z0, w, data, unit } = place.ground; let hall = 0;
    for (let z = 55; z < 88; z++) for (let x = -10; x <= 10; x++) hall = max(hall, data[Math.floor(z - z0) * w + Math.floor(x - x0)] * unit);
    const eye = hall > 4 ? hall + 3.2 : 1.5;
    const from5 = max(last(), f.when(0.76)), to5 = max(from5 + 70, f.when(0.3)), look = (tick) => { const r = f.roof(tick); return [r[0] * 0.4, max(12, r[1] * 0.6), r[2] * 0.5]; };
    shot('tree', runClock(from5, to5, () => 1), [[0, P(3.2, eye, 88), look(from5), wide(64, 76)], [0.5, P(3.1, eye, 88.6), look((from5 + to5) / 2), wide(66, 78)], [1, P(3, eye, 89.2), look(to5), wide(70, 82)]], { shake: 0.45, hear: { wind: 0.1 } });

    // 6. from above: it lies down between the houses
    const to6 = max(last() + 60, f.when(0.12) + 24), over = (k) => [P(13, 116 - 7 * k, 28 + far * 0.62), [end[0] * 0.4, 0, 3 + far * 0.6], wide(52, 62)];
    shot('above', runClock(last(), to6, () => min(1, (to6 - last()) / HZ / 1.5)), [[0, ...over(0)], [1, ...over(1)]], { shake: 0.2 });

    // 7. over the roofs of the row: the dust comes up behind them
    const surf = far > 25 ? (k) => [P(61 + 2 * k, 19.5, 62), [0, wide(12, 18), 44], wide(50, 56)] : (k) => [P(60 + 2 * k, 27, 27), [0, wide(13, 19), 5], wide(52, 58)];
    shot('surf', runClock(last() + 10, min(f.end - 60, last() + 105), () => 1), [[0, ...surf(0)], [1, ...surf(1)]], { shake: 0.3 });
  }

  // 8. silence. The first place again; the time runs faster, so the dust sinks and one sees what is left
  const from8 = held ? f.end : max(last(), min(f.end, f.when(0.12) + 230)), n8 = 200;
  shot('after', new Array(n8).fill(0).map((_, i) => min(f.end, Math.round(from8 + i * (1 + 1.6 * min(1, i / 70))))), [[0, ...dawn(1)], [1, ...near8(1), wide(50, 60)]], { clear: held ? null : from8 / HZ - 1.5, shake: 0.1, weight: 0.25, hear: { wind: 0.7, loud: [0.12, 0.12, 0, 1], cut: { seconds: 0.02 } } });
  function near8() { const [pos, at] = dawn(1); return [near(pos, [0, 20, 30], 0.03), held ? at : near(at, [0, 6, 30], 0.3)]; }
  const [then, after] = shots.slice(-2); // a second in which nothing is heard, over the cut
  then.hear = { ...then.hear, still: [then.to - 0.35, 99] }; after.hear.still = [0, after.from + 0.7];
  clock.push(clock.at(-1));
  return reel(f, place, clock, shots, { cut: 'blockbuster', rest: lastView(f, tall) });
}
