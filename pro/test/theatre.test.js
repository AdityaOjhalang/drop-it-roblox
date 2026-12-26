// Level 6, the old theatre: a wall that must stay, ties and props, and what the game says about them.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkPlan, createRun, frontView, getBuilding, levelPlans, liveUse, loadSim } from '../src/sim/index.js';
import { cutTies, order, plan, props } from '../src/sim/examples-theatre.js';
import { findLevel, fromSim, LEVELS } from '../src/game/levels.js';
import { score, simPlan } from '../src/game/rules.js';
import { measure, report } from '../src/game/report.js';
import { theatreDone } from '../src/game/theatre.js';
import { newProtect } from '../src/game/state.js';

await loadSim();
const B = getBuilding('old-theatre'), plans = levelPlans['old-theatre'], HIGH = cutTies('ABCD', [2, 3, 4]);
const go = (p) => { const run = createRun(p); while (!run.done) run.advance(1000); return run; };
const pct = (l) => l.map((v) => Math.round(v * 100));

test('the building: ties and props are fittings, the wall stands at the end of the bodies', () => {
  assert.equal([...B.fittings.values()].filter((f) => f.kind === 'tie').length, 16);
  assert.equal([...B.fittings.values()].filter((f) => f.kind === 'prop').length, 4);
  assert.ok(B.bodies.slice(-16).every((b) => b.kind === 'front') && B.bodies.length === B.inner.bodies.length + 16);
  assert.ok(B.members.every((m, i) => B.index.get(m.id) === i));
  assert.ok(Object.values(liveUse({ building: B.id, prep: [], charges: [] }).use).every((u) => u < 0.6));
});

test('the plan check knows ties and props, their price, and refuses what is wrong', () => {
  const p = (prep) => checkPlan(plan('yard', [prep], []));
  assert.equal(p([...cutTies('B'), ...props('BC')]).price, 4 * 300 + 2 * 1500);
  assert.ok(!p([{ id: 'T-B9', action: 'untie' }]).ok && !p([{ id: 'T-B4', action: 'prop' }]).ok && !p([...props('B'), ...props('B')]).ok);
  assert.ok(!checkPlan({ building: 'harbour-house', prep: props('B'), charges: [] }).ok);
});

test('the two bars: untouched it stands, cut free it tips, two props in the middle hold it', () => {
  const view = (...prep) => frontView(B, plan('yard', prep, []));
  assert.ok(pct(view().stand).every((v) => v < 15) && pct(view().pull).every((v) => v > 1000));
  assert.ok(view(cutTies()).stand.some((v) => v > 1));
  assert.ok(view(cutTies(), props('B')).stand.every((v) => v < 1));
  const low = view(HIGH, props('BC'));
  assert.ok(low.stand.every((v) => v < 0.5) && low.pull.every((v) => v < 1));
});

test('the good plans win, the same with all ties left lose, the others lose', () => {
  for (const [goal, L] of Object.entries(plans)) {
    for (const [name, p] of [...L.good, ...L.second]) {
      const r = go(p).result;
      assert.equal(r.stars, 3, name);
      assert.ok(r.front.kept && r.fallenPct >= 90, name);
      assert.notEqual(go({ ...p, prep: p.prep.filter((x) => x.action !== 'untie') }).result.stars, 3, `${name}, ties left`);
    }
    for (const [name, p] of [...L.obvious, ...L.few, ...L.older]) assert.notEqual(go(p).result.stars, 3, `${goal}: ${name}`);
  }
});

test('what the game says is what happened', () => {
  const said = (goal, ...a) => go(plan(goal, ...a)).result, lay = order(0, 0.5, 1, 1.5);
  const tied = go(plan('yard', [props('BC')], lay)), r = tied.result, tip = r.front.tips[0];
  assert.match(r.summary, new RegExp(`^The high tie on strip ${tip.strip} pulled the front wall down\\.$`));
  // that strip really leaves its place then, towards the house, and not before
  const piece = B.bodies.findIndex((b) => b.id === `front-${tip.strip}3`), off = (t) => tied.pose(Math.round(t))[piece * 7 + 2] - B.bodies[piece].pos[2];
  assert.ok(Math.abs(off(tip.tick - 2)) < 0.01 && off(tip.tick + 90) < -0.3, `${off(tip.tick - 2)} ${off(tip.tick + 90)}`);
  assert.match(said('yard', [cutTies()], lay).summary, /^The ties of strip B are cut and no prop holds it\. .* before you fired\.$/);
  assert.match(said('workshop', [cutTies(), props('ABCD')], lay).summary, /fell into the workshop/);
  assert.match(said('yard', [cutTies(), props('BC')], order(0)).summary, /still stands/);
  const row5 = said('yard', [cutTies(), props('ABCD')], order(1.2, 0.5, 0, 0.5, 1.2));
  assert.ok(/The foyer fell against the front wall and cracked it/.test(row5.summary) && row5.front.stands && !row5.front.kept, row5.summary);
});

