// The way in: the photo at once, a smooth city, Play and Contracts pressed before anything is ready. And the yellow rings: a fall that
// leaves some empty says so, all of them filled wins. Pictures in out/start.
//   node tools/turn.mjs node tools/page-start.mjs pc|phone|side page.html
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [mode = 'pc', file = 'out/train/try.html'] = process.argv.slice(2), touch = mode !== 'pc', url = file.startsWith('http') ? file : pathToFileURL(resolve(file)).href;
const [width, height] = { pc: [1600, 900], phone: [390, 796], side: [796, 390] }[mode];
mkdirSync('out/start', { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
let bad = 0;
const wrong = (...a) => { bad++; console.log('  WRONG', ...a); }, right = (ok, ...a) => { if (ok) console.log('  ok', ...a); else wrong(...a); };
const fresh = async (save) => {
  const page = await (await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch })).newPage();
  page.on('console', (m) => { if (m.type() === 'error') wrong('console', m.text().slice(0, 300)); });
  page.on('pageerror', (e) => wrong('page', e.stack.slice(0, 300)));
  await page.addInitScript((s) => {
    if (s && !localStorage.getItem('dropit-pro-1')) localStorage.setItem('dropit-pro-1', JSON.stringify(s));
    window.gaps = []; let last = performance.now();
    requestAnimationFrame(function f() { const n = performance.now(); window.gaps.push([n, n - last]); last = n; requestAnimationFrame(f); });
  }, save);
  await page.goto(url);
  return page;
};
const shot = (page, name) => page.screenshot({ path: `out/start/${mode}-${name}.jpg`, type: 'jpeg', quality: 85 });
const go = (page, a) => page.locator(`#menu [data-go="${a}"]`).first().click();
const off = (page) => page.waitForFunction(() => window.menu.scene === 'off' && !window.menu.busy, null, { timeout: 60000 });
const save = { level: 'harbour', job: 'carpark', plans: {}, protect: {}, stars: { 'harbour:footprint': 2 }, trained: true };

