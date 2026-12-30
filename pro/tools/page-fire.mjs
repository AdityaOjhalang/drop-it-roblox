// Does the picture stand still between "fire" and the first bang? The longest gaps between two pictures, per phase, and the time inside view.setRun (set).
//   node tools/turn.mjs node tools/page-fire.mjs a.html b.html [level ...]      A B A B, ROUNDS=3, MODE=pc|phone
import { chromium } from 'playwright-core';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { LEVELS } from '../src/game/levels.js';
import { ODD } from '../src/game/odd.js';

const [a, b, ...asked] = process.argv.slice(2), rounds = +(process.env.ROUNDS ?? 3), touch = process.env.MODE === 'phone', [width, height] = touch ? [390, 796] : [1600, 900];
const stars = Object.fromEntries(LEVELS.flatMap((l) => l.jobs.map((j) => [`${l.id}:${j.id}`, 3]))), mid = (l) => [...l].sort((x, y) => x - y)[l.length >> 1];
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
let bad = 0;
for (const lv of asked.length ? asked : ['robot']) {
  const job = ODD.find((l) => l.id === lv).jobs[0], got = { [a]: [], [b]: [] };
  for (let n = 0; n < rounds * 2; n++) {
    const file = n % 2 ? b : a, page = await (await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch })).newPage();
    page.on('pageerror', (e) => { bad++; console.log('ERROR', e.stack.slice(0, 400)); });
    await page.addInitScript((s) => localStorage.setItem('dropit-pro-1', JSON.stringify(s)), { level: lv, job: job.id, plans: {}, protect: {}, stars, trained: true });
    await page.goto(pathToFileURL(resolve(file)).href);
    await page.waitForFunction(() => document.querySelector('.city.seen') && !window.menu.busy, null, { timeout: 90000 }); await page.waitForTimeout(1200);
    for (const s of ['#menu [data-go="board"]', `#menu [data-go="house ${lv}"]`, '#bar [data-go="board"]', '#bar [data-go="start"]']) { await page.locator(s).first().click(); await page.waitForTimeout(2500); }
    await page.locator('#menu [data-go="play"]').first().click();
    await page.waitForFunction((l) => window.menu.scene === 'off' && !window.menu.busy && window.game?.level.id === l, lv, { timeout: 90000 }); await page.waitForTimeout(2500);
    const press = (v) => page.evaluate((v) => { const e = document.createElement('button'); e.dataset.act = v; document.querySelector('#tray').append(e); e.click(); e.remove(); }, v);
    await press('step prepare'); await page.waitForTimeout(800); await press('step charges'); await page.waitForTimeout(800);
    await page.evaluate((spots) => { spots.forEach((ids, i) => ids.forEach((id) => window.game.state.plan.charges.push({ id, type: 'cut', no: i + 1, base: i * 0.5 }))); }, job.spots);
    await press('type cut'); await page.waitForTimeout(800);
    await page.evaluate(() => {
      const G = window.__gaps = { count: [], plunger: [], playing: [], done: null, set: 0 }, v = window.game.view, own = v.setRun; v.setRun = (r) => { const t = performance.now(); own(r); if (r) G.set = Math.max(G.set, performance.now() - t); }; let last = performance.now(), was = '';
      const tick = (now) => { const p = window.game.ui.phase, k = was || p, g = now - last; last = now; if (G[k]) G[k].push(g); if (k === 'playing' && g > (G.worst ?? 0)) { G.worst = g; G.at = window.game.ui.tick - window.game.ui.run.fireTick; } if (window.game.ui.run?.done && G.done === null) G.done = G.count.length; was = p; requestAnimationFrame(tick); };
      requestAnimationFrame(tick);
    });
    await page.locator('[data-act="firenow"]').click();
    await page.waitForFunction(() => window.game.ui.phase === 'plunger', null, { timeout: 90000 }); await page.waitForTimeout(500);
    await page.evaluate(() => dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' })));
    await page.waitForFunction(() => window.game.ui.phase === 'playing' && window.game.ui.tick > window.game.ui.run.fireTick + 60, null, { timeout: 60000 });
    const r = await page.evaluate(() => { const G = window.__gaps, top = (l) => Math.max(0, ...l); return { count: top(G.count.slice(Math.max(0, G.done - 1))), plunger: top(G.plunger), playing: top(G.playing), set: G.set, tick: G.at }; });
    got[file].push(r); console.log(lv, file, Object.entries(r).map(([k, v]) => `${k} ${v.toFixed(0)}${k === 'tick' ? ' after the first bang' : ' ms'}`).join(', ')); await page.context().close();
  }
  for (const f of [a, b]) console.log(`  middle ${lv} ${f}: ${['count', 'plunger', 'playing', 'set'].map((k) => `${k} ${mid(got[f].map((r) => r[k])).toFixed(0)} ms`).join(', ')}`);
}
await browser.close(); process.exitCode = bad ? 1 : 0;
