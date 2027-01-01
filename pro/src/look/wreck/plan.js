// The Glass Tower comes down, for the eye only: when and where it breaks. Read from the poses of a finished run, so the fall itself, the
// verdict and the stars are not touched. Pure numbers, no three.js: the picture (wreck/index.js), the slabs (bodies.js) and the dust
// (dust/plan.js) ask the same plan, so that all of it happens in the same moment.
//   hit      per body: the tick the crush front reaches it (Infinity: never). A floor is hit when the gap to the floor below closes
//   lattice  the front as cloth: 20 levels, 3 x 3 bays with 2 x 2 crossings each, every 2nd tick. Neighbours share a crossing (the mean of the
//            floors that meet there) until they are pulled apart there: from then on each bay goes its own way, and the front has a gap
//   flex     what the eye sees of a piece on top of its pose: the part above the crush front is cut into big parts that lean, knock and come apart
import { inside, zoneOf } from './truth.js';
import { seeded } from '../geo.js';
import { shownAt } from '../blast/wave.js';

export const STEP = 2, NODES = 36, isWreck = (o) => (o?.id ?? o?.style) === 'glass-tower';
export const soft = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const known = new WeakMap();

/** out = q * v for a pose array at o + 3 */
export function turn(p, o, x, y, z, out) {
  const qx = p[o + 3], qy = p[o + 4], qz = p[o + 5], qw = p[o + 6];
  const tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x);
  out[0] = x + qw * tx + qy * tz - qz * ty; out[1] = y + qw * ty + qz * tx - qx * tz; out[2] = z + qw * tz + qx * ty - qy * tx;
  return out;
}

