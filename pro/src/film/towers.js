// The film of a high house, in two cuts. A, like a film: low and close with something near the camera, the charge, the blast, then one long shot of the fall
// in which the camera backs away from what comes and is swallowed by the dust, and at the end slowly over the pile. B, like a witness: a phone in the
// street that is late with everything, then the camera on a roof. Same rules and the same shape of result as director.js: pure data, no chance.
import { facts, kit, project, poseAt, proof, skin } from './director.js';
const { abs, atan2, ceil, cos, floor, hypot, log, max, min, PI, sin, tan } = Math;
const HZ = 60, RAD = PI / 180, STEP = 0.1, LEAD = 1.5, SLOW = 0.4;

/** opts: { take, slow, cut: 'A' or 'B' }. null: there is no room for this film here, director.js makes its own */
export function plan(run, building, place, { take = 0, slow = true, cut = 'A' } = {}) {
  const { clamp, soft, mix, mix3, away, look, outline, roomy, clear, clutter, untouched, whenOf } = kit;
  const f = facts(run, building), g = place.ground, [hx, hz] = f.half, held = f.stands, tall = f.high > 100, phone = cut === 'B', why = place.why;
  const shapes = new Map(), full = { ...place, free: [0.92, 0.88] }, shape = (tick) => { const k = floor(clamp(tick, 0, f.end) / 2) * 2; if (!shapes.has(k)) shapes.set(k, outline(run, f, k)); return shapes.get(k); };
  const span = (list) => ({ x0: min(...list.map((p) => p[0])), x1: max(...list.map((p) => p[0])), z0: min(...list.map((p) => p[2])), z1: max(...list.map((p) => p[2])), y1: max(...list.map((p) => p[1])) });
  const roof = (tick) => { const p = shape(tick).slice(-4); return [0, 1, 2].map((k) => p.reduce((s, v) => s + v[k], 0) / p.length); };
  // which way it goes: along d, or straight down
  const top = roof(f.land + 60), far = hypot(top[0], top[2]), lies = !held && far > 0.25 * f.high, d = lies ? [top[0] / far, top[2] / far] : [0, 1];
  if (lies && d[1] < 0.3) return null; // away from everybody
  const pile = span(shape(f.end)), corners = [[pile.x0, 0, pile.z0], [pile.x1, 0, pile.z0], [pile.x0, 0, pile.z1], [pile.x1, 0, pile.z1], [(pile.x0 + pile.x1) / 2, pile.y1, (pile.z0 + pile.z1) / 2]];
  const reach = max(...shape(f.end).map((p) => p[0] * d[0] + p[2] * d[1]));

  // ---------------- the clock: a silence, the fall with one slow moment, and while the camera stands in the dust the time runs
  const list = [], open = min(f.end, f.land + (tall ? 520 : 430)), grey = f.land + (tall ? 60 : 100), quick = held ? 0 : (open - grey) / HZ / 1.7;
  for (let i = 0; i < LEAD * HZ; i++) list.push(0);
  const wide = held ? 16 : 26, from = slow && !phone ? f.tick - wide * 0.45 : 1e9;
  for (let tick = 0; tick < (held ? f.end : open);) {
    const k = min(soft((tick - from + 14) / 18), soft((from + wide - tick + 14) / 18)), run = held ? 0 : min(soft((tick - grey) / 110), soft((open - tick) / 170 + 0.12));
    tick = min(f.end, tick + (1 - (1 - SLOW) * k) * (1 + max(0, quick * 1.25 - 1) * run));
    list.push(tick);
  }
  for (let i = 0; i < (held ? 2.6 : 2.4) * HZ; i++) list.push(min(f.end, list.at(-1) + 1));
  const clock = Float32Array.from(list), seconds = (clock.length - 1) / HZ, ticks = (at) => clock[clamp(floor(at * HZ), 0, clock.length - 1)], when = (tick) => whenOf(clock, tick);
  const t = { b0: when(f.b0 ?? 0), b1: when(f.b1 ?? 0), big: when(f.tick), land: when(f.land) };

  // ---------------- the end: over the pile, near enough to see slabs and steel. A house that stands is seen as a whole
  const lens = (half, most = 72) => log(clamp(half, tan(6 * RAD), tan(most * RAD / 2)));
  const rim = tall ? 0.7 : 0.95, seen = held ? shape(f.end).filter((_, i) => i < 4 || i > f.marks.length - 5) : corners.map((p) => [0, 1, 2].map((k) => (k === 1 ? p[k] : mix(corners[4][k], p[k], rim)))), mid = held ? [0, f.high / 2, 0] : corners[4];
  /** how much of the picture is a house between the camera and the pile */
  function hidden(pos, v) {
    const l = away(v.at, pos), w = v.at.map((q, k) => (q - pos[k]) / l), h = hypot(w[0], w[2]) || 1e-6, r = [-w[2] / h, 0, w[0] / h], u = [-r[2] * w[1], h, r[0] * w[1]];
    let hits = 0;
    for (let i = -3; i <= 3; i++) for (let j = -4; j <= 1; j++) {
      const q = w.map((c, k) => c + r[k] * v.half * place.aspect * i / 3.3 + u[k] * v.half * j / 4.3), e = q[1] < -0.02 ? min(l, (pos[1] - 1) / -q[1]) : l;
      if (!clear(g, pos, pos.map((c, k) => c + q[k] * e + (k === 1 ? 3 : 0)))) hits++;
    }
    return hits / 42;
  }
  function endings(hand) {
    let best = null;
    for (const deg of [20, 34, 48, 8, 62, 76, -8, -22]) for (const up of held ? [2, 6, 14, 24] : phone ? [15, 19, 24, 30, 40] : tall ? [29, 37, 46] : [22, 29, 37, 46]) for (let r = held ? f.high * 0.8 : tall ? 105 : 34; /* the dust of a tower is sixty metres thick: from nearer one sees nothing else */ r < 190; r += 6) {
      const a = atan2(d[0], d[1]) + deg * RAD * hand, c = held ? [0, 0, 0] : [mid[0], 0, mid[2]], pos = held ? [sin(a) * r, up, cos(a) * r] : [c[0] + sin(a) * cos(up * RAD) * r, sin(up * RAD) * r + 3, c[2] + cos(a) * cos(up * RAD) * r];
      const v = look(pos, seen, place, held ? 4 : 3);
      if (v.half > tan((tall ? 33 : 29) * RAD)) continue; // still too near
      if (!roomy(g, pos) || seen.filter((p) => clear(g, pos, [p[0], p[1] + 1.5, p[2]])).length < seen.length - (held ? 2 : 1)) continue;
      const cost = r + abs(deg - (phone ? 66 : 34)) * 0.3 + (held ? up * 0.6 : abs(up - (phone ? 17 : tall ? 37 : 29)) * 0.8) + hidden(pos, v) * 150;
      if (!best || cost < best.cost) best = { cost, pos, at: v.at, fov: 2 * Math.atan(tall && !held ? max(v.half * 2.2, tan(32 * RAD)) : v.half) / RAD }; // a tower: the town round the cloud is in the picture too
      break;
    }
    return best;
  }

  // ---------------- one shot: where it stands at each moment, what it looks at
  const film = { place, clock, seconds, shots: [], facts: f, t, take, short: false, cut, focus: { t: t.big, tick: f.tick, kind: f.kind, storey: f.storey, member: f.member ?? null, at: f.at, size: f.floor * (tall ? 7 : 5) } };
  /** pos(u, at): the place; aim(u, at, pos): { at, half } */
  function shoot(name, from, to, pos, aim, most) {
    const n = max(4, Math.round((to - from) / STEP)), keys = [];
    for (let i = 0; i <= n; i++) { const u = i / n, at = from + (to - from) * u, p = pos(u, at), a = aim(u, at, p); keys.push([...p, ...a.at, lens(a.half, most)]); }
    // the head of a camera is heavy: what it follows is smoothed over half a second
    const calm = keys.map((k, i) => k.map((v, c) => { if (c < 3) return v; let s = 0, w = 0; for (let j = -3; j <= 3; j++) { const o = keys[clamp(i + j, 0, n)], q = 4 - abs(j); s += o[c] * q; w += q; } return s / w; }));
    return { name, from, to, keys: calm };
  }
  function wrong(shot, { crowd = 0.16, sight = 0.75, low = 0.12 } = {}) {
    const n = ceil((shot.to - shot.from) / 0.2), bad = (text) => { why?.push(`${shot.name}: ${text}`); return true; };
    let open = 0, all = 0;
    for (let i = 0; i <= n; i++) {
      const at = min(shot.to - 1e-6, shot.from + (shot.to - shot.from) * i / n), c = poseAt({ shots: [shot] }, at), tick = ticks(at);
      if (!roomy(g, c.pos)) return bad(`no room at ${c.pos.map(Math.round)}`);
      if (!untouched(run, building, c.pos, tick, 4)) return bad(`too near at ${at.toFixed(1)}`);
      if (i % 3 === 0 && clutter(g, c, place.aspect) > crowd) return bad(`things in front at ${at.toFixed(1)}`);
      if (sight && tick < f.land + 40) for (const [k, p] of shape(tick).entries()) if (k % 5 === 0 && p[1] >= f.high * low * min(1, 1 - tick / max(1, f.land))) { all++; if (clear(g, c.pos, [p[0], p[1] + 0.5, p[2]])) open++; }
    }
    return open < all * sight ? bad(`only ${(open / all).toFixed(2)} seen`) : false;
  }
  /** a place given as metres along the fall and beside it */
  const spot = (along, side, y) => [d[0] * along + d[1] * side, y, d[1] * along - d[0] * side];
  const first = (tries) => { for (const make of tries) { const s = make(); if (s) return s; } return null; };
  const upright = (base, k0 = 0) => [-1, 1].flatMap((x) => [-1, 1].flatMap((z) => [[x * hx, mix(0, f.high, k0), z * hz], [x * hx, f.high * base + 2, z * hz]]));

  for (const hand of take % 2 ? [-1, 1] : [1, -1]) {
    film.shots = [];
    const rest = endings(hand);
    if (!rest) { why?.push('no end'); continue; }
    let sunk = 0; if (tall && !held) while (sunk < f.end && roof(sunk)[1] > f.high - 30) sunk += 5; // a second later the cloud is at the camera in the street
    film.place = { ...place, rest: { pos: rest.pos, at: rest.at, fov: rest.fov } };
    const restKey = [...rest.pos, ...rest.at, log(tan(rest.fov * RAD / 2))], gone = held ? seconds - 2.4 : when(phone && lies ? f.land + 88 : tall ? min(f.land - 100, sunk + 60) : grey + 40), after = held ? seconds - 2.4 : gone;

    /** the long shot: with the fall, backwards, into the dust. late: seconds the eye is behind */
    const fall = (from, to, sides, late = 0) => first(sides.flatMap(([a0, a1, side, y0, y1]) => [() => {
      const back = (at) => { const k = clamp((at - from) / max(1, t.land + 0.5 - from)); return k * k * (3 - 2 * k); };
      a1 = a0 + clamp(a1 - a0, -4.4 * (t.land + 0.5 - from), 4.4 * (t.land + 0.5 - from)); // nobody runs faster
      const s = shoot(held ? 'break' : from > t.big ? 'fall' : 'break', from, to, (u, at) => { const k = back(at); return spot(mix(a0, a1, k), side.length ? mix(side[0], side[1], k) : side, mix(y0, y1, k)); }, (u, at, p) => {
        const tick = ticks(at - late), l = min(f.end, tick + (phone ? 0 : 14)), all = [...shape(tick), ...shape(l)];
        const v = look(p, held ? upright(1) : all, full, tall ? 4 : 2.5);
        // when it is down: on what comes along the ground
        if (!held && tick > f.land - 30) { const k = soft((tick - f.land + (tall ? -20 : 30)) / 60), e = look(p, [[mid[0], tall ? 10 : phone ? 5 : 1, mid[2]], [mid[0], pile.y1 + (tall ? 26 : 14), mid[2]]], full, 6); return { at: mix3(v.at, e.at, k), half: mix(max(v.half, tan(24 * RAD)), tan(29 * RAD), k) }; }
        if (phone && at < 1.5) { const k = soft((at - 0.15) / 1.3), e = look(p, upright(0.1), full, 2); return { at: mix3(e.at, v.at, k), half: max(v.half, tan(22 * RAD)) }; }
        return { at: v.at, half: max(v.half, tan((phone ? 22 : 19) * RAD)) };
      }, place.aspect < 1 ? 82 : 66);
      return wrong(s, phone ? { crowd: 0.4, low: 0.2, sight: 0.7 } : {}) ? null : s;
    }]));
    const end = () => {
      if (phone) return null;
      const g0 = held ? 0.12 : 0.4, len = seconds - after, go = min(away(rest.pos, rest.at) * g0, len * 4), v = rest.at.map((q, k) => q - rest.pos[k]), l = hypot(...v), flat = held ? 0 : go * 0.35;
      const start = rest.pos.map((q, k) => (k === 1 && !held ? max(min(q, 13), q - go * 0.75) : q + v[k] / l * go * (held ? 1 : 0.8))), side = [v[2] / l * flat * hand, 0, -v[0] / l * flat * hand], a = start.map((q, k) => q + side[k]);
      for (const m of [1, 0.6, 0.3, 0.1]) {
        const p0 = mix3(rest.pos, a, m), v0 = look(p0, seen, full, 0), w = away(p0, mid), edge = [mix(mid[0], p0[0], min(0.5, 14 / w)), 2, mix(mid[2], p0[2], min(0.5, 14 / w))], at0 = held || tall ? rest.at : edge, z0 = held || tall ? restKey[6] : lens(v0.half * 0.66), n = max(4, Math.round(len / STEP)), keys = [];
        for (let i = 0; i <= n; i++) { const k = 1 - (1 - i / n) ** 1.7; const e = soft((i / n - 0.2) / 0.8); keys.push([...mix3(p0, rest.pos, k), ...mix3(at0, rest.at, e), mix(z0, restKey[6], e)]); }
        const s = { name: 'after', from: after, to: seconds, keys };
        if (!wrong(s, { sight: 0, crowd: 0.2 })) return s;
      }
      return { name: 'after', from: after, to: seconds, keys: Array.from({ length: 5 }, () => restKey) };
    };

    if (!phone) {
      const firstUp = f.blasts.length ? min(...f.blasts.filter((e) => e.tick <= f.b0 + 6).map((e) => e.y)) : 0, high = firstUp > 12;
      // 1. how large it is: from the street, low, something stands near the camera
      const c1 = high || f.b0 === null ? t.b0 - 0.05 : t.b0 - 0.75, c2 = high ? c1 : t.b0 - 0.08; // the close look ends before the bang: from there its fire fills the picture
      const start = held && f.b1 - f.b0 < 40 ? c2 : f.tick > (f.b1 ?? 0) - 10 || held ? max(c2 + 0.7, t.big - 0.8) : max(t.big + 0.75, when(f.b1 + 14)); // the long shot begins before anything moves
      let best = null;
      for (const deg of [-52, -40, -64, -28, 40, 28, 52, 64, 14, -14]) for (const r of [30, 38, 46, 56, 68, 82]) for (const y of [1.7, 2.3]) {
        const a = atan2(d[0], d[1]) + deg * RAD * -hand, p = [sin(a) * (hx + r), y, cos(a) * (hz + r)], q = [sin(a) * (hx + r - 3.4), y + 0.25, cos(a) * (hz + r - 3.4)];
        if (!roomy(g, p) || !roomy(g, q)) continue;
        const s = shoot('scale', 0, c1, (u) => mix3(p, q, u), (u, at, pos) => look(pos, upright(1), full, 2), place.aspect < 1 ? 88 : 72);
        if (upright(1).some((c) => abs(project(poseAt({ shots: [s] }, c1 - 0.01), c, place.aspect).y) > 1.05 && c[1] > 5)) continue; // all of it
        if (wrong(s, { crowd: 0.42, sight: 0.8, low: 0.15 })) continue;
        const near = clutter(g, poseAt({ shots: [s] }, 0.5), place.aspect), good = min(near, 0.2) * 6 + (near > 0.04 ? 0.6 : 0) - abs(r - (tall ? 60 : 40)) / 60 - (near > 0.3 ? 1 : 0);
        if (!best || good > best.good) best = { good, s };
      }
      if (!best) { why?.push('no place for the scale'); continue; }
      film.shots.push(best.s);
      // 2. the charge before it goes off, short, from below
      if (!high && f.b0 !== null) {
        const e = [...f.blasts.filter((e) => e.tick <= f.b0 + 6)].sort((p, q) => q.z - p.z || p.x * hand - q.x * hand)[0], c = [e.x, max(1.6, e.y), e.z];
        const s = first([6, 7.5, 9, 12].flatMap((r) => [0.5, 0.8, 0.2].map((a) => () => {
          const w = skin(f, c, [c[0] + sin(a * hand) * r, 1.8, hz + cos(a) * r]);
          if (!w) return null;
          const p = [w.p[0] + sin(a * hand) * r, 1.75, w.p[2] + cos(a) * r], q = [mix(p[0], w.p[0], 0.1), 1.7, mix(p[2], w.p[2], 0.1)];
          const s = shoot('charge', c1, c2, (u) => mix3(p, q, u), (u, at, pos) => ({ at: [w.p[0], w.p[1] + 0.7, w.p[2]], half: tan(21 * RAD) }));
          return wrong(s, { sight: 0, crowd: 0.3 }) ? null : s;
        })));
        if (s) film.shots.push(s); else film.shots[0].to = c2;
      }
      // 3. the charges run along the house, from close by
      const b = film.shots.at(-1).to;
      const sides = high ? [[34, 20], [40, 26], [46, 18], [30, 30], [54, 24]] : [[hz + 8, hx + 15], [hz + 14, hx + 15], [hz + 4, hx + 15], [hz + 20, hx + 13], [hz + 24, hx + 6], [hz + 26, hx + 18]];
      const low = t.big < start ? max(0.16, (f.at[1] + 6) / f.high) : 0.16;
      const mids = high && f.b1 > f.tick + 40 ? when(f.b1 - 44) : start; // charges at the top and at the foot: two places
      const blast = start <= b + 0.6 ? true : first(sides.flatMap(([z, x]) => [hand, -hand].map((h) => () => {
        const p = spot(z, x * h, 2), q = spot(z + 1.2, x * h * 1.05, 2.2);
        const s = shoot('blast', b, mids, (u) => mix3(p, q, u), (u, at, pos) => look(pos, high ? upright(1, mix(0.3, 0.12, soft(u))) : upright(low), full, 2), 80);
        return wrong(s, { crowd: 0.26, sight: high ? 0.7 : 0 }) ? null : s;
      })));
      if (!blast) { why?.push('no place for the blast'); continue; }
      if (start > b + 0.6) film.shots.push(blast);
      if (mids < start) {
        const foot = first([[hz + 16, hx + 17], [hz + 22, hx + 12], [hz + 24, hx + 20], [hz + 30, hx + 6]].flatMap(([z, x]) => [-hand, hand].map((h) => () => {
          const p = spot(z, x * h, 1.8), q = spot(z + 0.6, x * h * 1.07, 2), s = shoot('foot', mids, start, (u) => mix3(p, q, u), (u, at, pos) => look(pos, upright(0.16), full, 2), 80);
          return wrong(s, { crowd: 0.26, sight: 0 }) ? null : s;
        })));
        if (foot) film.shots.push(foot); else blast.to = start;
      }
      // 4. the fall and the landing in one
      const s = [11, 8, 13, 5].map((v) => v * hand), R = reach + 14;
      const main = fall(start, after, held ? s.flatMap((v) => [[f.high * 0.95, f.high * 0.86, v * 2, 2.2, 2.6], [f.high * 1.15, f.high, v * 3, 2.4, 3]])
        : lies ? [...[[-24, -8, 13, 20], [-20, -4, 13, 19], [-16, 0, 13, 21], [-14, 2, 9, 18]].flatMap(([a0, a1, v0, v1]) => [hand, -hand].map((h) => [reach + a0, reach + a1, [v0 * h, v1 * h], 3.3, 4])), ...[0, 5, 10, 18].flatMap((m) => s.flatMap((v) => [[R + m - 22, R + m, v, 2, 3.2], [R + m - 6, R + m + 4, v, 2.6, 4]]))]
        : [72, 76, 82, 88].flatMap((r) => s.flatMap((v) => [[r, r - 27, [v * 1.7, v], 2, 2.8], [r, r - 16, v, 2, 2.8]])));
      if (!main) { why?.push('no place for the fall'); continue; }
      film.shots.push(main, end());
    } else {
      // a phone in the street, held by hand; when it is down, the camera on the roof
      const s = [15, -15, 20, -20, 11, -11, 24, -24, 6, -6, 0].map((v) => v * hand), R = held ? f.high : reach;
      const main = fall(0, after, (lies || held ? (held ? [26, 30, 36, 44, 54] : [8, 14, 20, 26, 32, 40, 54]) : [52, 62, 72]).flatMap((m) => s.map((v) => [R + m, R + m + (held ? 0 : 4), v, 1.75, 1.75])), 0.38);
      if (!main) { why?.push('no place for the phone'); continue; }
      const shake = (keys, from, amount, fade) => keys.map((k, i) => {
        const at = from + i * STEP, r = amount * (1 + 2.4 * soft((at - t.land + 0.2) / 0.5)) * (fade ? soft((fade - at) / 1.2) : 1), l = away(k, k.slice(3)), w = l * r * 0.012;
        const sway = [sin(at * 2.1) + 0.6 * sin(at * 5.3 + 1) + 0.35 * sin(at * 9.1 + 2), 0.8 * sin(at * 1.7 + 2) + 0.6 * sin(at * 4.6) + 0.4 * sin(at * 8.3 + 1)];
        const dx = (k[3] - k[0]) / l, dz = (k[5] - k[2]) / l;
        return [k[0] + 0.03 * r * sway[0], k[1] + 0.02 * r * sway[1], k[2], k[3] - dz * sway[0] * w, k[4] + sway[1] * w, k[5] + dx * sway[0] * w, k[6]];
      });
      main.keys = shake(main.keys, 0, 1);
      const n = Math.round((seconds - after) / STEP), z = (u) => log(tan(rest.fov * RAD / 2) * mix(0.62, 1, soft(u))); // a slow zoom out over all of it
      film.shots.push(main, { name: 'after', from: after, to: seconds, keys: shake(Array.from({ length: n + 1 }, (_, i) => [...rest.pos, ...rest.at, z(i / n)]), after, 0.35, seconds) });
      film.shots.at(-1).keys[n] = restKey;
    }
    // the moment that decides is in the picture, or it is no film
    film.rest = [seconds - 1.6, seconds];
    const p = proof(film, place);
    if (!p.inside || !p.open) { why?.push(`big moment ${JSON.stringify(p)}`); continue; }
    return film;
  }
  return null;
}
