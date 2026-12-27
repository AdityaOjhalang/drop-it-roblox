// Lists every plan that hits a neighbour, with where and when (for test/hurt.test.js and the stills of hurt.js).
import { createRun, getBuilding, levelPlans, examples, loadSim } from '../src/sim/index.js';
import { findNeighbourHits } from '../src/game/report.js';
await loadSim();
const show = (B, label, plan) => {
  const run = createRun(plan); while (!run.done) run.advance(50);
  const hits = findNeighbourHits(B, run, null, plan.goal);
  if (hits.length) console.log(label, JSON.stringify(hits.map(h => ({ id: h.id, hit: +h.hit.toFixed(2), tick: h.tick, pos: h.pos.map(v => +v.toFixed(1)) }))));
};
for (const [id, goals] of Object.entries(levelPlans)) {
  if (id === 'the-drum') continue;
  const B = getBuilding(id);
  for (const [goal, g] of Object.entries(goals)) for (const kind of Object.keys(g).filter((k) => Array.isArray(g[k]))) for (const [name, plan] of g[kind] ?? []) show(B, `${id}|${goal}|${kind}|${name}`, plan);
}
const H = getBuilding();
for (const [name, plan] of Object.entries(examples)) if (plan?.charges) show(H, `harbour|${name}`, plan);