export function planWreck(run, building) {
  const old = known.get(run);
  if (old) return old;
  const list = building.bodies, { levels, x: X, z: Z } = building.grid, S = levels.length - 1, end = run.pose(run.ticks), W = X.at(-1), D = Z.at(-1);
  const slabs = Array.from({ length: S }, () => []), at = new Map();
  list.forEach((b, i) => { if (b.kind === 'slab') { slabs[b.storey].push(i); at.set(`${b.storey} ${b.pos[0]} ${b.pos[2]}`, i); } });

  // ---------------- the crush front
  const hit = new Float32Array(list.length).fill(Infinity), speed = new Float32Array(list.length), below = list.map((b) => (b.kind === 'slab' && b.storey ? at.get(`${b.storey - 1} ${b.pos[0]} ${b.pos[2]}`) : -1));
  for (let s = 0; s < S; s++) for (const i of slabs[s]) {
    const o = i * 7, b = list[i], u = below[i], rest = b.pos[1] - (u >= 0 ? list[u].pos[1] : 0);
    for (let t = run.fireTick ?? 0; t <= run.ticks; t += 2) {
      const p = run.pose(t), gap = p[o + 1] - (u >= 0 ? p[u * 7 + 1] : 0), lean = 2 * (p[o + 3] ** 2 + p[o + 5] ** 2);
      if (gap < rest * 0.7 || (lean > 0.3 && b.pos[1] - p[o + 1] > 3)) { hit[i] = t; break; }
    }
  }
  // one bay may not run far ahead of its floor
  for (let s = 0; s < S; s++) { const mid = slabs[s].map((i) => hit[i]).sort((a, b) => a - b)[slabs[s].length >> 1]; if (mid < Infinity) for (const i of slabs[s]) hit[i] = Math.max(mid - 24, Math.min(mid + 24, hit[i])); }
  const near = (s, x, z) => { let best = -1, d = 1e9; for (const i of slabs[Math.max(0, Math.min(S - 1, s))]) { const l = Math.hypot(list[i].pos[0] - x, list[i].pos[2] - z); if (l < d) { d = l; best = i; } } return best; };
  list.forEach((b, i) => { if (b.kind !== 'slab') hit[i] = hit[near(b.storey, b.pos[0], b.pos[2])] + (b.kind === 'core' ? 34 : 0); }); // the core stands a moment longer
  list.forEach((b, i) => { if (hit[i] < Infinity) { const t = Math.max(6, hit[i]); speed[i] = Math.max(0, (run.pose(t - 6)[i * 7 + 1] - run.pose(t)[i * 7 + 1]) * 10); } });

  // ---------------- the part that falls whole is cut for the eye into big parts: two halves, the head, the crown with its mast, and corners that
  // break off. It leans when its floor breaks, slows for a moment at every hard knock (the time of its fall is held back a little and catches up), the
  // head tips over, the parts gap, corners go, the crown falls over. All of it is nothing before the last charge has fired and where a piece
  // comes to rest. A tower that falls over by itself (or stands) keeps the small bends only.
  const slabMid = (s) => slabs[s].map((i) => hit[i]).sort((a, b) => a - b)[slabs[s].length >> 1];
  const knocks = slabs.map((l, s) => ({ t: slabMid(s), y: levels[s + 1], s })).filter((o) => o.t < Infinity).sort((a, b) => a.t - b.t);
  const roof = near(S - 1, 0, 0), sunk = (m) => { let t = 0; while (t < run.ticks && list[roof].pos[1] - run.pose(t)[roof * 7 + 1] < m) t += 2; return t; }, first = sunk(4); // it begins to sink for good
  const shut = knocks.filter((o) => o.t < first).sort((a, b) => a.y - b.y), cutAt = shut.some((o) => o.y > levels[S] * 0.3) ? shut.filter((o) => o.y > levels[S] * 0.3) : shut, base = cutAt[0]?.s ?? 0, // the cut in the middle: what stands on it comes down as one
     pivot = cutAt.length ? levels[base + 1] : 1e9, belts = building.belts?.storeys ?? [];
  // each cut is seen in what stands on it: that part settles and leans a little (leans) as soon as its charges have fired. For the large lean:
  // while a charge up there still waits nothing moves: its packs are strapped to a column that stands still
  const waits = Math.max(0, ...[...shownAt(run.events)].filter(([e]) => e.y >= pivot - 0.1).map(([, tick]) => tick)), from = Math.max(first - 30, waits);
  const fired = (s) => Math.max(...[...shownAt(run.events)].filter(([e]) => e.storey >= s).map(([, tick]) => tick)); // from here on nothing is strapped to a column of this storey or above
  const falls = pivot < 1e9 && Math.hypot(end[roof * 7] - list[roof].pos[0], end[roof * 7 + 2] - list[roof].pos[2]) < 24 && list[roof].pos[1] - end[roof * 7 + 1] > 60 && end[roof * 7 + 1] < 30 && base + 6 < S;
  const LEAN = [0.98, 0.2], HEAD = [0.45, 0.89], J = falls ? [sunk(8), sunk(24), Math.max(sunk(24) + 60, slabMid(base + 1))] : []; // the knocks: something hard at 8 m and at 24 m, and the pile
  const headAt = falls ? Math.max(base + 4, Math.min(S - 2, cutAt.at(-1).s > base + 3 ? cutAt.at(-1).s : S - 3)) : S, half = Math.round((base + 1 + headAt) / 2); // first floors of the head and of the upper half
  const partOf = list.map((b) => (!falls || b.storey <= base ? 0 : b.storey <= half ? 1 : b.storey <= headAt ? 2 : 3)), leans = [Infinity, ...[base, base, headAt, headAt].map((s) => (falls ? Math.max(0, fired(s)) || Infinity : Infinity))], house = list.findIndex((b) => b.id === `K2-${S - 1}`); // 4, the roof house with its mast, is no body of its own: it stands on the core of the last floor
  // corners: where, which floors, when they let go
  const corners = (falls ? [[-1, 1, base + 1, half - 1, J[0] + 14], [1, -1, base + 2, half, J[1]], [1, 1, half, headAt, J[1] + 10], [-1, 1, headAt + 1, S - 1, J[1] + 34], [1, 1, headAt + 1, S - 1, J[1] + 66], [1, -1, headAt + 1, S - 1, J[1] + 92], [-1, -1, half + 1, headAt, J[1] + 50]] : [])
    .map(([sx, sz, a, b, t]) => ({ sx, sz, a, b, t, all: slabs.slice(a, b + 1).flat().filter((i) => list[i].pos[0] * sx > 5 && list[i].pos[2] * sz > 5), foot: near(a, sx * 8, sz * 8), mid: [sx * 8, (levels[a] + levels[b + 1]) / 2, sz * 8] }));
  const cornerOf = list.map((b) => corners.find((c) => b.kind !== 'core' && b.storey >= c.a && b.storey <= c.b && b.pos[0] * c.sx > 3 && b.pos[2] * c.sz > 3 && (b.kind === 'slab' ? b.pos[0] * c.sx > 5 && b.pos[2] * c.sz > 5 : Math.abs(b.pos[0]) + Math.abs(b.pos[2]) > 12)));
  /** how many ticks the fall of a part lags behind: each knock slows it for a moment, then it catches up. It never stands still: that looked as if the game had stopped */
  const lag = (tick, more) => { let l = 0; for (let k = 0; k < J.length; k++) { const h = [12, 17, 10][k] + more * [2, 7, 9][k], s1 = tick - J[k], s = s1 - 6 * (1 - Math.exp(-s1 / 6)); if (s1 > 0) l += (s < h ? s : h * (1 - soft(0, 62, s - h))) * 0.2; } return l; };
  const shove = (tick, k, long = 26) => { const s = tick - (J[k] ?? 1e9); return s > 0 ? ((1 - Math.exp(-s / long * 3)) + 0.5 * Math.sin(Math.min(Math.PI * 3, s * 0.3)) * Math.exp(-s / 14)) * (1 - Math.exp(-s * s / 50)) : 0; };
  const spin = ([dx, dz], a, twist = 0) => { const x = dz * a, z = -dx * a, l = Math.hypot(x, twist, z), k = l > 1e-6 ? Math.sin(l / 2) / l : 0; return [x * k, twist * k, z * k, Math.cos(l / 2)]; };
  const mulQ = (a, b) => [a[3] * b[0] + b[3] * a[0] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] + b[3] * a[1] + a[2] * b[0] - a[0] * b[2], a[3] * b[2] + b[3] * a[2] + a[0] * b[1] - a[1] * b[0], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
  const about = (q, c, p) => { const x = p[0] - c[0], y = p[1] - c[1], z = p[2] - c[2], tx = 2 * (q[1] * z - q[2] * y), ty = 2 * (q[2] * x - q[0] * z), tz = 2 * (q[0] * y - q[1] * x); p[0] = c[0] + x + q[3] * tx + q[1] * tz - q[2] * ty; p[1] = c[1] + y + q[3] * ty + q[2] * tx - q[0] * tz; p[2] = c[2] + z + q[3] * tz + q[0] * ty - q[1] * tx; };
  const poseC = (i, t, c) => { const a = Math.max(0, Math.floor(t)), k = t - a, y = run.pose(a)[i * 7 + c]; return k > 0.001 ? y + (run.pose(Math.min(run.ticks, a + 1))[i * 7 + c] - y) * k : y; }, poseY = (i, t) => poseC(i, t, 1);
  let frame = { tick: -1 };
  /** where the big parts are at a tick: their hinges and turns */
  function frameAt(tick) {
    if (frame.tick === tick) return frame;
    const f = frame = { tick, lag: [0, lag(tick, 0), lag(tick, 0.25), lag(tick, 1), lag(tick, 1)] };
    const hinge = (s, part, dx, dz) => { let x = 0, y = 0, z = 0; for (const i of slabs[s]) { x += poseC(i, tick, 0); y += poseY(i, tick - f.lag[part]); z += poseC(i, tick, 2); } const n = slabs[s].length; return [x / n + dx, y / n, z / n + dz]; };
    const u = Math.max(0, (tick - from) / (J[1] - from)), after = tick - J[1];
    f.q1 = spin(LEAN, 0.010 * soft(4, 60, tick - leans[1]) + Math.min(0.165, 13 / (levels[S] - pivot)) * Math.min(1.25, u ** 1.7) + 0.018 * shove(tick, 0) + 0.03 * shove(tick, 1), 0.05 * soft(0, 1.4, u));
    f.c1 = hinge(base + 1, 1, LEAN[0] * 7, LEAN[1] * 7); f.c1[1] -= levels[base + 2] - levels[base + 1];
    f.q2 = spin([-0.7, 0.7], 0.035 * shove(tick, 0) + 0.075 * soft(0, 95, after), -0.05 * soft(0, 95, after)); f.c2 = hinge(half, 2, -5, 5);
    f.q3 = spin(HEAD, 0.024 * soft(4, 56, tick - leans[3]) + 0.05 * shove(tick, 0) + 0.06 * shove(tick, 1) + 0.12 * soft(6, 130, after), 0.03 * shove(tick, 0) + 0.12 * soft(0, 120, after)); f.q3 = mulQ(spin(LEAN, 0.42 * soft(56, 180, after)), f.q3); f.c3 = hinge(headAt, 3, HEAD[0] * 9, HEAD[1] * 9);
    f.q4 = spin([0.96, 0.28], 0.05 * shove(tick, 0) + 0.09 * shove(tick, 1) + 0.8 * Math.min(1, Math.max(0, after - 4) / 110) ** 1.8); f.c4 = hinge(S - 1, 4, 8.6, 2.5); // over the edge of the roof
    f.corners = corners.map((c) => {
      const s = (tick - c.t) / 60; if (s <= 0) return null;
      const m = [0, 0, 0]; for (const i of c.all) { m[0] += poseC(i, tick, 0); m[1] += poseY(i, tick - f.lag[partOf[i]]); m[2] += poseC(i, tick, 2); }
      const d = [c.sx * 0.707, c.sz * 0.707], out = (2.6 * s + 1.7 * s * s) * (c.sx > 0 ? 0.6 : 1); // the tower leans to the right: there is less room
      return { q: spin(d, Math.min(0.9, 0.12 * s + 0.2 * s * s), 0.25 * s * c.sx), c: m.map((v) => v / c.all.length), move: [d[0] * out, -1.6 * s - 3.4 * s * s, d[1] * out], s, d };
    });
    return f;
  }
  const turned = [0, 0, 0, 1];
  /** moves pos; returns the turn of the piece with it, a quaternion */
  function flex(i, pos, tick, onTop = false) {
    const b = list[i], [x, y, z] = b.pos, rest = end[i * 7 + 1], still = soft(0.2, 9, pos[1] - rest), drop = y - pos[1], part = onTop && partOf[i] ? 4 : partOf[i];
    turned[0] = turned[1] = turned[2] = 0; turned[3] = 1;
    if (still <= 0 || (tick < from && tick < Math.min(leans[part], leans[Math.min(1, part)]))) return turned;
    const x0 = pos[0], y0 = pos[1], z0 = pos[2]; let q = null;
    if (part) {
      const f = frameAt(tick), l = f.lag[part], corner = cornerOf[i] && f.corners[corners.indexOf(cornerOf[i])];
      if (l > 0) pos[1] += poseY(i, tick - l) - poseY(i, tick);
      q = f.q1;
      if (corner) { about(corner.q, corner.c, pos); for (let n = 0; n < 3; n++) pos[n] += corner.move[n];
        // and a corner does not stay in one piece: its floors part, each in its own way
        const c = cornerOf[i], a = (b.storey - (c.a + c.b) / 2) * soft(0.5, 1.9, corner.s), own = Math.sin(b.storey * 2.4 + c.sx); pos[0] += (corner.d[0] * -a + own * corner.d[1] * Math.abs(a)) * 1.6; pos[1] += a * 1.3; pos[2] += (corner.d[1] * -a - own * corner.d[0] * Math.abs(a)) * 1.6; }
      if (part === 4) about(f.q4, f.c4, pos);
      if (part > 2) { about(f.q3, f.c3, pos); q = mulQ(q, f.q2); q = mulQ(q, f.q3); } else if (part === 2) q = mulQ(q, f.q2);
      if (part > 1) about(f.q2, f.c2, pos);
      about(f.q1, f.c1, pos);
      if (part === 4) q = mulQ(q, f.q4);
      if (corner) q = mulQ(q, corner.q);
    }
    // inside a part the corners sag and the floors slide a little
    const k = soft(0.6, 34, drop), at = Math.abs(x / W) * Math.abs(z / D), high = 1 - 0.55 * soft(S - 3, S - 1, b.storey);
    pos[1] -= k * high * (1.3 * at + 0.7 * (0.5 + 0.5 * Math.sin(x * 0.19 + z * 0.13 + y * 0.047 + 0.8)));
    pos[0] += k * high * (0.95 * Math.sin(y * 0.052 + 0.6) + 0.35 * Math.sin(y * 0.31 + 2));
    pos[2] += k * high * (0.85 * Math.sin(y * 0.047 + 2.1) + 0.3 * Math.sin(y * 0.27 + 4));
    pos[0] = x0 + (pos[0] - x0) * still; pos[1] = Math.max(Math.min(y0, rest), y0 + (pos[1] - y0) * still); pos[2] = z0 + (pos[2] - z0) * still;
    if (q) { for (let n = 0; n < 3; n++) turned[n] = q[n] * still; turned[3] = 1 + (q[3] - 1) * still; const l = Math.hypot(...turned); for (let n = 0; n < 4; n++) turned[n] /= l; }
    return turned;
  }

  // ---------------- the cloth: crossing [bay x][side] [bay z][side] of each level
  const v = [0, 0, 0], pos = [0, 0, 0], bays = Array.from({ length: S }, (_, s) => Array.from({ length: 9 }, (_, n) => { const cx = (Math.floor(n / 3) - 1) * 8, cz = (n % 3 - 1) * 8; return n === 4 ? list.findIndex((b) => b.kind === 'core' && b.storey === s) : slabs[s].find((i) => Math.abs(list[i].pos[0] - cx) < 1 && Math.abs(list[i].pos[2] - cz) < 1); }));
  const rows = Math.floor(run.ticks / STEP) + 1, size = (S + 1) * NODES * 3, history = new Float32Array(rows * size), gone = new Float32Array((S + 1) * NODES), own = new Float32Array(NODES * 3);
  const nodes = Array.from({ length: NODES }, (_, n) => { const a = Math.floor(n / 6), c = n % 6; return { ix: (a + 1) >> 1, iz: (c + 1) >> 1, bay: (a >> 1) * 3 + (c >> 1) }; }), meet = nodes.map((o) => nodes.flatMap((m, k) => (m.ix === o.ix && m.iz === o.iz && m.bay !== 4 ? [k] : [])));
  for (let k = 0, h = 0; k < rows; k++) {
    const p = run.pose(k * STEP);
    for (let s = 0; s <= S; s++) {
      for (let n = 0; n < NODES; n++) {
        const { ix, iz, bay } = nodes[n], x = X[ix], y = levels[s], z = Z[iz];
        if (!s) { own[n * 3] = x; own[n * 3 + 1] = 0; own[n * 3 + 2] = z; continue; }
        // the crown stands on the core of the last floor: both ends of that floor follow it
        const i = bays[bay === 4 && s === S - 1 ? s : s - 1][bay], o = i * 7, b = list[i];
        pos[0] = p[o]; pos[1] = p[o + 1]; pos[2] = p[o + 2]; const q = flex(i, pos, k * STEP, bay === 4 && s >= S - 1);
        turn(p, o, x - b.pos[0], y - b.pos[1], z - b.pos[2], v); about(q, [0, 0, 0], v);
        for (let a = 0; a < 3; a++) own[n * 3 + a] = pos[a] + v[a];
      }
      for (let n = 0; n < NODES; n++, h += 3) {
        const g = s * NODES + n; let mx = 0, my = 0, mz = 0; for (const m of meet[n]) { mx += own[m * 3]; my += own[m * 3 + 1]; mz += own[m * 3 + 2]; } mx /= meet[n].length; my /= meet[n].length; mz /= meet[n].length;
        if (nodes[n].bay === 4) gone[g] = 1; else if (gone[g] < 1) { let far = 0; for (const m of meet[n]) far = Math.max(far, Math.hypot(own[m * 3] - mx, own[m * 3 + 1] - my, own[m * 3 + 2] - mz)); gone[g] = Math.max(gone[g], soft(0.5, 1.4, far)); }
        history[h] = mx + (own[n * 3] - mx) * gone[g]; history[h + 1] = my + (own[n * 3 + 1] - my) * gone[g]; history[h + 2] = mz + (own[n * 3 + 2] - mz) * gone[g];
      }
    }
  }
  /** the crossings at a tick, into out (rgba for the card) */
  function lattice(tick, out) {
    const f = Math.min(rows - 1, Math.max(0, tick / STEP)), a = Math.min(rows - 1, Math.floor(f)), b = Math.min(rows - 1, a + 1), k = f - a;
    for (let n = 0, o = 0, h = a * size, g = b * size; n < size / 3; n++, o += 4, h += 3, g += 3) for (let c = 0; c < 3; c++) out[o + c] = history[h + c] + (history[g + c] - history[h + c]) * k;
  }
  /** where a point of the front is at a tick: out[0..2]; and how the cloth runs there: right [3..5] (per metre x), up [6..8], z [9..11] */
  function place(x, y, z, tick, out) {
    const f = Math.min(rows - 1, Math.max(0, Math.round(tick / STEP))) * size;
    let s = 0; while (s < S - 1 && y > levels[s + 1]) s++;
    const i = Math.max(0, Math.min(2, Math.floor((x - X[0]) / 8))), j = Math.max(0, Math.min(2, Math.floor((z - Z[0]) / 8))), tall = levels[s + 1] - levels[s], u = (x - X[i]) / 8, w = (y - levels[s]) / tall, q = (z - Z[j]) / 8;
    out.fill(0);
    for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) for (let c = 0; c < 2; c++) {
      const h = f + ((s + b) * NODES + (i * 2 + a) * 6 + j * 2 + c) * 3, A = a ? u : 1 - u, B = b ? w : 1 - w, C = c ? q : 1 - q;
      for (let n = 0; n < 3; n++) { const p = history[h + n]; out[n] += p * A * B * C; out[3 + n] += p * (a ? 1 : -1) / 8 * B * C; out[6 + n] += p * (b ? 1 : -1) / tall * A * C; out[9 + n] += p * (c ? 1 : -1) / 8 * A * B; }
    }
    return out;
  }

  // ---------------- the pile as it grows: a field of heights, every 20 ticks, from the floors that have come to rest or nearly
  const N = 56, CELL = 1.8, half1 = N * CELL / 2, EVERY = 20, frames = Math.floor(run.ticks / EVERY) + 2, field = new Float32Array(frames * N * N), tmp = new Float32Array(N * N), zone = zoneOf(building, run);
  const steepen = new Float32Array(N * N).map((_, m) => 1 + 2.5 * (1 - inside(zone, (m % N + 0.5) * CELL - half1, (Math.floor(m / N) + 0.5) * CELL - half1, 9))); // outside the landing zone lies only what the simulation has there
  for (let k = 0; k < frames; k++) {
    const t = Math.min(run.ticks, k * EVERY), p = run.pose(t), p0 = run.pose(Math.max(0, t - 6)), f = field.subarray(k * N * N, (k + 1) * N * N);
    for (let s = 0; s < S; s++) for (const i of slabs[s]) {
      const o = i * 7, b = list[i];
      if (t < hit[i] + 8 || (p0[o + 1] - p[o + 1]) * 10 > 6 || p[o + 1] - end[o + 1] > 8) continue;
      for (let a = -3; a <= 3; a++) for (let c = -3; c <= 3; c++) {
        turn(p, o, a / 6 * b.size[0], 0, c / 6 * b.size[2], v);
        const gx = Math.floor((p[o] + v[0] + half1) / CELL), gz = Math.floor((p[o + 2] + v[2] + half1) / CELL);
        if (gx > 0 && gz > 0 && gx < N - 1 && gz < N - 1) f[gz * N + gx] = Math.max(f[gz * N + gx], Math.min(17, p[o + 1] + v[1]));
      }
    }
    for (let pass = 0; pass < 3; pass++) { // stones roll down: no steps in it, and a slope at its foot
      tmp.set(f);
      for (let z = 1; z < N - 1; z++) for (let x = 1; x < N - 1; x++) { const n = z * N + x; f[n] = tmp[n] * 0.4 + (tmp[n - 1] + tmp[n + 1] + tmp[n - N] + tmp[n + N]) * 0.15; }
    }
    for (let n = 0; n < f.length; n++) f[n] *= 1.4; // broken stuff takes more room than whole floors
    // and it does not stand like a wall: it runs out into a slope all round, uneven, up to the walls of the neighbours and not further
    for (let pass = 0; pass < 2; pass++) for (let up = 0; up < 2; up++) for (let m = 0; m < f.length; m++) {
      const n = up ? f.length - 1 - m : m, x = n % N, z = (n - x) / N; if (x < 1 || z < 1 || x > N - 2 || z > N - 2) continue;
      const steep = CELL * steepen[n] * (0.5 + 0.24 * Math.sin(x * 0.9 + z * 0.37) * Math.sin(z * 0.7 - x * 0.21)), side = up ? 1 : -1;
      f[n] = Math.max(f[n], f[n + side] - steep, f[n + side * N] - steep, f[n + side * (N + 1)] - steep * 1.41, f[n + side * (N - 1)] - steep * 1.41);
    }
    for (let z = 0, n = 0; z < N; z++) for (let x = 0; x < N; x++, n++) { const wx = Math.abs((x + 0.5) * CELL - half1), wz = (z + 0.5) * CELL - half1; f[n] *= (1 - soft(10, 35.5 + 9 * soft(22, 32, wz), wx)) * (1 - soft(12, wz > 0 ? 50 : 40, Math.abs(wz))); }
  }
  function pile(x, z, tick) {
    const k = Math.min(frames - 1, Math.max(0, Math.floor(tick / EVERY))), gx = (x + half1) / CELL - 0.5, gz = (z + half1) / CELL - 0.5, i = Math.floor(gx), j = Math.floor(gz);
    if (i < 0 || j < 0 || i > N - 2 || j > N - 2) return 0;
    const u = gx - i, w = gz - j, o = k * N * N + j * N + i;
    return (field[o] * (1 - u) + field[o + 1] * u) * (1 - w) + (field[o + N] * (1 - u) + field[o + N + 1] * u) * w;
  }

  // ---------------- the roof house and its mast. It stands on the core; when it has tipped far enough over the edge of the roof it lets go and
  // falls on its own, still turning, faster than the head under it, into the dust. There it is stopped, sinks in to its half and stays
  const heart = [0, 9.5, -2], cp = [0, 0, 0], swing = [0, 0, 0];
  function stands(tick) {
    const a = Math.min(run.ticks, Math.max(0, Math.floor(tick))), b = Math.min(run.ticks, a + 1), k = Math.min(1, Math.max(0, tick - a)), p = run.pose(a), n = run.pose(b), o = house * 7;
    for (let m = 0; m < 3; m++) cp[m] = p[o + m] + (n[o + m] - p[o + m]) * k;
    const own = [3, 4, 5, 6].map((m) => p[o + m] + (n[o + m] - p[o + m]) * k), l = Math.hypot(...own), q = mulQ(flex(house, cp, tick, true), own.map((m) => m / l));
    about(q, [0, 0, 0], (swing[0] = heart[0], swing[1] = heart[1], swing[2] = heart[2], swing));
    return { p: [...cp], q, mast: q, heart: cp.map((m, i) => m + swing[i]) };
  }
  const axisTurn = (ax, a) => [ax[0] * Math.sin(a / 2), ax[1] * Math.sin(a / 2), ax[2] * Math.sin(a / 2), Math.cos(a / 2)];
  let own4 = null;
  if (falls) {
    const t1 = J[1] + 74, A = stands(t1 - 2), B = stands(t1), v0 = B.heart.map((m, i) => (m - A.heart[i]) * 30), d = mulQ(B.q, [-A.q[0], -A.q[1], -A.q[2], A.q[3]]), l = Math.hypot(d[0], d[1], d[2]), rate = 2 * Math.atan2(l, d[3]) * 30, ax = l > 1e-6 ? [d[0] / l, d[1] / l, d[2] / l] : [0, 0, -1], TAU = 0.16;
    const slow = [0.15, 0.75], free = (s) => [B.heart[0] + v0[0] * slow[0] * (1 - Math.exp(-s / slow[0])), B.heart[1] + v0[1] * s - 4.905 * s * s, B.heart[2] + v0[2] * slow[1] * (1 - Math.exp(-s / slow[1]))]; // it rubs along the head: it stays over the pile
    let s1 = 0; for (; s1 < 6; s1 += 1 / 60) { const h = free(s1); if (h[1] + (v0[1] - 9.81 * s1) * TAU <= pile(h[0], h[2], 1e6) + 2.5) break; }
    // the mast lags behind a little, breaks at its foot in the dust and comes to lie down the slope of the pile
    const lie = [-0.3, -0.33, 0.895], up2 = [lie[2], 0, -lie[0], 1 + lie[1]], ul = Math.hypot(...up2);
    own4 = { t1, land: t1 + s1 * 60, at: (tick) => {
      const s = (tick - t1) / 60, u = Math.max(0, s - s1), e = TAU * (1 - Math.exp(-u / TAU)), h = free(Math.min(s, s1)); h[0] += v0[0] * Math.exp(-s1 / slow[0]) * e; h[1] += (v0[1] - 9.81 * s1) * e; h[2] += v0[2] * Math.exp(-s1 / slow[1]) * e;
      const q = mulQ(axisTurn(ax, rate * (Math.min(s, s1) + e)), B.q); about(q, [0, 0, 0], (swing[0] = heart[0], swing[1] = heart[1], swing[2] = heart[2], swing));
      const w = soft(0, 0.8, u), m0 = mulQ(axisTurn(ax, -0.22 * soft(0, 0.9, s)), q), sign = m0.reduce((x, y, i) => x + y * up2[i], 0) < 0 ? -1 : 1, mast = m0.map((x, i) => x * (1 - w) + sign * up2[i] / ul * w), ml = Math.hypot(...mast);
      return { p: h.map((m, i) => m - swing[i]), q, mast: mast.map((x) => x / ml), heart: h };
    } };
  }
  /** place and turn of the roof house (as if it were part of the body K2 of the last floor), the turn of its mast, its middle */
  const crownAt = (tick) => (own4 && tick > own4.t1 ? own4.at(tick) : stands(tick));

  // ---------------- air and dust out of the floors that close: one entry for every real floor of every outer bay
  const r = seeded(1818), jets = [], out = new Float32Array(12);
  for (let s = 0; s < S; s++) for (const i of slabs[s]) {
    if (hit[i] === Infinity) continue;
    const b = list[i], n = b.floors ?? 1;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (dx && Math.abs(b.pos[0] + dx * 4) < W - 1 || dz && Math.abs(b.pos[2] + dz * 4) < D - 1) continue;
      for (let f = 0; f < n; f++) {
        const y = levels[s] + (f + 0.5) * (levels[s + 1] - levels[s]) / n, u = r(3.4, -3.4), x = b.pos[0] + dx * 4.4 + (dz ? u : 0), z = b.pos[2] + dz * 4.4 + (dx ? u : 0), tick = hit[i] - 12 + f * 3 + r(7);
        place(x, y, z, tick, out);
        jets.push({ tick, x: out[0], y: out[1], z: out[2], dx, dz, fall: speed[i], floor: s });
      }
    }
  }
  // the crush front as one place: the foot of the part that comes down whole. knocks: when it hits something hard; seams: where parts gap
  const front = [], c0 = [0, 0, 0], seams = [];
  if (falls) {
    for (let t = from + 14; t < Math.min(run.ticks, J[2] + 90); t += 2) { const f = frameAt(t), y = f.c1[1]; front.push({ tick: t, x: f.c1[0] - LEAN[0] * 7, y, z: f.c1[2] - LEAN[1] * 7, fall: Math.max(6, (front.at(-1) ? front.at(-1).y - y : 0.2) * 30) }); }
    for (const [s, t] of [[headAt, J[0]], [headAt, J[1]], [half, J[1]]]) { plan0(t + 4, levels[s + 1]); }
    for (const c of corners) for (let k = 0; k < 12; k++) plan0(c.t + k * 6, c.mid[1], c);
  }
  function plan0(tick, y, c = null) {
    for (let k = 0; k < (c ? 4 : 16); k++) { const a = c ? Math.atan2(c.sz, c.sx) + (((k + tick * 0.37) % 4) / 3 - 0.5) * 1.6 : k * 0.3927, m = Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))), at = c ? levels[c.a] + (levels[c.b + 1] - levels[c.a]) * ((k * 0.618 + tick * 0.173) % 1) : y; place(Math.cos(a) / m * W, at, Math.sin(a) / m * D, tick, out); seams.push({ tick: tick + k % 4, x: out[0], y: out[1], z: out[2], dx: Math.cos(a), dz: Math.sin(a), corner: !!c }); }
  }
  const plan = { zone, end, corners, partOf, cornerOf, house, crownAt, crownFree: own4 && [own4.t1, own4.land], headTop: falls ? levels[headAt + 1] : 1e9, front, seams, knocks: J, falls, letGo: list.map((_, i) => cornerOf[i]?.t ?? Infinity), hit, speed, below, flex, lattice, place, pile, jets, field, frames, N, CELL, EVERY, near, levels, S, ticks: run.ticks };
  known.set(run, plan);
  return plan;
}
