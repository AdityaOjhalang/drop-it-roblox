// The first ten seconds: pictures in each second, every picture over 33 ms with its cause, and what the card has to do for one picture.
//   node tools/turn.mjs --alone node tools/first10.mjs page.html name [--set cpu,retina,weak] [--times 3] [--only open,play,fire] [--why] [--shots] [--house harbour]
// The settings: cards.mjs. The small card says it is an M1 Pro.
// --why: a processor profile of the late pictures (build that page with PLAIN=1)
import { chromium } from 'playwright-core';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { SETS } from './cards.mjs';
import { LEVELS } from '../src/game/levels.js';

const args = process.argv.slice(2), opt = (n, d) => { const i = args.indexOf(`--${n}`); return i < 0 ? d : args[i + 1]; };
const [file, name] = args, sets = opt('set', 'cpu,retina,weak').split(','), times = Number(opt('times', 3)), only = opt('only', 'open,play,fire').split(','), why = args.includes('--why'), shots = args.includes('--shots'), house = opt('house', 'harbour');
const url = pathToFileURL(resolve(file)).href, level = LEVELS.find((l) => l.id === house), job = level.jobs[0];
const save = { level: house, job: job.id, plans: {}, protect: {}, stars: Object.fromEntries(LEVELS.flatMap((l) => l.jobs.map((j) => [`${l.id}:${j.id}`, 3]))), trained: true };
const need = new Map(level.building().members.map((m) => [m.id, m.charges ?? 1])), charges = job.spots.map((g) => [g].flat().flatMap((o) => Array(need.get(o)).fill(o)));
const median = (l) => [...l].sort((a, b) => a - b)[l.length >> 1], rows = {}, add = (k, v) => { (rows[k] ??= []).push(v); };
mkdirSync('out/first10', { recursive: true });

/** in the page: every picture with its draws, passes and pixels, and the time of the card where it tells */
function spy([s, mac]) {
  if (!localStorage.getItem('dropit-pro-1')) localStorage.setItem('dropit-pro-1', JSON.stringify(s));
  const S = window.S = { f: [], tasks: [], marks: [] }, P = WebGL2RenderingContext.prototype, all = new Map();
  let last = performance.now(), now = { draws: 0, tris: 0, passes: [], up: 0 };
  const own = (gl) => { let o = all.get(gl); if (!o) all.set(gl, (o = { ext: gl.getExtension('EXT_disjoint_timer_query_webgl2'), wait: [], fb: null, vp: 0, fresh: true, card: gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER) })); return o; };
  if (mac) { const was = P.getParameter; P.getParameter = function (k) { const v = was.call(this, k); return k === 0x9246 && all.has(this) ? 'Apple M1 Pro' : v; }; }
  const wrap = (n, f) => { const was = P[n]; P[n] = function (...a) { f.call(this, own(this), a); return was.apply(this, a); }; };
  wrap('bindFramebuffer', (o, a) => { if (a[0] !== 0x8CA8) o.fresh = true; });
  wrap('viewport', (o, a) => { o.vp = a[2] * a[3]; o.fresh = true; });
  const draw = (o, n, mode) => { if (o.fresh) { now.passes.push(o.vp); o.fresh = false; } now.draws++; now.tris += mode === 4 ? n / 3 : 0; };
  wrap('drawElements', (o, a) => draw(o, a[1], a[0])); wrap('drawArrays', (o, a) => draw(o, a[2], a[0]));
  wrap('drawElementsInstanced', (o, a) => draw(o, a[1] * a[4], a[0])); wrap('drawArraysInstanced', (o, a) => draw(o, a[2] * a[3], a[0]));
  for (const n of ['texImage2D', 'texSubImage2D', 'texImage3D', 'bufferData', 'linkProgram', 'renderbufferStorageMultisample', 'texStorage2D', 'readPixels']) wrap(n, () => { now.up++; now[n] = (now[n] ?? 0) + 1; });
  requestAnimationFrame(function f() {
    const t = performance.now(), me = { t, ms: t - last, ...now, card: 0 }; last = t; now = { draws: 0, tris: 0, passes: [], up: 0 };
    S.f.push(me);
    for (const [gl, o] of all) {
      if (!o.ext || gl.isContextLost()) continue;
      if (o.q) { gl.endQuery(o.ext.TIME_ELAPSED_EXT); o.wait.push([o.q, me]); }
      while (o.wait.length && gl.getQueryParameter(o.wait[0][0], gl.QUERY_RESULT_AVAILABLE)) { const [q, to] = o.wait.shift(); to.card += gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6; gl.deleteQuery(q); }
      o.q = gl.createQuery(); gl.beginQuery(o.ext.TIME_ELAPSED_EXT, o.q);
    }
    requestAnimationFrame(f);
  });
  new PerformanceObserver((l) => { for (const e of l.getEntries()) S.tasks.push([e.startTime, e.duration]); }).observe({ type: 'longtask', buffered: true });
  S.cards = () => [...new Set([...all.values()].map((o) => o.card))];
}

