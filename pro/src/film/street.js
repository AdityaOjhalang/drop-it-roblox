// The film of a street: the camera goes along the row with the push. It shows the house that falls and the next one, takes a breath before each hit,
// and a row that stops ends on the house that stopped it. Same rules and the same shape of result as director.js: pure data, no chance.
import { kit, poseAt, proof } from './director.js';
const { LIVE, clamp, soft, mix, mix3, away, look, project, roomy, clear, clutter, untouched, whenOf } = kit;
const { abs, atan2, ceil, exp, floor, hypot, log, max, min, PI, sin, cos, tan } = Math;
const HZ = 60, STEP = 0.2, RAD = PI / 180, PRE = 0.68, TAIL = 0.7, SLOW = 0.4, KEEP = 0.9, FASTEST = 7;
const TASTE = [{ y: 4, z: 26, yaw: 0.5 }, { y: 14, z: 34, yaw: -0.5 }, { y: 2, z: 40, yaw: 0 }]; // low beside the row; from a crane; far away with a long lens

/** who falls when, who is hit when, and the moment that decides */
export function streetFacts(run, building) {
  const { houses } = building, res = run.result, T = (s) => (s === null ? null : run.fireTick + Math.round(s * HZ));
  const blasts = run.events.filter((e) => e.type === 'blast'), front = building.grid.z.at(-1);
  const list = res.houses.map((o, k) => ({ k, down: o.down, start: T(o.start), hit: T(o.hit), land: T(o.land), by: o.by, x0: houses[k].grid.x[0], x1: houses[k].grid.x.at(-1), high: houses[k].grid.levels.at(-1), used: o.used, hitY: o.hitY }));
  const hits = list.filter((o) => o.hit !== null).map((o) => ({ tick: o.hit, house: o.k, by: o.by, at: [o.by > o.k ? o.x1 : o.x0, clamp(o.hitY, 3, o.high - 1), front] }));
  for (const n of res.neighbours) if (n.hit > 0.1 && n.first) {
    const box = building.neighbours.find((b) => b.id === n.id), by = building.bodies[n.first.body].house;
    hits.push({ tick: n.first.tick, house: null, box, by, at: [box.x0 > 0 ? box.x0 - 0.5 : box.x1 + 0.5, min(4, box.height - 1), box.z1 + 0.6] });
  }
  // two houses touch each other: the one that was falling gives the push
  const pushed = hits.filter((h) => h.house === null || list[h.house].start === null || (list[h.by].start !== null && list[h.by].start < list[h.house].start)).sort((a, b) => a.tick - b.tick);
  hits.splice(0, hits.length, ...pushed);
  const f = { street: true, b0: blasts[0]?.tick ?? null, b1: blasts.at(-1)?.tick ?? null, blasts, list, hits, front, high: building.grid.levels.at(-1), end: run.ticks, stands: !list.some((o) => o.start !== null), half: [building.grid.x.at(-1), front], floor: building.grid.height };
  const { stop } = res, mine = (k) => hits.find((h) => h.house === k), pick = hits.find((h) => h.box) ?? (stop ? mine(stop.house) : hits.filter((h) => h.house !== null).sort((a, b) => list[a.house].used - list[b.house].used)[0]);
  const fell = list.filter((o) => o.start !== null).sort((a, b) => a.start - b.start), last = stop && fell.find((o) => o.k === stop.by) || fell[0];
  if (pick) Object.assign(f, { tick: pick.tick, at: pick.at, kind: pick.box || !stop ? 'hit' : 'held', house: pick.house ?? pick.by, storey: floor(pick.at[1] / f.floor) });
  else if (last) Object.assign(f, { tick: last.start + 16, at: [(last.x0 + last.x1) / 2, 3, front], kind: 'hinge', house: last.k, storey: 0 });
  else { const m = building.members[building.index.get(blasts[0].member)], h = list[m.house]; Object.assign(f, { tick: min(run.ticks - 10, f.b1 + 22), at: [(h.x0 + h.x1) / 2, 3, front], kind: 'held', house: h.k, storey: 0 }); }
  f.main = hits; // two pushes at the same moment at two places: the film shows both
  f.beats = f.main.length ? f.main : [{ tick: f.tick, at: f.at }]; // what the camera must not miss
  const lands = list.map((o) => o.land ?? 0);
  f.land = max(f.tick, ...lands); f.still = f.stands ? run.ticks : min(run.ticks, f.land + 80);
  f.marks = houses.map((h) => {
    const out = [], { grid, bodies, bodies0 } = h;
    for (let s = 0; s < grid.storeys; s++) for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      let at = -1, far = -Infinity;
      bodies.forEach((b, i) => { if (b.kind !== 'slab' || b.storey !== s) return; const d = b.pos[0] * sx + b.pos[2] * sz; if (d > far) { far = d; at = i; } });
      if (at >= 0) out.push([bodies0 + at, sx * bodies[at].size[0] / 2, sz * bodies[at].size[2] / 2]);
    }
    return out;
  });
  return f;
}

