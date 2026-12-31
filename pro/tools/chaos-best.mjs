// How much a building can cost at most in chaos mode: the numbers for MOST in src/game/chaos.js. Also how far and how high the pieces go.
//   node tools/turn.mjs node tools/chaos-best.mjs [level,level]
import { chaosJob, damage, everywhere } from '../src/game/chaos.js';
import { LEVELS } from '../src/game/levels.js';
import { measure } from '../src/game/report.js';
import * as sim from '../src/sim/index.js';

await sim.loadSim();
const only = process.argv[2]?.split(','), eight = ['meteor', 'ball', 'wrecker', 'ufo', 'tornado', 'foot', 'cat', 'duck'], SETS = [...eight.map((k) => [k]), eight, [...eight, 'moon'], [...eight, 'mega'], ['wrecker', 'tornado'], ['mega']], most = {};
for (const level of LEVELS.filter((l) => !only || only.includes(l.id))) {
  const b = level.building(), goal = chaosJob(level).goal, seen = [];
  for (const set of SETS) {
    const charges = set.includes('mega') ? everywhere(b, 30, () => 0.5).map((c) => ({ id: c.id, type: 'mega', delay: 0 })) : [];
    const run = sim.createRun({ building: b.id, goal, prep: [], charges, chaos: { rocks: set.filter((k) => eight.includes(k)).map((kind) => ({ kind })), moon: set.includes('moon') } });
    while (!run.done) run.advance(500);
    let far = 0; for (let t = 0; t <= run.ticks; t += 5) { const p = run.pose(t); for (let i = 0; i < b.bodies.length; i++) far = Math.max(far, Math.hypot(p[i * 7], p[i * 7 + 2])); }
    seen.push([set, damage(b, run, measure(b, run, goal, level.floors), 0).share, far, run.ticks / 60]);
  }
  most[b.id] = Math.round(Math.max(...seen.map((s) => s[1])) * 20) / 20;
  console.log(level.id.padEnd(10), seen.map(([set, share, far, s]) => `${set.length > 5 ? `all${set.slice(8).map((k) => `+${k}`).join('')}` : set.join('+')} ${share.toFixed(2)} ${Math.round(far)}m ${s.toFixed(0)}s`).join(' | '));
}
console.log(JSON.stringify(most));
