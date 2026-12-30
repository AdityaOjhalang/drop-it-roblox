// The houses with a face: idle, a look at the pointer, each toy, plunger, bang, fall. Whole pictures and the face cut out. Pictures in out/faces-page.
//   node tools/turn.mjs node tools/page-faces.mjs pc|phone page.html [level:toy|bombs|mega ...]
import { chromium } from 'playwright-core';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [mode = 'pc', file = 'out/try.html', ...only] = process.argv.slice(2), touch = mode !== 'pc', [width, height] = { pc: [1600, 900], phone: [390, 796] }[mode], out = 'out/faces-page', calm = process.env.CALM === '1';
mkdirSync(out, { recursive: true });
const BOX = { robot: [-6, 31, 6, 42], twins: [-19, 33.5, 19, 45], dino: [8, 27, 21, 41] };
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
let bad = 0;
for (const what of only.length ? only : ['robot:meteor', 'twins:ufo', 'dino:bombs']) {
  const [level, how] = what.split(':'), page = await (await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch, reducedMotion: calm ? 'reduce' : 'no-preference' })).newPage(), crops = [];
  page.on('console', (m) => { if (m.type() === 'error') { bad++; console.log('ERROR', m.text().slice(0, 900)); } }); page.on('pageerror', (e) => { bad++; console.log('ERROR', e.stack.slice(0, 600)); });
  await page.addInitScript((l) => { localStorage.setItem('dropit-pro-1', JSON.stringify({ level: l, job: 'chaos', plans: {}, protect: {}, stars: { 'harbour:footprint': 1 }, trained: true })); }, level);
  const shot = async (name) => {
    const r = await page.evaluate(([x0, y0, x1, y1]) => { // the frame goes with the floor that carries the face
      const g = window.game, run = g.ui.run, B = g.level.building(), mid = [(x0 + x1) / 2, (y0 + y1) / 2, 5], far = (o) => Math.hypot(...o.pos.map((v, k) => v - mid[k])), i = B.bodies.reduce((m, o, k) => (o.kind === 'slab' && far(o) < far(B.bodies[m]) ? k : m), B.bodies.findIndex((o) => o.kind === 'slab')), t = g.view.tick, d = run?.done ? [0, 1].map((k) => run.pose(t)[i * 7 + k] - run.pose(0)[i * 7 + k]) : [0, 0];
      x0 += d[0]; x1 += d[0]; y0 += d[1]; y1 += d[1]; const a = window.game.toScreen([x0, y1, 5]), b = window.game.toScreen([x1, y0, 5]); return a && b && [a[0], a[1], b[0] - a[0], b[1] - a[1]]; }, BOX[level]);
    const b = await page.screenshot({ path: `${out}/${mode}-${level}-${how}-${name}${calm ? '-calm' : ''}.jpg`, type: 'jpeg', quality: 88 }); crops.push([name, b.toString('base64'), r]);
  };
  await page.goto(pathToFileURL(resolve(file)).href);
  await page.waitForFunction(() => document.querySelector('.city.seen') && !window.menu.busy, null, { timeout: 90000 }); await page.waitForTimeout(700);
  await page.locator('#play').click();
  await page.waitForFunction(() => window.menu.scene === 'off' && !window.menu.busy && window.game, null, { timeout: 90000 }); await page.waitForTimeout(2600); await shot('0-idle');
  if (!touch) { for (const [n, x, y] of [['1-left', 0.3, 0.3], ['1-right', 0.8, 0.6]]) { await page.mouse.move(width * x, height * y); await page.waitForTimeout(500); await shot(n); } }
  if (how.startsWith('one=')) await page.evaluate((id) => { window.game.state.plan.charges = [{ id, type: 'cut', no: 1, base: 0 }]; dispatchEvent(new Event('resize')); }, how.slice(4)); // one bomb at this column
  else if (how === 'one') { const p = await page.evaluate(() => { const B = window.game.level.building(), m = B.members.filter((o) => o.charges && o.storey === 5).at(-1); return window.game.toScreen(m.pos); }); await page.mouse.click(...p); }
  else for (const k of how === 'bombs' ? ['type cut', 'fillall'] : how === 'mega' ? ['type mega', 'fillall'] : how.split('+').map((t) => `rock ${t}`)) await page.locator(`#tray [data-act="${k}"]`).click();
  await page.waitForTimeout(700); await shot('2-placed'); if (how === 'one') console.log('bombs', await page.evaluate(() => window.game.state.plan.charges.length));
  await page.locator('#tray [data-act="firenow"]').click();
  await page.waitForFunction(() => window.game.ui.phase === 'plunger', null, { timeout: 90000 }); await page.waitForTimeout(900); await shot('3-plunger');
  await page.evaluate(() => { window.game.ui.speed = 0.25; });
  await page.evaluate(() => dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' })));
  await page.waitForFunction(() => window.game.ui.phase === 'playing', null, { timeout: 30000 });
  await page.evaluate(() => { window.game.ui.playing = false; window.game.ui.speed = 1; dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' })); });
  const f = await page.evaluate(() => { const r = window.game.ui.run; const b = [...r.events.filter((e) => e.type === 'blast').map((e) => e.tick), ...r.rocks.map((o) => o.hit).filter(Boolean)]; return { bang: Math.min(...b), end: r.ticks, stars: r.result?.stars }; });
  console.log(what, JSON.stringify(f));
  for (const [n, t] of [['4-comes', f.bang * 0.55], ['4-near', f.bang - 12], ['5-bang', f.bang + 6], ['5-after', f.bang + 45], ['6-a', f.bang + 65], ['6-b', f.bang + 80], ['6-c', f.bang + 100], ['6-d', f.bang + 130], ['7-end', f.end - 1], ['8-back', f.bang + 6]]) {
    await page.evaluate((k) => { window.game.ui.tick = k; window.game.view.setPose(k); }, t); await page.waitForTimeout(900); await shot(`${n}`);
  }
  // the cut out faces side by side
  const sheet = await (await browser.newContext({ viewport: { width: 1600, height: 900 } })).newPage(), cw = level === 'twins' ? 520 : 260;
  await sheet.setContent(`<body style="margin:0;background:#222;color:#fff;font:14px sans-serif;display:flex;flex-wrap:wrap;gap:4px"></body>`);
  await sheet.evaluate(async ([list, cw]) => { for (const [name, d, r] of list) { const i = new Image(); i.src = `data:image/jpeg;base64,${d}`; await i.decode(); const c = document.createElement('canvas'); c.width = cw; c.height = Math.max(50, Math.min(320, r ? cw * r[3] / r[2] : 100)); if (r) c.getContext('2d').drawImage(i, ...r, 0, 0, c.width, c.height); const f = document.createElement('div'); f.append(name, document.createElement('br'), c); document.body.append(f); } }, [crops, cw]);
  writeFileSync(`${out}/${mode}-${level}-${how}-sheet${calm ? '-calm' : ''}.jpg`, await sheet.screenshot({ type: 'jpeg', quality: 90, fullPage: true }));
  await page.context().close(); await sheet.context().close();
}
await browser.close(); console.log(bad ? `${bad} errors` : 'no errors'); process.exitCode = bad ? 1 : 0;
