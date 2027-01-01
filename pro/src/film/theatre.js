// The film of a wall that must stay: first the back of the house goes, then from high beside it the hall opens behind the thin front, with a breath
// before the rubble gets there, and at the end the front alone, from the street, with sky in its windows. A front that falls is seen from the street
// as it comes. Same rules and the same shape of result as director.js: pure data, no chance.
import { facts, kit, poseAt, project, proof } from './director.js';
const { abs, atan, ceil, floor, log, max, min, PI, tan } = Math;
const HZ = 60, RAD = PI / 180, PRE = 0.68, SLOW = 0.4, LONGEST = 10;

/** what decides here: the first strip that lets go, the piece that strikes the front, the house next door that is hit; when all is well the foyer going down behind the wall */
export function theatreFacts(run, building) {
  const { front, bodies, grid } = building, r = run.result.front, f = { ...facts(run, building), theatre: true, wall: r.stands && r.kept }, half = (front.width * front.strips.length) / 2;
  const strip = (id) => -half + (grid.letters.indexOf(id) + 0.5) * front.width, tip = r.tips[0], near = run.result.neighbours.find((n) => n.hit > 0.1 && n.first && n.id === r.neighbour);
  if (f.stands) return { ...f, at: [half * 0.4, 12, front.z] };
  let at = [half * 0.4, 14, front.z], tick;
  if (tip) { tick = tip.tick ? tip.tick + 8 : 45; at = [strip(tip.strip), 14, front.z]; }
  else if (near) { const b = building.neighbours.find((n) => n.id === near.id); tick = near.first.tick; at = [4, b.height + 0.3, b.z1 + 0.8]; }
  else if (r.by) tick = r.by.tick;
  else {
    const roof = bodies.map((b, i) => i).filter((i) => bodies[i].kind === 'slab' && bodies[i].pos[2] > grid.z.at(-2) && bodies[i].storey === front.storeys - 1);
    for (tick = f.b0; tick < run.ticks - 10 && !roof.every((i) => bodies[i].pos[1] - run.pose(tick)[i * 7 + 1] > 3); tick += 2);
  }
  return { ...f, tick, at, kind: 'hinge', storey: floor(at[1] / front.height) };
}

