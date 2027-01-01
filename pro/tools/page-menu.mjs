// The start screen, the contract board in the city and the way into a job and back, with a real mouse, keys and fingers.
//   node tools/turn.mjs node tools/page-menu.mjs [pc|wide|phone|side] [--page file.html]
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url)), mode = process.argv[2] ?? 'pc';
const SIZES = { pc: [1600, 900], wide: [1920, 1080], phone: [390, 796], side: [796, 390] };
const [width, height] = SIZES[mode], touch = mode === 'phone' || mode === 'side';
const own = process.argv.indexOf('--page'), file = pathToFileURL(own > 0 ? resolve(process.argv[own + 1]) : `${root}../release/drop-it-pro.html`).href;
const dir = `${root}out/page`;
mkdirSync(dir, { recursive: true });

const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const errors = [], note = (name, ok, more = '') => { console.log(ok ? 'ok  ' : 'BAD ', name, more); if (!ok) errors.push(`${name} ${more}`); };
let n = 0, clicks = 0, page;

/** every context that was ever made, to see which ones still hold memory on the graphics card */
const watch = () => {
  const make = HTMLCanvasElement.prototype.getContext, all = window.contexts = [];
  HTMLCanvasElement.prototype.getContext = function (kind, ...rest) { const c = make.call(this, kind, ...rest); if (/webgl/.test(kind) && c && !all.includes(c)) all.push(c); return c; };
};
async function open(query = '', save = null) {
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch });
  await context.addInitScript(watch);
  if (save) await context.addInitScript((s) => { if (!localStorage.getItem('dropit-pro-1')) localStorage.setItem('dropit-pro-1', s); }, JSON.stringify(save));
  page = await context.newPage();
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text().slice(0, 300)}`); });
  page.on('pageerror', (e) => errors.push(`page: ${e.stack.slice(0, 500)}`));
  await page.goto(file + query);
}
const wait = (ms) => page.waitForTimeout(ms);
const shot = async (name) => { n++; await page.screenshot({ path: `${dir}/menu-${mode}-${name}.jpg`, type: 'jpeg', quality: 88 }); };
const until = (fn, arg = null, timeout = 30000) => page.waitForFunction(fn, arg, { timeout });
const scene = (name) => until((s) => window.menu?.scene === s && !window.menu.busy, name);

/** what is really under the finger: a covered, cut off or too small button is a bug */
async function press(selector) {
  const el = page.locator(selector).filter({ visible: true }).first();
  await el.waitFor({ state: 'visible', timeout: 8000 });
  await el.scrollIntoViewIfNeeded();
  await wait(60);
  const r = await el.evaluate((e) => {
    const b = e.getBoundingClientRect(), top = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
    return { x: b.left + b.width / 2, y: b.top + b.height / 2, h: b.height, out: b.left < -1 || b.top < -1 || b.right > innerWidth + 1 || b.bottom > innerHeight + 1, covered: top && !e.contains(top) ? `${top.tagName}#${top.id}.${top.className}` : null };
  });
  if (r.covered) errors.push(`${selector} is covered by ${r.covered}`);
  if (r.out) errors.push(`${selector} is cut off`);
  if (touch && r.h < 43.5) errors.push(`${selector} is only ${r.h.toFixed(0)} px high`);
  clicks++;
  if (touch) await page.touchscreen.tap(r.x, r.y); else { await page.mouse.move(r.x, r.y, { steps: 3 }); await page.mouse.down(); await wait(40); await page.mouse.up(); }
}
const go = (what) => press(`#menu [data-go="${what}"]`);
/** all buttons of the menu on the screen: none cut off, none over another */
async function tidy(name) {
  const bad = await page.evaluate(() => {
    const list = [...document.querySelectorAll('#menu .btn,#menu .tag,#menu .tab')].filter((b) => b.getClientRects().length && !b.closest('.page,#settings')).map((b) => ({ t: b.textContent.trim().slice(0, 20), r: b.getBoundingClientRect() })), out = [];
    for (const { t, r } of list) if (r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight) out.push(`${t} is cut off`);
    list.forEach((a, i) => list.slice(i + 1).forEach((b) => { if (a.r.left < b.r.right - 1 && b.r.left < a.r.right - 1 && a.r.top < b.r.bottom - 1 && b.r.top < a.r.bottom - 1) out.push(`${a.t} lies on ${b.t}`); }));
    for (const p of document.querySelectorAll('#menu .paper,#menu .page')) if (p.getClientRects().length && p.scrollWidth > p.clientWidth + 1) out.push(`${p.id || p.className} is too wide`);
    return out;
  });
  note(`${name}: nothing cut off, nothing covered`, !bad.length, bad.join('; '));
}
/** pictures per second over a while, and the longest pause */
const pace = (ms) => page.evaluate((ms) => new Promise((ok) => { const t = []; const f = (now) => { t.push(now); if (now - t[0] < ms) requestAnimationFrame(f); else { const d = t.slice(1).map((v, i) => v - t[i]); ok({ fps: Math.round((1000 * d.length) / (now - t[0])), longest: Math.round(Math.max(...d)) }); } }; requestAnimationFrame(f); }), ms);
const memory = () => page.evaluate(() => ({ made: window.contexts.length, held: window.contexts.filter((c) => !c.isContextLost()).length, canvases: document.querySelectorAll('#cityhold canvas').length }));

