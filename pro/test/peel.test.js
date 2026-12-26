// "Charge everything", the first plan of every new player: the block above the cuts stays one piece. No high building peels from top to bottom.
import test from 'node:test';
import assert from 'node:assert/strict';
import { getBuilding, loadSim } from '../src/sim/index.js';
import { everything, floorsOf, play, split } from '../tools/load-peel.mjs';

await loadSim();
for (const [id, list] of Object.entries(floorsOf)) test(`${id}: all at once on 1, 2 and 3 floors does not peel`, () => {
  const b = getBuilding(id), goal = Object.keys(b.goals)[0], high = b.grid.levels.at(-1), top = b.bodies.map((o, i) => i).filter((i) => b.bodies[i].kind === 'slab' && b.bodies[i].storey === b.grid.storeys - 1);
  for (const storeys of list) {
    const run = play(everything(b, storeys, goal));
    let ticks = 0; // while the block is falling: until the roof has come down almost half
    while (ticks < run.ticks && Math.max(...top.map((i) => run.pose(ticks)[i * 7 + 1])) > high * 0.55) ticks++;
    const s = split({ ticks, pose: run.pose }, b, Math.max(...storeys));
    // one piece of the model may be three floors: so the count goes in steps of three
    assert.ok(s.floors <= 8, `${storeys}: split over ${s.floors} floors at ${s.at.toFixed(1)} s, ${s.seam}`);
    assert.ok(run.result.stars < 2, `${storeys}: ${run.result.stars} stars`);
    run.dispose();
  }
});
