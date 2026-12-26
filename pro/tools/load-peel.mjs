// "Charge everything" on 1, 2 or 3 floors at one moment, in every building: does the part above stay together, or does it split from top to bottom?
//   node tools/load-peel.mjs [building]
// split: the most real floors, one above the other, that lost the same neighbour at the side (more than 0.8 m apart) while they are still in the air (over 12 m, and over the highest cut).
import { performance } from 'node:perf_hooks';
import { createRun, getBuilding, levelExamples, loadSim } from '../src/sim/index.js';
import { LEVELS } from '../src/game/levels.js';

export function split(run, building, from) {
  const { bodies, grid } = building, slabs = bodies.map((b, i) => i).filter((i) => bodies[i].kind === 'slab');
  const pairs = new Map(); // the same seam, storey by storey
  for (const a of slabs) for (const b of slabs) {
    if (b <= a || bodies[a].storey !== bodies[b].storey || bodies[a].storey <= from) continue;
    const dx = Math.abs(bodies[a].pos[0] - bodies[b].pos[0]), dz = Math.abs(bodies[a].pos[2] - bodies[b].pos[2]);
    const next = (dz < 0.1 && dx < (bodies[a].size[0] + bodies[b].size[0]) / 2 + 0.2) || (dx < 0.1 && dz < (bodies[a].size[2] + bodies[b].size[2]) / 2 + 0.2);
    if (!next) continue;
    const key = [bodies[a].pos[0], bodies[a].pos[2], bodies[b].pos[0], bodies[b].pos[2]].join();
    if (!pairs.has(key)) pairs.set(key, []);
    pairs.get(key).push([bodies[a].storey, a, b, Math.hypot(dx, dz)]);
  }
  let worst = 0, at = 0, seam = '';
  for (let t = 0; t <= run.ticks; t += 6) {
    const p = run.pose(t);
    for (const [key, list] of pairs) {
      let floors = 0;
      for (const [s, a, b, d] of list) {
        const i = a * 7, j = b * 7, air = Math.min(p[i + 1], p[j + 1]) > 12;
        const gone = air && Math.hypot(p[i] - p[j], p[i + 1] - p[j + 1], p[i + 2] - p[j + 2]) > d + 0.8;
        floors = gone ? floors + (bodies[a].floors ?? 1) : 0;
        if (floors > worst) { worst = floors; at = t; seam = `${key} up to storey ${s}`; }
      }
    }
  }
  return { floors: worst, at: at / 60 - 0.5, seam };
}
/** the supports of the storeys, every one charged, all at 0.0 s */
export const everything = (building, storeys, goal, weak = false) => ({ building: building.id, goal,
  prep: weak ? building.members.filter((m) => m.kind === 'core' && storeys.includes(m.storey)).map((m) => ({ id: m.id, action: 'weaken' })) : [],
  charges: building.members.filter((m) => storeys.includes(m.storey) && m.charges && m.kind !== 'partition').flatMap((m) => Array(weak ? 1 : m.charges).fill(0).map(() => ({ id: m.id, type: 'cut', delay: 0 }))) });
export const floorsOf = { 'harbour-house': [[0], [0, 2], [0, 1, 2]], 'brick-house': [[0], [0, 5], [0, 4, 8]], 'pencil-office': [[0], [0, 8], [0, 6, 11]], 'glass-tower': [[0], [0, 10], [0, 10, 16]] };
export const play = (plan) => { const run = createRun(plan); while (!run.done) run.advance(1000); return run; };

if (process.argv[1]?.endsWith('load-peel.mjs')) {
  await loadSim();
  for (const level of LEVELS.filter((l) => floorsOf[l.building().id])) {
    const b = level.building();
    if (process.argv[2] && b.id !== process.argv[2]) continue;
    for (const job of level.jobs) for (const weak of [false, true]) for (const s of floorsOf[b.id]) {
      const t0 = performance.now(), run = play(everything(b, s, job.goal, weak)), r = run.result, w = split(run, b, Math.max(...s));
      console.log(`${b.id.padEnd(14)} ${job.goal.padEnd(14)} ${weak ? 'weak ' : 'whole'} ${s.join('+').padEnd(8)} split ${String(w.floors).padStart(2)} floors at ${w.at.toFixed(1)} s  zone ${r.inZonePct}% fallen ${r.fallenPct}% stars ${r.stars} hits ${r.neighbours?.filter((n) => n.hit > 0).map((n) => n.name ?? n.id).join() ?? ''} "${r.title}" ${run.hash} ${Math.round(performance.now() - t0)} ms`);
      run.dispose();
    }
    for (const [goal, e] of Object.entries(levelExamples[b.id] ?? {})) for (const k of ['good', 'bad']) { const run = play(e[k]), r = run.result; console.log(`${b.id.padEnd(14)} ${goal.padEnd(14)} ${k} example split ${split(run, b, Math.max(0, ...e[k].charges.map((c) => +c.id.split('-')[1]))).floors} zone ${r.inZonePct}% stars ${r.stars} ${run.hash}`); }
  }
}
