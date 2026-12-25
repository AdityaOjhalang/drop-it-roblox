import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { addBuilding, checkPlan, createRun, examples, getBuilding, liveUse, loadSim, previewPrep } from '../src/sim/index.js';
import { few, fold, noCore } from '../src/sim/examples.js';
import { createLoad } from '../src/sim/load.js';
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

// ground floor or others, in rings around a point (column A = 0, row 1 = 1)
const rings = (cx, cz, step, floors, leave = '') => ({ goal: 'footprint', prep: [], charges: B.members.filter((m) => floors.includes(m.storey) && ['column', 'core'].includes(m.kind) && !leave.includes(m.id[0])).flatMap((m) => {
  const core = m.kind === 'core', x = core ? 3.5 : 'ABCDEF'.indexOf(m.id[0]), z = core ? 2.5 : +m.id[1];
  const c = { id: m.id, type: 'cut', delay: Math.round(Math.min(6, Math.hypot(x - cx, (z - cz) * 0.7) * step + floors.indexOf(m.storey) * 0.3) * 10) / 10 };
  return core ? [c, c] : [c];
}) });
const words = (r) => [r.title, r.advice, ...r.causes.map((c) => c.text)].join(' ');

test('it only lay down if the weight left its old outline, and the reason comes from what failed first', () => {
  const slid = go(rings(3.3, 2.5, 0.4, [0, 2], 'F')).result;
  assert.ok(Math.abs(slid.move[0]) > 0.17 * 19.2 && slid.inZonePct > 80, `${slid.move} ${slid.inZonePct}`);
  assert.notEqual(slid.how, 'laid'); assert.doesNotMatch(words(slid), /lay down|turned over the last/);
  const laid = go(examples.carpark).result;
  assert.equal(laid.how, 'laid'); assert.equal(laid.first, 'z+'); assert.match(words(laid), /supports at the front were already gone/);
  assert.equal(go(examples.middleFirst).result.first, 'middle');
});

test('only the 2nd floor charged: the floors below are named, not the core', () => {
  const r = go(rings(2.3, 1.9, 0.7, [2])).result;
  assert.equal(r.how, 'partly'); assert.match(r.title, /ground floor and the 1st floor still stand/); assert.match(r.advice, /ground floor/);
  assert.doesNotMatch(words(r), /core still|hangs on/i);
});

test('a tall block without any support left is not called supported', () => {
  const r = go(rings(0.2, 1.2, 1.1, [0], 'F')).result;
  assert.equal(r.how, 'tall'); assert.ok(r.heightLeftPct > 80); assert.deepEqual(r.standing.filter((id) => id.endsWith('-0')), []);
  assert.match(r.advice, /No support is left on the ground floor/); assert.doesNotMatch(words(r), /still has supports/);
});

test('floors hang on the core only if they are tied to it and lie high', () => {
  for (const p of [examples.middleFirst, examples.foldWell, examples.allAtOnce]) {
    const run = createRun(p); while (!run.done) run.advance(50);
    if (!/still hang on it/.test(words(run.result))) continue;
    const pose = run.pose(run.ticks);
    assert.ok(B.bodies.some((b, i) => b.kind === 'slab' && pose[i * 7 + 1] > 3.2), 'no floor lies higher than one storey');
  }
});

test('all times in the explanation count from the same moment, also when it falls early', () => {
  const weak = ['B2', 'C2', 'B3', 'C3', 'D1', 'E1', 'D4', 'E4', 'B1', 'C1'].map((c) => ({ id: `${c}-0`, action: 'weaken' }));
  const plan = { goal: 'footprint', prep: [{ id: 'S-0', action: 'remove' }, { id: 'K1-0', action: 'weaken' }, { id: 'K2-0', action: 'weaken' }, ...weak], charges: [{ id: 'A1-5', type: 'cut', delay: 0 }] };
  const run = go(plan); assert.equal(run.result.early, true);
  for (const c of run.result.causes) {
    assert.ok(c.tick >= run.fireTick);
    const m = /(\d+\.\d) s after the first one/.exec(c.text);
    if (m) assert.ok(+m[1] <= (c.tick - run.fireTick) / 60 + 0.051, `${c.text} at ${(c.tick - run.fireTick) / 60}`);
    const torn = /at (\d+\.\d) s and slid/.exec(c.text);
    if (torn) assert.ok(run.log.some((l) => l.type === 'tear' && l.tick <= c.tick && Math.abs((l.tick - run.fireTick) / 60 - torn[1]) <= 0.051), c.text);
  }
  assert.ok(run.result.causes.some((c) => /after the first one/.test(c.text)));
});

test('a partition never takes load', () => {
  const load = createLoad(B), walls = B.members.map((m, i) => i).filter((i) => B.members[i].kind === 'partition');
  for (const id of ['B2-0', 'C2-0', 'B3-0']) { load.gone[B.index.get(id)] = 1; load.flow(); for (const i of walls) assert.equal(load.carries[i], 0); }
});

test('a neighbour that was hit knows by what, when and why', () => {
  const r = go(examples.allAtOnce).result, hit = r.neighbours.find((n) => n.hit > 0.1), { first } = hit;
  assert.ok(B.bodies[first.body]); assert.equal(first.member, B.bodies[first.body].member);
  assert.ok(r.causes.some((c) => c.tick === first.tick && c.text === first.text));
  assert.equal(go(examples.carpark).result.neighbours[0].first, null);
});
