// A concrete frame house cut into its pieces, once, when it is built: floors into plates with torn edges, beams, columns and front strips into lengths,
// core walls into slabs, windows into frames and panes. Together the pieces fill the house exactly, so nobody sees when it is swapped for them.
//   recs     per piece: mid, body, type, floor, side of the front, group (pieces of one group fly as one), what holds it (pivot)
//   groups   material -> geometry; the attribute aBody is the number of the piece
import { atOnce } from '../../breath.js';
import * as THREE from 'three';
import { Floats, merge, seeded } from '../../geo.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), a = V(), b = V(), n = V(), color = new THREE.Color();
const BROKEN = 'broken', RUST = 'rust';

/** plain triangles per material */
function bag() {
  const all = new Map();
  return {
    all,
    /** corners in order against the clock, seen from outside; toward: a direction it has to look at */
    tri(m, id, A, B, C, tint, shade, toward = null) {
      let o = all.get(m); if (!o) all.set(m, (o = { p: new Floats(), n: new Floats(), u: new Floats(), c: new Floats(), b: new Floats() }));
      a.subVectors(B, A); b.subVectors(C, A); n.crossVectors(a, b); if (n.lengthSq() < 1e-12) return; n.normalize();
      const turn = toward && n.dot(toward) < 0; if (turn) n.negate();
      const flat = Math.abs(n.y) > 0.6, side = Math.abs(n.x) > Math.abs(n.z);
      for (const q of turn ? [A, C, B] : [A, B, C]) { const k = o.u.room(2); o.u.a[k] = flat || !side ? q.x : q.z; o.u.a[k + 1] = flat ? q.z : q.y; o.p.three(q.x, q.y, q.z); o.n.three(n.x, n.y, n.z); o.c.three(tint.r * shade, tint.g * shade, tint.b * shade); const j = o.b.room(1); o.b.a[j] = id; }
    },
  };
}
const WHITE = new THREE.Color(1, 1, 1);

