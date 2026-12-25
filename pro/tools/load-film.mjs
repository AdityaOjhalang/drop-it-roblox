// node tools/turn.mjs node tools/load-film.mjs fold lay ...   -> out/load/<name>.png : a sheet with side, front and top views
import { mkdirSync } from 'node:fs';
import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import { serve } from './serve.mjs';
import { plans } from './load-plans.mjs';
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
    const [name, every = '0.5'] = arg.split(':');
    const out = await page.evaluate(([p, e]) => window.film(p, { every: e, count: 8 }), [plans[name], Number(every)]);
    await page.screenshot({ path: `out/load/${name}.png` });
    console.log(name, out.ms, 'ms', out.ticks, 'ticks', out.hash);
  }
} finally { await browser.close(); server.close(); }
