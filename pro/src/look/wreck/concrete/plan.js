// How a concrete frame house comes down, for the eye only: which piece breaks when, where the part above the cut bends and tears, how high the pile
// is. Read from the poses of a finished run, so the fall, the verdict and the stars are not touched. Pure numbers, no three.js: the picture
// (index.js), the bodies (bodies.js) and the dust (dust.js) ask the same plan.
//   swap    per body: the tick it breaks. Until then it is drawn whole, from then on as its pieces
//   hit     per body: the tick it is crushed or comes to a stop: its pieces are loose at the latest then
//   flex    what the eye sees of a body on top of its pose: the upper part tears at two floors and its floors shift
import { inside, zoneOf } from '../truth.js';
import { seeded } from '../../geo.js';

export const isConcrete = (o) => ['pencil-office', 'harbour-house', 'training-house'].includes(o?.id ?? o?.style) || !!o?.shape; // shape: the odd buildings, their storeys differ in width
export const soft = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const { abs, cos, floor, hypot, max, min, round, sign, sin } = Math, known = new WeakMap();

/** out = q * v for a quaternion in p at o */
export function spin(p, o, x, y, z, out) {
  const qx = p[o], qy = p[o + 1], qz = p[o + 2], qw = p[o + 3], tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x);
  out[0] = x + qw * tx + qy * tz - qz * ty; out[1] = y + qw * ty + qz * tx - qx * tz; out[2] = z + qw * tz + qx * ty - qy * tx;
  return out;
}
export const mul = (a, b) => [a[3] * b[0] + b[3] * a[0] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] + b[3] * a[1] + a[2] * b[0] - a[0] * b[2], a[3] * b[2] + b[3] * a[2] + a[0] * b[1] - a[1] * b[0], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const vecTurn = (x, y, z) => { const l = hypot(x, y, z), k = l > 1e-6 ? sin(l / 2) / l : 0.5; return [x * k, y * k, z * k, cos(l / 2)]; };

