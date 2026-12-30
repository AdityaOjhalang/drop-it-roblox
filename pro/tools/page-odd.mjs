// The odd buildings (mushroom, pyramid, giant T) as a player meets them: board, desk, plan, charges, blast, result. Pictures in out/odd.
//   node tools/turn.mjs node tools/page-odd.mjs pc|phone|side page.html [level] [2: the second job, or 1,2,3.5: pictures of the fall at these seconds]
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { LEVELS } from '../src/game/levels.js';
import { ODD } from '../src/game/odd.js';

const [mode = 'pc', file = 'out/train/try.html', only, fourth] = process.argv.slice(2), touch = mode !== 'pc', second = fourth === '2', moments = second ? undefined : fourth;
const [width, height] = { pc: [1600, 900], phone: [390, 796], side: [796, 390] }[mode];
mkdirSync('out/odd', { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
let bad = 0;
const right = (ok, ...a) => { if (!ok) bad++; console.log(ok ? '  ok' : '  WRONG', ...a); };
const stars = Object.fromEntries(LEVELS.flatMap((l) => l.jobs.map((j) => [`${l.id}:${j.id}`, 3])));
for (const { id: lv, jobs } of ODD) {
  const job = jobs[second ? 1 : 0];
  if (only && lv !== only) continue;
  const page = await (await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch })).newPage();
  page.on('console', (m) => { if (m.type() === 'error') right(false, 'console', m.text().slice(0, 300)); });
  page.on('pageerror', (e) => right(false, 'page', e.stack.slice(0, 400)));
  await page.addInitScript((s) => localStorage.setItem('dropit-pro-1', JSON.stringify(s)), { level: lv, job: job.id, plans: {}, protect: {}, stars, trained: true });
  const shot = (name) => page.screenshot({ path: `out/odd/${mode}-${lv}${second ? '-job2' : ''}-${name}.jpg`, type: 'jpeg', quality: 86 });
  await page.goto(pathToFileURL(resolve(file)).href);
  await page.waitForFunction(() => document.querySelector('.city.seen') && !window.menu.busy, null, { timeout: 60000 }); await page.waitForTimeout(1200);
  await page.locator('#menu [data-go="board"]').first().click(); await page.waitForTimeout(3000); if (lv === (only ?? 'mushroom')) await shot('0-board');
  await page.locator(`#menu [data-go="house ${lv}"]`).click(); await page.waitForTimeout(3000); await shot('1-house');
  for (const a of ['#bar [data-go="board"]', '#bar [data-go="start"]']) { await page.locator(a).click(); await page.waitForTimeout(2200); }
  await page.locator('#menu [data-go="play"]').first().click();
  await page.waitForFunction((l) => window.menu.scene === 'off' && !window.menu.busy && window.game?.level.id === l, lv, { timeout: 90000 });
  await page.waitForTimeout(2500); await shot('2-desk');
  const press = (a) => page.evaluate((v) => { const e = document.createElement('button'); e.dataset.act = v; document.querySelector('#tray').append(e); e.click(); e.remove(); }, a);
  await press('step prepare'); await page.waitForTimeout(1500); await shot('3-prepare');
  await press('step charges'); await page.waitForTimeout(1500); await shot('4-charges');
  await page.evaluate((spots) => { spots.forEach((ids, i) => ids.forEach((id) => window.game.state.plan.charges.push({ id, type: 'cut', no: i + 1, base: i * 0.5 }))); }, job.spots);
  await press('type cut'); await page.waitForTimeout(600); await shot('5-full');
  await page.locator('[data-act="firenow"]').click();
  await page.waitForFunction(() => window.game.ui.phase === 'plunger', null, { timeout: 60000 });
  if (touch) await page.evaluate(() => dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }))); else await page.keyboard.down('Space');
  await page.waitForFunction(() => window.game.ui.phase === 'playing', null, { timeout: 30000 }); if (!touch) await page.keyboard.up('Space');
  for (const s of moments?.split(',') ?? [85 / 60]) { await page.waitForFunction((t) => window.game.ui.tick > window.game.ui.run.fireTick + t || window.game.ui.step === 'inspect', s * 60, { timeout: 60000 }); await shot(moments ? `6-fall-${s}` : '6-fall'); }
  await page.waitForFunction(() => window.game.ui.step === 'inspect' && window.game.ui.result, null, { timeout: 120000 }); await page.waitForTimeout(2500); await shot('7-result');
  const r = await page.evaluate(() => ({ stars: window.game.ui.run.result.stars, text: document.querySelector('#tray').innerText.replace(/\s+/g, ' ').slice(0, 260) }));
  right(r.stars >= 2, lv, 'stars', r.stars, '|', r.text);
  await page.close();
}
await browser.close();
console.log(bad ? `${bad} wrong` : 'all ok'); process.exitCode = bad ? 1 : 0;
