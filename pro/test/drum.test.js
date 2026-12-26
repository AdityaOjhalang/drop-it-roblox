// Level 7, The Drum: a round car park that hangs in its spiral, and what the game says about it.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkPlan, createRun, getBuilding, levelPlans, liveUse, loadSim, runs, spiralView } from '../src/sim/index.js';
import { byCharge, byHand, plan } from '../src/sim/examples-drum.js';

await loadSim();
const B = getBuilding('the-drum'), plans = levelPlans['the-drum'], DOWN = { ring: 0.8 };
const go = (p) => { const run = createRun(p); while (!run.done) run.advance(1000); return run; };
const said = (...a) => go(plan(...a)).result;
/** the same plan with these turns cut by charges too, at the start */
const cutToo = (p, turns) => ({ ...p, charges: [...byCharge(turns), ...p.charges] });

test('the building: 16 columns and 4 ramp quarters per storey, floors of any convex shape', () => {
  assert.equal(B.members.length, 200); assert.equal(B.bodies.length, 280);
  assert.ok(B.members.every((m, i) => B.index.get(m.id) === i && m.name.startsWith(m.short)));
  assert.ok(B.bodies.filter((b) => b.kind === 'slab' || b.kind === 'ramp').every((b) => b.parts[0].hull.length >= 24));
  assert.ok(Object.values(liveUse({ building: B.id }).use).every((u) => u < 0.6));
});

test('the plan check: a quarter is cut by hand or by two charges, a column is weakened, nothing else', () => {
  const p = (prep, charges = []) => checkPlan({ building: B.id, goal: 'down', prep, charges });
  assert.equal(p(byHand([3, 5])).price, 2 * 600);
  assert.equal(p([], byCharge([0])).price, 2000);
  assert.ok(!p([{ id: 'R1-3', action: 'weaken' }]).ok && !p([{ id: 'A1-0', action: 'remove' }]).ok && !p(byHand([0]), byCharge([0])).ok && !p([], [...byCharge([0]), ...byCharge([0])]).ok);
  assert.equal(p(byHand([0])).warning, 'falls'); assert.equal(p(byHand([3])).warning === 'falls', false);
});

test('the view per turn: load of the columns, how a turn is cut, whole turns in a row as one chain', () => {
  const pct = (p) => spiralView(B, p).map((t) => Math.round(t.use * 100));
  assert.deepEqual(pct({}).slice(0, 4), [50, 45, 40, 35]);
  assert.deepEqual(pct({ prep: byHand([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]) }).slice(0, 4), [142, 127, 113, 98]);
  const v = spiralView(B, { prep: byHand([3, 6]), charges: byCharge([0]) });
  assert.deepEqual(v.map((t) => t.by), ['charge', null, null, 'hand', null, null, 'hand', null, null, null]);
  assert.deepEqual(v.map((t) => t.chain?.join('-') ?? null), [null, '1-2', '1-2', null, '4-5', '4-5', null, '7-9', '7-9', '7-9']);
  assert.equal(spiralView(B, { charges: byCharge([0]).slice(1) })[0].by, null, 'one charge does not cut a quarter');
  assert.deepEqual(runs([true, false, true, true]), [[0, 0], [2, 3]]);
});

test('the good plans win, the same with the spiral whole stand, the others lose', () => {
  for (const L of Object.values(plans)) {
    for (const [name, p] of [...L.good, ...L.second]) {
      assert.deepEqual(checkPlan(p).errors, []); assert.equal(go(p).result.stars, 3, name);
      const r = go({ ...p, prep: [], charges: p.charges.filter((c) => c.id[0] !== 'R') }).result;
      assert.ok(r.how === 'stands' && r.spiral.why === 'hangs' && r.heightLeftPct > 98, `${name}, spiral whole`);
    }
    for (const [name, p] of [...L.obvious, ...L.few]) { assert.deepEqual(checkPlan(p).errors, [], name); assert.equal(go(p).result.stars, 0, name); }
  }
});

test('the good orders of levels 1 to 6 fail here: the house hangs in its spiral', () => {
  for (const [goal, L] of Object.entries(plans)) { assert.equal(L.older.length, 5); for (const [name, p] of L.older) { const r = go(p).result; assert.equal(r.stars, 0, `${goal}: ${name}`); assert.equal(r.spiral.why, 'hangs', name); } }
});

test('"hangs in its spiral" is true: these turns are whole at the end, and with the lowest two cut it comes down', () => {
  const p = plan('down', [[3, 5, 7, 9], []], { ring: 0.6 }), r = go(p).result;
  assert.match(r.summary, /^Turns 0 to 2 are still whole\. The columns of the ground floor are gone, but the house hangs in its spiral\.$/);
  assert.deepEqual(r.spiral.whole, [0, 1, 2, 4, 6, 8]);
  assert.equal(go(cutToo(p, [0, 1])).result.stars, 3);
});

