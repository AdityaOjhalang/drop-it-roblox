// Does a fall stop on its way? No browser. Walks through the falls as the page shows them, 60 pictures a second, and looks at two clocks:
// the time (ticks a picture: 1 is as in life) and the roof (m/s), once in the physics alone and once as it is drawn (time of the film, bends of the wreck).
//   node tools/fall-time.mjs [--only glass,dino] [--plot]   --plot: time and roof of every tenth of a second
// slow: seconds under 60 % between the first loose storey and the landing. least: slowest time there. jolt: largest change of the time from one
// picture to the next. hang: longest wait of the roof on its way, to %: how slow it gets there, of the speed before and after.
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import * as sim from '../src/sim/index.js';
import { JOBS, arg, has } from './film-lib.mjs';
import { plan as direct, tickAt } from '../src/film/director.js';
import { plan as street } from '../src/film/street.js';
import { isWreck, planWreck } from '../src/look/wreck/plan.js';
import { isConcrete, planConcrete } from '../src/look/wreck/concrete/plan.js';
import { isBrick } from '../src/look/wreck/brick/index.js';
import { hurry } from '../src/film/wait.js';
import { LEVELS } from '../src/game/levels.js';

await sim.loadSim();
const places = JSON.parse(gunzipSync(readFileSync(new URL('../test/film-places.json.gz', import.meta.url)))), empty = { x0: -250, z0: -250, w: 500, h: 500, unit: 1, data: new Uint8Array(250000) };
const idOf = (level) => LEVELS.find((l) => l.id === level).building().id, good = (id, goal) => sim.levelExamples[id][goal].good;
const cases = JOBS.map(([name, level, , p]) => ({ name, plan: { building: idOf(level), ...p.good }, place: places[name] }));
for (const o of ['dino', 'robot', 'mushroom', 'donut']) { const l = LEVELS.find((x) => x.id === o), id = l.building().id, goal = l.jobs[0].goal; cases.push({ name: o, plan: { building: id, ...good(id, goal) } }); }
const mega = (b, n) => b.members.filter((m) => m.storey === 0 && m.charges && m.kind !== 'ramp').slice(0, n).map((m, i) => ({ id: m.id, type: 'mega', delay: i * 0.2 }));
for (const [o, kind] of [['harbour', 'ball'], ['glass', 'meteor'], ['dino', 'foot'], ['pencil', 'wrecker'], ['brick', null]]) {
  const l = LEVELS.find((x) => x.id === o), b = l.building(), id = b.id;
  cases.push({ name: `chaos ${o} ${kind ?? 'mega'}`, chaos: true, plan: { building: id, goal: l.jobs[0].goal, charges: kind ? [] : mega(b, 2), prep: [], chaos: { rocks: kind ? [{ kind, storey: 2 }] : [], moon: false } } });
}
const only = arg('only')?.split(','), rows = [];
for (const c of cases.filter((o) => !only || only.some((k) => o.name.includes(k)))) {
  const b = sim.getBuilding(c.plan.building), run = sim.createRun(c.plan); while (!run.done) run.advance(999);
  const top = b.bodies.map((o, i) => i).filter((i) => b.bodies[i].kind === 'slab' && b.bodies[i].storey === b.grid.storeys - 1);
  const W = isWreck(b) ? planWreck(run, b) : isConcrete(b) || isBrick(b) ? planConcrete(run, b) : null;
  const roof = (tick, bent) => { const a = Math.floor(tick), k = tick - a, p = run.pose(a), n = run.pose(Math.min(run.ticks, a + 1)); let y = 0; for (const i of top) { const pos = [0, 1, 2].map((m) => p[i * 7 + m] + (n[i * 7 + m] - p[i * 7 + m]) * k); if (bent) W?.flex(i, pos, tick); y += pos[1] / top.length; } return y; };
  // the shown tick of every picture
  const ticks = [];
  if (c.chaos) {
    let t = 0, rate = 1; const waits = hurry(run, b); let until = 0;
    for (let n = 0; t < run.ticks; n++) {
      rate += ((n / 60 < until ? 0.65 : waits[Math.floor(t)] ?? 1) - rate) * (1 - Math.exp(-7 / 60)); // as roll() in main.js
      const from = t; t += rate; ticks.push(t); if (!until && run.events.some((e) => e.type === 'release' && e.tick >= from && e.tick < t)) until = n / 60 + 1.8;
    }
  } else {
    const place = { free: [0.84, 0.82], rest: { pos: [50, 20, 60], at: [0, 8, 0], fov: 45 }, spots: [[50, 20, 60]], aspect: 16 / 9, ...c.place?.places['pc good'], ground: c.place ? { ...c.place.ground, data: Uint8Array.from(Buffer.from(c.place.ground.data, 'base64')) } : empty };
    const film = (b.houses ? street : direct)(run, b, place, { short: true, slow: true });
    for (let n = 0; n / 60 <= film.seconds; n++) ticks.push(tickAt(film, n / 60));
  }
  const first = run.events.find((e) => e.type === 'release')?.tick ?? run.fireTick, yEnd = roof(run.ticks), y0 = roof(0);
  const hang = (ys) => { // ys: height per 1/60 s. A wait: slower than half of what it was before AND of what comes after it, on the way (the last 15 % do not count)
    const fall = y0 - yEnd, v = ys.map((_, i) => (ys[Math.max(0, i - 3)] - ys[Math.min(ys.length - 1, i + 3)]) * 10), way = ys.map((_, i) => i).filter((i) => ys[i] < y0 - 0.5 && ys[i] > yEnd + Math.max(1.5, fall * 0.15)); if (fall < 3 || !way.length) return { best: 0, at: 0, sum: 0, low: 1 };
    const a = way[0], b = way.at(-1), after = []; let m = 0, wait = 0, best = 0, at = 0, sum = 0, low = 1; for (let i = b; i >= a; i--) after[i] = m = Math.max(m, v[i]); m = 0;
    for (let i = a; i <= b; i++) { m = Math.max(m, v[i]); const k = v[i] / Math.min(m, after[i]); if (k < low) { low = k; at = i; } if (k < 0.5) { sum++; best = Math.max(best, ++wait); } else wait = 0; }
    return { best: best / 60, at: at / 60, sum: sum / 60, low };
  };
  const real = hang(Array.from({ length: run.ticks + 1 }, (_, t) => roof(t))), shown = hang(ticks.map((t) => roof(t, true)));
  let land = first; while (land < run.ticks && roof(land) > yEnd + 2) land++;
  const step = ticks.map((t, i) => t - (ticks[i - 1] ?? 0)), mid = step.map((v, i) => [v, ticks[i]]).filter(([, t]) => t > first && t < Math.max(land, first + 60));
  let jolt = 0, joltAt = 0; for (let i = 1; i < step.length; i++) if (ticks[i - 1] > 1 && ticks[i] < run.ticks - 1 && Math.abs(step[i] - step[i - 1]) > jolt) { jolt = Math.abs(step[i] - step[i - 1]); joltAt = ticks[i]; }
  const f = (v) => +v.toFixed(2);
  rows.push({ fall: c.name, 'loose, tick': first, 'lands, tick': land, 'slow s': f(mid.filter(([v]) => v < 0.6).length / 60), 'least': f(Math.min(...mid.map((o) => o[0]))), jolt: f(jolt), 'jolt at': Math.round(joltAt), 'physics hang s': f(real.best), 'to %': Math.round(real.low * 100), 'shown hang s': f(shown.best), 'to  %': Math.round(shown.low * 100), 'at s': f(shown.at) });
  if (has('plot')) { console.log(`\n${c.name}   second: tick  time  roof`); for (let i = 0; i < ticks.length; i += 6) if (ticks[i] > first - 12 && ticks[i] < land + 40) console.log(`${(i / 60).toFixed(1).padStart(5)}: ${ticks[i].toFixed(1).padStart(6)} ${step[i].toFixed(2)} ${roof(ticks[i], true).toFixed(1).padStart(6)} ${'#'.repeat(Math.round(step[i] * 20))}`); }
}
console.table(rows);
