// City -> building -> city, filmed: a picture every 50 ms, every picture over 33 ms, and how large and where the house stands on the screen in both
// worlds, so that a jump between them is a number. Sheets and single pictures in out/ways/<name>.
//   node tools/turn.mjs --alone node tools/ways.mjs page.html name [--set retina,weak] [--houses harbour,glass,dino] [--visits 2] [--read 600] [--nofilm]
// --read: ms between the sheet of the house and "Take this job". --nofilm: only the times (filming costs some itself)
import { chromium } from 'playwright-core';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { SETS } from './cards.mjs';
import { LEVELS } from '../src/game/levels.js';

const args = process.argv.slice(2), opt = (n, d) => { const i = args.indexOf(`--${n}`); return i < 0 ? d : args[i + 1]; };
const [file, name] = args, houses = opt('houses', 'harbour,glass,dino').split(','), visits = Number(opt('visits', 2)), read = Number(opt('read', 600)), filming = !args.includes('--nofilm');
const stars = Object.fromEntries(LEVELS.flatMap((l) => l.jobs.map((j) => [`${l.id}:${j.id}`, 3]))), dir = `out/ways/${name}`, rows = [];
mkdirSync(dir, { recursive: true });

/** in the page, every picture: how much of the city one sees, and the house in both worlds: height and middle in pixels of the page */
function spy(s) {
  if (!localStorage.getItem('dropit-pro-1')) localStorage.setItem('dropit-pro-1', JSON.stringify(s));
  const W = window.W = { f: [], id: null }; let last = performance.now();
  const on = (camera, x, y, z, size) => {
    const V = camera.position.constructor, p = (h) => { const v = new V(x, y + h, z).project(camera); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; };
    camera.updateMatrixWorld(); const a = p(0), b = p(size.h); return [Math.round(a[1] - b[1]), Math.round((a[0] + b[0]) / 2), Math.round((a[1] + b[1]) / 2)];
  };
  requestAnimationFrame(function f() {
    requestAnimationFrame(f);
    const t = performance.now(), me = { t, ms: t - last, seen: 0 }; last = t; W.f.push(me);
    const c = window.menu?.city, g = window.game, el = document.querySelector('.city.seen'), hold = document.querySelector('#cityhold');
    try {
      if (el && hold.offsetWidth) me.seen = getComputedStyle(el).opacity * getComputedStyle(hold).opacity;
      const h = c?.houses[W.id]; if (h) { me.city = on(c.camera, h.x, 0.16, h.z, h.size); me.cityPx = c.renderer.domElement.width; }
      if (g?.level.id === W.id && g.view.building) { me.game = on(g.view.camera, 0, 0, 0, g.view.building.size); me.gamePx = g.view.renderer.domElement.width; me.step = `${g.view.stats.level} ${g.view.stats.measured?.toFixed(1)}`; }
    } catch (e) { me.bad = e.message; }
  });
}
/** films from now until `done` and a while longer, and writes the numbers */
async function film(page, set, title, start, done, more) {
  const shots = [], take = async (e) => { shots.push([e.metadata.timestamp * 1000, e.data]); page.cdp.send('Page.screencastFrameAck', { sessionId: e.sessionId }).catch(() => {}); };
  if (filming) { page.cdp.on('Page.screencastFrame', take); await page.cdp.send('Page.startScreencast', { format: 'jpeg', quality: 70, maxWidth: 960, maxHeight: 540, everyNthFrame: 1 }); await page.waitForTimeout(150); }
  const [t0, origin] = await page.evaluate((act) => { const b = document.createElement('button'); if (act === 'take') { document.querySelector('#menu [data-go="take"]').click(); } else { b.dataset.act = act; document.querySelector('#tray').append(b); b.click(); b.remove(); } return [performance.now(), performance.timeOrigin]; }, start);
  await page.waitForFunction(done, null, { timeout: 180000 });
  const end = await page.evaluate(() => performance.now()); await page.waitForTimeout(more);
  if (filming) { await page.cdp.send('Page.stopScreencast'); page.cdp.off('Page.screencastFrame', take); }
  const f = (await page.evaluate((t) => W.f.filter((o) => o.t > t), t0)).map((o) => ({ ...o, t: Math.round(o.t - t0), ms: Math.round(o.ms) }));
  const late = f.filter((o) => o.ms > 33), both = f.filter((o) => o.seen > 0.03 && o.seen < 0.97 && o.city && o.game), first = both[0], off = (o) => `height ${o.game[0]} in the game, ${o.city[0]} in the city (${Math.round((o.game[0] / o.city[0] - 1) * 100)} %), middle ${Math.round(Math.hypot(o.game[1] - o.city[1], o.game[2] - o.city[2]))} px apart`;
  // what one sees: the world that covers more; its jumps from one picture to the next, against the picture before
  let jump = { by: 0 }; for (let i = 2; i < f.length; i++) { const w = (o) => (o.seen > 0.5 ? 'city' : 'game'), [a, b, c] = [f[i - 2], f[i - 1], f[i]].map((o) => o[w(o)]); if (!a || !b || !c) continue; const by = Math.abs((c[0] - b[0]) - (b[0] - a[0])) / b[0] + Math.hypot(c[1] - 2 * b[1] + a[1], c[2] - 2 * b[2] + a[2]) / 1000; if (by > jump.by) jump = { by, t: f[i].t, from: b, to: c, turn: w(f[i - 1]) !== w(f[i]) }; }
  const sizes = []; for (const o of f) for (const k of ['cityPx', 'gamePx']) if (o[k] && sizes.findLast((s) => s[1] === k)?.[2] !== o[k]) sizes.push([o.t, k, o[k]]);
  const row = { set, title, done: Math.round(end - t0), longest: Math.max(...f.map((o) => o.ms)), late: late.length, wait: first?.t, fade: first && [first.t, both.at(-1).t], late50: f.filter((o) => o.ms > 50).length, at: late.map((o) => `${o.t - o.ms}:${o.ms}`), jump, sizes }; rows.push(row);
  console.log(`\n${set}, ${title}: done after ${row.done} ms, longest stop ${row.longest} ms, ${late.length} pictures over 33 ms\n  late (at:ms) ${row.at.join(' ')}\n  fade ${first ? `${first.t} to ${both.at(-1).t} ms. Begins: ${off(first)}. Ends: ${off(both.at(-1))}` : 'not seen'}\n  largest jerk ${(jump.by * 100).toFixed(1)} at ${jump.t} ms, ${jump.from} -> ${jump.to}${jump.turn ? ' (from one world to the other)' : ''}\n  step of the game ${[...new Set(f.map((o) => o.step).filter(Boolean))].join(', ')}\n  widths of the pictures: ${sizes.map(([t, k, v]) => `${t} ms ${k} ${v}`).join(', ')}`);
  if (!filming) return;
  const kept = []; for (const [t, data] of shots) { const at = Math.round(t - origin - t0); if (at >= -60 && (!kept.length || at - kept.at(-1)[0] >= 45)) kept.push([at, data]); }
  const key = `${set}-${title.replace(/\W+/g, '-')}`; kept.forEach(([t, d]) => writeFileSync(`${dir}/${key}-${String(Math.max(0, t)).padStart(5, '0')}.jpg`, Buffer.from(d, 'base64')));
  for (let n = 0; n * 48 < kept.length; n++) { // sheets of 48
    const page2 = await page.sheets.newPage(); await page2.setContent(`<style>body{margin:0;display:grid;grid-template-columns:repeat(6,1fr);gap:4px;background:#111;font:14px sans-serif;color:#fff}img{width:100%;display:block}</style>${kept.slice(n * 48, n * 48 + 48).map(([t, d]) => `<div>${t} ms<img src="data:image/jpeg;base64,${d}"></div>`).join('')}`);
    await page2.screenshot({ path: `${dir}/${key}-sheet${n + 1}.jpg`, type: 'jpeg', quality: 80, fullPage: true }); await page2.close();
  }
}

