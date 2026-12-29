// Easy, normal and hard: what the desk tells about the charges, and that a job can be won in each. Pictures in out/difficulty.
//   node tools/turn.mjs node tools/page-difficulty.mjs pc|phone|side page.html
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { LEVELS } from '../src/game/levels.js';

const [mode = 'pc', file = 'out/train/try.html'] = process.argv.slice(2), touch = mode !== 'pc';
const [width, height] = { pc: [1600, 900], phone: [390, 796], side: [796, 390] }[mode];
mkdirSync('out/difficulty', { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
let bad = 0;
const right = (ok, ...a) => { if (!ok) bad++; console.log(ok ? '  ok' : '  WRONG', ...a); };
const stars = Object.fromEntries(LEVELS.flatMap((l) => l.jobs.map((j) => [`${l.id}:${j.id}`, 3])));
for (const [lv, id] of [['harbour', 'carpark'], ['glass', 'square'], ['street', 'row']]) {
  const job = LEVELS.find((l) => l.id === lv).jobs.find((j) => j.id === id);
  const page = await (await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch })).newPage();
  page.on('console', (m) => { if (m.type() === 'error') right(false, 'console', m.text().slice(0, 300)); });
  page.on('pageerror', (e) => right(false, 'page', e.stack.slice(0, 400)));
  await page.addInitScript((s) => localStorage.setItem('dropit-pro-1', JSON.stringify(s)), { level: lv, job: id, plans: {}, protect: {}, stars, trained: true });
  await page.goto(pathToFileURL(resolve(file)).href);
  await page.locator('#menu [data-go="play"]').first().click();
  await page.waitForFunction((l) => window.menu.scene === 'off' && !window.menu.busy && window.game?.level.id === l, lv, { timeout: 90000 });
  await page.waitForTimeout(2000);
  const press = (a) => page.evaluate((v) => { const e = document.createElement('button'); e.dataset.act = v; document.querySelector('#tray').append(e); e.click(); e.remove(); }, a);
  await press('step job'); await page.waitForTimeout(500);
  if (lv === 'harbour') await page.screenshot({ path: `out/difficulty/${mode}-job.jpg`, type: 'jpeg', quality: 85 });
  for (const help of ['easy', 'normal', 'hard']) {
    await press('step job'); await page.waitForTimeout(300); await page.locator(`[data-act="help ${help}"]`).click();
    await press('step charges'); await page.waitForTimeout(1200);
    const see = () => page.evaluate(() => ({ rings: [...document.querySelectorAll('#rings i')].filter((i) => !i.hidden).length, tray: document.querySelector('#tray').innerText, floors: [...document.querySelectorAll('#floors small')].map((e) => e.textContent).join(' '), want: document.querySelectorAll('#floors .want').length }));
    const s = await see();
    await page.screenshot({ path: `out/difficulty/${mode}-${lv}-${help}.jpg`, type: 'jpeg', quality: 85 });
    right(help === 'easy' || s.rings === 0, lv, help, 'rings on the house:', s.rings);
    right(help === 'hard' ? !s.floors && !s.want : /0 \/ \d/.test(s.floors) && s.want > 0, lv, help, 'floors:', s.floors || '-');
    right(help === 'easy' ? /yellow ring/.test(s.tray) : help === 'normal' ? /Choose the spots yourself/.test(s.tray) : !/Place \d+/.test(s.tray), lv, help, 'words');
    await page.evaluate((spots) => { const g = window.game, b = new Map(g.building?.members?.map((m) => [m.id, m]) ?? []); spots.forEach((ids, i) => { for (const c of [ids].flat()) for (let k = 0; k < (b.get(c)?.charges ?? (c[0] === 'K' ? 2 : 1)); k++) g.state.plan.charges.push({ id: c, type: 'cut', no: i + 1 }); }); }, job.spots);
    await press('type cut'); await page.waitForTimeout(500);
    const f = await see();
    right(f.want === 0 && (help === 'hard' ? /\d+ charged/.test(f.tray) : /(\d+) of \1 /.test(f.tray)), lv, help, 'all placed:', f.floors, '|', f.tray.match(/\d+ (of \d+ \w+|charged)/)?.[0]);
    await page.screenshot({ path: `out/difficulty/${mode}-${lv}-${help}-full.jpg`, type: 'jpeg', quality: 85 });
    await page.evaluate(() => { window.game.state.plan.charges.length = 0; }); await press('type cut');
  }
  await page.close();
}
await browser.close();
console.log(bad ? `${bad} wrong` : 'all ok');
process.exitCode = bad ? 1 : 0;
