// How smooth it is on a laptop: the way in, a job from the board, the blast, and what stays behind after five houses. A table, and out/speed/<name>.json.
//   node tools/turn.mjs --alone node tools/speed.mjs page.html name [--cpu 4] [--times 3] [--only start,job,fire,leak] [--why] [--houses harbour,glass,robot,drum]
// --why: where the long stops come from (a processor profile; build that page with PLAIN=1, so that the names are readable)
import { chromium } from 'playwright-core';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { LEVELS } from '../src/game/levels.js';

const args = process.argv.slice(2), opt = (n, d) => { const i = args.indexOf(`--${n}`); return i < 0 ? d : args[i + 1]; };
const [file, name] = args, cpu = Number(opt('cpu', 4)), times = Number(opt('times', 3)), only = opt('only', 'start,job,fire,leak').split(','), why = args.includes('--why'), houses = opt('houses', 'harbour,glass,robot,drum').split(',');
const url = pathToFileURL(resolve(file)).href, stars = Object.fromEntries(LEVELS.flatMap((l) => l.jobs.map((j) => [`${l.id}:${j.id}`, 3])));
const job = (id) => LEVELS.find((l) => l.id === id).jobs[0], save = (id) => ({ level: id, job: job(id).id, plans: {}, protect: {}, stars, trained: true });
/** the job's own spots, each as often as the part asks for */
const charges = (id) => { const need = new Map(LEVELS.find((l) => l.id === id).building().members.map((m) => [m.id, m.charges ?? 1])); return job(id).spots.map((g) => [g].flat().flatMap((o) => Array(need.get(o)).fill(o))); };
mkdirSync('out/speed', { recursive: true });
let browser = null; // a new one for every page: contexts of one browser share the shaders that are already made
const launch = () => chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--enable-precise-memory-info'] });
const rows = {}, add = (k, v) => { (rows[k] ??= []).push(v); };
const median = (l) => [...l].sort((a, b) => a - b)[l.length >> 1];

/** in the page: every picture, every long task, and every object on the graphics card */
function spy(s) {
  if (s && !localStorage.getItem('dropit-pro-1')) localStorage.setItem('dropit-pro-1', JSON.stringify(s));
  const S = window.S = { gaps: [], tasks: [], live: {}, links: 0, slowGl: [] };
  let last = performance.now();
  requestAnimationFrame(function f() { const n = performance.now(); S.gaps.push([n, n - last]); last = n; requestAnimationFrame(f); });
  new PerformanceObserver((l) => { for (const e of l.getEntries()) S.tasks.push([e.startTime, e.duration]); }).observe({ type: 'longtask', buffered: true });
  const P = WebGL2RenderingContext.prototype, ctx = new Set();
  for (const n of Object.getOwnPropertyNames(P)) {
    if (typeof Object.getOwnPropertyDescriptor(P, n).value !== 'function') continue;
    const was = P[n], made = /^create(Texture|Buffer|Program|Framebuffer|Renderbuffer|VertexArray)$/.exec(n)?.[1], gone = /^delete(Texture|Buffer|Program|Framebuffer|Renderbuffer|VertexArray)$/.exec(n)?.[1];
    P[n] = function (...a) {
      const t = performance.now(), r = was.apply(this, a), ms = performance.now() - t;
      if (ms > 12) S.slowGl.push([t, ms, n]);
      if (n === 'linkProgram') S.links++;
      const mine = (this.mine ??= {});
      ctx.add(new WeakRef(this)); if (ctx.size > 4000) ctx.clear();
      if (made) mine[made] = (mine[made] ?? 0) + 1;
      if (gone && a[0]) mine[gone]--;
      S.all ??= new Map(); if (!this.known) { this.known = true; S.all.set(S.all.size, new WeakRef(this)); }
      return r;
    };
  }
  S.gpu = () => { const sum = { contexts: 0 }; for (const w of S.all?.values() ?? []) { const c = w.deref(); if (!c || c.isContextLost()) continue; sum.contexts++; for (const [k, v] of Object.entries(c.mine)) sum[k] = (sum[k] ?? 0) + v; } return sum; };
  S.from = (a, b = Infinity) => { const g = S.gaps.filter(([t, d]) => t - d >= a - 1 && t <= b + 400), l = S.tasks.filter(([t, d]) => t + d > a && t < b); return { worst: Math.round(Math.max(0, ...g.map((o) => o[1]))), long: l.length, sum: Math.round(l.reduce((n, o) => n + o[1], 0)), longest: Math.round(Math.max(0, ...l.map((o) => o[1]))), over: Math.round(l.reduce((n, o) => n + o[1] - 50, 0)) }; };
}
async function fresh(id, slow = cpu) {
  await browser?.close(); browser = await launch();
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 810 }, deviceScaleFactor: 1 })).newPage(), cdp = await page.context().newCDPSession(page);
  page.on('pageerror', (e) => console.log('  PAGE', e.stack.slice(0, 400)));
  page.on('console', (m) => { if (m.type() === 'error') console.log('  CONSOLE', m.text().slice(0, 300)); });
  await page.addInitScript(spy, id ? save(id) : null);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: slow });
  page.cdp = cdp;
  if (why) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 500 }); await cdp.send('Profiler.start'); }
  return page;
}
const now = (page) => page.evaluate(() => performance.now()), from = (page, a, b) => page.evaluate(([x, y]) => window.S.from(x, y ?? undefined), [a, b]);
const alive = (page) => page.waitForFunction(() => document.querySelector('.city.seen') && !document.querySelector('#still'), null, { timeout: 180000 });
const inGame = (page, id) => page.waitForFunction((l) => window.menu.scene === 'off' && !window.menu.busy && window.game?.level.id === l, id, { timeout: 180000 });

