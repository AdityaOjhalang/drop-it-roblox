// Duck alone on every level: level, % down, height left, seconds. node tools/duck-table.mjs
import * as sim from '../src/sim/index.js';
import { LEVELS } from '../src/game/levels.js';
import { chaosJob } from '../src/game/chaos.js';
import { measure } from '../src/game/report.js';
await sim.loadSim();
console.log('level\t% down\theight left %\tseconds\tticks\thit');
for (const level of LEVELS) {
  const b = level.building(), run = sim.createRun({ building: b.id, goal: chaosJob(level).goal, prep: [], charges: [], chaos: { rocks: [{ kind: 'duck' }] } });
  while (!run.done) run.advance(500);
  const m = measure(b, run, chaosJob(level).goal, level.floors);
  console.log(`${level.name}\t${m.fallenPct.toFixed(1)}\t${m.heightLeftPct.toFixed(1)}\t${(run.ticks / 60).toFixed(1)}\t${run.ticks}\t${run.rocks[0]?.hit}`);
}