const clock = (page) => page.evaluate(() => performance.now());
/** one stretch of time: its numbers and its late pictures */
async function stretch(page, key, a, b) {
  const { f, tasks } = await page.evaluate(([x, y]) => ({ f: S.f.filter((o) => o.t > x && o.t - o.ms < y), tasks: S.tasks.filter((o) => o[0] + o[1] > x && o[0] < y) }), [a, b]), late = f.filter((o) => o.ms > 33.4);
  add(`${key}: longest stop, ms`, Math.round(Math.max(...f.map((o) => o.ms)))); add(`${key}: pictures over 33 ms`, late.length); add(`${key}: lost in them, ms`, Math.round(late.reduce((n, o) => n + o.ms - 16.7, 0)));
  add(`${key}: pictures a second`, Array.from({ length: Math.min(12, Math.ceil((b - a) / 1000)) }, (_, i) => f.filter((o) => o.t >= a + i * 1000 && o.t < a + i * 1000 + 1000).length));
  const drawn = f.filter((o) => o.draws).slice(-40), m = (g) => median(drawn.map(g));
  if (drawn.length) add(`${key}: one picture at the end: draws, thousand triangles, passes, million pixels, ms of the card`, [m((o) => o.draws), Math.round(m((o) => o.tris) / 1000), m((o) => o.passes.length), +(m((o) => o.passes.reduce((n, p) => n + p, 0)) / 1e6).toFixed(1), +m((o) => o.card).toFixed(1)]);
  for (const o of late.sort((x, y) => y.ms - x.ms).slice(0, Number(opt('top', 10))).sort((x, y) => x.t - y.t)) {
    const own = tasks.filter((t) => t[0] < o.t && t[0] + t[1] > o.t - o.ms).map((t) => Math.round(t[1])), more = Object.entries(o).filter(([k]) => /2D|3D|Data|link|Storage|read/.test(k)).map(([k, v]) => `${k} ${v}`).join(', ');
    console.log(`    ${((o.t - o.ms - a) / 1000).toFixed(2)} s: ${Math.round(o.ms)} ms; page ${own.join('+') || '-'}; card ${o.card.toFixed(0)}; ${o.draws} draws, ${(o.passes.reduce((n, p) => n + p, 0) / 1e6).toFixed(1)} Mpx${more ? `; ${more}` : ''}`);
  }
  return late;
}
/** what the processor did in the late pictures */
async function tell(page, late) {
  if (!why) return;
  const { profile: p } = await page.cdp.send('Profiler.stop'), end = await clock(page), zero = p.endTime - end * 1000, byId = new Map(p.nodes.map((n) => [n.id, n])), up = new Map();
  for (const n of p.nodes) for (const c of n.children ?? []) up.set(c, n.id);
  let t = p.startTime; const at = p.samples.map((id, i) => [((t += p.timeDeltas[i]) - zero) / 1000, id]), f = (o) => `${o.callFrame.functionName || 'anon'}:${o.callFrame.lineNumber}`;
  for (const o of late) {
    const self = new Map(), whole = new Map();
    at.forEach(([u, id], i) => { if (u < o.t - o.ms || u > o.t) return; const d = (at[i + 1]?.[0] ?? u) - u, n = byId.get(id); self.set(f(n), (self.get(f(n)) ?? 0) + d); const seen = new Set(); for (let k = id; k !== undefined; k = up.get(k)) seen.add(f(byId.get(k))); for (const s of seen) whole.set(s, (whole.get(s) ?? 0) + d); });
    const top = (m, n) => [...m].filter(([k]) => !/^\(root/.test(k)).sort((x, y) => y[1] - x[1]).slice(0, n).map(([k, v]) => `${k} ${Math.round(v)}`).join(', ');
    console.log(`  ${(o.t / 1000).toFixed(2)} s, ${Math.round(o.ms)} ms\n     in: ${top(whole, 12)}\n     self: ${top(self, 6)}`);
  }
  await page.cdp.send('Profiler.start');
}

for (const set of sets) for (let n = 0; n < times; n++) {
  const q = SETS[set], browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', ...(q.flags?.() ?? [])] }); // a new one each time: no shaders from before
  const page = await (await browser.newContext({ viewport: { width: q.width, height: q.height }, deviceScaleFactor: q.ratio })).newPage(), cdp = page.cdp = await page.context().newCDPSession(page);
  page.on('pageerror', (e) => console.log('  PAGE', e.stack.slice(0, 400)));
  await page.addInitScript(spy, [save, set === 'weak']);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: q.slow });
  if (why) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 500 }); await cdp.send('Profiler.start'); }
  const shot = (k) => shots && page.screenshot({ path: `out/first10/${name}-${set}-${k}.jpg`, type: 'jpeg', quality: 92 });
  console.log(`\n${set} ${n + 1}`);
  await page.goto(url); await page.waitForFunction(() => document.querySelector('.city.seen'), null, { timeout: 180000 });
  const seen = await clock(page);
  await page.waitForFunction((t) => performance.now() > Math.max(10000, t + 4000), seen, { timeout: 60000 });
  console.log('  card:', (await page.evaluate(() => S.cards())).join(' | '));
  add(`${set} open: city lives, ms`, Math.round(seen));
  console.log('  from opening'); await tell(page, await stretch(page, `${set} open`, 0, 10000));
  console.log('  the city from its first picture'); await tell(page, await stretch(page, `${set} city, 4 s`, seen - 50, seen + 4000));
  add(`${set} city: size of the picture`, await page.evaluate(() => window.menu.city?.stats.scale ?? -1)); await shot('city');
  if (only.includes('play') || only.includes('fire')) {
    let t = await page.evaluate(() => { document.querySelector('#menu [data-go="play"]').click(); return performance.now(); });
    await page.waitForFunction(() => window.menu.scene === 'off' && !window.menu.busy, null, { timeout: 180000 });
    const desk = await clock(page); add(`${set} play: to the desk, ms`, Math.round(desk - t)); await page.waitForTimeout(3000);
    console.log('  Play, and three seconds in the job'); await tell(page, await stretch(page, `${set} play`, t, desk + 3000)); await shot('job');
    add(`${set} play: step of the picture`, await page.evaluate(() => `${window.game.view.stats.level} ${window.game.view.stats.measured?.toFixed(1)}`));
  }
  if (only.includes('fire')) {
    const press = (a) => page.evaluate((v) => { const e = document.createElement('button'); e.dataset.act = v; document.querySelector('#tray').append(e); e.click(); e.remove(); }, a);
    await press('step protect'); if (!(await page.evaluate(() => window.game.state.protect.street))) await press('protect street');
    await press('step charges'); await page.waitForTimeout(800);
    await page.evaluate((list) => { list.forEach((ids, i) => ids.forEach((o) => window.game.state.plan.charges.push({ id: o, type: 'cut', no: i + 1, base: i * 0.5 }))); }, charges); await press('type cut'); await page.waitForTimeout(800);
    let t = await page.evaluate(() => { document.querySelector('[data-act="firenow"]').click(); return performance.now(); });
    await page.waitForFunction(() => window.game.ui.phase === 'plunger', null, { timeout: 180000 });
    console.log('  Fire to the plunger'); await tell(page, await stretch(page, `${set} fire, countdown`, t, await clock(page)));
    await page.keyboard.down('Space'); await page.waitForFunction(() => window.game.ui.phase === 'playing', null, { timeout: 120000 }); t = await clock(page); await page.keyboard.up('Space');
    await page.waitForTimeout(8000);
    console.log('  the fall'); await tell(page, await stretch(page, `${set} fire, fall`, t, t + 8000)); await shot('fall');
    add(`${set} fire: step of the picture`, await page.evaluate(() => window.game.view.stats.level));
  }
  await browser.close();
}
const mid = (l) => (Array.isArray(l[0]) ? l[0].map((_, i) => median(l.map((r) => r[i] ?? 0))).join(' ') : median(l));
writeFileSync(`out/first10/${name}.json`, JSON.stringify(rows, null, 1));
console.log(); for (const [k, l] of Object.entries(rows)) console.log(`${k.padEnd(60)} ${mid(l)}${l.length > 1 && !Array.isArray(l[0]) ? `   (${l.join(', ')})` : ''}`);
