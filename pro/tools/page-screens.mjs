// A bought blast screen never hides the fall: every picture of the film and of the cameras 1 to 3, with the screen. And the page "Prepare" says what each thing does. Pictures in out/screens.
//   node tools/turn.mjs node tools/page-screens.mjs page.html [level job ...]
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { LEVELS } from '../src/game/levels.js';

const [file = 'out/train/try.html', ...only] = process.argv.slice(2), list = only.length ? [only] : [['pencil', 'strip'], ['brick', 'footprint']];
mkdirSync('out/screens', { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
let bad = 0;
const right = (ok, ...a) => { if (!ok) bad++; console.log(ok ? '  ok' : '  WRONG', ...a); };
for (const [lv, job] of list) {
  const page = await (await browser.newContext({ viewport: { width: 1600, height: 900 } })).newPage();
  page.on('console', (m) => { if (m.type() === 'error') right(false, 'console', m.text().slice(0, 300)); }); page.on('pageerror', (e) => right(false, 'page', e.stack.slice(0, 400)));
  await page.addInitScript((s) => localStorage.setItem('dropit-pro-1', JSON.stringify(s)), { level: lv, job, plans: {}, protect: {}, stars: { 'harbour:footprint': 3, 'harbour:carpark': 2, 'brick:footprint': 2, 'brick:away': 2, 'pencil:strip': 1 }, trained: true });
  await page.goto(pathToFileURL(resolve(file)).href); await page.waitForFunction(() => document.querySelector('.city.seen') && !window.menu.busy, null, { timeout: 60000 }); await page.waitForTimeout(1200);
  await page.locator('#menu [data-go="play"]').first().click(); await page.waitForFunction((l) => window.menu.scene === 'off' && !window.menu.busy && window.game?.level.id === l, lv, { timeout: 90000 }); await page.waitForTimeout(2000);
  const press = (a) => page.evaluate((v) => { const e = document.createElement('button'); e.dataset.act = v; document.querySelector('#tray').append(e); e.click(); e.remove(); }, a), shot = (n) => page.screenshot({ path: `out/screens/${lv}-${n}.jpg`, type: 'jpeg', quality: 82 });
  await press('step prepare'); await page.waitForTimeout(1500); await shot('0-prepare'); right(await page.evaluate(() => { const b = [...document.querySelectorAll('#tray .does .btn')]; return b.length > 0 && b.every((e) => e.querySelector('small')?.textContent.length > 10); }), lv, 'each preparation says what it does');
  await page.evaluate((ids) => ids.forEach((id, i) => window.game.state.plan.charges.push({ id, type: 'cut', no: i + 1, base: i * 0.3 })), LEVELS.find((l) => l.id === lv).jobs.find((j) => j.id === job).spots.flat());
  await press('step protect'); await page.waitForTimeout(700); await press('toggle screen'); await page.waitForTimeout(1500); await shot('1-protect');
  for (const round of [1, 2]) {
    await press(round === 1 ? 'firenow' : 'again'); if (round === 1) { await page.waitForTimeout(600); await page.keyboard.down('Space'); await page.waitForFunction(() => window.game.ui.phase === 'playing', null, { timeout: 90000 }); await page.keyboard.up('Space'); }
    for (let i = 0; i < 16; i++) { await page.waitForTimeout(450); await shot(`${round}-film-${String(i).padStart(2, '0')}`); }
    await page.waitForFunction(() => window.game.ui.step === 'inspect' && window.game.ui.result, null, { timeout: 150000 }); await page.waitForTimeout(1500);
  }
  for (const c of ['1', '2', '3']) { await page.keyboard.press(c); await page.waitForTimeout(1600); await shot(`3-camera-${c}`); }
  await page.close();
}
await browser.close();
console.log(bad ? `${bad} wrong` : 'all ok'); process.exitCode = bad ? 1 : 0;
