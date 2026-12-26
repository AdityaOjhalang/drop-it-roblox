// node ../roblox/tools/party-falls.mjs <house> <bombs> [n] [seed]   (in pro/, through tools/turn.mjs)
// Random bomb sets of party-plans.mjs through the real hidden run in Studio, with the time limit of the game. -> studio/raw/party-falls-<house>.json
import fs from 'node:fs';
import path from 'node:path';
import { RAW, ROBLOX, place, studio } from './studio-lib.mjs';
import { KINDS, planOf, random, throws } from './party-plans.mjs';
import { getBuilding } from '../../pro/src/sim/index.js';
const [house, bombs, n = '40', seed = '1'] = process.argv.slice(2), B = getBuilding(house);
const jobs = Array.from({ length: Number(n) }, (_, k) => { const kind = KINDS[k % 5], rnd = random(Number(seed) * 100003 + Math.floor(k / 5) * 7919 + Number(bombs) * 31 + (k % 5)); return { plan: kind, name: `${k}`, quiet: true, limit: 25, still: 2, own_plan: planOf(B, throws(B, kind, Number(bombs), rnd, false), 1) }; });
const file = place('party-falls', (t) => { t.ServerScriptService.DropIt = { $className: 'Folder', Fall: { $path: path.join(ROBLOX, 'server/Fall.luau') } }; t.ServerScriptService.Test = { $path: path.join(ROBLOX, 'studio/hidden-fall.server.luau') }; t.ReplicatedStorage.Party = { $path: path.join(ROBLOX, 'party/shared') }; t.StarterPlayer = { $className: 'StarterPlayer' }; return t; });
const r = await studio(file, { args: JSON.stringify(jobs), minutes: 40 });
fs.writeFileSync(path.join(RAW, `party-falls-${house}.json`), JSON.stringify(r));
if (r.trouble.length) console.log(r.trouble.slice(0, 12).join('\n'));
const AZ = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', cm = (c) => ([...c].reduce((v, d) => v * 64 + AZ.indexOf(d), 0) - 131072) / 100;
const unit = (p, i, k) => [...p.slice(i * 17 + 9 + k * 2, i * 17 + 11 + k * 2)].reduce((v, d) => v * 64 + AZ.indexOf(d), 0) / 2047 - 1;
/** As Plans.down of the game: what lies a third lower than it was, on its side, or is rubble */
export function seen(x) { const gone = new Set(x.smashed.map((q) => q[0])), p = x.frames.at(-1).p; let all = 0, down = 0; B.bodies.forEach((b, i) => { all += b.mass; if (gone.has(i + 1) || cm(p.slice(i * 17 + 3, i * 17 + 6)) < b.pos[1] * 2 / 3 || 1 - 2 * (unit(p, i, 0) ** 2 + unit(p, i, 2) ** 2) < 0.5) down += b.mass; }); return down / all * 100; }
for (const x of r.results) console.log(`${x.job.name} ${x.job.plan}: ${x.how} down ${x.fallen.toFixed(0)} % seen ${seen(x).toFixed(0)} % zone ${x.zone.toFixed(0)} height ${x.height.toFixed(0)} next door ${x.neighbourList.map((h) => h.hit.toFixed(2)).join(' ')} far ${x.far.map((v) => v.toFixed(0)).join(' ')} | settled ${x.settled.toFixed(1)} s, fall ${x.numbers.fallTime.toFixed(1)} s in ${x.numbers.computeTime.toFixed(1)} s, longest frame ${(x.numbers.longestFrame * 1000).toFixed(0)} ms, ${x.numbers.freezes} freezes${x.numbers.cut ? ' CUT' : ''}`);
