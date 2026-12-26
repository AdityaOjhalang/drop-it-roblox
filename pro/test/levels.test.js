import assert from 'node:assert/strict';
import test from 'node:test';
import { checkPlan, createRun, examples, getBuilding, levelExamples, levelPlans, liveUse, loadSim } from '../src/sim/index.js';
import { away as layAway, fold as foldBrick } from '../src/sim/examples-brick.js';

await loadSim();
const go = (plan) => { const run = createRun(plan); while (!run.done) run.advance(50); return run; };

for (const [id, goals] of Object.entries(levelExamples)) {
  const B = getBuilding(id), ids = new Set([...B.members.map((m) => m.id), ...(B.fittings?.keys() ?? [])]);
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

test('brick-house, away: a careless stroke still reaches the goal, middle first never does', () => {
  const { away } = getBuilding('brick-house').goals;
  for (const step of [0.4, 0.5, 0.6]) for (const core of [0.9, 1.2, 1.4]) {
    const p = layAway({ step }), r = go({ ...p, charges: p.charges.map((c) => (c.id[0] === 'K' ? { ...c, delay: core } : c)) }).result;
    assert.ok(r.stars >= 2, `${step} s per wall, core ${core} s: ${r.stars} stars, ${r.inZonePct.toFixed(1)} % of ${away.two}`);
  }
  for (const step of [0.4, 0.7, 1]) for (const on of [[0], [0, 3]]) {
    const r = go({ ...foldBrick({ on, step }), goal: 'away' }).result;
    assert.ok(r.stars < 2 && r.inZonePct < away.two - 3, `middle first ${on}, ${step} s: ${r.inZonePct.toFixed(1)} %`);
  }
});

test('the reasons name what went first, and only that', () => {
  const ring = structuredClone(examples.middleFirst);
  for (const c of ring.charges) if (c.id[0] === 'K') c.delay = 0.2;
  assert.match(go(ring).result.causes.map((c) => c.text).join('\n'), /^C2 and C3 went first, in the middle, on the ground floor, then Core back wall and Core front wall within 0\.2 s\./m);
  const tower = go(levelPlans['pencil-office'].sections.good[0][1]).result.causes;
  assert.match(tower[0].text, /^A4, B4, C4 and D4 went first, at the front, on the 5th floor/);
});
