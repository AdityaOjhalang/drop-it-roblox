// What the inspection reads out. The simulation's own result is used as far as it has one; anything it does not
// give is measured here from the final poses and the log, so it only says what really happened.

const SIDE = { 'z+': 'to the front', 'z-': 'to the back', 'x+': 'to the right', 'x-': 'to the left' };

export function measure(building, run, goal) {
  const pose = run.pose(run.ticks), zone = building.zones[goal];
  let all = 0, inside = 0, slabs = 0, fallen = 0, top = 0, dx = 0, dz = 0;
  building.bodies.forEach((b, i) => {
    const x = pose[i * 7], y = pose[i * 7 + 1], z = pose[i * 7 + 2];
    if (y < -20) return;
    all += b.mass;
    if (x > zone.x0 && x < zone.x1 && z > zone.z0 && z < zone.z1) inside += b.mass;
    if (b.kind !== 'slab') return;
    slabs += b.mass;
    if (b.pos[1] - y > 2.2) fallen += b.mass;
    top = Math.max(top, y + b.size[1] / 2);
    dx += (x - b.pos[0]) * b.mass; dz += (z - b.pos[2]) * b.mass;
  });
  const hit = building.neighbours.filter((n) => building.bodies.some((b, i) => {
    const x = pose[i * 7], y = pose[i * 7 + 1], z = pose[i * 7 + 2];
    return y > -20 && x > n.x0 && x < n.x1 && z > n.z0 && z < n.z1;
  }));
  const res = run.result ?? {};
  return {
    inZonePct: res.inZonePct ?? (inside / all) * 100, fallenPct: res.fallenPct ?? (slabs ? (fallen / slabs) * 100 : 0),
    top, dx: dx / slabs, dz: dz / slabs,
    neighbours: res.neighbours ? res.neighbours.filter((n) => n.hit > 0.1).length : hit.length,
  };
}

/**
 * @param plan the plan as fired (final delays)
 * @returns {{title:string, causes:{tick:number,text:string,members:string[]}[]}}
 */
export function report(building, run, plan, m, floors) {
  const res = run.result ?? {};
  if (res.title && res.causes?.length) {
    const together = plan.charges.length > 8 && new Set(plan.charges.map((c) => c.delay)).size === 1;
    if (together && m.fallenPct >= 75) return { title: 'It all let go at once and came down in one lump.', causes: res.causes };
    return { title: res.title, causes: res.causes };
  }
  const member = new Map(building.members.map((x) => [x.id, x]));
  const name = (i) => building.members[i].id;
  const log = run.log ?? [];
  const causes = [];
  const add = (tick, text, members = []) => causes.push({ tick, text, members: members.slice(0, 40) });

  if (!plan.charges.length) add(0, 'No charge was fired.');
  else {
    const first = Math.min(...plan.charges.map((c) => c.delay));
    const opening = plan.charges.filter((c) => c.delay <= first + 0.3).map((c) => c.id);
    const cols = opening.filter((id) => member.get(id).kind === 'column').map((id) => member.get(id).pos);
    const mid = cols.length ? [avg(cols.map((p) => p[0])), avg(cols.map((p) => p[2]))] : [0, 0];
    const spread = Math.max(...plan.charges.map((c) => c.delay)) - first;
    const where = spread < 0.2 ? 'All charges went off at the same moment' : mid[1] > 2 ? 'The front columns went first'
      : mid[1] < -2 ? 'The back columns went first' : Math.abs(mid[0]) < 6 ? 'The middle went first' : mid[0] < 0 ? 'The left end went first' : 'The right end went first';
    add(run.fireTick, `${where}: ${opening.length} charges on the ${floors[member.get(opening[0]).storey]}.`, opening);
  }
  const release = log.find((e) => e.type === 'release');
  if (release) add(release.tick, `Then nothing held the floors above any more, and everything above the ${floors[release.storey]} started down.`);
  const crushed = log.filter((e) => e.type === 'crushed');
  if (crushed.length) add(crushed[0].tick, `The falling floors smashed ${crushed.length} more columns that had no charge or had not fired yet.`, crushed.map((e) => name(e.member)));
  const over = log.filter((e) => e.type === 'fail');
  if (over.length) add(over[0].tick, `${over.length} columns gave way because they had to carry too much.`, over.map((e) => name(e.member)));

  const side = Math.abs(m.dz) > Math.abs(m.dx) ? (m.dz > 0 ? 'z+' : 'z-') : m.dx > 0 ? 'x+' : 'x-';
  const drift = Math.max(Math.abs(m.dx), Math.abs(m.dz));
  const standing = building.members.filter((x, i) => x.kind === 'column' || x.kind === 'core' ? run.use(run.ticks)[i] >= 0 : false);
  let title;
  if (m.fallenPct < 25) title = 'It stayed standing. The charges did not take away enough of what holds it up.';
  else if (m.fallenPct < 75) title = 'Only a part came down. The rest still has something to stand on.';
  else if (drift > 2.5) title = `It lay down ${SIDE[side]}: that side lost its legs first and the floors turned over the others.`;
  else if (m.top < 10) title = 'It folded in: what fell first pulled the rest towards itself.';
  else title = 'It dropped almost straight down and piled up high: everything gave way nearly at once.';
  if (release && m.fallenPct < 75 && standing.length) add(run.ticks - 1, `${standing.length} columns and core walls are still standing.`, standing.map((x) => x.id));
  else add(run.ticks - 1, `In the end ${Math.round(m.inZonePct)} % of the weight lies where the client wanted it.`);
  causes.sort((a, b) => a.tick - b.tick);
  return { title, causes };
}
const avg = (a) => a.reduce((s, v) => s + v, 0) / a.length;
