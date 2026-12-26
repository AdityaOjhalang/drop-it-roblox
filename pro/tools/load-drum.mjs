// The Drum: every plan of src/sim/examples-drum.js with small changes.
//   node tools/turn.mjs --free 5 node tools/load-drum.mjs [down|vault|all] [rounds of twenty changes, 3] [only plans with this word]
import { performance } from 'node:perf_hooks';
import { drum } from '../proofs/drum/plans.js';
import { gamePlan } from '../proofs/drum/drum.js';
import { smallChanges } from '../proofs/drum/small.js';
import { checkPlan, createRun, levelPlans, loadSim, spiralView, getBuilding } from '../src/sim/index.js';

await loadSim();
const [only = 'all', rounds = 3, word = ''] = process.argv.slice(2), times = [];
const go = (plan) => { const t = performance.now(), run = createRun(plan); while (!run.done) run.advance(1000); const { result } = run; run.dispose(); times.push(performance.now() - t); return result; };
const ids = (p, action) => p.prep.filter((x) => x.action === action).map((x) => x.id);
for (const [goal, L] of Object.entries(levelPlans['the-drum'])) {
  if (only !== 'all' && only !== goal) continue;
  console.log(`\n**${goal}**\n\n| Plan | Charges | Price | Stars | Three stars after small changes | In the zone % | Pile % | On the vault % | Quiet after | What it says |\n|---|---|---|---|---|---|---|---|---|---|`);
  for (const [name, p] of Object.values(L).flat()) {
    if (!name.toLowerCase().includes(word.toLowerCase())) continue;
    const a = go(p), plain = { hand: ids(p, 'remove'), weaken: ids(p, 'weaken'), charges: p.charges };
    const list = [...Array(Number(rounds)).keys()].flatMap((k) => smallChanges(plain, k)).map(([what, q]) => [what, gamePlan(drum, { goal }, q)]).filter(([, q]) => checkPlan(q).ok).map(([what, q]) => [what, go(q).stars]), won = list.filter(([, s]) => s === 3), off = list.filter(([, s]) => (s === 3) !== (a.stars === 3)).map(([what]) => what);
    console.log(`| ${name} | ${p.charges.length} | ${checkPlan(p).price} | ${a.stars} | ${won.length} of ${list.length}${off.length && off.length < 8 ? ` (${a.stars ? 'not' : 'won'}: ${off.join('; ')})` : ''} | ${Math.round(a.inZonePct)} | ${Math.round(a.heightLeftPct)} | ${goal === 'vault' ? Math.round(a.spiral.onVault * 100) : '-'} | ${a.how === 'stands' ? '-' : `${a.spiral.rest.toFixed(1)} s`} | ${a.summary} |`);
  }
}
const all = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], B = getBuilding('the-drum');
console.log('\nBusiest column of each storey before firing, from the ground up, %:');
for (const [name, l] of [['untouched', []], ['3, 5, 7 and 9 cut by hand', [3, 5, 7, 9]], ['4, 6 and 8 cut by hand', [4, 6, 8]], ['3 to 9 cut by hand', all.slice(3)], ['all cut by hand', all]]) console.log(`- ${name}: ${spiralView(B, { prep: l.map((s) => ({ id: `R1-${s}`, action: 'remove' })) }).map((t) => Math.round(t.use * 100)).join(' ')}`);
times.sort((a, b) => a - b); console.log(`\n${times.length} runs, middle ${Math.round(times[times.length >> 1])} ms, slowest ${Math.round(times.at(-1))} ms`);
