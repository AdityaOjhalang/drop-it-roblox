// Round buildings: a table with `ring` becomes members and pieces in the form of building.js. Plain arithmetic.
// A crossing (node) is an axis around the ring times a ring (0 inside, 1 outside): n = axis * 2 + ring.
// In the hole in the middle the ramp winds up: one turn per storey, four quarters per turn, each with a bridge to the floor above.
import { floorName } from './building.js';
import { createLoad } from './load.js';
const { abs, cos, max, min, round, sin, PI } = Math, r4 = (v) => round(v * 1e4) / 1e4;

/** A piece with any convex shape: points in the world, y up. size is the box around it */
function hull(points) {
  const lo = [0, 1, 2].map((k) => min(...points.map((p) => p[k]))), hi = [0, 1, 2].map((k) => max(...points.map((p) => p[k])));
  const pos = lo.map((v, k) => r4((v + hi[k]) / 2)), size = lo.map((v, k) => r4(hi[k] - v));
  return { pos, size, parts: [{ pos: [0, 0, 0], size, hull: points.flatMap((p) => p.map((v, k) => r4(v - pos[k]))) }] };
}

export function expandRing(table) {
  const { letters: L, storeys: S, height: H, plate: P, inner, outer, edge } = table.ring, { column, ramp } = table, A = L.length, R = outer + edge, radii = [inner, outer];
  const at = (a, r, y = 0) => [r4(cos(a * 2 * PI / A) * r), y, r4(sin(a * 2 * PI / A) * r)], node = (a, r) => (a % A) * 2 + r;
  const members = [], bodies = [], names = Array.from({ length: S }, (_, s) => floorName(s));
  const add = (b) => bodies.push({ material: 'concrete', rebar: true, facade: [], beams: [], rooms: [], member: null, ...b }) - 1;
  for (let s = 0; s < S; s++) {
    for (let a = 0; a < A; a++) for (const r of [0, 1]) {
      const short = `${L[a]}${r + 1}`, id = `${short}-${s}`, pos = at(a, radii[r], s * H + (H - P) / 2), size = [column.size, H - P, column.size], nodes = [node(a, r)];
      members.push({ id, kind: 'column', name: `${short}, ${names[s]}`, short, storey: s, axis: a, ring: r, nodes, strength: 1, prep: ['weaken'], charges: 1, pos,
        body: add({ id, member: id, kind: 'column', storey: s, axis: a, pos, size, parts: [{ pos: [0, 0, 0], size }], mass: column.mass, nodes, holds: true }) });
    }
    for (let q = 0; q < 4; q++) {
      const id = `R${q + 1}-${s}`, short = `Ramp quarter ${q + 1}`, pts = [], { r0, r1, thick } = ramp;
      for (const k of [0, 1, 2]) for (const r of [r0, r1]) for (const d of [0, -thick]) pts.push(at(q * 2 + k * 0.98 + 0.02, r, s * H + (q + k / 2) * H / 4 + d + (s ? 0 : thick * (1 - q / 4))));
      const h = hull(pts), nodes = [node(q * 2, 0), node(q * 2 + 1, 0)];
      members.push({ id, kind: 'ramp', name: `${short}, ${names[s]}`, short, storey: s, axis: q * 2, quarter: q, nodes, strength: 1, prep: ['remove'], charges: ramp.charges, pos: h.pos,
        body: add({ id, member: id, kind: 'ramp', storey: s, axis: q * 2, quarter: q, ...h, mass: ramp.mass, nodes }) });
    }
    for (let a = 0; a < A; a++) {
      const y = (s + 1) * H, g = 0.004, pts = [a + g, a + 1 - g].flatMap((k) => [inner - edge, R].flatMap((r) => [at(k, r, y), at(k, r, y - P)])), area = sin(2 * PI / A) / 2 * (R ** 2 - (inner - edge) ** 2);
      add({ id: `F${s + 1}-${L[a]}`, kind: 'slab', storey: s, axis: a, ...hull(pts), mass: round(area * table.floorMass), floors: 1, nodes: [node(a, 0), node(a, 1), node(a + 1, 0), node(a + 1, 1)] });
    }
  }
  const { id, name, neighbours, zones, goals, prices, vault, feel, sides, ties } = table;
  const near = (n, m) => { const d = abs((n >> 1) - (m >> 1)), a = min(d, A - d), r = (n & 1) - (m & 1); return a * a + r * r; }; // squared distance in bays, around the ring
  const building = {
    id, name, members, bodies, rooms: [], neighbours, zones, goals, prices, vault, sides, ties, index: new Map(members.map((m, i) => [m.id, i])),
    grid: { x: [-R, R], z: [-R, R], letters: [...L], numbers: ['1', '2'], storeys: S, floors: S, height: H, plate: P, levels: Array.from({ length: S + 1 }, (_, s) => s * H), names }, // x and z: only the outline
    ring: { axes: A, radii, inside: inner - edge, radius: R, nodes: A * 2, bay: [8, 8], near, nodeAt: (n) => at(n >> 1, radii[n & 1]) },
    spiral: { ...ramp, feel, joint: (q, s) => at(q * 2, (ramp.r0 + ramp.r1) / 2, s * H + q * H / 4), bridge: (q, s) => at(q * 2, inner - 0.6, s * H) }, // where a quarter begins, and where it is tied to a floor
  };
  // the strengths come from the load at rest: columns as if the ramp carried nothing, the ramp from the columns of its storey
  const load = createLoad(building);
  members.forEach((m, i) => { if (m.kind === 'ramp') load.gone[i] = 1; });
  load.flow();
  const ground = [0, 1].map((r) => load.carries[members.findIndex((m) => m.kind === 'column' && m.storey === 0 && m.ring === r)] / column.use[r]);
  for (const m of members) m.strength = m.kind === 'column' ? ground[m.ring] : (ground[0] + ground[1]) * A * ramp.share / 4;
  return building;
}
