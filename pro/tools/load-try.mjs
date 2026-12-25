// node tools/load-try.mjs fold|lay|few|nocore|once   one plan, a short report
import { createRun, loadSim, getBuilding } from '../src/sim/index.js';
import * as P from './load-plans.mjs';
await loadSim();
const B = getBuilding();
const { plans } = P;
for (const name of process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(plans)) {
  const t0 = performance.now(), run = createRun(plans[name]);
  while (!run.done) run.advance(200);
  const ms = Math.round(performance.now() - t0), count = {};
  for (const e of run.log) count[e.type] = (count[e.type] ?? 0) + 1;
  console.log(name, plans[name].charges.length, 'charges', ms, 'ms', run.ticks, 'ticks', run.hash, JSON.stringify(count));
  const { causes, standing, neighbours, ...rest } = run.result;
  for (const w of [6, 15, 30]) { let s = 0, m = 0; run.knocks.forEach((k, t) => { s += k - (t >= w ? run.knocks[t - w] : 0); m = Math.max(m, s); }); process.stdout.write(`shock${w}:${(m / (w / 60) / 27000).toFixed(2)} `); }
  console.log(JSON.stringify(rest, (k, v) => (typeof v === 'number' ? Math.round(v * 10) / 10 : v)), neighbours.map((n) => n.hit.toFixed(2)).join(' '), 'standing', standing.length);
  for (const c of causes) console.log(`   ${((c.tick - 30) / 60).toFixed(1)}s ${c.text}  [${c.members.slice(0, 8).join(' ')}]`);
  if (process.env.SHORT) continue;
  for (let t = 30; t < run.ticks + 60; t += 60) {
    const p = run.pose(t); let y = 0, top = 0, dx = 0, dz = 0, n = 0;
    B.bodies.forEach((b, i) => { if (b.kind === 'slab') { y += p[i * 7 + 1]; top = Math.max(top, p[i * 7 + 1]); dx += p[i * 7] - b.pos[0]; dz += p[i * 7 + 2] - b.pos[2]; n++; } });
    process.stdout.write(`${((t - 30) / 60).toFixed(0)}s y${(y / n).toFixed(1)} top${top.toFixed(1)} dx${(dx / n).toFixed(1)} dz${(dz / n).toFixed(1)} | `);
  }
  console.log();
}
