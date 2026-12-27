// BLOCKBUSTER: cuts, strong contrast in size. Far with people, inside at a charge, the street, the break in slow motion, falling beside the
// facade, the dust in the street, and the silence of the first place again.
// All cameras stand to the left and in front of the tower, so the sun is behind it or beside it and the house never changes sides.
// At a cut the time may leap forward (view.leap catches up what lies between).
import { read, runClock, camera, reel, HZ, lens, near, abs, max, min } from './shots.js';
import { TERRACE } from '../look/world/terrace.js';
import { shownAt } from '../look/blast/wave.js';

export function plan(run, building, place) {
  const f = read(run, building), H = f.high, tall = place.aspect < 1, held = f.stands, seen = shownAt(run.events), clock = [], shots = [];
  const wide = (a, b) => (tall ? b : a);
  /** a shot: list of ticks, then the camera as places over 0..1 or as a function of [seconds, tick] */
  function shot(name, ticks, places, more = {}) {
    const from = clock.length / HZ; clock.push(...ticks);
    const to = clock.length / HZ, long = to - from, own = (t) => ticks[max(0, min(ticks.length - 1, Math.round((t - from) * HZ)))];
    const path = typeof places === 'function' ? (t) => places(own(t), (t - from) / long) : places.map(([k, pos, at, fov]) => ({ t: from + long * k, pos, at, fov }));
    shots.push({ name, from, to, evening: more.look === 'far' ? 1 : 0.8, keys: camera(from, to, path, more.weight ?? 0.3), ...more });
  }
  const still = (tick, seconds) => new Array(Math.round(seconds * HZ)).fill(tick), last = () => clock.at(-1);

  // 1. far away, people on a roof. The first charges flash without a sound; the bang comes two seconds later
  const { x, z, floor, look } = TERRACE, right = [-look[1], look[0]], spot = (back, side, up) => [x - look[0] * back + right[0] * side, floor + up, z - look[1] * back + right[1] * side];
  const full = (() => { let t = f.crash.tick; while (t < f.end && f.front('side', t)[0] > -127) t++; return t; })(); // the dust has come to the barrier of the side street
  const outer = f.blasts.filter((e) => max(abs(e.x), abs(e.z)) > 8), late = !held && outer.some((e) => seen.get(e) > f.b0 + 80);
  const far = (y, k = 0) => [spot(wide(6.4, 7.4) + k, wide(0.35, 0.1), wide(1.62, 1.7)), [right[0] * wide(-14, 4), y, right[1] * wide(-14, 4)], wide(15.4, 21)];
  const seconds1 = late ? 1.7 : 2.1, farTicks = [...still(0, seconds1), ...(late ? runClock(0, f.b0 + 14, (t) => (t > f.b0 ? 0.5 : 1)) : [])];
  shot('far', farTicks, [[0, ...far(H * 0.53, 0.25)], [1, ...far(H * 0.53, 0)]], { look: 'far', shake: 0, weight: 0.2, hear: { wind: 0.55, talk: 0.5 } });

  // 2. inside: a charge near the lens; the cut to the street comes just before it goes off
  const near0 = last(), list = outer.filter((e) => seen.get(e) >= near0 + 6 || !late), first = min(...list.map((e) => seen.get(e))), wave = list.filter((e) => abs(seen.get(e) - first) < 24);
  const own = [...wave].sort((a, b) => score(b) - score(a))[0], go = seen.get(own);
  const s = f.levels[own.storey], [nx, nz] = abs(own.x) > abs(own.z) ? [Math.sign(own.x), 0] : [0, Math.sign(own.z)], side = nx ? -Math.sign(own.z) : -Math.sign(own.x); // out through the glass; along it, to the middle
  const by = (out, along, up) => [own.x + nx * out + (nx ? 0 : along * side), s + up, own.z + nz * out + (nx ? along * side : 0)];
  const leave = max(near0 + 1, go - 9), // the cut comes just before the charge: from the street one sees it go off
    span = (leave - max(near0, go - 44)) / HZ, slow = span / min(2, max(1.5, span / 0.25));
  shot('inside', runClock(max(near0, go - 44), leave, () => slow), tall ? [[0, by(-1.95, 1.15, 1.62), by(-0.45, 0.1, 1.26), 60], [1, by(-1.72, 1.0, 1.56), by(-0.45, 0.09, 1.28), 60]] : [[0, by(-1.62, 1.3, 1.62), by(-0.1, 0.02, 1.33), 44], [1, by(-1.36, 1.08, 1.56), by(-0.1, 0.06, 1.35), 44]], { look: 'inside', light: near0 ? 0.85 : 1.6, charge: { e: own, out: [nx, nz], side, floor: s }, focus: wide(1.25, 1.5), shake: 0.12, hear: { wind: 0.04, cut: { seconds: 0.03, room: 1 } } });

  // 3. from the street: the cuts one after the other, each on its own floor
  const next = f.blasts.map((e) => seen.get(e)).filter((t) => t > last()), start3 = next.length ? max(last(), min(...next) - 40) : last();
  const fired = max(...f.blasts.map((e) => seen.get(e))), end3 = held ? start3 + 40 : min(max(fired + 21, start3 + 112), max(start3 + 70, f.fold.tick - 14));
  const run3 = (t) => (fired - start3 < 60 && t < fired ? 0.45 : 1); // all at once: a little slower, so one sees them one by one
  const street = (y, dz) => [[10, wide(1.4, 1.5), 96 - dz], [0, y, 0], wide(74, 80)];
  shot('street', held ? [...runClock(start3, min(f.end, end3), run3), ...still(f.end, 1.7)] : runClock(start3, min(f.end, end3), run3), [[0, ...street(52, 0)], [1, ...street(48, 2)]], { shake: 0.35, hear: { wind: 0.12, cut: { seconds: 0.15 } } });

  // 4. slow motion, the moment it gives way. It waits for the break of this run
  const Y = f.fold.y, from4 = max(last(), f.fold.tick - 26), high = max(38, min(Y, H * 0.8)), medium = (dx, dy) => [wide([-74 + dx, 24 + high * 0.34 + dy, 66], [-86 + dx, 24 + high * 0.34 + dy, 78]), [-3, high, 0], wide(43, 52)];
  if (held) shot('stands', still(f.end, 3.2), [[0, [-66, 16, 60], [-2, 17, 0], wide(44, 58)], [1, [-59, 19, 58], [-2, 22, 0], wide(44, 58)]], { shake: 0.2 });
  else {
    const ticks = runClock(from4, from4 + 80, (t) => (t > from4 + 22 && t < from4 + 70 ? 0.42 : 1));
    shot('break', ticks, [[0, ...medium(0, 0)], [1, ...medium(5, -2)]], { shake: 0.25 });

    // 5. falling beside the facade with the top, as far as it goes down
    const stop = max(52, f.roof(min(f.end, f.crash.tick + 60))[1] + 9); let to5 = last() + 60;
    while (to5 < full - 84 && f.roof(to5)[1] > stop) to5 += 2;
    const from5 = max(last(), to5 - 122), lean = f.roof(to5)[2] > 14, off = lean ? [-37, 7, 5] : [-22, -1, 22];
    shot('falling', runClock(from5, to5, () => 1), (tick) => { const r = f.roof(tick); return [r[0] + off[0], r[1] + off[1], r[2] + off[2], r[0] - (lean ? 5 : 7), r[1] * 0.36, r[2] * 0.55 + 1, lens(wide(72, 84))]; }, { shake: 0.3, weight: 0.26 });

    // 6. the street: the dust front takes one car after the other
    const from6 = max(last(), full - 110);
    shot('dust', runClock(from6, full, () => max(0.6, (full - from6) / 126)), [[0, wide([-146.5, 1.9, -46.6], [-147, 2.1, -47]), [-60, 9.5, -47.5], wide(42, 58)], [1, wide([-148.6, 1.75, -46.6], [-149, 1.9, -47]), [-60, 9.5, -47.5], wide(42, 58)]], { shake: 0.2 });
  }

  // 7. silence. The same roof, the same people. The time runs faster here, so the dust has sunk and the gap is seen
  const from7 = held ? f.end : max(last(), f.crash.tick + 240);
  const ticks7 = new Array(186).fill(0).map((_, i) => Math.round(from7 + i * min(1, i / 60) * 2)).map((t) => min(f.end, t));
  shot('gap', ticks7, [[0, ...far(H * (held ? 0.53 : 0.4), 0)], [1, ...far(H * (held ? 0.53 : 0.4), 0.3)]], { look: 'far', clear: held ? null : from7 / HZ + 0.2, shake: 0, weight: 0.2, hear: { wind: 0.85, talk: 1, loud: [0.1, 0.1, 0, 1], cut: { seconds: 0.02 } } });
  const [then, end] = shots.slice(-2); // a second in which nothing is heard, over the cut
  then.hear = { ...then.hear, still: [then.to - 0.4, 99] }; end.hear.still = [0, end.from + 0.6];
  clock.push(clock.at(-1));
  return reel(f, place, clock, shots, { cut: 'blockbuster', rest: { pos: wide([97.5, H * 0.7, 200], [90, H * 0.74, 206]), at: wide([-6, H * 0.45, 0], [4, H * 0.4, 0]), fov: wide(64, 72) } });

  /** which charge the camera sits at: a late one on the sunny side, with the town behind it */
  function score(e) { return seen.get(e) * (late || held ? 0.05 : -0.1) + (abs(e.x) > abs(e.z) ? Math.sign(e.x) * 1.0 : Math.sign(e.z) * 0.3); }
}
