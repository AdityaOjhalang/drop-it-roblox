// The best moment: it lies in the fall, its camera stands free, and its word is true.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { best, shotOf, word } from '../src/feel/moment.js';
import { chaosJob } from '../src/game/chaos.js';
import { LEVELS } from '../src/game/levels.js';
import { measure } from '../src/game/report.js';
import * as sim from '../src/sim/index.js';

await sim.loadSim();
const flat = { x0: -170, z0: -130, w: 340, h: 340, unit: 0.25, data: new Uint8Array(340 * 340) }; // an empty field
for (const level of LEVELS) test(`best moment: ${level.name}`, () => {
  const b = level.building(), goal = chaosJob(level).goal, low = b.members.filter((m) => m.storey === 0 && m.charges && m.kind !== 'ramp');
  const fall = (charges, rocks = []) => { const run = sim.createRun({ building: b.id, goal, prep: [], charges, chaos: { rocks } }); while (!run.done) run.advance(500); const m = measure(b, run, goal, level.floors); return { run, m, o: best(b, run, m.neighbourHits) }; };
  const mega = fall(low.filter((_, i) => i % 3 === 0).map((m) => ({ id: m.id, type: 'mega', delay: 0 }))), meteor = fall([], [{ kind: 'meteor' }]), one = fall([{ id: low[0].id, type: 'cut', delay: 0 }]);
  for (const { run, m, o } of [mega, meteor, one]) {
    assert.ok(o.tick > run.fireTick && o.tick <= run.ticks, `tick ${o.tick} of ${run.ticks}`);
    const hurt = m.neighbourHits.some((n) => n.hit > 0.1), w = word(m, run, o);
    assert.equal(w === 'STILL STANDING?', m.fallenPct < 3 && !hurt);
    if (w === 'OOPS') assert.ok(hurt);
    if (['FLATTENED', 'TIMBER!', 'DOWN!', 'STRIKE!'].includes(w)) assert.ok(m.fallenPct > 90);
    for (const aspect of [16 / 9, 390 / 844]) for (const k of [0, 1]) {
      const c = shotOf(b, run, o, flat, aspect)(k);
      assert.ok([...c.pos, ...c.at, c.fov].every(Number.isFinite) && c.pos[1] >= 2 && c.fov > 20 && c.fov < 90, JSON.stringify(c));
    }
  }
  assert.equal(meteor.o.kind, 'meteor');
});
