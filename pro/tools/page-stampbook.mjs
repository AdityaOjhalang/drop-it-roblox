// The stamp book as a player meets it: the button on the chaos board, the paper sheet, and a fresh stamp on a blast.
// Pictures in out/stampbook.   node tools/turn.mjs node tools/page-stampbook.mjs pc|phone page.html
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [mode = 'pc', file = 'out/try.html'] = process.argv.slice(2), touch = mode !== 'pc', out = 'out/stampbook';
const [width, height] = { pc: [1600, 900], phone: [390, 796] }[mode];
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--js-flags=--expose-gc', '--enable-precise-memory-info'] });
let bad = 0;
const right = (ok, ...a) => { if (!ok) bad++; console.log(ok ? '  ok' : '  WRONG', ...a); };
const SEEDED = ['DIRECT HIT', 'KNOCK KNOCK', 'TAKEAWAY', 'WINDY', 'SQUISH', 'ROCK AND ROLL', 'HAVING A BALL', 'BOWLING ALIEN'];
try {
  const page = await (await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch })).newPage();
  page.on('console', (m) => { if (m.type() === 'error') right(false, 'console', m.text().slice(0, 300)); });
  page.on('pageerror', (e) => right(false, 'page', e.stack.slice(0, 500)));
  await page.addInitScript((seed) => { localStorage.setItem('dropit-pro-1', JSON.stringify({ level: 'harbour', job: 'chaos', plans: {}, protect: {}, stars: { 'harbour:footprint': 1 }, trained: true, stamps: Object.fromEntries(seed.map((w) => [w, true])) })); }, SEEDED);
  const shot = (name) => page.screenshot({ path: `${out}/${mode}-${name}.jpg`, type: 'jpeg', quality: 86 });
  const url = pathToFileURL(resolve(file)).href, scene = (s) => page.waitForFunction((n) => window.menu?.scene === n && !window.menu.busy, s, { timeout: 90000 });
  await page.goto(url);
  await page.waitForFunction(() => document.querySelector('.city.seen') && !window.menu.busy, null, { timeout: 90000 });
  await page.waitForTimeout(900);
  await page.locator('#mainkeys [data-go="chaos"]').click(); await page.waitForTimeout(2600);
  right(await page.locator('#bar [data-go="stamps"]').count() === 1, mode, 'the Stamps button is on the chaos board');
  right((await page.locator('#bar [data-go="stamps"]').innerText()).includes('Stamps 8/49'), mode, 'the button says Stamps 8/49', await page.locator('#bar [data-go="stamps"]').innerText());
  await page.locator('#bar [data-go="stamps"]').click();
  await page.waitForFunction(() => !document.querySelector('#book').hidden, null, { timeout: 30000 });
  await page.waitForTimeout(400);
  right(await page.locator('#book .cell.found').count() === 8, mode, '8 found in the book');
  right(await page.locator('#book .cell.miss small').count() === 41, mode, '41 hints in the book');
  right(await page.evaluate(() => [...document.querySelectorAll('#book .cell')].every((e) => e.scrollWidth <= e.clientWidth)), mode, 'no cell text is cut off');
  await shot('book');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => document.querySelector('#book').hidden, null, { timeout: 30000 });
  right(await page.evaluate(() => document.activeElement?.dataset?.go === 'stamps'), mode, 'focus is back on the Stamps button');
  // the normal board has no such button
  await page.locator('#bar [data-go="start"]').click(); await scene('start'); await page.waitForTimeout(600);
  await page.locator('#mainkeys [data-go="board"]').click(); await scene('board'); await page.waitForTimeout(2200);
  right(await page.locator('#bar [data-go="stamps"]').count() === 0, mode, 'no Stamps button on the contract board');
  // one blast: MEGA on every support, no toys
  await page.locator('#bar [data-go="start"]').click(); await scene('start'); await page.waitForTimeout(600);
  await page.locator('#mainkeys [data-go="chaos"]').click(); await page.waitForTimeout(2600);
  await page.locator('#tags [data-go="house harbour"]').click(); await page.waitForTimeout(2400);
  await page.locator('#contract [data-go="take"]').click();
  await page.waitForFunction(() => window.menu.scene === 'off' && !window.menu.busy && window.game?.level.id === 'harbour', null, { timeout: 90000 });
  await page.waitForTimeout(2500);
  const press = (a) => page.locator(`#tray [data-act="${a}"]`).click();
  await press('type mega'); await press('fillall');
  right(await page.evaluate(() => window.game.state.plan.charges.length > 0 && window.game.state.plan.chaos.rocks.length === 0), mode, 'MEGA everywhere, no toys');
  await press('firenow');
  await page.waitForFunction(() => window.game.ui.phase === 'plunger', null, { timeout: 90000 });
  if (touch) await page.evaluate(() => dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }))); else await page.keyboard.down('Space');
  await page.waitForFunction(() => window.game.ui.phase === 'playing', null, { timeout: 30000 }); if (!touch) await page.keyboard.up('Space');
  await page.waitForFunction(() => window.game.ui.step === 'inspect' && window.game.ui.result, null, { timeout: 150000 });
  await page.waitForTimeout(2600);
  const got = await page.evaluate(() => ({ stamp: window.game.ui.result.stamp, text: document.querySelector('#tray').innerText }));
  right(!!got.stamp, mode, 'the result has a stamp', JSON.stringify(got.stamp));
  right(got.stamp?.fresh ? got.text.includes('New stamp') : SEEDED.includes(got.stamp?.word), mode, got.stamp?.fresh ? 'the New stamp line is on the card' : `the word ${got.stamp?.word} was already in the save`);
  await shot('blast');
  await page.close();
} finally {
  await browser.close();
}
console.log(bad ? `${bad} wrong` : 'all ok'); process.exitCode = bad ? 1 : 0;
