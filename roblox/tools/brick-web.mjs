// node roblox/tools/brick-web.mjs   (in pro/) the plans of the game in the web version of today -> studio/raw/web-brick.json, the reference for hidden-run.mjs and hidden-look.mjs
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { RAW, ROBLOX } from './studio-lib.mjs';
import { encode } from './gate-lib.mjs';
const from = (f) => import(pathToFileURL(path.join(ROBLOX, '../pro', f)));
const { createRun, getBuilding, loadSim } = await from('src/sim/index.js'), { PHYS } = await from('src/sim/tune.js'), { few, fold, lay } = await from('src/sim/examples.js'), brick = await from('src/sim/examples-brick.js');
await loadSim();
const noCoreBrick = { ...brick.rough({ step: 0.5 }) }; noCoreBrick.charges = noCoreBrick.charges.filter((c) => c.id[0] !== 'K');
const middle = brick.fold({ on: [0], step: 0.7, core: [0, 6, 7, 8, 9, 10, 11] });
const ground = fold({ core: [0, 2, 4, 5] }); ground.charges = ground.charges.filter((c) => c.id.endsWith('-0'));
const PLANS = { middle: ground, side: lay({ step: 0.5 }), few: few(), 'brick-long': brick.longWalls(), 'brick-middle': middle, 'brick-nocore': noCoreBrick, 'brick-right': brick.brickExamples.away.good, 'brick-again': { ...middle, goal: 'away' } };
const houses = {}, plans = {};
for (const [name, plan] of Object.entries(PLANS)) {
  const B = getBuilding(plan.building), run = createRun(plan); while (!run.done) run.advance(500);
  const frames = []; for (let k = 0; k <= run.ticks; k += 6) frames.push({ t: k / 60, p: encode(run.pose(k)) });
  const r = run.result, count = {}; for (const l of run.log) count[l.type] = (count[l.type] ?? 0) + 1;
  plans[name] = { house: B.id, goal: plan.goal, how: r.how, zone: r.inZonePct, fallen: r.fallenPct, height: r.heightLeftPct, lead: r.middleLead, move: r.move, stars: r.stars, neighbours: r.neighbours, seconds: run.ticks / 60, frames, count,
    absent: run.changes.filter((c) => c.tick === 0 && c.parts?.length === 0).map((c) => c.body), smashed: run.log.filter((l) => ['blast', 'fail', 'crushed'].includes(l.type)).map((l) => [B.members[l.member].body + 1, l.tick / 60]) };
  console.log(name, r.how, 'zone', r.inZonePct.toFixed(0), 'fallen', r.fallenPct.toFixed(0), 'height', r.heightLeftPct.toFixed(0), 'lead', r.middleLead?.toFixed(2), 'move', r.move, 'next door', r.neighbours.map((n) => n.hit.toFixed(2)).join(' '), (run.ticks / 60).toFixed(1), 's', JSON.stringify(count));
  houses[B.id] ??= { height: B.grid.levels.at(-1), gridX: B.grid.x, gridZ: B.grid.z, zones: B.zones, neighbours: B.neighbours, bodies: B.bodies.map((b) => ({ id: b.id, kind: b.kind, storey: b.storey, pos: b.pos, size: b.size, mass: b.mass, parts: b.parts,
    lump: b.parts.map((p) => ({ pos: [p.pos[0], p.pos[1] - p.size[1] * (1 - PHYS.lump) * 0.3, p.pos[2]], size: [p.size[0] * 0.95, p.size[1] * PHYS.lump, p.size[2] * 0.95] })) })) };
}
fs.writeFileSync(path.join(RAW, 'web-brick.json'), JSON.stringify({ commit: execFileSync('git', ['log', '-1', '--format=%h', '--', '../pro/src/sim'], { encoding: 'utf8', cwd: path.join(ROBLOX) }).trim(), houses, plans }));
