import test from 'node:test';
import assert from 'node:assert/strict';
import { createRun, examples, getBuilding, levelExamples, loadSim, checkPlan } from '../sim/index.js';
import { LEVELS, findLevel, fromSim } from './levels.js';
import { everySupport, notch as cutNotch } from './floor.js';
const level = LEVELS[0], prices = level.prices, floors = level.floors;
const JOBS = Object.fromEntries(level.jobs.map((j) => [j.id, j]));
import { activeNeighbours, brokenWindows, fitPct, protectPrice, score, simPlan, windowCauses } from './rules.js';
import { findNeighbourHits, laySideOf, measure, planTip, report, summarizeFall } from './report.js';
import { createState, newProtect } from './state.js';
import { delayOf, paint, wave } from './wave.js';
import { numbered } from './order.js';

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
  plan.charges = paint(plan.charges, pos, [[0, 0], [14, 0]], 'start', 0.12);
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
  const drop = new Set(['A1-0', 'F1-0', 'A4-0', 'F4-0']);
  const once = plan.charges.filter((c, i, all) => all.findIndex((o) => o.id === c.id) === i && !drop.has(c.id));
  plan.charges = paint(once, pos, [[0, 0], [14, 0]], 'start', 0.14);
  const protect = { ...newProtect(), wrap: true, screen: true, water: true };
  const fired = simPlan(plan, B), price = checkPlan(fired).price;
  const r = await run(fired), m = measure(B, r, 'footprint');
  assert.equal(score(job, plan, fired.charges, protect, { ...m, betPct: 0, price }, prices).stars, 3, JSON.stringify(m));
});

test('second job: rows from front to back lay it into the car park', async () => {
  const job = JOBS.carpark, plan = fromSim(examples.carpark, B.grid.storeys);
  // 12 charges: front 2 rows + weakened core, painted front-to-back
  plan.charges = paint(plan.charges.filter((c) => !['A2-0', 'B2-0', 'C2-0', 'F2-0'].includes(c.id)), pos, [[0, 7.4], [0, -7]], 'along', 0.08);
  const r = await run(simPlan(plan, B)), m = measure(B, r, 'carpark');
  assert.ok(m.inZonePct >= job.need && m.fallenPct >= 75, JSON.stringify(m));
  assert.ok(checkPlan(simPlan(plan, B)).price <= job.budget);
  assert.ok(job.wishMet({ charges: plan.charges.length }));
});

test('summarizeFall: laid only blames the side when the first supports went there', () => {
  const m = { fallenPct: 95, inZonePct: 90, top: 10, neighbours: 0 };
  const wrong = summarizeFall(B, { how: 'laid', side: 'x+', first: 'middle', standing: [], causes: [] }, m);
  assert.equal(wrong.summary, 'It leaned over to the right while it fell.');
  const right = summarizeFall(B, { how: 'laid', side: 'x+', first: 'x+', standing: [], causes: [] }, m);
  assert.match(right.summary, /right side went first/i);
  const front = summarizeFall(B, { how: 'laid', side: 'z+', first: 'z+', standing: [], causes: [] }, m);
  assert.match(front.summary, /front went first/i);
  const neutralFront = summarizeFall(B, { how: 'laid', side: 'z+', first: 'middle', standing: [], causes: [] }, m);
  assert.match(neutralFront.summary, /leaned over into the car park/i);
});

test('state: reset clears undo, surcharge persists per job across reload and switch', () => {
  const box = new Map(), store = { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => box.set(k, v) };
  const s = createState(store);
  s.push(); s.plan.charges.push({ id: 'A1-0', type: 'cut', base: 0 }); s.save();
  assert.equal(s.canUndo, true);
  s.reset();
  assert.equal(s.canUndo, false);
  assert.equal(s.undo(), false);

  s.setJob('harbour', 'carpark');
  s.addSurcharge(5000);
  assert.equal(s.surcharge, 5000);
  s.setJob('harbour', 'footprint');
  assert.equal(s.surcharge, 0);
  s.setJob('harbour', 'carpark');
  assert.equal(s.surcharge, 5000);
  const s2 = createState(store);
  assert.equal(s2.job.id, 'carpark');
  assert.equal(s2.surcharge, 5000);
  s2.clearSurcharge();
  assert.equal(createState(store).surcharge, 0);
});

