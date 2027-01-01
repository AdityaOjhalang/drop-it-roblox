// What a fall is worth. Small rules that fit on a card, and each protection does exactly one thing.
//   Wrap   holds the bits back. Without it every 4 charges break a window of the bakery (a push counts twice).
//   Screen stops the bang. Without it, more than 6 charges in the same tenth of a second break windows: 1 more per 4.
//   Water  holds the dust down. Without it the town sends a cleaning bill.
//   Street has to be closed, or the plunger stays locked.
// Your bet pays only on the first firing of a job and only when the goal is met.
import { delayOf } from './wave.js';

/** Neighbours that exist in this job's goal (a neighbour without `goals` is always there). */
export const activeNeighbours = (building, goal) => (building.neighbours ?? []).filter((n) => !n.goals || !goal || n.goals.includes(goal));

/** What a waiting time belongs to: the floor, in a street of houses the whole house. */
export const lane = (m) => m.house ?? m.storey;

/** The plan as the simulation wants it: final delays. */
export function simPlan(plan, building) {
  const lanes = new Map(building.members.map((m) => [m.id, lane(m)]));
  return {
    building: building.id,
    goal: plan.goal,
    prep: plan.prep,
    ...(plan.chaos && { chaos: plan.chaos }),
    charges: plan.charges.map((c) => ({ id: c.id, type: c.type, delay: delayOf(c, plan.floorExtra, lanes.get(c.id)) })),
  };
}

/** The members that get a wrap: every charged one, once. */
export const wrapped = (plan, protect) => new Set(protect.wrap ? plan.charges.map((c) => c.id) : []);

/** @param prices the level's price table */
export function protectPrice(plan, protect, prices) {
  return wrapped(plan, protect).size * prices.wrap + (protect.screen ? prices.screen : 0) + (protect.water ? prices.water : 0);
}

/** Breakdown of how many windows broke from flying bits vs simultaneous bang. */
export function windowCauses(fired, protect) {
  const together = new Map();
  let bits = 0;
  for (const c of fired) {
    bits += c.type === 'push' ? 2 : 1;
    const slot = Math.round(c.delay * 10);
    together.set(slot, (together.get(slot) ?? 0) + 1);
  }
  const maxTogether = Math.max(0, ...together.values());
  const bang = maxTogether - 6;
  const fromBits = protect.wrap ? 0 : Math.floor(bits / 4);
  const fromBang = protect.screen || bang <= 0 ? 0 : Math.ceil(bang / 4);
  return { bits: fromBits, bang: fromBang, total: fromBits + fromBang, maxTogether };
}

/** @param fired the charges with their final delays */
export function brokenWindows(fired, protect) {
  return windowCauses(fired, protect).total;
}

/** Where the rubble lies, as a rectangle on the ground. The outermost 3 % of the weight do not count. */
export function rubbleBox(building, pose) {
  const spots = [];
  building.bodies.forEach((b, i) => {
    const k = i * 7, x = pose[k], y = pose[k + 1], z = pose[k + 2];
    if (y < -20) return; // taken out before the fall
    const qx = pose[k + 3], qy = pose[k + 4], qz = pose[k + 5], qw = pose[k + 6];
    const [sx, sy, sz] = b.size;
    // half extent of the turned box along x and z
    const ex = (Math.abs(1 - 2 * (qy * qy + qz * qz)) * sx + Math.abs(2 * (qx * qy - qz * qw)) * sy + Math.abs(2 * (qx * qz + qy * qw)) * sz) / 2;
    const ez = (Math.abs(2 * (qx * qz - qy * qw)) * sx + Math.abs(2 * (qy * qz + qx * qw)) * sy + Math.abs(1 - 2 * (qx * qx + qy * qy)) * sz) / 2;
    spots.push({ x0: x - ex, x1: x + ex, z0: z - ez, z1: z + ez, mass: b.mass });
  });
  const total = spots.reduce((s, o) => s + o.mass, 0);
  const edge = (key, dir) => {
    let rest = total * 0.03;
    const list = [...spots].sort((a, b) => (a[key] - b[key]) * dir);
    for (const o of list) { rest -= o.mass; if (rest < 0) return o[key]; }
    return list[list.length - 1][key];
  };
  return { x0: edge('x0', 1), x1: edge('x1', -1), z0: edge('z0', 1), z1: edge('z1', -1) };
}

