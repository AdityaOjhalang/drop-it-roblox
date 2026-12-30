// Every best moment as the player gets it: the stamp of the replay, and the picture to keep. Pictures in out/stamps.
//   node tools/turn.mjs node tools/page-stamps.mjs pc|phone|side page.html robot,glass meteor,ball,ball+foot,mega,moon [save]
import { chromium } from 'playwright-core';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [mode = 'pc', file = 'out/try.html', levels = 'robot', sets = 'meteor', keep] = process.argv.slice(2), touch = mode !== 'pc', out = 'out/stamps';
const [width, height] = { pc: [1600, 900], phone: [390, 796], side: [796, 390] }[mode], T0 = Date.now();
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
let bad = 0;
for (const level of levels.split(',')) {
  const page = await (await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch, acceptDownloads: true })).newPage();
  page.on('console', (m) => { if (m.type() === 'error') { bad++; console.log('ERROR', m.text().slice(0, 400)); } }); page.on('pageerror', (e) => { bad++; console.log('ERROR', e.stack.slice(0, 500)); });
  await page.addInitScript((l) => {
    localStorage.setItem('dropit-pro-1', JSON.stringify({ level: l, job: 'chaos', plans: {}, protect: {}, stars: { 'harbour:footprint': 1 }, trained: true }));
    const raf = window.requestAnimationFrame.bind(window), wait = [];
    window.look = { at: null, armed: false, go() { this.at = null; this.armed = false; for (const f of wait.splice(0)) raf(f); } }; // the page waits at the word until the photo is taken
    window.requestAnimationFrame = (f) => (window.look.at ? wait.push(f) : raf(f));
    let since = 0;
    (function watch() { const L = window.look; if (L.armed && !L.at && document.querySelector('#replay canvas')) { since ||= performance.now(); if (performance.now() - since > 350) { L.at = 'word'; since = 0; } } raf(watch); }());
  }, level);
  await page.goto(`${pathToFileURL(resolve(file)).href}?open=1`);
  await page.waitForFunction(() => window.game?.ui.phase === 'idle' && !document.querySelector('#loading'), null, { timeout: 90000 }); await page.waitForTimeout(800);
  await page.evaluate((l) => { document.body.insertAdjacentHTML('beforeend', `<button id="t" data-act="job ${l} chaos"></button>`); document.querySelector('#t').click(); document.querySelector('#t').remove(); }, level);
  await page.locator('#tray .toys').first().waitFor({ timeout: 20000 });
  for (const set of sets.split(',')) {
    await page.evaluate((kinds) => { // the plan: toys, moon, one (a single bomb); mega and bombs: on every floor
      const g = window.game, b = g.level.building(), all = b.members.filter((m) => m.charges && !['partition', 'stair', 'ramp'].includes(m.kind)), toys = kinds.filter((k) => !['moon', 'mega', 'bombs', 'one'].includes(k));
      const some = kinds.includes('one') ? all.slice(0, 1) : [];
      g.state.plan.charges = some.flatMap((m) => Array.from({ length: m.charges }, () => ({ id: m.id, no: m.storey + 1, type: 'cut' })));
      g.state.plan.chaos = { rocks: toys.map((kind) => ({ kind, storey: b.grid.storeys >> 1 })), moon: kinds.includes('moon') };
    }, set.split('+'));
    const press = (a) => page.evaluate((x) => { document.body.insertAdjacentHTML('beforeend', `<button id="t" data-act="${x}"></button>`); document.querySelector('#t').click(); document.querySelector('#t').remove(); }, a);
    if (/mega|bombs/.test(set)) { await press(`type ${set.includes('mega') ? 'mega' : 'cut'}`); await press('fillall'); }
    await press('firenow');
    await page.waitForFunction(() => window.game.ui.phase === 'plunger', null, { timeout: 120000 });
    await page.evaluate(() => { window.look.armed = true; dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' })); });
    await page.waitForFunction(() => window.game.ui.phase === 'playing', null, { timeout: 60000 });
    await page.evaluate(() => { dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' })); });
    await page.waitForTimeout(500); await page.evaluate(() => { const g = window.game; g.ui.tick = g.ui.run.ticks - 2; g.view.cutTo(g.ui.tick); }); // the fall itself is not the matter here
    await page.waitForFunction(() => window.look.at === 'word', null, { timeout: 120000 });
    const name = `${mode}-${level}-${set}`; await page.screenshot({ path: `${out}/${name}.jpg`, type: 'jpeg', quality: 86 });
    console.log(name, await page.evaluate(() => { const g = window.game, r = g.ui.run; return `tick ${g.view.tick.toFixed(0)} of ${r.ticks}, fire ${r.fireTick}, hits ${r.rocks.map((o) => `${o.kind} ${o.hit}`)} ${window.bestMs ?? ''}`; }), `${((Date.now() - T0) / 1000).toFixed(0)} s`);
    for (const d of process.env.TICKS?.split(',') ?? []) { // the same picture some ticks earlier or later
      const url = await page.evaluate((n) => { const v = window.game.view, c = v.camera, was = v.tick, e = c.matrixWorld.elements; v.cutTo(was + n); const u = v.still({ pos: c.position.toArray(), at: c.position.toArray().map((p, i) => p - e[8 + i]), fov: c.fov }, 960, 540).toDataURL('image/jpeg', 0.85); v.cutTo(was); return u; }, Number(d));
      writeFileSync(`${out}/${name}@${d}.jpg`, Buffer.from(url.split(',')[1], 'base64'));
    }
    await page.evaluate(() => window.look.go());
    await page.waitForFunction(() => window.game.ui.step === 'inspect' && window.game.ui.result?.counted, null, { timeout: 30000 });
    if (keep) { const [got] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), press('picture')]); await got.saveAs(`${out}/${name}-save.png`); }
    await press('back'); await page.waitForFunction(() => window.game.ui.phase === 'idle' && window.game.ui.step === 'charges'); await page.waitForTimeout(300);
  }
  await page.close();
}
await browser.close(); console.log(bad ? `${bad} wrong` : 'all ok'); process.exitCode = bad ? 1 : 0;
