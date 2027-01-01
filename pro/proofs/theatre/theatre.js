// The proof on the engine of the game: the theatre, its wall, ties and props now live in src/sim. This file only turns the plans of the proof into plans of the game.
import { createRun, frontView, getBuilding, loadSim } from '../../src/sim/index.js';
import oldTheatre from '../../src/sim/buildings/old-theatre.js';
import { checkPlan } from '../../src/sim/plan.js';

export const theatre = oldTheatre, loadTheatre = loadSim, building = () => getBuilding('old-theatre').inner;
/** plan: { cut: tie ids, props: letters, weaken: column ids, charges: [{ id, type, delay }] } */
export const gamePlan = (goal, { cut = [], props = [], weaken = [], charges = [] }) => ({ building: 'old-theatre', goal, charges,
  prep: [...cut.map((id) => ({ id, action: 'untie' })), ...props.map((l) => ({ id: `P-${l}`, action: 'prop' })), ...weaken.map((id) => ({ id, action: 'weaken' }))] });
export const look = (t, plan) => frontView(getBuilding('old-theatre'), gamePlan('yard', plan));
export function createTheatre(t, job, plan) {
  const p = gamePlan(job.goal, plan), run = createRun(p), B = getBuilding('old-theatre'), inner = B.inner, n = inner.bodies.length * 7;
  const house = { building: inner, changes: run.changes, pose: (at) => run.pose(at).subarray(0, n) };
  const front = { bodies: B.bodies.slice(inner.bodies.length), props: run.front.props, pose: (at) => run.pose(at).subarray(n) };
  const me = {
    run, house, front, hits: inner.neighbours.filter((h) => !h.goals || h.goals.includes(job.goal)), look: look(t, plan), price: checkPlan(p).price, fireTick: run.fireTick,
    all() { while (!run.done) run.advance(1000); return me; },
    get done() { return run.done; }, get ticks() { return run.ticks; }, get hash() { return run.hash; },
    result() {
      const r = run.result, f = r.front;
      return { struck: f.struck, win: r.stars === 3, kept: f.stands, down: r.fallenPct / 100, move: r.move, near: r.neighbours, whole: r.neighbours.every((h) => h.hit < 0.15), strips: f.strips, tips: f.tips, most: f.most, rubble: f.rubble, torn: f.torn, broken: f.broken, parts: r.parts, early: r.early, time: Math.max(0, ...Object.values(r.parts).map((p) => p.land)), ticks: run.ticks, summary: r.summary };
    },
  };
  return me;
}
