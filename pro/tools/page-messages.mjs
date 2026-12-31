// Four messages of the result sheet: "Show-off.", "Wrap and fire again", the street line, the wish sentence. Pictures in out/messages.
//   node tools/turn.mjs node tools/page-messages.mjs pc|phone|side page.html
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { LEVELS } from '../src/game/levels.js';
import { numbered } from '../src/game/order.js';

const [mode = 'pc', file = 'out/train/try.html'] = process.argv.slice(2), touch = mode !== 'pc';
const [width, height] = { pc: [1600, 900], phone: [390, 796], side: [796, 390] }[mode];
mkdirSync('out/messages', { recursive: true });
const level = LEVELS[0], b = level.building(); // Harbour House
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
let bad = 0;
const right = (ok, ...a) => { if (!ok) bad++; console.log(ok ? '  ok' : '  WRONG', ...a); };

async function desk(id, skip, extra, wrap) {
  const job = level.jobs.find((j) => j.id === id), ids = [...job.spots.flat().filter((c) => !skip.includes(c)), ...extra];
  const charges = numbered(b, ids.flatMap((c, i) => Array.from({ length: b.members[b.index.get(c)].charges }, () => ({ id: c, type: 'cut', no: i + 1, base: 0 }))), job.pace ?? { gap: 0.3, most: 1.5 });
  const page = await (await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch })).newPage();
  page.on('console', (m) => { if (m.type() === 'error') right(false, 'console', m.text().slice(0, 300)); });
  page.on('pageerror', (e) => right(false, 'page', e.stack.slice(0, 400)));
  await page.addInitScript((s) => { if (!localStorage.getItem('dropit-pro-1')) localStorage.setItem('dropit-pro-1', JSON.stringify(s)); }, { level: 'harbour', job: id, plans: {}, protect: {}, stars: { 'harbour:footprint': 1 }, trained: true });
  await page.goto(pathToFileURL(resolve(file)).href);
  await page.waitForFunction(() => document.querySelector('.city.seen') && !window.menu.busy, null, { timeout: 60000 }); await page.waitForTimeout(1200);
  await page.locator('#menu [data-go="play"]').first().click();
  await page.waitForFunction((j) => window.menu.scene === 'off' && !window.menu.busy && window.game?.level.id === 'harbour' && window.game.state.job.id === j, id, { timeout: 90000 }); await page.waitForTimeout(2000);
  const press = (a) => page.evaluate((v) => { const e = document.createElement('button'); e.dataset.act = v; document.querySelector('#tray').append(e); e.click(); e.remove(); }, a);
  await press('step charges'); await page.waitForTimeout(800);
  await page.evaluate(([c, w]) => { window.game.state.plan.charges.push(...c); window.game.state.protect.wrap = w; }, [charges, wrap]);
  await press('type cut'); await page.waitForTimeout(400);
  const fall = async (name) => { // from the siren to the open details
    await page.waitForFunction(() => window.game.ui.phase === 'plunger', null, { timeout: 60000 });
    if (touch) await page.evaluate(() => dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }))); else await page.keyboard.down('Space');
    await page.waitForFunction(() => window.game.ui.phase !== 'plunger', null, { timeout: 60000 }); if (!touch) await page.keyboard.up('Space');
    await page.waitForFunction(() => window.game.ui.step === 'inspect' && window.game.ui.result, null, { timeout: 120000 }); await page.waitForTimeout(2500);
    await page.screenshot({ path: `out/messages/${mode}-${name}.jpg`, type: 'jpeg', quality: 86 });
    await press('why'); await page.waitForTimeout(300);
    return page.evaluate(() => {
      const rows = [...document.querySelectorAll('#tray .starlist li')].map((li) => [li.className, li.querySelector('span').textContent]);
      return { stars: window.game.ui.result.stars, saved: window.game.state.stars(window.game.state.key), text: document.querySelector('#tray').textContent.replace(/\s+/g, ' '), street: rows[1], wish: rows[2], wrap: document.querySelector('#tray [data-act="wrapagain"]')?.textContent ?? '' };
    });
  };
  return { page, press, fall };
}
{ // 6 of 8 charges, not wrapped: goal and wish, one window
  const { page, press, fall } = await desk('footprint', ['D1-0', 'D4-0'], [], false);
  await page.locator('[data-act="firenow"]').click();
  const r = await fall('1-showoff');
  right(r.stars === 2, 'stars', r.stars);
  right(r.text.includes('Only 6 charges. Show-off.'), 'show-off');
  right(r.street?.[0] === 'miss' && /window.* broken/.test(r.street[1]), 'street line:', r.street?.[1]);
  right(/^Wrap and fire again · \d/.test(r.wrap), 'button:', r.wrap);
  await press('wrapagain');
  const w = await fall('2-wrapped');
  right(w.stars === 3 && w.saved === 3, 'wrapped: stars', w.stars, 'saved', w.saved);
  right(!w.wrap && w.street?.[0] === 'ok', 'wrapped: no button,', w.street?.[1]);
  await page.close();
}
{ // 13 charges, the client wants 12
  const { page, fall } = await desk('carpark', [], ['A2-0'], true);
  await page.locator('[data-act="firenow"]').click();
  const r = await fall('3-wish');
  right(r.stars === 2 && r.street?.[0] === 'ok', 'stars', r.stars);
  right(r.wish?.[0] === 'miss' && r.text.includes('You used 13 charges, the client wants 12.'), 'wish sentence:', r.wish?.[1]);
  right(!r.text.includes('Show-off.'), 'no show-off');
  await page.close();
}
await browser.close();
console.log(bad ? `${bad} wrong` : 'all ok'); process.exitCode = bad ? 1 : 0;
