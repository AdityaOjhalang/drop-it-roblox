// The same blast on two pages, picture by picture in turn: calls to the card, triangles and time of each picture. A busy PC slows both the same.
//   node tools/turn.mjs node tools/blast-ab.mjs before.html after.html
import { chromium } from 'playwright-core';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { LEVELS } from '../src/game/levels.js';

const files = process.argv.slice(2, 4), browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] }), mid = (l) => [...l].sort((a, b) => a - b)[l.length >> 1];
for (const id of ['harbour', 'glass', 'robot', 'drum']) {
  const level = LEVELS.find((l) => l.id === id), job = level.jobs[0], need = new Map(level.building().members.map((m) => [m.id, m.charges ?? 1]));
  const charges = job.spots.flatMap((g, i) => [g].flat().flatMap((o) => Array(need.get(o)).fill({ id: o, type: 'cut', no: i + 1, base: i * 0.5, delay: i * 0.5 })));
  const pages = [];
  for (const f of files) {
    const page = await (await browser.newContext({ viewport: { width: 1440, height: 810 } })).newPage();
    page.on('pageerror', (e) => console.log('  PAGE', e.stack.slice(0, 300)));
    await page.addInitScript((s) => localStorage.setItem('dropit-pro-1', JSON.stringify(s)), { level: id, job: job.id, plans: {}, protect: {}, stars: Object.fromEntries(LEVELS.flatMap((l) => l.jobs.map((j) => [`${l.id}:${j.id}`, 3]))), trained: true, settings: { graphics: 'high' } });
    await page.goto(pathToFileURL(resolve(f)).href);
    await page.locator('#menu [data-go="play"]').first().click({ timeout: 120000 });
    await page.waitForFunction((l) => window.menu.scene === 'off' && !window.menu.busy && window.game?.level.id === l, id, { timeout: 240000 });
    await page.evaluate(async (c) => { await window.film.start({ charges: c, removed: [], sandbags: [], screens: [] }, {}); const r = window.game.view.renderer, gl = r.getContext(), px = new Uint8Array(4); window.shot = (t) => { r.info.autoReset = false; r.info.reset(); const a = performance.now(); window.film.at(t); const b = performance.now(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return [b - a, performance.now() - a, r.info.render.calls, r.info.render.triangles, r.info.programs.length]; }; }, charges);
    pages.push(page);
  }
  const all = [[], []];
  for (let i = 0; i < 480; i++) for (const k of i % 2 ? [1, 0] : [0, 1]) all[k].push(await pages[k].evaluate((t) => window.shot(t), i / 30));
  const say = (k, n) => mid(all[k].map((r) => r[n]));
  console.log(id, ...['before', 'after'].map((w, k) => `${w}: page ${say(k, 0).toFixed(1)} ms, with card ${say(k, 1).toFixed(1)} ms, longest ${Math.max(...all[k].map((r) => r[1])).toFixed(0)}, calls ${say(k, 2)}, triangles ${say(k, 3)}, programs ${all[k].at(-1)[4]};`), 'pictures with other calls:', all[0].filter((r, i) => r[2] !== all[1][i][2]).length, 'other triangles:', all[0].filter((r, i) => r[3] !== all[1][i][3]).length);
  for (const p of pages) await p.context().close();
}
await browser.close();
