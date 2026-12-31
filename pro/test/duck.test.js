// The giant rubber duck: a pure path over time, four landings, then it sits. The same plan falls the same way.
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

test('duck: the same plan twice, bit for bit', () => {
  const level = LEVELS.find((l) => l.id === 'harbour');
  assert.equal(run(level, [{ kind: 'duck' }]).hash, run(level, [{ kind: 'duck' }]).hash);
  assert.deepEqual(TOYS, ['wrecker', 'cat', 'ufo', 'tornado', 'foot', 'duck']);
});

test('duck: at is continuous, squash in range, ends beside the house', () => {
  for (const level of LEVELS) {
    const b = level.building(), o = plot('duck', b), H = b.grid.levels.at(-1), { x: gx, z: gz } = b.grid;
    assert.equal(o.lands.length, 4);
    assert.equal(o.tall, H + 20);
    assert.ok(o.radius >= 7 && o.radius <= 15, `${level.id} radius`);
    assert.ok(o.at(o.lands[0])[0] - gx[0] > 0.3 * (gx.at(-1) - gx[0]) - 1 && o.at(o.lands[0])[0] - gx[0] < 0.4 * (gx.at(-1) - gx[0]) + 1, `${level.id} first landing x`);
    assert.deepEqual(o.at(o.end), o.at(o.end + 9), `${level.id} stays`);
    let prev = o.at(0);
    for (let k = 1; k <= Math.round(o.end * 60); k++) {
      const t = k / 60, a = o.at(t);
      assert.ok(Math.hypot(...a.map((v, i) => v - prev[i])) <= 1, `${level.id} at ${t}`);
      assert.ok(o.squash(t) >= 0 && o.squash(t) <= 0.35, `${level.id} squash ${t}`);
      prev = a;
    }
    const end = o.at(o.end);
    assert.ok(end[0] < gx[0] - o.radius * 0.5, `${level.id} left of the house`);
    assert.ok(Math.abs(end[1] - o.radius) < 1e-9, `${level.id} on the ground`);
    for (const n of b.neighbours) assert.ok(n.x1 <= end[0] - o.radius || n.x0 >= end[0] + o.radius || n.z0 >= end[2] + o.radius || n.z1 <= end[2] - o.radius, `${level.id} not in ${n.id}`);
    assert.ok(end[2] < gz[0], `${level.id} behind the house`);
    assert.ok(Math.abs(o.turn(o.end) - 0.35) < 1e-9, `${level.id} turn ends at 0.35`);
  }
});

for (const id of ['harbour', 'brick', 'robot']) test(`duck alone: ${id}`, () => {
  const level = LEVELS.find((l) => l.id === id), b = level.building(), r = run(level, [{ kind: 'duck' }]);
  const m = measure(b, r, chaosJob(level).goal, level.floors);
  assert.ok(m.fallenPct > 50, `${m.fallenPct}% down`);
});

test('duck alone: at least 35% down for every level', () => {
  for (const level of LEVELS) {
    const b = level.building(), r = run(level, [{ kind: 'duck' }]);
    const m = measure(b, r, chaosJob(level).goal, level.floors);
    assert.ok(m.fallenPct > 35, `${level.id}: ${m.fallenPct}% down`);
  }
});

test('duck: the stand-in builds in node, visible after the end', () => {
  const b = LEVELS[0].building(), r = plot('duck', b), m = MAKERS.duck(r, 20, { domElement: { height: 900 } });
  let tris = 0;
  m.group.traverse((o) => { if (!o.isMesh) return; const g = o.geometry; tris += g.index ? g.index.count / 3 : g.attributes.position.count / 3; for (let i = 0; i < g.attributes.position.count; i++) assert.ok(Number.isFinite(g.attributes.position.getX(i) + g.attributes.position.getY(i) + g.attributes.position.getZ(i)), 'NaN in the model'); });
  assert.ok(tris < 120000, `${tris} triangles`);
  m.pose(0); assert.equal(m.group.visible, false);
  for (const t of [0.5, r.lands[0], r.end]) { m.pose(t); assert.ok(m.group.visible, `visible at ${t}`); }
  m.pose(r.end + 9); assert.ok(m.group.visible, 'visible after the end');
  assert.ok(Math.hypot(...m.group.position.toArray().map((v, i) => v - r.at(r.end)[i])) < 1, 'at the end');
});
