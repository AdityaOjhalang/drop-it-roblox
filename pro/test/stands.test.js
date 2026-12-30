// A house that is as high as before is not down, whatever its floors did. And the order Marta shows brings Harbour House down.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRun, loadSim } from '../src/sim/index.js';
import { LEVELS } from '../src/game/levels.js';
import { numbered } from '../src/game/order.js';
import { score, simPlan } from '../src/game/rules.js';
import { measure, planTip } from '../src/game/report.js';

await loadSim();
const level = LEVELS[0], job = level.jobs[0], house = level.building();
function fire(order) {
  const plan = { charges: order.flatMap((id, i) => Array.from({ length: house.members.find((m) => m.id === id).charges }, () => ({ id, type: 'cut', no: i + 1, base: 0 }))), prep: [], floorExtra: Array(house.grid.storeys).fill(0), goal: job.goal };
  plan.charges = numbered(house, plan.charges, PACE);
  const run = createRun(simPlan(plan, house));
  while (!run.done) run.advance(200);
  const fired = simPlan(plan, house);
  const m = { ...measure(house, run, job.goal, level.floors), price: 0 };
  const s = score(job, plan, fired.charges, {}, m, level.prices);
  return { ...m, ...s, tip: planTip({ building: house, job, plan, fired, protect: {}, res: run.result, m, s, prices: level.prices }) };
}
const PACE = { gap: 0.3, most: 1.5 };

test('the order Marta shows brings the first house down and meets the goal', () => {
  const r = fire(job.spots);
  assert.ok(r.goal && r.heightLeftPct < 65, JSON.stringify([r.goal, r.heightLeftPct]));
});
test('any other order of the same charges does it too', () => {
  const [a, b, c, d, e, f] = job.spots;
  for (const o of [[c, d, e, f, a, b], [f, e, d, c, b, a], [c, a, e, b, d, f]]) assert.ok(fire(o).goal, o.join(' '));
});
test('columns in the middle first, then the stairs: the house stays on its stairs, and that is not a win', () => {
  const r = fire(['C2-0', 'C3-0', 'K1-0', 'K2-0']);
  assert.ok(r.heightLeftPct > 80 && r.fallenPct > 75);
  assert.equal(r.down, false);
  assert.equal(r.goal, false);
  assert.equal(r.tip.kind, 'core_first');
});
