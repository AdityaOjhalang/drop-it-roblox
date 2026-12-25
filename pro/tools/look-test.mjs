// Works the built page like a player: buttons, mouse, keys, touch, pick, marks, a run. Fails on any page error.
//   node tools/turn.mjs node tools/look-test.mjs
import assert from 'node:assert/strict';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';

process.chdir(fileURLToPath(new URL('..', import.meta.url)));
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const errors = [];
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  page.on('pageerror', (e) => errors.push(e.stack));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(pathToFileURL('release/look.html').href);
  await page.waitForFunction(() => window.__look, null, { timeout: 90000 });
  const wait = (ms = 700) => page.waitForTimeout(ms);
  const at = () => page.evaluate(() => window.__look.view.camera.position.toArray());
  const moved = async (act, what) => { const a = await at(); await act(); await wait(300); assert.notDeepEqual(await at(), a, what); };

  await moved(async () => { await page.mouse.move(800, 300); await page.mouse.down(); await page.mouse.move(950, 330, { steps: 4 }); await page.mouse.up(); }, 'drag turns');
  await moved(() => page.mouse.wheel(0, 300), 'wheel zooms');
  await moved(async () => { await page.keyboard.down('KeyW'); await wait(300); await page.keyboard.up('KeyW'); }, 'W flies');
  await page.click('[data-a=home]'); await wait(1300);

  // the column nearest to the middle of the front row can be picked and marked
  const found = await page.evaluate(() => {
    const v = window.__look.view;
    v.setCut(0); for (let i = 0; i < 90; i++) v.render(1 / 30);
    v.setCamera([-3, 3, 24], [-3, 1, 6]); v.render();
    const box = v.renderer.domElement.getBoundingClientRect();
    const p = v.camera.position.clone().set(-3, 0.8, 6.3 + 0.26).project(v.camera);
    return v.pick((p.x + 1) / 2 * box.width, (1 - p.y) / 2 * box.height);
  });
  assert.equal(found, 'C4-0', 'pick');
  await page.evaluate(() => {
    const v = window.__look.view;
    for (const state of ['hover', 'chosen', 'charged', 'weakened', 'wrapped', 'removed', null]) { v.mark('C4-0', state, { delay: 0.5 }); v.render(); }
    v.mark('P1-0', 'removed'); v.mark('WA-0', 'weakened'); v.mark('S-0', 'removed'); v.render(); v.mark('P1-0', null); v.mark('S-0', null);
    v.setCut(null); v.setXray(true); v.setUse(window.__look.usePercent()); v.render(); v.setXray(false); v.setUse(null); v.photo(true); v.render(); v.photo(false);
    for (let f = 0; f < 6; f++) v.inside(f, 0.01), v.render(0.1);
    v.jump('home', 0.01); v.jump({ column: 'B2-0' }, 0.01); v.jump({ floor: 3 }, 0.01); v.render(0.1); v.jump('home', 0.01);
    for (const q of ['phone', 'middle', 'pc']) v.setQuality(q), v.render();
  });

  await page.click('[data-a=slow]'); await page.click('[data-a=slow]');
  await page.click('[data-a=fire]');
  await page.waitForFunction(() => window.__look.view.tick > 200, null, { timeout: 60000 });
  console.log('running', await page.evaluate(() => window.__look.view.stats));
  // back in time, to the end, and away again
  await page.evaluate(() => { const v = window.__look.view; v.play(false); v.setPose(100); v.render(); v.setPose(1e9); v.render(); v.setRun(null); v.render(); });
  await page.screenshot({ path: 'out/look/rebuilt.png' });

  const phone = await browser.newPage({ viewport: { width: 390, height: 796 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  phone.on('pageerror', (e) => errors.push(e.stack));
  await phone.goto(pathToFileURL('release/look.html').href);
  await phone.waitForFunction(() => window.__look, null, { timeout: 90000 });
  const cdp = await phone.context().newCDPSession(phone);
  const touch = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
  const where = () => phone.evaluate(() => window.__look.view.camera.position.length());
  const before = await where();
  await touch('touchStart', [[150, 350], [250, 450]]); await touch('touchMove', [[100, 300], [300, 500]]); await touch('touchEnd', []);
  await phone.waitForTimeout(300);
  assert.ok((await where()) < before, 'two fingers zoom');
  await phone.screenshot({ path: 'out/look/phone-page.png' });
  console.log('phone level', await phone.evaluate(() => window.__look.view.stats.level));
  assert.deepEqual(errors, []);
  console.log('ok');
} finally {
  await browser.close();
  if (errors.length) console.log(errors.slice(0, 5).join('\n'));
}
