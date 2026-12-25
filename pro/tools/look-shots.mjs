// Photographs release/look.html with the installed Chrome.  node tools/turn.mjs node tools/look-shots.mjs <set> [width height]
import { mkdirSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';
import { SCENES } from './look-scenes.mjs';

process.chdir(fileURLToPath(new URL('..', import.meta.url)));
const [set = 'stills', width = 1600, height = 900] = process.argv.slice(2);
const phone = Number(width) < 700;
mkdirSync('out/look', { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu-rasterization'] });
const errors = [];
try {
  const context = await browser.newContext({ viewport: { width: Number(width), height: Number(height) }, deviceScaleFactor: phone ? 2 : 1, hasTouch: phone, isMobile: phone });
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(e.stack ?? e.message));
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.text().slice(0, 600)); });
  const extra = process.env.QUERY ? `&${process.env.QUERY}` : '';
  await page.goto(`${pathToFileURL('release/look.html').href}${phone ? '?q=phone' : '?q=pc'}${extra}`);
  await page.waitForFunction(() => window.__look, null, { timeout: 90000 });
  await page.evaluate(() => { document.body.classList.add('shot'); window.__look.view.pause(true); });
  for (const [name, scene] of Object.entries(SCENES[set]).filter(([n]) => !process.env.ONLY || process.env.ONLY.split(",").includes(n))) {
    const info = await page.evaluate(scene);
    await page.waitForTimeout(100);
    const file = name.startsWith('release:') ? `../release/${name.slice(8)}.png` : `out/look/${name}${Number(width) === 1600 ? '' : `-${width}`}.png`;
    await page.screenshot({ path: file });
    console.log(file, info ?? '');
  }
} finally {
  await browser.close();
  if (errors.length) console.log('ERRORS:\n' + [...new Set(errors)].slice(0, 12).join('\n'));
}
