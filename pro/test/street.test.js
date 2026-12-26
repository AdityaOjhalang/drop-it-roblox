// Level 5, the old street: four houses in one world, and what the game says about them.
import assert from 'node:assert/strict';
import { harbourHouse } from '../src/look/harbour.js';
import { test } from 'node:test';
import { checkPlan, createRun, getBuilding, levelExamples, levelPlans, loadSim } from '../src/sim/index.js';
import { lay, weaken } from '../src/sim/examples-street.js';
import { emptyPlan, findLevel, fromSim, LEVELS } from '../src/game/levels.js';
import { score, simPlan } from '../src/game/rules.js';
import { measure, report } from '../src/game/report.js';
import { createState, newProtect } from '../src/game/state.js';
import { strip, tipDone } from '../src/ui/street.js';
import { street as proof } from '../domino/plans.js';

await loadSim();
const B = getBuilding('old-street'), level = findLevel('street'), [row, one] = level.jobs, plans = levelPlans['old-street'];
const go = (plan) => { const run = createRun(plan); while (!run.done) run.advance(1000); return run; };
const result = (goal, prep, ...charges) => go({ building: 'old-street', goal, prep, charges: charges.flat() }).result;
/** fired as the page does it, with the protection that is given */
function play(job, plan, protect, misses) {
  const fired = simPlan(plan, B), run = go(fired), price = checkPlan(fired).price, m = measure(B, run, job.goal, level.floors);
  const s = score(job, plan, fired.charges, protect, { ...m, betPct: 0, betPays: false, price, surcharge: 0 }, level.prices);
  const rep = report(B, run, fired, m, level.floors, { job, plan, protect, score: s, prices: level.prices, misses });
  run.dispose();
  return { s, m, rep, fired };
}
const wrapped = () => ({ ...newProtect(), wrap: true, water: true, street: true });

test('the street is the one that was measured in the proof', () => {
  assert.deepEqual(B.houses.map((h) => h.grid.x), proof.houses.map((h) => h.grid.x));
  proof.houses.forEach((h, k) => assert.equal(B.houses[k].grid.storeys, h.grid.storeys));
  assert.ok(B.members.every((m, i) => B.index.get(m.id) === i && B.bodies[m.body].house === m.house));
});

test('nothing falls by itself, also not after the preparation of the good plans', () => {
  for (const [goal, L] of Object.entries(plans)) for (const [name, p] of [...L.good, ...L.second]) {
    const r = result(goal, p.prep);
    assert.ok(r.houses.every((h) => !h.down && h.start === null), name);
  }
});

test('the good plans win and the others do not, and the report names the house that stopped the row', () => {
  for (const L of Object.values(plans)) for (const [name, p] of L.good) assert.equal(go(p).result.stars, 3, name);
  const bad = go(levelExamples['old-street'].row.bad).result;
  assert.equal(bad.stars, 0);
  assert.equal(bad.stop.house, 2);
  assert.equal(bad.stop.why, 'firm');
  assert.match(bad.summary, /The Old Bank stopped the row: its columns are thicker and only \d+ % used\. The push was not enough\./);
  // whole ground floors at one moment, and what won in the first levels
  for (const [name, p] of plans.row.obvious.slice(6)) assert.equal(go(p).result.stars, 0, name);
  for (const [name, p] of plans.one.obvious.slice(6)) assert.equal(go(p).result.stars, 0, name);
  for (const [name, p] of plans.row.few) assert.ok(go(p).result.stars < 3, name);
});

test('what a chain says is what happened: who hit whom, when, and in which order', () => {
  const run = go(plans.row.second[1][1]), { houses } = run.result;
  for (const k of [2, 1, 0]) {
    assert.equal(houses[k].cause, k + 1);
    assert.ok(houses[k].hit <= houses[k].start && houses[k].start > houses[k + 1].start && houses[k].move < 0);
    const knock = run.events.find((e) => e.type === 'knock' && B.bodies[e.body].house === k);
    assert.ok(Math.abs((knock.tick - run.fireTick) / 60 - houses[k].hit) < 0.2, `${houses[k].name} ${knock.tick}`);
  }
});

test('wrong way, straight down, cut too high: each has its own true sentence', () => {
  const right = result('row', weaken('bank'), lay('shop', 'right'));
  assert.ok(right.neighbours[0].hit > 0.1 && /Hat Shop fell on the bakery/.test(right.summary), right.summary);
  const high = result('row', weaken('bank'), lay('hats', 'left', { s: 4 }));
  assert.ok(high.stars < 3 && /4th floor|stopped the row/.test(high.summary), high.summary);
  const away = result('row', weaken('bank'), lay('hats', 'right'));
  assert.ok(away.houses[2].hit === null && away.stars === 0, away.summary);
});

