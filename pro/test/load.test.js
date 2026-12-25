import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { addBuilding, checkPlan, createRun, examples, getBuilding, liveUse, loadSim, previewPrep } from '../src/sim/index.js';
import { few, fold, noCore } from '../src/sim/examples.js';
import harbour from '../src/sim/buildings/harbour-house.js';

await loadSim();
const B = getBuilding();
const go = (plan) => { const run = createRun(plan); while (!run.done) run.advance(50); return run; };

test('untouched: all members are used, none above 60 %, nothing is loose', () => {
  const { use, loose } = liveUse();
  for (const m of B.members) if (m.kind !== 'partition') assert.ok(use[m.id] > 0 && use[m.id] <= 0.6, `${m.id} ${use[m.id]}`);
  assert.deepEqual(loose, []);
});

test('no weight gets lost: the ground floor carries everything above it', () => {
  const { use } = liveUse();
  const carried = B.members.filter((m) => m.storey === 0 && m.strength).reduce((s, m) => s + Math.max(0, use[m.id]) * m.strength * (m.kind === 'core' ? 1.25 : 1), 0);
  const above = B.bodies.filter((b) => b.kind === 'slab' || (b.storey > 0)).reduce((s, b) => s + b.mass, 0);
  assert.ok(Math.abs(carried - above) < 1, `${carried} against ${above}`);
});

test('preparation moves load and warns before it is too much', () => {
  const p = previewPrep({ prep: [] }, { id: 'WA-0', action: 'remove' });
  assert.ok(p.moved['A2-0'] > 0.1 && p.moved['A2-0'] > p.moved['C2-0']);
  assert.equal(checkPlan({ prep: [], charges: [] }).warning, 'safe');
  const much = B.members.filter((m) => m.storey === 0 && m.prep.includes('weaken')).map((m) => ({ id: m.id, action: 'weaken' }));
  much.push({ id: 'S-0', action: 'remove' });
  assert.notEqual(checkPlan({ prep: much, charges: [] }).warning, 'safe');
});

test('a building that is prepared too much falls before the first charge', () => {
  const plan = { prep: [{ id: 'WA-0', action: 'remove' }, ...B.members.filter((m) => m.storey === 0 && m.kind === 'column').map((m) => ({ id: m.id, action: 'weaken' }))], charges: [] };
  const c = checkPlan(plan), r = go(plan).result;
  assert.equal(c.warning === 'falls', r.early, `${c.warning} ${r.early}`);
});

test('plan errors are readable', () => {
  const c = checkPlan({ prep: [{ id: 'B2-0', action: 'remove' }], charges: [{ id: 'X9-0', type: 'cut', delay: 0 }, { id: 'B2-0', type: 'cut', delay: 0.15 }] });
  assert.equal(c.ok, false); assert.equal(c.errors.length, 3);
  assert.throws(() => createRun({ prep: [], charges: [{ id: 'X9-0', type: 'cut', delay: 0 }] }));
});

test('same plan, same run: in any order and any slice size', () => {
  const p = examples.carpark, a = go(p), b = createRun({ ...p, prep: [...p.prep].reverse(), charges: [...p.charges].reverse() });
  while (!b.done) b.advance(1);
  assert.equal(a.hash, b.hash); assert.deepEqual(a.result, b.result);
});

test('the ideas give different results', () => {
  assert.equal(go({ prep: [], charges: [] }).result.how, 'stands');
  assert.equal(go(few()).result.how, 'stands');
  assert.equal(go(fold()).result.how, 'folded');
  const lay = go(examples.carpark).result; assert.equal(lay.how, 'laid'); assert.equal(lay.side, 'z+');
  const core = go(noCore()).result; assert.equal(core.how, 'turned'); assert.ok(core.causes.some((c) => c.members.includes('K1-0') && /still stood/.test(c.text)));
  const bad = go(examples.allAtOnce).result, good = go(examples.middleFirst).result;
  assert.ok(bad.stars < good.stars && bad.shock > good.shock && bad.neighbours[0].hit > good.neighbours[0].hit);
});

test('causes and events point at real things', () => {
  const run = go(examples.allAtOnce), ids = new Set(B.members.map((m) => m.id));
  for (const c of run.result.causes) { assert.ok(c.text.length > 10 && !/undefined|NaN/.test(c.text), c.text); for (const id of c.members) assert.ok(ids.has(id)); }
  for (let i = 1; i < run.events.length; i++) assert.ok(run.events[i].tick >= run.events[i - 1].tick);
  for (const v of run.pose(run.ticks)) assert.ok(Number.isFinite(v));
});

test('the load rules use plain arithmetic only, and the table is plain data', () => {
  for (const f of ['load', 'building', 'run', 'explain', 'plan']) assert.doesNotMatch(readFileSync(new URL(`../src/sim/${f}.js`, import.meta.url), 'utf8'), /Math\.(random|sin|cos|tan|exp|pow|log|hypot|atan2)|Date\./);
  assert.doesNotMatch(readFileSync(new URL('../src/sim/load.js', import.meta.url), 'utf8'), /rapier/i);
  assert.deepEqual(JSON.parse(JSON.stringify(harbour)), harbour);
});

test('a brick house without columns runs with the same rules', () => {
  const walls = [];
  for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) walls.push({ id: `W${'ABCD'[i]}${j + 1}`, name: `Wall ${'ABCD'[i]}${j + 1}`, from: [i, j], to: [i, j + 1], strength: 150, thick: 0.4, mass: 9 });
  addBuilding({ ...harbour, id: 'brick', columns: null, cores: [], walls, partitions: [], grid: { ...harbour.grid, x: [-7.5, -2.5, 2.5, 7.5], z: [-5, 0, 5], letters: ['A', 'B', 'C', 'D'], numbers: ['1', '2', '3'], storeys: 4 } });
  assert.equal(go({ building: 'brick', prep: [], charges: [] }).result.how, 'stands');
  const r = go({ building: 'brick', prep: [], charges: walls.map((w) => ({ id: `${w.id}-0`, type: 'cut', delay: /B|C/.test(w.id) ? 0 : 0.6 })) }).result;
  assert.ok(r.fallenPct > 80, `${r.how} ${r.fallenPct}`);
});
