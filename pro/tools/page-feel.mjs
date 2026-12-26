// Everything one holds in the hand, done with a real mouse or finger: charges, brush, saw, screen, plunger, result, buttons.
// Prints the time from the input to the first change one sees and to the first sound, and takes the pictures.
//   node tools/turn.mjs node tools/page-feel.mjs [pc|phone] [--page file.html] [--only place,order,work,plunger,result,buttons]
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url)), mode = process.argv[2] ?? 'pc';
const [width, height] = { pc: [1600, 900], phone: [390, 796] }[mode], touch = mode === 'phone';
const arg = (name) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : null; };
const file = pathToFileURL(arg('--page') ? resolve(arg('--page')) : `${root}../release/drop-it-pro.html`).href, only = arg('--only')?.split(',');
const dir = `${root}out/page`;
mkdirSync(dir, { recursive: true });

const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const errors = [], note = (name, ok, more = '') => { console.log(ok ? 'ok  ' : 'BAD ', name, more); if (!ok) errors.push(`${name} ${more}`); };
let page, cdp, shots = 0;

/** in the page: `probe(look)` waits for the next press and says when the picture and when the sound changed, in ms */
const watch = () => {
  const heard = [];
  window.sounded = () => heard.length;
  const start = AudioScheduledSourceNode.prototype.start;
  for (const c of [AudioBufferSourceNode, OscillatorNode]) { const own = c.prototype.start; c.prototype.start = function (at, ...rest) { if (!this.loop || this.buffer?.duration < 1.5) heard.push(performance.now() + Math.max(0, (at ?? 0) - this.context.currentTime) * 1000); return (own ?? start).call(this, at, ...rest); }; }
  window.probe = (look, types = ['pointerdown']) => new Promise((ok) => {
    const read = new Function(`return (${look})`), first = JSON.stringify(read());
    let t = 0;
    const down = (e) => {
      for (const n of types) removeEventListener(n, down, true);
      t = e.timeStamp;
      const tick = () => { const now = performance.now(), seen = JSON.stringify(read()) !== first; if (seen || now - t > 1500) setTimeout(() => ok({ seen: seen ? Math.round(now - t) : null, heard: heard.some((v) => v >= t) ? Math.round(Math.min(...heard.filter((v) => v >= t)) - t) : null }), 60); else requestAnimationFrame(tick); };
      requestAnimationFrame(tick);
    };
    for (const n of types) addEventListener(n, down, true);
    setTimeout(() => { if (!t) ok({ seen: null, heard: null }); }, 5000); // the press never came: say so, do not wait for ever
  });
};
async function open(query = '', save = null, options = {}) {
  await page?.context().close();
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch, ...options });
  await context.addInitScript(watch);
  if (save) await context.addInitScript((s) => { for (const [k, v] of Object.entries(s)) if (!localStorage.getItem(k)) localStorage.setItem(k, JSON.stringify(v)); }, save);
  page = await context.newPage();
  if (touch) cdp = await context.newCDPSession(page);
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text().slice(0, 300)}`); });
  page.on('pageerror', (e) => errors.push(`page: ${e.stack.slice(0, 500)}`));
  await page.goto(file + query);
  await until(() => window.game && !document.querySelector('#loading') && window.menu.scene === 'off');
  await wait(700);
}
const wait = (ms) => page.waitForTimeout(ms);
const until = (fn, a = null, timeout = 60000) => page.waitForFunction(fn, a, { timeout });
const shot = async (name) => { shots++; await page.screenshot({ path: `${dir}/feel-${mode}-${name}.jpg`, type: 'jpeg', quality: 88 }); };

// ---------------- hands
const send = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
const down = (x, y) => (touch ? send('touchStart', x, y) : page.mouse.move(x, y).then(() => page.mouse.down()));
const move = (x, y) => (touch ? send('touchMove', x, y) : page.mouse.move(x, y));
const up = () => (touch ? send('touchEnd') : page.mouse.up());
async function glide([x0, y0], [x1, y1], steps = 12, ms = 14) { for (let i = 1; i <= steps; i++) { await move(x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * i) / steps); await wait(ms); } }
async function middle(selector) {
  const el = page.locator(selector).filter({ visible: true }).first();
  await el.waitFor({ state: 'visible', timeout: 8000 });
  await el.scrollIntoViewIfNeeded();
  await wait(60);
  const b = await el.boundingBox();
  return [b.x + b.width / 2, b.y + b.height / 2];
}
async function press(selector, hold = 40) { const [x, y] = await middle(selector); await down(x, y); await wait(hold); await up(); await wait(60); }
const act = (a) => press(`[data-act="${a}"]`);
const times = [];
/** the press, and how fast the page answers: both under 100 ms */
async function measured(name, look, doing, types) {
  const answer = page.evaluate(([l, t]) => window.probe(l, t), [look, types]);
  await wait(30);
  await doing();
  const r = await answer;
  times.push([name, r]);
  note(`${name}: seen and heard within 100 ms`, r.seen !== null && r.seen <= 100 && r.heard !== null && r.heard <= 100, `${r.seen} ms, ${r.heard} ms`);
}
const plan = async (id) => { await page.locator('#plan').scrollIntoViewIfNeeded(); return page.evaluate((i) => window.game.planView.toPage(i), id); };
const house = (id) => page.evaluate((i) => { const m = window.game.view.building, o = m.members.get(i), b = m.bodies[o.body].pos; return window.game.toScreen([b[0], m.levels[o.floor] + 1.1, b[2]]); }, id);
const charges = () => page.evaluate(() => [...new Set(window.game.state.plan.charges.map((c) => c.id))].sort());
const pace = (ms) => page.evaluate((ms) => new Promise((ok) => { const t = []; const f = (now) => { t.push(now); if (now - t[0] < ms) requestAnimationFrame(f); else { const d = t.slice(1).map((v, i) => v - t[i]); ok({ fps: Math.round((1000 * d.length) / (now - t[0])), longest: Math.round(Math.max(...d)) }); } }; requestAnimationFrame(f); }), ms);
const N = 'window.game.state.plan.charges.length';

const parts = {
  // ------------------------------------------------------------ 1: the charge in the hand
  async place() {
    await open('?level=harbour', { 'dropit-pro-story': { tutor: 3, shots: {} } });
    await act('step charges');
    await wait(1100);
    await page.evaluate(() => { const g = window.game; g.state.plan.charges = []; g.state.save(); });
    await wait(300);
    const a = await plan('B3-0');
    if (!touch) { await move(a[0] + 2, a[1] + 1); await wait(250); note('the part under the mouse lights up', await page.evaluate(() => window.game.hand.aim) === 'B3-0'); await shot('place-hover'); }
    await measured('a charge on the plan', N, async () => { await down(...a); await wait(60); if (touch) await shot('place-finger'); await up(); });
    note('one click, one charge', (await charges()).join() === 'B3-0', (await charges()).join());
    await measured('and off again', N, async () => { await down(...a); await wait(40); await up(); });
    note('a second click takes it off', !(await charges()).length);
    // the crew
    const e = await plan('E4-0');
    await down(...e); await wait(40); await up();
    note('a worker is on the way with it', await page.evaluate(() => window.game.rigs.waiting().length === 1 && window.game.crew.busy));
    await wait(330); await shot('place-crew');
    const t0 = Date.now(); await until(() => !window.game.rigs.waiting().length); note('and it is on within 1.5 s', Date.now() - t0 < 1100, `${Date.now() - t0 + 430} ms`);
    await wait(150); await shot('place-fixed'); await wait(700);
    { // from near
      await down(...a); await wait(40); await up(); await wait(900);
      await page.evaluate(() => { const g = window.game, b = g.view.building.bodies[g.view.building.members.get('B3-0').body].pos; g.view.jump({ position: [b[0] + 5, 4.6, b[2] + 8], target: [b[0] + 0.4, 0.9, b[2]] }, 0.01); });
      await wait(900); await shot('place-near');
      const c = await plan('B2-0'); await down(...c); await wait(40); await up(); await wait(420); await shot('place-near-run');
      await page.evaluate(() => { const g = window.game; g.state.plan.charges = []; g.state.save(); }); await act('floor 0'); await wait(1300);
    }
    // along a row
    await down(...await plan('A4-0'));
    await glide(await plan('A4-0'), await plan('F4-0'), 14);
    await shot('place-row');
    await up();
    note('a drag along the row charges the row', (await charges()).join() === 'A4-0,B4-0,C4-0,D4-0,E4-0,F4-0', (await charges()).join());
    await wait(700);
    await page.evaluate(() => document.querySelector('[data-act="undo"]:not(:disabled)').click());
    note('one undo takes the whole row back', !(await charges()).length);
    // on the building itself
    const h = await house('C3-0');
    if (!touch) { await move(...h); await wait(250); await shot('place-house-hover'); }
    await measured('a charge on the building', N, async () => { await down(...h); await wait(50); await up(); }, touch ? ['pointerup'] : undefined);
    note('it sits on the part under the pointer', (await charges()).join() === 'C3-0', (await charges()).join());
    const want = touch ? ['B2-0', 'C2-0', 'C1-0'] : ['A2-0', 'B2-0', 'C2-0'], row = []; // on the phone A2 lies beside the screen
    for (const id of want) row.push(await house(id));
    await down(...row[0]); await glide(row[0], row[1]); await glide(row[1], row[2]); await wait(30); await shot('place-house-row'); await up();
    const done = await charges();
    note('a drag over the building charges the row', want.every((id) => done.includes(id)), `${done}`);
    await wait(800); await shot('place-house-done');
    // beside the parts the camera still turns
    const before = await page.evaluate(() => window.game.view.camera.position.toArray()), n = (await charges()).length;
    const free = touch ? [40, 250] : [420, 360]; await down(...free); await glide(free, [free[0] + 60, free[1] + 8]); await up(); await wait(100);
    const after = await page.evaluate(() => window.game.view.camera.position.toArray());
    note('a drag beside the parts turns the camera', Math.hypot(...after.map((v, i) => v - before[i])) > 1 && (await charges()).length === n);
    // the box from the free paper
    const [p0, p1] = [await plan('A1-0'), await plan('F4-0')];
    await down(p0[0] - (touch ? 14 : 18), p0[1] - (touch ? 14 : 18)); await glide([p0[0] - 14, p0[1] - 14], [p1[0] + 12, p1[1] + 12], 16); await shot('place-box'); await up();
    note('a box takes the whole floor', (await charges()).length >= 20, `${(await charges()).length}`);
    await wait(900); await shot('place-all');
    { const p = await pace(1500); note('at least 60 pictures per second while the crew runs', p.fps >= 60, `${p.fps}, longest pause ${p.longest} ms`); }
    const t1 = Date.now(); await until(() => !window.game.rigs.waiting().length); note('the whole floor is done', Date.now() - t1 < 6000, `${Date.now() - t1 + 2400} ms`); await wait(500); await shot('place-all-done');
    const p = await pace(1500);
    note('at least 60 pictures per second with every part charged', p.fps >= 60, `${p.fps}, longest pause ${p.longest} ms`);
  },
  // ------------------------------------------------------------ 2: the order
  async order() {
    await open('?level=harbour', { 'dropit-pro-story': { tutor: 3, shots: {} } });
    await act('step charges');
    await wait(900);
    await page.evaluate(() => { const g = window.game; g.state.plan.charges = g.view.building.members && [...g.view.building.members.values()].filter((m) => m.kind === 'column' && m.floor === 0).map((m) => ({ id: m.id, type: 'cut', base: 0 })); g.state.plan.stroke = null; g.state.save(); });
    await act('brush');
    await wait(500);
    const [a, b, c] = [await plan('B1-0'), await plan('C3-0'), await plan('F3-0')];
    await down(...a); await wait(40);
    await measured('the brush shows the order it draws', "document.querySelector('#timeline')?.innerHTML", async () => { await move(a[0] + 24, a[1] + 14); await wait(20); await move(a[0] + 40, a[1] + 26); }, [touch ? 'touchmove' : 'pointermove']);
    await glide([a[0] + 40, a[1] + 26], b, 14); await glide(b, c, 14);
    note('nothing is painted before the hand lets go', await page.evaluate(() => window.game.state.plan.charges.every((o) => o.base === 0)));
    const p = await pace(900);
    note('at least 60 pictures per second while the light runs', p.fps >= 60, `${p.fps}, longest pause ${p.longest} ms`);
    const n = await page.evaluate(() => window.sounded()); await wait(900);
    note('one hears the rhythm while drawing', await page.evaluate((k) => window.sounded() - k, n) > 3);
    await shot('order-draw');
    await up(); await wait(80);
    note('let go: painted', await page.evaluate(() => new Set(window.game.state.plan.charges.map((o) => o.base)).size) > 3);
    await wait(200);
    await page.evaluate(() => { window.game.ui.play = null; });
    await wait(60);
    await measured('play order', '!!window.game.ui.play', () => act('playorder'), ['pointerup']);
    await wait(500); await shot('order-play');
    await wait(3200);
    note('and it ends by itself', await page.evaluate(() => window.game.ui.play === null));
  },
  // ------------------------------------------------------------ 3: prepare and protect
  async work() {
    await open('?level=harbour', { 'dropit-pro-story': { tutor: 3, shots: {} } });
    await act('step prepare');
    await wait(1100);
    const prep = 'window.game.state.plan.prep.length';
    await press('[data-act^="preview K1"]'); await wait(200); await shot('work-preview');
    await measured('weaken the core', prep, () => act('doit'), ['pointerup']);
    await wait(230); await shot('work-saw'); await wait(700); await shot('work-sawn');
    await press('[data-act^="preview W"]').catch(() => press('[data-act^="preview S"]'));
    await measured('take a part out', prep, () => act('doit'), ['pointerup']);
    await wait(160); await shot('work-out');
    await page.evaluate(() => { const g = window.game; g.state.plan.charges = [...g.view.building.members.values()].filter((m) => m.kind === 'column' && m.floor === 0).map((m) => ({ id: m.id, type: 'cut', base: 0 })); g.state.save(); });
    await act('step protect'); await wait(1200);
    const has = (k) => `window.game.state.protect.${k}`;
    await measured('wrap', has('wrap'), () => act('toggle wrap'), ['pointerup']); await wait(260); await shot('work-wrap');
    await wait(900); await shot('work-wrapped');
    await measured('screen', has('screen'), () => act('toggle screen'), ['pointerup']); await wait(180); await shot('work-screen');
    await wait(600);
    await measured('water', has('water'), () => act('toggle water'), ['pointerup']); await wait(480); await shot('work-water');
    const p = await pace(500);
    note('at least 60 pictures per second at work', p.fps >= 60, `${p.fps}, longest pause ${p.longest} ms`);
  },
  // ------------------------------------------------------------ 4: siren, countdown, plunger
  async plunger() {
    await open('?level=harbour', { 'dropit-pro-story': { tutor: 3, shots: {} } });
    await page.evaluate(() => { window.game.state.protect.street = true; window.game.state.save(); });
    await act('step fire'); await wait(300);
    await measured('the siren', 'window.game.ui.phase', () => act('clear'), ['pointerup']);
    await wait(2600); await shot('plunger-count');
    await page.keyboard.press('Enter'); await wait(60);
    note('the first time the countdown runs to its end', await page.evaluate(() => window.game.ui.phase) === 'count');
    await until(() => window.game.ui.phase === 'plunger'); await wait(400); await shot('plunger-up');
    const b = await page.locator('#handle').first().boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2, at = "document.querySelector('#plunger').style.getPropertyValue('--at')";
    await down(x, y); await wait(40);
    await measured('the plunger gives way', at, async () => { await move(x, y + 12); await wait(16); await move(x, y + 26); }, [touch ? 'touchmove' : 'pointermove']);
    await glide([x, y + 26], [x, y + 62], 8); await wait(120); await shot('plunger-half');
    note('half way is not enough', await page.evaluate(() => window.game.ui.phase) === 'plunger');
    await up(); await wait(500);
    note('let go: it comes back up', Number(await page.evaluate(at)) < 0.05);
    const listen = () => page.evaluate(() => { window.t0 = null; window.quiet = new Promise((ok) => { const look = () => { const u = window.game.ui; if (u.phase === 'playing') { window.t0 ??= performance.now(); if (u.tick >= u.runDamage.blastTick) { ok(Math.round(performance.now() - window.t0)); return; } } requestAnimationFrame(look); }; look(); }); });
    await listen();
    await down(x, y); await glide([x, y], [x, y + 100], 14); await up(); // 100 of 112 px, then let go: it snaps in
    const quiet = await page.evaluate(() => window.quiet);
    note('a silence before the blast: the film shows the charges first', quiet > 350 && quiet < 1230, `${quiet} ms`);
    await wait(120); await shot('plunger-blast');
    await until(() => window.game.ui.phase === 'done'); await wait(1300); await shot('result-miss');
    if (!touch) { // Space held from the countdown on fires as soon as the plunger is there
      await act('change'); await wait(300); await act('step fire'); await wait(300); await act('clear'); await wait(200); await listen(); await page.keyboard.down('Space');
      await until(() => window.game.ui.phase === 'playing', null, 9000); await page.keyboard.up('Space'); note('Space held early fires', true);
      const again = await page.evaluate(() => window.quiet); note('the second try: only a heartbeat', again > 350 && again < 650, `${again} ms`);
      await until(() => window.game.ui.phase === 'done'); await wait(1300);
    }
    // the second try: one key or one tap
    await act('change'); await wait(300); await act('step fire'); await wait(300); await act('clear'); await wait(500); await shot('plunger-skip');
    const t = Date.now(); if (touch) { await down(195, 250); await up(); } else await page.keyboard.press('Space');
    await until(() => window.game.ui.phase === 'plunger'); note('the second time one key or tap skips the countdown', Date.now() - t < 1500, `${Date.now() - t} ms`);
  },
  // ------------------------------------------------------------ 5: the result
  async result() {
    const cases = {
      three: () => { const s = window.game.state; s.protect.street = true; s.plan.prep = ['K1-0', 'K2-0'].map((id) => ({ id, action: 'weaken' })); const seen = new Set(); s.plan.charges = s.plan.charges.filter((c) => !/^F[14]-/.test(c.id) && !seen.has(c.id) && seen.add(c.id)); },
      up: () => { const s = window.game.state; s.protect.street = true; s.plan.charges = s.plan.charges.slice(0, 2); },
    };
    for (const [name, set] of Object.entries(cases)) {
      await open('?level=harbour', { 'dropit-pro-story': { tutor: 3, shots: { 'harbour:footprint': 1 } } });
      await page.evaluate(set); await page.evaluate(() => window.game.state.save());
      if (name === 'three') { await act('step charges'); await wait(900); await act('brush'); await wait(400); const [a, b] = [await plan('C2-0'), await plan('F2-0')]; await down(a[0] + 12, a[1] + 12); await glide([a[0] + 12, a[1] + 12], b, 10); await up(); await wait(200); await act('step protect'); await wait(200); if (await page.evaluate(() => !window.game.state.protect.wrap)) await act('toggle wrap'); }
      await act('step fire'); await wait(200); await act('clear'); await wait(400);
      if (touch) { await down(195, 250); await up(); } else await page.keyboard.press('Space');
      await until(() => window.game.ui.phase === 'plunger'); await wait(300);
      const b = await page.locator('#handle').first().boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2;
      await page.evaluate(() => { window.seen = new Promise((ok) => { const f = () => { if (window.game.ui.phase !== 'done') return requestAnimationFrame(f); const t = performance.now(), v = document.querySelector('.verdict'), r = v?.getBoundingClientRect(); ok({ text: v?.textContent, on: !!r && r.top > 0 && r.bottom < innerHeight, red: !!document.querySelector('#tray .btn.red') }); }; f(); }); });
      await down(x, y); await glide([x, y], [x, y + 150], 12); await up();
      const seen = await page.evaluate(() => window.seen);
      note(`${name}: the sentence is there in the first picture`, seen.text?.length > 8 && seen.on && seen.red, seen.text);
      await wait(240); await shot(`result-${name}-stars`);
      const t = Date.now(); await until(() => document.querySelector('.score .pay').textContent === document.querySelector('tr.total td:last-child').textContent && document.querySelectorAll('.score .stars i')[2].style.opacity === '');
      note(`${name}: stars and money are done within a second`, Date.now() - t + 240 < 1300, `${Date.now() - t + 240} ms, ${await page.evaluate(() => window.game.ui.result.stars)} stars`);
      await wait(600); await shot(`result-${name}`);
      await measured(`${name}: go on at once`, 'window.game.ui.step', () => act('change'), ['pointerup']);
    }
  },
  // ------------------------------------------------------------ 6: every button of every sheet: over it, down, up
  async buttons() {
    await open('?level=harbour', { 'dropit-pro-story': { tutor: 3, shots: {} } });
    const worst = { over: [0, ''], down: [0, ''], 'down, heard': [0, ''], up: [0, ''] }, bad = [];
    let count = 0;
    const look = (sel) => `(() => { const e = [...document.querySelectorAll('${sel}')].find((o) => o.getClientRects().length), c = e && getComputedStyle(e); return c && [c.transform, c.filter, c.boxShadow, c.backgroundColor, c.translate].join(); })()`;
    for (const sheet of ['job', 'look', 'prepare', 'charges', 'protect', 'fire']) {
      await act(`step ${sheet}`); await wait(700);
      const acts = await page.evaluate(() => [...document.querySelectorAll('#desk button[data-act],#top button[data-act],#floors button[data-act]')].filter((b) => !b.disabled && b.getClientRects().length).map((b) => b.dataset.act));
      for (const a of new Set(acts)) {
        const sel = `[data-act="${a}"]`, [x, y] = await middle(sel).catch(() => []);
        if (x === undefined || x < 2 || y < 2 || x > width - 2 || y > height - 2 || !await page.evaluate(([s, px, py]) => !!document.elementFromPoint(px, py)?.closest(s), [sel, x, y])) continue;
        count++;
        const ask = async (what, types, doing, seen = true) => {
          const answer = page.evaluate(([l, t]) => window.probe(l, t), [look(sel), types]); await wait(12); await doing();
          const r = await answer;
          for (const [k, v] of seen ? [[what, r.seen], ...(what === 'down' ? [['down, heard', r.heard]] : [])] : [[what, r.heard]]) { if (v === null || v > 100) bad.push(`${sheet}/${a} ${k}: ${v}`); else if (v > worst[k][0]) worst[k] = [v, `${sheet}/${a}`]; }
        };
        const now = await page.evaluate((s) => /now|on/.test(document.querySelector(s).className), sel);
        if (!touch) { await move(4, height / 2); await wait(140); if (!now) await ask('over', ['pointerover'], () => move(x, y)); else await move(x, y); await wait(130); }
        await ask('down', ['pointerdown'], () => (touch ? down(x, y) : page.mouse.down()));
        // off the button before letting go: nothing is done
        if (touch) await move(x, y > 400 ? y - 120 : y + 160); else await move(x > width / 2 ? 3 : width - 3, height / 2); await up(); await wait(30);
      }
    }
    for (const a of ['step charges', 'type push', 'brush', 'wavemode along', 'step protect', 'toggle screen', 'step look', 'xray']) { const r = page.evaluate(([l, t]) => window.probe(l, t), ['1', ['pointerup']]); await wait(12); await act(a); const v = (await r).heard; if (v === null || v > 100) bad.push(`${a} up: ${v}`); else if (v > worst.up[0]) worst.up = [v, a]; }
    for (const [k, [v, at]] of Object.entries(worst)) if (!touch || k !== 'over') console.log(`     slowest answer, ${k}: ${v} ms (${at})`);
    note(`${count} buttons answer within 100 ms`, !bad.length && count > 30, bad.join('; ').slice(0, 900));
    await act('step charges'); await wait(700); if (!touch) { const [x, y] = await middle('[data-act="type push"]'); await move(x, y); await wait(200); await shot('buttons-hover'); await page.mouse.down(); await wait(120); await shot('buttons-press'); await page.mouse.up(); }
  },
  // ------------------------------------------------------------ for people who asked for less motion, and with the sound off
  async calm() {
    await open('?level=harbour', { 'dropit-pro-story': { tutor: 3, shots: { 'harbour:footprint': 1 } } }, { reducedMotion: 'reduce' });
    const moving = () => page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length);
    await page.evaluate(() => { const g = window.game; g.state.plan.charges = []; g.state.protect.street = true; g.state.save(); });
    await act('step charges'); await wait(900);
    await down(...await plan('B3-0')); await wait(40); await up(); await wait(60);
    note('calm: the charge is on at once, nobody runs', await page.evaluate(() => window.game.state.plan.charges.length === 1 && !window.game.rigs.waiting().length && !window.game.crew.busy));
    await act('mute'); await wait(100); const n = await page.evaluate(() => window.sounded());
    await down(...await plan('C3-0')); await wait(40); await up(); await act('step prepare'); await act('step fire'); await act('clear'); await wait(400);
    note('muted: nothing of the hand sounds', await page.evaluate((k) => window.game.state.settings.muted && window.sounded() - k, n) < 40);
    if (touch) { await down(195, 250); await up(); } else await page.keyboard.press('Space');
    await until(() => window.game.ui.phase === 'plunger'); await wait(200);
    note('calm: nothing moves by itself on the sheets', await moving() === 0);
    const b = await page.locator('#handle').first().boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2;
    await down(x, y); await glide([x, y], [x, y + 150], 10); await up();
    await until(() => window.game.ui.phase === 'done'); await wait(120);
    note('calm: the result stands there finished', await moving() === 0 && await page.evaluate(() => document.querySelector('.score .pay').textContent === document.querySelector('tr.total td:last-child').textContent));
    await shot('calm-result');
  },
};

try {
  for (const [name, fn] of Object.entries(parts)) if (!only || only.includes(name)) { console.log(`--- ${name}`); await fn(); }
} catch (e) {
  errors.push(`stopped: ${e.stack.slice(0, 700)}`);
  await page?.screenshot({ path: `${dir}/feel-${mode}-zz-stopped.jpg`, type: 'jpeg' }).catch(() => {});
} finally {
  await browser.close();
}
console.log('\nfrom the press to the first change, and to the first sound (ms):');
for (const [name, r] of times) console.log(`  ${name.padEnd(34)} ${String(r.seen).padStart(5)} ${String(r.heard).padStart(5)}`);
console.log(errors.length ? `ERRORS:\n${[...new Set(errors)].join('\n')}` : 'no errors', `\n${shots} pictures: ${dir}/feel-${mode}-*.jpg`);
if (errors.length) process.exitCode = 1;