/** the long tasks with what ran in them: time by function itself, and by the outermost functions of ours */
async function tell(page, title) {
  if (!why) return;
  const { profile: p } = await page.cdp.send('Profiler.stop'), tasks = await page.evaluate(() => ({ tasks: window.S.tasks, gl: window.S.slowGl, off: performance.timeOrigin, now: performance.now() }));
  const byId = new Map(p.nodes.map((n) => [n.id, n])), up = new Map(); for (const n of p.nodes) for (const c of n.children ?? []) up.set(c, n.id);
  const end = p.endTime, zero = end - tasks.now * 1000 - (p.endTime - p.startTime > 0 ? 0 : 0); // near enough: the profile stops a moment before `now`
  let t = p.startTime; const at = p.samples.map((id, i) => [(t += p.timeDeltas[i]) - zero, id]).map(([u, id]) => [u / 1000, id]);
  console.log(`\n=== ${title}: ${tasks.tasks.length} long tasks`);
  for (const [start, ms] of [...tasks.tasks].sort((a, b) => b[1] - a[1]).slice(0, Number(opt('top', 12))).sort((a, b) => a[0] - b[0])) {
    const self = new Map(), whole = new Map();
    at.forEach(([u, id], i) => {
      if (u < start || u > start + ms) return;
      const d = (at[i + 1]?.[0] ?? u) - u, n = byId.get(id), f = (o) => `${o.callFrame.functionName || 'anon'}:${o.callFrame.lineNumber}`;
      self.set(f(n), (self.get(f(n)) ?? 0) + d);
      const seen = new Set(); for (let k = id; k !== undefined; k = up.get(k)) seen.add(f(byId.get(k)));
      for (const s of seen) whole.set(s, (whole.get(s) ?? 0) + d);
    });
    const top = (m, n) => [...m].filter(([k]) => !/^\((root|program|idle)/.test(k)).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `${k} ${Math.round(v)}`).join(', ');
    console.log(`${(start / 1000).toFixed(2)} s, ${Math.round(ms)} ms\n    in: ${top(whole, 14)}\n    self: ${top(self, 7)}`);
    const gl = tasks.gl.filter((g) => g[0] >= start && g[0] < start + ms); if (gl.length) console.log(`    card: ${gl.map((g) => `${g[2]} ${Math.round(g[1])}`).slice(0, 12).join(', ')}`);
  }
}

