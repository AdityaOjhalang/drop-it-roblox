// The best moment as a player meets it: chaos (replay, word, skip, picture) and a contract (picture). Pictures in out/moment-page.
//   node tools/turn.mjs node tools/page-moment.mjs pc|phone page.html [harbour:meteor glass:mega ...]
import { chromium } from 'playwright-core';
import { mkdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [mode = 'pc', file = 'out/try.html', ...only] = process.argv.slice(2), touch = mode !== 'pc', out = 'out/moment-page';
const [width, height] = { pc: [1600, 900], phone: [390, 844] }[mode];
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
let bad = 0;
const right = (ok, ...a) => { if (!ok) bad++; console.log(ok ? '  ok' : '  WRONG', ...a); };
const WAYS = { mega: ['type mega', 'fillall'], bombs: ['fillall'], meteor: ['rock meteor'], ball: ['rock ball'], one: [] };
const open = async (extra = {}) => {
  const page = await (await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch, acceptDownloads: true, ...extra })).newPage();
  page.on('console', (m) => { if (m.type() === 'error') right(false, 'console', m.text().slice(0, 300)); });
  page.on('pageerror', (e) => right(false, 'page', e.stack.slice(0, 500)));
  page.on('request', (r) => { if (/^https?:/.test(r.url())) right(false, 'network', r.url()); });
  await page.addInitScript(() => { if (!localStorage.getItem('dropit-pro-1')) localStorage.setItem('dropit-pro-1', JSON.stringify({ level: 'harbour', job: 'footprint', plans: {}, protect: {}, stars: { 'harbour:footprint': 1 }, trained: true })); });
  // the page writes down every picture of a replay, and waits in the middle of it and at the word until the test has its photo: a busy machine is slow
  await page.addInitScript(() => {
    const raf = window.requestAnimationFrame.bind(window), wait = [];
    window.look = { at: null, stops: [], ticks: [], go() { this.at = null; for (const f of wait.splice(0)) raf(f); } };
    window.requestAnimationFrame = (f) => (window.look.at ? wait.push(f) : raf(f));
    let t0 = 0, word = 0;
    (function watch() {
      const r = document.querySelector('#replay'), L = window.look, now = performance.now();
      if (!r) { if (t0) { const b = document.querySelector('#tray [data-act="back"]')?.getBoundingClientRect(); L.under = !!b && !!document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)?.closest('[data-act]'); } t0 = word = 0; }
      else if (!L.at) {
        if (!t0) { t0 = now; L.ticks = []; }
        if (window.game) L.ticks.push(window.game.view.tick);
        if (!word && r.querySelector('canvas')) word = now;
        if (word ? now - word > 350 && L.stops.includes('word') : now - t0 > 1100 && L.stops.includes('mid')) { L.at = word ? 'word' : 'mid'; L.stops = L.stops.filter((s) => s !== L.at); }
      }
      raf(watch);
    }());
  });
  await page.goto(`${pathToFileURL(resolve(file)).href}?open=1`);
  await page.waitForFunction(() => window.game?.ui.phase === 'idle' && !document.querySelector('#loading'), null, { timeout: 90000 }); await page.waitForTimeout(800);
  return page;
};
const press = (page, a) => page.locator(`#tray [data-act="${a}"]`).first().click();
/** from the desk to the falling house */
const fire = async (page) => {
  await press(page, 'firenow');
  await page.waitForFunction(() => window.game.ui.phase === 'plunger', null, { timeout: 90000 });
  if (touch) await page.evaluate(() => dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }))); else await page.keyboard.down('Space');
  await page.waitForFunction(() => window.game.ui.phase === 'playing', null, { timeout: 30000 });
  if (touch) await page.evaluate(() => dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' }))); else await page.keyboard.up('Space');
};
const replaying = (page) => page.locator('#replay').waitFor({ state: 'attached', timeout: 150000 });
const sheet = (page, ms) => page.waitForFunction(() => window.game.ui.step === 'inspect' && window.game.ui.result && !document.querySelector('#replay') && document.querySelector('#tray [data-act="picture"]'), null, { timeout: ms });
/** the button downloads a real PNG, and the view behind it stays what it was */
const picture = async (page, name) => {
  const state = () => page.evaluate(() => { const g = window.game; return JSON.stringify([Math.round(g.view.tick), g.ui.step, g.view.camera.position.toArray().map((v) => +v.toFixed(1)), document.querySelector('#view').width]); });
  await page.locator('#tray [data-act="picture"]').scrollIntoViewIfNeeded();
  const before = await state(), [got] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), page.locator('#tray [data-act="picture"]').click()]);
  const path = `${out}/${mode}-${name}.png`; await got.saveAs(path);
  const b = readFileSync(path), w = b.readUInt32BE(16), h = b.readUInt32BE(20);
  const decoded = await page.evaluate(async (d) => { const i = new Image(); i.src = `data:image/png;base64,${d}`; await i.decode(); return [i.naturalWidth, i.naturalHeight]; }, b.toString('base64'));
  right(b.toString('latin1', 1, 4) === 'PNG' && w >= 1280 && h > 700 && decoded[0] === w && decoded[1] === h, name, got.suggestedFilename(), `${w}x${h}`, `${(b.length / 1024).toFixed(0)} KB`);
  await page.waitForTimeout(500); const after = await state(); right(before === after, name, 'the view stays as it was', before === after ? '' : `${before} ${after}`);
};
const chaos = async (page, level) => {
  await page.evaluate((l) => { window.game.state.setJob(l, 'chaos'); }, level);
  await page.reload();
  await page.waitForFunction((l) => window.game?.level.id === l && window.game.ui.phase === 'idle' && !document.querySelector('#loading'), level, { timeout: 90000 });
  await page.waitForTimeout(1500);
  if (!await page.locator('#tray .toys').count()) await page.evaluate((l) => { document.body.insertAdjacentHTML('beforeend', `<button id="t" data-act="job ${l} chaos"></button>`); document.querySelector('#t').click(); document.querySelector('#t').remove(); }, level);
  await page.locator('#tray .toys').first().waitFor({ timeout: 20000 });
};
for (const [n, way] of (only.length ? only : ['harbour:meteor', 'harbour:one', 'glass:mega']).entries()) {
  const [level, how] = way.split(':'), name = `${level}-${how}`, page = await open(), shot = (s) => page.screenshot({ path: `${out}/${mode}-${name}-${s}.jpg`, type: 'jpeg', quality: 86 });
  await chaos(page, level);
  for (const a of WAYS[how]) { await press(page, a); await page.waitForTimeout(300); }
  if (how === 'one') { await page.mouse.click(width * (touch ? 0.5 : 0.55), height * (touch ? 0.3 : 0.42)); await page.waitForTimeout(500); console.log('  bombs', await page.evaluate(() => JSON.stringify(window.game.state.plan.charges))); } // it stands
  await page.evaluate(() => { window.look.stops = ['mid', 'word']; });
  await fire(page);
  if (how === 'one') { await page.waitForFunction(() => window.game.view.tick >= 35 && ((window.look.at = 'fall'), true), null, { polling: 5 }); await shot('0-fall'); await page.evaluate(() => window.look.go()); }
  await replaying(page);
  right(await page.evaluate(() => window.game.ui.step === 'fire' && document.querySelector('#replay').getBoundingClientRect().width === innerWidth), name, 'the replay plays before the sheet');
  for (const [stop, n] of [['mid', '1-replay'], ['word', '2-word']]) { await page.waitForFunction((s) => window.look.at === s, stop, { timeout: 30000 }); await shot(n); await page.evaluate(() => window.look.go()); }
  await sheet(page, 20000); right(await page.evaluate(() => window.look.under === false), name, 'a press that comes too late hits nothing');
  const T = await page.evaluate(() => window.look.ticks); right(T.length > 20 && T.at(-1) - T[0] > 20 && T.at(-1) - T[0] <= 81 && T.every((t, i) => !i || t >= T[i - 1]), name, `slowly forward from ${T[0].toFixed(0)} to ${T.at(-1).toFixed(0)}, then the sheet`);
  await page.waitForTimeout(2300); await shot('3-sheet');
  await picture(page, name); await shot('4-after');
  if (n === 0) for (const skip of touch ? ['tap', 'tap'] : ['click', 'Space', 'click', 'Space']) { // again, and skipped
    await press(page, 'back'); await page.waitForTimeout(900); await page.evaluate(() => { window.look.stops = ['mid']; }); await fire(page); await page.waitForFunction(() => window.look.at === 'mid', null, { timeout: 150000 });
    if (skip === 'tap') await page.touchscreen.tap(width / 2, height * 0.8); else if (skip === 'click') await page.mouse.click(250, 760); else await page.keyboard.press('Space');
    await page.evaluate(() => window.look.go());
    await sheet(page, 5000).catch(async () => right(false, skip, await page.evaluate(() => JSON.stringify([window.game.ui.step, window.game.ui.phase, !!document.querySelector('#replay')])))); const end = await page.evaluate(() => window.look.ticks.at(-1)); right(end < T.at(-1) - 2, name, `${skip} skips it, at ${end.toFixed(0)} of ${T.at(-1).toFixed(0)}`);
    await page.waitForTimeout(400); right(await page.evaluate(() => window.game.ui.step === 'inspect' && window.game.view.tick === window.game.ui.run.ticks && !window.game.ui.playing), name, 'and presses nothing behind it');
  }
  await page.close();
}
if (!only.length) {
  { // less motion: no replay, the picture is there all the same
    const page = await open({ reducedMotion: 'reduce' }); await chaos(page, 'harbour'); await press(page, 'rock ball'); await fire(page);
    await page.evaluate(() => { window.seen = 0; new MutationObserver(() => { if (document.querySelector('#replay')) window.seen++; }).observe(document.body, { childList: true }); });
    await sheet(page, 150000); right(await page.evaluate(() => window.seen === 0), 'less motion: no replay'); await picture(page, 'calm'); await page.close();
  }
  const page = await open(); // a contract: the film, then the sheet with one new button
  await page.evaluate(() => { const g = window.game; g.state.plan.charges = g.state.job.spots.flatMap((ids, i) => [ids].flat().flatMap((id) => Array(g.level.building().members.find((m) => m.id === id).charges).fill({ id, type: 'cut', no: i + 1, base: +(i * 0.3).toFixed(1) }))); g.state.save(); });
  await page.reload(); await page.waitForFunction(() => window.game?.ui.phase === 'idle' && !document.querySelector('#loading'), null, { timeout: 90000 }); await page.waitForTimeout(1000);
  await page.evaluate(() => { document.body.insertAdjacentHTML('beforeend', '<button id="t" data-act="firenow"></button>'); document.querySelector('#t').click(); document.querySelector('#t').remove(); });
  await page.waitForFunction(() => window.game.ui.phase === 'plunger', null, { timeout: 90000 }); await page.evaluate(() => dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' })));
  await sheet(page, 150000); await page.waitForTimeout(4500); await page.screenshot({ path: `${out}/${mode}-contract-sheet.jpg`, type: 'jpeg', quality: 86 });
  right(await page.locator('[data-act="picture"]').count() === 1, 'contract: one button', await page.evaluate(() => `stars ${window.game.ui.result.stars}`));
  await picture(page, 'contract'); await page.screenshot({ path: `${out}/${mode}-contract-after.jpg`, type: 'jpeg', quality: 86 }); await page.close();
}
await browser.close();
console.log(bad ? `${bad} wrong` : 'all ok'); process.exitCode = bad ? 1 : 0;
