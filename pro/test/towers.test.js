// The Dominoes and The Bowling Pins: only the first tower is charged, the others are knocked over one by the next.
import assert from 'node:assert/strict';
import test from 'node:test';
import { createRun, getBuilding, levelPlans, loadSim } from '../src/sim/index.js';
import { ODD } from '../src/game/odd.js';
import { measure, planTip } from '../src/game/report.js';

await loadSim();
const fall = (plan) => { const run = createRun(plan); while (!run.done) run.advance(200); return run; };
const starts = (run) => run.houses.map((h) => h.log.find((l) => l.type === 'release')?.tick ?? null);
for (const id of ['the-dominoes', 'the-pins']) {
  const b = getBuilding(id), [[goal, plans]] = Object.entries(levelPlans[id]);
  test(`${id}: stands for five seconds, at most 430 pieces, every member and body in the tower it belongs to`, () => {
    assert.ok(b.bodies.length <= 430);
    const run = fall({ building: id, goal, prep: [], charges: [] });
    assert.equal(run.result.fallenPct, 0);
    assert.deepEqual(starts(run), b.towers.map(() => null));
    for (const m of b.members) assert.equal(b.bodies[m.body].id, m.id);
    for (const t of b.towers) { t.members.forEach((m, i) => assert.equal(b.members[t.members0 + i].id, m.id)); t.bodies.forEach((o, i) => assert.equal(b.bodies[t.bodies0 + i].id, o.id)); }
    const late = fall({ building: id, goal, prep: [], charges: [{ id: b.towers[0].members[0].id, type: 'cut', delay: 5 }] }); // one leg less after five seconds: it still stands
    assert.equal(late.result.fallenPct < 2, true);
  });
  test(`${id}: the plan of the rings brings all down, one after the other, the first hit within two seconds`, () => {
    for (const [name, plan] of [...plans.good, ...plans.second]) {
      const run = fall(plan), at = starts(run);
      assert.ok(run.result.stars >= 2, `${name}: ${run.result.stars} stars`);
      assert.ok(at.every(Boolean), name);
      run.houses.slice(1).forEach((h, k) => assert.ok(h.knock.tick && h.knock.tick <= at[k + 1], `${name}: tower ${k + 2} is hit before it lets go`));
      if (id === 'the-dominoes') for (let k = 1; k < at.length; k++) { assert.ok(at[k] > at[k - 1] + 12, `${name}: ${at}`); assert.equal(run.houses[k].knock.by, k - 1); }
      assert.ok(Math.min(...run.houses.slice(1).map((h) => h.knock.tick)) - run.fireTick < 120);
    }
  });
  test(`${id}: the bad plans fail, and the tip says why`, () => {
    const lv = ODD.find((l) => l.building().id === id), [job] = lv.jobs, want = { obvious: 'once', few: 'few', wrong: 'wrong' };
    for (const [k, why] of Object.entries(want)) {
      const [name, plan] = plans[k][0], run = fall(plan);
      assert.ok(run.result.stars <= 1, name);
      assert.equal(run.result.towers.why, why, name);
      const tip = planTip({ building: b, job, plan, fired: plan, res: run.result, m: measure(b, run, goal, lv.floors), s: { stars: 0, goal: false, clean: false, wish: false }, misses: 1 });
      assert.equal(tip.kind, `towers_${why}`);
      assert.match(tip.text, /first, then/);
    }
    if (plans.wrong[1]) assert.equal(fall(plans.wrong[1][1]).result.towers.why, 'middle');
  });
}
test('chaos mode: the bowling ball makes a strike', () => {
  const run = fall({ building: 'the-pins', goal: 'footprint', prep: [], charges: [], chaos: { rocks: [{ kind: 'ball' }] } });
  assert.equal(starts(run).filter(Boolean).length, 6);
});
