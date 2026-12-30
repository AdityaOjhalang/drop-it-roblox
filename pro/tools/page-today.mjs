// The building of the day as a player meets it: chaos makes today's first, Another one hides it, Today's building brings it back.
// Pictures in out/today.   node tools/turn.mjs bash -c "cd out/team/today/w && node tools/page-today.mjs out/try.html"
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [file = 'out/try.html'] = process.argv.slice(2), out = 'out/today';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--js-flags=--expose-gc', '--enable-precise-memory-info'] });
let bad = 0;
const right = (ok, ...a) => { if (!ok) bad++; console.log(ok ? '  ok' : '  WRONG', ...a); };
try {
  for (const mode of ['pc', 'phone']) {
    const touch = mode !== 'pc', [width, height] = { pc: [1600, 900], phone: [390, 796] }[mode];
    const page = await (await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch })).newPage();
    page.on('console', (m) => { if (m.type() === 'error') right(false, 'console', m.text().slice(0, 300)); });
    page.on('pageerror', (e) => right(false, 'page', e.stack.slice(0, 500)));
    await page.addInitScript(() => { if (!localStorage.getItem('dropit-pro-1')) localStorage.setItem('dropit-pro-1', JSON.stringify({ level: 'harbour', job: 'footprint', plans: {}, protect: {}, stars: { 'harbour:footprint': 1 }, trained: true })); });
    const shot = (name) => page.screenshot({ path: `${out}/${mode}-${name}.jpg`, type: 'jpeg', quality: 86 });
    const url = pathToFileURL(resolve(file)).href, scene = (s) => page.waitForFunction((n) => window.menu?.scene === n && !window.menu.busy, s, { timeout: 90000 });
    const fits = (sel) => page.evaluate((s) => [...document.querySelectorAll(s)].filter((e) => e.getClientRects().length).every((e) => { if (e.scrollWidth > e.clientWidth + 1) return false; const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight && e.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)); }), sel);
    const noOf = () => page.evaluate(() => window.menu.city.houses.random.level.no);
    await page.goto(url);
    await page.waitForFunction(() => document.querySelector('.city.seen') && !window.menu.busy, null, { timeout: 90000 });
    await page.waitForTimeout(900);
    await page.locator('#mainkeys [data-go="chaos"]').click(); await page.waitForTimeout(2600);
    await page.locator('#bar [data-go="another"]').click(); await scene('house'); await page.waitForTimeout(2300);
    const first = await noOf(), text1 = await page.locator('#contract').innerText();
    right(text1.includes('Building of the day'), mode, `the sheet says Building of the day: No. ${first}`, text1.replace(/\s+/g, ' ').slice(0, 200));
    right(!text1.includes(`No. ${first}.`), mode, 'no plain number on today\'s sheet');
    right(await fits('#contract footer button'), mode, 'the buttons of the sheet can be pressed');
    await shot('1-today');
    await page.locator('#contract [data-go="another"]').click(); await scene('house'); await page.waitForTimeout(2300);
    const second = await noOf(), text2 = await page.locator('#contract').innerText();
    right(second !== first, mode, `Another one: No. ${second}, not ${first}`);
    right(await page.locator('#contract [data-go="today"]').count() === 1, mode, 'the button Today\'s building is there');
    right((await page.locator('#contract [data-go="today"]').innerText()).includes("Today's building"), mode, 'the button says Today\'s building');
    right(!text2.includes('Building of the day'), mode, 'not today\'s building any more');
    right(await fits('#contract footer button'), mode, 'all three buttons inside the window, none cut');
    await shot('2-another');
    await page.locator('#contract [data-go="today"]').click(); await scene('house'); await page.waitForTimeout(2300);
    const third = await noOf(), text3 = await page.locator('#contract').innerText();
    right(third === first, mode, `Today's building brings back No. ${first}, got ${third}`);
    right(text3.includes('Building of the day'), mode, 'the sheet says Building of the day again');
    right(await fits('#contract footer button'), mode, 'the buttons of the sheet can be pressed');
    await shot('3-today-again');
    await page.close();
  }
} finally {
  await browser.close();
}
console.log(bad ? `${bad} wrong` : 'all ok'); process.exitCode = bad ? 1 : 0;
