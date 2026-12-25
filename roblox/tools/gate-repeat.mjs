// node roblox/tools/gate-repeat.mjs   how much do the runs of the same plan differ?
import fs from 'node:fs';
import path from 'node:path';
import { RAW, loadHouse, measure, overlap, toRun } from './gate-lib.mjs';
const house = loadHouse(), read = (n) => JSON.parse(fs.readFileSync(path.join(RAW, `${n}.json`), 'utf8')).results;
const sets = { session1: read('repeat'), session2: read('repeat2') };
const span = (l) => `${Math.min(...l).toFixed(1)}..${Math.max(...l).toFixed(1)}`, mean = (l) => l.reduce((a, b) => a + b, 0) / l.length;
for (const plan of ['middle', 'side', 'nocore']) {
  const web = house.plans[plan], all = {};
  for (const [s, runs] of Object.entries(sets)) all[s] = runs.filter((r) => r.job.plan === plan).map((r) => { const u = toRun(r, web); return { ...measure(house, u.frames, u.smashed, u.absent, web.goal), pose: u.frames.at(-1).pose, stall: r.phys.max, rest: r.rest }; });
  const pairs = (A, B) => { const o = [], d = []; A.forEach((a, i) => B.forEach((b, j) => { if (A === B && j <= i) return; o.push(overlap(a.cells, b.cells)); d.push(mean(house.bodies.map((h, k) => (h.kind === 'slab' ? Math.hypot(...[0, 1, 2].map((c) => a.pose[k * 7 + c] - b.pose[k * 7 + c])) : null)).filter((v) => v !== null))); })); return `same outline mean ${mean(o).toFixed(2)} worst ${Math.min(...o).toFixed(2)}, a floor plate ends ${mean(d).toFixed(2)} m apart (worst pair ${Math.max(...d).toFixed(2)}), equal pairs ${d.filter((v) => v < 0.005).length}/${d.length}`; };
  for (const [s, l] of Object.entries(all)) console.log(`${plan} ${s} x${l.length}: ${[...new Set(l.map((m) => m.how))].map((h) => `${h} ${l.filter((m) => m.how === h).length}`).join(', ')} | zone ${span(l.map((m) => m.inZonePct))} fallen ${span(l.map((m) => m.fallenPct))} top ${span(l.map((m) => m.topPct))} reach ${span(l.map((m) => m.reachM))} m area ${span(l.map((m) => m.areaM2))} rest ${span(l.map((m) => m.rest))} s longest physics frame ${span(l.map((m) => m.stall))} ms | ${pairs(l, l)}`);
  console.log(`${plan} between the sessions: ${pairs(all.session1, all.session2)}`);
}