export function planConcrete(run, building) {
  const old = known.get(run);
  if (old) return old;
  const list = building.bodies, { levels, x: X, z: Z } = building.grid, S = levels.length - 1, last = run.ticks, end = run.pose(last), fire = run.fireTick ?? 0, W = X.at(-1), D = Z.at(-1);
  const slabs = Array.from({ length: S }, () => []), at = new Map(), v = [0, 0, 0];
  list.forEach((b, i) => { if (b.kind === 'slab') { slabs[b.storey].push(i); at.set(`${b.storey} ${b.pos[0]} ${b.pos[2]}`, i); } });
  const near = (s, x, z) => { let best = -1, d = 1e9; for (const i of slabs[max(0, min(S - 1, s))]) { const l = hypot(list[i].pos[0] - x, list[i].pos[2] - z); if (l < d) { d = l; best = i; } } return best; };
  const middle = (l) => { const o = [...l].sort((a, b) => a - b); return o[o.length >> 1]; };

  // ---------------- crushed: the gap to the floor below closes. Stopped: it was fast and is slow at once. Else, if it fell, where it lies still
  const hit = new Float32Array(list.length).fill(Infinity), fell = list.map((b, i) => b.pos[1] - end[i * 7 + 1]);
  for (let s = 0; s < S; s++) for (const i of slabs[s]) {
    const o = i * 7, b = list[i]; let q = s - 1; while (q >= 0 && !at.has(`${q} ${b.pos[0]} ${b.pos[2]}`)) q--; // an arm that hangs out has nothing under it but the ground
    const u = q < 0 ? -1 : at.get(`${q} ${b.pos[0]} ${b.pos[2]}`), close = (b.pos[1] - (u < 0 ? 0 : list[u].pos[1])) * 0.66 / (s - q); let fast = 0, still = 0;
    for (let t = fire; t <= last - 4; t += 2) {
      const p = run.pose(t), n = run.pose(t + 4), v = hypot(p[o] - n[o], p[o + 1] - n[o + 1], p[o + 2] - n[o + 2]) * 15, gap = u >= 0 ? hypot(p[o] - p[u * 7], p[o + 1] - p[u * 7 + 1], p[o + 2] - p[u * 7 + 2]) : p[o + 1];
      if (v > 4) still = t;
      if (gap < close || (fast > 8 && v < fast * 0.5)) { hit[i] = t; break; }
      fast = max(fast * 0.985, v);
    }
    if (hit[i] === Infinity && fell[i] > 3) hit[i] = still;
  }
  const mids = slabs.map((l) => middle(l.map((i) => hit[i]))), lost = slabs.map((l) => l.filter((i) => hit[i] < Infinity).length / l.length);

  // ---------------- the upper part: which way it goes, when it lands, where it tears
  const top = slabs[S - 1], mean = (p, l, k) => l.reduce((a, i) => a + p[i * 7 + k], 0) / l.length, at0 = (l, k) => (building.shape ? l.reduce((a, i) => a + list[i].pos[k], 0) / l.length : 0), way = [mean(end, top, 0) - at0(top, 0), mean(end, top, 2) - at0(top, 2)], far = hypot(...way), over = far > 15;
  const dir = over ? way.map((m) => m / far) : [0.6, 0.8], lands = mids[S - 1], falls = lands < Infinity, cuts = [...new Set(run.events.filter((e) => e.type === 'blast').map((e) => e.storey))];
  const base = falls ? min(S - 5, max(...cuts, ...mids.map((t, s) => (t < lands - 90 ? s : 0)))) : S, tear1 = base + max(2, round((S - 1 - base) * 0.4)), tear2 = min(S - 2, tear1 + max(2, round((S - 1 - tear1) * 0.5)));
  const foot = slabs[max(0, min(S - 1, base))], [ox, oz] = [0, 2].map((k) => at0(top, k) - at0(foot, k)), leanAt = (t) => { const p = run.pose(t); return Math.atan2(hypot(mean(p, top, 0) - mean(p, foot, 0) - ox, mean(p, top, 2) - mean(p, foot, 2) - oz), max(0.1, mean(p, top, 1) - mean(p, foot, 1))); }, sunkAt = (t) => list[top[0]].pos[1] - mean(run.pose(t), top, 1);
  /** the tick at which it leans so far (rad), or without a lean has sunk so far (m) */
  const when = (lean, sunk) => { for (let t = fire; falls && t < lands; t += 2) if (over ? leanAt(t) > lean : sunkAt(t) > sunk) return t; return Infinity; };
  const t1 = when(0.07, 5), t2 = when(0.27, 16), axis = [-dir[1], 0, dir[0]];
  const bump = (t, a) => (a < lands - 36 ? soft(a, a + (lands - a) * 0.62, t) * (1 - soft(lands - (lands - a) * 0.22, lands, t)) : 0);
  // corners that break off on the way: which side, which floors, when
  const side = abs(dir[1]) >= abs(dir[0]) ? (a, b) => [a, b * sign(dir[1])] : (a, b) => [b * sign(dir[0]), a];
  const corners = (falls ? [[1, 1, tear1 + 1, tear1 + 2, when(0.2, 9)], [-1, 1, S - 2, S - 1, when(0.42, 14)], [1, -1, tear2 + 1, tear2 + 2, when(0.6, 22)], [-1, over ? 1 : -1, tear1 - 1, tear1, when(0.5, 18)]] : [])
    .map(([a, b, s0, s1, t]) => { const [sx, sz] = side(a, b); return { sx, sz, a: s0, b: min(S - 1, s1), t }; }).filter((c) => c.t < lands - 24);
  const cornerOf = list.map((b, i) => corners.find((c) => b.storey >= c.a && b.storey <= c.b && b.kind !== 'core' && (b.kind === 'slab' ? b.pos[0] * c.sx > 2.6 && b.pos[2] * c.sz > 2.6 : b.pos[0] * c.sx > W - 0.1 && b.pos[2] * c.sz > D - 0.1) && c.t < hit[b.kind === 'slab' ? i : near(b.storey, b.pos[0], b.pos[2])]));
  list.forEach((b, i) => { if (cornerOf[i] && b.kind === 'slab') hit[i] = cornerOf[i].t + (b.storey - cornerOf[i].a) * 5; });

  // ---------------- columns and core walls go when their charge fires, when they fail, or a moment before the floor over them comes down on them
  const gone = new Float32Array(list.length).fill(Infinity), cut = new Uint8Array(list.length), swap = new Float32Array(list.length).fill(Infinity);
  for (const c of run.changes) if (c.parts && gone[c.body] === Infinity) gone[c.body] = max(c.tick, 0.5);
  for (const e of run.events) if (e.type === 'blast') list.forEach((b, i) => { if (b.kind !== 'slab' && b.storey === e.storey && hypot(b.pos[0] - e.x, b.pos[2] - e.z) < 1.6 && abs(gone[i] - e.tick) < 8) cut[i] = 1; });
  const roof = list.map((b) => (b.kind === 'core' ? middle(slabs[b.storey].map((i) => hit[i])) + 6 : hit[near(b.storey, b.pos[0], b.pos[2])]));
  list.forEach((b, i) => {
    if (b.kind === 'slab') { swap[i] = hit[i] - (cornerOf[i] ? 26 : 5); return; }
    hit[i] = cornerOf[i] ? cornerOf[i].t : roof[i];
    if (hit[i] === Infinity && fell[i] > 3 && fell[i] < 40) hit[i] = last * 0.6;
    const torn = over && b.kind === 'column' && b.storey === tear1 + 1 && b.pos[0] * dir[0] + b.pos[2] * dir[1] > W * 0.6 ? t1 + 22 : Infinity;
    swap[i] = min(gone[i], torn, hit[i] - (b.kind === 'core' ? 3 : 15));
  });
  const removed = list.map((b, i) => gone[i] < fire - 0.4 && !cut[i]);

  // ---------------- the bends of the upper part
  const mids1 = [0, 0, 0]; let frame = { tick: -1 };
  function frameAt(tick) {
    if (frame.tick === tick) return frame;
    const a = max(0, min(last, floor(tick))), k = min(1, max(0, tick - a)), p = run.pose(a), n = run.pose(min(last, a + 1)), y = (i, c) => p[i * 7 + c] + (n[i * 7 + c] - p[i * 7 + c]) * k;
    const hinge = (s, back) => { const h = [0, 0, 0]; for (const i of slabs[s]) for (let c = 0; c < 3; c++) h[c] += y(i, c) / slabs[s].length; spin(p, slabs[s][0] * 7 + 3, -dir[0] * back, 0, -dir[1] * back, mids1); return h.map((m, c) => m + mids1[c]); };
    const A = over ? 0.15 : -0.075, B = over ? 0.12 : 0.13; let k1 = bump(tick, t1), k2 = bump(tick, t2);
    // the bend lifts the roof a little: never by more than a fifth of what it has sunk, or a low house seems to stop and to rise again
    if (over && k1 + k2 > 0) { const sunk = top.reduce((m, i) => m + list[i].pos[1] - y(i, 1), 0) / top.length, most = max(0, sunk) * 0.2 / ((A * k1 + B * k2) * W); if (most < 1) { k1 *= most; k2 *= most; } }
    frame = { tick, on: k1 > 0 || k2 > 0, k1, k2 };
    if (frame.on) { frame.c1 = hinge(tear1, W); frame.q1 = vecTurn(axis[0] * A * k1, 0.05 * k1, axis[2] * A * k1); frame.c2 = hinge(tear2, over ? W : -W); frame.q2 = vecTurn(axis[0] * B * k2, -0.13 * k2, axis[2] * B * k2); }
    return frame;
  }
  const turned = [0, 0, 0, 1], about = (q, c, p) => { spin(q, 0, p[0] - c[0], p[1] - c[1], p[2] - c[2], v); for (let n = 0; n < 3; n++) p[n] = c[n] + v[n]; };
  /** moves pos, returns the turn that comes on top, a quaternion */
  function flex(i, pos, tick) {
    turned[0] = turned[1] = turned[2] = 0; turned[3] = 1;
    const b = list[i], drop = b.pos[1] - pos[1] + hypot(pos[0] - b.pos[0], pos[2] - b.pos[2]) * 0.5;
    if (!falls || drop < 0.3 || b.storey < base) return turned;
    const f = frameAt(tick); let q = null;
    // every floor slides a little its own way, and the corners sag: nothing in it is straight any more
    const k = soft(0.4, 26, drop) * (hit[i] < Infinity ? 1 : soft(0.2, 4, pos[1] - end[i * 7 + 1])), s = b.storey;
    pos[0] += k * 0.34 * sin(s * 2.4 + 1); pos[2] += k * 0.34 * sin(s * 1.7 + 4); pos[1] -= k * 0.55 * abs(b.pos[0] / W) * abs(b.pos[2] / D) * (1 + sin(s * 1.3 + b.pos[0]));
    if (f.on) {
      if (s > tear2) { about(f.q2, f.c2, pos); q = f.q2; }
      if (s > tear1) { about(f.q1, f.c1, pos); q = q ? mul(f.q1, q) : f.q1; }
    }
    if (q) for (let n = 0; n < 4; n++) turned[n] = q[n];
    return turned;
  }
  /** place and turn of a body at a tick, with its bend: out = [x, y, z, qx, qy, qz, qw]. -1: the ground */
  function where(i, tick, out) {
    if (i < 0) { out.fill(0); out[6] = 1; return out; }
    const a = max(0, min(last, floor(tick))), k = min(1, max(0, tick - a)), p = run.pose(a), n = run.pose(min(last, a + 1)), o = i * 7, pos = [0, 1, 2].map((c) => p[o + c] + (n[o + c] - p[o + c]) * k);
    let same = 0; for (let c = 3; c < 7; c++) same += p[o + c] * n[o + c];
    const own = [3, 4, 5, 6].map((c) => p[o + c] * (1 - k) + n[o + c] * k * (same < 0 ? -1 : 1)), q = mul(flex(i, pos, tick), own), l = hypot(...q);
    for (let c = 0; c < 3; c++) out[c] = pos[c]; for (let c = 0; c < 4; c++) out[3 + c] = q[c] / l;
    return out;
  }

  // ---------------- the pile as it grows: heights every 20 ticks, from the floors that have come to rest or nearly. It keeps clear of the neighbours
  const N = 64, CELL = 1.8, half = N * CELL / 2, EVERY = 20, frames = floor(last / EVERY) + 2, field = new Float32Array(frames * N * N), tmp = new Float32Array(N * N), down = list.map((_, i) => i).filter((i) => list[i].kind === 'slab' && fell[i] > 1.4);
  const cx = down.length ? round(down.reduce((s, i) => s + end[i * 7], 0) / down.length) : 0, cz = down.length ? round(down.reduce((s, i) => s + end[i * 7 + 2], 0) / down.length) : 0, mask = new Float32Array(N * N), r = seeded(77);
  const standing = building.neighbours.filter((n) => !n.goals || n.goals.includes(run.goal));
  for (let j = 0, m = 0; j < N; j++) for (let i = 0; i < N; i++, m++) { const x = (i + 0.5) * CELL - half + cx, z = (j + 0.5) * CELL - half + cz; let free = 99; for (const n of standing) free = min(free, hypot(max(n.x0 - x, 0, x - n.x1), max(n.z0 - z, 0, z - n.z1))); mask[m] = soft(2, 9, free) * soft(0, 6, half - max(abs(x - cx), abs(z - cz))); }
  // the slope of the heap is steep outside the landing zone: there lies only what the simulation itself has there
  const zone = zoneOf(building, run), steepen = new Float32Array(N * N).map((_, m) => { const x = (m % N + 0.5) * CELL - half + cx, z = (floor(m / N) + 0.5) * CELL - half + cz; return 1 + 1.8 * (1 - inside(zone, x, z)); });
  for (let k = 0; k < frames; k++) {
    const t = min(last, k * EVERY), p = run.pose(t), p0 = run.pose(max(0, t - 6)), f = field.subarray(k * N * N, (k + 1) * N * N);
    for (const i of down) {
      const o = i * 7, b = list[i];
      if (t < hit[i] + 6 || (p0[o + 1] - p[o + 1]) * 10 > 5 || p[o + 1] - end[o + 1] > 5) continue;
      for (let a = -2; a <= 2; a++) for (let c = -2; c <= 2; c++) {
        spin(p, o + 3, a / 4 * b.size[0], 0, c / 4 * b.size[2], v);
        const gx = floor((p[o] + v[0] - cx + half) / CELL), gz = floor((p[o + 2] + v[2] - cz + half) / CELL);
        if (gx > 0 && gz > 0 && gx < N - 1 && gz < N - 1) f[gz * N + gx] = max(f[gz * N + gx], min(8.5, p[o + 1] + v[1] * 0.4 + 0.3));
      }
    }
    for (let pass = 0; pass < 3; pass++) { tmp.set(f); for (let z = 1; z < N - 1; z++) for (let x = 1; x < N - 1; x++) { const n = z * N + x; f[n] = tmp[n] * 0.4 + (tmp[n - 1] + tmp[n + 1] + tmp[n - N] + tmp[n + N]) * 0.15; } }
    for (let up = 0; up < 2; up++) for (let m = 0; m < f.length; m++) { // it runs out into a slope
      const n = up ? f.length - 1 - m : m, x = n % N, z = (n - x) / N; if (x < 1 || z < 1 || x > N - 2 || z > N - 2) continue;
      const steep = CELL * steepen[n] * (0.62 + 0.22 * sin(x * 0.9 + z * 0.37) * sin(z * 0.7 - x * 0.21)), g = up ? 1 : -1;
      f[n] = max(f[n], f[n + g] - steep, f[n + g * N] - steep, f[n + g * (N + 1)] - steep * 1.41, f[n + g * (N - 1)] - steep * 1.41);
    }
    for (let n = 0; n < f.length; n++) { f[n] *= mask[n]; if (k) f[n] = max(f[n], field[(k - 1) * N * N + n]); }
  }
  function pile(x, z, tick) {
    const k = min(frames - 1, max(0, floor(tick / EVERY))), gx = (x - cx + half) / CELL - 0.5, gz = (z - cz + half) / CELL - 0.5, i = floor(gx), j = floor(gz);
    if (i < 0 || j < 0 || i > N - 2 || j > N - 2) return 0;
    const u = gx - i, w = gz - j, o = k * N * N + j * N + i;
    return (field[o] * (1 - u) + field[o + 1] * u) * (1 - w) + (field[o + N] * (1 - u) + field[o + N + 1] * u) * w;
  }

  // ---------------- air and dust: at every real floor of every outer bay that is crushed, where the upper part tears, where a corner lets go
  const jets = [], P = new Float32Array(7), P0 = new Float32Array(7), point = (i, x, y, z, tick) => { where(i, tick, P); const b = list[i].pos; spin(P, 3, x - b[0], y - b[1], z - b[2], v); return [P[0] + v[0], P[1] + v[1], P[2] + v[2]]; };
  for (const l of slabs) for (const i of l) {
    if (hit[i] === Infinity) continue;
    const b = list[i], n = b.floors ?? 1, t = hit[i]; where(i, t - 6, P0); where(i, t, P); const speed = hypot(P[0] - P0[0], P[1] - P0[1], P[2] - P0[2]) * 10;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (dx && abs(b.pos[0] + dx * b.size[0] / 2) < W - 1 || dz && abs(b.pos[2] + dz * b.size[2] / 2) < D - 1) continue;
      for (let f = 0; f < n; f++) { const h = levels[b.storey] + (f + 0.5) * (levels[b.storey + 1] - levels[b.storey]) / n, u = r(2, -2), tick = t - 8 + f * 3 + r(6), p = point(i, b.pos[0] + dx * 2.8 + (dz ? u : 0), h, b.pos[2] + dz * 2.8 + (dx ? u : 0), tick); spin(P, 3, dx, 0, dz, v); jets.push({ tick, x: p[0], y: p[1], z: p[2], dx: v[0], dy: v[1], dz: v[2], fall: speed, kind: cornerOf[i] ? 'corner' : t > lands - 40 ? 'land' : 'crush' }); }
    }
  }
  for (const [s, t] of [[tear1, t1], [tear2, t2]]) if (t < Infinity) for (let k = 0; k < 36; k++) { const a = r(6.28), m = max(abs(cos(a)), abs(sin(a))), x = cos(a) / m * W, z = sin(a) / m * D, tick = t + 6 + k * 2.2, i = near(s, x, z), p = point(i, x, levels[s + 1] + 0.4, z, tick); jets.push({ tick, x: p[0], y: p[1], z: p[2], dx: cos(a), dy: 0, dz: sin(a), fall: 6, kind: 'tear' }); }

  /** how pale a body is with dust, 0 to 1: near a charge at once, and when it breaks */
  const fired = run.events.filter((e) => e.type === 'blast'), near0 = list.map((b) => fired.reduce((o, e) => { const d = abs(b.pos[1] - e.y); return d < 7 && (!o || e.tick < o[0]) ? [e.tick, 0.42 - d * 0.035] : o; }, null));
  const dust = (i, tick) => max(near0[i] ? near0[i][1] * soft(4, 40, tick - near0[i][0]) : 0, min(0.86, max(0, (tick - swap[i] + 24) / 60)));

  const plan = { zone, end, dust, near0, hit, swap, gone, cut, removed, fell, corners, cornerOf, near, slabs, flex, where, pile, field, frames, N, CELL, EVERY, cx, cz, jets, falls, over, dir, lands, base, tear1, tear2, t1, t2, S, levels, ticks: last };
  known.set(run, plan);
  return plan;
}
