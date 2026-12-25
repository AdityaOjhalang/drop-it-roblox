import test from 'node:test';
import assert from 'node:assert/strict';
import { createRun, examples, getBuilding, loadSim, checkPlan } from '../sim/index.js';
import { LEVELS, fromSim } from './levels.js';
const level = LEVELS[0], prices = level.prices, floors = level.floors;
const JOBS = Object.fromEntries(level.jobs.map((j) => [j.id, j]));
import { brokenWindows, fitPct, protectPrice, score, simPlan, windowCauses } from './rules.js';
import { measure, planTip, report, summarizeFall } from './report.js';
import { createState, newProtect } from './state.js';
import { delayOf, paint, wave } from './wave.js';

const B = getBuilding();
const pos = (id) => B.members.find((m) => m.id === id).pos;
const run = async (plan) => {
  await loadSim();
  const r = createRun(plan);
  while (!r.done) r.advance(200);
  return r;
};

test('wave: in circles from the start point, the first charge is 0', () => {
  const out = paint([{ id: 'A1-0' }, { id: 'C2-0' }], pos, [[-3, -2.1], [10, 0]], 'start', 0.1);
  assert.equal(out[1].base, 0);
  assert.ok(out[0].base > 1);
});

test('wave: along a stroke the delay follows the way of the brush', () => {
  const f = wave([[0, 6], [0, -6]], 'along', 0.5);
  assert.equal(f(-15, 6), 0);
  assert.equal(f(15, -6), 6);
  assert.equal(f(0, 9), 0); // behind the start
});

test('wave: floor extra adds, and everything stays in steps of 0.1 up to 6 s', () => {
  assert.equal(delayOf({ base: 0.7 }, [0, 0, 0.3], 2), 1);
  assert.equal(delayOf({ base: 5.9 }, [3], 0), 6);
});

test('rules: wrap holds bits, the screen stops the bang, water the dust bill', () => {
  const plan = { charges: Array.from({ length: 12 }, (_, i) => ({ id: `c${i}`, type: 'cut', base: 0 })) };
  const at = (delay) => plan.charges.map((c, i) => ({ ...c, delay: delay(i) }));
  const p = newProtect(), once = at(() => 0), spread = at((i) => i / 10);
  assert.equal(brokenWindows(once, p), 3 + 2);
  assert.equal(brokenWindows(spread, p), 3);
  assert.equal(brokenWindows(once, { ...p, wrap: true }), 2);
  assert.equal(brokenWindows(once, { ...p, wrap: true, screen: true }), 0);
  assert.equal(protectPrice(plan, { ...p, wrap: true }, prices), 1200);
  const all = { ...p, wrap: true, screen: true };
  const facts = { inZonePct: 100, fallenPct: 100, top: 8, neighbours: 0, betPct: 50, betPays: true, price: 12000 };
  const dry = score(JOBS.footprint, plan, once, all, facts, prices), wet = score(JOBS.footprint, plan, once, { ...all, water: true }, facts, prices);
  assert.equal(wet.pay - dry.pay, 2000 - 800);
  assert.equal(wet.stars, 3);
  assert.equal(wet.betPaid, 2000);
  assert.equal(score(JOBS.footprint, plan, once, all, { ...facts, betPays: false }, prices).betPaid, 0);
  const stands = score(JOBS.footprint, plan, once, all, { ...facts, fallenPct: 10 }, prices);
  assert.equal(stands.stars, 0);
  assert.equal(stands.betPaid, 0);
});

test('bet: the same rectangle fits 100 %, a far one 0 %', () => {
  const r = { x0: 0, x1: 10, z0: 0, z1: 10 };
  assert.equal(fitPct(r, r), 100);
  assert.equal(fitPct(r, { x0: 20, x1: 30, z0: 0, z1: 10 }), 0);
});

test('save: round trip, undo, and a storage that throws', () => {
  const box = new Map(), store = { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => box.set(k, v) };
  const a = createState(store);
  a.push(); a.plan.charges.push({ id: 'B2-0', type: 'cut', base: 0 }); a.save();
  const n = a.plan.charges.length;
  assert.equal(createState(store).plan.charges.length, n);
  a.undo();
  assert.equal(a.plan.charges.length, n - 1);
  const blocked = createState({ getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } });
  blocked.push(); blocked.save();
  assert.equal(blocked.job.id, 'footprint');
  assert.equal(createState(null).level.id, 'harbour');
});