/** opts as in director.js */
export function plan(run, building, place, { take = 0, short = false, slow = true } = {}) {
  const f = streetFacts(run, building), taste = TASTE[take % 3], g = place.ground, tallPicture = place.aspect < 1;
  // ---------------- the clock: a breath before each hit
  const last = min(f.end, f.still + 20), list = [];
  for (let i = 0; i < (short ? 0.05 : PRE) * HZ; i++) list.push(0);
  const breaths = slow ? (f.stands ? [] : f.beats.map((h) => h.tick)) : [];
  for (let tick = 0; tick < last;) {
    const k = max(0, ...breaths.map((b) => min(soft((tick - b + 38) / 18), soft((b + 12 - tick) / 16))));
    tick = min(f.end, tick + 1 - (1 - (short ? LIVE : SLOW)) * k);
    list.push(tick);
  }
  for (let i = 0; i < (f.stands ? 1.5 : TAIL) * HZ - 0.5; i++) list.push(min(f.end, list.at(-1) + 1));
  const clock = Float32Array.from(list), seconds = (clock.length - 1) / HZ, ticks = (at) => clock[clamp(floor(at * HZ), 0, clock.length - 1)];
  const when = (tick) => whenOf(clock, tick), t = { b0: when(f.b0), b1: when(f.b1), big: when(f.tick), land: when(f.land) };
  const film = { place, clock, seconds, shots: [], facts: f, t, take, short, breaths, rest: [seconds, seconds] };
  film.focus = { t: t.big, tick: f.tick, kind: f.kind, storey: f.storey, member: null, at: f.at, skin: f.at, size: f.floor * 2 };

  // ---------------- what is worth seeing at each moment: the house that falls and the one it falls on
  const shapes = new Map();
  const shape = (k, tick) => {
    const at = floor(tick / 2) * 2, key = k * 1e5 + at;
    if (!shapes.has(key)) {
      const pose = run.pose(min(f.end, at));
      shapes.set(key, f.marks[k].map(([i, dx, dz]) => {
        const j = i * 7, qx = pose[j + 3], qy = pose[j + 4], qz = pose[j + 5], qw = pose[j + 6], tx = 2 * qy * dz, ty = 2 * (qz * dx - qx * dz), tz = -2 * qy * dx;
        return [pose[j] + dx + qw * tx + qy * tz - qz * ty, max(0, pose[j + 1] + qw * ty + qz * tx - qx * tz), pose[j + 2] + dz + qw * tz + qx * ty - qy * tx];
      }));
    }
    return shapes.get(key);
  };
  const box = (b) => [[b.x0, 0, b.z0], [b.x1, 0, b.z1], [b.x0, b.height, b.z0], [b.x1, b.height, b.z1]];
  const { stop } = run.result, fired = new Set(f.blasts.map((e) => building.members[building.index.get(e.member)].house));
  /** 0 to 1: how much house k matters now */
  const heat = (o, tick) => {
    const from = min(o.start ?? Infinity, (o.hit ?? Infinity) - 75, fired.has(o.k) ? f.list[o.k].first ?? Infinity : Infinity), to = o.start === null ? (stop?.house === o.k ? Infinity : (o.hit ?? 0) + 60) : (o.land ?? f.end) + 10;
    return tick >= from && tick <= to;
  };
  for (const o of f.list) o.first = f.blasts.find((e) => building.members[building.index.get(e.member)].house === o.k)?.tick ?? null;
  const around = (tick, all) => {
    let hot = f.list.filter((o) => heat(o, tick));
    if (!hot.length) hot = tick > f.land - 60 ? [f.list[stop?.house ?? f.house]] : [[...f.list].filter((o) => o.first !== null).sort((a, b) => a.first - b.first)[0] ?? f.list[0]];
    const out = hot.flatMap((o) => shape(o.k, tick).concat(shape(o.k, tick + 14)));
    for (const h of f.hits) if (h.box && tick > h.tick - 75) out.push(...box(h.box));
    return out;
  };
  // hits that come close together are one picture: all of them are seen close at once
  const groups = [];
  for (const h of f.beats) { const g = groups.at(-1); if (g && h.tick - g.at(-1).tick < 45) g.push(h); else groups.push([h]); }
  const mid = (points) => (min(...points.map((p) => p[0])) + max(...points.map((p) => p[0]))) / 2;

  // ---------------- the scenes
  const cuts = [0], firstHit = f.main.length ? when(f.main[0].tick) : t.big, lastHit = f.main.length ? when(f.main.at(-1).tick) : t.big;
  const c1 = min(t.b0 - 0.08, min(firstHit, t.big) - KEEP - 0.1); // the close look ends before the bang: from there its fire fills the picture
  if (!short && c1 > 0.75) cuts.push(c1);
  const c3 = max(lastHit, t.big) + 1.25;
  if (!short && f.stands && seconds - 1.1 > t.big + 0.72) cuts.push(seconds - 1.1);
  if (!short && !f.stands && seconds - c3 > 2) { cuts.push(c3); if (seconds - c3 > 4.2) cuts.push(max(c3 + 2, seconds - 2.8)); }
  if (short && away(place.rest.pos, place.rest.at) > 110 && seconds - 2.4 > max(lastHit, t.big) + 0.9) cuts.push(seconds - 2.4); // on a tall screen the result is seen from far away
  cuts.push(seconds);
  const scenes = cuts.slice(0, -1).map((from, i) => ({ from, to: cuts[i + 1], name: from <= t.big && cuts[i + 1] >= t.big ? 'break' : from < t.big ? 'charge' : i === cuts.length - 2 ? 'after' : 'landing' }));
  const e0 = [...f.blasts].filter((e) => e.tick <= f.b0 + 6).sort((a, b) => b.z - a.z || abs(a.x) - abs(b.x))[0], first = [e0.x, max(1.6, e0.y), f.front];
  const { rest } = place, restKey = [...rest.pos, ...rest.at, log(tan(rest.fov * RAD / 2))];

  function smooth(keys) { // the head and the lens never jump from one house to the next: a soft mean over a second and a half
    const w = [-4, -3, -2, -1, 0, 1, 2, 3, 4].map((d) => exp(-d * d / 7));
    return keys.map((_, i) => { const out = Array(7).fill(0); let sum = 0; w.forEach((v, j) => { const q = keys[clamp(i + j - 4, 0, keys.length - 1)]; sum += v; for (let c = 0; c < 7; c++) out[c] += v * q[c]; }); return out.map((v) => v / sum); });
  }
  /** the keys of a scene for a camera that starts at a: follow: how much of the way of the push it goes along */
  function shoot(scene, a, follow) {
    if (scene.name === 'after') { // the view of the result is far away: a last picture of its own that comes to rest there
      const { pos, at } = rest, d = away(pos, at), go = min(d * 0.08, (scene.to - scene.from) * 2.6), from = mix3(pos, at, go / d), n = Math.round((scene.to - scene.from) / STEP);
      film.rest = [scene.from, scene.to];
      return { ...scene, keys: Array.from({ length: n + 1 }, (_, i) => [...mix3(from, pos, 1 - (1 - i / n) ** 2.5), ...at, restKey[6]]) };
    }
    const n = max(3, Math.round((scene.to - scene.from) / STEP)), ends = scene.to === seconds, fMax = scene.name === 'charge' ? 42 : tallPicture ? 74 : 58;
    let keys = [], x0 = null;
    for (let i = 0; i <= n; i++) {
      const tick = ticks(scene.from + (scene.to - scene.from) * i / n), u = i / n;
      if (scene.name === 'charge') {
        const pos = mix3(a, [first[0], a[1], first[2]], 0.06 * u), r = mix(2.6, 2.1, u), c = look(pos, [[first[0] - r, first[1] - r * 0.6, first[2]], [first[0] + r, first[1] + r, first[2]]], place, 0.2);
        keys.push([...pos, ...c.at, log(clamp(c.half, tan(3 * RAD), tan(fMax * RAD / 2)))]);
        continue;
      }
      const points = around(tick, scene.name === 'landing'), x = mid(points);
      // while the charges go off, their feet are in the picture: one sees which houses were fired
      if (tick < f.b1 + 40) for (const e of f.blasts) points.push([e.x, 0, f.front]);
      x0 ??= x;
      const pos = [a[0] + (x - x0) * follow, a[1] + u * 0.6, a[2] - u * 1.5], c = look(pos, points, place, 2);
      let { at, half } = c;
      for (const group of groups) { // the hit itself is seen close
        const w = min(soft((tick - group[0].tick + 75) / 55), soft((group.at(-1).tick + 55 - tick) / 45)) * (group.some((h) => h.tick === f.tick) ? 0.75 : 0.6);
        if (w <= 0) continue;
        const r = 7.5, near = look(pos, group.flatMap(({ at: [px, py, pz] }) => [[px - r, max(0, py - r), pz], [px + r, py + r * 0.7, pz]]), place, 0);
        at = mix3(at, near.at, w); half = exp(mix(log(half), log(near.half), w));
      }
      keys.push([...pos, ...at, log(clamp(half, tan(2.5 * RAD), tan((tick < f.b1 + 40 ? max(fMax, 76) : fMax) * RAD / 2)))]);
    }
    if (scene.name !== 'charge') keys = smooth(keys);
    if (ends) {
      const length = away(keys[n], rest.pos), need = clamp(length * 1.9 / FASTEST, 2, 14), from = max(scene.from + 0.25, scene.from < t.big ? max(t.big, lastHit) + (f.stands ? 0.3 : 0.8) : 0, scene.to - need);
      film.rest = [from, scene.to];
      keys = keys.map((key, i) => { const w = soft((scene.from + (scene.to - scene.from) * i / n - from) / (scene.to - 0.1 - from)); return w ? key.map((v, k) => mix(v, restKey[k], w)) : key; });
      keys[n] = restKey;
    }
    return { ...scene, keys };
  }
  /** the dust of the houses that have landed: how far it has come from their rubble */
  const dusty = (pos, tick, scene) => f.list.some((o) => {
    if (o.land === null || tick < o.land - 20) return false;
    const reach = (scene === 'landing' ? 25 : 15) * (1 - exp(-(tick - o.land + 20) / HZ / 0.9)), dir = o.down ? 1 : 0.5;
    return hypot(max(o.x0 - 6 - pos[0], pos[0] - o.x1 - 6, 0), max(pos[2] - f.front - 2, 0)) < reach * dir && pos[1] < 15;
  });
  function judge(shot, crowd) {
    const probe = { shots: [shot] }, n = ceil((shot.to - shot.from) / 0.2), bad = (text) => { place.why?.push(`${shot.name}: ${text}`); return 0; };
    let seen = 0, all = 0, near = 0, wide = 0;
    for (let i = 1; i < shot.keys.length; i++) if (away(shot.keys[i], shot.keys[i - 1]) / (shot.to - shot.from) * (shot.keys.length - 1) > FASTEST * 1.2) return bad('too fast');
    for (let i = 0; i <= n; i++) {
      const at = min(shot.to - 1e-6, shot.from + (shot.to - shot.from) * i / n), c = poseAt(probe, at), tick = ticks(at), arriving = shot.to === seconds && at > mix(...film.rest, 0.75);
      if (!arriving && !roomy(g, c.pos)) return bad('no room');
      if (!untouched(run, building, c.pos, tick)) return bad('too near to a house');
      if (!arriving && dusty(c.pos, tick, shot.name)) return bad('in the dust');
      if (!arriving && i % 3 === 0) near = max(near, clutter(g, c, place.aspect));
      if (near > crowd) return bad('things in front of it');
      if (shot.name === 'charge') { all++; if (clear(g, c.pos, [first[0], first[1], first[2] + 0.3])) seen++; continue; }
      const points = around(tick, shot.name === 'landing'), close = f.beats.some((h) => abs(tick - h.tick) < 70);
      for (let k = 0; k < points.length; k += 5) { const p = project(c, points[k], place.aspect); all++; wide += p.metre; if ((close || (abs(p.x) < 1 && abs(p.y) < 1)) && clear(g, c.pos, [points[k][0], points[k][1] + 0.5, points[k][2]])) seen++; }
      if (i % 2 === 0) for (const h of f.beats) if (abs(tick - h.tick) < 12) { const p = project(c, h.at, place.aspect); if (abs(p.x) > 0.95 || abs(p.y) > 0.95) return bad(`a hit outside of the picture`); }
    }
    if (seen / all < (shot.name === 'charge' ? 0.99 : tallPicture ? 0.45 : 0.62)) return bad(`only ${(seen / all).toFixed(2)} seen`);
    if (shot.from <= t.big && shot.to >= t.big) {
      const p = proof({ ...film, shots: [shot] }, place);
      if (!p.inside || !p.open || p.share < 0.11) return bad(`big moment ${JSON.stringify(p)}`);
    }
    return 2 * seen / all - near * 4 + min(1, wide / all * 30) * 1.2; // the houses are large in the picture
  }

  // ---------------- choosing
  const spots = [...place.spots, rest.pos];
  for (const scene of scenes) {
    if (scene.name === 'after') { film.shots.push(shoot(scene)); continue; }
    const options = [], home = scene.name === 'charge' ? first[0] : mid(around(ticks(scene.from + 0.1)));
    if (scene.name === 'charge') for (const yaw of [0.5, -0.5, 0.2, -0.2, 0.8, -0.8, 0]) for (const far of [9, 13, 18, 25]) for (const y of [1.7, 2.6, 5]) options.push([[first[0] + sin(yaw) * far, y, f.front + cos(yaw) * far], 0, -abs(yaw * (taste.yaw < 0 ? -1 : 1) - 0.5) * 0.4 - abs(log(far / 13)) * 0.3 - (y - 1.7) * 0.05]);
    else {
      for (const z of [18, 22, 26, 30, 34, 40, 48, 58]) for (const dx of [0, 9, -9, 18, -18, 28, -28]) for (const y of [1.8, 3.2, 6, 10, 15, 22, 32]) for (const follow of short ? [0] : [0.8, 0.5, 0.25, 0])
        options.push([[home + dx, y, f.front + z], follow, -abs(log(z / (scene.name === 'landing' ? 46 : taste.z))) * 0.8 - abs(log(y / (scene.name === 'landing' ? 17 : taste.y))) * (scene.name === 'landing' ? 0.7 : 0.25) - abs(dx - taste.yaw * 20) * 0.012 + follow]);
      for (const k of [0, 0.1, 0.2, 0.32]) for (const low of [1, 0.8, 0.55]) for (const p of spots) options.push([[mix(p[0], rest.at[0], k), max(2, mix(p[1], rest.at[1], k) * low), mix(p[2], rest.at[2], k)], 0, -1.2]);
    }
    if (scene.to === seconds) for (const o of options) o[2] -= max(0, away(o[0], rest.pos) - 10) / FASTEST / max(2, scene.to - scene.from - 0.6) * 0.9;
    options.sort((p, q) => q[2] - p[2]);
    let best = null;
    for (const crowd of [0.13, 0.3]) for (const [a, follow, like] of best ? [] : options) {
      if (best && like + 3.3 < best.good) break;
      if (!roomy(g, a)) continue;
      const shot = shoot(scene, a, follow), good = judge(shot, crowd);
      if (good && (!best || good + like > best.good)) best = { good: good + like, shot, rest: film.rest };
    }
    if (!best && scene.name === 'charge') { scenes[1].from = 0; continue; }
    best ??= { shot: { ...shoot(scene, rest.pos, 0), safe: true }, rest: film.rest };
    film.shots.push(best.shot); film.rest = best.rest;
  }
  return film;
}
