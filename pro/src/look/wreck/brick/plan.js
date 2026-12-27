// What the Brick House does on top of the plan of the concrete house (wreck/concrete/plan.js): its upper part is no stiff box. As soon as it starts to
// come down, blocks of its front and its gables let go, most at the corners, long before their floor is crushed. Pure numbers, no three.js.
const h = (n) => { const x = Math.sin(n * 12.9898 + 78.233) * 43758.5453; return x - Math.floor(x); };

/** once per run: the floors of the upper part are shown in pieces from the moment it moves (their front can go), swap0 keeps when they break */
export function replan(plan, run, building) {
  const list = building.bodies, top = plan.slabs[plan.S - 1], y = (p) => top.reduce((a, i) => a + (p ? p[i * 7 + 1] : list[i].pos[1]), 0) / top.length, y0 = y(null);
  plan.swap0 = plan.swap.slice(); plan.start = Infinity;
  if (!plan.falls) return;
  for (let t = run.fireTick ?? 0; t < plan.lands; t += 2) if (y0 - y(run.pose(t)) > 0.3) { plan.start = t; break; }
  if (plan.start < Infinity) plan.sag = Object.fromEntries([plan.base + 2, plan.base + 4, plan.S - 2].filter((s) => s > plan.base && s < plan.S).map((s) => [s, 1])); // these floors sag between the walls as soon as it moves
  if (plan.start < Infinity) list.forEach((b, i) => { if (b.kind === 'slab' && b.storey > plan.base && plan.hit[i] < Infinity) plan.swap[i] = Math.min(plan.swap[i], plan.start + 8 + h(i) * 30); });
}

/** a piece of the front: the tick it lets go. A sixth goes early, more at the corners and on the floors that sag; they drop without leaning far */
export function shed(id, o, b, shows, loose, plan, bend) {
  if (!o.out || !(plan.start < Infinity) || b.storey <= plan.base) return loose;
  const g = o.group >= 0 ? o.group : id, c = o.gmid ?? o.mid, corner = Math.abs(c[0]) > 9.5 || Math.abs(c[0]) > 11.5 ? 0.35 : 0;
  if (h(g + 0.5) > (plan.sag?.[b.storey] ? 0.3 : 0.08 + corner * 0.45)) return loose;
  o.early = true; if (bend) bend.a *= 0.35; // held only a moment: it drops rather than hovering out
  return Math.min(loose, Math.max(shows + 6, plan.start + 24 + h(g + 0.7) * (loose - plan.start - 24) * 0.8));
}

/** after the table is filled: most pieces of the front that come down break at the first touch (the bricks that jump out are in index.js) */
export function burst(recs, landed, table, T) {
  recs.forEach((o, id) => { if (o.type !== 'block') return; const g = o.group >= 0 ? o.group : id, L = landed[g]; if (L && h(g + 0.3) < 0.7) { table[T(id, 0) + 22] = Math.ceil(L[3]) + 1; o.burst = L[3]; } });
}
