// The old theatre: every plan of src/sim/examples-theatre.js with small changes.
//   node tools/turn.mjs --free 5 node tools/load-theatre.mjs [yard|workshop|all] [rounds of twenty changes, 2] [only plans with this word]
import { performance } from 'node:perf_hooks';
import { smallChanges } from '../proofs/theatre/small.js';
import { gamePlan } from '../proofs/theatre/theatre.js';
import { checkPlan, createRun, getBuilding, levelPlans, loadSim } from '../src/sim/index.js';

await loadSim();
const B = getBuilding('old-theatre'), [only = 'all', rounds = 2, word = ''] = process.argv.slice(2);
const go = (plan) => { const run = createRun(plan); while (!run.done) run.advance(1000); const { result } = run; run.dispose(); return result; };
const ids = (p, action) => p.prep.filter((x) => x.action === action).map((x) => x.id);
let slowest = 0;
for (const [goal, L] of Object.entries(levelPlans['old-theatre'])) {
  if (only !== 'all' && only !== goal) continue;
  console.log(`\n**${goal}**\n\n| Plan | Charges | Price | Stars | The same after small changes | Blow on the front % | Down % | Workshop hit % | What it says |\n|---|---|---|---|---|---|---|---|---|`);
  for (const [name, p] of Object.values(L).flat()) {
    if (!name.toLowerCase().includes(word.toLowerCase())) continue;
    const t = performance.now(), a = go(p); slowest = Math.max(slowest, performance.now() - t);
    const plain = { cut: ids(p, 'untie'), props: ids(p, 'prop').map((id) => id[2]), weaken: ids(p, 'weaken'), charges: p.charges };
    const list = [...Array(Number(rounds)).keys()].flatMap((k) => smallChanges(plain, (id) => B.index.has(id), k)).map(([what, q]) => [what, go(gamePlan(goal, q)).stars]), off = list.filter(([, s]) => (s === 3) !== (a.stars === 3)).map(([what]) => what);
    console.log(`| ${name} | ${p.charges.length} | ${checkPlan(p).price} | ${a.stars} | ${list.length - off.length} of ${list.length}${off.length && off.length < 8 ? ` (not: ${off.join('; ')})` : ''} | ${Math.round(a.front.struck * 100)} | ${Math.round(a.fallenPct)} | ${Math.round((a.neighbours.find((n) => n.id === 'workshop')?.hit ?? 0) * 100)} | ${a.summary} |`);
  }
}
console.log(`\nSlowest run ${Math.round(slowest)} ms`);
