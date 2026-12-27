// The Glass Tower comes down, for the eye only: when and where it breaks. Read from the poses of a finished run, so the fall itself, the
// verdict and the stars are not touched. Pure numbers, no three.js: the picture (wreck/index.js), the slabs (bodies.js) and the dust
// (dust/plan.js) ask the same plan, so that all of it happens in the same moment.
//   hit      per body: the tick the crush front reaches it (Infinity: never). A floor is hit when the gap to the floor below closes
//   lattice  the house as one cloth: 20 levels of 4 x 4 crossings, each the mean of the floors that meet there, every 2nd tick
import { seeded } from '../geo.js';
import { shownAt } from '../blast/wave.js';

export const STEP = 2, NODES = 16, isWreck = (o) => (o?.id ?? o?.style) === 'glass-tower';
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

  // ---------------- the part that falls whole is not stiff. It leans and turns a little when its floor breaks, a jolt runs up through it at every floor
  // it meets, corners sag, floors slide a little against each other, and in the last third it comes apart. All of it is nothing before the first
  // break and where a piece comes to rest.
  const knocks = slabs.map((l, s) => ({ t: l.map((i) => hit[i]).sort((a, b) => a - b)[l.length >> 1], y: levels[s + 1] })).filter((o) => o.t < Infinity).sort((a, b) => a.t - b.t);
  const roof = near(S - 1, 0, 0); let first = 0; while (first < run.ticks && list[roof].pos[1] - run.pose(first)[roof * 7 + 1] < 1.5) first += 2; // it begins to sink
  const pivot = Math.min(...knocks.filter((o) => o.t < first).map((o) => o.y), 200) % 200, LEAN = [0.8, -0.6], belts = building.belts?.storeys ?? [], lean = [0, 0, 0];
  // while a charge up there still waits nothing moves: its packs are strapped to a column that stands still
  const waits = Math.max(0, ...[...shownAt(run.events)].filter(([e]) => e.y >= pivot - 0.1).map(([, tick]) => tick)), from = Math.max(first - 70, waits);
  /** moves pos; returns the small turn of the piece with it, as a vector (radians) */
  function flex(i, pos, tick) {
    const b = list[i], [x, y, z] = b.pos, still = soft(0.2, 9, pos[1] - end[i * 7 + 1]), drop = y - pos[1];
    lean[0] = lean[1] = lean[2] = 0;
    if (still <= 0 || tick < from) return lean;
    if (y > pivot) {
      const a = still * soft(from, from + 120, tick) * (0.024 + 0.022 * soft(4, 60, drop)), up = y - pivot, w = still * soft(from + 20, from + 230, tick) * 0.055;
      const ruin = still * soft(0.5, 0.86, drop / Math.max(1, y - end[i * 7 + 1])), top = b.storey === S - 1 ? ruin * 0.2 : 0;
      lean[0] = LEAN[1] * (a + top); lean[1] = w; lean[2] = -LEAN[0] * (a + top);
      const lx = pos[0], lz = pos[2];
      pos[0] += lean[1] * lz + LEAN[0] * a * up; pos[2] += -lean[1] * lx + LEAN[1] * a * up; pos[1] += lean[2] * lx - lean[0] * lz;
      let jolt = 0;
      for (const o of knocks) { if (o.t > tick) break; const s = tick - o.t - (y - o.y) / 4; if (y > o.y && s > 0 && s < 40) jolt += Math.sin(s * 0.42) * Math.exp(-s / 9) * Math.min(1, s / 3); }
      if (jolt) { jolt *= still * soft(-2, 14, hit[i] - tick); pos[1] -= jolt * 0.75; pos[0] += jolt * 0.35 * LEAN[1]; pos[2] += jolt * 0.35 * LEAN[0]; }
      if (ruin > 0) { // corners go, the belts open, the floors part
        const corner = Math.abs(x / W) * Math.abs(z / D), own = 0.5 + 0.5 * Math.sin(x * 1.3 + z * 2.1 + b.storey * 0.9);
        let open = 0.35 * own; for (const s of belts) open = Math.max(open, 1 - Math.abs(b.storey - s) * 0.45);
        pos[1] -= ruin * (corner > 0.5 ? 2.2 + 4.5 * own : 1.4 * own); pos[0] += ruin * x / W * (2.4 * open + 2 * corner * own); pos[2] += ruin * z / D * (2.4 * open + 2 * corner * own);
        lean[0] += ruin * z / D * 0.16 * own; lean[2] -= ruin * x / W * 0.16 * own;
      }
    }
    const k = soft(0.6, 34, drop) * still;
    if (k <= 0) return lean;
    const corner = Math.abs(x / W) * Math.abs(z / D), high = 1 - 0.55 * soft(S - 3, S - 1, b.storey);
    pos[1] -= k * high * (1.3 * corner + 0.7 * (0.5 + 0.5 * Math.sin(x * 0.19 + z * 0.13 + y * 0.047 + 0.8)));
    pos[0] += k * high * (0.95 * Math.sin(y * 0.052 + 0.6) + 0.35 * Math.sin(y * 0.31 + 2));
    pos[2] += k * high * (0.85 * Math.sin(y * 0.047 + 2.1) + 0.3 * Math.sin(y * 0.27 + 4));
    return lean;
  }

  // ---------------- the cloth
  const meet = [], v = [0, 0, 0], pos = [0, 0, 0];
  for (let s = 0; s <= S; s++) for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) meet.push(s ? slabs[s - 1].filter((n) => Math.abs(list[n].pos[0] - X[i]) < 5 && Math.abs(list[n].pos[2] - Z[j]) < 5) : []);
  const rows = Math.floor(run.ticks / STEP) + 1, size = meet.length * 3, history = new Float32Array(rows * size);
  for (let k = 0, h = 0; k < rows; k++) {
    const p = run.pose(k * STEP);
    for (let n = 0; n < meet.length; n++, h += 3) {
      const s = Math.floor(n / NODES), x = X[(n >> 2) & 3], y = levels[s], z = Z[n & 3];
      if (!s) { history[h] = x; history[h + 1] = 0; history[h + 2] = z; continue; }
      for (const i of meet[n]) {
        const o = i * 7, b = list[i];
        pos[0] = p[o]; pos[1] = p[o + 1]; pos[2] = p[o + 2]; const l = flex(i, pos, k * STEP);
        turn(p, o, x - b.pos[0], y - b.pos[1], z - b.pos[2], v);
        const [vx, vy, vz] = v; v[0] += l[1] * vz - l[2] * vy; v[1] += l[2] * vx - l[0] * vz; v[2] += l[0] * vy - l[1] * vx;
        for (let a = 0; a < 3; a++) history[h + a] += (pos[a] + v[a]) / meet[n].length;
      }
    }
  }
  /** the crossings at a tick, into out (rgba for the card) */
  function lattice(tick, out) {
    const f = Math.min(rows - 1, Math.max(0, tick / STEP)), a = Math.min(rows - 1, Math.floor(f)), b = Math.min(rows - 1, a + 1), k = f - a;
    for (let n = 0, o = 0, h = a * size, g = b * size; n < meet.length; n++, o += 4, h += 3, g += 3) for (let c = 0; c < 3; c++) out[o + c] = history[h + c] + (history[g + c] - history[h + c]) * k;
  }
  /** where a point of the front is at a tick: out[0..2]; and how the cloth runs there: right [3..5] (per metre x), up [6..8], z [9..11] */
  function place(x, y, z, tick, out) {
    const f = Math.min(rows - 1, Math.max(0, Math.round(tick / STEP))) * size;
    let s = 0; while (s < S - 1 && y > levels[s + 1]) s++;
    const i = Math.max(0, Math.min(2, Math.floor((x - X[0]) / 8))), j = Math.max(0, Math.min(2, Math.floor((z - Z[0]) / 8))), tall = levels[s + 1] - levels[s], u = (x - X[i]) / 8, w = (y - levels[s]) / tall, q = (z - Z[j]) / 8;
    out.fill(0);
    for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) for (let c = 0; c < 2; c++) {
      const h = f + ((s + b) * NODES + (i + a) * 4 + j + c) * 3, A = a ? u : 1 - u, B = b ? w : 1 - w, C = c ? q : 1 - q;
      for (let n = 0; n < 3; n++) { const p = history[h + n]; out[n] += p * A * B * C; out[3 + n] += p * (a ? 1 : -1) / 8 * B * C; out[6 + n] += p * (b ? 1 : -1) / tall * A * C; out[9 + n] += p * (c ? 1 : -1) / 8 * A * B; }
    }
    return out;
  }

  // ---------------- the pile as it grows: a field of heights, every 20 ticks, from the floors that have come to rest or nearly
  const N = 56, CELL = 1.8, half = N * CELL / 2, EVERY = 20, frames = Math.floor(run.ticks / EVERY) + 2, field = new Float32Array(frames * N * N), tmp = new Float32Array(N * N);
  for (let k = 0; k < frames; k++) {
    const t = Math.min(run.ticks, k * EVERY), p = run.pose(t), p0 = run.pose(Math.max(0, t - 6)), f = field.subarray(k * N * N, (k + 1) * N * N);
    for (let s = 0; s < S; s++) for (const i of slabs[s]) {
      const o = i * 7, b = list[i];
      if (t < hit[i] + 8 || (p0[o + 1] - p[o + 1]) * 10 > 6 || p[o + 1] - end[o + 1] > 8) continue;
      for (let a = -3; a <= 3; a++) for (let c = -3; c <= 3; c++) {
        turn(p, o, a / 6 * b.size[0], 0, c / 6 * b.size[2], v);
        const gx = Math.floor((p[o] + v[0] + half) / CELL), gz = Math.floor((p[o + 2] + v[2] + half) / CELL);
        if (gx > 0 && gz > 0 && gx < N - 1 && gz < N - 1) f[gz * N + gx] = Math.max(f[gz * N + gx], Math.min(17, p[o + 1] + v[1]));
      }
    }
    for (let pass = 0; pass < 3; pass++) { // stones roll down: no steps in it, and a slope at its foot
      tmp.set(f);
      for (let z = 1; z < N - 1; z++) for (let x = 1; x < N - 1; x++) { const n = z * N + x; f[n] = tmp[n] * 0.4 + (tmp[n - 1] + tmp[n + 1] + tmp[n - N] + tmp[n + N]) * 0.15; }
    }
    for (let n = 0; n < f.length; n++) f[n] *= 1.4; // broken stuff takes more room than whole floors
  }
  function pile(x, z, tick) {
    const k = Math.min(frames - 1, Math.max(0, Math.floor(tick / EVERY))), gx = (x + half) / CELL - 0.5, gz = (z + half) / CELL - 0.5, i = Math.floor(gx), j = Math.floor(gz);
    if (i < 0 || j < 0 || i > N - 2 || j > N - 2) return 0;
    const u = gx - i, w = gz - j, o = k * N * N + j * N + i;
    return (field[o] * (1 - u) + field[o + 1] * u) * (1 - w) + (field[o + N] * (1 - u) + field[o + N + 1] * u) * w;
  }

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
  const plan = { hit, speed, below, flex, lattice, place, pile, jets, field, frames, N, CELL, EVERY, near, levels, S, ticks: run.ticks };
  known.set(run, plan);
  return plan;
}
