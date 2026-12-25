// The moving fire and smoke of the blasts: a small gas simulation (fuel, heat, soot, swirl) in a box, seen from the side,
// written as 64 pictures per kind. Look only: made-up numbers in box lengths and seconds, nothing of a real explosive.
//   node tools/turn.mjs node tools/look-blast-sim.mjs ball|torn|jet [grid=128] [seed=1]      -> out/blast/sim/<kind>.bin
//   node tools/look-blast-pack.mjs                                                      -> assets/blast_*.webp
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

process.chdir(fileURLToPath(new URL('..', import.meta.url)));
const kind = process.argv[2] ?? 'ball', N = Number(process.argv[3] ?? 128), SEED = Number(process.argv[4] ?? 1);
export const FRAMES = 64, PX = 256;
/** when each picture is taken: close together at the start */
const timeOf = (f) => 1.8 * (f / (FRAMES - 1)) ** 1.6;
const nx = N, ny = N, nz = Math.round((N * 0.8) / 4) * 4, sz = nx * ny * nz, dY = nx, dZ = nx * ny;
const jet = kind === 'jet', torn = kind === 'torn';

let s = SEED * 7919;
const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
const lat = Float32Array.from({ length: 32768 }, rnd);
const L = (x, y, z) => lat[(x & 31) + ((y & 31) << 5) + ((z & 31) << 10)];
function noise(x, y, z) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  let a = x - ix, b = y - iy, c = z - iz;
  a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); c = c * c * (3 - 2 * c);
  const m = (p, q, t) => p + (q - p) * t;
  return m(m(m(L(ix, iy, iz), L(ix + 1, iy, iz), a), m(L(ix, iy + 1, iz), L(ix + 1, iy + 1, iz), a), b),
    m(m(L(ix, iy, iz + 1), L(ix + 1, iy, iz + 1), a), m(L(ix, iy + 1, iz + 1), L(ix + 1, iy + 1, iz + 1), a), b), c) * 2 - 1;
}
const fbm = (x, y, z) => noise(x, y, z) * 0.55 + noise(x * 2.1 + 9, y * 2.1 + 3, z * 2.1 + 5) * 0.3 + noise(x * 4.3 + 1, y * 4.3 + 7, z * 4.3 + 11) * 0.17;

const f32 = () => new Float32Array(sz);
let u = f32(), v = f32(), w = f32(), T = f32(), S = f32(), F = f32();
let t1 = f32(), t2 = f32();
const div = f32(), p = f32(), wx = f32(), wy = f32(), wz = f32(), wm = f32();

function trilin(A, x, y, z) {
  x = x < 0 ? 0 : x > nx - 1.001 ? nx - 1.001 : x; y = y < 0 ? 0 : y > ny - 1.001 ? ny - 1.001 : y; z = z < 0 ? 0 : z > nz - 1.001 ? nz - 1.001 : z;
  const i = x | 0, j = y | 0, k = z | 0, a = x - i, b = y - j, c = z - k, o = i + j * dY + k * dZ;
  const e = A[o] + (A[o + 1] - A[o]) * a, f = A[o + dY] + (A[o + dY + 1] - A[o + dY]) * a;
  const g = A[o + dZ] + (A[o + dZ + 1] - A[o + dZ]) * a, h = A[o + dZ + dY] + (A[o + dZ + dY + 1] - A[o + dZ + dY]) * a;
  const l = e + (f - e) * b, m = g + (h - g) * b;
  return l + (m - l) * c;
}
/** carry a field along the flow, sharp (there and back again, kept between its neighbours) */
function carry(A, dt, out) {
  const back = t1;
  for (let k = 0, o = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++, o++) back[o] = trilin(A, i - u[o] * dt, j - v[o] * dt, k - w[o] * dt);
  for (let k = 0, o = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++, o++) {
    if (i < 2 || j < 2 || k < 2 || i > nx - 3 || j > ny - 3 || k > nz - 3) { out[o] = back[o]; continue; }
    const again = trilin(back, i + u[o] * dt, j + v[o] * dt, k + w[o] * dt);
    let val = back[o] + 0.5 * (A[o] - again);
    let x = i - u[o] * dt, y = j - v[o] * dt, z = k - w[o] * dt;
    x = Math.max(0, Math.min(nx - 2, x | 0)); y = Math.max(0, Math.min(ny - 2, y | 0)); z = Math.max(0, Math.min(nz - 2, z | 0));
    const q = x + y * dY + z * dZ;
    const a = A[q], b = A[q + 1], c = A[q + dY], d = A[q + dY + 1], e = A[q + dZ], f = A[q + dZ + 1], g = A[q + dZ + dY], h = A[q + dZ + dY + 1];
    const lo = Math.min(a, b, c, d, e, f, g, h), hi = Math.max(a, b, c, d, e, f, g, h);
    out[o] = val < lo ? lo : val > hi ? hi : val;
  }
  return out;
}

