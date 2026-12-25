// What the inspection reads out. The simulation's own result is used as far as it has one; anything it does not
// give is measured here from the final poses and the log, so it only says what really happened.

const SIDE = { 'z+': 'to the front', 'z-': 'to the back', 'x+': 'to the right', 'x-': 'to the left' };
const LAID = {
  'z+': 'The front went first, so it laid down into the car park.',
  'z-': 'The back went first, so it laid down to the back.',
  'x+': 'The right side went first, so it laid down to the right.',
  'x-': 'The left side went first, so it laid down to the left.',
};

const hasCore = (standing = [], building) => {
  if (!standing.length) return false;
  const kind = new Map((building?.members ?? []).map((m) => [m.id, m.kind]));
  return standing.some((id) => (kind.get(id) ?? (String(id).startsWith('K') ? 'core' : '')) === 'core');
};

/**
 * Turns the simulation result into ONE plain sentence explaining what decided the fall
 * (no percentages, no lists of member ids) and ONE short "Try this" line.
 * @param building
 * @param res       result from the simulation ({how, side, standing, causes, advice, early})
 * @param m         measured facts ({fallenPct, inZonePct, top, dx, dz, neighbours})
 */
export function summarizeFall(building, res = {}, m = {}) {
  const core = hasCore(res.standing, building);
  const how = res.how ?? inferHow(m);
  let summary;
  let fallback;
  if (res.early) {
    summary = 'The preparation took too much away, so it fell before you fired.';
    fallback = 'Weaken or remove fewer parts before you fire.';
  } else if (how === 'stands') {
    summary = 'Too few supports gave way, so the building stayed up.';
    fallback = 'Charge more supports next to each other.';
  } else if (how === 'partly') {
    summary = core ? 'The core still stood, so part of the building hung on it.' : 'One part still had supports, so only the rest came down.';
    fallback = core ? 'Weaken the core and charge it too.' : 'Charge the supports that still stand.';
  } else if (how === 'turned') {
    summary = core ? 'The core still stood, so the building hung on it.' : 'One side held on longest, so the building twisted around it.';
    fallback = core ? 'Weaken the core and charge it too.' : 'Charge the support that held on longest.';
  } else if (how === 'folded') {
    summary = 'The middle went first and pulled the sides in.';
    fallback = (m.neighbours ?? 0) > 0
      ? 'Use fewer pushes so rubble stays clear of the neighbours.'
      : (m.top ?? 0) > 10 ? 'Add charges on an upper floor to break up the top.' : '';
  } else if (how === 'dropped') {
    summary = 'Everything let go at once, so nothing pulled it together.';
    fallback = 'Paint an order from the middle outwards.';
  } else if (how === 'laid') {
    summary = LAID[res.side] ?? 'One side went first, so it laid down that way.';
    fallback = (m.inZonePct ?? 0) < 70
      ? 'Start the order in the middle to fold it inwards.'
      : 'Start the order on the side you want it to fall towards.';
  } else {
    summary = 'The supports gave way and brought the building down.';
    fallback = '';
  }
  const tryThis = res.advice || fallback;
  return { summary, tryThis };
}

function inferHow(m) {
  const drift = Math.max(Math.abs(m.dx ?? 0), Math.abs(m.dz ?? 0));
  if ((m.fallenPct ?? 0) < 25) return 'stands';
  if ((m.fallenPct ?? 0) < 75) return 'partly';
  if (drift > 2.5) return 'laid';
  if ((m.top ?? 0) < 10) return 'folded';
  return 'dropped';
}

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
 * @returns {{title:string, summary:string, tryThis:string, causes:{tick:number,text:string,members:string[]}[]}}
 */
export function report(building, run, plan, m, floors) {
  const res = run.result ?? {};
  if (res.title && res.causes?.length) {
    const together = plan.charges.length > 8 && new Set(plan.charges.map((c) => c.delay)).size === 1;
    const effective = together && m.fallenPct >= 75 ? { ...res, how: 'dropped' } : res;
    const { summary, tryThis } = summarizeFall(building, effective, m);
    const title = together && m.fallenPct >= 75 ? 'It all let go at once and came down in one lump.' : res.title;
    return { title, summary, tryThis, causes: res.causes };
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
  const how = inferHow(m);
  let title;
  if (m.fallenPct < 25) title = 'It stayed standing. The charges did not take away enough of what holds it up.';
  else if (m.fallenPct < 75) title = 'Only a part came down. The rest still has something to stand on.';
  else if (drift > 2.5) title = `It lay down ${SIDE[side]}: that side lost its legs first and the floors turned over the others.`;
  else if (m.top < 10) title = 'It folded in: what fell first pulled the rest towards itself.';
  else title = 'It dropped almost straight down and piled up high: everything gave way nearly at once.';
  if (release && m.fallenPct < 75 && standing.length) add(run.ticks - 1, `${standing.length} columns and core walls are still standing.`, standing.map((x) => x.id));
  else add(run.ticks - 1, `In the end ${Math.round(m.inZonePct)} % of the weight lies where the client wanted it.`);
  causes.sort((a, b) => a.tick - b.tick);
  const { summary, tryThis } = summarizeFall(building, { how, side, standing: standing.map((x) => x.id), causes, advice: res.advice }, m);
  return { title, summary, tryThis, causes };
}
const avg = (a) => a.reduce((s, v) => s + v, 0) / a.length;
