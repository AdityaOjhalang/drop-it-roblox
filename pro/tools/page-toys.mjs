// The toys of the chaos mode in action, from the place the player has. Pictures in out/toys-page.
//   node tools/turn.mjs node tools/page-toys.mjs pc|phone|side page.html level toy[+toy...] [seconds,seconds...]
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [mode, file, level, toys, times = '0.6,1.4,2.2,3.2,4.4,6'] = process.argv.slice(2), touch = mode !== 'pc', [width, height] = { pc: [1600, 900], phone: [390, 796], side: [796, 390] }[mode], out = 'out/toys-page';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
for (const lv of level.split(',')) for (const set of toys.split(',')) {
  const page = await (await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch })).newPage(), kinds = set.split('+');
  page.on('console', (m) => { if (m.type() === 'error') console.log('ERROR', m.text().slice(0, 600)); }); page.on('pageerror', (e) => console.log('ERROR', e.stack.slice(0, 500)));
  await page.addInitScript((l) => { localStorage.setItem('dropit-pro-1', JSON.stringify({ level: l, job: 'chaos', plans: {}, protect: {}, stars: { 'harbour:footprint': 1 }, trained: true })); }, lv);
  const shot = (name) => page.screenshot({ path: `${out}/${mode}-${lv}-${set}-${name}.jpg`, type: 'jpeg', quality: 88 });
  await page.goto(pathToFileURL(resolve(file)).href);
  await page.waitForFunction(() => document.querySelector('.city.seen') && !window.menu.busy, null, { timeout: 90000 }); await page.waitForTimeout(700);
  await page.locator('#play').click();
  await page.waitForFunction(() => window.menu.scene === 'off' && !window.menu.busy && window.game, null, { timeout: 90000 }); await page.waitForTimeout(2200);
  for (const k of kinds) await page.locator(`#tray [data-act="${k === 'moon' ? k : `rock ${k}`}"]`).click();
  await page.waitForTimeout(400); await shot('desk');
  await page.locator('#tray [data-act="firenow"]').click();
  await page.waitForFunction(() => window.game.ui.phase === 'plunger', null, { timeout: 90000 }); await page.waitForTimeout(500);
  if (touch) await page.evaluate(() => dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }))); else await page.keyboard.down('Space');
  await page.waitForFunction(() => window.game.ui.phase === 'playing', null, { timeout: 30000 });
  await page.evaluate(() => { window.game.ui.speed = 0.25; }); // a picture takes its time
  for (const t of times.split(',')) { await page.waitForFunction((k) => window.game.ui.tick >= window.game.ui.run.fireTick + k * 60 || window.game.ui.step === 'inspect', Number(t), { timeout: 90000 }); await shot(t); }
  await page.waitForFunction(() => window.game.ui.step === 'inspect' && window.game.ui.result, null, { timeout: 150000 }); await page.waitForTimeout(2600); await shot('end');
  console.log(lv, set, await page.evaluate(() => document.querySelector('#tray').innerText.replace(/\s+/g, ' ')));
  await page.close();
}
await browser.close();