test('first job: the same charges with one stroke from the middle fold it, with two stars (too dear for the wish)', async () => {
  const job = JOBS.footprint, plan = job.taught.plan();
  plan.charges = paint(plan.charges, pos, [[0, 0], [14, 0]], 'start', 0.1);
  const fired = simPlan(plan, B), check = checkPlan(fired);
  assert.deepEqual(check.errors, []);
  assert.notEqual(check.warning, 'falls');
  const protect = { ...newProtect(), wrap: true, screen: true, water: true };
  assert.ok(!job.wishMet({ spent: checkPlan(simPlan(plan, B)).price + protectPrice(plan, protect, prices) }));
  assert.ok(check.price + protectPrice(plan, protect, prices) <= job.budget);
  const r = await run(fired), m = measure(B, r, 'footprint');
  assert.ok(m.inZonePct >= job.need && m.fallenPct >= 75, JSON.stringify(m));
  assert.ok(brokenWindows(fired.charges, newProtect()) < brokenWindows(job.taught.plan().charges.map((c) => ({ ...c, delay: 0 })), newProtect()));
  assert.equal(score(job, plan, fired.charges, protect, { ...m, betPct: 0, price: check.price }, prices).stars, 2, JSON.stringify(m));
  const rep = report(B, r, fired, m, floors);
  assert.ok(rep.title && rep.causes.length >= 2);
});

test('own charges with a weakened core: fewer of them, three stars', async () => {
  const job = JOBS.footprint, plan = job.taught.plan();
  plan.prep = ['K1-0', 'K2-0'].map((id) => ({ id, action: 'weaken' }));
  const once = plan.charges.filter((c, i, all) => all.findIndex((o) => o.id === c.id) === i);
  plan.charges = paint(once, pos, [[0, 0], [14, 0]], 'start', 0.1);
  const protect = { ...newProtect(), wrap: true, screen: true, water: true };
  const fired = simPlan(plan, B), price = checkPlan(fired).price;
  const r = await run(fired), m = measure(B, r, 'footprint');
  assert.equal(score(job, plan, fired.charges, protect, { ...m, betPct: 0, price }, prices).stars, 3, JSON.stringify(m));
});

test('second job: rows from front to back lay it into the car park', async () => {
  const job = JOBS.carpark, plan = fromSim(examples.carpark, B.grid.storeys);
  const r = await run(simPlan(plan, B)), m = measure(B, r, 'carpark');
  assert.ok(m.inZonePct >= job.need && m.fallenPct >= 75, JSON.stringify(m));
  assert.ok(checkPlan(simPlan(plan, B)).price <= job.budget);
  assert.ok(job.wishMet({ charges: plan.charges.length }));
});

test('summarizeFall: plain sentence without percent or id lists for every how', () => {
  const cases = [
    [{ how: 'stands', standing: ['A1-0', 'B2-0'] }, /stayed up/i],
    [{ how: 'partly', standing: ['K1-0', 'A1-0'] }, /core still stood/i],
    [{ how: 'partly', standing: ['A1-0'] }, /only the rest came down/i],
    [{ how: 'turned', standing: ['K2-0'] }, /core still stood/i],
    [{ how: 'turned', standing: ['A4-0'] }, /twisted around/i],
    [{ how: 'folded', standing: [] }, /middle went first/i],
    [{ how: 'dropped', standing: [] }, /at once/i],
    [{ how: 'laid', side: 'z+', standing: [] }, /car park/i],
    [{ how: 'laid', side: 'x-', standing: [] }, /left/i],
    [{ how: 'laid', side: 'x+', standing: [] }, /right/i],
    [{ how: 'laid', side: 'z-', standing: [] }, /back/i],
    [{ how: 'folded', early: true, standing: [] }, /before you fired/i],
  ];
  for (const [res, pattern] of cases) {
    const out = summarizeFall(B, { ...res, causes: [] }, { fallenPct: res.how === 'stands' ? 0 : 85, inZonePct: 60, top: 12, neighbours: 0 });
    assert.match(out.summary, pattern, JSON.stringify(res));
    assert.ok(!out.summary.includes('%'), `summary has %: ${out.summary}`);
    assert.ok(!/\b[A-F][1-4]-\d\b/.test(out.summary), `summary has id: ${out.summary}`);
    assert.ok(out.tryThis && !out.tryThis.includes('%'), `tryThis missing or has %: ${out.tryThis}`);
  }
  const withAdvice = summarizeFall(B, { how: 'folded', standing: [], advice: 'Charge an upper floor too.' }, { fallenPct: 90, inZonePct: 90, top: 14 });
  assert.equal(withAdvice.tryThis, 'Charge an upper floor too.');
});

