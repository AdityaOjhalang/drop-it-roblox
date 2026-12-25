// Careful: the results in GATE.md belong to the committed gate-data.luau. A new run replaces it.
// Runs the three plans in the web version (pro/src/sim, read only) and writes
//   studio/gate-data.luau      the building and, per plan, what breaks when. Roblox only does the falling
//   studio/raw/web.json        the same, plus the web version's own poses 10 times a second
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createRun, getBuilding, liveUse, loadSim } from '../../pro/src/sim/index.js';
import { PHYS } from '../../pro/src/sim/tune.js';
import { fold, lay, noCore } from '../../pro/tools/load-plans.mjs';
import { ROBLOX, RAW, encode, lua, measure, toRun } from './gate-lib.mjs';
await loadSim();
const B = getBuilding(), LEAD = 30, r = (v) => Math.round(v * 1e4) / 1e4;
const sim = path.join(ROBLOX, '../pro/src/sim');
const simHash = createHash('sha1').update(fs.readdirSync(sim, { recursive: true }).filter((f) => f.endsWith('.js')).sort().map((f) => fs.readFileSync(path.join(sim, f))).join('')).digest('hex').slice(0, 10);
const rest = liveUse().use;
const house = {
  height: 19.2, zones: B.zones, neighbours: B.neighbours, gridX: B.grid.x, gridZ: B.grid.z,
  // rest: load of the untouched member, 0..1 (rule 'land'). tough: 3 for a core wall
  bodies: B.bodies.map((b) => ({ rest: b.member ? r(rest[b.member]) : 0, tough: b.kind === 'core' ? 3 : 1, id: b.id, kind: b.kind, storey: b.storey, pos: b.pos.map(r), size: b.size.map(r), mass: b.mass, nodes: b.nodes ?? [],
    parts: b.parts.map((p) => ({ pos: p.pos.map(r), size: p.size.map(r) })),
    lump: b.parts.map((p) => ({ pos: [p.pos[0], p.pos[1] - p.size[1] * (1 - PHYS.lump) * 0.3, p.pos[2]].map(r), size: [p.size[0] * 0.95, p.size[1] * PHYS.lump, p.size[2] * 0.95].map(r) })) })),
};
const plans = {};
for (const [name, plan] of Object.entries({ middle: fold(), side: lay(), nocore: noCore() })) {
  const run = createRun(plan);
  while (!run.done) run.advance(500);
  const events = [], t = (k) => r(k / 60);
  for (const l of run.log) {
    const j = l.joint;
    if (l.type === 'blast' || l.type === 'fail' || l.type === 'crushed') events.push([t(l.tick), 'smash', B.members[l.member].body + 1, l.type]);
    if (l.type === 'release') events.push([t(l.tick), 'release', l.storey]);
    if (l.type === 'burst') events.push([t(l.tick), 'burst', l.storey, r(l.share)]);
    if (l.type === 'hinge' || l.type === 'tear') events.push([t(l.tick), l.type, j.a + 1, j.b + 1, j.node]);
  }
  const absent = run.changes.filter((c) => c.tick === 0 && c.parts?.length === 0).map((c) => c.body);
  const frames = [];
  for (let k = 0; k <= run.ticks; k += 6) frames.push({ t: t(k), p: encode(run.pose(k)) });
  plans[name] = { goal: plan.goal, hash: run.hash, absent, events, seconds: t(run.ticks), webResult: { how: run.result.how, inZonePct: run.result.inZonePct, fallenPct: run.result.fallenPct }, frames };
  plans[name].measured = measure(house, toRun(plans[name], plans[name]).frames, new Map(events.filter((e) => e[1] === 'smash').map((e) => [e[2] - 1, e[0]])), new Set(absent), plan.goal);
  const { cells, ...m } = plans[name].measured;
  console.log(name, run.hash, events.length, 'events', plans[name].webResult, m);
}
fs.mkdirSync(RAW, { recursive: true });
fs.writeFileSync(path.join(RAW, 'web.json'), JSON.stringify({ simHash, ...house, plans }));
const slim = Object.fromEntries(Object.entries(plans).map(([k, p]) => [k, { goal: p.goal, absent: p.absent.map((i) => i + 1), events: p.events }]));
fs.writeFileSync(path.join(ROBLOX, 'studio', 'gate-data.luau'), `-- Made by tools/gate-data.mjs from pro/src/sim (sha1 of the files ${simHash}). Do not edit.\n-- Metres, tonnes, seconds. Body numbers start at 1, nodes at 0. Events: time, what, body or storey, ...\nreturn {phys=${lua({ bend: PHYS.bend, bendColumn: PHYS.bendColumn, bendCore: PHYS.bendCore, tearAngle: PHYS.tearAngle, tearColumn: PHYS.tearColumn, tearGap: PHYS.tearGap, friction: PHYS.friction, burst: PHYS.burst, together: 0.6 })},\ngridX=${lua(house.gridX)},gridZ=${lua(house.gridZ)},neighbours=${lua(house.neighbours)},\nbodies={\n${house.bodies.map(lua).join(',\n')}},\nplans=${lua(slim)}}\n`);
