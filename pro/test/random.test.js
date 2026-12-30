// The surprise building of the chaos mode: every number gives a house that can be built, stands by itself and can be wrecked.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { chaosJob, damage, everywhere } from '../src/game/chaos.js';
import { findLevel } from '../src/game/levels.js';
import { measure } from '../src/game/report.js';
import { createState } from '../src/game/state.js';
import { guest, invite } from '../src/game/surprise.js';
import { draw, FAMILIES, familyOf, randomTable, stands } from '../src/sim/buildings/random.js';
import { MORE } from '../src/sim/buildings/random-more.js';
import * as sim from '../src/sim/index.js';

await sim.loadSim();
const fire = (charges) => { const run = sim.createRun({ building: 'random', goal: 'footprint', prep: [], charges, chaos: { rocks: [], moon: false } }); while (!run.done) run.advance(500); return run; };
// two numbers of each new kind: 7 * (kind + 8) and 7 * (kind + 16) are of that kind
const newSeeds = Object.keys(MORE).flatMap((_, k) => [7 * (k + 8), 7 * (k + 16)]);
const seeds = [...Array.from({ length: 60 }, (_, i) => (i * 1657 + 48213) % 99999 + 1), ...newSeeds], kinds = new Set(), looks = new Set();

for (const no of seeds) test(`surprise building ${no}`, () => {
  const level = invite(no), b = level.building(), S = b.grid.storeys, slabs = new Map(b.bodies.filter((o) => o.kind === 'slab').map((o) => [o.id, o])), name = `${level.name} (${familyOf(level.no)}, ${level.no})`;
  kinds.add(familyOf(level.no)); looks.add(JSON.stringify(b.shape));
  assert.deepEqual(randomTable(level.no), randomTable(no), 'the same number is the same house, and the number shown leads to it');
  assert.ok(S >= 5 && S <= 14 && b.bodies.length <= 434, `${name}: ${S} floors, ${b.bodies.length} pieces`);
  assert.ok(b.shape[0].from === 0 && b.shape.every((o) => o.parts.length), name);
  // what is bolted on hangs at a floor that is there, and stays near the house
  for (const [s, [i, j], [x0, y0, z0, x1, y1, z1]] of b.look.extras) { assert.ok(slabs.has(`F${s + 1}-${b.grid.letters[i]}${b.grid.numbers[j]}`), name); assert.ok(x0 < x1 && y0 < y1 && z0 < z1 && y0 >= 0 && x0 > b.grid.x[0] - 5 && x1 < b.grid.x.at(-1) + 5, name); }
  // nothing fired: after 5 seconds every piece is where it was
  const still = fire([]), from = still.pose(0), to = still.pose(Math.min(still.ticks, still.fireTick + 300)), away = b.bodies.map((_, i) => Math.hypot(...[0, 1, 2].map((k) => from[i * 7 + k] - to[i * 7 + k])));
  assert.ok(Math.max(...away) < 0.02 && !still.events.some((e) => e.type !== 'settled'), `${name} stands still: ${Math.max(...away)} m, ${still.events.map((e) => e.type)}`);
  // MEGA everywhere brings it down, the same way twice
  const all = everywhere(b, 120, () => 0.5).map((c) => ({ id: c.id, type: 'mega', delay: Math.round(c.no * 2) / 10 })), run = fire(all), m = measure(b, run, 'footprint', level.floors), d = damage(b, run, m, 0);
  assert.ok(run.result.fallenPct > 80 || m.fallenPct > 80, `${name} comes down: ${m.fallenPct} %`);
  assert.ok(d.share > 0.8, `${name}: ${d.share}`);
  if (no % 6 === 0) assert.equal(fire(all).hash, run.hash);
});
test('surprise building: all kinds of shapes, hardly one twice', () => { assert.equal(kinds.size, Object.keys(FAMILIES).length + Object.keys(MORE).length); assert.ok(looks.size > 45, `${looks.size} shapes`); });
test('surprise building: numbers that are not divided by 7 are the same house as before, the look aside', () => {
  const nos = [];
  for (let no = 1; nos.length < 300; no++) { if (no % 7) { const t = draw(no); if (t && stands(t)) nos.push(no); } }
  const hashes = nos.map((no) => { const { look, ...t } = randomTable(no); return createHash('sha256').update(JSON.stringify(t)).digest('hex'); });
  assert.equal(createHash('sha256').update(JSON.stringify(hashes)).digest('hex'), '46b8656fabaf6f1f820d8aaeae463daab19a7573ff1fc71f52a38e0531587774');
});
test('surprise building: most numbers of each new kind stand, and two of one kind differ', () => {
  for (const [k, kind] of Object.keys(MORE).entries()) {
    const nos = [];
    for (let q = k || 8; nos.length < 100; q += 8) nos.push(7 * q);
    assert.equal(familyOf(nos[0]), kind);
    const stood = nos.filter((no) => { const t = draw(no); return t && stands(t); }).length;
    assert.ok(stood >= 70, `${kind}: ${stood} of 100 stand`);
    const shapes = new Set(nos.slice(0, 10).map((no) => JSON.stringify(draw(no).shape)));
    assert.ok(shapes.size > 1, `${kind}: two numbers are not the same shape`);
  }
});
test('surprise building: the save keeps the number, the record and one plan', () => {
  let kept = null; const store = { getItem: () => kept, setItem: (_, v) => { kept = v; } }, state = createState(store);
  const a = state.roll(48213); assert.ok(state.setJob('random', 'chaos')); assert.equal(state.level, a); assert.equal(state.job, chaosJob(a));
  state.plan.charges.push({ id: a.building().members[0].id, type: 'mega', no: 1 }); state.hurt(500); state.record(state.key, 500);
  const again = createState(store); assert.equal(again.level.no, a.no); assert.equal(again.level.name, a.name); assert.equal(again.plan.charges.length, 1); assert.equal(again.here, 500);
  const b = again.roll(); assert.notEqual(familyOf(b.no), familyOf(a.no)); assert.equal(again.plan.charges.length, 0); assert.equal(again.here, 0); assert.equal(again.best('random:chaos').damage, 500);
  again.wipe(); assert.equal(guest(), null); assert.equal(findLevel('random').id, 'harbour');
});
