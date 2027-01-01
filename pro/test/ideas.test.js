// The two jobs that turn the game round: The Wobbly Tower must not fall, Hole in One is about a ball. The proofs by eye are in proofs/.
import assert from 'node:assert/strict';
import test from 'node:test';
import { createRun, getBuilding, levelPlans, liveUse, loadSim } from '../src/sim/index.js';
import { lieOf } from '../src/sim/golf.js';
import { chaosJob } from '../src/game/chaos.js';
import { ODD } from '../src/game/odd.js';
import { numbered } from '../src/game/order.js';
import { measure, report } from '../src/game/report.js';
import { score } from '../src/game/rules.js';
import { facts, poseAt, tickAt } from '../src/film/director.js';
import { project } from '../src/film/director.js';
import { plan as film } from '../src/film/ideas.js';
import { miss } from '../src/feel/result.js';

await loadSim();
const level = (id) => ODD.find((l) => l.id === id), go = (plan) => { const run = createRun(plan); while (!run.done) run.advance(50); return run; };
/** the rings of a job at the pace of the game */
const desk = (id, n, gap = 0.5) => { const l = level(id), b = l.building(), job = l.jobs[n]; return { building: b.id, goal: job.goal, prep: [], charges: numbered(b, job.spots.flatMap((ids, i) => ids.map((c) => ({ id: c, type: 'cut', no: i + 1 }))), { gap }).map(({ id: c, type, base }) => ({ id: c, type, delay: base })) }; };
const pose = (run) => [...run.pose(run.ticks)];

