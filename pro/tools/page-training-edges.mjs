// Leaving, reloading and starting the training again. node tools/turn.mjs node tools/page-training-edges.mjs [page.html]
import { chromium } from 'playwright-core'; import { pathToFileURL } from 'node:url'; import { resolve } from 'node:path';
const url = pathToFileURL(resolve(process.argv[2] ?? '../release/drop-it-pro-tutorial.html')).href;
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
let bad = 0; const ok = (n, v, m = '') => { console.log(v ? 'ok  ' : 'BAD ', n, m); if (!v) bad++; };
const open = async (save) => {
  const c = await b.newContext({ viewport: { width: 1280, height: 720 } }), p = await c.newPage();
  p.on('pageerror', (e) => ok('page error', false, e.stack.slice(0, 300)));
  if (save) await c.addInitScript((s) => { if (!localStorage.getItem('dropit-pro-1')) localStorage.setItem('dropit-pro-1', s); }, JSON.stringify(save));
  await p.goto(url); await menu(p); return p;
};
const menu = async (p) => { await p.waitForFunction(() => window.menu?.scene === 'start' && !window.menu.busy, null, { timeout: 60000 }); await p.waitForTimeout(1500); };
const lesson = (p) => p.waitForFunction(() => window.game?.school && window.menu.scene === 'off' && !window.menu.busy, null, { timeout: 60000 });
const job = (p, id) => p.waitForFunction((i) => window.game?.level.id === i && window.menu.scene === 'off' && !window.menu.busy, id, { timeout: 60000 });
const save = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('dropit-pro-1')) ?? {});
const tell = (p, list) => p.evaluate((l) => l.map(([w, v]) => window.game.school.tell(w, v)), list);

let p = await open();
await p.click('#play'); await lesson(p);
await tell(p, [['drag'], ['zoom'], ['floor', 0], ['charges', 3]]);
await p.reload(); await menu(p);
ok('after a reload it still says Play', (await p.textContent('#play')).trim() === 'Play');
await p.click('#play'); await lesson(p); ok('and starts from step 1', await p.evaluate(() => window.game.school.id) === 'look');
await p.keyboard.press('Escape'); await p.keyboard.press('Control+z'); await p.keyboard.press('PageDown'); await p.keyboard.press('Digit3');
ok('other keys do nothing', await p.evaluate(() => window.game.ui.floor === null && window.menu.scene === 'off'));
await p.mouse.dblclick(640, 400); ok('nor does a double click', await p.evaluate(() => window.game.ui.floor === null && window.game.school.id === 'look'));
await p.click('#skipschool'); await job(p, 'harbour');
ok('skipped: job 1 with the finished plan', await p.evaluate(() => window.game.tutor === 0 && window.game.state.plan.charges.length > 10));
await p.reload(); await p.waitForFunction(() => window.menu?.scene === 'start'); await p.waitForTimeout(1500);
ok('it does not start by itself again', /Continue/.test(await p.textContent('#play')));
// from the start screen, with stars
await p.context().close();
p = await open({ level: 'harbour', job: 'footprint', plans: {}, protect: {}, stars: { 'harbour:footprint': 2 }, surcharge: {} });
const before = JSON.stringify((await save(p)).stars);
await p.click('#play'); await job(p, 'harbour'); ok('with stars Play goes to the job', true); await p.waitForTimeout(500);
await p.reload(); await menu(p);
await p.click('[data-go=train]'); await lesson(p); ok('How to play starts it', true);
await tell(p, [['drag'], ['zoom'], ['floor', 0]]); await p.waitForTimeout(400);
await p.click('#skipschool'); await menu(p); ok('and leads back to the start screen', true); ok('the stars are still there', JSON.stringify((await save(p)).stars) === before);
await p.click('[data-go=train]'); await lesson(p); ok('a second time', await p.evaluate(() => window.game.school.id === 'look' && document.querySelectorAll('#school').length === 1));
// left with the plunger up, and during the fall; the plunger with the Space bar
await tell(p, [['drag'], ['zoom'], ['floor', 0]]); await p.waitForTimeout(1200);
await p.click('[data-act=chargefloor]', { timeout: 500 }).catch(() => {}); // not there yet: nothing happens
await p.evaluate(() => { for (const m of ['A1', 'A2', 'A3', 'B1', 'B2', 'B3', 'C1', 'C2', 'C3', 'D1', 'D2', 'D3']) { window.game.hand.start(`${m}-0`); window.game.hand.end(); } });
ok('all by hand: straight to the plunger', await p.evaluate(() => window.game.school.id) === 'fire');
await p.waitForFunction(() => !document.querySelector('#plunger').hidden, null, { timeout: 30000 });
await p.keyboard.down('Space'); await p.waitForFunction(() => window.game.ui.phase === 'playing', null, { timeout: 5000 }); await p.keyboard.up('Space'); ok('Space pushes it', true);
await p.waitForTimeout(900); await p.click('#skipschool'); await menu(p); ok('left during the fall', true);
await p.waitForTimeout(3000); ok('the menu stays', await p.evaluate(() => window.menu.scene === 'start' && document.querySelector('#plunger').hidden));
await b.close(); console.log(bad ? `${bad} BAD` : 'all ok'); process.exit(bad ? 1 : 0);
