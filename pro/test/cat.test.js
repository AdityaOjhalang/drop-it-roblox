// The giant cat: a pure path over time, a soft pat, then a swipe. The same plan falls the same way.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as sim from '../src/sim/index.js';
import { LEVELS } from '../src/game/levels.js';
import { chaosJob } from '../src/game/chaos.js';
import { measure } from '../src/game/report.js';
import { plot, TOYS } from '../src/sim/toys.js';
import { MAKERS } from '../src/look/toys.js';

await sim.loadSim();
const run = (level, rocks) => { const r = sim.createRun({ building: level.building().id, goal: chaosJob(level).goal, prep: [], charges: [], chaos: { rocks } }); while (!r.done) r.advance(500); return r; };

test('cat: the same plan twice, bit for bit', () => {
  const level = LEVELS.find((l) => l.id === 'harbour');
  assert.equal(run(level, [{ kind: 'cat' }]).hash, run(level, [{ kind: 'cat' }]).hash);
  assert.deepEqual(TOYS, ['wrecker', 'cat', 'ufo', 'tornado', 'foot', 'duck']);
});

test('cat: at and head are continuous', () => {
  for (const level of LEVELS) {
    const o = plot('cat', level.building());
    assert.equal(o.end, 5.4); assert.deepEqual(o.swipe, [2.8, 3.4]); assert.deepEqual(o.pat, [1.5, 1.9]);
    let prevAt = o.at(0), prevHead = o.head(0);
    for (let k = 1; k <= Math.round(o.end * 60); k++) {
      const t = k / 60, a = o.at(t), h = o.head(t), limit = t >= 2.8 ? 2 : 1;
      assert.ok(Math.hypot(...a.map((v, i) => v - prevAt[i])) <= limit, `${level.id} at ${t}`);
      assert.ok(Math.hypot(...h.map((v, i) => v - prevHead[i])) <= 2, `${level.id} head ${t}`);
      prevAt = a; prevHead = h;
    }
  }
});

for (const id of ['harbour', 'brick', 'robot']) test(`cat alone: ${id}`, () => {
  const level = LEVELS.find((l) => l.id === id), b = level.building(), r = run(level, [{ kind: 'cat' }]);
  const before = r.pose(r.rocks[0].start + Math.round(2.8 * 60) - 1);
  let slabs = 0, fallen = 0;
  b.bodies.forEach((bd, i) => { if (bd.kind !== 'slab') return; slabs += bd.mass; if (bd.pos[1] - before[i * 7 + 1] > 2.2) fallen += bd.mass; });
  assert.ok(fallen / slabs * 100 < 5, `pat: ${fallen / slabs * 100}% down`);
  const m = measure(b, r, chaosJob(level).goal, level.floors);
  assert.ok(m.fallenPct > 50, `${m.fallenPct}% down`);
  const end = r.pose(r.ticks); let mass = 0, dx = 0;
  b.bodies.forEach((bd, i) => { mass += bd.mass; dx += bd.mass * (end[i * 7] - bd.pos[0]); });
  assert.ok(dx / mass < 0, `swipe moves the middle to x-: ${dx / mass}`);
});

test('cat: the model builds in node, under 120,000 triangles, paw on at(t)', () => {
  const b = LEVELS[0].building(), r = plot('cat', b), m = MAKERS.cat(r, 20, { domElement: { height: 900 } });
  let tris = 0;
  m.group.traverse((o) => { if (!o.isMesh) return; const g = o.geometry; tris += g.index ? g.index.count / 3 : g.attributes.position.count / 3; for (let i = 0; i < g.attributes.position.count; i++) assert.ok(Number.isFinite(g.attributes.position.getX(i) + g.attributes.position.getY(i) + g.attributes.position.getZ(i)), 'NaN in the model'); });
  assert.ok(tris < 120000, `${tris} triangles`);
  for (const t of [0.5, 1.7, 3.1, 4]) { m.pose(t); assert.ok(m.group.visible, `visible at ${t}`); assert.ok(Math.hypot(...m.paw.position.toArray().map((v, i) => v - r.at(t)[i])) < 1, `paw at ${t}`); }
  m.pose(0); assert.equal(m.group.visible, false); m.pose(9); assert.equal(m.group.visible, true); // it stays
});