test('the same plan gives the same result, bit for bit', () => {
  for (const [id, n] of [['wobble', 0], ['wobble', 1], ['golf', 0], ['golf', 1]]) {
    const a = go(desk(id, n)), b = go(desk(id, n));
    assert.equal(a.hash, b.hash, id); assert.equal(a.ticks, b.ticks); assert.deepEqual(pose(a), pose(b));
    if (a.ball) assert.deepEqual([...a.ball.track.subarray(0, a.ticks * 7)], [...b.ball.track.subarray(0, b.ticks * 7)]);
  }
});
test('the wobbly tower: each hole counts, and nothing is paid when it falls', () => {
  const { stands } = levelPlans['the-wobble'], l = level('wobble'), b = l.building(), job = l.jobs[0];
  const bill = (plan) => { const run = go(plan), m = measure(b, run, plan.goal, l.floors), s = score(job, { ...plan, charges: plan.charges }, plan.charges, {}, { ...m, price: plan.charges.length * b.prices.cut, surcharge: 0 }, l.prices); return { run, m, s, rep: report(b, run, plan, m, l.floors) }; };
  const good = bill(stands.good[0][1]), fell = bill(stands.obvious[0][1]), few = bill(stands.few[0][1]);
  assert.equal(good.s.stars, 3); assert.equal(good.rep.title, 'It still stands.'); assert.ok(good.s.lines.some(([text, n]) => /Holes/.test(text) && n === 20 * job.each));
  assert.equal(fell.s.stars, 0); assert.ok(!fell.s.lines.some(([text]) => /Holes|Fee/.test(text))); assert.equal(miss({ ...fell.s, ...fell.m }, ''), 'fell');
  assert.equal(few.s.stars, 0); assert.equal(miss({ ...few.s, ...few.m }, ''), 'more');
});
test('the wobbly tower: it leans and comes back, and a fall takes its time', () => {
  const run = go(desk('wobble', 1)), top = run.log && getBuilding('the-wobble').bodies.findLastIndex((b) => b.kind === 'slab'), x = (t) => run.pose(t)[top * 7] - run.pose(0)[top * 7];
  const all = Array.from({ length: run.ticks + 1 }, (_, t) => x(t)), most = Math.min(...all), end = all.at(-1);
  assert.ok(most < end - 0.2 && end < -1.2, `to the left ${most}, in the end ${end}`);
  const slow = go(levelPlans['the-wobble'].lean.obvious[0][1]), release = slow.log.find((l) => l.type === 'release');
  assert.ok(release.tick - slow.fireTick > 150, `it falls ${(release.tick - slow.fireTick) / 60} s after the bang`);
});
test('the wobbly tower is built a little crooked: the two sides are not the same', () => {
  const left = (n) => go({ building: 'the-wobble', goal: 'lean', prep: [], charges: [7, 6].flatMap((s, i) => [1, 2, 3].map((k) => ({ id: `${n}${k}-${s}`, type: 'cut', delay: i }))) }).result;
  assert.equal(left('A').how, 'stands'); assert.notEqual(left('C').how, 'stands');
});
test('the ball waits for the house, then flies, rolls and lies still', () => {
  for (const n of [0, 1]) {
    const run = go(desk('golf', n)), { ball } = run, high = (t) => ball.track[t * 7 + 1], still = (t) => Math.hypot(...[0, 1, 2].map((k) => ball.track[t * 7 + k] - ball.track[t * 7 - 7 + k])) * 60;
    assert.ok(ball.loose >= run.fireTick && ball.off > ball.loose && ball.landed > ball.off + 30, `${ball.loose} ${ball.off} ${ball.landed}`);
    assert.ok(high(ball.off) > 20 && still(run.ticks) < 0.5); assert.ok(run.events.some((e) => e.type === 'ball' && e.what === 'bump'));
    for (let t = 1; t <= run.ticks; t++) assert.ok(high(t) > -4 && still(t) < 45, `tick ${t}: ${high(t)} m, ${still(t)} m/s`);
    assert.equal(run.result.task.lie, lieOf(ball.green, ball.at, ball.radius));
  }
});
test('hole in one: untouched nothing moves, and only the ball counts', () => {
  const none = go({ building: 'the-tee', prep: [], charges: [] });
  assert.equal(none.ball.loose, 0); assert.equal(none.result.stars, 0);
  assert.ok(Math.max(...Object.values(liveUse({ building: 'the-tee' }).use)) <= 0.6);
});
test('the film: the ball and the tower stay in the picture', () => {
  const ground = { x0: -150, z0: -150, w: 300, h: 300, unit: 1, data: new Uint8Array(90000) };
  for (const aspect of [16 / 9, 390 / 796]) for (const [id, n] of [['golf', 0], ['golf', 1], ['wobble', 0], ['wobble', 1]]) for (const take of [-1, 0, 1, 2]) {
    const plan = desk(id, n), run = go(plan), b = getBuilding(plan.building), rest = { pos: [70, 50, 80], at: [10, 5, 20], fov: 50 };
    const f = film(run, b, { ground, aspect, free: [0.84, 0.82], rest, spots: [] }, { take, short: take < 0 });
    assert.equal(tickAt(f, f.seconds), run.ticks); assert.equal(facts(run, b).stands, id === 'wobble');
    for (let t = 0; t < f.seconds - 2.7; t += 0.2) {
      const cam = poseAt(f, t), k = Math.round(tickAt(f, t)), at = run.ball ? [...run.ball.track.subarray(k * 7, k * 7 + 3)] : [0, 44, 0], p = project(cam, at, aspect);
      assert.ok(cam.pos.every(Number.isFinite) && Math.abs(p.x) < 1 && Math.abs(p.y) < 1, `${id} ${n} take ${take} ${aspect.toFixed(1)} at ${t.toFixed(1)}: ${p.x.toFixed(2)} ${p.y.toFixed(2)}`);
    }
  }
});
test('chaos: all eight toys, also together, on both', () => {
  const toys = ['meteor', 'ball', 'wrecker', 'ufo', 'tornado', 'foot', 'cat', 'duck'];
  for (const id of ['wobble', 'golf']) for (const set of [...toys.map((k) => [k]), toys]) {
    const l = level(id), run = go({ building: l.building().id, goal: chaosJob(l).goal, prep: [], charges: [], chaos: { rocks: set.map((kind) => ({ kind, storey: 4 })), moon: false } });
    assert.ok(run.result.fallenPct > 3 || id === 'golf', `${id} ${set}: ${run.result.fallenPct}`); assert.ok(pose(run).every(Number.isFinite));
    if (run.ball) assert.ok(run.ball.at.every(Number.isFinite) && run.ball.at[1] > -5, `${set} ${run.ball.at}`);
  }
});