/** opts as in director.js */
export function plan(run, building, place, { take = 0, short = false, slow = true } = {}) {
  const { clamp, soft, mix, look, roomy, clear, clutter, untouched, whenOf } = kit;
  const f = theatreFacts(run, building), { front } = building, g = place.ground, wide = (front.width * front.strips.length) / 2, high = front.storeys * front.height, back = building.grid.z[0], tall = place.aspect < 1;
  // ---------------- the clock: a breath before the moment that decides
  const TAIL = f.stands ? 1.5 : 0.9, last = min(f.end, f.still + 20), list = [];
  for (let i = 0; i < (short ? 0.05 : PRE) * HZ; i++) list.push(0);
  for (let tick = 0; tick < last && list.length < (LONGEST - TAIL) * HZ;) {
    const k = slow && !f.stands ? min(soft((tick - f.tick + 44) / 20), soft((f.tick + 14 - tick) / 18)) : 0;
    tick = min(f.end, tick + 1 - (1 - (short ? kit.LIVE : SLOW)) * k);
    list.push(tick);
  }
  for (let i = 0; i < TAIL * HZ - 0.5; i++) list.push(min(f.end, list.at(-1) + 1));
  const clock = Float32Array.from(list), seconds = (clock.length - 1) / HZ, ticks = (at) => clock[clamp(floor(at * HZ), 0, clock.length - 1)], when = (tick) => whenOf(clock, tick);
  const t = { b0: when(f.b0), b1: when(f.b1), big: when(f.tick), land: when(f.land) };
  const film = { place, clock, seconds, shots: [], facts: f, t, take, short, rest: [seconds, seconds], focus: { t: t.big, tick: f.tick, kind: f.kind, storey: f.storey, member: f.member ?? null, at: f.at, skin: f.at, size: f.at[2] === building.front.z ? high : 9 } };

  // ---------------- what each picture shows
  const wall = []; for (const x of [-wide, wide]) for (const y of [0, high + 3]) wall.push([x, y, front.z]);
  const hall = [[10.5, 15, back + 8], [-10.5, 4, back + 6], [10.5, 2, back + 4], f.at], tower = [[-10.5, 27, back], [10.5, 27, back], [10.5, 3, back], [-10.5, 3, back], [10.5, 14, 4]];
  const close = [-9, 9].flatMap((d) => [[f.at[0] + d, 1, f.at[2]], [f.at[0], 12 + d, f.at[2] + d]]); // round what decides: when all of it is too much for the picture
  const grid = (xs, ys, zs) => xs.flatMap((x) => ys.flatMap((y) => zs.map((z) => [x, y, z])));
  const SCENES = { // where the camera may stand, what it likes best in the three versions, what it looks at. All from one side: left stays left
    yard: { spots: grid([30, 24, 17, 10], [2.4, 5, 9, 15, 22, 28], [back - 16, back - 21, back - 27, back - 34]), like: [[24, 9, back - 21], [17, 28, back - 16], [30, 2.4, back - 27]][take % 3], points: tower, move: [-1.6, 0.5, 1.6] },
    beside: { spots: grid([48, 40, 34, 28, 22], [18, 22, 26, 31, 36], [back - 10, back - 3, back + 4, back + 11, 6, 24]), like: [[28, 36, back - 3], [22, 31, back - 10], [40, 26, back + 11]][take % 3], points: [...wall, ...hall], move: [-1.8, -0.8, 1] },
    street: { spots: grid([26, 20, 14, 8], [2.2, 4, 6.5, 10], [front.z + 28, front.z + 34, front.z + 40, front.z + 48]), like: [[20, 4, front.z + 34], [8, 2.2, front.z + 40], [26, 6.5, front.z + 34]][take % 3], points: wall, move: [-1.4, 0.3, -1.8] },
  };
  const key = (pos, c, most = 74) => [...pos, ...c.at, log(clamp(c.half, tan(4 * RAD), tan(most * RAD / 2)))];
  const line = (a, b, seconds) => { const n = max(3, Math.round(seconds / 0.2)); return Array.from({ length: n + 1 }, (_, i) => a.map((v, k) => mix(v, b[k], i / n))); };
  function shoot(scene, a) {
    const s = SCENES[scene.name], length = scene.to - scene.from, { rest } = place;
    if (scene.end && !(scene.name === 'street' && f.wall)) { // slowly into the view of the result
      const restKey = [...rest.pos, ...rest.at, log(tan(rest.fov * RAD / 2))], d = rest.pos.map((v, k) => v - rest.at[k]), from = [...rest.pos.map((v, k) => v + d[k] * -0.05), ...rest.at, restKey[6]];
      if (!short) from[0] += 1.5;
      return { ...scene, keys: line(from, restKey, length).map((v, i, all) => {
        const u = i / (all.length - 1), e = 1 - (1 - u) ** 2, key = v.map((_, k) => mix(from[k], restKey[k], e)), at = u * length;
        if (!short || f.stands) return key;
        const c = look(key.slice(0, 3), close, place, 1), w = 0.75 * min(soft((at - t.big + 2.4) / 2), 1 - soft((at - t.big - 0.5) / min(2.4, length - t.big - 0.6))); // one shot: the lens goes closer to what decides, and back
        return key.map((v, k) => (k < 3 ? v : mix(v, k < 6 ? c.at[k - 3] : min(v, log(c.half)), w)));
      }) };
    }
    const b = a.map((v, k) => v + s.move[k] * min(1.4, length / 3)), from = key(a, look(a, s.points, place, 1.5)), to = key(b, look(b, s.points, scene.end ? { ...place, free: tall ? [0.94, 0.44] : [0.56, 0.74] } : place, scene.end ? 0.5 : 1));
    const keys = line(from, to, length);
    return { ...scene, keys: scene.end ? keys.map((_, i) => { const u = i / (keys.length - 1), e = 1 - (1 - u) ** 2; return from.map((v, k) => mix(v, to[k], e)); }) : keys };
  }
  function judge(shot) {
    const probe = { shots: [shot] }, n = ceil((shot.to - shot.from) / 0.25), { points } = SCENES[shot.name]; let seen = 0, all = 0, near = 0;
    const bad = (text) => { place.why?.push(`${shot.name}: ${text}`); return 0; };
    for (let i = 0; i <= n; i++) {
      const at = min(shot.to - 1e-6, shot.from + (shot.to - shot.from) * i / n), c = poseAt(probe, at);
      if (!roomy(g, c.pos)) return bad('no room');
      if (!untouched(run, building, c.pos, ticks(at), 4)) return bad('too near to the house');
      if (i % 3 === 0) near = max(near, clutter(g, c, place.aspect));
      if (near > 0.3) return bad('things in front of it');
      for (const p of points) { all++; if (clear(g, c.pos, [p[0], max(1.5, p[1]), p[2]])) seen++; }
    }
    if (shot.end) for (const p of points) { const q = project(poseAt(probe, shot.to), p, place.aspect); if (abs(q.x) > 0.97 || abs(q.y) > 0.97) return bad('the front does not fit'); }
    if (seen / all < 0.6) return bad(`only ${(seen / all).toFixed(2)} seen`);
    if (shot.from <= t.big && shot.to >= t.big) { const p = proof({ ...film, shots: [shot] }, place); if (!p.inside || !p.open || p.share < 0.12) return bad(`big moment ${JSON.stringify(p)}`); }
    return 1 + 2 * seen / all - near * 4;
  }

  // ---------------- the scenes
  const scenes = [], add = (name, to, end = false) => { scenes.push({ name, from: scenes.at(-1)?.to ?? 0, to, end }); };
  if (short) add('beside', seconds, true);
  else {
    const c1 = t.big - 1.5, tail = clamp(seconds - t.big - 1.5, f.stands ? 1.1 : 1.4, f.wall ? 3.4 : 2.6), c3 = seconds - tail;
    if (c1 > 1.05) add('yard', c1);
    if (!f.wall && !f.stands && f.kind === 'hinge' && !run.result.front.stands && c3 - t.big > 3.2) { add('beside', t.big + 1.3); add('street', c3); } else add('beside', c3);
    add(f.wall ? 'street' : 'beside', seconds, true);
  }
  for (const scene of scenes) {
    const s = SCENES[scene.name], away = (a) => Math.hypot(...a.map((v, k) => (v - s.like[k]) * (k === 1 ? 1.4 : 1)));
    if (scene.end && !(scene.name === 'street' && f.wall)) { film.shots.push(shoot(scene)); film.rest = [short ? max(t.big + 0.6, seconds - 2) : scene.from, seconds]; continue; }
    let best = null;
    for (const points of [s.points, close]) if (!best) for (const a of (s.points = points, [...s.spots].sort((p, q) => away(p) - away(q)))) {
      const like = away(a) * -0.06;
      if (best && like + 3 < best.good) break;
      if (!roomy(g, a)) continue;
      const shot = shoot(scene, a), good = judge(shot);
      if (good && (!best || good + like > best.good)) best = { good: good + like, shot };
    }
    film.shots.push(best?.shot ?? { ...shoot(scene, place.spots[0]), safe: true });
  }
  const end = film.shots.at(-1);
  if (end.name === 'street') { // the film ends here, not at the view of the result: the sheet slides in beside the front that stands
    const v = end.keys.at(-1);
    film.place = { ...place, rest: { pos: v.slice(0, 3), at: v.slice(3, 6), fov: 2 * atan(Math.exp(v[6])) / RAD } };
    film.rest = [seconds - 1.6, seconds];
  }
  return film;
}