const level = findLevel('theatre'), [yard, workshop] = level.jobs;
/** fired as the page does it, with the protection that is given */
function play(job, p, protect, misses) {
  const fired = simPlan(p, B), run = go(fired), price = checkPlan(fired).price, m = measure(B, run, job.goal, level.floors);
  const s = score(job, p, fired.charges, protect, { ...m, betPct: 0, betPays: false, price, surcharge: 0 }, level.prices);
  const rep = report(B, run, fired, m, level.floors, { job, plan: p, protect, score: s, prices: level.prices, misses });
  run.dispose();
  return { s, m, rep, fired };
}
/** does what the advice says, as a player would */
function follow({ kind, meta, text }, p, protect) {
  const add = (id) => { if (!p.prep.some((o) => o.id === id)) p.prep.push({ id, action: B.fittings.get(id).action }); };
  if (kind === 'theatre_ties' || kind === 'theatre_props') meta.ids.forEach(add);
  else if (kind === 'theatre_spare') p.prep = p.prep.filter((o) => !meta.ids.includes(o.id));
  else if (kind === 'theatre_row5') p.charges = p.charges.filter((c) => !meta.ids.includes(c.id));
  else if (kind === 'theatre_rows') p.charges.push(...meta.ids.map((id) => ({ id, type: 'cut', base: 0 })));
  else if (kind === 'theatre_order') { p.floorExtra = p.floorExtra.map(() => 0); for (const c of p.charges) c.base = meta.order[Number(c.id[1]) - 1] ?? c.base; }
  else if (kind === 'windows_wrap') protect.wrap = true;
  else if (kind === 'windows_screen') protect.screen = true;
  else if (kind === 'windows_both') protect.wrap = protect.screen = true;
  else if (kind === 'wish_drop_water') protect.water = false;
  else if (kind === 'wish_drop_screen') protect.screen = false;
  else assert.fail(`no way to follow ${kind}: ${text}`);
}
test('from the first plan the advice leads to three stars in at most four steps, from the other natural ones in at most six', () => {
  const starts = [[yard, 'the desk', yard.start()], [workshop, 'the desk', workshop.start()],
    ...[yard, workshop].flatMap((job) => [...plans[job.goal].obvious, ...plans[job.goal].few].map(([name, p]) => [job, name, fromSim(p, 6)]))];
  for (const [job, name, p] of starts) {
    const protect = newProtect(), said = [];
    let s = null;
    const most = name === 'the desk' ? 4 : 6;
    for (let step = 0; step <= most; step++) {
      const r = play(job, p, protect, step);
      s = r.s;
      if (s.stars === 3 || step === most) break;
      const tip = r.rep.tip;
      said.push(`${tip.kind} (${r.m.front.why}, ${s.stars}★)`);
      console.log(`  ${r.rep.summary} | ${tip.text}`);
      const done = () => theatreDone(B, tip, p) ?? null;
      assert.ok(!done(), `${tip.kind}: done before the player did it`);
      follow(tip, p, protect);
      if (tip.kind.startsWith('theatre')) assert.ok(done(), `${tip.kind}: Marta still asks for it`);
    }
    console.log(job.id, name, said.join(' > '), '->', s.stars);
    assert.equal(s.stars, 3, `${job.id} ${name}: ${said.join(', ')}`);
    assert.ok(s.spent <= job.budget);
  }
});

test('the first miss says why and gives a direction, only the second one says what to do', () => {
  const desk = [0, 1].map((misses) => play(yard, yard.start(), newProtect(), misses).rep.tip.text);
  assert.equal(desk[0], 'What holds the front today pulls it down when the house goes. Which ties pull hardest?');
  assert.equal(desk[1], 'What holds the front today pulls it down when the house goes. Cut the ties of the three upper rows. The lowest row may stay.');
  for (const job of [yard, workshop]) for (const [name, p] of plans[job.goal].obvious) {
    const { s, rep } = play(job, fromSim(p, 6), newProtect(), 0);
    if (!s.goal) assert.doesNotMatch(rep.tip.text, /strips? [A-D]|\d\.\d s|the three upper/, name);
  }
});

test('it opens after the street, and no plan of an older level wins here', () => {
  assert.deepEqual([level.unlock.key, level.unlock.minStars], ['street:row', 1]);
  assert.ok(LEVELS.indexOf(level) === LEVELS.findIndex((l) => l.id === 'street') + 1);
  for (const job of [yard, workshop]) for (const [name, p] of plans[job.goal].older) assert.ok(!play(job, fromSim(p, 6), newProtect(), 0).s.goal, `${job.id}: ${name}`);
});
