// node roblox/tools/hidden-look.mjs <experiment>   drawings of recorded falls next to the web version: studio/raw/hidden-*.svg and .png
import fs from 'node:fs';
import path from 'node:path';
import { RAW, draw, decode, measure, overlap } from './gate-lib.mjs';
const house = JSON.parse(fs.readFileSync(path.join(RAW, 'web-hidden.json'), 'utf8')), name = process.argv[2];
const list = name === 'web' ? Object.entries(house.plans).map(([plan, p]) => ({ job: { plan, name: 'web' }, ...p })) : JSON.parse(fs.readFileSync(path.join(RAW, `hidden-${name}.json`), 'utf8')).results;
const run = (x, web) => ({ goal: web.goal, absent: new Set(web.absent), smashed: new Map(x.smashed.map(([i, t]) => [i - 1, t])), frames: x.frames.map((f) => ({ t: f.t, pose: decode(f.p) })) });
const last = {};
list.forEach((x, k) => {
  if (!x.frames?.length) return;
  const web = house.plans[x.job.plan], r = run(x, web), w = run(web, web), m = measure(house, r.frames, r.smashed, r.absent, web.goal), mw = measure(house, w.frames, w.smashed, w.absent, web.goal);
  console.log(`${k} ${x.job.plan} ${x.job.name}: ${x.how} (web ${web.how}), same outline as web ${overlap(m.cells, mw.cells).toFixed(2)}, as the run before ${last[x.job.plan] ? overlap(m.cells, last[x.job.plan]).toFixed(2) : '-'}, reach ${m.reachM.toFixed(1)} (${mw.reachM.toFixed(1)}), top ${m.topPct.toFixed(0)} % (${mw.topPct.toFixed(0)}), below ground ${m.belowGround}, far away ${m.farAway}`);
  last[x.job.plan] = m.cells;
  fs.writeFileSync(path.join(RAW, `hidden-${name}-${k}-${x.job.plan}.svg`), draw(house, r, [1.2, 1.8, 2.5, 3.5, 5, 99], `${name} ${x.job.plan} ${x.job.name}`));
});
