// Stills of every neighbour that a plan hits: from the street, from above and from the film's own camera, at the end of the film.
// Also measures how long the damage takes to build in the page (it is built at the tick of the hit).
//   node tools/turn.mjs --free 5 node tools/hurt-stills.mjs --page out/hurt23/page.html --to out/hurt23 [--only pencil-sections] [--cam x,y,z,x,y,z,fov]
import { mkdirSync, writeFileSync } from 'node:fs';
import { arg, withJobs } from './film-lib.mjs';
import { createRun, examples, getBuilding, levelPlans, loadSim } from '../src/sim/index.js';
import { findNeighbourHits } from '../src/game/report.js';
import { centreOf, makeHurt } from '../src/look/hurt.js';

await loadSim();
const named = (id, goal, kind, name) => levelPlans[id][goal][kind].find(([n]) => n === name)[1];
const CASES = {
  'harbour-fold': ['harbour-house', { goal: 'footprint', ...examples.allAtOnce }],
  'brick-fold': ['brick-house', named('brick-house', 'footprint', 'extra', 'Ground floor only, core weakened on every floor')],
  'pencil-sections': ['pencil-office', levelPlans['pencil-office'].sections.obvious[0][1]],
  'glass-square': ['glass-tower', named('glass-tower', 'sections-down', 'extra', 'Two cuts, 36th and ground floor')],
  'glass-park': ['glass-tower', levelPlans['glass-tower'].gap.obvious[0][1]],
  'street-row': ['old-street', named('old-street', 'row', 'obvious', 'Bookshop to the right, Old Bank weakened')],
  'theatre-yard': ['old-theatre', named('old-theatre', 'yard', 'older', 'The Pencil Office way: one side first, the other side is the hinge')],
  'theatre-workshop': ['old-theatre', named('old-theatre', 'workshop', 'older', 'The Glass Tower way: a cut higher up first, then the ground floor')],
};
const to = arg('to', 'out/hurt23');
mkdirSync(to, { recursive: true });
const report = [];
await withJobs({ size: 'hd', extra: ['--force-device-scale-factor=1'] }, async (page, [job]) => {
  if (!CASES[job]) return;
  page.on('console', (m) => { if (m.type() === 'log' && m.text().includes('meshes')) console.log(job, m.text()); });
  const [id, plan] = CASES[job], B = getBuilding(id), run = createRun(plan);
  while (!run.done) run.advance(50);
  const hits = findNeighbourHits(B, run, null, plan.goal);
  for (const hit of hits) {
    const n = B.neighbours.find((x) => x.id === hit.id), b = makeHurt(n, hit, centreOf(B)).userData.breach;
    const nx = { x0: -1, x1: 1 }[b.face] ?? 0, nz = { z0: -1, z1: 1 }[b.face] ?? 0, tx = -nz, tz = nx, far = Math.max(22, n.height * 2.2);
    const views = {
      street: [b.x + nx * far * 0.8 + tx * far * 0.9, 3 + n.height * 0.45, b.z + nz * far * 0.8 + tz * far * 0.9, b.x, b.y * 0.85, b.z, 42],
      other: [b.x + nx * far * 0.8 - tx * far * 0.9, 3 + n.height * 0.45, b.z + nz * far * 0.8 - tz * far * 0.9, b.x, b.y * 0.85, b.z, 42],
      above: [b.x + nx * far * 0.55, n.height + far * 1.1, b.z + nz * far * 0.55, b.x - nx * 2, n.height * 0.6, b.z - nz * 2, 45],
    };
    if (arg('cam')) { for (const k of Object.keys(views)) delete views[k]; views.cam = arg('cam').split(',').map(Number); }
    for (const [view, cam] of Object.entries(views)) {
      const shot = await page.evaluate(async ([p, cam]) => {
        const f = await window.film.start(p, { cut: 'onetake', tape: true });
        if (cam) for (const s of f.shots) { s.shake = 0; s.keys = s.keys.map(() => [...cam.slice(0, 6), Math.log(Math.tan(cam[6] * Math.PI / 360))]); }
        window.film.at(f.seconds - 0.3);
        return [f.seconds, window.game.view.renderer.domElement.toDataURL('image/png').split(',')[1]];
      }, [plan, cam]);
      const [ms, png] = shot;
      const file = `${to}/${job}-${hit.id}-${view}.png`;
      writeFileSync(file, Buffer.from(png, 'base64'));
      console.log(file, `(${ms.toFixed(1)} s)`);
    }
    // how long the damage takes to build: the site's own setWallHits, as at the tick of the hit
    const t = await page.evaluate((h) => {
      let dmg = null; window.game.view.scene?.traverse((o) => { if (o.userData?.damage?.setWallHits) dmg = o.userData.damage; });
      if (!dmg) return null;
      const out = [];
      const prep = dmg.group.userData.prepMs;
      for (let k = 0; k < 5; k++) { dmg.setWallHits([]); const t0 = performance.now(); dmg.setWallHits([h]); out.push(performance.now() - t0); }
      const g = []; window.game.view.scene.traverse((o) => { if (o.name === 'hurt') g.push(JSON.stringify(o.userData.breach) + ' meshes ' + o.children.length + ' tris ' + o.children.map((m) => m.geometry.attributes.position.count / 3).join('/')); });
      console.log(g.join(' | '));
      return [prep, ...out];
    }, hit);
    report.push(`${job} ${hit.id} hit ${hit.hit.toFixed(2)} face ${b.face}: prepare ms, then build ms ${t?.map((x) => x.toFixed(2)).join(' ')}`);
  }
});
console.log(report.join('\n'));
writeFileSync(`${to}/speed.txt`, `${report.join('\n')}\n`);
