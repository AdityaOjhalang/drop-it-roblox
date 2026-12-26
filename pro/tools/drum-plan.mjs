// The desk of the Drum on its own test page (tools/drum-plan-page.js), used with the mouse and with a finger, pc and phone.
//   node tools/turn.mjs --free 5 node tools/drum-plan.mjs       -> out/drum/plan.html and out/drum/plan-*.png; fails when a tap or a stroke does not do what it should
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { chromium } from 'playwright-core';

process.chdir(fileURLToPath(new URL('..', import.meta.url)));
const { outputFiles } = await build({ entryPoints: ['tools/drum-plan-page.js'], bundle: true, format: 'esm', target: 'es2022', write: false, logLevel: 'warning' });
const style = readFileSync('index.html', 'utf8').match(/<style>[\s\S]*?<\/style>/)[0].replace(/url\((assets\/fonts\/[\w-]+\.(woff2|ttf))\)/g, (_, file, kind) => `url(data:font/${kind};base64,${readFileSync(file).toString('base64')})`);
mkdirSync('out/drum', { recursive: true });
writeFileSync('out/drum/plan.html', `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Drum, the desk</title>${style}<body style="--drawer:86vh"><div id="desk"><div id="clip"><div class="paper"><div id="steps"></div></div></div><div id="tray" class="paper plan"></div></div><script type="module">${outputFiles[0].text.replaceAll('</script', '<\\/script')}</script>`);
const browser = await chromium.launch({ channel: 'chrome' }), errors = [];
try {
  for (const [name, options] of [['pc', { viewport: { width: 1440, height: 900 } }], ['smallpc', { viewport: { width: 1280, height: 720 } }], ['phone', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }]]) for (const goal of ['down', 'vault']) {
    const context = await browser.newContext(options), page = await context.newPage(), touch = !!options.hasTouch;
    page.on('pageerror', (e) => errors.push(e.stack)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto(`${pathToFileURL('out/drum/plan.html').href}?goal=${goal}`); await page.waitForFunction(() => window.__drum?.ready);
    const press = async (q) => (touch ? page.tap(q) : page.click(q)), shot = (what) => page.screenshot({ path: `out/drum/plan-${name}-${goal}-${what}.png` });
    const state = (s) => page.getAttribute(`[data-act="turn ${s}"]`, 'aria-label'), words = () => page.textContent('.info');
    const cdp = touch ? await context.newCDPSession(page) : null;
    /** a stroke in metres of the ring plan as drawn: [x, y] as shares of its height from the middle */
    const stroke = async (list, what) => {
      await page.locator('#plan').scrollIntoViewIfNeeded();
      const b = await page.locator('#plan').boundingBox(), at = ([x, y]) => ({ x: b.x + b.width / 2 + x * b.height, y: b.y + b.height / 2 + y * b.height });
      if (touch) await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at(list[0])] }); else { await page.mouse.move(at(list[0]).x, at(list[0]).y); await page.mouse.down(); }
      for (const p of list.slice(1)) if (touch) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [at(p)] }); else await page.mouse.move(at(p).x, at(p).y);
      if (what) await shot(what);
      if (touch) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); else await page.mouse.up();
      return page.evaluate(() => ({ said: window.__drum.said, at: Object.fromEntries(window.__drum.plan.charges.map((c) => [c.id, c.base])) }));
    };
    const line = (a, b, n = 14) => Array.from({ length: n + 1 }, (_, i) => [a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n]), arc = (r, from, to, n = 40) => Array.from({ length: n + 1 }, (_, i) => { const a = (from + (to - from) * i / n) * Math.PI / 180; return [r * Math.cos(a), r * Math.sin(a)]; });
    await shot('desk');
    if (goal === 'down') {
      assert.match(await words(), /Turns 1 \+ 2, 4 \+ 5 and 7 \+ 8 are whole/);
      for (const s of [5, 7]) { await press(`[data-act="turn ${s}"]`); assert.match(await state(s), /cut by hand/); }
      await press('[data-act="turn 1"]'); assert.match(await words(), /falls before you fire/); await shot('early');
      await press('[data-act="step charges"]'); await press('[data-act="turn 1"]'); assert.match(await state(1), /cut by charge/);
      assert.match(await words(), /No two whole turns in a row/); await shot('cut');
      await press('[data-act="turn 1"]'); assert.match(await state(1), /whole/); await press('[data-act="turn 1"]');
      const out = await stroke(line([0, 0], [0.31, -0.2]), 'stroke');
      assert.equal(out.said, 'Inner ring first, then the outer ring'); assert.equal(out.at['R1-0'], 0); assert.ok(out.at['C2-0'] > out.at['C1-0'] + 0.4);
    } else {
      await press('[data-act="step charges"]');
      const round = await stroke(arc(0.36, 0, 330)); assert.match(round.said, /Round from the east, outer ring ahead/); assert.ok(round.at['H2-0'] > round.at['B2-0'] + 1);
      const across = await stroke(line([0.45, 0], [-0.45, 0.02]), 'stroke'); assert.equal(across.said, 'From the east to the west'); assert.ok(across.at['E2-0'] > across.at['A2-0'] + 1);
    }
    await shot('done');
    const cut = await page.evaluate(() => [...document.querySelectorAll('#tray .info, #tray .turns, #tray h2, #tray .note')].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.className)); assert.deepEqual(cut, []);
    console.log(name, goal, 'ok'); await context.close();
  }
} finally { await browser.close(); }
assert.deepEqual(errors, []);
