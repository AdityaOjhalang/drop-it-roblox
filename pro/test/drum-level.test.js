// Level 7, The Drum, as a contract: the texts, what a tap on a turn and a stroke over the ring do, and Marta's advice up to three stars.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkPlan, createRun, getBuilding, levelPlans, loadSim, spiralView } from '../src/sim/index.js';
import { cutTurn, DRUM, drumDone, drumTip, missingTurns, paintRing, readStroke } from '../src/game/drum.js';
import { fromSim } from '../src/game/levels.js';
import { measure, report } from '../src/game/report.js';
import { score, simPlan } from '../src/game/rules.js';
import { newProtect } from '../src/game/state.js';

await loadSim();
const B = getBuilding('the-drum'), plans = levelPlans['the-drum'], [down, vault] = DRUM.jobs, STROKE = { out: [[0, 0], [7, 4], [13, 8]], across: [[15, 0], [0, 1], [-15, 0]] };

/** fired as the page does it, with the protection that is given */
function play(job, p, protect, misses) {
  const fired = simPlan(p, B), run = createRun(fired); while (!run.done) run.advance(1000);
  const res = run.result, price = checkPlan(fired).price, m = { ...measure(B, run, job.goal, DRUM.floors), front: res.spiral }; // front: what the simulation says is lost is lost
  const s = score(job, p, fired.charges, protect, { ...m, betPct: 0, betPays: false, price, surcharge: 0 }, DRUM.prices), ctx = { building: B, job, plan: p, fired, res, s, prices: DRUM.prices, protect, misses };
  const tip = (s.stars < 3 && drumTip(ctx)) || report(B, run, fired, m, DRUM.floors, { ...ctx, score: s }).tip;
  run.dispose();
  return { s, res, tip };
}
/** does what the advice says, as a player would */
function follow({ kind, meta, text }, p, protect) {
  if (kind === 'drum_turns') for (const [s, by] of meta.turns) cutTurn(p, B, s, by);
  else if (kind === 'drum_columns') p.charges.push(...meta.ids.map((id) => ({ id, type: 'cut', base: 0.6 })));
  else if (kind === 'drum_strong') p.prep = p.prep.filter((o) => !meta.ids.includes(o.id));
  else if (kind === 'drum_order') p.charges = paintRing(p.charges, B, STROKE[meta.stroke]);
  else if (kind === 'windows_wrap') protect.wrap = true;
  else if (kind === 'windows_screen') protect.screen = true;
  else if (kind === 'windows_both') protect.wrap = protect.screen = true;
  else if (kind === 'wish_drop_water') protect.water = false;
  else if (kind === 'wish_drop_screen') protect.screen = false;
  else assert.fail(`no way to follow ${kind}: ${text}`);
}

test('a tap cuts a turn by hand or by charge and makes it whole again, whichever quarter was gone', () => {
  const p = { prep: [{ id: 'R3-4', action: 'remove' }], charges: [] }, by = () => spiralView(B, p)[4].by;
  cutTurn(p, B, 4, 'charge'); assert.deepEqual([by(), p.prep.length, p.charges.length], ['charge', 0, 2]);
  cutTurn(p, B, 4, 'hand'); assert.deepEqual([by(), p.prep.length, p.charges.length], ['hand', 1, 0]);
  cutTurn(p, B, 4, null); assert.equal(by(), null);
  assert.deepEqual(missingTurns(B, down.start()), [[1, 'charge'], [4, 'hand'], [7, 'hand']]);
  assert.deepEqual(missingTurns(B, { prep: [], charges: [] }), [[0, 'charge'], [1, 'charge'], [3, 'hand'], [5, 'hand'], [7, 'hand'], [9, 'hand']]);
});

test('one stroke is an order: outwards, round the ring, or across, and the ramp stays first', () => {
  const at = (pts) => Object.fromEntries(paintRing(['A1-0', 'A2-0', 'C2-0', 'E1-0', 'E2-0', 'G2-0', 'R1-0'].map((id) => ({ id })), B, pts).map((c) => [c.id, c.base]));
  const arc = (r, from, to) => Array.from({ length: 31 }, (_, i) => { const a = (from + (to - from) * i / 30) * Math.PI / 180; return [r * Math.cos(a), r * Math.sin(a)]; });
  assert.deepEqual(at(STROKE.out), { 'A1-0': 0.6, 'A2-0': 1.2, 'C2-0': 1.2, 'E1-0': 0.6, 'E2-0': 1.2, 'G2-0': 1.2, 'R1-0': 0 });
  const round = at(arc(14, 0, 340)); assert.ok(round['A2-0'] < round['C2-0'] && round['C2-0'] < round['E2-0'] && round['E2-0'] < round['G2-0'] && round['A2-0'] < round['A1-0']);
  const back = at(arc(5.8, 0, -340)); assert.ok(back['G2-0'] < back['C2-0'] && back['A1-0'] < back['A2-0']);
  const across = at(STROKE.across); assert.ok(across['A2-0'] < across['C2-0'] && across['C2-0'] < across['E2-0'] && Math.abs(across['C2-0'] - across['G2-0']) < 0.25);
  assert.deepEqual([STROKE.out, arc(14, 45, 300), STROKE.across].map((l) => readStroke(B, l).kind), ['out', 'round', 'across']);
});

test('from the plan on the desk the advice leads to three stars in at most four steps, from the other natural plans in at most six', () => {
  for (const job of DRUM.jobs) for (const [name, p] of [['the desk', job.start()], ...[...plans[job.goal].obvious, ...plans[job.goal].few].map(([n, q]) => [n, fromSim(q, 10)])]) {
    const protect = newProtect(), said = [], most = name === 'the desk' ? 4 : 6;
    let s = null;
    for (let step = 0; step <= most; step++) {
      const r = play(job, p, protect, step); s = r.s;
      if (s.stars === 3 || step === most) break;
      said.push(`${r.tip.kind} (${r.res.spiral.why}, ${s.stars}★)`);
      if (name === 'the desk') console.log(`  ${r.res.summary} | ${r.tip.text}`);
      assert.ok(!drumDone(B, r.tip, p), `${r.tip.kind}: done before the player did it`);
      follow(r.tip, p, protect);
      if (r.tip.kind.startsWith('drum')) assert.ok(drumDone(B, r.tip, p), `${r.tip.kind}: Marta still asks for it`);
    }
    console.log(job.id, name, said.join(' > '), '->', s.stars, s.spent);
    assert.equal(s.stars, 3, `${job.id} ${name}: ${said.join(', ')}`); assert.ok(s.spent <= job.budget);
  }
});

test('the first miss gives only the reason and a direction', () => {
  for (const job of DRUM.jobs) for (const [name, p] of [['the desk', null], ...plans[job.goal].obvious]) {
    const { s, tip } = play(job, p ? fromSim(p, 10) : job.start(), newProtect(), 0);
    if (!s.goal) { assert.match(tip.text, /\?$/, name); assert.doesNotMatch(tip.text, /turns? \d|by charge|Paint|\b[A-H][12]?\b(?! house)/, name); }
  }
});

test('it opens after the theatre, and no plan of an older level wins here', () => {
  assert.deepEqual([DRUM.unlock.key, DRUM.unlock.minStars], ['theatre:yard', 1]);
  for (const job of DRUM.jobs) { assert.equal(job.hintNotes.length, 3); for (const [name, p] of plans[job.goal].older) assert.ok(!play(job, fromSim(p, 10), newProtect(), 0).s.goal, `${job.id}: ${name}`); }
});
