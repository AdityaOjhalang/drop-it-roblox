// The dust of a fall, as numbers: it never thins and comes back, and all of the planned dust fits into the volume.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRun, examples, getBuilding, levelExamples, loadSim } from '../src/sim/index.js';
import { dustAt, planDust } from '../src/look/dust/plan.js';
import { harbourHouse } from '../src/look/harbour.js';

const PLANS = {
  harbour: { ...examples.foldWell }, brick: levelExamples['brick-house'].footprint.good,
  pencil: levelExamples['pencil-office'].strip.good, glass: levelExamples['glass-tower']['sections-down'].good,
};
const MOST = 2048; // as in src/look/dust/volume.js

await loadSim();
for (const [name, p] of Object.entries(PLANS)) {
  test(`dust of ${name}: no dip within the fall`, () => {
    const run = createRun(p);
    while (!run.done) run.advance(50);
    const d = planDust(run, harbourHouse(getBuilding(p.building)), () => false), q = {}, seen = [];
    for (let k = run.fireTick ?? 0; k <= run.ticks + 120; k += 6) {
      let sum = 0, n = 0;
      for (const o of d.list) if (o.layer !== 5 && dustAt(o, k / 60, false, q, d)) { sum += q.a * q.r * q.r; n++; }
      assert.ok(n <= MOST, `${n} planned items at tick ${k}`);
      seen.push([k, sum]);
    }
    const top = Math.max(...seen.map((s) => s[1]));
    let before = 0;
    seen.forEach(([k, v], i) => {
      before = Math.max(before, v);
      const after = Math.max(...seen.slice(i).map((s) => s[1])), floor = Math.min(before, after);
      if (floor > top * 0.05) assert.ok(v > floor * 0.8, `tick ${k}: ${v.toFixed(0)} between ${before.toFixed(0)} and ${after.toFixed(0)}`);
    });
  });
}
