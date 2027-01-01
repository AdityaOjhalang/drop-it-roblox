// The proof on the engine of the game: the round car park and its spiral now live in src/sim. This file only turns the plans of the proof into plans of the game.
import { addBuilding, checkPlan, createRun, getBuilding, loadSim, spiralView } from '../../src/sim/index.js';
import { drum } from './plans.js';
export { loadSim };
const made = new Map([[drum, 'the-drum']]);
/** t: the building table, or one with other numbers (margin.mjs) */
export function building(t) {
  if (!made.has(t)) { made.set(t, `the-drum-${made.size}`); addBuilding({ ...t, id: made.get(t) }); }
  return getBuilding(made.get(t));
}
/** plan: { hand: ramp quarters cut by hand, weaken: column ids, charges: [{ id, type, delay }] } */
export const gamePlan = (t, job, { hand = [], weaken = [], charges = [] }) => ({ building: building(t).id, goal: job.goal, charges, prep: [...hand.map((id) => ({ id, action: 'remove' })), ...weaken.map((id) => ({ id, action: 'weaken' }))] });
/** What the view shows before firing: the use of the busiest column of every storey, and whether its turn still carries */
export const look = (t, plan) => spiralView(building(t), gamePlan(t, {}, { ...plan, charges: [] })).map((s) => ({ column: s.use, whole: !s.by }));
export function createDrum(t, job, plan) {
  const p = gamePlan(t, job, plan), run = createRun(p), b = building(t), { absent } = run.houses[0], hits = b.neighbours.filter((n) => n.goals.includes(job.goal));
  const me = {
    run, building: b, absent, hits, changes: run.changes, price: checkPlan(p).price, fireTick: run.fireTick, pose: run.pose, advance: run.advance,
    all() { while (!run.done) run.advance(1e9); return me; },
    get done() { return run.done; }, get ticks() { return run.ticks; }, get hash() { return run.hash; },
    report() {
      const r = run.result, { log } = run.houses[0], sec = (k) => (k - run.fireTick) / 60;
      return { win: r.stars === 3, early: r.early, zone: r.inZonePct / 100, high: r.heightLeftPct / 100, near: r.neighbours, move: r.move, columns: r.spiral.columns, whole: r.spiral.whole, release: log.filter((l) => l.type === 'release').map((l) => [sec(l.tick), l.storey]), time: r.spiral.rest, end: r.spiral.end, burst: log.filter((l) => l.type === 'burst').length, summary: r.summary };
    },
  };
  return me;
}