// pressure: solved coarse first, then finer (open box; the wall of the jet lets nothing through)
function relax(P, R, X, Y, Z, loops, om) {
  const y1 = X, z1 = X * Y;
  for (let l = 0; l < loops * 2; l++) for (let k = 1; k < Z - 1; k++) for (let j = 1; j < Y - 1; j++) {
    let o = 1 + ((j + k + l) & 1) + j * y1 + k * z1;
    const end = X - 1 + j * y1 + k * z1;
    for (; o < end; o += 2) {
      const left = jet && o - (j * y1 + k * z1) === 1 ? P[o] : P[o - 1];
      P[o] += om * ((left + P[o + 1] + P[o - y1] + P[o + y1] + P[o - z1] + P[o + z1] - R[o]) / 6 - P[o]);
    }
  }
}
const coarse = [];
for (let f = 4; f > 1; f >>= 1) { const X = nx / f, Y = ny / f, Z = nz / f; coarse.push({ f, X, Y, Z, P: new Float32Array(X * Y * Z), R: new Float32Array(X * Y * Z) }); }
function project(source) {
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1, o = 1 + j * dY + k * dZ; i < nx - 1; i++, o++) {
    div[o] = 0.5 * (u[o + 1] - u[o - 1] + v[o + dY] - v[o - dY] + w[o + dZ] - w[o - dZ]) - source[o];
  }
  let prev = null;
  for (const c of coarse) {
    const { f, X, Y, Z, P, R } = c;
    for (let k = 0, o = 0; k < Z; k++) for (let j = 0; j < Y; j++) for (let i = 0; i < X; i++, o++) {
      let sum = 0;
      for (let a = 0; a < f; a++) for (let b = 0; b < f; b++) for (let d = 0; d < f; d++) sum += div[i * f + d + (j * f + b) * dY + (k * f + a) * dZ];
      R[o] = (sum / (f * f * f)) * f * f;
      if (prev) P[o] = prev.P[(i >> 1) + (j >> 1) * prev.X + (k >> 1) * prev.X * prev.Y];
    }
    relax(P, R, X, Y, Z, prev ? 14 : 40, prev ? 1.5 : 1.7);
    prev = c;
  }
  const c = prev;
  for (let k = 1, X = c.X, XY = c.X * c.Y; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1, o = 1 + j * dY + k * dZ; i < nx - 1; i++, o++) p[o] = c.P[(i >> 1) + (j >> 1) * X + (k >> 1) * XY];
  relax(p, div, nx, ny, nz, 12, 1.4);
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1, o = 1 + j * dY + k * dZ; i < nx - 1; i++, o++) {
    u[o] -= 0.5 * (p[o + 1] - (jet && i === 1 ? p[o] : p[o - 1])); v[o] -= 0.5 * (p[o + dY] - p[o - dY]); w[o] -= 0.5 * (p[o + dZ] - p[o - dZ]);
  }
}

