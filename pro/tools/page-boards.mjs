// boards and house views only
import { chromium } from 'playwright-core'; import { resolve } from 'node:path'; import { pathToFileURL } from 'node:url';
import { LEVELS } from '../src/game/levels.js'; import { ODD } from '../src/game/odd.js';
const [modes = 'pc,phone,side', houses = ''] = process.argv.slice(2);
const stars = Object.fromEntries(LEVELS.flatMap((l) => l.jobs.map((j) => [`${l.id}:${j.id}`, 3])));
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
for (const mode of modes.split(',')) { const touch = mode !== 'pc', [width, height] = { pc: [1600, 900], phone: [390, 796], side: [796, 390] }[mode];
  const page = await (await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch })).newPage();
  page.on('pageerror', (e) => console.log('ERR', e.stack.slice(0, 300))); page.on('console', (m) => m.type() === 'error' && console.log('ERR', m.text()));
  await page.addInitScript((s) => localStorage.setItem('dropit-pro-1', JSON.stringify(s)), { level: 'mushroom', job: 'footprint', plans: {}, protect: {}, stars, trained: true });
  await page.goto(pathToFileURL(resolve(process.argv[4] ?? 'out/try.html')).href);
  await page.waitForFunction(() => document.querySelector('.city.seen') && !window.menu.busy, null, { timeout: 60000 }); await page.waitForTimeout(1200);
  await page.screenshot({ path: `out/odd/b-${mode}-start.jpg`, type: 'jpeg', quality: 86 });
  await page.locator('#menu [data-go="board"]').first().click(); await page.waitForTimeout(3000);
  if (!(await page.locator('.tag[data-house="mushroom"]').count())) { await page.locator('#bar [data-go="quarter odd"]').click(); await page.waitForTimeout(3000); }
  await page.screenshot({ path: `out/odd/b-${mode}-odd.jpg`, type: 'jpeg', quality: 88 });
  // every tag on the screen, on top of everything, and every house to be hit by a click somewhere
  console.log(mode, JSON.stringify(await page.evaluate((ids) => { const c = window.menu.city, seen = {}; for (let x = 4; x < innerWidth; x += 6) for (let y = 4; y < innerHeight; y += 6) { const e = document.elementFromPoint(x, y); if (e?.closest('#bar,.tag')) continue; const id = c.pick(x, y); if (id) seen[id] = (seen[id] ?? 0) + 1; }
    return ids.map((id) => { const t = document.querySelector(`.tag[data-house="${id}"]`), r = t.getBoundingClientRect(), top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest('.tag') === t; const bar = [...document.querySelectorAll('#bar .btn,#bar .paper')].some((e) => { const q = e.getBoundingClientRect(); return r.x < q.right && r.right > q.x && r.y < q.bottom && r.bottom > q.y; }); return `${id} ${top && !bar && r.x >= 0 && r.right <= innerWidth && r.y >= 0 && r.bottom <= innerHeight ? 'ok' : 'WRONG'} ${(seen[id] ?? 0) * 36}`; }); }, ODD.map((l) => l.id))));
  for (const h of houses ? houses.split(',') : []) { await page.locator(`#menu [data-go="house ${h}"]`).click(); await page.waitForTimeout(3000); await page.screenshot({ path: `out/odd/h-${mode}-${h}.jpg`, type: 'jpeg', quality: 86 }); await page.locator('#bar [data-go="board"]').click(); await page.waitForTimeout(2200); }
  await page.close(); }
await browser.close();
