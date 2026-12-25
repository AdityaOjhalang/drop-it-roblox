// node tools/turn.mjs node tools/load-film.mjs fold lay ...   -> out/load/<name>.png : a sheet with side, front and top views. lay:0.5:4 = every 0.5 s, from 4 s on
import { mkdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import { serve } from './serve.mjs';
import { addBuilding } from '../src/sim/index.js';
import { plans } from './load-plans.mjs';
import { tall, tallFold, tallLay } from './load-tall.mjs';
const tables = {};
for (const [n, per] of [[12, [1]], [24, [1, 1, 1, 1, 2]], [50, [1, 1, 2, 2, 3]]]) {
  const table = tall(n, per), b = addBuilding(table);
  tables[`fold${n}`] = tables[`lay${n}`] = table; plans[`fold${n}`] = tallFold(b); plans[`lay${n}`] = tallLay(b);
}
if (process.env.PLANS) Object.assign(plans, (await import(pathToFileURL(process.env.PLANS))).default); // more plans: PLANS=file.mjs, default export { name: plan }
mkdirSync('out/load', { recursive: true });
await build({ entryPoints: ['tools/load-page.js'], bundle: true, format: 'esm', outfile: 'out/load/page.js', logLevel: 'error' });
const { writeFileSync } = await import('node:fs');
writeFileSync('out/load/index.html', '<!doctype html><body><script type="module" src="page.js"></script>');
const { server, url } = await serve();
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage({ viewport: { width: 2080, height: 600 } });
  page.on('pageerror', (e) => console.log('page error', e.message));
  await page.goto(`${url}/out/load/index.html`);
  await page.waitForFunction(() => window.film);
  for (const arg of process.argv.slice(2)) {
    const [name, every = '0.5', from = '0'] = arg.split(':');
    const out = await page.evaluate(([p, e, t, f]) => window.film(p, { every: e, from: f, count: 8 }, t), [plans[name], Number(every), tables[name] ?? null, Number(from)]);
    await page.screenshot({ path: `out/load/${name}${from === '0' ? '' : `-${from}`}.png` });
    console.log(name, out.ms, 'ms', out.ticks, 'ticks', out.hash);
  }
} finally { await browser.close(); server.close(); }