// ---------------- the start
const cx = jet ? 0 : nx / 2, cy = ny * (jet ? 0.36 : 0.42), cz = nz / 2;
if (!jet) {
  const balls = [[0, 0, 0, 0.08]];
  for (let k = 0; k < 13; k++) { const a = k * 2.4 + rnd(), e = ((k + 0.5) / 13) * 2 - 1, q = Math.sqrt(1 - e * e), d = 0.05 + rnd() * 0.075; balls.push([Math.cos(a) * q * d, e * d * 0.8, Math.sin(a) * q * d, 0.022 + rnd() * 0.034]); }
  // a torn burst: a few uneven tongues instead of one round body
  if (torn) { balls.length = 0; for (const [x, y, r] of [[-0.03, -0.02, 0.055], [0.06, 0.03, 0.05], [0.13, 0.0, 0.034], [-0.11, 0.04, 0.036], [-0.02, 0.1, 0.03], [0.19, 0.05, 0.02], [-0.18, -0.01, 0.022]]) balls.push([x, y, rnd() * 0.08 - 0.04, r]); }
  for (let k = 0, o = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++, o++) {
    const x = (i - cx) / N, y = (j - cy) / N, z = (k - cz) / N;
    let m = -1;
    for (const b of balls) m = Math.max(m, 1 - Math.hypot(x - b[0], y - b[1], z - b[2]) / b[3]);
    m += fbm(x * 26 + 40, y * 26 + 40, z * 26 + 40) * 0.95;
    if (m > 0) { F[o] = Math.min(1, m * 3) * (0.75 + 0.6 * fbm(x * 40, y * 40, z * 40)); T[o] = 1; }
  }
}
const src = f32(), rough = f32();
for (let k = 0, o = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++, o++) rough[o] = fbm((i / N) * 34, (j / N) * 34, (k / N) * 34);

