// Chaos mode: every house can be hit by everything, the same twice, and more force does more damage.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TOYS, chaosJob, damage, everywhere, medal, medalsOf, surprise } from '../src/game/chaos.js';
import { LEVELS } from '../src/game/levels.js';
import { measure } from '../src/game/report.js';
import { createState } from '../src/game/state.js';
import * as sim from '../src/sim/index.js';

await sim.loadSim();
function wreck(level, charges, chaos) {
  const b = level.building(), goal = chaosJob(level).goal, run = sim.createRun({ building: b.id, goal, prep: [], charges, chaos });
  while (!run.done) run.advance(500);
  return { run, ...damage(b, run, measure(b, run, goal, level.floors), 0) };
}
for (const level of LEVELS) test(`chaos: ${level.name}`, () => {
  const b = level.building(), low = b.members.filter((m) => m.storey === 0 && m.charges && m.kind !== 'ramp'), mid = low[low.length >> 1].id;
  const nothing = wreck(level, [], {}), one = wreck(level, [{ id: mid, type: 'cut', delay: 0 }], {}), mega = wreck(level, low.filter((_, i) => i % 3 === 0).map((m) => ({ id: m.id, type: 'mega', delay: 0 })), {});
  const meteor = wreck(level, [], { rocks: [{ kind: 'meteor' }] }), ball = wreck(level, [], { rocks: [{ kind: 'ball' }] });
  assert.equal(nothing.total, 0);
  assert.ok(mega.share > 0.3 && mega.total > one.total, `mega ${mega.share}`);
  assert.ok(meteor.run.rocks[0].hit > 0, 'the meteor hits');
  assert.ok(ball.run.rocks[0].hit > 0 && ball.total > 0, 'the ball hits');
  assert.equal(wreck(level, [], { rocks: [{ kind: 'meteor' }] }).run.hash, meteor.run.hash);
});
/** how far from the middle, how high and how low any piece came */
function reach(b, run) {
  let far = 0, top = 0, low = 0;
  for (let t = 0; t <= run.ticks; t += 3) { const p = run.pose(t); for (let i = 0; i < b.bodies.length; i++) { assert.ok(Number.isFinite(p[i * 7])); far = Math.max(far, Math.hypot(p[i * 7], p[i * 7 + 2])); top = Math.max(top, p[i * 7 + 1]); low = Math.min(low, p[i * 7 + 1]); } }
  return { far, top, low };
}
const five = ['wrecker', 'cat', 'ufo', 'tornado', 'foot', 'duck'];
for (const level of LEVELS) test(`toys: ${level.name}`, () => {
  const b = level.building(), H = b.grid.levels.at(-1), rocks = (kinds) => ({ rocks: kinds.map((kind) => ({ kind })) }), gold = medalsOf(b);
  for (const kind of [...five, null]) {
    const kinds = kind ? [kind] : TOYS.map((t) => t[0]), { run, total } = wreck(level, [], rocks(kinds)), r = reach(b, run), what = `${kind ?? 'all eight'}: ${JSON.stringify(r)}, ${run.ticks} ticks, ${total}, hits ${run.rocks.map((o) => `${o.kind} ${o.hit}`)}`;
    assert.ok(run.rocks.length === kinds.length && run.rocks.every((o) => o.hit > 0), `it hits. ${what}`);
    assert.ok(total > 0, `it costs something. ${what}`);
    assert.ok(r.far < 135 && r.top < H + 60 && r.low > -4, `the pieces stay in this town. ${what}`);
    assert.ok(run.ticks < (kind ? 27 : 38) * 60, `it ends. ${what}`);
    assert.ok(run.events.every((e, i, all) => !i || all[i - 1].tick <= e.tick), 'the events are in order');
    assert.ok(kinds.includes('meteor') || !run.events.some((e) => e.type === 'blast'), 'fire only from charges and the meteor');
    if (kind) assert.ok(total < gold[3].at, `one toy alone is not yet too much. ${what}`);
    else { assert.ok(total >= gold[2].at, `all of them are worth gold. ${what}, ${gold[2].at}`); assert.equal(wreck(level, [], rocks([...kinds].reverse())).run.hash, run.hash, 'the same again, in any order'); }
  }
});
test('chaos: medals', () => {
  const small = LEVELS.find((l) => l.id === 'harbour').building(), tower = LEVELS.find((l) => l.id === 'glass').building();
  for (const { building } of LEVELS) { const all = medalsOf(building()); assert.equal(all.length, 4); assert.ok(all.every((o, i) => o.at > (all[i - 1]?.at ?? 0))); }
  assert.ok(medalsOf(tower)[0].at > medalsOf(small)[0].at * 5, 'a tower costs more');
  const [bronze, silver] = medalsOf(small);
  assert.deepEqual([medal(small).got, medal(small).next.id], [null, 'bronze']);
  assert.deepEqual([medal(small, bronze.at).got.id, medal(small, bronze.at).next.id], ['bronze', 'silver']);
  assert.equal(medal(small, silver.at - 1).got.id, 'bronze');
  assert.equal(medal(small, 1e12).next, null);
  // a save from before the medals: the record is there and counts
  const old = JSON.stringify({ level: 'harbour', job: 'chaos', plans: { 'harbour:chaos': { goal: 'footprint', prep: [], charges: [], floorExtra: [0, 0, 0, 0, 0, 0], chaos: { rocks: [{ kind: 'meteor', storey: 3 }], moon: false } } }, protect: {}, stars: {}, best: { 'harbour:chaos': { damage: silver.at } } }), state = createState({ getItem: () => old, setItem() {} });
  assert.equal(medal(state.level.building(), state.best(state.key).damage).got.id, 'silver');
  assert.equal(state.plan.chaos.rocks[0].kind, 'meteor');
});
test('chaos: one window is one window', () => {
  const b = LEVELS[0].building(), run = { rocks: [], ticks: 600, pose: () => new Float32Array(b.bodies.length * 7) }, m = { fallenPct: 0, neighbourHits: [] };
  assert.deepEqual([1, 2].map((n) => damage(b, run, m, n).lines[0][0]), ['1 window next door', '2 windows next door']);
});