try {
  // ------------------------------------------------------------ a new player: Play, skip the training, the nephew's plan, the first boom
  let t0 = Date.now();
  const since = () => ((Date.now() - t0) / 1000).toFixed(1);
  await open();
  await page.locator('#play').waitFor();
  console.log('     buttons after', since(), 's');
  await until(() => document.querySelector('.city.seen'));
  const first = Number(since());
  note('the living city within 10 s, smooth from then on (the photo is there at once: page-start.mjs)', first <= 10, `${first} s`);
  // someone who presses at once
  await press('#play');
  await until(() => window.game && !document.body.classList.contains('menu'));
  console.log('     in the training after', since(), 's');
  await press('#skipschool');
  await until(() => !document.body.classList.contains('school') && window.game?.ui.step === 'job' && !window.menu.busy);
  console.log('     training skipped, in the first job after', since(), 's');
  await press('[data-act="step charges"]');
  await page.evaluate(() => { for (const id of ['C2-0']) { window.game.hand.start(id); window.game.hand.end(); } });
  await press('[data-act="firenow"]');
  await until(() => window.game.ui.phase === 'plunger');
  await wait(400); // the plunger rises into its place
  if (touch) {
    const cdp = await page.context().newCDPSession(page), b = await page.locator('#handle').boundingBox(), send = (type, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: b.x + b.width / 2, y }] });
    await send('touchStart', b.y + 20);
    for (let i = 1; i <= 8; i++) { await send('touchMove', b.y + 20 + i * 19); await wait(16); }
    await wait(400); await send('touchEnd');
  } else { await page.keyboard.down('Space'); await wait(800); await page.keyboard.up('Space'); }
  await until(() => window.game.ui.phase === 'playing' && window.game.ui.tick >= (window.game.ui.runDamage?.blastTick ?? 0));
  const boom = Number(since());
  note('first boom without the training: at most 4 clicks, the charges and 26 s', clicks <= 4 && boom <= 26, `${clicks} clicks and the plunger, ${boom} s`);
  await until(() => window.game.ui.phase === 'done');
  await until(() => window.menu.scene === 'off');
  let m = await memory();
  const city = touch ? 0 : 1; // a computer keeps the city asleep behind the game, a phone has no room for it
  note(touch ? 'the closed menu holds nothing on the graphics card' : 'the closed menu keeps one sleeping city', m.held === 1 + city && m.canvases === city, JSON.stringify(m));

  // ------------------------------------------------------------ back to the city from the result
  await wait(1500);
  await shot('result');
  t0 = Date.now();
  await press('#cityBtn');
  await scene('board');
  console.log('     back in the city after', since(), 's');
  await wait(2000);
  await shot('board');
  await tidy('board');

  // each building: by its name, by the house itself, by swipe
  for (const id of ['harbour', 'brick', 'pencil', 'glass', 'street']) {
    await go(`house ${id}`);
    await wait(1900);
    await shot(`house-${id}`);
    await tidy(id);
    const info = await page.evaluate(() => ({ title: document.querySelector('#contract h2').textContent, why: document.querySelector('#contract .why')?.textContent }));
    note(`contract of ${info.title}`, id === 'harbour' ? !info.why : /Win the goal star/.test(info.why ?? ''), info.why ?? '');
    await go('board');
    await wait(1600);
  }
  const roof = await page.evaluate(() => window.menu.city.above('brick'));
  if (touch) await page.touchscreen.tap(roof[0], roof[1] + 40); else { await page.mouse.move(roof[0], roof[1] + 40, { steps: 5 }); await wait(500); await shot('hover'); await page.mouse.click(roof[0], roof[1] + 40); }
  await scene('house');
  note('a click on the house itself opens its contract', await page.evaluate(() => document.querySelector('#contract h2').textContent) === 'Brick House');
  await wait(1500);
  { // a swipe to the left: the next building
    const y = height * (mode === 'phone' ? 0.3 : 0.7), x = width * (touch ? 0.38 : 0.4);
    if (touch) {
      const cdp = await page.context().newCDPSession(page), send = (type, px) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: px, y }] });
      await send('touchStart', x); for (let i = 1; i <= 6; i++) { await send('touchMove', x - i * 18); await wait(16); } await send('touchEnd');
    } else { await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x - 160, y, { steps: 6 }); await page.mouse.up(); }
    await wait(300);
    note('a swipe goes to the next building', await page.evaluate(() => document.querySelector('#contract h2').textContent) === 'Pencil Office');
  }

  // ------------------------------------------------------------ settings, saved
  await go('board'); await go('start'); await go('settings');
  await wait(1800);
  await shot('settings');
  await tidy('settings');
  await press('#settings [data-go="slow"]');
  await press('#settings [data-go="mute"]');
  await press('#settings #volume');
  const kept = await page.evaluate(() => ({ ...window.game.state.settings }));
  note('settings: slow motion off, volume moved (that switches the sound on again)', !kept.slow && kept.volume > 0.3 && kept.volume < 0.7 && !kept.muted, JSON.stringify(kept));
  for (const g of ['low', 'middle', 'high']) {
    await press(`#settings [data-go="graphics ${g}"]`);
    await until((g) => window.menu.city?.stats.grade === g && document.querySelectorAll('.city').length === 1 && document.querySelector('.city.seen'), g === 'low' ? 'light' : g);
    await wait(1800);
    const p = await pace(1500);
    console.log(`     city ${g}:`, JSON.stringify({ ...p, ...await page.evaluate(() => { const { calls, triangles } = window.menu.city.stats, r = window.menu.city.renderer; return { calls, triangles, pixels: [r.domElement.width, r.domElement.height], shadow: r.shadowMap.enabled }; }) }));
    note(`${g}: at least 60 pictures per second`, p.fps >= 60, `${p.fps}`);
  }
  await press('#settings [data-go="graphics auto"]');
  await press('#settings [data-go="ask"]');
  await wait(300);
  await shot('reset');
  await press('#settings [data-go="keep"]');
  await press('#settings footer .btn');

  // ------------------------------------------------------------ reload: Continue
  await page.reload();
  await page.locator('#play').waitFor();
  const text = await page.locator('#play').textContent();
  note('after a reload: Continue and the name of the job', /Continue/.test(text) && /Fold it in/.test(text), text);
  await until(() => document.querySelector('.city.seen'));
  await wait(3500);
  await shot('start');
  await tidy('start');
  const p = await pace(2500);
  note('start screen: at least 60 pictures per second', p.fps >= 60, `${p.fps}, longest pause ${p.longest} ms`);
  t0 = Date.now();
  await press('#play');
  await wait(850); await shot('fade');
  await scene('off');
  console.log('     Continue: in the job after', since(), 's');
  await page.context().close();

  // ------------------------------------------------------------ a player with stars: stamps, best results, the next house through the city
  await open('', { level: 'harbour', job: 'footprint', plans: {}, protect: {}, stars: { 'harbour:footprint': 3, 'harbour:carpark': 1, 'brick:footprint': 2 }, best: { 'harbour:footprint': { stars: 3, pay: 25600, charges: 16 } } });
  await until(() => document.querySelector('.city.seen'));
  await wait(600);
  await go('board'); await wait(1700); await shot('board-stars');
  await go('house harbour'); await wait(1900); await shot('done');
  await go('job carpark'); await wait(400);
  note('the second job has its own sheet', /car park/.test(await page.locator('#contract .words').textContent()));
  await go('next'); await wait(1900); await shot('brick-open');
  await go('take');
  await scene('off');
  note('into another house', await page.evaluate(() => window.game.level.id === 'brick' && window.game.state.job.id === 'away'), await page.evaluate(() => window.game.state.key));
  await wait(1700); await shot('brick-game');
  await page.evaluate(() => { window.game.ui.result = null; window.menu.back({ level: 'pencil', job: 'strip' }); });
  await until(() => window.game?.level.id === 'pencil' && window.menu.scene === 'off' && !window.menu.busy);
  m = await memory();
  note('three houses later: still one game, and the city', m.held === 1 + city && m.canvases === city, JSON.stringify(m));
  await page.context().close();

  // ------------------------------------------------------------ keys only
  if (!touch) {
    await open();
    await until(() => document.querySelector('.city.seen'));
    await wait(3200);
    const key = async (k, ms = 250) => { await page.keyboard.press(k); await wait(ms); };
    for (let i = 0; i < 6 && !await page.evaluate(() => document.activeElement?.dataset.go === 'board'); i++) await key('ArrowDown'); // past How to play and Chaos mode
    await shot('keys-start');
    note('keys: the focus can be seen', await page.evaluate(() => document.activeElement?.dataset.go === 'board' && document.activeElement.matches(':focus-visible')), await page.evaluate(() => document.activeElement?.outerHTML.slice(0, 80)));
    await key('Enter', 1800);
    await key('ArrowRight', 400);
    await shot('keys-board');
    await key('Enter', 1800);
    note('keys: a closed house', /Brick/.test(await page.locator('#contract h2').textContent()));
    await key('ArrowLeft', 1700);
    await shot('keys-house');
    await key('Escape', 1500);
    note('keys: Esc goes back', await page.evaluate(() => window.menu.scene) === 'board');
    await key('Enter', 1800);
    await key('Enter');
    await scene('off');
    note('keys: from the start into a job', await page.evaluate(() => window.game.ui.step) === 'job');
    await wait(1600);
    await key('ArrowDown'); await shot('keys-game');
    note('keys: the first arrow finds the red button', await page.evaluate(() => document.activeElement?.dataset.act) === 'step charges');
    await key('Escape');
    await scene('board');
    note('keys: Esc leads back to the city', true);
    await page.context().close();
  }

  // ------------------------------------------------------------ the direct ways stay
  await open('?level=glass&open=1');
  await until(() => window.game && !document.querySelector('#loading'));
  note('a direct link skips the menu', await page.evaluate(() => window.menu.scene === 'off' && window.game.level.id === 'glass' && document.elementFromPoint(innerWidth * 0.6, 300).id === 'view'));
} catch (e) {
  errors.push(`stopped: ${e.message.slice(0, 600)}`);
  await page?.screenshot({ path: `${dir}/menu-${mode}-zz-stopped.jpg`, type: 'jpeg' }).catch(() => {});
} finally {
  await browser.close();
}
console.log(errors.length ? `ERRORS:\n${[...new Set(errors)].join('\n')}` : 'no errors', `\n${n} pictures: ${dir}/menu-${mode}-*.jpg`);
if (errors.length) process.exitCode = 1;
