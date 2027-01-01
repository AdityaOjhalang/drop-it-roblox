// The film of the round house: one wide picture in which the whole ring lets go, then nearer, where it comes down slowly over its own floors, and out
// again over the pile. The head of the camera goes with the ring, so a part of the house is always in the picture. All from the open corner of
// the block. Same rules and the same shape of result as director.js: pure data, no chance.
import { facts, kit, poseAt, proof } from './director.js';
const { ceil, cos, floor, hypot, log, max, min, PI, sin, tan } = Math;
const HZ = 60, RAD = PI / 180, PRE = 0.68, SLOW = 0.36, LONGEST = 10, CORNER = PI / 4;

/** what decides here: the moment the ring is on its way, a third of its fall behind it. When it hangs: the foot of the house, with its columns gone */
export function drumFacts(run, building) {
  const f = { ...facts(run, building), drum: true }, { bodies, ring, grid } = building, R = ring.radius * 0.72, first = run.events.find((e) => e.type === 'release')?.tick ?? 0;
  if (f.b0 === null) f.b0 = f.b1 = first;
  if (f.stands) return { ...f, tick: min(run.ticks - 10, f.b1 + 40), at: [R, grid.height * 0.6, R], member: null };
  const upper = bodies.map((b, i) => i).filter((i) => bodies[i].kind === 'slab' && bodies[i].storey >= grid.storeys / 2);
  const middle = (tick) => { const p = run.pose(tick); return [0, 1, 2].map((k) => upper.reduce((s, i) => s + p[i * 7 + k], 0) / upper.length); };
  const top = middle(first)[1], low = middle(run.ticks)[1];
  let tick = first;
  while (tick < run.ticks - 10 && middle(tick)[1] > top - (top - low) * 0.36) tick++;
  const [x, y, z] = middle(tick);
  return { ...f, tick, at: [x + R, y, z + R], kind: 'hinge', storey: floor(y / grid.height) };
}