test('chaos: several toys at once pay more', () => {
  const level = LEVELS.find((l) => l.id === 'harbour'), lines = (kinds, moon) => wreck(level, [], { rocks: kinds.map((kind) => ({ kind })), moon }).lines.map((l) => l[0]);
  assert.ok(!lines(['foot']).some((t) => /toys at once/.test(t)));
  assert.ok(lines(['foot', 'ball']).includes('2 toys at once')); assert.ok(lines(['ufo', 'foot'], true).includes('3 toys at once'));
});
test('chaos: ready plans are possible, and the mode opens nothing', () => {
  for (const level of LEVELS) {
    const b = level.building(), ok = (charges, chaos) => sim.checkPlan({ building: b.id, goal: chaosJob(level).goal, prep: [], charges: charges.map((c) => ({ id: c.id, type: c.type ?? 'cut', delay: 0 })), chaos }).errors;
    assert.deepEqual(ok(everywhere(b), {}), []);
    for (let i = 0; i < 20; i++) { const s = surprise(b); assert.ok(s.charges.length); assert.deepEqual(ok(s.charges, s.chaos), []); }
    assert.ok(!level.jobs.some((j) => j.chaos));
  }
  const state = createState(null);
  assert.equal(state.setJob('glass', 'footprint'), false);
  assert.equal(state.setJob('glass', 'chaos'), true);
  assert.ok(state.job.chaos && state.plan.chaos);
  assert.equal(state.record('glass:chaos', 5000), true); assert.equal(state.record('glass:chaos', 4000), false);
  assert.equal(state.stars('glass:chaos'), 0); assert.equal(state.isUnlocked(state.level), false);
});
