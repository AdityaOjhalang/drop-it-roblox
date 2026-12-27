// Every plan of the given jobs through both films, wide and tall: no error, 12 to 18 s. No browser.
//   node tools/film-plans-check.mjs brick harbour
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import * as sim from '../src/sim/index.js';
import { JOBS } from './film-lib.mjs';
import { plan as direct } from '../src/film/director.js';

await sim.loadSim();
const levels = process.argv.slice(2), places = JSON.parse(gunzipSync(readFileSync(new URL('../test/film-places.json.gz', import.meta.url)))), ID = { brick: 'brick-house', harbour: 'harbour-house' };
let bad = 0;
for (const [name, level, , plans] of JOBS.filter((j) => levels.includes(j[1]))) for (const [kind, p] of Object.entries(plans)) {
  if (!p) continue;
  const house = sim.getBuilding(ID[level]), run = sim.createRun({ building: house.id, ...p }), { ground } = places[name], g = { ...ground, data: Uint8Array.from(Buffer.from(ground.data, 'base64')) };
  while (!run.done) run.advance(999);
  for (const aspect of [16 / 9, 9 / 16]) for (const cut of ['onetake', 'blockbuster']) {
    const what = `${name} ${kind} ${aspect > 1 ? '16:9' : '9:16'} ${cut}`;
    try { const film = direct(run, house, { ground: g, aspect }, { cut }); const ok = film.cut === cut && film.seconds >= 12 && film.seconds <= 18; if (!ok) bad++; console.log(ok ? 'ok ' : 'BAD', what, film.seconds.toFixed(1), film.shots.map((s) => `${s.name} ${s.from.toFixed(1)}`).join(', ')); }
    catch (e) { bad++; console.log('ERR', what, e.stack.split('\n').slice(0, 3).join(' | ')); }
  }
}
console.log(bad ? `${bad} BAD` : 'all good'); process.exitCode = bad ? 1 : 0;