test('planTip: picks first missing star, separates window causes, never contradicts plan', () => {
  const cols = B.members.filter((m) => m.storey === 0 && m.kind === 'column');
  const basePlan = {
    goal: 'footprint',
    prep: [{ id: 'K1-0', action: 'weaken' }, { id: 'K2-0', action: 'weaken' }],
    charges: paint([...cols.map((m) => ({ id: m.id, type: 'cut', base: 0 })), { id: 'K1-0', type: 'cut', base: 0 }, { id: 'K2-0', type: 'cut', base: 0 }], pos, [[0, 0], [15, 0]], 'start', 0.12),
    floorExtra: Array(B.grid.storeys).fill(0),
  };
  const fired = simPlan(basePlan, B);
  // Flying bits only -> wrap
  const wcBits = windowCauses(fired.charges, { ...newProtect(), screen: true });
  assert.ok(wcBits.bits > 0 && wcBits.bang === 0);
  const tipWrap = planTip({
    building: B, job: JOBS.footprint, plan: basePlan, fired, protect: { ...newProtect(), screen: true },
    res: { how: 'folded' }, m: { fallenPct: 95, inZonePct: 95, neighbours: 0, neighbourHits: [] },
    s: { goal: true, clean: false, wish: true, down: true, windows: wcBits.total, spent: 25000, stars: 2 }, prices,
  });
  assert.match(tipWrap.text, /Wrap the columns/i);
  assert.equal(tipWrap.step, 'protect');

  // Neighbour hit with row A uncharged -> charge columns next to bakery
  const noRowA = { ...basePlan, charges: basePlan.charges.filter((c) => !c.id.startsWith('A')) };
  const tipRowA = planTip({
    building: B, job: JOBS.footprint, plan: noRowA, fired: simPlan(noRowA, B), protect: { ...newProtect(), wrap: true, screen: true },
    res: { how: 'folded' }, m: { fallenPct: 95, inZonePct: 95, neighbours: 1, neighbourHits: [{ id: 'bakery', name: 'Bakery', hit: 0.13, what: 'A wall from the 5th floor hit the bakery' }] },
    s: { goal: true, clean: false, wish: true, down: true, windows: 0, spent: 20000, stars: 2 }, prices,
  });
  assert.match(tipRowA.text, /columns next to the bakery had no charge/i);
  assert.equal(tipRowA.step, 'charges');

  // Neighbour hit with all row A charged -> paint slower order
  const tipSlow = planTip({
    building: B, job: JOBS.footprint, plan: basePlan, fired, protect: { ...newProtect(), wrap: true, screen: true },
    res: { how: 'folded' }, m: { fallenPct: 95, inZonePct: 95, neighbours: 1, neighbourHits: [{ id: 'bakery', name: 'Bakery', hit: 0.13, what: 'A wall from the 5th floor hit the bakery' }] },
    s: { goal: true, clean: false, wish: true, down: true, windows: 0, spent: 25000, stars: 2 }, prices,
  });
  assert.match(tipSlow.text, /slower order/i);
  assert.equal(tipSlow.step, 'order');

  // Three stars -> Clean job, no Try this
  const tip3 = planTip({
    building: B, job: JOBS.footprint, plan: basePlan, fired, protect: { ...newProtect(), wrap: true, screen: true },
    res: { how: 'folded' }, m: { fallenPct: 95, inZonePct: 95, neighbours: 0, neighbourHits: [] },
    s: { goal: true, clean: true, wish: true, down: true, windows: 0, spent: 25000, stars: 3 }, prices,
  });
  assert.equal(tip3.cleanJob, true);
  assert.equal(tip3.text, '');
});

test('score: no stars and no money for a fall during the preparation, and none for a building that stands', () => {
  const job = { need: 80, budget: 40000, fee: 9000, wishMet: () => true }, prices = { wrap: 100, screen: 1500, water: 800, window: 600, dust: 2000, damage: 9000, bet: 40 };
  const run = (m) => score(job, { charges: [] }, [], {}, { inZonePct: 98, fallenPct: 100, neighbours: 0, betPct: 0, price: 4100, ...m }, prices);
  const good = run({}), early = run({ early: true }), stands = run({ fallenPct: 0, price: 0 });
  assert.equal(good.stars, 3);
  assert.ok(good.pay > 40000);
  assert.equal(early.stars, 0);
  assert.ok(early.pay <= 0);
  assert.equal(stands.pay, 0);
});