/** opts as in director.js */
export function plan(run, building, place, { take = 0, short = false, slow = true } = {}) {
  const { clamp, soft, mix, look, outline, roomy, clear, clutter, dusty, untouched, whenOf } = kit;
  const f = drumFacts(run, building), g = place.ground, tall = place.aspect < 1;
  // ---------------- the clock: slow while the ring is in the air. A house that creeps, or stops halfway and slides on, runs faster after that and
  // fastest while it only waits: the film ends when nothing large moves any more, after ten seconds, or twelve when it goes twice
  const TAIL = f.stands ? 1.3 : 0.8, slabs = building.bodies.map((b, i) => i).filter((i) => building.bodies[i].kind === 'slab');
  const busy = []; // every ten ticks: does more than a tenth of the floors move faster than a metre a second?
  for (let t = 0; t < f.end && !f.stands; t += 10) { const a = run.pose(t).slice(), b = run.pose(min(f.end, t + 10)); busy.push(slabs.filter((i) => hypot(...[0, 1, 2].map((k) => a[i * 7 + k] - b[i * 7 + k])) > 0.17).length > slabs.length * 0.1); }
  const moved = (busy.lastIndexOf(true) + 1) * 10, last = f.stands ? f.end : min(f.end, max(moved + 20, f.still + 20)), most = moved > 720 ? 12 : LONGEST;
  /** the ticks of the pictures, when what comes after the slow moment runs `fast` times as fast */
  const clockAt = (fast) => {
    const list = Array((short ? 3 : PRE * HZ + 0.99) | 0).fill(0); let speed = 1;
    for (let tick = 0; tick < last && list.length < 20 * HZ;) {
      const k = slow && !f.stands ? min(soft((tick - f.tick + 34) / 20), soft((f.tick + 30 - tick) / 20)) : 0, free = tick > f.tick + 30, wait = free && !busy.slice(floor(tick / 10), floor(tick / 10) + 6).some(Boolean);
      const wish = f.stands ? clamp((last - tick) / 20, 0.05, 1) : free ? (wait ? min(8, 1 + (fast - 1) * 3) : fast) : 1 - (1 - (short ? kit.LIVE : SLOW)) * k;
      speed = free ? clamp(wish, speed / 1.1, speed * 1.1) : wish;
      tick = min(f.end, tick + speed); // a house that hangs comes softly to a stop
      list.push(tick);
    }
    return list;
  };
  let fast = 1; while (!f.stands && fast < 6 && clockAt(fast).length > (most - TAIL) * HZ) fast += 0.05;
  const list = clockAt(fast);
  for (let i = 0; i < TAIL * HZ - 0.5; i++) list.push(min(f.end, list.at(-1) + 1));
  const clock = Float32Array.from(list), seconds = (clock.length - 1) / HZ, ticks = (at) => clock[clamp(floor(at * HZ), 0, clock.length - 1)], when = (tick) => whenOf(clock, tick);
  const t = { b0: when(f.b0), b1: when(f.b1), big: when(f.tick), land: when(f.land) };
  const film = { place, clock, seconds, shots: [], facts: f, t, take, short, rest: [seconds, seconds], focus: { t: t.big, tick: f.tick, kind: f.kind, storey: f.storey, member: f.member ?? null, at: f.at, skin: f.at, size: 10 } };
  const lying = outline(run, f, f.end), side = (k) => lying.map((p) => p[k]), pile = { x0: min(...side(0)), x1: max(...side(0)), z0: min(...side(2)), z1: max(...side(2)) };
  const shapes = new Map(), shape = (tick) => { const k = min(f.end, floor(tick / 2) * 2); if (!shapes.has(k)) shapes.set(k, outline(run, f, k)); return shapes.get(k); };

  // ---------------- where the camera may stand, and what it likes best in the three versions
  const round = (yaws, fars, ys) => yaws.flatMap((yaw) => fars.flatMap((far) => ys.map((y) => [sin(yaw) * far, y, cos(yaw) * far]))), at = (yaw, far, y) => [sin(yaw) * far, y, cos(yaw) * far], YAWS = [0, 0.12, -0.12, 0.25, -0.25, 0.4].map((v) => CORNER + v);
  const SCENES = {
    wide: { spots: round(YAWS, [56, 64, 74, 86, 98], [7, 12, 18, 25, 34, 46]), like: [at(CORNER, 74, 25), at(CORNER - 0.12, 64, 46), at(CORNER + 0.12, 86, 12)][take % 3], push: 0.05, rise: 0.8, most: tall ? 70 : 54 },
    near: { spots: round(YAWS, [34, 39, 45, 52, 60], [2.4, 5, 9, 14, 20, 28, 36]), like: [at(CORNER + 0.12, 45, 14), at(CORNER, 45, 36), at(CORNER - 0.12, 52, 5)][take % 3], push: 0.05, rise: -0.6, most: 74 },
  };
  const box = (r) => [-r, r].flatMap((d) => [[f.at[0] + d, f.at[1], f.at[2] - d], [f.at[0], max(0.5, f.at[1] + d), f.at[2]]]); // round what decides
  /** the near picture is about the edge on which the ring comes down: of a high house only the lower part */
  const lower = (points) => { const high = max(14, max(...points.map((p) => p[1])) * 0.62); return points.map(([x, y, z]) => [x, min(y, high), z]); };
  /** a real camera from a to b. Its head follows the ring a moment ahead; when the house only hangs, it goes to its foot */
  function follow(scene, a) {
    const s = SCENES[scene.name], length = scene.to - scene.from, n = max(3, Math.round(length / 0.2)), go = min(s.push, length * 0.02), keys = [];
    for (let i = 0; i <= n; i++) {
      const u = i / n, tick = ticks(scene.from + length * u), pos = [a[0] * (1 - go * u), a[1] + min(1, length / 3) * s.rise * u, a[2] * (1 - go * u)];
      const ring = [...shape(tick), ...shape(tick + 14)], c = look(pos, scene.name === 'wide' ? ring : f.stands ? [...box(17), [0, 12, 0]] : lower(ring), place, 2);
      keys.push([...pos, ...c.at, log(clamp(c.half, tan(4 * RAD), tan(s.most * RAD / 2)))]);
    }
    return { ...scene, keys };
  }
  /** slowly into the view of the result. The short film is only this: its lens goes nearer to what decides, and back */
  function arrive(scene) {
    const { rest } = place, length = scene.to - scene.from, end = [...rest.pos, ...rest.at, log(tan(rest.fov * RAD / 2))], n = max(3, Math.round(length / 0.2)), keys = [];
    for (let i = 0; i <= n; i++) {
      const u = i / n, e = 1 - (1 - u) ** 2, time = u * length, key = end.map((v, k) => (k < 3 ? v + (v - rest.at[k]) * min(0.05, length * 0.015) * (1 - e) : v));
      if (!short) { keys.push(key); continue; }
      const whole = look(key.slice(0, 3), [...shape(0), ...shape(f.end)], place, 1.5), c = look(key.slice(0, 3), box(9), place, 1);
      const out = 1 - soft((time - t.big - 0.5) / max(1, length - t.big - 0.7)), close = 0.7 * min(soft((time - t.big + 1.8) / 1.6), out);
      const wide = key.map((v, k) => (k < 3 ? v : mix(v, k < 6 ? whole.at[k - 3] : max(v, log(whole.half)), out)));
      keys.push(wide.map((v, k) => (k < 3 ? v : mix(v, k < 6 ? c.at[k - 3] : min(v, log(c.half)), close))));
    }
    keys[n] = end;
    return { ...scene, keys };
  }
  /** 0: it cannot be used; else how good it is */
  function judge(shot) {
    const probe = { shots: [shot] }, n = ceil((shot.to - shot.from) / 0.25); let seen = 0, all = 0, near = 0;
    const bad = (text) => { place.why?.push(`${shot.name}: ${text}`); return 0; };
    for (let i = 0; i <= n; i++) {
      const time = min(shot.to - 1e-6, shot.from + (shot.to - shot.from) * i / n), c = poseAt(probe, time), tick = ticks(time);
      if (!roomy(g, c.pos)) return bad('no room');
      if (!untouched(run, building, c.pos, tick, 4)) return bad('too near to the house');
      if (dusty(f, pile, c.pos, tick)) return bad('in the dust');
      if (i % 3 === 0) near = max(near, clutter(g, c, place.aspect));
      if (near > 0.26) return bad('things in front of it');
      for (const p of shape(tick)) { all++; if (clear(g, c.pos, [p[0], p[1] + 1, p[2]])) seen++; }
    }
    if (seen / all < 0.6) return bad(`only ${(seen / all).toFixed(2)} seen`);
    if (shot.from <= t.big && shot.to >= t.big) { const p = proof({ ...film, shots: [shot] }, place); if (!p.inside || !p.open || p.share < 0.12) return bad(`big moment ${JSON.stringify(p)}`); }
    return 1 + 2 * seen / all - near * 4;
  }

  // ---------------- the scenes
  if (short) { film.shots.push(arrive({ name: 'after', from: 0, to: seconds, end: true })); film.rest = [max(t.big + 0.6, seconds - 2), seconds]; return film; }
  const c1 = t.big - 1.15, c2 = clamp(t.land + 0.1, t.big + 1.1, max(t.big + 1.1, seconds - 2.4)), scenes = [];
  if (c1 > 1) scenes.push({ name: 'wide', from: 0, to: c1 });
  scenes.push({ name: 'near', from: scenes[0]?.to ?? 0, to: f.stands ? max(t.big + 0.9, seconds - 1.5) : c2 });
  for (const scene of scenes) {
    const s = SCENES[scene.name], away = (a) => hypot(...a.map((v, k) => (v - s.like[k]) * (k === 1 ? 1.3 : 1)));
    let best = null;
    for (const a of [...s.spots].sort((p, q) => away(p) - away(q))) {
      const like = away(a) * -0.05;
      if (best && like + 3 < best.good) break;
      if (!roomy(g, a)) continue;
      const shot = follow(scene, a), good = judge(shot);
      if (good && (!best || good + like > best.good)) best = { good: good + like, shot };
    }
    film.shots.push(best?.shot ?? { ...follow(scene, place.spots[0]), safe: true });
  }
  const from = scenes.at(-1).to;
  film.shots.push(arrive({ name: 'after', from, to: seconds, end: true }));
  film.rest = [from, seconds];
  return film;
}