for (const set of opt('set', 'retina').split(',')) {
  const q = SETS[set], args2 = ['--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'], browser = await chromium.launch({ channel: 'chrome', args: [...args2, ...(q.flags?.() ?? [])] }), other = await chromium.launch({ channel: 'chrome' });
  const page = await (await browser.newContext({ viewport: { width: q.width, height: q.height }, deviceScaleFactor: q.ratio })).newPage(); page.cdp = await page.context().newCDPSession(page); page.sheets = await other.newContext({ viewport: { width: 1920, height: 1080 } });
  page.on('pageerror', (e) => console.log('  PAGE', e.stack.slice(0, 400))); page.on('console', (m) => { if (m.type() === 'error') console.log('  CONSOLE', m.text().slice(0, 300)); });
  await page.addInitScript(spy, { level: 'harbour', job: LEVELS[0].jobs[0].id, plans: {}, protect: {}, stars, trained: true });
  await page.cdp.send('Emulation.setCPUThrottlingRate', { rate: q.slow });
  await page.goto(pathToFileURL(resolve(file)).href); await page.waitForFunction(() => document.querySelector('.city.seen') && !document.querySelector('#still'), null, { timeout: 180000 }); await page.waitForTimeout(1500);
  const go = async (a) => { await page.evaluate((v) => document.querySelector(`#menu [data-go="${v}"]`).click(), a); };
  await go('board'); await page.waitForTimeout(1800);
  await page.mouse.move(q.width * 0.8, q.height * 0.3); // a mouse that is not in the middle: the city looks a little that way
  for (const id of houses) for (let n = 1; n <= visits; n++) {
    await page.evaluate((v) => { W.id = v; }, id);
    await go(LEVELS.find((l) => l.id === id).odd ? 'quarter odd' : 'quarter').catch(() => {}); await page.waitForTimeout(1700);
    await go(`house ${id}`); await page.waitForTimeout(read);
    await film(page, set, `${id} ${n} in`, 'take', () => window.menu.scene === 'off' && !window.menu.busy, 2200);
    await page.waitForTimeout(1500);
    await film(page, set, `${id} ${n} out`, 'city', () => window.menu.scene === 'board' && !window.menu.busy, 1200);
    await page.waitForTimeout(900);
  }
  await browser.close(); await other.close();
}
writeFileSync(`${dir}/rows.json`, JSON.stringify(rows, null, 1));
console.log(`\n${'way'.padEnd(26)} done  longest  >33  >50  jerk`); for (const r of rows) console.log(`${`${r.set} ${r.title}`.padEnd(26)} ${String(r.done).padStart(5)} ${String(r.longest).padStart(6)} ${String(r.late).padStart(5)} ${String(r.late50).padStart(4)} ${(r.jump.by * 100).toFixed(1).padStart(6)}`);
