// Chaos mode: what comes from outside. A meteor that hits and blows up, a giant bowling ball that flies in over the roofs and rolls through.
// Nothing stops them (kinematic bodies on a set path): the house gives way, not the rock. The big toys (toys.js) come along here too.
import { createToys, starts } from './toys.js';

export const ROCKS = {
  meteor: { radius: 3.2, reach: 24, speed: 24 },
  ball: { radius: 3.4, reach: 7, speed: 7 },
};

/** how long the last toy waits for the ones before it, in seconds */
export const waitOf = (plans) => Math.max(0, ...Object.values(starts(plans ?? [])));

/** the ball rolls where the most supports of the ground floor stand in its way */
export function lane({ grid, members }) {
  const cx = (grid.x[0] + grid.x.at(-1)) / 2, feet = members.filter((m) => m.storey === 0 && m.charges), inWay = (x) => feet.filter((m) => Math.abs(m.pos[0] - x) < 5).length;
  return feet.map((m) => m.pos[0]).sort((a, b) => inWay(b) - inWay(a) || Math.abs(a - cx) - Math.abs(b - cx))[0];
}

/** where the meteor aims on this floor: the support at the front that is nearest to the middle, never a gap between two houses */
export function mark({ grid, members }, storey) {
  const cx = (grid.x[0] + grid.x.at(-1)) / 2, off = (m) => Math.abs(m.pos[0] - cx) - m.pos[2] * 2;
  const m = members.filter((o) => o.storey === storey && o.charges).reduce((a, b) => (off(b) < off(a) ? b : a));
  return [m.pos[0], (grid.levels[storey] + grid.levels[storey + 1]) / 2, m.pos[2]];
}

/** plans: [{ kind, storey }], storey: where the meteor aims */
export function createRocks(plans, { RAPIER, world, bang, drive, events, BUILDING, goal: job, ticks, lead }) {
  if (!plans?.length) return null;
  const toys = createToys(plans, { RAPIER, world, act: { bang, drive }, events, BUILDING, ticks, lead });
  const { grid } = BUILDING, back = grid.z[0], front = grid.z.at(-1), line = lane(BUILDING), wide = ROCKS.ball.radius;
  // the houses next door in the way of the ball: it stops before the one behind, and comes down over the one in front
  const near = BUILDING.neighbours.filter((n) => (!n.goals || n.goals.includes(job)) && n.x0 < line + wide && n.x1 > line - wide), over = near.some((n) => n.z0 > front && n.z0 < front + 40);
  const way = front + 62 - Math.max(back - 30, ...near.filter((n) => n.z1 < back).map((n) => n.z1 + wide + 0.5)); // m it goes: from beyond the street through the house and out at the back
  const rolled = (t) => way * (1 - Math.exp(-44 * t / way)), lands = -way / 44 * Math.log(1 - (over ? 75 : 38) / way), HOP = 0.5; // s until it is on the ground, and how long it hops once
  const high = (t) => (t < lands ? (over ? 20 : 36) * (1 - (t / lands) ** 2) : t < lands + HOP && !over ? 10 * (t - lands) * (1 - (t - lands) / HOP) : 0);

  const list = plans.filter((o) => ROCKS[o.kind]).sort((a, b) => (a.kind < b.kind ? 1 : -1)).map(({ kind, storey = grid.storeys >> 1 }) => {
    const big = kind === 'meteor' ? Math.max(1, Math.min(2.2, grid.levels.at(-1) / 45)) : 1, radius = ROCKS[kind].radius * big, z1 = grid.z.at(-1);
    const goal = kind === 'ball' ? [line, radius, z1] : mark(BUILDING, storey), [x, y, z] = goal, from = kind === 'ball' ? [x, y + high(0), z1 + 62] : [x + (grid.levels.at(-1) > 100 ? 30 : -30), y + 58, z + 44]; // onto the front, where the player sees the fire (the camera of a high tower stands at the other side)
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(...from)), collider = world.createCollider(RAPIER.ColliderDesc.ball(radius).setFriction(0.6), body);
    return { kind, radius, big, goal, from, body, collider, track: new Float32Array((ticks + 1) * 3), hit: 0, gone: 0, last: -99 };
  });
  const at = (r, tick) => {
    const t = Math.max(0, tick - lead) / 60;
    if (r.kind === 'meteor') return r.from.map((v, i) => v + (r.goal[i] - v) * t / 1.7);
    return [r.from[0], r.radius + high(t), r.from[2] - rolled(t)];
  };
  function boom(r, tick, p) {
    r.hit ||= tick;
    if (r.kind === 'ball') { events.push({ tick, type: 'impact', x: p[0], y: p[1], z: p[2], strength: 0.9, body: -1, member: null, storey: 0 }); return; }
    let s = 0;
    while (s < grid.storeys - 1 && grid.levels[s + 1] < p[1]) s++;
    events.push({ tick, type: 'blast', x: p[0], y: Math.max(1, p[1]), z: p[2], strength: 1, boost: 3.4, body: -1, member: null, storey: s });
    r.gone = tick;
    world.removeCollider(r.collider, true);
  }
  let now = 0;
  for (const r of list) r.track.set(r.from);
  return {
    list: [...list, ...toys],
    get done() { return toys.every((r) => r.over) && list.every((r) => (r.gone ? now > r.gone + 60 : r.over)); },
    before(tick) { for (const r of toys) r.before(tick); for (const r of list) if (!r.gone) { const p = at(r, tick + 1); r.body.setNextKinematicTranslation({ x: p[0], y: p[1], z: p[2] }); } },
    after(tick) {
      now = tick;
      for (const r of toys) r.after(tick);
      for (const r of list) {
        const p = r.gone ? [0, -60, 0] : at(r, tick), { reach, speed } = ROCKS[r.kind];
        r.track.set(p, tick * 3);
        if (r.gone || tick <= lead) continue;
        if (r.kind === 'ball') {
          r.over = tick > lead + 360;
          if (!over && tick === lead + Math.ceil(lands * 60)) events.push({ tick, type: 'impact', x: p[0], y: 0.5, z: p[2], strength: 0.9, body: -1, member: null, storey: 0 }); // it lands in the street
          if (tick - r.last >= 4 && bang(p, reach, speed)) { if (tick - r.last > 8 || tick % 12 < 4) boom(r, tick, p); r.last = tick; }
        } else if (p[1] < 1 || bang(p, r.radius * 0.9, 0)) { bang(p, reach * r.big, speed); boom(r, tick, p); } // at the first touch
      }
    },
  };
}
