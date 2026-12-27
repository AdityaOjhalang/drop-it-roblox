// What the Brick House does on top of the plan of the concrete house (wreck/concrete/plan.js): its upper part is no stiff box. As soon as it starts to
// come down, blocks of its front and its gables let go, most at the corners, long before their floor is crushed. Pure numbers, no three.js.
const h = (n) => { const x = Math.sin(n * 12.9898 + 78.233) * 43758.5453; return x - Math.floor(x); };

/** once per run: the floors of the upper part are shown in pieces from the moment it moves (their front can go), swap0 keeps when they break */
export function replan(plan, run, building) {
  const list = building.bodies, top = plan.slabs[plan.S - 1], y = (p) => top.reduce((a, i) => a + (p ? p[i * 7 + 1] : list[i].pos[1]), 0) / top.length, y0 = y(null);
  plan.swap0 = plan.swap.slice(); plan.start = Infinity;
  if (!plan.falls) return;
  for (let t = run.fireTick ?? 0; t < plan.lands; t += 2) if (y0 - y(run.pose(t)) > 0.3) { plan.start = t; break; }
  if (plan.start < Infinity) list.forEach((b, i) => { if (b.kind === 'slab' && b.storey > plan.base && plan.hit[i] < Infinity) plan.swap[i] = Math.min(plan.swap[i], plan.start + 8 + h(i) * 30); });
}

/** a piece of the front: the tick it lets go. A third goes early, two thirds at the corners; they lean out further before */
export function shed(id, o, b, shows, loose, plan, bend) {
  if (!o.out || !(plan.start < Infinity) || b.storey <= plan.base) return loose;
  const g = o.group >= 0 ? o.group : id, c = o.gmid ?? o.mid, corner = Math.abs(c[0]) > 9.5 || Math.abs(c[0]) > 11.5 ? 0.35 : 0;
  if (h(g + 0.5) > 0.3 + corner) return loose;
  o.early = true; if (bend) bend.a *= 1.3;
  return Math.min(loose, Math.max(shows + 6, plan.start + 24 + h(g + 0.7) * (loose - plan.start - 24) * 0.8));
}
