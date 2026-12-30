// Nothing big of Pencil Office may vanish, jump, stay in the air or sink into the ground. No browser: it fills the same table as the picture
// (src/look/wreck/concrete) and follows every piece through every tick with the sums of shader.js.
// Loose columns are whipped about by the run itself: a hard stop of one is not counted, a far step is. A strip of the front is 5 m long, so leaning on the
// pile its middle may be 2.5 m up.
//   node tools/concrete-check.mjs [--building harbour-house] [--goal strip] [--plan good]
import { build } from 'esbuild';
import { mkdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { createRun, examples, getBuilding, levelPlans, loadSim } from '../src/sim/index.js';
import { few, fold, lay, noCore, wedge } from '../src/sim/examples.js';
import { arg } from './film-lib.mjs';

const ID = arg('building') ?? 'pencil-office', OUT = ID === 'pencil-office' ? 'out/pencil22' : ID === 'harbour-house' ? 'out/harbour22' : 'out/odd22';
mkdirSync(OUT, { recursive: true });
await build({ stdin: { contents: "export { harbourHouse } from './src/look/harbour.js'; export { atOnce } from './src/look/breath.js'; export { createConcrete } from './src/look/wreck/concrete/index.js'; export * as THREE from 'three';", resolveDir: process.cwd() }, bundle: true, format: 'esm', platform: 'node', outfile: `${OUT}/check-lib.mjs`, loader: { '.jpg': 'empty', '.webp': 'empty', '.png': 'empty' }, logLevel: 'error' });
const { harbourHouse, atOnce, createConcrete, THREE } = await import(pathToFileURL(resolve(`${OUT}/check-lib.mjs`)).href);
await loadSim();
const building = getBuilding(ID), list = building.bodies, H = harbourHouse(building), M = new Proxy({}, { get: (o, k) => (o[k] ??= new THREE.MeshStandardMaterial()) }), scene = new THREE.Scene(), t0 = performance.now();
const K = atOnce(createConcrete({ scene, H, materials: M, building, before: new Map(), detail: 1 })), BIG = ['slab', 'roof', 'core', 'column', 'band', 'beam', 'cover', 'block'], a = new THREE.Vector3(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), P = new Float32Array(7);
console.log(`${K.recs.length} pieces in ${(performance.now() - t0).toFixed(0)} ms`);

/** the middle of piece id at this tick; null: not shown */
function at(id, tick) {
  const T = (k) => K.table.subarray((id * 8 + k) * 4, (id * 8 + k) * 4 + 4), [t0, t5, t7] = [T(0), T(5), T(7)], c = K.recs[id].mid, open = t5[3] < -1.5 ? -2 - t5[3] : t5[0];
  if (tick < t5[0] || tick >= t5[2]) return null;
  if (tick < t0[3]) {
    const t6 = T(6), s = Math.max(0, tick - open) / 60, u = Math.min(1, Math.max(0, (tick - open) / Math.max(1, Math.min(t0[3], open + 60) - open))), h = t6[3] * (t7[3] % 2 > 0.5 ? 1 - Math.exp(-1.6 * s) * Math.cos(3.4 * s) : u * u) / 2;
    a.set(c[0] - t6[0], c[1] - t6[1], c[2] - t6[2]).applyQuaternion(q.set(t7[0] * Math.sin(h), 0, t7[1] * Math.sin(h), Math.cos(h))).add(q2.set(t6[0], t6[1], t6[2]));
    if (t5[1] >= 0) { K.plan.where(t5[1], tick, P); const b = list[t5[1]].pos; a.set(a.x - b[0], a.y - b[1], a.z - b[2]).applyQuaternion(q.set(P[3], P[4], P[5], P[6])); a.x += P[0]; a.y += P[1]; a.z += P[2]; }
    return [a.x, a.y, a.z];
  }
  const [t1, t2, t3, t4] = [1, 2, 3, 4].map(T), D = Math.max(0.02, (t1[3] - t0[3]) / 60), s = Math.min(D, Math.max(0, (tick - t0[3]) / 60)), e = 1 - Math.exp(-s / t2[3]), g = 9.81 * t2[3], w = Math.exp(-D / t2[3]) * t7[2] * (1 - Math.exp(-Math.max(0, (tick - t1[3]) / 60) / Math.max(0.02, t7[2]))), h = t4[3] * s / D / 2;
  a.set(c[0] - t0[0], c[1] - t0[1], c[2] - t0[2]).applyQuaternion(q.set(t3[0], t3[1], t3[2], t3[3])).applyQuaternion(q.set(t4[0] * Math.sin(h), t4[1] * Math.sin(h), t4[2] * Math.sin(h), Math.cos(h)));
  return [a.x + t1[0] + t2[0] * t2[3] * e + t2[0] * w, a.y + t1[1] + (t2[1] + g) * t2[3] * e - g * s, a.z + t1[2] + t2[2] * t2[3] * e + t2[2] * w];
}
const whole = (i, c, tick) => { K.plan.where(i, tick, P); const b = list[i].pos; a.set(c[0] - b[0], c[1] - b[1], c[2] - b[2]).applyQuaternion(q.set(P[3], P[4], P[5], P[6])); return [a.x + P[0], a.y + P[1], a.z + P[2]]; };
// Harbour House has no table of plans: the ones the game teaches with, and a few more
const HARBOUR = { footprint: { good: [['fold well', examples.foldWell], ['middle first', examples.middleFirst]], wrong: [['all at once', examples.allAtOnce]], few: [['too few', few()], ['core not weakened', noCore()]] }, carpark: { good: [['lay', examples.carpark], ['wedge', wedge()]], back: [['back row too', lay({ back: true })]] } };
let bad = 0;
for (const [goal, kinds] of Object.entries(levelPlans[ID] ?? HARBOUR)) for (const [kind, plans] of Object.entries(kinds)) for (const [name, plan] of plans) {
  if ((arg('goal') && goal !== arg('goal')) || (arg('plan') && kind !== arg('plan'))) continue;
  const run = createRun(plan); while (!run.done) run.advance(1000);
  const start = performance.now(); K.setRun(run); const ms = performance.now() - start, p = K.plan, last = run.ticks, away = new Set((plan.prep ?? []).filter((o) => o.action === 'remove').map((o) => o.id)), n = { swap: 0, jump: 0, lost: 0, air: 0, under: 0, late: 0 }, worst = { swap: 0, jump: 0, air: 0 }, who = {};
  const fault = (k, text, m = 0) => { n[k]++; if (!who[k] || m > (worst[k] ?? 0)) who[k] = text; };
  K.recs.forEach((o, id) => {
    if (!BIG.includes(o.type) || away.has(o.id) || p.removed[o.body]) return;
    const swap = p.swap[o.body], label = (t) => `${o.type} ${list[o.body].id} at ${t}`; if (!(swap <= last)) return;
    const first = Math.ceil(swap), one = at(id, first); if (!one) return fault('lost', label(first));
    const from = whole(o.body, o.mid, first), d = Math.hypot(...one.map((v, k) => v - from[k])); if (d > 0.45) fault('swap', `${label(first)} ${d.toFixed(2)} m`, d); worst.swap = Math.max(worst.swap, d);
    let was = one, v = null;
    for (let t = first + 1; t <= last; t++) {
      const now = at(id, t); if (!now) { fault('lost', label(t)); break; }
      const step = now.map((m, k) => m - was[k]), jerk = v ? Math.hypot(...step.map((m, k) => m - v[k])) : 0, move = Math.hypot(...step), low = now[1] - p.pile(now[0], now[2], t + 150) < 11 || Math.abs(t - p.lands) < 16; // what lands may stop hard
      if (move > 1.3 || (jerk > 0.55 && !low && o.type !== 'column')) fault('jump', `${label(t)} ${move.toFixed(2)} m, change ${jerk.toFixed(2)}`, move); if (move > worst.jump) worst.jump = move; was = now; v = step;
    }
    const up = was[1] - p.pile(was[0], was[2], last), flies = K.table[(id * 8) * 4 + 3] < last;
    if (arg('more') && flies && up > 2.5) console.log(label('the end'), o.roof ?? '', up.toFixed(1), o.mid.map((v) => v.toFixed(1)).join(' '), was.map((v) => v.toFixed(1)).join(' '));
    if (flies && up > 2.5) fault('air', `${label('the end')} ${up.toFixed(1)} m over the pile`, up); worst.air = Math.max(worst.air, flies ? up : 0);
    if (was[1] < -0.3) fault('under', `${label('the end')} y ${was[1].toFixed(1)}${flies ? "" : ", never loose"}`); if (flies && K.table[(id * 8 + 1) * 4 + 3] > last) fault('late', label('the end'));
  });
  const sum = Object.values(n).reduce((x, y) => x + y, 0); bad += sum;
  if (arg('more')) console.log({ base: p.base, tear1: p.tear1, tear2: p.tear2, t1: p.t1, t2: p.t2, lands: p.lands, falls: p.falls, over: p.over, S: p.S, last });
  console.log(`${sum ? 'FAULT' : 'ok   '} ${goal} ${kind} "${name}": table ${ms.toFixed(0)} ms, at the swap at most ${worst.swap.toFixed(2)} m, from tick to tick ${worst.jump.toFixed(2)} m${sum ? ` ${JSON.stringify(n)}\n      ${Object.entries(who).map((e) => e.join(': ')).join('\n      ')}` : ''}`);
}
console.log(bad ? `${bad} faults` : 'nothing vanishes, nothing jumps, nothing hangs'); process.exitCode = bad ? 1 : 0;
