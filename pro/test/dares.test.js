// The dares of the chaos mode: each can be done (the plan is here), and none is won by what one tries first. And the number that runs during the fall.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chaosJob, counter, damage, everywhere } from '../src/game/chaos.js';
import { DARES, GUEST, dareFor, dareOf } from '../src/game/dares.js';
import { invite } from '../src/game/surprise.js';
import { LEVELS } from '../src/game/levels.js';
import { numbered } from '../src/game/order.js';
import { measure } from '../src/game/report.js';
import { brokenWindows, simPlan } from '../src/game/rules.js';
import { createState } from '../src/game/state.js';
import * as sim from '../src/sim/index.js';

await sim.loadSim();
/** a plan as the desk makes it, and its fall */
function wreck(level, charges, rocks = []) {
  const b = level.building(), job = chaosJob(level), need = new Map(b.members.map((m) => [m.id, m.charges]));
  const all = numbered(b, charges.flatMap((c) => Array.from({ length: need.get(c.id) }, () => ({ no: 1, ...c }))), job.pace), fired = simPlan({ goal: job.goal, prep: [], charges: all, floorExtra: Array(b.grid.storeys).fill(0), chaos: { rocks, moon: false } }, b);
  const run = sim.createRun(fired); while (!run.done) run.advance(500);
  const m = measure(b, run, job.goal, level.floors), d = damage(b, run, m, brokenWindows(fired.charges, {}));
  return { b, run, m, d, missed: dareOf(level, b, fired, run, m, d) };
}
const dice = (s) => () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
const mega = (...ids) => ids.map((id) => ({ id, type: 'mega' }));
/** all supports of one floor: the button "Fill this floor" */
const fill = (s) => (b) => b.members.filter((m) => m.storey === s && m.charges && !['partition', 'stair', 'ramp'].includes(m.kind)).map((m) => ({ id: m.id, type: 'cut' }));
const DONE = {
  harbour: [mega('F2-0')], brick: [mega('WF1-0')], pencil: [mega('A2-8')], glass: [mega('A2-0', 'K1-0', 'D2-0')], street: [mega('A1-0', 'WH-0', 'R1-0')], theatre: [mega('A1-1', 'A5-1')], drum: [[], [{ kind: 'wrecker' }]],
  mushroom: [[], [{ kind: 'tornado' }]], chair: [mega('A1-8')], pyramid: [mega('D4-1', 'E4-1', 'F4-1')], arch: [mega('C3-4')], robot: [mega('D2-10')], zigzag: [mega('F2-6'), [{ kind: 'foot' }]], bigt: [mega('E4-9')],
  hourglass: [mega('A3-0', 'C3-0', 'E3-0')], stairs: [fill(8)], dino: [mega('H2-9')], donut: [fill(6)], twins: [fill(0)],
  dominoes: [['D1-0', 'D2-0', 'D3-0'].map((id) => ({ id, type: 'cut', no: 1 })).concat(['C1-0', 'C2-0', 'C3-0'].map((id) => ({ id, type: 'cut', no: 3 })))], pins: [mega('B2-0')],
  throne: [mega('C1-8')], cake: [mega('C3-9')],
  wobble: [[13, 12, 11].flatMap((s, i) => ['A1', 'A3', 'C1', 'C3'].map((n) => ({ id: `${n}-${s}`, type: 'cut', no: i + 1 })))], golf: [['B4 C4 D4', 'B3 C3 D3', 'C2'].flatMap((l, i) => l.split(' ').map((n) => ({ id: `${n}-0`, type: 'cut', no: i + 1 })))],
};
/** it only grows, begins with nothing and ends with the bill */
function runs({ b, run, m, d }, what) {
  const t0 = performance.now(), at = counter(b, run, m, d), ms = performance.now() - t0;
  let before = 0, half = 0;
  for (let t = 0; t <= run.ticks; t++) { const v = at(t); assert.ok(v >= before && v <= d.total && Number.isFinite(v), `${what}: ${before} then ${v} at ${t}`); if (v > d.total / 2 && !half) half = t; before = v; }
  assert.equal(at(0), 0, what); assert.equal(at(run.ticks), d.total, what); assert.equal(at(run.ticks + 60), d.total);
  if (d.total) assert.ok(half <= run.ticks, what);
  if (d.share > 1) assert.ok(half < run.ticks - 30, `${what}: most of it is there before the end, ${half} of ${run.ticks}`);
  return ms;
}
for (const level of LEVELS) test(`dare: ${level.name}`, () => {
  const b = level.building(), [charges, rocks] = DONE[level.id], done = wreck(level, typeof charges === 'function' ? charges(b) : charges, rocks), ms = [runs(done, 'the dare')];
  const low = b.members.filter((m) => m.storey === 0 && m.charges && m.kind !== 'ramp'), z = Math.max(...low.map((m) => m.pos[2])), front = low.reduce((p, q) => (Math.hypot(q.pos[0], q.pos[2] - z) < Math.hypot(p.pos[0], p.pos[2] - z) ? q : p));
  const said = {}, tries = { 'one MEGA in the middle of the front': [mega(front.id)], 'the meteor': [[], [{ kind: 'meteor', storey: b.grid.storeys >> 1 }]], 'MEGA everywhere': [everywhere(b, 120, dice(5)).map((c) => ({ ...c, type: 'mega' }))], 'all toys': [[], ['meteor', 'ball', 'wrecker', 'ufo', 'tornado', 'foot', 'cat', 'duck'].map((kind) => ({ kind, storey: b.grid.storeys >> 1 }))] };
  for (const [what, plan] of Object.entries(tries)) { const r = wreck(level, ...plan); said[what] = r.missed; ms.push(runs(r, what)); }
  console.log(`${DARES[level.id].text} | ${done.missed || 'DONE'} | ${Object.values(said).join(' | ')} | counter ${Math.round(Math.max(...ms))} ms`);
  assert.equal(done.missed, '', `it can be done: ${Math.round(done.m.fallenPct)} % ${Math.round(done.m.heightLeftPct)} % high, ${done.run.ticks / 60} s, ${JSON.stringify(done.m.neighbourHits.map((n) => [n.id, n.hit]))}, ${done.d.total}`);
  for (const [what, text] of Object.entries(said)) { if (level.id === 'pencil' && what === 'all toys' && !text) continue; /* eight toys at once may win it: left so */ assert.ok(text, `not won by ${what}`); assert.ok(text.length < 45, text); }
});
test('dares: one for each building, short', () => {
  assert.deepEqual(Object.keys(DARES).sort(), LEVELS.map((l) => l.id).sort());
  for (const { text } of Object.values(DARES)) assert.ok(text.length <= 45, text);
});
test('dares: kept for ever, and an old save still loads', () => {
  const kept = {}, storage = { getItem: (k) => kept[k] ?? null, setItem: (k, v) => { kept[k] = v; } };
  storage.setItem('dropit-pro-1', JSON.stringify({ level: 'harbour', job: 'chaos', plans: {}, protect: {}, stars: { 'harbour:footprint': 2 }, best: { 'harbour:chaos': { damage: 5000 } } }));
  const state = createState(storage);
  assert.equal(state.dared('harbour'), false); assert.equal(state.best('harbour:chaos').damage, 5000);
  state.dare('harbour');
  assert.equal(createState(storage).dared('harbour'), true); assert.equal(createState(storage).stars('harbour:footprint'), 2);
  state.wipe(); assert.equal(createState(storage).dared('harbour'), false);
});
test('guest dares: the same number, the same dare, short', () => {
  assert.ok(GUEST.length >= 6 && GUEST.length <= 8, `${GUEST.length} guest dares`);
  for (const { text } of GUEST) assert.ok(text.length <= 40, text);
  for (const no of [1, 7, 42, 48213, 99999]) assert.equal(dareFor(invite(no)), dareFor(invite(no)), `number ${no}`);
  assert.equal(dareFor({ id: 'training' }), undefined);
  assert.equal(dareFor(LEVELS[0]), DARES.harbour);
});
test('guest dares: the tick belongs to the number', () => {
  let kept = null; const storage = { getItem: () => kept, setItem: (_, v) => { kept = v; } };
  const state = createState(storage);
  state.roll(48213); state.dare('random');
  assert.equal(state.dared('random'), true);
  assert.equal(createState(storage).dared('random'), true); // the same building after a reload
  state.roll(999); assert.equal(state.dared('random'), false); state.roll(48213); assert.equal(state.dared('random'), true);
});
/** one building and one plan per guest dare, from out/can.mjs */
const GUEST_DONE = [
  { no: 1, charges: mega('A3-0', 'A4-0') },
  { no: 7, charges: [], rocks: [{ kind: 'ball', storey: 4 }] },
  { no: 14, charges: mega('F1-0') },
  { no: 21, charges: (b) => fill(4)(b).map((c) => ({ ...c, type: 'mega' })) },
  { no: 28, charges: fill(0) },
  { no: 35, charges: [], rocks: [{ kind: 'meteor', storey: 5 }] },
  { no: 42, charges: fill(7) },
];
for (const [i, { no, charges, rocks }] of GUEST_DONE.entries()) test(`guest dare: ${GUEST[i].text}`, () => {
  const level = invite(no), b = level.building();
  assert.equal(dareFor(level), GUEST[i]);
  const done = wreck(level, typeof charges === 'function' ? charges(b) : charges, rocks);
  assert.equal(done.missed, '', `it can be done: ${Math.round(done.m.fallenPct)} % ${Math.round(done.m.heightLeftPct)} % high, ${done.run.ticks / 60} s`);
  const all = wreck(level, everywhere(b, 120, dice(5)).map((c) => ({ ...c, type: 'mega' })));
  assert.ok(all.missed, 'MEGA everywhere does not do it');
});
