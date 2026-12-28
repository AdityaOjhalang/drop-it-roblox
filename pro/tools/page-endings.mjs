// Failed drops: each plays its own end before the sheet, and the sheet has the picture of the deciding moment. Pictures in out/endings.
//   node tools/turn.mjs node tools/page-endings.mjs pc|phone|side page.html [name]
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { LEVELS } from '../src/game/levels.js';
import { levelExamples } from '../src/sim/index.js';

const [mode = 'pc', file = 'out/train/try.html', only] = process.argv.slice(2), touch = mode !== 'pc';
const [width, height] = { pc: [1600, 900], phone: [390, 796], side: [796, 390] }[mode];
mkdirSync('out/endings', { recursive: true });
// level, job, how the ring plan is changed, the end one expects ('' none)
const CASES = [
  ['harbour', 'carpark', 'half', 'up'], ['harbour', 'carpark', 'reversed', 'walk'], ['harbour', 'footprint', 'right', ''],
  ['brick', 'footprint', 'together', 'hill'], ['brick', 'footprint', 'allbut2', 'next'], ['brick', 'footprint', 'early', 'early'], ['pencil', 'strip', 'reversed', 'walk'],
  ['glass', 'square', 'half', 'up'], ['street', 'row', 'reversed', 'next'], ['street', 'row', 'half', ''], ['theatre', 'yard', 'reversed', 'front'], ['theatre', 'workshop', 'reversed', 'next'], ['drum', 'down', 'half', 'up'],
].filter((c) => !only || c.join('-').startsWith(only));
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
let bad = 0;
const wrong = (...a) => { bad++; console.log('  WRONG', ...a); };
const stars = Object.fromEntries(LEVELS.flatMap((l) => l.jobs.map((j) => [`${l.id}:${j.id}`, 3])));
for (const [lv, id, how, want] of CASES) {
  const level = LEVELS.find((l) => l.id === lv), job = level.jobs.find((j) => j.id === id), name = `${mode}-${lv}-${id}-${how}`, b = level.building();
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch }), page = await context.newPage();
  page.on('console', (m) => { if (m.type() === 'error') wrong(name, 'console', m.text().slice(0, 300)); });
  page.on('pageerror', (e) => wrong(name, 'page', e.stack.slice(0, 400)));
  await page.addInitScript((s) => localStorage.setItem('dropit-pro-1', JSON.stringify(s)), { level: lv, job: id, plans: {}, protect: {}, stars, trained: true });
  await page.goto(pathToFileURL(resolve(file)).href);
  await page.locator('#menu [data-go="play"]').first().click();
  await page.waitForFunction((l) => window.menu.scene === 'off' && !window.menu.busy && window.game?.level.id === l, lv, { timeout: 90000 });
  await page.waitForTimeout(2000);
  const press = (a) => page.evaluate((v) => { const e = document.createElement('button'); e.dataset.act = v; document.querySelector('#tray').append(e); e.click(); e.remove(); }, a);
  if (await page.evaluate(() => window.game.state.job.id) !== id) { await press(`job ${lv} ${id}`); await page.waitForTimeout(1500); }
  const groups = job.spots.map((g) => [g].flat()), n = groups.length, all = groups.flat();
  const charges = groups.flatMap((g, i) => g.map((c) => [c, i])).filter(([c]) => how === 'half' ? all.indexOf(c) < all.length / 2 : how === 'allbut2' ? all.indexOf(c) < all.length - 2 : true)
    .map(([c, i]) => [c, how === 'reversed' ? n - 1 - i : how === 'together' ? 0 : i]).flatMap(([c, i]) => Array.from({ length: c[0] === 'K' && lv === 'harbour' ? 2 : 1 }, () => ({ id: c, type: 'cut', no: i + 1, base: i * 0.5 })));
  const prep = how === 'early' ? b.members.filter((m) => m.storey === 0 && m.prep?.includes('weaken')).map((m) => ({ id: m.id, action: 'weaken' })) : job.first ? levelExamples[b.id][job.goal].good.prep : [];
  await press('step charges'); await page.waitForTimeout(800);
  if (how === 'early') { // two walls taken away by hand: it does not wait
    await press('step prepare'); await page.evaluate(() => {});
    await page.evaluate((p) => { window.game.state.plan.prep = p; }, prep);
    await press('step charges');
  } else await page.evaluate((p) => { window.game.state.plan.prep = p.prep; window.game.state.plan.charges.push(...p.charges); }, { prep, charges });
  await press('type cut'); await page.waitForTimeout(400);
  if (how === 'early') { const m = b.members.find((x) => x.storey === 0 && x.prep?.includes('remove') && x.kind !== 'stair' && x.kind !== 'partition') ?? b.members[0]; await press(`preview ${m.id}:remove`); await press('doit'); }
  else await page.locator('[data-act="firenow"]').click();
  if (how !== 'early') {
    await page.waitForFunction(() => window.game.ui.phase === 'plunger', null, { timeout: 60000 });
    await page.keyboard.down('Space'); await page.waitForTimeout(1500); await page.keyboard.up('Space');
  }
  await page.evaluate(() => { let last = performance.now(); window.worst = 0; const look = () => { const n = performance.now(), u = window.game.ui; if (u.ended >= 0 && u.ended < 0.5 || u.step === 'inspect') window.worst = Math.max(window.worst, n - last); last = n; if (!(u.ended > 0.5) && u.step !== 'inspect') requestAnimationFrame(look); }; look(); });
  await page.waitForFunction(() => window.game.ui.ended > 0.45 || window.game.ui.step === 'inspect', null, { timeout: 120000 }).catch(() => wrong(name, 'no end'));
  const end = await page.evaluate(() => window.game.ending.kind ?? '');
  if (end !== want) wrong(name, 'end', end || 'none', 'instead of', want || 'none');
  let said = '';
  if (end) {
    await page.waitForFunction(() => window.game.ui.ended > 1.5, null, { timeout: 20000 });
    await page.screenshot({ path: `out/endings/${name}-end.jpg`, type: 'jpeg', quality: 85 });
    said = await page.evaluate(() => { const e = document.querySelector('#say'), r = e.getBoundingClientRect(); return e.hidden ? '' : r.left < 0 || r.top < 0 || r.right > innerWidth ? 'OFF' : e.textContent; });
    if (!said || said === 'OFF') wrong(name, 'nobody says anything', said);
  }
  await page.waitForFunction(() => window.game.ui.step === 'inspect' && window.game.ui.result, null, { timeout: 20000 }); await page.waitForTimeout(1600);
  await page.screenshot({ path: `out/endings/${name}-sheet.jpg`, type: 'jpeg', quality: 85 });
  const o = await page.evaluate(() => { const i = document.querySelector('.moment img'); return { ok: i?.naturalWidth > 0, text: document.querySelector('.moment span')?.textContent, title: window.game.ui.result.title, src: i?.src }; });
  if (!o.ok) wrong(name, 'no picture');
  else (await import('node:fs')).writeFileSync(`out/endings/${name}-moment.jpg`, Buffer.from(o.src.split(',')[1], 'base64'));
  await press('moment'); await page.waitForTimeout(700); await page.screenshot({ path: `out/endings/${name}-there.jpg`, type: 'jpeg', quality: 85 });
  await press('change'); await page.waitForTimeout(500);
  if (await page.evaluate(() => window.game.ending.on || !document.querySelector('#say').hidden)) wrong(name, 'the people are still there');
  console.log(name, end || '-', `"${said}"`, '|', o.title, '|', o.text, '| longest stop', Math.round(await page.evaluate(() => window.worst)), 'ms');
  await context.close();
}
await browser.close();
console.log(bad ? `${bad} wrong` : 'all ok');
process.exitCode = bad ? 1 : 0;
