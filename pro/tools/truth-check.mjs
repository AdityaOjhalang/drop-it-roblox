// The picture may not contradict the verdict: where the simulation leaves a floor inside the landing zone, its big pieces lie inside too; what the simulation
// has outside may lie outside. Glass Tower, and what is built on src/look/wreck/concrete (Brick House with its own kind). No browser.
//   node tools/truth-check.mjs [--building pencil-office] [--goal strip]
import { build } from 'esbuild';
import { mkdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { createRun, examples, getBuilding, levelPlans, loadSim } from '../src/sim/index.js';
import { few, lay, noCore, wedge } from '../src/sim/examples.js';
import { arg } from './film-lib.mjs';

const name = arg('building') ?? 'pencil-office';
// Harbour House has no table of plans: the ones the game teaches with, and a few more (as tools/concrete-check.mjs)
const HARBOUR = { footprint: { good: [['fold well', examples.foldWell], ['middle first', examples.middleFirst]], wrong: [['all at once', examples.allAtOnce]], few: [['too few', few()], ['core not weakened', noCore()]] }, carpark: { good: [['lay', examples.carpark], ['wedge', wedge()]], back: [['back row too', lay({ back: true })]] } };
mkdirSync('out/truth', { recursive: true });
await build({ stdin: { contents: "export { harbourHouse } from './src/look/harbour.js'; export { atOnce } from './src/look/breath.js'; export { createWreck, isWreck } from './src/look/wreck/index.js'; export { createConcrete } from './src/look/wreck/concrete/index.js'; export { createBrick, isBrick } from './src/look/wreck/brick/index.js'; export * as THREE from 'three';", resolveDir: process.cwd() }, bundle: true, format: 'esm', platform: 'node', outfile: 'out/truth/lib.mjs', loader: { '.jpg': 'empty', '.webp': 'empty', '.png': 'empty' }, logLevel: 'error' });
const { harbourHouse, atOnce, createConcrete, createBrick, isBrick, createWreck, isWreck, THREE } = await import(pathToFileURL(resolve('out/truth/lib.mjs')).href);
await loadSim();
const building = getBuilding(name), list = building.bodies, H = harbourHouse(building), M = new Proxy({}, { get: (o, k) => (o[k] ??= new THREE.MeshStandardMaterial()) });
const all = { scene: Object.assign(new THREE.Scene(), { userData: { dustMesh: new THREE.Group().add(new THREE.Mesh()).children[0] } }), H, materials: M, building, before: new Map(), detail: 1 }, glass = isWreck(building), K = atOnce(glass ? createWreck(all) : (isBrick(building) ? createBrick : createConcrete)(all));
const wide = glass ? K.check.TEXELS : 8, table = glass ? K.check.table : K.table;
const parts = () => (glass ? K.check.kinds.flatMap(([a, b, big]) => (big ? Array.from({ length: b - a }, (_, i) => ({ id: a + i, body: K.check.bodyOf[a + i] })) : [])) : K.recs.map((o, id) => ({ id, body: o.body, big: o.type !== 'pane' && ((o.size ?? 0) >= 1 || (o.gmid && o.group >= 0)) })).filter((o) => o.big));
for (const [goal, kinds] of Object.entries(levelPlans[name] ?? HARBOUR)) for (const [kind, plans] of Object.entries(kinds)) if (Array.isArray(plans)) for (const [label, plan] of plans) {
  if (arg('goal') && goal !== arg('goal')) continue;
  const run = createRun(plan); while (!run.done) run.advance(1000);
  K.setRun(run);
  const z = building.zones[goal], end = run.pose(run.ticks), out = (x, y) => Math.max(z.x0 - x, x - z.x1, z.z0 - y, y - z.z1);
  let n = 0, wrong = 0, far = 0, seen = 0, side = {}; const who = {};
  parts().forEach(({ id, body }) => {
    const T = (k) => table.subarray((id * wide + k) * 4, (id * wide + k) * 4 + 4), [t0, t1, t2, t7] = [0, 1, 2, 7].map(T); if (!(t0[3] < run.ticks)) return;
    const D = Math.max(0.02, (t1[3] - t0[3]) / 60), e = t2[3] * (1 - Math.exp(-D / t2[3])) + Math.exp(-D / t2[3]) * (glass ? 0 : t7[2]), x = t1[0] + t2[0] * e, y = t1[2] + t2[2] * e, b = body * 7, sim = out(end[b], end[b + 2]), here = out(x, y);
    n++; if (here > 1) seen++; if (here > 1 && sim < 0) { wrong++; far = Math.max(far, here); const w = here === z.x0 - x ? 'x-' : here === x - z.x1 ? 'x+' : here === z.z0 - y ? 'z-' : 'z+'; side[w] = (side[w] ?? 0) + 1; if (arg('who') && !glass) { const o = K.recs[id], k = `${o.type}${o.early ? ' early' : ''} t0 ${Math.round(t0[3])}`; who[k] = (who[k] ?? 0) + 1; } }
  });
  console.log(`${goal} ${kind} "${label}": ${run.result.stars} stars, zone ${run.result.inZonePct.toFixed(0)} %; ${n} big pieces, ${(100 - seen / n * 100).toFixed(0)} % in the zone; ${wrong} outside whose floor is inside, at most ${far.toFixed(1)} m ${JSON.stringify(side)}${arg('who') ? `\n  ${JSON.stringify(who)}` : ''}`);
}
