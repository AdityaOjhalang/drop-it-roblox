// The numbers of the charges: what shares one goes off together, and the way each job asks for reaches its goal.
import assert from 'node:assert/strict';
import test from 'node:test';
import { checkPlan, createRun, getBuilding, levelExamples, loadSim } from '../src/sim/index.js';
import { LEVELS } from '../src/game/levels.js';
import { score, simPlan } from '../src/game/rules.js';
import { measure } from '../src/game/report.js';
import { asked, floorsAsked, groupsOf, numbered, startsOf } from '../src/game/order.js';

await loadSim();

test('numbers become seconds: even steps, a pause before another floor, never longer than six seconds', () => {
  assert.deepEqual(startsOf([0, 0, 0]), [0, 0.5, 1]);
  assert.deepEqual(startsOf([5, 5, 0, 0]), [0, 0.5, 1.5, 2]);
  assert.deepEqual(startsOf([null, 0, 0]), [0, 0.5, 1]);
  assert.deepEqual(startsOf(Array(4).fill(0), { gap: 0.3, most: 1.5 }), [0, 0.3, 0.6, 0.9]);
  assert.equal(Math.max(...startsOf(Array.from({ length: 40 }, (_, i) => i % 9))), 6);
});

test('taking one off closes the gap, and a new order keeps together what was together', () => {
  const b = LEVELS[0].building(), c = (id, no) => ({ id: `${id}-0`, type: 'cut', no });
  const out = numbered(b, [c('A1', 1), c('B1', 3), c('B2', 3), c('K1', 4), c('K1', 4)]);
  assert.deepEqual(out.map((o) => o.no), [1, 2, 2, 3, 3]);
  assert.deepEqual(groupsOf(numbered(b, out, {}, [...groupsOf(out)].reverse())), [['K1-0'], ['B1-0', 'B2-0'], ['A1-0']]);
});

for (const [k, level] of LEVELS.entries()) for (const job of level.jobs) test(`${level.name}, ${job.title}: the charges it asks for reach the goal`, () => {
  const b = level.building(), by = new Map(b.members.map((m) => [m.id, m])), prep = levelExamples[b.id]?.[job.goal]?.good.prep ?? [];
  const weak = new Set(k && job.goal !== 'footprint' ? prep.filter((p) => p.action === 'weaken').map((p) => p.id) : []), used = k && job.goal !== 'footprint' ? prep : [];
  const charges = numbered(b, job.spots.flatMap((ids, i) => [ids].flat().flatMap((id) => Array.from({ length: weak.has(id) ? 1 : by.get(id).charges }, () => ({ id, type: 'cut', no: i + 1 })))), job.pace ?? (k ? {} : { gap: 0.3, most: 1.5 }));
  const plan = { goal: job.goal, prep: used, charges, floorExtra: Array(b.grid.storeys).fill(0) }, p = simPlan(plan, b), run = createRun(p);
  while (!run.done) run.advance(1000);
  const m = measure(b, run, job.goal, level.floors), s = score(job, plan, p.charges, { wrap: false, screen: false, water: false, bet: null }, { ...m, price: checkPlan(p).price }, level.prices);
  console.log(`   ${asked(job, b, level.floors).text} · ${s.stars} stars, ${checkPlan(p).price} of ${job.budget}`);
  assert.ok(s.goal, JSON.stringify([m.inZonePct, m.heightLeftPct, m.neighbourHits]));
});

test('each floor tells how many charges it needs and has', () => {
  const b = getBuilding('harbour-house'), spots = ['A4-0', ['B4-0', 'C4-2']], full = (id) => id !== 'B4-0';
  assert.deepEqual([...floorsAsked({ spots }, b, [], full)], [[0, { want: 2, have: 0 }], [2, { want: 1, have: 0 }]]);
  assert.deepEqual([...floorsAsked({ spots }, b, [{ id: 'A1-0' }, { id: 'B4-0' }, { id: 'A1-5' }], full)], [[0, { want: 2, have: 1 }], [2, { want: 1, have: 0 }], [5, { want: 0, have: 1 }]]);
});