for (let n = 0; n < times; n++) {
  if (only.includes('start')) for (const id of ['first', 'harbour'].concat(houses.filter((h) => h !== 'harbour'))) {
    const page = await fresh(id === 'first' ? null : id);
    await page.goto(url); await alive(page);
    const seen = await page.evaluate(() => window.S.city ?? performance.now());
    await page.waitForFunction((t) => performance.now() > Math.max(20000, t + 4000), seen);
    const r = await page.evaluate(() => ({ paint: performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? -1, links: window.S.links, script: performance.timing.domInteractive - performance.timing.navigationStart }));
    const all = await from(page, 0, 20000), after = await from(page, seen + 300, null);
    add(`start ${id}: first picture, ms`, Math.round(r.paint)); add(`start ${id}: living city, ms`, Math.round(seen));
    add(`start ${id}: long tasks`, all.long); add(`start ${id}: long tasks together, ms`, all.sum); add(`start ${id}: longest, ms`, all.longest); add(`start ${id}: programs`, r.links);
    add(`start ${id}: longest picture once the city lives, ms`, after.worst);
    await tell(page, `start ${id}`); await page.context().close();
  }
  if (only.includes('job') || only.includes('fire')) for (const id of houses) {
    const page = await fresh(id === 'harbour' ? 'brick' : 'harbour');
    await page.goto(url); await alive(page); await page.waitForTimeout(1500);
    if (why) { await page.cdp.send('Profiler.stop'); await page.cdp.send('Profiler.start'); await page.evaluate(() => { window.S.tasks.length = 0; }); }
    await page.locator('#menu [data-go="board"]').first().click(); await page.waitForTimeout(1800);
    if (id === 'robot') { await page.locator('[data-go="quarter odd"]').click(); await page.waitForTimeout(1800); }
    await page.locator(`#tags [data-go="house ${id}"]`).click(); await page.waitForTimeout(500);
    let t = await page.evaluate(() => { document.querySelector('[data-go="take"]').click(); return performance.now(); });
    await inGame(page, id);
    let r = await from(page, t, await now(page)), end = await now(page);
    add(`job ${id}: from the press to the job, ms`, Math.round(end - t)); add(`job ${id}: long tasks`, r.long); add(`job ${id}: long tasks together, ms`, r.sum); add(`job ${id}: longest, ms`, r.longest);
    await page.waitForTimeout(3000); r = await from(page, end, end + 3000); add(`job ${id}: longest picture in the first 3 s in it, ms`, r.worst);
    await tell(page, `job ${id}`); if (why) { await page.cdp.send('Profiler.start'); await page.evaluate(() => { window.S.tasks.length = 0; }); }
    if (only.includes('fire')) {
      const press = (a) => page.evaluate((v) => { const e = document.createElement('button'); e.dataset.act = v; document.querySelector('#tray').append(e); e.click(); e.remove(); }, a);
      await press('step protect'); if (!(await page.evaluate(() => window.game.state.protect.street))) await press('protect street');
      await press('step charges'); await page.waitForTimeout(800);
      await page.evaluate((spots) => { spots.forEach((ids, i) => ids.forEach((o) => window.game.state.plan.charges.push({ id: o, type: 'cut', no: i + 1, base: i * 0.5 }))); }, charges(id)); await press('type cut'); await page.waitForTimeout(800);
      t = await page.evaluate(() => { document.querySelector('[data-act="firenow"]').click(); return performance.now(); });
      await page.waitForFunction(() => window.game.ui.phase === 'plunger', null, { timeout: 180000 });
      end = await now(page); r = await from(page, t, end);
      add(`fire ${id}: from Fire to the plunger, ms`, Math.round(end - t)); add(`fire ${id}: longest picture of the countdown, ms`, r.worst);
      await page.evaluate(() => { const S = window.S; S.go = S.move = S.bang = 0; const g = window.game; (function f() { if (!S.go && g.ui.phase === 'playing') S.go = performance.now(); if (S.go && !S.move && g.view.tick > 0) S.move = performance.now(); if (S.go && !S.bang && g.view.tick >= g.ui.run.fireTick) S.bang = performance.now(); if (!S.bang) requestAnimationFrame(f); }()); });
      await page.keyboard.down('Space'); await page.waitForFunction(() => window.S.bang, null, { timeout: 120000 }); await page.keyboard.up('Space');
      const s = await page.evaluate(() => ({ go: window.S.go, move: window.S.move, bang: window.S.bang })); await page.waitForTimeout(7000);
      r = await from(page, s.go, s.bang + 7000);
      const f = await page.evaluate(([a, b]) => { const l = window.S.gaps.filter((g) => g[0] > a && g[0] < b).map((g) => g[1]).sort((x, y) => x - y); return [l[l.length >> 1], l[Math.floor(l.length * 0.95)]]; }, [s.go, s.bang + 7000]);
      add(`fire ${id}: from the plunger to the first moving picture, ms`, Math.round(s.move - s.go)); add(`fire ${id}: longest picture of the blast, ms`, r.worst); add(`fire ${id}: middle picture of the blast, ms`, Math.round(f[0])); add(`fire ${id}: 95 of 100 pictures under, ms`, Math.round(f[1]));
      await tell(page, `fire ${id}`);
    }
    await page.context().close();
  }
  if (only.includes('leak')) {
    const page = await fresh('harbour', 1); await page.goto(url); await alive(page);
    await page.locator('#menu [data-go="play"]').first().click(); await inGame(page, 'harbour');
    const look = async (k) => {
      await page.waitForTimeout(1500); for (let i = 0; i < 3; i++) await page.cdp.send('HeapProfiler.collectGarbage');
      const { usedSize } = await page.cdp.send('Runtime.getHeapUsage'), g = await page.evaluate(() => ({ ...window.S.gpu(), dom: document.querySelectorAll('*').length })), dom = await page.cdp.send('Memory.getDOMCounters');
      add(`leak ${k}: memory, MB`, Math.round(usedSize / 1048576)); add(`leak ${k}: textures`, g.Texture); add(`leak ${k}: buffers`, g.Buffer); add(`leak ${k}: programs`, g.Program); add(`leak ${k}: contexts`, g.contexts); add(`leak ${k}: listeners`, dom.jsEventListeners); add(`leak ${k}: nodes`, dom.nodes);
    };
    await look('1 harbour'); let i = 2;
    for (const id of ['brick', 'pencil', 'glass', 'drum', 'harbour']) { await page.evaluate((o) => window.menu.back(o), { level: id, job: job(id).id }); await inGame(page, id); await look(`${i++} ${id}`); }
    await page.context().close();
  }
}
await browser?.close();
const table = Object.fromEntries(Object.entries(rows).map(([k, v]) => [k, median(v)]));
writeFileSync(`out/speed/${name}.json`, JSON.stringify({ table, rows }, null, 1));
for (const [k, v] of Object.entries(table)) console.log(`${k.padEnd(70)} ${v}   (${rows[k].join(', ')})`);
