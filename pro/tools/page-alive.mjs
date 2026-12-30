// The surprise buildings with their characters (a number) and the odd ones without a face (a name): idle, charge placed, plunger, toy near, bang, fall, end.
// One row each on a sheet, cut out round the face (or the whole house). Pictures in out/alive-page. CALM=1: less motion.
//   node tools/turn.mjs node tools/page-alive.mjs pc|phone page.html sheet-name 48213:meteor mushroom:ball ... (toy, mega, bombs, one)
import { chromium } from 'playwright-core';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [mode, file, sheetName, ...list] = process.argv.slice(2), touch = mode !== 'pc', [width, height] = { pc: [1600, 900], phone: [390, 796] }[mode], out = 'out/alive-page', calm = process.env.CALM === '1';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] }), rows = [];
let bad = 0;
for (const what of list) {
  const [id, how] = what.split(':'), no = Number(id) || 0, page = await (await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch, reducedMotion: calm ? 'reduce' : 'no-preference' })).newPage(), crops = [];
  page.on('console', (m) => { if (m.type() === 'error') { bad++; console.log('ERROR', m.text().slice(0, 900)); } }); page.on('pageerror', (e) => { bad++; console.log('ERROR', e.stack.slice(0, 600)); });
  await page.addInitScript(([l, no]) => { localStorage.setItem('dropit-pro-1', JSON.stringify({ level: l, job: 'chaos', plans: {}, protect: {}, stars: { 'harbour:footprint': 1 }, trained: true, ...(no && { no }) })); }, [no ? 'random' : id, no]);
  const shot = async (name) => {
    const r = await page.evaluate(() => { // the frame goes with the floor that carries the face
      const g = window.game, run = g.ui.run, B = g.level.building(), F = B.look?.faces?.[0], [x0, y0, x1, y1] = F ? [Math.min(F.mouth[0] - F.w, ...F.eyes.map((e) => e[0] - F.hw)) - 2, F.mouth[1] - F.h * 3, Math.max(F.mouth[0] + F.w, ...F.eyes.map((e) => e[0] + F.hw)) + 2, F.eyes[0][1] + F.hh * 2] : [B.grid.x[0] - 2, 0, B.grid.x.at(-1) + 2, B.grid.levels.at(-1) + 3];
      const mid = [(x0 + x1) / 2, (y0 + y1) / 2, F?.z ?? 0], far = (o) => Math.hypot(...o.pos.map((v, k) => v - mid[k])); let i = -1; B.bodies.forEach((o, k) => { if (o.kind === 'slab' && (i < 0 || far(o) < far(B.bodies[i]))) i = k; });
      const t = g.view.tick, d = F && run?.done ? [0, 1, 2].map((k) => run.pose(t)[i * 7 + k] - run.pose(0)[i * 7 + k]) : [0, 0, 0], pts = [x0, x1].flatMap((x) => [y0, y1].map((y) => g.toScreen([x + d[0], y + d[1], mid[2] + d[2]]))).filter(Boolean); if (pts.length < 4) return null;
      const X = pts.map((p) => p[0]), Y = pts.map((p) => p[1]); return [Math.min(...X), Math.min(...Y), Math.max(...X) - Math.min(...X), Math.max(...Y) - Math.min(...Y)]; });
    const b = await page.screenshot({ path: `${out}/${mode}-${id}-${how}-${name}${calm ? '-calm' : ''}.jpg`, type: 'jpeg', quality: 88 }); crops.push([name, b.toString('base64'), r]);
  };
  await page.goto(pathToFileURL(resolve(file)).href + (no ? `?no=${no}` : ''));
  await page.waitForFunction(() => document.querySelector('.city.seen') && !window.menu.busy, null, { timeout: 90000 }); await page.waitForTimeout(700);
  await page.locator('#play').click();
  await page.waitForFunction(() => window.menu.scene === 'off' && !window.menu.busy && window.game, null, { timeout: 90000 }); await page.waitForTimeout(2600); await shot('0-idle');
  for (const k of how === 'bombs' ? ['type cut', 'fillall'] : how === 'mega' ? ['type mega', 'fillall'] : how === 'one' ? [] : [`rock ${how}`]) await page.locator(`#tray [data-act="${k}"]`).click();
  if (how === 'one') await page.evaluate(() => { const m = window.game.level.building().members.filter((o) => o.charges).at(-1); window.game.state.plan.charges = [{ id: m.id, type: 'cut', no: 1, base: 0 }]; dispatchEvent(new Event('resize')); });
  await page.waitForTimeout(700); await shot('1-placed');
  await page.locator('#tray [data-act="firenow"]').click();
  await page.waitForFunction(() => window.game.ui.phase === 'plunger', null, { timeout: 90000 });
  for (const k of ['a', 'b', 'c']) { await page.waitForTimeout(330); await shot(`2-plunger-${k}`); }
  await page.evaluate(() => { window.game.ui.speed = 0.25; dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' })); });
  await page.waitForFunction(() => window.game.ui.phase === 'playing', null, { timeout: 30000 });
  await page.evaluate(() => { window.game.ui.playing = false; window.game.ui.speed = 1; dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' })); });
  const f = await page.evaluate(() => { const g = window.game, r = g.ui.run, b = [...r.events.filter((e) => e.type === 'blast').map((e) => e.tick), ...r.rocks.map((o) => o.hit).filter(Boolean)]; return { name: g.level.name, who: g.level.building().look?.faces?.map((o) => o.who).join(), bang: Math.min(...b), end: r.ticks }; });
  console.log(what, JSON.stringify(f));
  for (const [n, t] of [['3-comes', f.bang * 0.6], ['3-near', f.bang - 10], ['4-bang', f.bang + 5], ['4-after', f.bang + 40], ['5-a', f.bang + 65], ['5-b', f.bang + 90], ['6-end', f.end - 1], ['7-back', f.bang + 5]]) {
    await page.evaluate((k) => { window.game.ui.tick = Math.max(0, k); window.game.view.setPose(Math.max(0, k)); }, t); await page.waitForTimeout(700); await shot(n);
  }
  rows.push([`${id} ${how}: ${f.name}${f.who ? `, ${f.who}` : ''}`, crops]); await page.context().close();
}
const sheet = await (await browser.newContext({ viewport: { width: 13 * 170, height: 900 } })).newPage();
await sheet.setContent('<body style="margin:0;background:#222;color:#fff;font:13px sans-serif"></body>');
await sheet.evaluate(async (rows) => { for (const [title, crops] of rows) { const head = document.createElement('div'), row = document.createElement('div'); head.textContent = title; row.style.cssText = 'display:flex;gap:3px;margin-bottom:4px'; document.body.append(head, row);
  for (const [name, d, r] of crops) { const i = new Image(); i.src = `data:image/jpeg;base64,${d}`; await i.decode(); const c = document.createElement('canvas'); c.width = 166; c.height = 150; if (r) { const k = Math.min(166 / r[2], 150 / r[3]); c.getContext('2d').drawImage(i, r[0] + r[2] / 2 - 83 / k, r[1] + r[3] / 2 - 75 / k, 166 / k, 150 / k, 0, 0, 166, 150); } const f = document.createElement('div'); f.append(name, document.createElement('br'), c); row.append(f); } } }, rows);
writeFileSync(`${out}/${sheetName}.jpg`, await sheet.screenshot({ type: 'jpeg', quality: 90, fullPage: true }));
await browser.close(); console.log(bad ? `${bad} errors` : 'no errors'); process.exitCode = bad ? 1 : 0;
