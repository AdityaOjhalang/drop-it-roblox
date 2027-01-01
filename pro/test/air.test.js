import assert from 'node:assert/strict';
import test from 'node:test';
import { createRun, examples, getBuilding, levelExamples, loadSim } from '../src/sim/index.js';
import { air } from './air.js';

await loadSim();
const go = (plan) => { const run = createRun(plan); while (!run.done) run.advance(50); return run; };
const plans = Object.entries(examples).concat(Object.entries(levelExamples).flatMap(([b, goals]) => Object.entries(goals).flatMap(([g, o]) => Object.entries(o).map(([k, p]) => [`${b}, ${g}, ${k}`, p]))));

for (const [name, p] of plans) test(`${name}: at the end nothing floats`, () => {
  const run = go(p), { floating, open } = air(p, run), r = run.result;
  if (p.building === 'the-tee') return; // the ball counts there, and the rubble may lie anywhere
  assert.deepEqual(floating, []);
  const B = getBuilding(p.building), slabs = B.bodies.filter((b) => b.kind === 'slab').length;
  // the plates of the Glass Tower are 8 m wide, those over the hall of the theatre 21 m: they bridge more of the rubble
  if (r.stars === 3) assert.ok(open.length <= (['glass-tower', 'old-theatre'].includes(p.building) ? 0.15 : 0.12) * slabs, `${open.length} of ${slabs} plates still look like a storey`);
});

test('numbers above 200 % are not shown, and the core is only named when it towers over the pile', () => {
  for (const [name, p] of plans) {
    const run = go(p), text = [run.result.title, run.result.advice, ...run.result.causes.map((c) => c.text)].join(' ');
    for (const m of text.matchAll(/(\d+) %/g)) assert.ok(+m[1] <= 200, `${name}: ${m[0]}`);
    if (!/still lean on it/.test(text)) continue;
    const pose = run.pose(run.ticks), B = getBuilding(p.building);
    assert.ok(B.bodies.filter((b, i) => b.kind === 'slab' && pose[i * 7 + 1] > B.grid.levels[2]).length > 1, name);
  }
});

test('every member has a short name that can be spoken', () => {
  for (const id of ['harbour-house', 'brick-house', 'pencil-office', 'glass-tower']) for (const m of getBuilding(id).members) assert.ok(m.name.startsWith(m.short) && !/-\d/.test(m.short), m.short);
});