test('"together they hold" is true: the floors over the named turns stay one block, and it goes when one of them is cut too', () => {
  const p = plan('down', [[3, 7, 9], [0, 1]], { ring: 0.6 }), run = go(p), r = run.result;
  assert.equal(r.spiral.why, 'chain');
  assert.match(r.summary, /^Turns 4 to 6 are still whole\. Together they hold their floors\.$/);
  const end = run.pose(run.ticks), high = (s) => { const l = B.bodies.map((b, i) => i).filter((i) => B.bodies[i].kind === 'slab' && B.bodies[i].storey === s); return l.reduce((a, i) => a + end[i * 7 + 1], 0) / l.length; };
  assert.ok(high(6) - high(4) > 0.8 * 2 * B.grid.height, `${high(6) - high(4)}`);
  assert.equal(go({ ...p, prep: [...p.prep, ...byHand([5])] }).result.stars, 3);
});

test('"fell early" is true: it moved before the first charge, and with charges on those turns it wins', () => {
  const run = go(plan('down', [[1, 3, 5, 7, 9], [0]], { ring: 0.6 })), r = run.result;
  assert.ok(r.early && r.spiral.why === 'early' && run.events.find((e) => e.type === 'release').tick < run.fireTick);
  assert.match(r.summary, /^Turn 1 was cut by hand, but the columns of the 1st floor cannot carry the house alone\. It fell before the first charge\.$/);
  assert.equal(r.advice, 'Cut turn 1 with charges, not by hand.');
  assert.equal(said('down', [[3, 5, 7, 9], [0, 1]], { ring: 0.6 }).stars, 3);
});

test('a flat landing: all at once, the inner ring that broke by itself, the turn that held until last', () => {
  const by = (word) => go(plans.down.obvious.find(([n]) => n.includes(word))[1]);
  for (const [word, why, text] of [['all columns at one moment', 'once', /^All columns went at the same moment/], ['outer ring first', 'outer', /^The outer ring went first\. The inner ring .* broke at once/], ['cut last', 'late', /^Turn 0 held the house up while its columns went/]]) {
    const run = by(word), r = run.result, burst = run.events.find((e) => e.type === 'burst');
    assert.equal(r.spiral.why, why); assert.match(r.summary, text); assert.ok(burst && r.blow && r.neighbours.every((n) => n.hit > 0.15 && /The ground shook/.test(n.first.text)), word);
  }
  const { log } = by('outer ring first').houses[0], inner = log.filter((l) => B.members[l.member]?.ring === 0 && B.members[l.member].storey === 0 && ['blast', 'fail', 'crushed'].includes(l.type));
  assert.ok(inner.every((l) => l.type !== 'blast'), 'no charge took the inner ring');
  // rule: a turn that is cut when its columns are gone lets go of all of them in that moment
  const late = by('cut last'); assert.ok(Math.abs(late.events.find((e) => e.type === 'release').tick - (late.fireTick + 144)) <= 1);
});

test('the side it leaned to and the vault are where the floors lie', () => {
  const of = (word) => go(plans.vault.obvious.find(([n]) => n.includes(word))[1]).result;
  const west = of('begun in the west'); assert.ok(west.move[0] < -3 && west.side === 'x-'); assert.match(west.summary, /leaned to the west .* The columns there went first/);
  const straight = of('best plan of the first job'); assert.ok(Math.abs(straight.move[0]) < 4 && straight.spiral.onVault > 0.2); assert.match(straight.summary, /^It came straight down, and 31 % of the floors lie on the vault\.$/);
  for (const [name, p] of [...plans.vault.good, ...plans.vault.second]) { const r = go(p).result; assert.ok(r.move[0] > 4 && r.spiral.onVault <= 0.2, name); }
});

test('same plan, same result, whatever the order of the entries', () => {
  const p = plans.down.good[0][1]; assert.equal(go(p).hash, go({ ...p, prep: [...p.prep].reverse(), charges: [...p.charges].reverse() }).hash);
  assert.equal(go(p).hash, 'eaebcc0e', 'the result of the accepted proof');
});

test('every text can be read', () => {
  for (const L of Object.values(plans)) for (const [name, p] of Object.values(L).flat()) {
    const r = go(p).result, all = [r.title, r.summary, ...(r.stars ? [] : [r.advice]), ...r.causes.map((c) => c.text)];
    for (const t of all) assert.ok(t.length > 10 && /^[A-Z].*\.$/.test(t) && !/undefined|NaN|null|\[|  /.test(t), `${name}: ${t}`);
  }
});