test('findNeighbourHits and rules: simulation text wins and wishRaw flags met-without-goal', () => {
  const fakeRun = {
    fireTick: 0, ticks: 10,
    pose: () => new Float32Array(B.bodies.length * 7),
    result: {
      neighbours: [{ id: 'workshop', name: 'Workshop', hit: 0.25, first: { body: 0, member: null, tick: 4, text: 'A floor from the 5th floor at the back hit the workshop. It swung out.' } }],
      causes: [],
    },
  };
  const hits = findNeighbourHits(B, fakeRun, floors);
  assert.equal(hits.length, 1);
  assert.equal(hits[0].what, 'A floor from the 5th floor at the back hit the workshop');
  const s = score(JOBS.carpark, { charges: [{ id: 'B4-0', type: 'cut', base: 0 }] }, [{ id: 'B4-0', type: 'cut', delay: 0 }], newProtect(), { inZonePct: 20, fallenPct: 90, neighbours: 0, betPct: 0, price: 1000 }, prices);
  assert.equal(s.goal, false);
  assert.equal(s.wish, false);
  assert.equal(s.wishRaw, true);
});

test('summarizeFall: plain sentence without percent or id lists for every how', () => {
  const cases = [
    [{ how: 'stands', standing: ['A1-0', 'B2-0'] }, /stayed up/i],
    [{ how: 'partly', standing: ['K1-0', 'A1-0'] }, /core still stood/i],
    [{ how: 'partly', standing: ['A1-0'] }, /only the rest came down/i],
    [{ how: 'turned', standing: ['K2-0'] }, /core still stood/i],
    [{ how: 'turned', standing: ['A4-0'] }, /twisted around/i],
    [{ how: 'folded', first: 'middle', standing: [] }, /middle went first/i],
    [{ how: 'folded', first: 'x-', standing: [] }, /own ground/i],
    [{ how: 'tall', first: 'middle', standing: [] }, /stayed in one piece/i],
    [{ how: 'dropped', first: 'x+', standing: [] }, /one lump/i],
    [{ how: 'dropped', first: 'all', standing: [] }, /at once/i],
    [{ how: 'laid', side: 'z+', standing: [] }, /leaned over into the car park/i],
    [{ how: 'laid', side: 'x-', standing: [] }, /leaned over to the left/i],
    [{ how: 'laid', side: 'x+', standing: [] }, /leaned over to the right/i],
    [{ how: 'laid', side: 'z-', standing: [] }, /leaned over to the back/i],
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

  // Neighbour hit with all row A charged -> give the sides later numbers
  const tipSlow = planTip({
    building: B, job: JOBS.footprint, plan: basePlan, fired, protect: { ...newProtect(), wrap: true, screen: true },
    res: { how: 'folded' }, m: { fallenPct: 95, inZonePct: 95, neighbours: 1, neighbourHits: [{ id: 'bakery', name: 'Bakery', hit: 0.13, what: 'A wall from the 5th floor hit the bakery' }] },
    s: { goal: true, clean: false, wish: true, down: true, windows: 0, spent: 25000, stars: 2 }, prices,
  });
  assert.match(tipSlow.text, /later numbers/i);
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

// ---------------- Level 2: Brick House
test('level 2: unlock requires harbour:footprint goal star, or openAll flag', () => {
  const box = new Map(), store = { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => box.set(k, v) };
  const s = createState(store);
  const brickLv = findLevel('brick');
  assert.equal(brickLv.id, 'brick');
  assert.equal(s.isUnlocked(brickLv), false);
  assert.equal(s.setJob('brick', 'footprint'), false);
  assert.equal(s.level.id, 'harbour');

  // openAll unlocks Brick House directly (?level=brick&open=1)
  const opened = createState(store, { level: 'brick', openAll: true });
  assert.equal(opened.isUnlocked(brickLv), true);
  assert.equal(opened.level.id, 'brick');
  assert.equal(opened.job.id, 'footprint');

  // Winning harbour:footprint goal star unlocks Brick House without openAll
  s.won('harbour:footprint', 1);
  assert.equal(s.isUnlocked(brickLv), true);
  assert.equal(s.setJob('brick', 'away'), true);
  assert.equal(s.level.id, 'brick');
  assert.equal(s.job.id, 'away');
});

test('level 2: neighbours filter by goals and laySideOf derives x+ for away', () => {
  const brickB = getBuilding('brick-house');
  assert.equal(activeNeighbours(brickB, 'footprint').length, 2);
  assert.deepEqual(activeNeighbours(brickB, 'away').map((n) => n.id), ['school']);
  assert.equal(laySideOf(B, 'footprint'), null);
  assert.equal(laySideOf(B, 'carpark'), 'z+');
  assert.equal(laySideOf(brickB, 'footprint'), null);
  assert.equal(laySideOf(brickB, 'away'), 'x+');
});

test('level 2: footprint bad start plan stands, two floors with the whole core are too dear, core unweakened fails pile check', async () => {
  const brickLv = findLevel('brick'), brickB = brickLv.building(), bPrices = brickLv.prices;
  const bJobs = Object.fromEntries(brickLv.jobs.map((j) => [j.id, j]));
  const protect = { ...newProtect(), wrap: true, screen: true, water: true, street: true };

  // Bad start plan (long dividing walls + weakened core) stands
  const badPlan = bJobs.footprint.start();
  const badFired = simPlan(badPlan, brickB);
  const badRun = await run(badFired);
  const badM = measure(brickB, badRun, 'footprint', brickLv.floors);
  const badS = score(bJobs.footprint, badPlan, badFired.charges, protect, { ...badM, betPct: 0, price: checkPlan(badFired).price }, bPrices);
  const badRep = report(brickB, badRun, badFired, badM, brickLv.floors, { job: bJobs.footprint, plan: badPlan, protect, score: badS, prices: bPrices });
  badRun.dispose();
  assert.equal(badS.stars, 0);
  assert.equal(badRep.title, 'It still stands.');
  assert.match(badRep.tryThis, /load view|cross walls/i);
  assert.doesNotMatch(badRep.tryThis, /column/i);

  // Floors 0 & 3, middle first, core weakened on every floor
  const goodPlan = fromSim(levelExamples['brick-house'].footprint.good, brickB.grid.storeys);
  const goodFired = simPlan(goodPlan, brickB);
  const goodChk = checkPlan(goodFired);
  assert.ok(goodChk.price + protectPrice(goodPlan, protect, bPrices) <= bJobs.footprint.budget, `over budget: ${goodChk.price}`);
  const goodRun = await run(goodFired);
  const goodM = measure(brickB, goodRun, 'footprint', brickLv.floors);
  const goodS = score(bJobs.footprint, goodPlan, goodFired.charges, protect, { ...goodM, betPct: 0, price: goodChk.price }, bPrices);
  goodRun.dispose();
  // two charged floors and the core on every floor: the job is met, but it costs more than the client wants
  assert.ok(goodS.goal && goodS.clean && !goodS.wish, JSON.stringify({ goodM, goodS }));

  // Ground floor middle-first without weakening the core above fails pile check -> tip asks for the core on the upper floors
  const posB = (id) => brickB.members.find((m) => m.id === id).pos;
  const cross0 = brickB.members.filter((m) => m.storey === 0 && (m.kind === 'wall' || m.kind === 'core'));
  const raw = cross0.flatMap((m) => m.charges === 2 ? [{ id: m.id, type: 'cut', base: 0 }, { id: m.id, type: 'cut', base: 0 }] : [{ id: m.id, type: 'cut', base: 0 }]);
  const roughPlan = { goal: 'footprint', prep: [], charges: paint(raw, posB, [[0, 0], [12.5, 0]], 'start', 0.1), floorExtra: Array(brickB.grid.storeys).fill(0) };
  const roughFired = simPlan(roughPlan, brickB);
  const roughRun = await run(roughFired);
  const roughM = measure(brickB, roughRun, 'footprint', brickLv.floors);
  const strict = { ...bJobs.footprint, maxHeightPct: 26 }; // the job itself takes 36: numbers alone are enough there
  const roughS = score(strict, roughPlan, roughFired.charges, protect, { ...roughM, betPct: 0, price: checkPlan(roughFired).price }, bPrices);
  const roughRep = report(brickB, roughRun, roughFired, roughM, brickLv.floors, { job: strict, plan: roughPlan, protect, score: roughS, prices: bPrices });
  roughRun.dispose();
  assert.equal(roughS.pileOk, false);
  assert.equal(roughS.goal, false);
  assert.match(roughRep.tryThis, /core on the upper floors, from the 6th floor up/i);
});

test('level 2: away good plan lays to the right (x+) for 3 stars, bad plan tips right-end order', async () => {
  const brickLv = findLevel('brick'), brickB = brickLv.building(), bPrices = brickLv.prices;
  const bJobs = Object.fromEntries(brickLv.jobs.map((j) => [j.id, j]));
  const protect = { ...newProtect(), wrap: true, screen: true, water: true, street: true };

  // Good plan: right end first, wall by wall, left end wall stays as hinge, 10 charges -> 3 stars
  const goodPlan = fromSim(levelExamples['brick-house'].away.good, brickB.grid.storeys);
  const goodFired = simPlan(goodPlan, brickB);
  const goodChk = checkPlan(goodFired);
  assert.ok(goodChk.price + protectPrice(goodPlan, protect, bPrices) <= bJobs.away.budget);
  const goodRun = await run(goodFired);
  const goodM = measure(brickB, goodRun, 'away', brickLv.floors);
  const goodS = score(bJobs.away, goodPlan, goodFired.charges, protect, { ...goodM, betPct: 0, price: goodChk.price }, bPrices);
  const goodRep = report(brickB, goodRun, goodFired, goodM, brickLv.floors, { job: bJobs.away, plan: goodPlan, protect, score: goodS, prices: bPrices });
  goodRun.dispose();
  assert.equal(goodS.stars, 3, JSON.stringify({ goodM, goodS }));
  assert.equal(goodRep.title, 'It lay down to the right.');

  // Bad plan (middle first from job a) -> tip recommends starting from right end
  const badPlan = fromSim(levelExamples['brick-house'].away.bad, brickB.grid.storeys);
  const badFired = simPlan(badPlan, brickB);
  const badRun = await run(badFired);
  const badM = measure(brickB, badRun, 'away', brickLv.floors);
  const badS = score(bJobs.away, badPlan, badFired.charges, protect, { ...badM, betPct: 0, price: checkPlan(badFired).price }, bPrices);
  const badRep = report(brickB, badRun, badFired, badM, brickLv.floors, { job: bJobs.away, plan: badPlan, protect, score: badS, prices: bPrices });
  badRun.dispose();
  assert.ok(badS.stars < 3);
  assert.match(badRep.tryThis, /right end/i);
  assert.doesNotMatch(badRep.tryThis, /car park|column/i);
});

test('charge this floor only places: every support, all at 0.0 s; the notch of the tips has an order and a hinge', () => {
  const pencil = getBuilding('pencil-office'), prep = [{ id: 'K1-0', action: 'weaken' }, { id: 'K2-0', action: 'weaken' }, { id: 'S-0', action: 'remove' }];
  const notch = cutNotch(pencil, 'strip', 0, prep, { step: 0.6 });
  assert.equal(notch.side, 'z+');
  assert.equal(notch.charges.length, 10);
  assert.ok(notch.hinge.length === 4 && notch.hinge.every((id) => /^[A-D]1-0$/.test(id)));
  assert.equal(notch.charges.find((c) => c.id === 'A4-0').base, 0);
  assert.equal(notch.charges.find((c) => c.id === 'A2-0').base, 1.2);
  // an untouched core wall takes two
  assert.equal(cutNotch(pencil, 'strip', 6, []).charges.length, 12);
  const all = everySupport(pencil, 0, prep);
  assert.ok(all.length === 14 && all.every((c) => c.base === 0));
  // walls that carry, not the dividing walls; to the right, the left end wall stays
  const brick = getBuilding('brick-house');
  const away = cutNotch(brick, 'away', 0, prep);
  assert.ok(away.hinge.every((id) => id.startsWith('WA')) && away.charges.every((c) => !c.id.startsWith('WA') && brick.bodies[brick.members.find((m) => m.id === c.id).body].holds));
  // on its own ground there is no hinge
  assert.equal(cutNotch(brick, 'footprint', 0, []).hinge.length, 0);
});

test('levels 3 and 4: from the plan on the desk the tips lead to three stars in at most five steps', async () => {
  await loadSim();
  for (const lv of [findLevel('pencil'), findLevel('glass')]) for (const job of lv.jobs) {
    const b = lv.building(), plan = job.start(), protect = newProtect(), said = [], storey = new Map(b.members.map((o) => [o.id, o.storey]));
    let stars = 0;
    // the desk gives every number its seconds. byFloor: from the top down
    const number = (byFloor) => {
      const sets = new Map();
      for (const c of plan.charges) { const key = `${storey.get(c.id)} ${c.base}`; sets.set(key, [...(sets.get(key) ?? []), c]); }
      const list = [...sets.values()].map((l) => ({ ids: [...new Set(l.map((c) => c.id))], floor: storey.get(l[0].id), base: l[0].base }));
      list.sort((p, q) => (byFloor ? q.floor - p.floor : 0) || p.base - q.base);
      plan.charges = numbered(b, plan.charges, {}, list.map((l) => l.ids));
      plan.floorExtra.fill(0);
    };
    number(false);
    for (let step = 0; step <= 5; step++) {
      const fired = simPlan(plan, b), run = createRun(fired);
      while (!run.done) run.advance(400);
      const m = measure(b, run, job.goal, lv.floors);
      const s = score(job, plan, fired.charges, protect, { ...m, betPct: 0, betPays: false, price: checkPlan(fired).price, surcharge: 0 }, lv.prices);
      const { tip } = report(b, run, fired, m, lv.floors, { job, plan, protect, score: s, prices: lv.prices });
      if (!said.length && job.cuts.length > 1) {
        const early = [0, 1].map((misses) => report(b, run, fired, m, lv.floors, { job, plan, protect, score: s, prices: lv.prices, misses }).tip.text);
        assert.doesNotMatch(early[0], /\d+(st|nd|rd|th) |ground floor/); // the first miss says only why
        assert.match(early[1], /missing on/);
        console.log(early.join('\n'));
      }
      run.dispose();
      stars = s.stars;
      if (stars === 3 || step === 5) break;
      said.push(`${tip.kind} (${s.stars}★, ${Math.round(m.inZonePct)} %)`);
      console.log(`  ${tip.text}`);
      assert.ok(tip.text, said.join(', '));
      if (tip.kind === 'tower_floor' || tip.kind === 'tower_clear') {
        plan.charges = plan.charges.filter((c) => !tip.meta.clear?.includes(b.members.find((o) => o.id === c.id).storey));
        for (const f of tip.meta.storeys ?? []) {
          const done = cutNotch(b, job.goal, f, plan.prep, { step: job.rowStep });
          plan.charges = [...plan.charges.filter((c) => b.members.find((o) => o.id === c.id).storey !== f), ...done.charges];
        }
        number(true);
      } else if (tip.kind === 'tower_wait') number(true);
      else if (tip.kind === 'tower_weaken') for (const [id, action] of tip.meta.ids) {
        plan.prep.push({ id, action });
        const twice = plan.charges.findIndex((c, k) => c.id === id && plan.charges.findIndex((o) => o.id === id) !== k);
        if (twice >= 0) plan.charges.splice(twice, 1);
      }
      else if (tip.kind === 'wish_drop_corners') plan.charges = plan.charges.filter((c) => !tip.meta.remove.includes(c.id));
      else if (tip.kind === 'wish_drop_charges') {
        const last = [...plan.charges].sort((p, q) => q.base - p.base).slice(0, tip.meta.extra);
        plan.charges = plan.charges.filter((c) => !last.includes(c));
      } else if (tip.kind === 'wish_weaken_core') for (const id of tip.meta.cores) {
        plan.prep.push({ id, action: 'weaken' });
        plan.charges.splice(plan.charges.findIndex((c) => c.id === id), 1);
      }
      else if (tip.kind === 'windows_wrap') protect.wrap = true;
      else if (tip.kind === 'windows_screen') protect.screen = true;
      else if (tip.kind === 'windows_both') protect.wrap = protect.screen = true;
      else assert.fail(`no way to follow ${tip.kind}: ${tip.text}`);
      number(false); // taking one off closes the gap
    }
    console.log(job.id, said.join(' > '), '->', stars);
    assert.equal(stars, 3, `${job.id}: ${said.join(', ')}`);
  }
});

/** Runs a player's plan with every protection bought. */
async function stars(lv, job, prep, charges) {
  await loadSim();
  const b = lv.building(), protect = { ...newProtect(), wrap: true, screen: true, water: true, street: true };
  const plan = { goal: job.goal, prep, charges, floorExtra: Array(b.grid.storeys).fill(0) };
  const fired = simPlan(plan, b);
  if ((b.houses || b.towers) && checkPlan(fired).price > job.budget) return { stars: 0 }; // over budget: the plunger stays locked
  const run = createRun(fired);
  while (!run.done) run.advance(400);
  const m = measure(b, run, job.goal, lv.floors);
  const s = score(job, plan, fired.charges, protect, { ...m, betPct: 0, betPays: false, price: checkPlan(fired).price, surcharge: 0 }, lv.prices);
  const { tip } = report(b, run, fired, m, lv.floors, { job, plan, protect, score: s, prices: lv.prices });
  run.dispose();
  return { stars: s.stars, tip };
}
const weakCore = (b, from) => b.members.filter((m) => m.kind === 'core' && from(m.storey)).map((m) => ({ id: m.id, action: 'weaken' }));

test('the dull plan, buttons only, wins no job: every support of the ground floor, with or without an order', async () => {
  for (const lv of LEVELS) for (const job of lv.jobs) {
    const b = lv.building(), posOf = (id) => b.members.find((m) => m.id === id).pos, side = laySideOf(b, job.goal);
    const line = { 'z+': [[0, 7.5], [0, -7.5]], 'x+': [[12.5, 0], [-12.5, 0]] }[side] ?? [[0, 0], [12.5, 0]];
    const got = [];
    for (const [core, from] of [['no core', () => false], ['core below', (s) => s === 0], ['core all', () => true]]) {
      const prep = weakCore(b, from), charges = everySupport(b, 0, prep);
      const still = await stars(lv, job, prep, charges);
      const painted = await stars(lv, job, prep, paint(charges, posOf, line, side ? 'along' : 'start', 0.1));
      got.push(`${core} ${still.stars}/${painted.stars}`);
      assert.ok(still.stars < 2, `${lv.id} ${job.id} ${core}: ${still.stars} stars at one moment`);
      if (lv.id !== 'brick' || job.id !== 'footprint') assert.ok(painted.stars < 3, `${lv.id} ${job.id} ${core}: ${painted.stars} stars with one stroke`);
    }
    console.log(lv.id, job.id, got.join(', '));
  }
});

test('Brick House job 1, with a stricter pile: the core on the upper floors wins, and the tips lead there', async () => {
  const lv = findLevel('brick'), job = { ...lv.jobs[0], maxHeightPct: 26 }, b = lv.building(), posOf = (id) => b.members.find((m) => m.id === id).pos;
  const fire = (prep) => stars(lv, job, prep, paint(everySupport(b, 0, prep), posOf, [[0, 0], [12.5, 0]], 'start', 0.1));
  const low = await fire(weakCore(b, (s) => s === 0));
  assert.equal(low.tip.kind, 'weaken_core_upper');
  assert.equal((await fire([...weakCore(b, (s) => s === 0), ...low.tip.meta.cores.map((id) => ({ id, action: 'weaken' }))])).stars, 3);
  const all = await fire(weakCore(b, () => true));
  assert.equal(all.tip.kind, 'wish_keep_core');
  assert.equal((await fire(weakCore(b, () => true).filter((p) => !all.tip.meta.cores.includes(p.id)))).stars, 3);
});
test('state: two open tabs keep what each has won, and a damaged save still opens', () => {
  const kept = {}, storage = { getItem: (k) => kept[k] ?? null, setItem: (k, v) => { kept[k] = v; } }, a = createState(storage), b = createState(storage);
  b.stamp('QUACK'); b.record('harbour:chaos', 9000); a.stamp('WINDY'); a.record('harbour:chaos', 100);
  const c = createState(storage);
  assert.ok(c.stamped('QUACK') && c.stamped('WINDY')); assert.equal(c.best('harbour:chaos').damage, 9000);
  c.wipe(); assert.equal(createState(storage).stampCount, 0);
  kept[Object.keys(kept)[0]] = '{"plans":{}}'; assert.equal(createState(storage).stars('harbour:footprint'), 0);
});
