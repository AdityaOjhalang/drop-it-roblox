import assert from 'node:assert/strict';
import test from 'node:test';
import { checkPlan, createRun, getBuilding, levelExamples, liveUse, loadSim } from '../src/sim/index.js';

await loadSim();
const go = (plan) => { const run = createRun(plan); while (!run.done) run.advance(50); return run; };

for (const [id, goals] of Object.entries(levelExamples)) {
  const B = getBuilding(id), ids = new Set(B.members.map((m) => m.id));
  test(`${id}: untouched it carries itself with reserve`, () => {
    const { use, loose } = liveUse({ building: id });
    for (const m of B.members) if (m.kind !== 'partition') assert.ok(use[m.id] > 0 && use[m.id] <= 0.6, `${m.id} ${use[m.id]}`);
    assert.deepEqual(loose, []);
    assert.equal(go({ building: id, prep: [], charges: [] }).result.how, 'stands');
  });
  for (const [goal, { bad, good }] of Object.entries(goals)) test(`${id}, ${goal}: the good plan gets 3 stars, the bad one at most 1 and says why`, () => {
    for (const p of [bad, good]) assert.deepEqual(checkPlan(p).errors, []);
    const g = go(good).result, b = go(bad).result;
    assert.equal(g.stars, 3, g.advice);
    assert.ok(b.stars <= 1); assert.ok(b.advice.length > 20);
    for (const c of [...g.causes, ...b.causes]) { assert.ok(c.text.length > 10 && !/undefined|NaN|null/.test(c.text), c.text); for (const m of c.members) assert.ok(ids.has(m)); }
  });
}

test('brick-house: charges on walls that only divide rooms are named', () => {
  const r = go(levelExamples['brick-house'].footprint.bad).result;
  assert.equal(r.how, 'stands'); assert.match(r.advice, /only divide rooms/); assert.match(r.causes[0].text, /changed nothing/);
});

test('a neighbour with a list of goals is only there in those', () => {
  const { footprint, away } = levelExamples['brick-house'];
  assert.equal(go(footprint.good).result.neighbours.length, 2);
  assert.deepEqual(go(away.good).result.neighbours.map((n) => n.id), ['school']);
});
