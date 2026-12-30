// The surprise building as a player meets it: the button on the chaos board, three different houses, one of them wrecked, another one from the result.
// Pictures in out/random-page. With numbers at the end: only those houses, in the city and at the desk (?no=).
//   node tools/turn.mjs node tools/page-random.mjs pc,phone page.html [number ...]
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [modes = 'pc,phone', file = 'out/try.html', ...numbers] = process.argv.slice(2), out = 'out/random-page';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--js-flags=--expose-gc', '--enable-precise-memory-info'] });
let bad = 0;
const right = (ok, ...a) => { if (!ok) bad++; console.log(ok ? '  ok' : '  WRONG', ...a); };
for (const mode of modes.split(',')) {
  const touch = mode !== 'pc', [width, height] = { pc: [1600, 900], phone: [390, 796], side: [796, 390] }[mode];
  const page = await (await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch })).newPage();
  page.on('console', (m) => { if (m.type() === 'error') right(false, 'console', m.text().slice(0, 300)); });
  page.on('pageerror', (e) => right(false, 'page', e.stack.slice(0, 500)));
  await page.addInitScript(() => { if (!localStorage.getItem('dropit-pro-1')) localStorage.setItem('dropit-pro-1', JSON.stringify({ level: 'harbour', job: 'footprint', plans: {}, protect: {}, stars: { 'harbour:footprint': 1 }, trained: true })); });
  const shot = (name) => page.screenshot({ path: `${out}/${mode}-${name}.jpg`, type: 'jpeg', quality: 86 });
  const url = pathToFileURL(resolve(file)).href, scene = (s) => page.waitForFunction((n) => window.menu?.scene === n && !window.menu.busy, s, { timeout: 90000 });
  const open = async (more = '') => { await page.goto(url + more); await page.waitForFunction(() => document.querySelector('.city.seen') && !window.menu.busy, null, { timeout: 90000 }); await page.waitForTimeout(900); };
  if (numbers.length) {
    for (const no of numbers) {
      await open(`?no=${no}`);
      await page.locator('#mainkeys [data-go="chaos"]').click(); await page.waitForTimeout(1800);
      await page.locator('#tags [data-go="house random"]').click(); await page.waitForTimeout(2000); await shot(`no-${no}-city`);
      await page.locator('#contract [data-go="take"]').click(); await scene('off'); await page.waitForTimeout(2600); await shot(`no-${no}-desk`);
      console.log(no, await page.evaluate(() => window.game.level.name));
    }
    await page.close(); continue;
  }
  await open();
  await page.locator('#mainkeys [data-go="chaos"]').click(); await page.waitForTimeout(2600); await shot('1-board');
  const fits = (sel) => page.evaluate((s) => [...document.querySelectorAll(s)].filter((e) => e.getClientRects().length).every((e) => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight && e.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)); }), sel);
  right(await fits('#bar button'), mode, 'all buttons of the bar can be pressed');
  const what = () => page.evaluate(() => { const l = window.menu.city.houses.random.level, b = l.building(); return { name: l.name, no: l.no, floors: b.grid.storeys, pieces: b.bodies.length, shape: JSON.stringify(b.shape) }; });
  const memory = () => page.evaluate(async () => { for (let i = 0; i < 3; i++) { window.gc?.(); await new Promise((ok) => setTimeout(ok, 150)); } const { geometries, textures } = window.menu.city.renderer.info.memory; return { geometries, textures, mb: Math.round(performance.memory.usedJSHeapSize / 1048576), canvases: document.querySelectorAll('canvas').length }; });
  const seen = [], cost = [];
  for (let k = 0; k < 3; k++) {
    await page.locator(k ? '#contract [data-go="another"]' : '#bar [data-go="another"]').click(); await page.waitForTimeout(2300);
    seen.push(await what()); cost.push(await memory()); await shot(`2-house-${k + 1}`);
    const text = await page.locator('#contract').innerText();
    right((text.includes(`No. ${seen[k].no}`) || text.includes("Building of the day")) && text.includes(seen[k].name), mode, `${seen[k].name}, No. ${seen[k].no}, ${seen[k].floors} floors, ${seen[k].pieces} pieces`, JSON.stringify(cost[k]));
    right(await fits('#contract footer button'), mode, 'the buttons of the sheet can be pressed');
  }
  right(new Set(seen.map((s) => s.shape)).size === 3 && new Set(seen.map((s) => s.name)).size === 3, mode, 'three presses, three houses');
  const press = (a) => page.locator(`#tray [data-act="${a}"]`).click(), used = [];
  for (let round = 0; round < 3; round++) {
    await page.locator('#contract [data-go="take"]').click(); await scene('off'); await page.waitForTimeout(2400);
    if (!round) {
      await shot('3-desk');
      await press('type mega'); await press('fillall'); await page.waitForTimeout(500); await shot('4-ready'); await press('firenow');
      await page.waitForFunction(() => window.game.ui.phase === 'plunger', null, { timeout: 90000 });
      if (touch) await page.evaluate(() => dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }))); else await page.keyboard.down('Space');
      await page.waitForFunction(() => window.game.ui.phase === 'playing', null, { timeout: 30000 }); if (!touch) await page.keyboard.up('Space');
      for (const [n, t] of [['5-a', 30], ['5-b', 110]]) { await page.waitForFunction((k) => window.game.ui.tick > window.game.ui.run.fireTick + k || window.game.ui.step === 'inspect', t, { timeout: 90000 }); await shot(n); }
      await page.waitForFunction(() => window.game.ui.step === 'inspect' && window.game.ui.result, null, { timeout: 150000 }); await page.waitForTimeout(900); await shot('6-damage');
      const r = await page.evaluate(() => ({ total: window.game.ui.result.total, share: window.game.ui.result.share, medal: window.game.ui.result.medal.got?.id, save: JSON.parse(localStorage.getItem('dropit-pro-1')) }));
      right(r.share > 0.8 && r.save.best['random:chaos'].damage === r.total && r.save.here === r.total, mode, `damage ${r.total}, ${r.share.toFixed(2)} times its worth, medal ${r.medal}`);
      right((await page.locator('#tray').innerText()).includes(`No. ${seen[2].no}`), mode, 'the number is on the result');
    }
    if (round < 2) {
      if (round) await page.evaluate(() => window.menu.back(null, 'another')); else { await page.locator('#tray [data-act="another"]').scrollIntoViewIfNeeded(); await press('another'); }
      await scene('house'); await page.waitForTimeout(2300); const now = await what(); used.push(await memory());
      right(!seen.some((s) => s.shape === now.shape && s.name === now.name), mode, `another one after the ${round ? 'desk' : 'result'}: ${now.name}`, JSON.stringify(used.at(-1))); seen.push(now); if (!round) await shot('7-another');
    }
  }
  await page.keyboard.press('Escape'); await scene('board'); await page.waitForTimeout(2300); await shot('8-board');
  let first = null; for (let k = 0; k < 6; k++) { await page.evaluate(() => document.querySelector('#menu [data-go="another"]').click()); await page.waitForTimeout(1500); first ??= await memory(); }
  const end = await memory();
  right(used[1].mb < used[0].mb + 60, mode, 'a visit to the desk leaves nothing behind');
  right(cost.every((c) => c.canvases === cost[0].canvases) && cost[2].geometries <= cost[0].geometries + 6 && end.geometries <= first.geometries + 6 && end.textures <= first.textures + 4 && end.mb < first.mb + 60, mode, 'memory does not grow from press to press', JSON.stringify(end));
  // the page is opened again: the same house is still there
  const last = await what(); await open(); const again = await page.evaluate(() => ({ no: window.menu.city.houses.random?.level.no, saved: JSON.parse(localStorage.getItem('dropit-pro-1')).no, houses: Object.keys(window.menu.city.houses).length, cities: document.querySelectorAll('.city').length }));
  right(last.no === again.no, mode, `after a reload No. ${last.no} still stands`, JSON.stringify(again));
  await page.close();
}
await browser.close();
console.log(bad ? `${bad} wrong` : 'all ok'); process.exitCode = bad ? 1 : 0;
