// The job page: what to do, the small table, the three ways of help and the start button, seen without scrolling the button away. Pictures in out/sheet.
//   node tools/turn.mjs node tools/page-jobsheet.mjs page.html
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { LEVELS } from '../src/game/levels.js';

const file = process.argv[2] ?? 'out/train/try.html';
mkdirSync('out/sheet', { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
let bad = 0;
const right = (ok, ...a) => { if (!ok) bad++; console.log(ok ? '  ok' : '  WRONG', ...a); };
for (const [mode, width, height] of [['pc', 1600, 900], ['big', 1920, 950], ['phone', 390, 796], ['side', 796, 390]]) for (const [lv, job] of mode === 'pc' ? [['brick', 'away'], ['street', 'row'], ['pins', 'footprint'], ['glass', 'square']] : [['brick', 'away']]) {
  const touch = width < 800, page = await (await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch })).newPage();
  page.on('pageerror', (e) => right(false, 'page', e.stack.slice(0, 400)));
  await page.addInitScript((s) => { if (!localStorage.getItem('dropit-pro-1')) localStorage.setItem('dropit-pro-1', JSON.stringify(s)); }, { level: lv, job, plans: {}, protect: {}, stars: { 'harbour:footprint': 3, 'harbour:carpark': 2, 'brick:footprint': 2, 'pencil:strip': 2, 'glass:square': 2, 'street:row': 2 }, trained: true });
  await page.goto(pathToFileURL(resolve(file)).href);
  await page.waitForFunction(() => document.querySelector('.city.seen') && !window.menu.busy, null, { timeout: 60000 }); await page.waitForTimeout(1200);
  await page.locator('#menu [data-go="play"]').first().click();
  await page.waitForFunction(() => window.menu.scene === 'off' && !window.menu.busy && window.game, null, { timeout: 90000 });
  await page.evaluate(([l, j]) => { const e = document.createElement('button'); e.dataset.act = `job ${l} ${j}`; document.querySelector('#tray').append(e); e.click(); e.remove(); }, [lv, job]);
  await page.waitForFunction((l) => window.game.level.id === l && window.game.ui.step === 'job' && !window.menu.busy, lv, { timeout: 90000 }); await page.waitForTimeout(3000);
  await page.screenshot({ path: `out/sheet/${mode}-${lv}.jpg`, type: 'jpeg', quality: 88 });
  const seen = (sel) => page.evaluate((s) => { const el = document.querySelector(s), r = el?.getBoundingClientRect(); return !!r && r.top >= 0 && r.bottom <= innerHeight + 1 && el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)); }, sel);
  right(await seen('#tray [data-act="step charges"]'), mode, lv, 'the start button is in sight'); right(await seen('#tray .brief') || touch, mode, lv, 'what to do is in sight');
  const wide = await page.evaluate(() => { const t = document.querySelector('#tray'); return [t.scrollWidth - t.clientWidth, t.scrollHeight - t.clientHeight]; }); right(wide[0] <= 1, mode, lv, 'nothing is cut off at the side; to scroll:', wide[1]);
  if (mode !== 'side') { await page.locator('#tray [data-act="help hard"]').click(); await page.waitForTimeout(300); right(!/Bombs/.test(await page.locator('#tray .facts').innerText()), mode, lv, 'Hard does not tell the floors'); await page.locator('#tray [data-act="help easy"]').click(); await page.waitForTimeout(300); right(/Bombs/.test(await page.locator('#tray .facts').innerText()), mode, lv, 'Easy does'); }
  await page.close();
}
{ // a fall that misses stars says at once what each star was for
  const page = await (await browser.newContext({ viewport: { width: 1600, height: 900 } })).newPage(); page.on('pageerror', (e) => right(false, 'page', e.stack.slice(0, 400)));
  await page.addInitScript((s) => localStorage.setItem('dropit-pro-1', JSON.stringify(s)), { level: 'brick', job: 'away', plans: {}, protect: {}, stars: { 'harbour:footprint': 3, 'harbour:carpark': 2, 'brick:footprint': 2 }, trained: true });
  await page.goto(pathToFileURL(resolve(file)).href); await page.waitForFunction(() => document.querySelector('.city.seen') && !window.menu.busy, null, { timeout: 60000 }); await page.waitForTimeout(1200);
  await page.locator('#menu [data-go="play"]').first().click(); await page.waitForFunction(() => window.menu.scene === 'off' && !window.menu.busy && window.game?.level.id === 'brick', null, { timeout: 90000 }); await page.waitForTimeout(2000);
  const press = (a) => page.evaluate((v) => { const e = document.createElement('button'); e.dataset.act = v; document.querySelector('#tray').append(e); e.click(); e.remove(); }, a);
  await page.evaluate((ids) => ids.forEach((id, i) => window.game.state.plan.charges.push({ id, type: 'cut', no: i + 1, base: i * 0.3 })), LEVELS.find((l) => l.id === 'brick').jobs[1].spots.flat());
  await press('step charges'); await page.waitForTimeout(600); await press('firenow'); await page.waitForTimeout(600); await page.keyboard.down('Space'); await page.waitForFunction(() => window.game.ui.step === 'inspect' && window.game.ui.result, null, { timeout: 180000 }); await page.keyboard.up('Space'); await page.waitForTimeout(3500);
  await page.screenshot({ path: 'out/sheet/pc-result.jpg', type: 'jpeg', quality: 88 });
  const n = await page.evaluate(() => [window.game.ui.result.stars, document.querySelectorAll('#tray .starlist li.ok').length, document.querySelectorAll('#tray .starlist li').length, document.querySelector('#tray .keys').getBoundingClientRect().bottom <= innerHeight]);
  right(n[0] === 3 || (n[0] === n[1] && n[2] === 3), 'result: each star is explained', n.join()); right(n[3], 'the buttons are in sight'); await page.close();
}
await browser.close();
console.log(bad ? `${bad} wrong` : 'all ok'); process.exitCode = bad ? 1 : 0;
