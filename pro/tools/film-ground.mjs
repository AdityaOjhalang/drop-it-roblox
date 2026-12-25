// Writes the ground of every job (src/film/ground.js) and the result views as a file, so that test/film.test.js can ask the director without a browser.
//   node tools/turn.mjs node tools/film-ground.mjs [--page file.html]        run it again when the town has changed
import { writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { root, withJobs } from './film-lib.mjs';

const out = {};
for (const size of ['pc', 'tall', 'wide']) await withJobs({ size }, async (page, [name, , , list]) => {
  for (const [kind, plan] of Object.entries(list)) {
    const p = await page.evaluate(async (plan) => { const { place } = await window.film.start(plan, { only: true }); return { ...place, why: undefined, ground: { ...place.ground, data: Array.from(place.ground.data) } }; }, plan);
    const { ground, ...rest } = p;
    out[name] ??= { ground: { ...ground, data: Buffer.from(ground.data).toString('base64') }, places: {} };
    out[name].places[`${size} ${kind}`] = rest;
  }
});
const file = `${root}test/film-places.json.gz`;
writeFileSync(file, gzipSync(JSON.stringify(out), { level: 9 }));
console.log(file);
