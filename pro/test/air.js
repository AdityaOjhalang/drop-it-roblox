// Looks at the end of a run as an eye would: what does every floor plate rest on? Used by the tests and tools/load-air.mjs.
import { getBuilding } from '../src/sim/index.js';

const flat = new Map(); // a part with a hull: its faces as planes [normal, distance], found by trying every three corners
function planes(p) {
  if (!flat.has(p)) {
    const c = Array.from({ length: p.hull.length / 3 }, (_, i) => p.hull.slice(i * 3, i * 3 + 3)), out = [], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    for (let i = 0; i < c.length; i++) for (let j = i + 1; j < c.length; j++) for (let k = j + 1; k < c.length; k++) {
      const a = c[j].map((v, q) => v - c[i][q]), b = c[k].map((v, q) => v - c[i][q]), n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], l = Math.hypot(...n);
      if (l > 1e-6) for (const sign of [1, -1]) { const m = n.map((v) => sign * v / l), d = dot(m, c[i]); if (c.every((q) => dot(m, q) < d + 0.01) && !out.some((o) => dot(o[0], m) > 0.9999)) out.push([m, d]); }
    }
    flat.set(p, out);
  }
  return flat.get(p);
}

/** Returns {floating, open}. floating: plates with more than `gap` m of air under every point of them, that nothing whole holds.
 *  open: level plates with more than 1.5 m of free height under their middle, although they came down: storeys that still look like storeys. */
export function air(plan, run, gap = 1) {
  const B = getBuilding(plan.building), pose = run.pose(run.ticks), shape = B.bodies.map((b) => b.parts);
  for (const c of run.changes) if (c.parts) shape[c.body] = c.parts;
  const spin = (i, [x, y, z], back) => {
    const s = back ? -1 : 1, qx = s * pose[i * 7 + 3], qy = s * pose[i * 7 + 4], qz = s * pose[i * 7 + 5], qw = pose[i * 7 + 6];
    const tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x);
    return [x + qw * tx + qy * tz - qz * ty, y + qw * ty + qz * tx - qx * tz, z + qw * tz + qx * ty - qy * tx];
  };
  const reach = shape.map((ps) => Math.max(0, ...ps.map((p) => Math.hypot(...p.pos.map((v, k) => Math.abs(v) + p.size[k] / 2)))));
  /** free height straight down from a point, 0 if it is inside something */
  function free(point, self) {
    let best = Math.max(0, point[1]);
    for (const n of B.neighbours) if ((!n.goals || n.goals.includes(plan.goal)) && point[0] > n.x0 && point[0] < n.x1 && point[2] > n.z0 && point[2] < n.z1) best = Math.min(best, Math.max(0, point[1] - n.height));
    for (let i = 0; i < shape.length; i++) {
      if (i === self) continue;
      const d = [point[0] - pose[i * 7], point[1] - pose[i * 7 + 1], point[2] - pose[i * 7 + 2]];
      if (d[0] * d[0] + d[2] * d[2] > reach[i] * reach[i] || d[1] < -reach[i]) continue;
      const o = spin(i, d, true), r = spin(i, [0, -1, 0], true);
      for (const p of shape[i]) {
        let near = 0, far = Infinity;
        if (p.hull) for (const [m, e] of planes(p)) {
          const v = m[0] * r[0] + m[1] * r[1] + m[2] * r[2], gap = e - m[0] * (o[0] - p.pos[0]) - m[1] * (o[1] - p.pos[1]) - m[2] * (o[2] - p.pos[2]);
          if (Math.abs(v) < 1e-9) { if (gap < 0) far = -1; } else if (v < 0) near = Math.max(near, gap / v); else far = Math.min(far, gap / v);
        } else for (let k = 0; k < 3; k++) {
          const a = p.pos[k] - p.size[k] / 2 - o[k], b = p.pos[k] + p.size[k] / 2 - o[k];
          if (Math.abs(r[k]) < 1e-9) { if (a > 0 || b < 0) far = -1; continue; }
          near = Math.max(near, Math.min(a / r[k], b / r[k])); far = Math.min(far, Math.max(a / r[k], b / r[k]));
        }
        if (near <= far) best = Math.min(best, near);
      }
    }
    return best;
  }
  const floating = [], open = [];
  B.bodies.forEach((b, i) => {
    if (b.kind !== 'slab' || b.pos[1] - pose[i * 7 + 1] < 1) return;
    const under = (u, w, h = -0.5) => { const p = spin(i, [u * b.size[0], h * b.size[1], w * b.size[2]]); return [p[0] + pose[i * 7], p[1] + pose[i * 7 + 1], p[2] + pose[i * 7 + 2]]; };
    let least = Infinity;
    for (const u of [-0.49, -0.25, 0, 0.25, 0.49]) for (const w of [-0.49, -0.25, 0, 0.25, 0.49]) if (!b.parts[0].hull || planes(b.parts[0]).every(([m, e]) => m[0] * u * b.size[0] + m[2] * w * b.size[2] <= e)) least = Math.min(least, free(under(u, w), i));
    // a whole column, wall or core that reaches it holds it, also from the side or from above
    const held = () => B.bodies.some((o, k) => o.kind !== 'slab' && shape[k] === o.parts && [...Array(27).keys()].some((h) => o.parts.some((part) => {
      const e = spin(k, [h % 3, ((h / 3) | 0) % 3, (h / 9) | 0].map((v, n) => part.pos[n] + (v - 1) / 2 * part.size[n])), d = spin(i, e.map((v, n) => v + pose[k * 7 + n] - pose[i * 7 + n]), true);
      return d.every((v, n) => Math.abs(v) < b.size[n] / 2 + 0.6);
    })));
    if (least > gap && !held()) floating.push({ id: b.id, y: pose[i * 7 + 1], gap: least });
    const up = 1 - 2 * (pose[i * 7 + 3] ** 2 + pose[i * 7 + 5] ** 2);
    if (up > 0.8 && free(under(0, 0), i) > 1.5) open.push(b.id);
  });
  return { floating, open };
}
