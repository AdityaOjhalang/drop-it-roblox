// Chaos mode: every house can be hit by everything, the same twice, and more force does more damage.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chaosJob, damage, everywhere, surprise } from '../src/game/chaos.js';
import { LEVELS } from '../src/game/levels.js';
import { measure } from '../src/game/report.js';
import { createState } from '../src/game/state.js';
import * as sim from '../src/sim/index.js';

await sim.loadSim();
function wreck(level, charges, chaos) {
  const b = level.building(), goal = chaosJob(level).goal, run = sim.createRun({ building: b.id, goal, prep: [], charges, chaos });
  while (!run.done) run.advance(500);
  return { run, ...damage(b, run, measure(b, run, goal, level.floors), 0) };
}
for (const level of LEVELS) test(`chaos: ${level.name}`, () => {
  const b = level.building(), low = b.members.filter((m) => m.storey === 0 && m.charges && m.kind !== 'ramp'), mid = low[low.length >> 1].id;
  const nothing = wreck(level, [], {}), one = wreck(level, [{ id: mid, type: 'cut', delay: 0 }], {}), mega = wreck(level, low.filter((_, i) => i % 3 === 0).map((m) => ({ id: m.id, type: 'mega', delay: 0 })), {});
  const meteor = wreck(level, [], { rocks: [{ kind: 'meteor' }] }), ball = wreck(level, [], { rocks: [{ kind: 'ball' }] });
  assert.equal(nothing.total, 0);
  assert.ok(mega.share > 0.3 && mega.total > one.total, `mega ${mega.share}`);
  assert.ok(meteor.run.rocks[0].hit > 0, 'the meteor hits');
  assert.ok(ball.run.rocks[0].hit > 0 && ball.total > 0, 'the ball hits');
  assert.equal(wreck(level, [], { rocks: [{ kind: 'meteor' }] }).run.hash, meteor.run.hash);
});
test('chaos: ready plans are possible, and the mode opens nothing', () => {
  for (const level of LEVELS) {
    const b = level.building(), ok = (charges, chaos) => sim.checkPlan({ building: b.id, goal: chaosJob(level).goal, prep: [], charges: charges.map((c) => ({ id: c.id, type: c.type ?? 'cut', delay: 0 })), chaos }).errors;
    assert.deepEqual(ok(everywhere(b), {}), []);
    for (let i = 0; i < 20; i++) { const s = surprise(b); assert.ok(s.charges.length); assert.deepEqual(ok(s.charges, s.chaos), []); }
    assert.ok(!level.jobs.some((j) => j.chaos));
  }
  const state = createState(null);
  assert.equal(state.setJob('glass', 'footprint'), false);
  assert.equal(state.setJob('glass', 'chaos'), true);
  assert.ok(state.job.chaos && state.plan.chaos);
  assert.equal(state.record('glass:chaos', 5000), true); assert.equal(state.record('glass:chaos', 4000), false);
  assert.equal(state.stars('glass:chaos'), 0); assert.equal(state.isUnlocked(state.level), false);
});
