// node tools/turn.mjs node tools/load-air.mjs   what hangs in the air at the end of the good and bad plans
import { createRun, examples, levelExamples, loadSim } from '../src/sim/index.js';
import { air } from '../test/air.js';
await loadSim();
const plans = Object.entries(examples).concat(Object.entries(levelExamples).flatMap(([b, goals]) => Object.entries(goals).flatMap(([g, o]) => Object.entries(o).map(([k, p]) => [`${b} ${g} ${k}`, p]))));
for (const [name, p] of plans) {
  const run = createRun(p); while (!run.done) run.advance(1000);
  const { floating, open } = air(p, run), r = run.result;
  console.log(`${name}: ${r.how} ${r.stars}*, ${(run.ticks / 60).toFixed(1)} s, zone ${r.inZonePct.toFixed(0)} %, left ${r.heightLeftPct.toFixed(0)} %. Open storeys: ${open.length} plates. Floating: ${floating.length}${floating.slice(0, 6).map((f) => ` ${f.id} ${f.gap.toFixed(1)} m`).join(',')}`);
}