function step(dt, time) {
  // burning: gas spreads, heats, leaves soot
  const burn = jet ? 16 : 26, grow = jet ? 2.6 : 27;
  for (let o = 0; o < sz; o++) {
    const f = F[o];
    let q = 0;
    if (f > 0.0004) {
      const b = f * Math.min(0.6, burn * dt);
      F[o] = f - b; q = (b / dt) * grow;
      T[o] = Math.min(2.2, T[o] + b * 9);
      S[o] = Math.min(1.6, S[o] + b * 5);
    }
    // the mixture thins as it spreads
    if (q > 0) { const thin = 1 / (1 + q * dt); F[o] *= thin; S[o] = Math.max(S[o] * thin, Math.min(S[o], 0.5 + 0.38 * (rough[o] ?? 0))); }
    src[o] = q;
    const t = T[o];
    if (t > 0) T[o] = Math.max(0, t - dt * (0.55 * t + 0.95 * t * t * t) * (1 + 1.7 * Math.max(0, 1 - S[o] * 2)));
    S[o] *= 1 - dt * (time > 0.7 ? 0.42 : 0.05);
  }
  if (jet) {
    const on = Math.exp(-((time / 0.13) ** 2)), smoke = Math.exp(-time / 0.32);
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) {
      const y = (j - cy) / N, z = (k - cz) / N, m = Math.max(Math.abs(y) / 0.062, Math.abs(z) / 0.085) + 0.35 * noise(y * 30 + 9, z * 30, time * 26);
      if (m > 1) continue;
      const g = 0.7 + 0.6 * noise(y * 22, z * 22 + 5, time * 34);
      for (let i = 0; i < 5; i++) {
        const o = i + j * dY + k * dZ;
        u[o] = N * (7.2 * on * g + 0.4 * smoke); v[o] += N * 2 * on * noise(y * 45, z * 45, time * 60 + 9); w[o] += N * 2 * on * noise(y * 45 + 7, z * 45, time * 60 + 30);
        T[o] = Math.max(T[o], 1.9 * on ** 0.5); F[o] = Math.max(F[o], 0.85 * on * g); S[o] = Math.max(S[o], 0.95 * smoke * (0.6 + 0.4 * g));
      }
    }
  }
  // swirl, buoyancy, breath
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1, o = 1 + j * dY + k * dZ; i < nx - 1; i++, o++) {
    const a = 0.5 * (w[o + dY] - w[o - dY] - v[o + dZ] + v[o - dZ]), b = 0.5 * (u[o + dZ] - u[o - dZ] - w[o + 1] + w[o - 1]), c = 0.5 * (v[o + 1] - v[o - 1] - u[o + dY] + u[o - dY]);
    wx[o] = a; wy[o] = b; wz[o] = c; wm[o] = Math.sqrt(a * a + b * b + c * c);
  }
  const eps = jet ? 0.7 : 0.6, kick = (jet ? 620 : 300) * Math.exp(-time / 0.1) + (time < 0.06 ? 500 : 0) + 6, calm = Math.exp(-dt * (time < 0.12 ? 0.4 : 1.7));
  for (let k = 2; k < nz - 2; k++) for (let j = 2; j < ny - 2; j++) for (let i = 2, o = 2 + j * dY + k * dZ; i < nx - 2; i++, o++) {
    const heat = T[o], soot = S[o];
    if (wm[o] > 0.5) {
      let gx = wm[o + 1] - wm[o - 1], gy = wm[o + dY] - wm[o - dY], gz = wm[o + dZ] - wm[o - dZ];
      const l = Math.sqrt(gx * gx + gy * gy + gz * gz) + 1e-3;
      gx /= l; gy /= l; gz /= l;
      const e = eps * dt * Math.min(26, 6 + N * 0.12);
      u[o] += e * (gy * wz[o] - gz * wy[o]); v[o] += e * (gz * wx[o] - gx * wz[o]); w[o] += e * (gx * wy[o] - gy * wx[o]);
    }
    if (heat > 0.02 || soot > 0.02) {
      v[o] += dt * N * ((jet ? 0.75 : 1.35) * Math.min(1.2, heat) - 0.12 * soot);
      const q = kick * dt * N * 0.055 * Math.min(1, heat * 1.6 + soot * 0.4), x = i / N, y = j / N, z = k / N, m = time * 3, g = 24;
      u[o] += q * fbm(x * g + m, y * g, z * g + 60); v[o] += q * fbm(x * g + 50, y * g + m, z * g); w[o] += q * fbm(x * g, y * g + 80, z * g + m);
    }
    u[o] *= calm; v[o] *= calm; w[o] *= calm;
  }
  // the grid must not ring: a touch of smoothing
  for (const A of [u, v, w]) { t2.set(A); for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1, o = 1 + j * dY + k * dZ; i < nx - 1; i++, o++) A[o] = t2[o] * 0.88 + 0.02 * (t2[o - 1] + t2[o + 1] + t2[o - dY] + t2[o + dY] + t2[o - dZ] + t2[o + dZ]); }
  project(src);
  const nu = carry(u, dt, t2); t2 = f32Pool(); const nv = carry(v, dt, t2); t2 = f32Pool(); const nw = carry(w, dt, t2); t2 = f32Pool();
  const nT = carry(T, dt, t2); t2 = f32Pool(); const nS = carry(S, dt, t2); t2 = f32Pool(); const nF = carry(F, dt, t2);
  pool.push(u, v, w, T, S, F);
  u = nu; v = nv; w = nw; T = nT; S = nS; F = nF; t2 = pool.pop();
}
const pool = [f32(), f32(), f32(), f32(), f32(), f32()];
const f32Pool = () => pool.pop();

