// node roblox/tools/gate-look.mjs <experiment> [draw]   numbers per run, and drawings into studio/raw/*.svg. The numbers go to studio/results
import fs from 'node:fs';
import path from 'node:path';
import { RAW, RESULTS, draw, loadHouse, measure, overlap, tallHouse, toRun } from './gate-lib.mjs';
const harbour = loadHouse(), [name, pic] = process.argv.slice(2), f1 = (v) => (typeof v === 'number' ? v.toFixed(1) : v);
if (name === 'web') { for (const [n, p] of Object.entries(harbour.plans)) fs.writeFileSync(path.join(RAW, `web-${n}.svg`), draw(harbour, toRun(p, p), [1, 2, 3, 5, 99], `web version, ${n}`)); process.exit(); }
const { results, stepping } = JSON.parse(fs.readFileSync(path.join(RAW, `${name}.json`), 'utf8')), first = {}, rows = [];
results.forEach((r, k) => {
  if (r.forces) { rows.push(r.forces); console.log(JSON.stringify(r.forces, null, 1)); return; }
  const house = r.job.house ? tallHouse(...r.job.house.split('_').slice(1).map(Number)) : harbour, web = house.plans[r.job.plan], run = { ...toRun(r, web), goal: web.goal };
  const id = `${r.job.house ?? ''} ${r.job.plan} ${r.job.method ?? 'socket'} ${r.job.name ?? ''}`, m = r.job.dropAll ? null : measure(house, run.frames, run.smashed, run.absent, web.goal);
  if (m) { first[id] ??= m; web.measured ??= m; console.log(`${id}: ${m.how} (web ${web.measured.how}) zone ${f1(m.inZonePct)}% (${f1(web.measured.inZonePct)}) fallen ${f1(m.fallenPct)}% (${f1(web.measured.fallenPct)}) move ${m.move.map(f1)} (${web.measured.move.map(f1)}) top ${f1(m.topPct)}% (${f1(web.measured.topPct)}) lead ${f1(m.middleLead)} area ${m.areaM2} (${web.measured.areaM2}) reach ${f1(m.reachM)} (${f1(web.measured.reachM)}) sunk ${m.belowGround} far ${m.farAway} same outline as web ${overlap(m.cells, web.measured.cells).toFixed(2)}, as first run ${overlap(m.cells, first[id].cells).toFixed(2)}`); } else console.log(id);
  const { frames, smashed, speeds, ...numbers } = r, { cells, ...fall } = m ?? { cells: [] };
  rows.push({ ...numbers, fall: m && { ...fall, likeWeb: r.job.house ? null : overlap(cells, web.measured.cells) } });
  console.log(`   ${stepping} parts ${r.parts} joints ${r.joints} torn ${r.torn} missed ${r.missed} | time ${f1(r.seconds)} s wall ${f1(r.wall)} rest ${f1(r.rest)} | frames/s ${f1(r.frameCount / r.wall)} longest ${f1(r.frame.max)} ms | physics ms mean ${r.phys.mean.toFixed(2)} busy ${r.physBusy.toFixed(2)} p95 ${r.phys.p95.toFixed(2)} max ${f1(r.phys.max)} | script mean ${r.script.mean.toFixed(2)} max ${f1(r.script.max)} release ${f1(r.releaseMs)} build ${f1(r.buildMs)} | crushed live ${r.crushed} contacts ${r.contacts} moving ${r.moving} top speed ${Math.max(...r.speeds)}`);
  if (pic) fs.writeFileSync(path.join(RAW, `${name}-${k}-${r.job.plan}-${r.job.method ?? 'socket'}.svg`), draw(house, run, r.job.house ? [1.5, 3, 5, 8, 99] : [1, 2, 3, 5, 99], `Roblox ${id}`));
});
fs.mkdirSync(RESULTS, { recursive: true });
fs.writeFileSync(path.join(RESULTS, `${name}.json`), `[\n${rows.map((r) => JSON.stringify(r, (k, v) => (typeof v === 'number' ? Math.round(v * 100) / 100 : v))).join(',\n')}\n]\n`);
