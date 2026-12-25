// The three plans in the web version that belongs to shared/ (commit 4a67d1f), as a reference for hidden-look.mjs -> studio/raw/web-hidden.json
// Before: git archive 4a67d1f pro/src pro/tools | tar -x -C roblox/out/web4a, and a link to pro/node_modules in it
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { OUT, RAW } from './studio-lib.mjs';
import { encode } from './gate-lib.mjs';
const from = (f) => import(pathToFileURL(path.join(OUT, 'web4a/pro', f)));
const { createRun, getBuilding, loadSim } = await from('src/sim/index.js'), { PHYS } = await from('src/sim/tune.js'), { fold, lay, noCore } = await from('src/sim/examples.js');
await loadSim();
const B = getBuilding(), plans = {};
for (const [name, plan] of Object.entries({ middle: fold(), side: lay(), nocore: noCore() })) {
  const run = createRun(plan); while (!run.done) run.advance(500);
  const frames = []; for (let k = 0; k <= run.ticks; k += 6) frames.push({ t: k / 60, p: encode(run.pose(k)) });
  const r = run.result;
  plans[name] = { goal: plan.goal, how: r.how, zone: r.inZonePct, fallen: r.fallenPct, lead: r.middleLead, move: r.move, neighbours: r.neighbours, seconds: run.ticks / 60, frames, absent: run.changes.filter((c) => c.tick === 0 && c.parts?.length === 0).map((c) => c.body),
    smashed: run.log.filter((l) => ['blast', 'fail', 'crushed'].includes(l.type)).map((l) => [B.members[l.member].body + 1, l.tick / 60]) };
  const c = {}; for (const l of run.log) c[l.type] = (c[l.type] ?? 0) + 1;
  console.log(name, r.how, 'zone', r.inZonePct, 'fallen', r.fallenPct, 'lead', r.middleLead, 'move', r.move, 'next door', JSON.stringify(r.neighbours), run.ticks / 60, 's', JSON.stringify(c));
}
const bodies = B.bodies.map((b) => ({ id: b.id, kind: b.kind, storey: b.storey, pos: b.pos, size: b.size, mass: b.mass, parts: b.parts,
  lump: b.parts.map((p) => ({ pos: [p.pos[0], p.pos[1] - p.size[1] * (1 - PHYS.lump) * 0.3, p.pos[2]], size: [p.size[0] * 0.95, p.size[1] * PHYS.lump, p.size[2] * 0.95] })) }));
fs.writeFileSync(path.join(RAW, 'web-hidden.json'), JSON.stringify({ height: 19.2, zones: B.zones, neighbours: B.neighbours, bodies, plans }));