// ---------------- the picture: light from right, left, above and the eye, soot, fire, and where it moves
const lit = [f32(), f32(), f32(), f32()];
const CH = 8;
function shade() {
  // light goes straight in and also seeps round corners
  const K = 26 / N, soft = 0.28;
  const sweep = (out, n, a, b, stride, sa, sb, from) => {
    for (let j = 0; j < b; j++) for (let i = 0; i < a; i++) {
      let o = i * sa + j * sb + (from ? (n - 1) * stride : 0), depth = 0;
      const st = from ? -stride : stride;
      for (let k = 0; k < n; k++, o += st) {
        depth += S[o] * K * 0.5;
        out[o] = 0.66 * Math.exp(-depth * 2.1) + 0.34 * Math.exp(-depth * soft);
        depth += S[o] * K * 0.5;
      }
    }
  };
  sweep(lit[0], nx, ny, nz, 1, dY, dZ, true);  // from the right
  sweep(lit[1], nx, ny, nz, 1, dY, dZ, false); // from the left
  sweep(lit[2], ny, nx, nz, dY, 1, dZ, true);  // from above
  sweep(lit[3], nz, nx, ny, dZ, 1, dY, true);  // from the eye
}
function picture(span) {
  shade();
  const out = new Float32Array(PX * PX * CH), K = 58 / N, q = 0.75;
  for (let py = 0; py < PX; py++) for (let px = 0; px < PX; px++) {
    const x = ((px + 0.5) / PX) * nx - 0.5, y = (1 - (py + 0.5) / PX) * ny - 0.5;
    const ex = Math.min(1, Math.min(jet ? 9 : px, PX - 1 - px, py, PX - 1 - py) / 14), edge = ex * ex * (3 - 2 * ex);
    let tr = 1, r = 0, l = 0, t = 0, f = 0, heat = 0, mx = 0, my = 0, mass = 0;
    if (edge > 0) for (let z = nz - 1.5; z > 0; z -= q) {
      const s0 = trilin(S, x, y, z), th = trilin(T, x, y, z);
      // soot edges are crisp and ragged, not a haze
      let d = s0 > 0.03 ? (s0 - 0.03) * 1.15 : 0;
      if (d <= 0 && th < 0.1) continue;
      const a = 1 - Math.exp(-d * K * q * edge), c = tr * a;
      const glow = th > 0.12 ? (th - 0.12) ** 3 * (0.25 + Math.min(1, s0 * 2)) : 0;
      heat += tr * glow * K * q * edge * 0.75;
      r += c * trilin(lit[0], x, y, z); l += c * trilin(lit[1], x, y, z); t += c * trilin(lit[2], x, y, z); f += c * trilin(lit[3], x, y, z);
      const m = c + tr * glow * 0.05;
      mx += m * trilin(u, x, y, z); my += m * trilin(v, x, y, z); mass += m;
      tr *= 1 - a;
      if (tr < 0.01) break;
    }
    const o = (px + py * PX) * CH, al = 1 - tr, n = al > 1e-4 ? 1 / al : 0;
    out[o] = r * n; out[o + 1] = l * n; out[o + 2] = t * n; out[o + 3] = f * n; out[o + 4] = al; out[o + 5] = heat;
    out[o + 6] = mass > 1e-5 ? ((mx / mass) * span) / N : 0; out[o + 7] = mass > 1e-5 ? ((my / mass) * span) / N : 0;
  }
  return out;
}

const all = new Float32Array(FRAMES * PX * PX * CH);
let now = 0, steps = 0;
const t0 = Date.now();
for (let f = 0; f < FRAMES; f++) {
  const goal = Math.max(0.0025, timeOf(f));
  while (now < goal - 1e-6) {
    let top = N * 0.5;
    for (let o = 0; o < sz; o += 3) { const a = Math.abs(u[o]) + Math.abs(v[o]) * 0.7 + Math.abs(w[o]) * 0.7; if (a > top) top = a; }
    const dt = Math.min(goal - now, 3 / top, 0.02, now < 0.02 ? 0.0025 : 1);
    step(dt, now); now += dt; steps++;
  }
  all.set(picture(f < FRAMES - 1 ? timeOf(f + 1) - timeOf(f) : 0.04), f * PX * PX * CH);
  if (f % 8 === 0) console.log(kind, 'picture', f, 'time', now.toFixed(3), 'steps', steps, `${((Date.now() - t0) / 1000).toFixed(0)} s`);
}
mkdirSync('out/blast/sim', { recursive: true });
writeFileSync(`out/blast/sim/${kind}.bin`, Buffer.from(all.buffer));
console.log(kind, 'done', ((Date.now() - t0) / 1000).toFixed(0), 's');
