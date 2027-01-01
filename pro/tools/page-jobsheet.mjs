// The job page: what to do, the small table, the three ways of help and the start button, seen without scrolling the button away. Pictures in out/sheet.
//   node tools/turn.mjs node tools/page-jobsheet.mjs page.html
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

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
await browser.close();
console.log(bad ? `${bad} wrong` : 'all ok'); process.exitCode = bad ? 1 : 0;
