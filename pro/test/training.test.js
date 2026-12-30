// The training: the order alone decides between two smashed huts and three stars, and the steps go on only when the right thing was done.
import assert from 'node:assert/strict';
import test from 'node:test';
import { createRun, getBuilding, loadSim } from '../src/sim/index.js';
import { createState } from '../src/game/state.js';
import { TRAINING, LEVELS } from '../src/game/levels.js';
import { score, simPlan } from '../src/game/rules.js';
import { measure } from '../src/game/report.js';
import { numbered } from '../src/game/order.js';
import { COUNT, createLesson, FIRST, SECOND, STEPS, telling } from '../src/game/training.js';

await loadSim();
const B = getBuilding('training-house'), job = TRAINING.jobs[0];
function fall(charges) {
  const plan = { goal: job.goal, prep: [], charges, floorExtra: TRAINING.floors.map(() => 0) }, p = simPlan(plan, B), run = createRun(p);
  while (!run.done) run.advance(1000);
  const m = measure(B, run, job.goal, TRAINING.floors);
  return { m, s: score(job, plan, p.charges, { wrap: true, screen: true, water: true, bet: null }, { ...m, price: 12000 }, TRAINING.prices), hits: run.result.neighbours.map((n) => n.hit), run };
}

/** as main.js numbers them */
const inOrder = (ids) => numbered(B, ids.map((id, i) => ({ id, type: 'cut', no: i + 1 })), job.pace);
/** how far the roof has moved to the right when it is half way down, and its slope: positive when the left side is lower */
function roof(run) {
  const at = (t) => B.bodies.flatMap((b, i) => (b.kind === 'slab' && b.storey === B.grid.storeys - 1 ? [run.pose(t).slice(i * 7, i * 7 + 3)] : [])), mean = (l, k) => l.reduce((s, p) => s + p[k], 0) / l.length;
  let t = run.fireTick, lean = 0;
  for (; mean(at(t), 1) > B.grid.levels.at(-1) / 2; t++) { const [l, r] = at(t).sort((a, b) => a[0] - b[0]); lean = Math.max(lean, Math.abs(Math.atan2(r[1] - l[1], r[0] - l[0])) * 180 / Math.PI); }
  return { dx: mean(at(t), 0) - mean(at(0), 0), lean };
}

test('from the left it tips onto the left hut, the same charges from the middle fold it in', () => {
  assert.deepEqual([...FIRST].sort(), [...SECOND].sort());
  const left = fall(inOrder(FIRST)), fold = fall(inOrder(SECOND));
  assert.ok(left.hits[0] > 0.5 && left.hits[1] < 0.05, `${left.hits}`);
  const tips = roof(left.run), sinks = roof(fold.run);
  assert.ok(tips.dx < -5 && tips.lean > 18, `it tips: ${JSON.stringify(tips)}`); // one sees it
  assert.ok(Math.abs(sinks.dx) < 2 && sinks.lean < 12, `it comes straight down: ${JSON.stringify(sinks)}`);
  assert.ok(fold.hits.every((h) => h < 0.1), `${fold.hits}`);
  assert.equal(fold.s.stars, 3);
  assert.ok(fold.m.inZonePct >= 90 && fold.m.fallenPct >= 95);
});

test('the steps: one after the other, a wrong thing changes nothing but the note', () => {
  const l = createLesson(), wrong = (what, v) => { const id = l.id; assert.equal(l.tell(what, v), false); assert.equal(l.id, id); };
  wrong('charges', 6); wrong('floor', 0); wrong('wait'); wrong('drag'); assert.equal(l.next, null); assert.ok(l.tell('zoom'));
  wrong('floor', 1); assert.match(l.note, /floor 1/); wrong('floor', null); assert.ok(l.tell('floor', 0)); assert.equal(l.note, '');
  wrong('fire'); assert.equal(l.next, FIRST[0]); wrong('wrong'); assert.match(l.note, /arrow/); wrong('charges', 5); assert.equal(l.note, ''); assert.equal(l.count, '5 of 6'); assert.equal(l.next, FIRST[5]); assert.ok(l.tell('charges', 6));
  wrong('up'); assert.match(l.note, /Further/); assert.ok(l.tell('fire'));
  wrong('pick', SECOND[0]); assert.ok(l.tell('stand'));
  assert.equal(l.count, '0 of 6'); wrong('pick', FIRST[0]); assert.match(l.note, /arrow/);
  for (const id of SECOND.slice(0, 5)) wrong('pick', id);
  assert.ok(l.tell('pick', SECOND[5])); assert.ok(l.tell('fire')); assert.equal(l.id, 'done'); wrong('fire');
});

test('who drags and has no wheel goes on after a while', () => { const l = createLesson(); l.tell('drag'); assert.ok(l.tell('wait')); assert.equal(l.id, 'floor'); });

test('one short sentence each', () => {
  assert.equal(COUNT, 7);
  for (const s of STEPS) for (const t of [s.say, s.touch ?? s.say]) assert.ok(t.split(' ').length <= 12, t);
});

test('the training stands beside the levels and leaves the save alone', () => {
  assert.ok(!LEVELS.includes(TRAINING));
  const m = new Map(), store = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }, s = createState(store);
  assert.ok(s.fresh && !s.trained);
  s.train('skipped'); assert.equal(s.start().charges.length, 0); // an empty desk, with or without the training
  s.train('done'); s.train('skipped');
  const again = createState(store);
  assert.ok(again.fresh); assert.equal(again.trained, 'done'); assert.equal(again.start().charges.length, 0);
  again.wipe(); assert.equal(again.trained, null);
});
