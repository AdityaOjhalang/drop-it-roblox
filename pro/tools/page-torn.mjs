// A fall that hits the house next door tears it open: one job for each street, pictures before, during and after in out/torn.
//   node tools/turn.mjs node tools/page-torn.mjs page.html [name]
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { LEVELS } from '../src/game/levels.js';
import { examples, levelPlans } from '../src/sim/index.js';

const [file = 'out/train/try.html', only] = process.argv.slice(2);
mkdirSync('out/torn', { recursive: true });
const named = (id, goal, kind, name) => levelPlans[id][goal][kind].find(([n]) => n === name)[1];
const CASES = [
  ['harbour', 'footprint', examples.allAtOnce],
  ['brick', 'footprint', { prep: [], charges: LEVELS.find((l) => l.id === 'brick').jobs[0].spots.flat().slice(0, -2).map((id, i) => ({ id, type: 'cut', delay: i < 4 ? 0 : 0.5 })) }],
  ['glass', 'gap', named('glass-tower', 'gap', 'obvious', 'The good plan of Pencil Office: one notch on the ground floor')],
  ['pencil', 'sections', named('pencil-office', 'sections', 'obvious', 'The good plan of the first job: one hinge on the ground floor')],
  ['theatre', 'yard', named('old-theatre', 'yard', 'older', 'The Pencil Office way: one side first, the other side is the hinge')],
  ['drum', 'down', named('the-drum', 'down', 'few', 'Every second turn cut, only the columns in the east')],
].filter((c) => !only || c[0] === only);
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
let bad = 0;
const right = (ok, ...a) => { if (!ok) bad++; console.log(ok ? '  ok' : '  WRONG', ...a); };
const stars = Object.fromEntries(LEVELS.flatMap((l) => l.jobs.map((j) => [`${l.id}:${j.id}`, 3])));
for (const [lv, goal, sim] of CASES) {
  const level = LEVELS.find((l) => l.id === lv), job = level.jobs.find((j) => j.goal === goal), times = [...new Set(sim.charges.map((c) => c.delay))].sort((a, b) => a - b);
  const page = await (await browser.newContext({ viewport: { width: 1600, height: 900 } })).newPage();
  page.on('console', (m) => { if (m.type() === 'error') right(false, 'console', m.text().slice(0, 600)); });
  page.on('pageerror', (e) => right(false, 'page', e.stack.slice(0, 400)));
  await page.addInitScript((s) => localStorage.setItem('dropit-pro-1', JSON.stringify(s)), { level: lv, job: job.id, plans: {}, protect: {}, stars, trained: true });
  await page.goto(pathToFileURL(resolve(file)).href);
  await page.locator('#menu [data-go="play"]').first().click();
  await page.waitForFunction((l) => window.menu.scene === 'off' && !window.menu.busy && window.game?.level.id === l, lv, { timeout: 90000 });
  await page.waitForTimeout(2000);
  const press = (a) => page.evaluate((v) => { const e = document.createElement('button'); e.dataset.act = v; document.querySelector('#tray').append(e); e.click(); e.remove(); }, a);
  await press('step charges');
  await page.evaluate((p) => { window.game.state.plan.prep = p.prep; window.game.state.plan.charges.push(...p.charges); }, { prep: sim.prep, charges: sim.charges.map((c) => ({ id: c.id, type: c.type, no: times.indexOf(c.delay) + 1, base: c.delay })) });
  await press('type cut'); await page.waitForTimeout(400); await page.locator('[data-act="firenow"]').click();
  await page.waitForFunction(() => window.game.ui.phase === 'plunger', null, { timeout: 60000 }).catch(async (e) => { await page.screenshot({ path: 'out/torn/stuck.jpg', type: 'jpeg' }); throw e; });
  await page.keyboard.down('Space'); await page.waitForTimeout(1500); await page.keyboard.up('Space');
  await page.waitForFunction(() => window.game.ui.step === 'inspect' && window.game.ui.result, null, { timeout: 120000 }); await page.waitForTimeout(1200);
  const hits = await page.evaluate(() => window.game.ui.result.neighbourHits.filter((h) => h.hit > 0.1).map((h) => ({ id: h.id, hit: h.hit, tick: h.tick, pos: h.pos })));
  right(hits.length > 0, lv, job.id, 'hit next door:', hits.map((h) => `${h.id} ${h.hit.toFixed(2)}`).join(', ') || 'nobody');
  const h = hits[0]; if (!h) { await page.close(); continue; }
  const n = level.building().neighbours.find((o) => o.id === h.id), mid = [(n.x0 + n.x1) / 2, n.height / 2, (n.z0 + n.z1) / 2], away = Math.hypot(h.pos[0] - mid[0], h.pos[2] - mid[2]) || 1, r = Math.max(16, n.height * 2.2);
  const from = [h.pos[0] + ((h.pos[0] - mid[0]) / away) * r + ((h.pos[2] - mid[2]) / away) * r * 0.5, n.height * 1.7 + 4, h.pos[2] + ((h.pos[2] - mid[2]) / away) * r - ((h.pos[0] - mid[0]) / away) * r * 0.5];
  await page.addStyleTag({ content: 'body>:not(#view){visibility:hidden!important}' });
  for (const [name, dt] of [['a-before', -5], ['b-hit', 25], ['c-falling', 60], ['d-end', 100000]]) {
    const worst = await page.evaluate(async ([t, a, b]) => { const g = window.game; g.ui.playing = false; g.ui.tick = Math.min(g.ui.run.ticks, t); g.view.setPose(g.ui.tick); g.view.setCamera(a, b); let last = performance.now(), w = 0; for (let i = 0; i < 40; i++) { await new Promise(requestAnimationFrame); const now = performance.now(); w = Math.max(w, now - last); last = now; g.view.setCamera(a, b); } return w; }, [h.tick + dt, from, [h.pos[0], n.height * 0.4, h.pos[2]]]);
    await page.screenshot({ path: `out/torn/${lv}-${name}.jpg`, type: 'jpeg', quality: 88 });
    if (name === 'b-hit') console.log('   longest stop at the hit', Math.round(worst), 'ms');
  }
  await page.close();
}
await browser.close();
console.log(bad ? `${bad} wrong` : 'all ok'); process.exitCode = bad ? 1 : 0;