{ // wait for the city
  const page = await fresh();
  await page.waitForTimeout(500); await shot(page, '1-photo');
  right(await page.evaluate(() => document.querySelector('#still img')?.naturalWidth > 0 && document.querySelector('#play')?.offsetWidth > 0), 'photo and Play button at half a second');
  await page.waitForFunction(() => document.querySelector('.city.seen'), null, { timeout: 60000 });
  await page.waitForTimeout(700);
  const from = await page.evaluate(() => performance.now());
  await page.waitForTimeout(3000); await shot(page, '2-city');
  const worst = await page.evaluate((t) => Math.max(...window.gaps.filter((g) => g[0] - g[1] > t).map((g) => g[1])), from);
  right(worst < 60, `the living city after ${(from / 1000 - 0.7).toFixed(1)} s, longest stop then ${Math.round(worst)} ms`);
  right(!(await page.$('#still')), 'the photo is gone');
  await page.close();
}
{ // Play at once, before anything is built
  const page = await fresh(save), t0 = Date.now();
  await go(page, 'play'); await off(page);
  console.log(`  Play at once: in the job after ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  right(!(await page.$('#still')) && !(await page.$('.city')), 'no photo and no city left');
  const press = (a) => page.evaluate((v) => { const b = document.createElement('button'); b.dataset.act = v; document.querySelector('#tray').append(b); b.click(); b.remove(); }, a);
  const count = () => page.evaluate(() => ({ house: [...document.querySelectorAll('#rings i')].filter((i) => !i.hidden).length, text: document.querySelector('#tray').innerText }));
  await page.waitForTimeout(2500); await press('step charges'); await page.waitForTimeout(1500);
  let c = await count(); right(c.house === 10 && /0 of 10 rings/i.test(c.text), 'ten rings on the ground floor'); await shot(page, '3-rings');
  await press('floor 3'); await page.waitForTimeout(1200);
  c = await count(); right(c.house === 0 && /nothing to place here/i.test(c.text), 'upstairs it sends one to the ground floor'); await shot(page, '4-upstairs');
  await page.locator('#tray [data-act="floor 0"]').click(); await page.waitForTimeout(1200);
  const place = (ids) => page.evaluate((list) => { const g = window.game; for (const id of list) for (let i = 0; i < (id[0] === 'K' ? 2 : 1); i++) g.state.plan.charges.push({ id: `${id}-0`, type: 'cut', no: Math.max(0, ...g.state.plan.charges.map((o) => o.no)) + 1, base: 0 }); g.state.save(); }, ids);
  const drop = async () => {
    await press('type cut'); await press('step protect'); if (!(await page.evaluate(() => window.game.state.protect.street))) await press('protect street');
    await press('step charges'); await page.waitForTimeout(300); await page.locator('[data-act="firenow"]').click();
    await page.waitForFunction(() => window.game.ui.phase === 'plunger', null, { timeout: 40000 });
    await page.keyboard.down('Space'); await page.waitForTimeout(1500); await page.keyboard.up('Space');
    await page.waitForFunction(() => window.game.ui.result, null, { timeout: 90000 }); await page.waitForTimeout(1500);
    return page.evaluate(() => ({ goal: window.game.ui.result.goal, tip: window.game.ui.result.tryThis }));
  };
  await place(['A4', 'B4', 'C4', 'D4', 'E4', 'F4', 'A3', 'B3', 'C3', 'F3']); // the obvious guess
  let r = await drop(); right(!r.goal && /2 yellow rings were still empty/.test(r.tip), 'a fall with empty rings says so:', r.tip); await shot(page, '5-lost');
  await press('change'); await page.waitForTimeout(1500); c = await count(); right(c.house === 2, 'the two empty rings are shown'); await shot(page, '6-again');
  await press('step charges'); await page.evaluate(() => { const g = window.game; g.state.plan.charges.length = 0; }); await press('type cut'); await page.waitForTimeout(500);
  for (let i = 0; i < 10; i++) { // each ring is clicked on the house itself
    const at = await page.evaluate(() => { const r = [...document.querySelectorAll('#rings i')].filter((e) => !e.hidden).map((e) => e.getBoundingClientRect()).map((b) => [b.x + b.width / 2, b.y + b.height / 2]); return r.find(([x, y]) => document.elementFromPoint(x, y)?.id === 'view'); });
    if (!at) break;
    if (touch) await page.touchscreen.tap(...at); else await page.mouse.click(...at);
    await page.waitForTimeout(450);
  }
  console.log('  clicked on the house:', await page.evaluate(() => [...new Set(window.game.state.plan.charges.map((c) => c.id))].join(' ')));
  await page.evaluate(() => { window.game.state.plan.charges.length = 0; }); await place(['A4', 'B4', 'C4', 'D4', 'E4', 'F4', 'A3', 'F3', 'K2', 'K1']);
  await press('type cut'); await page.waitForTimeout(300); c = await count(); right(c.house === 0 && /10 of 10 rings/i.test(c.text), 'all rings full');
  r = await drop(); right(r.goal, 'all rings filled: won'); await shot(page, '7-won');
  await page.close();
}
{ // Contracts at once
  const page = await fresh(save);
  await go(page, 'board'); await shot(page, '8-board-early');
  await page.waitForFunction(() => document.querySelector('.city.seen'), null, { timeout: 60000 }); await page.waitForTimeout(2500); await shot(page, '9-board');
  await go(page, 'house harbour'); await page.waitForTimeout(2500); await go(page, 'take'); await off(page);
  right(await page.evaluate(() => window.game?.level.id === 'harbour'), 'Contracts at once, then a job');
  await page.close();
}
await browser.close();
console.log(bad ? `${bad} wrong` : 'all ok');
process.exitCode = bad ? 1 : 0;
