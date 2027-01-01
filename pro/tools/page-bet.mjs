// The bet with a real mouse (or finger): a box to begin with, drag it, pull a corner, draw a new one, Done, change, No bet, and what the sheet says. Pictures in out/bet.
//   node tools/turn.mjs node tools/page-bet.mjs pc|phone|side page.html
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { LEVELS } from '../src/game/levels.js';

const [mode = 'pc', file = 'out/train/try.html'] = process.argv.slice(2), touch = mode !== 'pc';
const [width, height] = { pc: [1600, 900], phone: [390, 796], side: [796, 390] }[mode];
mkdirSync('out/bet', { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
let bad = 0;
const right = (ok, ...a) => { if (!ok) bad++; console.log(ok ? '  ok' : '  WRONG', ...a); };
const page = await (await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch })).newPage(), cdp = touch && await page.context().newCDPSession(page);
page.on('console', (m) => { if (m.type() === 'error') right(false, 'console', m.text().slice(0, 300)); });
page.on('pageerror', (e) => right(false, 'page', e.stack.slice(0, 400)));
await page.addInitScript((s) => localStorage.setItem('dropit-pro-1', JSON.stringify(s)), { level: 'harbour', job: 'footprint', plans: {}, protect: {}, stars: { 'harbour:footprint': 1 }, trained: true });
await page.goto(pathToFileURL(resolve(file)).href);
await page.waitForFunction(() => document.querySelector('.city.seen') && !window.menu.busy, null, { timeout: 60000 }); await page.waitForTimeout(1200);
await page.locator('#menu [data-go="play"]').first().click();
await page.waitForFunction(() => window.menu.scene === 'off' && !window.menu.busy && window.game?.level.id === 'harbour', null, { timeout: 90000 }); await page.waitForTimeout(2000);
const press = (a) => page.evaluate((v) => { const e = document.createElement('button'); e.dataset.act = v; document.querySelector('#tray').append(e); e.click(); e.remove(); }, a);
const shot = (name) => page.screenshot({ path: `out/bet/${mode}-${name}.jpg`, type: 'jpeg', quality: 86 });
const bet = () => page.evaluate(() => { const b = window.game.state.protect.bet; return b && { ...b }; }), at = (x, z) => page.evaluate(([a, b]) => window.game.toScreen([a, 0, b]), [x, z]), betting = () => page.evaluate(() => window.game.ui.betting);
async function drag([x0, y0], [x1, y1]) {
  const n = 8, mix = (k) => [x0 + (x1 - x0) * k / n, y0 + (y1 - y0) * k / n], send = (type, p) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [{ x: p[0], y: p[1] }] : [] });
  if (touch) { await send('touchStart', [x0, y0]); for (let k = 1; k <= n; k++) { await send('touchMove', mix(k)); await page.waitForTimeout(20); } await send('touchEnd'); }
  else { await page.mouse.move(x0, y0); await page.mouse.down(); for (let k = 1; k <= n; k++) { await page.mouse.move(...mix(k)); await page.waitForTimeout(20); } await page.mouse.up(); }
  await page.waitForTimeout(400);
}
const near = (a, b) => Math.abs(a - b) <= 1;
await page.evaluate((ids) => ids.forEach((id, i) => window.game.state.plan.charges.push({ id, type: 'cut', no: i + 1, base: i * 0.3 })), LEVELS[0].jobs[0].spots.flat());
await press('step protect'); await page.waitForTimeout(1500); await shot('0-step');
await page.locator('#tray [data-act="bet"]').click(); await page.waitForTimeout(1500); await shot('1-open');
const b0 = await bet(); right(!!b0 && await betting(), 'a box lies there at once', JSON.stringify(b0));
const mid = (b) => [(b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2];
await drag(await at(...mid(b0)), await at(mid(b0)[0] + 6, mid(b0)[1] + 4));
const b1 = await bet(); right(near(b1.x0, b0.x0 + 6) && near(b1.z1, b0.z1 + 4) && near(b1.x1 - b1.x0, b0.x1 - b0.x0), 'it goes along with the hand', JSON.stringify(b1)); right(await betting(), 'and stays open'); await shot('2-moved');
await drag(await at(b1.x1, b1.z1), await at(b1.x1 - 7, b1.z1 - 5));
const b2 = await bet(); right(near(b2.x1, b1.x1 - 7) && near(b2.z1, b1.z1 - 5) && near(b2.x0, b1.x0), 'a corner changes the size', JSON.stringify(b2)); await shot('3-size');
const p = await at(b2.x0 - 7, b2.z0 - 5); await drag(p, [p[0] + 2, p[1] + 1]); right(JSON.stringify(await bet()) === JSON.stringify(b2), 'a tap beside it changes nothing');
await page.locator('#betbar [data-act="bet"]').click(); await page.waitForTimeout(1500); await shot('4-done');
right(!await betting() && JSON.stringify(await bet()) === JSON.stringify(b2), 'Done keeps it'); right(/Change the bet/.test(await page.locator('#tray').innerText()), 'the sheet says so');
await page.locator('#tray [data-act="bet"]').click(); await page.waitForTimeout(800); right(JSON.stringify(await bet()) === JSON.stringify(b2), 'open again: the same box');
await page.locator('#betbar [data-act="nobet"]').click(); await page.waitForTimeout(800); right(!await bet() && !await betting(), 'No bet takes it away');
await browser.close(); console.log(bad ? `${bad} wrong` : 'all ok'); process.exitCode = bad ? 1 : 0;
