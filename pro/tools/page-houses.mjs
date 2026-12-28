// Every job after Harbour House, as a player does it: drag the charges the job asks for (job.spots), one drag for each number, fire, win.
// Prints the stars and the seconds from the plunger to the first bang. Pictures in out/houses/<size>.
//   node tools/turn.mjs node tools/page-houses.mjs pc|phone|side page.html [only this house]
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { levelExamples } from '../src/sim/index.js';
import { LEVELS } from '../src/game/levels.js';

const [mode = 'pc', file = 'out/train/try.html', only] = process.argv.slice(2), touch = mode !== 'pc';
const [width, height] = { pc: [1600, 900], phone: [390, 796], side: [796, 390] }[mode], dir = `out/houses/${mode}`;
mkdirSync(dir, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
let bad = 0;
const wrong = (...a) => { bad++; console.log('  WRONG', ...a); };
for (const level of LEVELS.slice(1)) {
  if (only && only !== level.id) continue;
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch }), page = await context.newPage();
  page.on('console', (m) => { if (m.type() === 'error') wrong('console', m.text().slice(0, 300)); });
  page.on('pageerror', (e) => wrong('page', e.stack.slice(0, 160)));
  const stars = Object.fromEntries(LEVELS.flatMap((l) => l.jobs.map((j) => [`${l.id}:${j.id}`, 1])));
  await page.addInitScript(([l, j, s]) => { if (!localStorage.getItem('dropit-pro-1')) localStorage.setItem('dropit-pro-1', JSON.stringify({ level: l, job: j, plans: {}, protect: {}, stars: s })); }, [level.id, level.jobs[0].id, stars]);
  const cdp = await context.newCDPSession(page), wait = (ms) => page.waitForTimeout(ms);
  const send = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const drag = async (pts) => {
    if (touch) await send('touchStart', ...pts[0]); else { await page.mouse.move(...pts[0]); await page.mouse.down(); }
    let [x, y] = pts[0];
    for (const [nx, ny] of pts.slice(1)) {
      for (let i = 1; i <= 8; i++) { const q = [x + (nx - x) * i / 8, y + (ny - y) * i / 8]; if (touch) await send('touchMove', ...q); else await page.mouse.move(...q); await wait(8); }
      [x, y] = [nx, ny];
    }
    if (touch) await send('touchEnd'); else await page.mouse.up();
    await wait(200);
  };
  const click = async (sel) => {
    const el = page.locator(sel).filter({ visible: true }).first();
    await el.waitFor({ timeout: 8000 }); await el.scrollIntoViewIfNeeded(); await wait(80);
    const r = await el.boundingBox(), x = r.x + r.width / 2, y = r.y + r.height / 2;
    const top = await page.evaluate(([px, py, s]) => { const t = document.elementFromPoint(px, py); return t?.closest(s) ? '' : `${t?.tagName}#${t?.id}`; }, [x, y, sel]);
    if (top) wrong(sel, 'is covered by', top);
    if (touch) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y);
    await wait(250);
  };
  const act = (a) => click(`[data-act="${a}"]`);
  const press = (a) => page.evaluate((v) => { const b = document.createElement('button'); b.dataset.act = v; document.querySelector('#tray').append(b); b.click(); b.remove(); }, a);
  const scene = (s) => page.waitForFunction((v) => window.menu?.scene === v && !window.menu.busy, s, { timeout: 90000 });
  await page.goto(pathToFileURL(resolve(file)).href);
  await scene('start'); await click('#menu [data-go="board"]'); await scene('board'); await wait(1500);
  await click(`#menu [data-go="house ${level.id}"]`); await scene('house'); await wait(1500);
  await click('#menu [data-go="take"]');
  await page.waitForFunction((l) => window.menu.scene === 'off' && window.game?.level.id === l, level.id, { timeout: 90000 });
  await wait(2500);
  const by = new Map(level.building().members.map((m) => [m.id, m]));
  for (const job of level.jobs) {
    const name = `${level.id}-${job.id}`, shot = (k) => page.screenshot({ path: `${dir}/${name}-${k}.jpg`, type: 'jpeg', quality: 85 });
    if (job !== level.jobs[0]) { await press(`job ${level.id} ${job.id}`); await wait(1500); }
    const left = await page.evaluate(() => window.game.state.plan.charges.length);
    if (left) wrong(name, left, 'charges on the desk at the start');
    await press('step charges'); await wait(1300); await shot('1-empty');
    const text = await page.locator('#tray .side h2').first().textContent();
    if (job.first) {
      if (!(await page.locator('#tray').textContent()).includes(job.first)) wrong(name, 'does not say what to prepare');
      await page.evaluate((p) => { window.game.state.plan.prep = p; }, levelExamples[level.building().id][job.goal].good.prep);
      await press('step prepare'); await wait(500); await shot('2-prepare'); await press('step charges'); await wait(900);
    }
    let floor = null, house = null;
    for (const ids of job.spots) {
      if (level.building().ring && ids[0][0] === 'R') { for (const id of ids) await press(`turn ${id.split('-')[1]}`); continue; }
      const m = by.get(ids[0]);
      if (m.storey !== floor) { floor = m.storey; await press(`floor ${floor}`); await wait(900); }
      if (m.house !== undefined && m.house !== house) { house = m.house; await press(`house ${house}`); await wait(900); }
      const path = [ids[0]], rest = ids.slice(1), far = (a, b) => Math.hypot(by.get(a).pos[0] - by.get(b).pos[0], by.get(a).pos[2] - by.get(b).pos[2]);
      while (rest.length) { rest.sort((a, b) => far(path.at(-1), a) - far(path.at(-1), b)); path.push(rest.shift()); }
      await page.locator('#plan').scrollIntoViewIfNeeded(); await wait(120);
      const before = await page.evaluate(() => window.game.state.plan.charges.map((c) => c.id));
      await drag(await page.evaluate((l) => l.map((id) => window.game.planView.toPage(id)), path));
      const got = [...new Set((await page.evaluate(() => window.game.state.plan.charges.map((c) => c.id))).filter((id) => !before.includes(id)))];
      const extra = got.filter((id) => !ids.includes(id)), missed = ids.filter((id) => !got.includes(id));
      if (extra.length || missed.length) wrong(name, 'drag', path.join(' '), 'extra', extra.join(' ') || '-', 'missed', missed.join(' ') || '-');
    }
    await wait(500); await shot('3-placed');
    const rings = await page.locator('#tray').innerText(), seen = await page.locator('#rings i:visible').count();
    if (!/(\d+) of \1 rings/i.test(rings) || seen) wrong(name, 'yellow rings left:', seen, rings.match(/\d+ of \d+ rings/i)?.[0]);
    const numbers = await page.evaluate(() => [...new Set(window.game.state.plan.charges.map((c) => `${c.no}:${c.base}`))].join(' '));
    if (await page.locator('[data-act="brush"]:enabled').count()) { await act('brush'); await wait(400); await shot('4-order'); await press('type cut'); await wait(300); }
    await act('firenow');
    await page.waitForFunction(() => !document.querySelector('#plunger').hidden, null, { timeout: 60000 }); await wait(700);
    const r = await page.locator('#handle').boundingBox(), x = r.x + r.width / 2, y = r.y + 20;
    await page.evaluate(() => { const { ui } = window.game, seen = window.seen = {}; const look = (t) => { if (ui.phase === 'playing') { seen.go ??= t; if (ui.tick >= ui.run.fireTick) { seen.bang ??= t; return; } } requestAnimationFrame(look); }; requestAnimationFrame(look); });
    await drag([[x, y], [x, y + 170]]);
    await page.waitForFunction(() => window.seen.bang, null, { timeout: 30000 }); await wait(150); await shot('5-bang'); await wait(1800); await shot('6-fall');
    const lead = await page.evaluate(() => (window.seen.bang - window.seen.go) / 1000);
    await page.waitForFunction(() => window.game.ui.step === 'inspect' && window.game.ui.result, null, { timeout: 120000 }); await wait(2500); await shot('7-result');
    const res = await page.evaluate(() => ({ stars: window.game.ui.result.stars, goal: window.game.ui.result.goal }));
    console.log(name, `"${text}"`, 'numbers', numbers, 'stars', res.stars, 'bang after', lead.toFixed(2), 's');
    if (job === level.jobs[0]) { // the slow beginning is still there in "Watch again"
      await page.evaluate(() => { const { ui } = window.game, from = performance.now(); window.seen = {}; const look = (t) => { if (ui.playing && ui.tick >= ui.run.fireTick && ui.tick < ui.run.ticks - 60) window.seen.again = (t - from) / 1000; else requestAnimationFrame(look); }; requestAnimationFrame(look); });
      await press('again'); await page.waitForFunction(() => window.seen.again, null, { timeout: 30000 });
      console.log('  watch again: bang after', (await page.evaluate(() => window.seen.again)).toFixed(1), 's');
      await page.waitForFunction(() => !window.game.ui.showing, null, { timeout: 60000 }).catch(() => wrong('the film does not end')); await wait(800);
    }
    if (!res.goal) wrong(name, 'the goal is missed');
    if (lead > 1.3) wrong(name, 'the first bang comes late');
  }
  await context.close();
}
await browser.close();
console.log(bad ? `${bad} wrong` : 'all right');
process.exitCode = bad ? 1 : 0;
