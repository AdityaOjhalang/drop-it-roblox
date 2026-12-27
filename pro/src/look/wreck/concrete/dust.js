// Where the dust of a falling concrete house comes from (dust/plan.js draws it): out of every floor that is crushed, sideways, thick and fast, so that
// one sees which floor breaks now; a thin breath where the upper part tears and where a corner lets go; and a row of jets where it slams down.
import { jetSpeed } from '../../real.js';

export function concreteDust(plan, list, add, r) {
  // the cloud on the ground belongs to the landing: before it, it stays low and thin, so that one sees the floors break
  if (plan.falls) for (const o of list) if (o.layer < 3 && o.t0 < plan.lands / 60 - 0.4) { o.alpha *= 0.55; o.r1 *= 0.7; if (o.frac) o.frac *= 0.35; }
  const small = plan.S < 9 ? 0.72 : 1; // a low house (Harbour House) breaks close to the ground: thinner and lower dust, or the cloud hides all of it
  if (small < 1) for (const o of list) if (o.layer < 3 && o.t0 < plan.lands / 60 + 2.5) { o.alpha *= 0.6; o.r1 *= small; }

  const put = add; add = (o) => put({ ...o, r1: o.r1 * small, alpha: o.alpha * small });
  for (const j of plan.jets) {
    if (j.y < 1.2) continue;
    const t0 = j.tick / 60, side = Math.hypot(j.dx, j.dz) || 1, dx = j.dx / side, dz = j.dz / side, wide = r(0.5, -0.5), tear = j.kind === 'tear' || j.kind === 'corner', v = tear ? r(7, 3) : Math.max(10, Math.min(30, jetSpeed(Math.max(4, j.fall), 25, 10)));
    // first a hard white puff at the windows, then its breath, slower and wider, that hangs behind
    add({ layer: 5, t0: t0 - 0.08, x: j.x, z: j.z, y0: j.y, dx: dx + dz * wide, dz: dz + dx * wide, v: v * r(1.1, 0.6), r0: r(1.1, 0.6), r1: tear ? r(2.6, 1.4) : r(4, 2.2), alpha: (tear ? 0.6 : 1) * r(1, 0.65), tone: r(0.25), life: r(1.1, 0.6), brief: 1.4, sink: r(3, 1.2) });
    if (tear) continue;
    // the whole upper part slams down along its length: the air under it goes out on both sides and up, and wraps the pile
    if (j.kind === 'land') for (let k = 0; k < 2; k++) add({ layer: 5, t0: t0 + r(0.3), x: j.x + r(4, -4), z: j.z + r(4, -4), y0: j.y + r(5, -1), dx: dx + r(0.8, -0.8), dz: dz + r(0.8, -0.8), v: v * r(0.8, 0.25), r0: r(3.2, 1.8), r1: r(9, 5), alpha: r(0.85, 0.5), tone: r(0.4), life: r(2.6, 1.5), brief: 3.4, sink: r(1.2, 0.5) });
    for (let k = 0; k < 3; k++) add({ layer: 5, t0: t0 + r(0.3, 0.02), x: j.x + dz * r(2.4, -2.4), z: j.z + dx * r(2.4, -2.4), y0: j.y + r(0.8, -1.4), dx: dx + dz * r(0.7, -0.7), dz: dz + dx * r(0.7, -0.7), v: v * r(0.65, 0.3), r0: r(2.4, 1.3), r1: r(7, 3.6), alpha: r(1, 0.6), tone: r(0.4, 0.05), life: r(1.7, 1), brief: 2, sink: r(3.4, 1.4) });
  }
}