/** does what the advice says, as a player would */
function follow(tip, plan, protect) {
  const { kind, meta } = tip, houseOf = (id) => B.members[B.index.get(id)].house, name = ['shop', 'laundry', 'bank', 'hats'];
  if (meta?.clear) plan.charges = plan.charges.filter((c) => !meta.clear.includes(houseOf(c.id)));
  if (meta?.to && kind !== 'street_idle') plan.charges = [...plan.charges.filter((c) => houseOf(c.id) !== meta.house), ...fromSim({ goal: plan.goal, prep: [], charges: lay(name[meta.house], meta.to) }, 9).charges];
  else if (kind === 'street_weaken') plan.prep.push(...meta.ids.map((id) => ({ id, action: 'weaken' })));
  else if (kind === 'street_hinge') { const row = (c) => B.members[B.index.get(c.id)].pos[0], late = plan.charges.filter((c) => houseOf(c.id) === meta.house).sort((a, b) => b.base - a.base)[0]; plan.charges = plan.charges.filter((c) => row(c) !== row(late)); }
  else if (kind === 'street_spare') plan.prep = plan.prep.filter((p) => !meta.spare.includes(houseOf(p.id)));
  else if (kind === 'windows_wrap') protect.wrap = true;
  else if (kind === 'windows_screen') protect.screen = true;
  else if (kind === 'windows_both') protect.wrap = protect.screen = true;
  else if (kind === 'wish_drop_water') protect.water = false;
  else if (kind === 'wish_drop_screen') protect.screen = false;
  else if (kind !== 'street_idle') assert.fail(`no way to follow ${kind}: ${tip.text}`);
}
test('from the first plan the advice leads to three stars in at most four steps', () => {
  const starts = [[row, 'the desk', row.start()], [one, 'empty', emptyPlan('one', 9)],
    ...[['row', 3], ['row', 4], ['row', 6], ['one', 0], ['one', 1], ['one', 3], ['one', 7]].map(([goal, i]) => [goal === 'row' ? row : one, plans[goal].obvious[i][0], fromSim(plans[goal].obvious[i][1], 9)])];
  for (const [job, name, plan] of starts) {
    const protect = newProtect(), said = [];
    let s = null;
    for (let step = 0; step <= 4; step++) {
      const r = play(job, plan, protect);
      s = r.s;
      if (s.stars === 3 || step === 4) break;
      said.push(`${r.rep.tip.kind} (${s.stars}★)`);
      console.log(`  ${r.rep.tip.text}`);
      assert.ok(r.rep.tip.text, `${name}: ${said}`);
      assert.ok(!tipDone(B, r.rep.tip, plan, protect), `${r.rep.tip.kind}: done before the player did it`);
      follow(r.rep.tip, plan, protect);
      assert.ok(tipDone(B, r.rep.tip, plan, protect), `${r.rep.tip.kind}: Marta still asks for it`);
    }
    console.log(job.id, name, said.join(' > '), '->', s.stars);
    assert.equal(s.stars, 3, `${job.id} ${name}: ${said.join(', ')}`);
    assert.ok(s.spent <= job.budget);
  }
});

test('the first miss says why and gives a direction, only the second one says which rows', () => {
  const desk = [0, 1].map((misses) => play(row, row.start(), newProtect(), misses).rep.tip);
  assert.equal(desk[0].text, 'One push was not enough for the Old Bank: it needs one from the other end too.');
  assert.match(desk[1].text, /Charge rows D, C and B on the ground floor of the Bookshop, D first\.$/);
  for (const [goal, job] of [['row', row], ['one', one]]) for (const [name, p] of plans[goal].obvious) {
    const { s, rep } = play(job, fromSim(p, 9), newProtect(), 0);
    if (!s.goal) assert.doesNotMatch(rep.tip.text, /rows [A-Z]|every (column|wall)/, name);
  }
});

test('the card of a house shows from when to when it fires', () => {
  const card = (charges) => strip(B, { goal: 'row', house: 0, use: {}, plan: fromSim({ goal: 'row', prep: [], charges }, 9) });
  assert.match(card(lay('shop', 'right')), /<small>6, 0\.0 to 1\.0 s<\/small>/);
  assert.match(card(lay('shop', 'right').map((c) => ({ ...c, delay: 0 }))), /<small>6 at 0\.0 s<\/small>/);
});

test('the remark belongs to the long row only, and the save keeps it', () => {
  const met = (p) => { const r = go(p).result; return r.stars === 3 && row.secret.met({ plan: p, houses: r.houses }); };
  assert.ok(met(plans.row.second[1][1]));
  assert.ok(!met(plans.row.good[0][1]) && !met(plans.row.second[0][1]));
  const kept = {}, storage = { getItem: (k) => kept[k] ?? null, setItem: (k, v) => { kept[k] = v; } };
  createState(storage, { openAll: true }).found('street:row');
  const again = createState(storage, { openAll: true });
  assert.ok(again.secret('street:row') && !again.secret('street:one'));
  // nobody is told before
  const said = JSON.stringify([level, ...LEVELS.filter((l) => l !== level).flatMap((l) => l.jobs)], (k, v) => (k === 'secret' ? undefined : v));
  assert.doesNotMatch(said, /roll up|long row|only one house|one house is enough/i);
});

test('four houses, four faces: everything outside hangs on the body it belongs to', () => {
  const H = harbourHouse(B);
  assert.equal(new Set(H.houses.map((h) => h.style)).size, 4);
  let from = 0;
  for (const [k, h] of H.houses.entries()) {
    const roof = h.parts.filter((p) => p.roof), top = h.levels.at(-1);
    assert.ok(roof.length > 20 && roof.every((p) => p.bd >= 0 && B.houses[k].bodies[p.bd].storey === 8), B.houses[k].name);
    assert.ok(roof.every((p) => p.k !== 'box' || p.c[1] + p.s[1] / 2 < top + 5));
    assert.ok(h.parts.some((p) => /Sign$/.test(p.m)), 'its name is on the ground floor');
    assert.ok(!H.windows.some((w) => /^x/.test(w.side)), 'the side walls are bare');
    from += h.bodies.length;
  }
  assert.equal(from, H.bodies.length);
});
