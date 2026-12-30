// The running damage and the dares of the chaos mode, as a player sees them. Pictures in out/dares-page.
//   node tools/turn.mjs node tools/page-dares.mjs pc|phone|side page.html level[,level] [calm]
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [mode, file, levels, calm] = process.argv.slice(2), touch = mode !== 'pc', [width, height] = { pc: [1600, 900], phone: [390, 796], side: [796, 390] }[mode], out = 'out/dares-page';
mkdirSync(out, { recursive: true });
// a plan that does the dare (test/dares.test.js), and one that does not
const M = (...ids) => ({ charges: ids.map((id) => ({ id, type: 'mega', no: 1, base: 0 })), rocks: [] }), T = (...kinds) => ({ charges: [], rocks: kinds.map((kind) => ({ kind, storey: 6 })) });
const PLANS = { dino: [T('meteor', 'foot'), M('H2-9')], harbour: [T('foot', 'ball'), M('F2-0')], robot: [T('foot'), M('D2-10')], glass: [T('foot'), M('A2-0', 'K1-0', 'D2-0')], pencil: [T('meteor'), M('A2-8')], mushroom: [T('foot'), T('tornado')] };
let bad = 0;
const right = (ok, ...a) => { if (!ok) bad++; console.log(ok ? '  ok' : '  WRONG', ...a); };
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
for (const lv of levels.split(',')) {
  const page = await (await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch, reducedMotion: calm ? 'reduce' : 'no-preference' })).newPage(), tag = `${mode}-${lv}${calm ? '-calm' : ''}`;
  page.on('console', (m) => { if (m.type() === 'error') right(false, m.text().slice(0, 400)); }); page.on('pageerror', (e) => right(false, e.stack.slice(0, 500)));
  await page.addInitScript((l) => { localStorage.getItem('dropit-pro-1') || localStorage.setItem('dropit-pro-1', JSON.stringify({ level: l, job: 'chaos', plans: {}, protect: {}, stars: { 'harbour:footprint': 1 }, trained: true })); }, lv);
  const shot = (name) => page.screenshot({ path: `${out}/${tag}-${name}.jpg`, type: 'jpeg', quality: 88 }), press = (a) => page.locator(`#tray [data-act="${a}"]`).click();
  await page.goto(pathToFileURL(resolve(file)).href);
  await page.waitForFunction(() => document.querySelector('.city.seen') && !window.menu.busy, null, { timeout: 90000 }); await page.waitForTimeout(700);
  await page.locator('#play').click();
  await page.waitForFunction(() => window.menu.scene === 'off' && !window.menu.busy && window.game, null, { timeout: 90000 }); await page.waitForTimeout(2200);
  for (const [k, plan] of PLANS[lv].entries()) {
    await page.evaluate((p) => { const s = window.game.state.plan; s.charges = p.charges; s.chaos = { rocks: p.rocks, moon: false }; }, plan);
    await press('type mega'); await page.waitForTimeout(500); await shot(`${k}-desk`);
    await press('firenow');
    await page.waitForFunction(() => window.game.ui.phase === 'plunger', null, { timeout: 90000 }); await page.waitForTimeout(400);
    // every picture: what the number says and whether it lies on the house
    await page.evaluate(() => {
      const seen = window.seen = [], b = window.game.level.building(), g = b.grid, el = document.querySelector('#tally');
      (function look() {
        const ui = window.game.ui, r = el.getBoundingClientRect();
        if (ui.phase === 'playing') seen.push({ tick: ui.tick, end: ui.run.ticks, n: el.hidden ? null : Number(el.querySelector('b').textContent.replace(/\D/g, '')), color: el.querySelector('b').style.color, name: el.querySelector('small').textContent, replay: !!document.querySelector('#replay'),
          over: !el.hidden && ui.tick < ui.run.fireTick + 60 && [g.x[0], g.x.at(-1)].some((x) => [g.z[0], g.z.at(-1)].some((z) => { const p = window.game.toScreen([x, g.levels.at(-1), z]); return p && p[1] < r.bottom && p[0] > r.left - 5 && p[0] < r.right + 5; })) });
        if (ui.phase !== 'done') requestAnimationFrame(look);
      }());
    });
    if (touch) await page.evaluate(() => dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }))); else await page.keyboard.down('Space');
    await page.waitForFunction(() => window.game.ui.phase === 'playing', null, { timeout: 30000 }); if (!touch) await page.keyboard.up('Space');
    for (const t of [70, 130, 200, 330]) { await page.waitForFunction((n) => window.game.ui.tick > window.game.ui.run.fireTick + n || window.game.ui.step === 'inspect' || document.querySelector('#replay'), t, { timeout: 90000 }); await shot(`${k}-fall-${t}`); }
    if (!calm) { await page.waitForSelector('#replay', { timeout: 90000 }); await page.waitForTimeout(700); await shot(`${k}-replay`); }
    await page.waitForFunction(() => window.game.ui.step === 'inspect' && window.game.ui.result, null, { timeout: 150000 }); await page.waitForTimeout(2300); await shot(`${k}-sheet`);
    const o = await page.evaluate(() => ({ seen: window.seen, total: window.game.ui.result.total, dare: window.game.ui.result.dare, kept: window.game.state.dared(window.game.level.id), text: document.querySelector('#dare').innerText, cost: Number(document.querySelector('#cost').innerText.replace(/\D/g, '')), scroll: document.querySelector('#tray').scrollWidth <= document.querySelector('#tray').clientWidth }));
    const live = o.seen.filter((s) => !s.replay && s.n !== null);
    right(live.every((s, i) => !i || s.n >= live[i - 1].n), lv, 'the number only grows,', live.length, 'pictures,', [...new Set(live.map((s) => s.name))].join(' > '));
    right(live.at(-1).n === o.total && o.cost === o.total, lv, `it ends at the total: ${live.at(-1).n}, sheet ${o.cost}`);
    right(o.seen.filter((s) => s.replay).every((s) => s.n === null) && (calm || o.seen.some((s) => s.replay)), lv, 'hidden in the replay');
    right(!o.seen.some((s) => s.over), lv, 'it does not lie on the roof');
    right(k ? o.dare === '' && o.kept : o.dare !== '' && !o.kept, lv, o.text.replace(/\s+/g, ' ')); right(o.scroll, lv, 'nothing sticks out of the sheet');
    await press('back'); await page.waitForTimeout(900);
  }
  await shot('2-desk-done'); right((await page.locator('#dare').innerText()).includes('✓'), lv, 'the desk has the tick');
  await page.keyboard.press('Escape'); await page.waitForFunction(() => window.menu.scene === 'board' && !window.menu.busy, null, { timeout: 60000 }); await page.waitForTimeout(2300);
  if (!await page.locator(`#tags [data-house="${lv}"]`).count()) { await page.locator('#bar [data-go="quarter odd"]').click(); await page.waitForTimeout(2300); }
  await shot('3-board');
  right(await page.locator(`#tags [data-house="${lv}"] .dared`).count() === 1 && await page.locator('#tags .dared').count() === 1, lv, 'the mark on the tag, and only there');
  await page.locator(`#tags [data-go="house ${lv}"]`).click(); await page.waitForTimeout(2000); await shot('4-house');
  await page.close();
}
await browser.close();
console.log(bad ? `${bad} wrong` : 'all ok'); process.exitCode = bad ? 1 : 0;
