// The training: the order alone decides between two smashed huts and three stars, and the steps go on only when the right thing was done.
import assert from 'node:assert/strict';
import test from 'node:test';
import { createRun, getBuilding, loadSim } from '../src/sim/index.js';
import { createState } from '../src/game/state.js';
import { TRAINING, LEVELS } from '../src/game/levels.js';
import { score, simPlan } from '../src/game/rules.js';
import { measure } from '../src/game/report.js';
import { everySupport } from '../src/game/floor.js';
import { paint } from '../src/game/wave.js';
import { COUNT, createLesson, LIT, STEPS } from '../src/game/training.js';

await loadSim();
const B = getBuilding('training-house'), job = TRAINING.jobs[0], pos = new Map(B.members.map((m) => [m.id, m.pos]));
const all = everySupport(B, 0, [], 'cut');
function fall(charges) {
  const plan = { goal: job.goal, prep: [], charges, floorExtra: [0, 0, 0] }, p = simPlan(plan, B), run = createRun(p);
  while (!run.done) run.advance(1000);
  const m = measure(B, run, job.goal, TRAINING.floors);
  return { m, s: score(job, plan, p.charges, { wrap: true, screen: true, water: true, bet: null }, { ...m, price: 12000 }, TRAINING.prices), hits: run.result.neighbours.map((n) => n.hit), run };
}

test('all at once smashes both huts, middle first folds in for three stars', () => {
  assert.equal(all.length, 12);
  const once = fall(all);
  assert.ok(once.hits.every((h) => h > 0.3), `${once.hits}`);
  const fold = fall(paint(all, (id) => pos.get(id), [[0, 0], [9, 0]], 'start', 0.1));
  assert.ok(fold.hits.every((h) => h < 0.1), `${fold.hits}`);
  assert.equal(fold.s.stars, 3);
  assert.ok(fold.m.inZonePct >= 90 && fold.m.fallenPct >= 95);
});

test('the steps: one after the other, a wrong thing changes nothing but the note', () => {
  const l = createLesson(12), wrong = (what, v) => { const id = l.id; assert.equal(l.tell(what, v), false); assert.equal(l.id, id); };
  wrong('charges', 12); wrong('floor', 0); wrong('wait'); wrong('drag'); assert.ok(l.tell('zoom'));
  wrong('floor', 1); assert.match(l.note, /floor 1/); wrong('floor', null); assert.ok(l.tell('floor', 0)); assert.equal(l.note, '');
  wrong('charges', 1); wrong('floor', 2); wrong('charges', 2); assert.ok(l.tell('charges', LIT.length));
  wrong('fire'); wrong('charges', 11); assert.ok(l.tell('charges', 12));
  wrong('up'); assert.match(l.note, /Further/); assert.ok(l.tell('fire'));
  wrong('stroke', [0, 0]); assert.ok(l.tell('stand'));
  wrong('stroke', [9, 0]); assert.match(l.note, /middle/); assert.ok(l.tell('stroke', [2, -2]));
  assert.ok(l.tell('fire')); assert.equal(l.id, 'done'); wrong('fire');
});

test('who drags and has no wheel goes on after a while; who charges all by hand skips the button', () => {
  const l = createLesson(12);
  l.tell('drag'); assert.ok(l.tell('wait')); l.tell('floor', 0);
  assert.ok(l.tell('charges', 12)); assert.equal(l.id, 'fire');
});

test('one short sentence each', () => {
  assert.equal(COUNT, 8);
  for (const s of STEPS) for (const t of [s.say, s.touch ?? s.say]) assert.ok(t.split(' ').length <= 12, t);
});

test('the training stands beside the levels and leaves the save alone', () => {
  assert.ok(!LEVELS.includes(TRAINING));
  const m = new Map(), store = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }, s = createState(store);
  assert.ok(s.fresh && !s.trained);
  assert.ok(s.start().charges.length > 10); // the nephew's plan
  s.train('skipped'); assert.ok(s.start().charges.length > 10);
  s.train('done'); s.train('skipped');
  const again = createState(store);
  assert.ok(again.fresh); assert.equal(again.trained, 'done'); assert.equal(again.start().charges.length, 0);
  again.wipe(); assert.equal(again.trained, null);
});