/** How well two rectangles fit: shared area / area covered by either, in percent. */
export function fitPct(a, b) {
  const area = (r) => Math.max(0, r.x1 - r.x0) * Math.max(0, r.z1 - r.z0);
  const both = area({ x0: Math.max(a.x0, b.x0), x1: Math.min(a.x1, b.x1), z0: Math.max(a.z0, b.z0), z1: Math.min(a.z1, b.z1) });
  const either = area(a) + area(b) - both;
  return either ? Math.round((both / either) * 100) : 0;
}

/** a house that is still so high (percent) has not come down */
const STANDS = 80;

/**
 * @param plan  the plan as the player keeps it; fired: simPlan(plan).charges
 * @param m facts about the fall: blow (a high block landed flat, the ground shook: the contract is lost), inZonePct, fallenPct, top (m), neighbours (number hit), betPct, betPays, price (of the plan), surcharge
 */
export function score(job, plan, fired, protect, m, prices) {
  const windows = brokenWindows(fired, protect);
  const dust = protect.water ? 0 : Math.round((prices.dust * m.fallenPct) / 100 / 100) * 100;
  const tall = !m.front && !m.spiral && job.maxHeightPct == null && (m.heightLeftPct ?? 0) > STANDS; // every floor sank, but the house is as high as before
  const down = m.fallenPct >= 75 && !tall && !m.houses?.some((h) => !h.down); // in a street every house has to come down
  const pileOk = job.maxHeightPct == null || (m.heightLeftPct ?? 0) <= job.maxHeightPct;
  const task = m.task; // a job where the fall is not what counts (explain-task.js): the simulation gave the stars, one after the other
  const goal = task ? task.stars > 0 : down && !m.early && !m.blow && m.inZonePct >= job.need && pileOk && !(m.front ?? m.spiral)?.why; // fell during the preparation: the contract is lost. A wall that must stay, a house that hangs in its ramp: the simulation says why it is lost
  const clean = task ? task.stars > 1 : down && !m.early && windows === 0 && m.neighbours === 0;
  const spent = m.price + protectPrice(plan, protect, prices) + (m.surcharge ?? 0);
  const wishRaw = !!job.wishMet({ spent, charges: plan.charges.length });
  const wish = task ? task.stars > 2 : goal && wishRaw;
  const lines = [
    goal ? ['Budget', job.budget] : ['Budget, the part you used', Math.min(job.budget, spent)], ['Charges and preparation', -m.price], ['Protection', -protectPrice(plan, protect, prices)],
    ['Extra round', -(m.surcharge ?? 0)], ['Fee for the job', goal ? job.fee : 0], ...(task?.pays ? [[`${task.pays[0]}, ${task.pays[1]} of them`, task.pays[1] * (job.each ?? 0)]] : []), ['Your bet', goal && m.betPays ? m.betPct * prices.bet : 0],
    ['Broken windows', -windows * prices.window], ['Dust cleaning', -dust], ['Damage next door', -m.neighbours * prices.damage],
  ].filter((l, i) => i === 0 || l[1] !== 0);
  return {
    goal, clean, wish, wishRaw: task ? wish : wishRaw, down: down || (task?.kind === 'stands' && goal), pileOk, windows, spent, betPaid: goal && m.betPays ? m.betPct * prices.bet : 0,
    stars: (goal ? 1 : 0) + (goal && clean ? 1 : 0) + (wish ? 1 : 0),
    lines, pay: lines.reduce((s, l) => s + l[1], 0),
  };
}

export const money = (n) => `${n < 0 ? '−' : ''}${Math.abs(Math.round(n)).toLocaleString('en-US')}`;
