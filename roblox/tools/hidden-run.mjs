// node roblox/tools/hidden-run.mjs <experiment>   falls of server/Fall.luau in Studio (Run mode). Drawings: hidden-look.mjs
import fs from 'node:fs';
import path from 'node:path';
import { RAW, ROBLOX, place, studio } from './studio-lib.mjs';
const all = (o) => ['middle', 'side', 'few'].map((plan) => ({ plan, ...o }));
const BRICK = ['brick-long', 'brick-middle', 'brick-nocore', 'brick-right', 'brick-again'];
export const JOBS = {
  all: Array.from({ length: 3 }, (_, k) => ["middle", "side", "few", ...BRICK].map((plan) => ({ plan, name: `run ${k + 1}` }))).flat(),
  first: all({ name: 'as in the game' }),
  brick: Array.from({ length: 3 }, (_, k) => BRICK.map((plan) => ({ plan, name: `run ${k + 1}` }))).flat(),
  repeat: Array.from({ length: 5 }, (_, k) => all({ name: `run ${k + 1}` })).flat(),
};
const name = process.argv[2], jobs = process.argv[3] ? JSON.parse(fs.existsSync(process.argv[3]) ? fs.readFileSync(process.argv[3], 'utf8') : process.argv[3]).flatMap((o) => (o.plan ? [o] : all({ name: JSON.stringify(o), ...o }))) : JOBS[name];
const file = place(`hidden-${name}`, (t) => { t.ServerScriptService.DropIt = { $className: 'Folder', Fall: { $path: path.join(ROBLOX, 'server/Fall.luau') } }; t.ServerScriptService.Test = { $path: path.join(ROBLOX, 'studio/hidden-fall.server.luau') }; t.StarterPlayer = { $className: 'StarterPlayer' }; return t; });
const r = await studio(file, { args: JSON.stringify(jobs), minutes: 20 });
if (r.trouble.length) console.log(r.trouble.slice(0, 12).join('\n'));
fs.writeFileSync(path.join(RAW, `hidden-${name}.json`), JSON.stringify(r));
const f = (v, d = 1) => Number(v).toFixed(d);
for (const x of r.results) { const n = x.numbers; console.log(`${x.job.plan} ${x.job.name}: ${x.how} stars ${x.game?.stars} zone ${f(x.zone)} fallen ${f(x.fallen)} height ${f(x.height)} lead ${f(x.lead, 2)} move ${x.move.map((v) => f(v))} next door ${n.neighbours} | fall ${f(n.fallTime)} s computed in ${f(n.computeTime)} s, build ${f(n.buildTime * 1000, 0)} ms, longest frame ${f(n.longestFrame * 1000, 0)} ms (physics ${f(n.longestStep * 1000, 0)}, script ${f(n.longestScript * 1000, 0)}) freezes ${n.freezes} changes ${n.changes} | same as Failures ${x.sameAsTrace} ${JSON.stringify(x.counts)}`); }
