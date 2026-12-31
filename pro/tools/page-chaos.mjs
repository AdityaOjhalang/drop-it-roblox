// Chaos mode as a player meets it: start screen, board with every house open, bombs, toys, blast, damage. Pictures in out/chaos-page.
//   node tools/turn.mjs node tools/page-chaos.mjs pc|phone|side page.html [level ...]
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [mode = 'pc', file = 'out/train/try.html', ...only] = process.argv.slice(2), touch = mode !== 'pc';
const [width, height] = { pc: [1600, 900], phone: [390, 796], side: [796, 390] }[mode], out = 'out/chaos-page';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
let bad = 0;
const right = (ok, ...a) => { if (!ok) bad++; console.log(ok ? '  ok' : '  WRONG', ...a); };
const TRIES = { pins: ['rock ball'], dominoes: ['rock ball'], harbour: ['type mega', 'rock ufo'], robot: ['rock wrecker', 'rock foot'], glass: ['fillall', 'rock meteor'], drum: ['surprise'], street: ['type mega', 'fillfloor', 'rock tornado'], theatre: ['moon', 'fillall'] };
const TOYS = ['meteor', 'ball', 'wrecker', 'ufo', 'tornado', 'foot', 'cat', 'duck'].map((k) => `rock ${k}`);
/** is the middle of this button on the screen and under the finger? */
const free = (page, act) => page.evaluate((a) => { const el = document.querySelector(`#tray [data-act="${a}"]`), r = el?.getBoundingClientRect(); return !!r && r.left >= 0 && r.right <= innerWidth && el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)); }, act);
for (const lv of only.length ? only : Object.keys(TRIES)) {
  const page = await (await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch })).newPage();
  page.on('console', (m) => { if (m.type() === 'error') right(false, 'console', m.text().slice(0, 300)); });
  page.on('pageerror', (e) => right(false, 'page', e.stack.slice(0, 500)));
  await page.addInitScript(() => { if (!localStorage.getItem('dropit-pro-1')) localStorage.setItem('dropit-pro-1', JSON.stringify({ level: 'harbour', job: 'footprint', plans: {}, protect: {}, stars: { 'harbour:footprint': 1 }, trained: true })); });
  const shot = (name) => page.screenshot({ path: `${out}/${mode}-${lv}-${name}.jpg`, type: 'jpeg', quality: 86 });
  const press = (a) => page.locator(`#tray [data-act="${a}"]`).click();
  await page.goto(pathToFileURL(resolve(file)).href);
  await page.waitForFunction(() => document.querySelector('.city.seen') && !window.menu.busy, null, { timeout: 60000 }); await page.waitForTimeout(1200); await shot('0-start');
  await page.locator('#mainkeys [data-go="chaos"]').click(); await page.waitForTimeout(2600);
  if (await page.locator(`#tags [data-go="house ${lv}"]`).count() === 0) { await page.locator('#bar [data-go="quarter odd"]').click(); await page.waitForTimeout(2600); }
  await shot('1-board'); right(await page.locator('#tags .shut').count() === 0, lv, 'every house is open');
  await page.locator(`#tags [data-go="house ${lv}"]`).click(); await page.waitForTimeout(2400); await shot('2-house');
  await page.locator('#contract [data-go="take"]').click();
  await page.waitForFunction((l) => window.menu.scene === 'off' && !window.menu.busy && window.game?.level.id === l, lv, { timeout: 90000 }); await page.waitForTimeout(2500); await shot('3-desk');
  // every button can be reached by scrolling the tray, Fire stays in sight all the while, one tap puts a toy in and the next one out
  right(await page.locator('#tray .toys .btn').first().getAttribute('aria-pressed') === 'true' && await page.locator('#tray .toys .btn').first().innerText().then((t) => t.startsWith('MEGA')), lv, 'MEGA is first and chosen');
  const roof = await page.evaluate(() => { const g = window.game.level.building().grid, h = g.levels.at(-1); return Math.min(...[g.x[0], g.x.at(-1)].flatMap((x) => [g.z[0], g.z.at(-1)].map((z) => window.game.toScreen([x, h, z])?.[1] ?? -999))); });
  right(roof > 10, lv, `the roof is in the picture, ${Math.round(roof)} px from the top`);
  for (const a of ['type cut', 'type push', 'type mega', ...TOYS, 'moon', 'surprise', 'fillall', 'clearall']) {
    await page.evaluate((k) => document.querySelector(`#tray [data-act="${k}"]`).scrollIntoView({ block: 'center' }), a); await page.waitForTimeout(60);
    right(await free(page, a) && await free(page, 'firenow'), lv, `${a} can be reached, Fire is in sight`);
  }
  const inside = () => page.evaluate(() => window.game.state.plan.chaos.rocks.map((r) => r.kind).join());
  for (const a of TOYS) await press(a);
  right(await inside() === TOYS.map((a) => a.slice(5)).join(), lv, 'one tap puts each toy in'); await shot('3-toys');
  for (const a of TOYS) await press(a);
  await press('rock meteor'); await page.waitForTimeout(300);
  const aim = () => page.evaluate(() => [window.game.state.plan.chaos.rocks[0].storey, window.game.state.plan.charges.length]), was = await aim();
  const spot = await page.evaluate(([s]) => { const b = window.game.level.building(), k = s > 1 ? 1 : b.grid.storeys - 1, m = b.members.filter((o) => o.storey === k && o.charges).sort((p, q) => q.pos[2] - p.pos[2] || Math.abs(p.pos[0]) - Math.abs(q.pos[0]))[0]; return window.game.toScreen([m.pos[0], b.grid.levels[k] + 1.6, m.pos[2]]); }, was); // a support at the front: some houses are slim down there
  await page.mouse.click(...spot); await page.waitForTimeout(300); const now = await aim();
  right(was[0] !== now[0] && now[1] === 0, lv, `a click on the house moves the meteor: floor ${was[0]} to ${now[0]}, no bomb`); await shot('3-aim-meteor');
  await press('rock meteor');
  if (lv === 'harbour' || lv === 'glass') for (const a of TOYS.slice(1)) { await press(a); await page.waitForTimeout(350); await shot(`3-aim-${a.slice(5)}`); await press(a); }
  await press('type mega');
  right(await inside() === '', lv, 'one more tap takes it out');
  right(/ at [\d,]+/.test(await page.locator('#tray .chaoshead .goal').innerText()), lv, 'the next medal:', await page.locator('#tray .chaoshead .goal').innerText());
  await page.evaluate(() => { document.querySelector('#tray').scrollTop = 0; });
  for (const a of TRIES[lv] ?? ['surprise']) { if (a === 'fillfloor') { await page.keyboard.press('PageDown'); await page.waitForTimeout(1200); } await press(a); await page.waitForTimeout(300); }
  if (lv === 'harbour') { await page.mouse.click(width * (mode === 'side' ? 0.25 : 0.55), height * 0.42); await page.waitForTimeout(400); right(await page.evaluate(() => window.game.state.plan.charges.length > 0), 'a click on the closed house places a bomb'); }
  await page.waitForTimeout(700); await shot('4-ready'); right(await page.locator('#floors small').count() === 0, lv, 'no tags at the floors');
  await press('firenow');
  await page.waitForFunction(() => window.game.ui.phase === 'plunger', null, { timeout: 90000 });
  if (touch) await page.evaluate(() => dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }))); else await page.keyboard.down('Space');
  await page.waitForFunction(() => window.game.ui.phase === 'playing', null, { timeout: 30000 }); if (!touch) await page.keyboard.up('Space');
  for (const [n, t] of [['5-a', 45], ['5-b', 85], ['5-c', 130], ['5-d', 190]]) { await page.waitForFunction((k) => window.game.ui.tick > window.game.ui.run.fireTick + k || window.game.ui.step === 'inspect', t, { timeout: 90000 }); await shot(n); }
  await page.waitForFunction(() => window.game.ui.step === 'inspect' && window.game.ui.result, null, { timeout: 150000 }); await page.waitForTimeout(2600); await shot('6-damage');
  const r = await page.evaluate(() => ({ total: window.game.ui.result.total, share: window.game.ui.result.share, text: document.querySelector('#tray').innerText.replace(/\s+/g, ' ').slice(0, 300), kept: JSON.parse(localStorage.getItem('dropit-pro-1')).best }));
  right(r.total >= 0 && (r.kept[`${lv}:chaos`]?.damage ?? 0) === r.total, lv, r.share?.toFixed(2), r.text);
  const won = await page.locator('#tray .medals span:not(.off)').count(); right(/New medal|more for|no higher/.test(r.text) && (r.share > 0.8) <= (won > 0), lv, `${won} medals, and the next one is named`);
  await page.setViewportSize({ width: width - 20, height }); await page.waitForTimeout(400); right(await page.evaluate(() => Number(document.querySelector('#cost').innerText.replace(/\D/g, '')) === window.game.ui.result.total), lv, 'the damage stays after the window changed its size'); await page.setViewportSize({ width, height }); await page.waitForTimeout(400);
  await press('back'); await page.waitForTimeout(900); right(await page.evaluate(() => window.game.ui.step === 'charges' && window.game.ui.phase === 'idle' && !!document.querySelector('#tray .toys')), lv, 'again: the bombs are still there');
  await page.keyboard.press('Escape'); await page.waitForFunction(() => window.menu.scene === 'board' && !window.menu.busy, null, { timeout: 60000 }); await page.waitForTimeout(2200); await shot('7-board');
  await page.close();
}
await browser.close();
console.log(bad ? `${bad} wrong` : 'all ok'); process.exitCode = bad ? 1 : 0;
