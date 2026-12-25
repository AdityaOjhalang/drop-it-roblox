// Level 4: the belts, and the plans that must not win.
import assert from 'node:assert/strict';
import test from 'node:test';
import { everySupport } from '../src/game/floor.js';
import { measure } from '../src/game/report.js';
import { score } from '../src/game/rules.js';
import { paint } from '../src/game/wave.js';
import { checkPlan, createRun, getBuilding, levelExamples, levelPlans, liveUse, loadSim } from '../src/sim/index.js';

await loadSim();
const B = getBuilding('glass-tower'), id = 'glass-tower';
const go = (plan) => { const run = createRun(plan); while (!run.done) run.advance(1000); return run; };
const text = (r) => [r.title, r.advice, ...r.causes.map((c) => c.text)].join('\n');

test('44 floors, about 150 m, at most 420 bodies, good plans of at most 45 charges', () => {
  assert.equal(B.grid.floors, 44);
  assert.ok(B.grid.levels.at(-1) > 145 && B.bodies.length <= 420, `${B.bodies.length} bodies`);
  assert.deepEqual(B.belts.storeys.map((s) => B.grid.names[s]), ['14th floor', '29th floor']);
  for (const goal of Object.keys(B.goals)) for (const [name, p] of [...levelPlans[id][goal].good, ...levelPlans[id][goal].second]) assert.ok(p.charges.length <= 45, name);
});

test('close under a belt the load goes across to every support, in the middle it goes only to the near ones', () => {
  // everything but the back row is weak or gone: compare a storey under the belt with one in the middle
  const cut = (s) => createRun({ building: id, goal: 'gap', prep: [], charges: B.members.filter((m) => m.storey === s && m.charges && m.pos[2] > -5).flatMap((m) => Array.from({ length: m.charges }, () => ({ id: m.id, type: 'cut', delay: 0 }))) });
  for (const [s, how] of [[5, 'stands'], [12, 'stands'], [9, 'falls']]) {
    const run = cut(s); while (!run.done) run.advance(1000);
    assert.equal(run.result.how === 'stands', how === 'stands', `${B.grid.names[s]}: ${run.result.how}`);
  }
});

test('a building without belts knows nothing of them', () => {
  for (const other of ['harbour-house', 'brick-house', 'pencil-office']) assert.equal(getBuilding(other).belts, undefined);
});

test('cuts directly under the belts get at most 1 star, and the sentence names the belt', () => {
  for (const goal of Object.keys(B.goals)) for (const [name, p] of [...levelPlans[id][goal].obvious, ...levelPlans[id][goal].few].filter(([n]) => /under/.test(n))) {
    const r = go(p).result;
    assert.ok(r.stars <= 1, `${name}: ${r.stars} stars`);
    assert.match(text(r), /The (14th|29th) floor is a belt: /, name);
    assert.match(r.advice, /close under a belt/);
  }
});

test('one notch on the ground floor fails in both jobs, and the text says why', () => {
  const a = go(levelExamples[id]['sections-down'].bad).result, b = go(levelExamples[id].gap.bad).result;
  assert.ok(a.stars <= 1 && b.stars <= 1);
  assert.match(text(a), /belts stop a collapse/); assert.match(a.advice, /Cut one floor in every part/);
  assert.match(b.advice, /longer than the free ground/);
});

/** What the page will count: goal, clean street, wish. Every protection is bought. */
function pageStars(goal, plan) {
  const run = go(plan), m = measure(B, run, goal, B.grid.names), G = B.goals[goal];
  const wish = goal === 'gap' ? 18 : 30;
  const job = { need: G.two, maxHeightPct: G.pile * 100, budget: 1e6, fee: 0, wishMet: (x) => x.charges <= wish };
  return score(job, plan, plan.charges, { wrap: true, screen: true, water: true }, { ...m, betPct: 0, betPays: false, price: 0, surcharge: 0 }, { wrap: 0, screen: 0, water: 0, window: 0, dust: 0, damage: 0, bet: 0 }).stars;
}
test('the dull plan wins nothing: every support of the ground floor, at one moment or with one stroke', () => {
  const posOf = (m) => B.members[B.index.get(m)].pos;
  for (const goal of Object.keys(B.goals)) for (const [core, from] of [['no core', () => false], ['core below', (s) => s === 0], ['core all', () => true]]) {
    const prep = B.members.filter((m) => m.kind === 'core' && from(m.storey)).map((m) => ({ id: m.id, action: 'weaken' })), all = everySupport(B, 0, prep);
    const plan = (list) => ({ building: id, goal, prep, charges: list.map((c) => ({ id: c.id, type: c.type, delay: c.base })) });
    const still = plan(all), stroke = plan(paint(all, posOf, goal === 'gap' ? [[0, 12], [0, -12]] : [[0, 0], [12, 0]], goal === 'gap' ? 'along' : 'start', 0.1));
    for (const [p, most] of [[still, 1], [stroke, 2]]) {
      assert.deepEqual(checkPlan(p).errors, []);
      const page = pageStars(goal, p), sim = go(p).result.stars;
      assert.ok(page <= most && sim <= most, `${goal}, ${core}, ${most === 1 ? 'one moment' : 'one stroke'}: page ${page}, simulation ${sim}`);
    }
  }
});

test('the good plans get 3 stars on the page too, with the wish of the job', () => {
  for (const goal of Object.keys(B.goals)) assert.equal(pageStars(goal, levelExamples[id][goal].good), 3, goal);
});

test('the belts show in the load view: the storeys close under them work less than the others', () => {
  const { use } = liveUse({ building: id }), of = (s) => use[`B1-${s}`];
  for (const s of [5, 12]) assert.ok(of(s) < 0.6 * of(s - 3) && of(s) < 0.6 * of(s + 2), `${B.grid.names[s]} ${of(s)}`);
});