/** H: the house (harbour.js). bodies: of the building. detail: 1 all, 0.35 a phone. rules: another material asks first (wreck/brick) */
export function* cuttingHouse(H, building, detail, rules = null) {
  const bodies = building.bodies, { levels } = building.grid, r = seeded(2207), out = bag(), recs = [], rest = new Map(), few = detail < 0.5, W = building.grid.x.at(-1), D = building.grid.z.at(-1), one = building.grid.height, shaped = !!building.shape;
  let part = null;
  const rec = (type, mid, more = {}) => { recs.push({ type, mid, body: part.bd, id: part.id, group: -1, ...more }); return recs.length - 1; };
  /** a bar that sticks out of a break: it lies hidden in the next piece until the two part */
  function rod(id, from, dir, len, m = RUST, R = 0.02) {
    const f = dir.clone().normalize(), x = V(0.31, 0.9, 0.2).cross(f).normalize().multiplyScalar(R), y = f.clone().cross(x), pts = [from.clone().addScaledVector(f, -0.12), from.clone().addScaledVector(f, len * 0.55), from.clone().addScaledVector(f, len).add(V(r(0.16, -0.16), r(0.05, -0.16), r(0.16, -0.16)).multiplyScalar(len))];
    for (let k = 0; k < 2; k++) for (let j = 0; j < 3; j++) {
      const c = (P, t) => P.clone().addScaledVector(x, Math.cos(t)).addScaledVector(y, Math.sin(t)), t0 = j * 2.094, t1 = t0 + 2.094, A = c(pts[k], t0), B = c(pts[k], t1), C = c(pts[k + 1], t1), E = c(pts[k + 1], t0), s = r(1, 0.7);
      out.tri(m, id, A, B, C, WHITE, s); out.tri(m, id, A, C, E, WHITE, s);
    }
  }
  /** a flat box broken into plates. thin: the axis of its thickness; nu x nv: into how many, some of them stay together.
   *  how (another material): step, its torn lines go in steps of this size (mortar joints); edge, colour of the broken faces; rod(id, at, dir, len), what sticks out */
  function plates(p, thin, nu, nv, type, m = p.m, bars = 1, how = null) {
    const [u, v] = [[2, 1], [0, 2], [0, 1]][thin], half = p.s.map((q) => q / 2), at = (x, y, w) => { const q = [0, 0, 0]; q[u] = p.c[u] + x; q[v] = p.c[v] + y; q[thin] = p.c[thin] + w; return V(...q); }, tint = color.set(p.t ?? 0xffffff).clone();
    const knot = Array.from({ length: nu + 1 }, (_, i) => Array.from({ length: nv + 1 }, (_, j) => [((i + (i && i < nu ? r(0.3, -0.3) : 0)) / nu * 2 - 1) * half[u], ((j + (j && j < nv ? r(0.3, -0.3) : 0)) / nv * 2 - 1) * half[v]]));
    const lines = new Map(), STEPS = few ? 2 : 4, line = (i, j, k, l) => { // the torn line between two knots, the same for both neighbours
      const key = `${i} ${j} ${k} ${l}`; let q = lines.get(key); if (q) return q;
      const A = knot[i][j], B = knot[k][l], outer = (i === k && (i === 0 || i === nu)) || (j === l && (j === 0 || j === nv)), len = Math.hypot(B[0] - A[0], B[1] - A[1]), n0 = [-(B[1] - A[1]) / len, (B[0] - A[0]) / len]; q = { outer, pts: [A] };
      if (how?.step && !outer) { let u0 = A[0], v0 = A[1]; const k = Math.max(1, Math.round(len / how.step / 1.6)); for (let s = 1; s <= k; s++) { const t = s / k, u1 = s < k ? A[0] + (B[0] - A[0]) * t + r(0.3, -0.3) * how.step : B[0], v1 = s < k ? A[1] + (B[1] - A[1]) * t + r(0.3, -0.3) * how.step : B[1]; q.pts.push(Math.abs(u1 - u0) > Math.abs(v1 - v0) ? [u0, v1] : [u1, v0]); if (s < k) q.pts.push([u1, v1]); u0 = u1; v0 = v1; } } // a staircase along the joints
      else for (let s = 1; s < (outer ? 1 : STEPS); s++) { const t = s / STEPS + r(0.06, -0.06), off = r(0.13, -0.13) * Math.min(2.4, len); q.pts.push([A[0] + (B[0] - A[0]) * t + n0[0] * off, A[1] + (B[1] - A[1]) * t + n0[1] * off]); }
      q.pts.push(B); lines.set(key, q); return q;
    };
    const cell = Array.from({ length: nu * nv }, (_, k) => k);
    for (let k = 0; k < cell.length; k++) if (r() < 0.3) { const i = k % nu, j = (k - i) / nu, m2 = r() < 0.5 && i + 1 < nu ? k + 1 : j + 1 < nv ? k + nu : -1; if (m2 >= 0 && cell[k] === k && cell[m2] === m2 && !cell.includes(k, k + 1)) cell[m2] = k; }
    const made = [];
    for (let k = 0; k < cell.length; k++) {
      if (cell[k] !== k) continue;
      const own = cell.map((c, q) => (c === k ? q : -1)).filter((q) => q >= 0), ring = [], sides = [];
      for (const q of own) { // the outline of one cell or of two
        const i = q % nu, j = (q - i) / nu;
        for (const [e, back, nb] of [[[i, j, i + 1, j], false, j ? q - nu : -1], [[i + 1, j, i + 1, j + 1], false, i + 1 < nu ? q + 1 : -1], [[i, j + 1, i + 1, j + 1], true, j + 1 < nv ? q + nu : -1], [[i, j, i, j + 1], true, i ? q - 1 : -1]]) if (!(nb >= 0 && cell[nb] === k)) { const l = line(...e); sides.push({ outer: l.outer, pts: back ? [...l.pts].reverse() : l.pts }); }
      }
      let cur = sides.shift(); const order = [cur], close = (A, B) => Math.abs(A[0] - B[0]) + Math.abs(A[1] - B[1]) < 1e-6;
      while (sides.length) { const n1 = sides.findIndex((o) => close(o.pts[0], cur.pts.at(-1))); if (n1 < 0) break; cur = sides.splice(n1, 1)[0]; order.push(cur); }
      for (const o of order) for (let s = 0; s + 1 < o.pts.length; s++) ring.push({ A: o.pts[s], B: o.pts[s + 1], outer: o.outer });
      const mu = ring.reduce((s, o) => s + o.A[0], 0) / ring.length, mv = ring.reduce((s, o) => s + o.A[1], 0) / ring.length, mid = at(mu, mv, 0), id = rec(type, [mid.x, mid.y, mid.z], { size: Math.sqrt(p.s[u] * p.s[v] / cell.length * own.length), thin, across: [mu, mv], half: [half[u], half[v]], thick: p.s[thin] });
      const up = V(); up.setComponent(thin, 1); const dn = up.clone().negate(), h = half[thin], T = at(mu, mv, h), L = at(mu, mv, -h);
      for (const { A, B, outer } of ring) {
        const a1 = at(...A, h), b1 = at(...B, h), a0 = at(...A, -h), b0 = at(...B, -h), away = V().addVectors(a1, b1).multiplyScalar(0.5).sub(T), e = outer ? 1 : r(0.86, 0.6), mm = outer ? m : BROKEN, tt = outer ? tint : how?.edge ?? WHITE;
        out.tri(m, id, T, a1, b1, tint, 1, up); out.tri(m, id, L, a0, b0, tint, 0.97, dn);
        out.tri(mm, id, a1, b1, b0, tt, e, away); out.tri(mm, id, a1, b0, a0, tt, e * 0.95, away);
        if (!outer && bars && r() < (few ? 0.2 : 0.5) * bars) (how?.rod ?? rod)(id, V().addVectors(a1, b0).multiplyScalar(0.5), away.setComponent(thin, 0), r(0.95, 0.35));
      }
      made.push(id);
    }
    return made;
  }
  /** a long box broken across. lengths: where; tilt: how slanting the breaks are; bars at each break */
  function lengths(p, long, cuts, type, tilt, bars, more = {}) {
    const [u, v] = [[1, 2], [0, 2], [0, 1]][long], half = p.s.map((q) => q / 2), tint = color.set(p.t ?? 0xffffff).clone(), made = [];
    const at = (x, y, l) => { const q = [0, 0, 0]; q[u] = p.c[u] + x; q[v] = p.c[v] + y; q[long] = p.c[long] + l; return V(...q); }, ringUV = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]].filter((_, k) => !few || k % 2 === 0);
    const stops = [-1, ...cuts, 1], rings = stops.map((c, k) => { const free = k && k < stops.length - 1, su = free ? r(tilt, -tilt) : 0, sv = free ? r(tilt, -tilt) : 0, k1 = free ? 0.16 * Math.min(1, half[u] + half[v]) : 0; return { free, mid: at(0, 0, c * half[long] + (free ? r(k1, -k1) : 0)), pts: ringUV.map(([x, y]) => at(x * half[u], y * half[v], c * half[long] + x * su * half[u] + y * sv * half[v] + r(k1, -k1))) }; });
    for (let k = 0; k + 1 < rings.length; k++) {
      const A = rings[k], B = rings[k + 1], mid = at(0, 0, (stops[k] + stops[k + 1]) / 2 * half[long]), id = rec(type, [mid.x, mid.y, mid.z], { size: (stops[k + 1] - stops[k]) * half[long], long, piece: k, of: rings.length - 1, thick: Math.min(p.s[u], p.s[v]), ...more }), N = ringUV.length;
      for (let j = 0; j < N; j++) { const i = (j + 1) % N, away = V().addVectors(A.pts[j], A.pts[i]).multiplyScalar(0.5).sub(A.mid).setComponent(long, 0); out.tri(p.m, id, A.pts[j], A.pts[i], B.pts[i], tint, 1, away); out.tri(p.m, id, A.pts[j], B.pts[i], B.pts[j], tint, 1, away); }
      for (const [R, s] of [[A, -1], [B, 1]]) {
        const dirL = V().setComponent(long, s); for (let j = 0; j < N; j++) out.tri(R.free ? BROKEN : p.m, id, R.mid, R.pts[j], R.pts[(j + 1) % N], R.free ? WHITE : tint, R.free ? r(0.85, 0.6) : 1, dirL);
        if (R.free) for (let j = 0; j < bars; j++) { const t = (j + 0.5) / bars * 6.283; rod(id, R.mid.clone().add(at(Math.cos(t) * half[u] * 0.66, Math.sin(t) * half[v] * 0.66, 0)).sub(at(0, 0, 0)), dirL, r(1.15, 0.5)); }
      }
      made.push(id);
    }
    return made;
  }
  const loose = (type, mid, more, as) => { const id = rec(type, mid, { own: part.m === 'alu', ...more }); if (!part.live) (rest.get(part.m) ?? rest.set(part.m, []).get(part.m)).push({ ...part, ...as, bd: id, skin: 0, glass: 0 }); return id; };
  const some = (lo, hi) => { const cuts = []; for (let x = -1 + r(hi, lo); x < 1 - lo * 0.7; x += r(hi, lo)) cuts.push(x); return cuts; }; // lengths as shares of half the whole

  const fronts = new Map(); // body, side, real floor -> pieces of the front there
  for (const p of H.parts) {
    if (p.bd < 0 || p.bd >= bodies.length || p.k === 'raw') continue;
    yield;
    part = p;
    const o = bodies[p.bd], c = p.k === 'cyl' ? p.a.map((q, k) => (q + p.b[k]) / 2) : p.c, s = p.s ?? [0.3, 0.3, 0.3], thin = s.indexOf(Math.min(...s)), long = s.indexOf(Math.max(...s)), sub = Math.max(0, Math.min((o.floors ?? 1) - 1, Math.floor((c[1] - levels[o.storey] - 0.25) / one)));
    const u = shaped && o.kind === 'slab' ? [0, 2].map((k) => (c[k] - o.pos[k]) / (o.size[k] / 2 + 0.05)) : null, far = u && (Math.abs(u[0]) > Math.abs(u[1]) ? 0 : 1); // outside its own bay: the front of a building whose storeys differ
    const edge = u ? (Math.abs(u[far]) > 1 ? (far ? [0, Math.sign(u[1])] : [Math.sign(u[0]), 0]) : null) : o.kind === 'slab' && (Math.abs(c[0]) > W - 0.05 || Math.abs(c[2]) > D - 0.05) ? (Math.abs(c[0]) / W > Math.abs(c[2]) / D ? [Math.sign(c[0]), 0] : [0, Math.sign(c[2])]) : null;
    const face = (id, side = edge, row = sub) => { if (!side) return; const list = Array.isArray(id) ? id : [id], key = `${p.bd} ${side} ${row}`; for (const i of list) { recs[i].out = side; (fronts.get(key) ?? fronts.set(key, []).get(key)).push(i); } };
    if (p.glass) { face(loose('pane', c, { s })); continue; }
    if (rules?.(p, o, { c, s, thin, long, sub, plates, lengths, loose, edge, face, rod, r, few, W, D, levels })) continue;
    if (o.kind === 'column') { lengths(p, 1, [r(-0.42, -0.62), r(0.12, -0.12), r(0.62, 0.42)], 'column', 0.5, few ? 3 : 7); continue; }
    if (p.st === 'core' || (o.kind === 'core' && p.k === 'box' && Math.min(...s) < 0.5 && s[1] > 2.5 && !p.roof)) { plates(p, thin, s[2 - thin] > 3 ? 2 : 1, s[1] > 4 ? 3 : 2, 'core', p.m, 0.8); continue; }
    if (p.k === 'box' && s[thin] < 0.5 && s[long] > 4 && s[0] > 2 && s[2] > 2 && !p.skin) { if (p.m === 'officeFloor') { plates(p, 1, 2, 2, 'cover', p.m, 0); continue; } plates(p, 1, few ? 2 : 2 + (r() < 0.6), few ? 2 : 2 + (r() < 0.6), p.roof ? 'roof' : 'slab'); continue; }
    if (p.k === 'box' && (s[0] > 6 && s[2] > 6 || p.roof && building.id !== 'brick-house' && s[0] > 2.5 && s[2] > 1.9 && s[1] > 1.4)) { // the house on the roof: four walls and a lid, and not a solid block
      for (const [ax, sg] of [[0, 1], [0, -1], [2, 1], [2, -1], [1, 1]]) { if (s[1] < 1 && ax !== 1) continue; const q = { ...p, c: [...c], s: [...s] }; if (s[1] > 1) { q.c[ax] += sg * (s[ax] / 2 - 0.12); q.s[ax] = 0.24; } plates(q, ax, 3, ax === 1 ? 3 : 2, 'roof', p.m, 0.4); }
      continue;
    }
    if (p.k === 'box' && s[long] > 2.2 && long !== 1 && s[1] > 0.12 && (p.m === 'panel' || p.st === 'beam' || p.roof)) { const ids = lengths(p, long, some(0.34, 1.1), p.roof ? 'rail' : p.st === 'slab' ? 'band' : 'beam', 0.3, p.roof || few ? 1 : 3); if (p.st === 'slab') face(ids); continue; }
    if (p.m === 'alu' && !p.roof) { face(loose('frame', c)); continue; }
    if (p.d || (few && !p.roof)) continue; // small stuff on the desks
    loose(p.roof ? 'top' : 'thing', c);
  }

  // the front of a bay comes off whole, in halves, or in bits; its window frames always go in units
  for (const [key, ids] of fronts) {
    const how = rules?.group ? rules.group(r()) : r(), u = (i) => (recs[i].out[0] ? recs[i].mid[2] : recs[i].mid[0]), mean = ids.reduce((s, i) => s + u(i), 0) / ids.length, sets = new Map();
    for (const i of ids) { const o = recs[i]; if (o.type === 'pane') continue; const half = u(i) < mean ? 0 : 1, k = how < 0.35 ? 'all' : how < 0.75 ? half : o.type === 'frame' ? `f${half}` : `${i}`; (sets.get(k) ?? sets.set(k, []).get(k)).push(i); }
    for (const set of sets.values()) { const g = set[0], mid = [0, 1, 2].map((n1) => set.reduce((s, i) => s + recs[i].mid[n1], 0) / set.length); for (const i of set) { recs[i].group = g; recs[i].gmid = mid; recs[i].strip = how < 0.75; } }
    recs[ids[0]].key = key;
  }
  const groups = new Map();
  for (const [m, o] of out.all) {
    const g = new THREE.BufferGeometry(); for (const [name, arr, w] of [['position', o.p, 3], ['normal', o.n, 3], ['uv', o.u, 2], ['color', o.c, 3], ['aBody', o.b, 1]]) g.setAttribute(name, arr.attribute(w));
    groups.set(m, [g]);
  }
  for (const [m, parts] of rest) { yield; (groups.get(m) ?? groups.set(m, []).get(m)).push(merge(parts, undefined, few)); }
  return { recs, groups };
}
/** the same in one go */
export const cutHouse = (...a) => atOnce(cuttingHouse(...a));
