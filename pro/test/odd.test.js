import assert from 'node:assert/strict';
import test from 'node:test';
import { createRun, levelPlans, loadSim } from '../src/sim/index.js';
import { ODD } from '../src/game/odd.js';
import { numbered } from '../src/game/order.js';

await loadSim();
for (const { id, building, jobs } of ODD) {
  const b = building(), nz = b.grid.z.length, N = b.grid.x.length * nz;
  test(`${id}: no column where nothing is built, a floor under every room and a roof or a room over every floor`, () => {
    const slab = new Set(b.bodies.filter((o) => o.kind === 'slab').map((o) => o.id)), room = new Set(b.rooms.map((o) => o.id));
    for (const m of b.members) assert.ok(!b.bare[m.storey * N + m.nodes[0]], m.id);
    for (const r of b.rooms) {
      const [, s, bay] = r.id.match(/^R(\d+)-(.+)$/);
      assert.ok(slab.has(`F${+s + 1}-${bay}`), `ceiling of ${r.id}`);
      if (+s) assert.ok(slab.has(`F${s}-${bay}`), `floor of ${r.id}`);
    }
    for (const o of b.bodies.filter((o) => o.kind === 'slab')) assert.equal(o.open, !room.has(`R${o.storey + 1}-${o.id.split('-')[1]}`), o.id);
  });
  for (const job of jobs) test(`${id}, ${job.id}: the yellow rings win, at the pace of the game and a little faster or slower`, () => {
    for (const gap of [0.4, 0.5, 0.6]) {
      const charges = numbered(b, job.spots.flatMap((ids, i) => ids.map((c) => ({ id: c, type: 'cut', no: i + 1 }))), { gap }), run = createRun({ building: b.id, goal: job.goal, prep: [], charges: charges.map(({ id: c, type, base }) => ({ id: c, type, delay: base })) });
      while (!run.done) run.advance(50);
      assert.ok(run.result.stars >= 2, `${gap} s: ${run.result.stars} stars, ${run.result.inZonePct} %`);
    }
    assert.ok(job.wishMet({ charges: job.spots.flat().length }));
  });
}
for (const id of ODD.map((l) => l.building().id)) test(`${id}: the wrong side first, too few or all at once does not win`, () => {
  for (const { obvious, few = [], wrong = [], hinge = [] } of Object.values(levelPlans[id])) for (const [name, plan] of [...obvious, ...few, ...wrong, ...hinge]) {
    const run = createRun(plan);
    while (!run.done) run.advance(50);
    assert.ok(run.result.stars <= 1, `${name}: ${run.result.stars} stars`);
  }
});
