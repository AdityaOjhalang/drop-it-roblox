// Plays the built page with real mouse moves, keys and touches, and takes a picture of every step.
//   node tools/turn.mjs node tools/page-play.mjs [pc|phone|wide|side] [--quick]
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const mode = process.argv[2] ?? 'pc', quick = process.argv.includes('--quick');
const SIZES = { pc: [1600, 900], wide: [1920, 1080], phone: [390, 796], side: [796, 390] };
const [width, height] = SIZES[mode];
const touch = mode === 'phone' || mode === 'side';
const dir = `${root}out/page/${mode}`;
mkdirSync(dir, { recursive: true });

const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const errors = [];
let n = 0;
try {
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch });
  const page = await context.newPage();
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
  page.on('pageerror', (e) => errors.push(e.stack.slice(0, 500)));
  const cdp = touch ? await context.newCDPSession(page) : null;
  const t0 = Date.now();
  await page.goto(pathToFileURL(`${root}../release/drop-it-pro.html`).href);
  await page.locator('#play').click(); // the page opens on the start screen
  await page.waitForFunction(() => window.game && window.menu.scene === 'off', null, { timeout: 60000 });
  console.log('loaded after', ((Date.now() - t0) / 1000).toFixed(1), 's');
  const wait = (ms) => page.waitForTimeout(ms);
  const shot = async (name) => { await wait(350); await page.screenshot({ path: `${dir}/${String(++n).padStart(2, '0')}-${name}.png` }); };

  // --- hands: a mouse, or a finger through the browser's own touch events
  const send = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  async function tap(x, y) {
    if (touch) { await send('touchStart', x, y); await wait(60); await send('touchEnd'); } else { await page.mouse.move(x, y, { steps: 4 }); await page.mouse.down(); await wait(40); await page.mouse.up(); }
    await wait(160);
  }
  async function dragPts(pts, hold = 0) {
    const [first, ...rest] = pts;
    if (touch) await send('touchStart', ...first); else { await page.mouse.move(...first, { steps: 3 }); await page.mouse.down(); }
    let [x, y] = first;
    for (const [nx, ny] of rest) {
      for (let i = 1; i <= 8; i++) { const px = x + ((nx - x) * i) / 8, py = y + ((ny - y) * i) / 8; if (touch) await send('touchMove', px, py); else await page.mouse.move(px, py); await wait(12); }
      [x, y] = [nx, ny];
    }
    await wait(hold);
    if (touch) await send('touchEnd'); else await page.mouse.up();
    await wait(160);
  }
  async function click(selector) {
    const el = page.locator(selector).filter({ visible: true }).first();
    await el.waitFor({ state: 'visible', timeout: 8000 });
    await el.scrollIntoViewIfNeeded();
    await wait(80);
    const box = await el.boundingBox();
    // what is really under the finger: a covered button is a bug
    const covered = await el.evaluate((e) => { const r = e.getBoundingClientRect(), top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return top && !e.contains(top) ? `${top.tagName}#${top.id}.${top.className}` : null; });
    if (covered) errors.push(`${selector} is covered by ${covered}`);
    if (touch && box.height < 47.5) errors.push(`${selector} is only ${box.height.toFixed(0)} px high`);
    await tap(box.x + box.width / 2, box.y + box.height / 2);
  }
  const act = (a) => click(`[data-act="${a}"]`);
  const street = async () => { if (!(await page.evaluate(() => window.game.state.protect.street))) await act('toggle street'); };
  const info = () => page.evaluate(() => { const { ui, state, tutor } = window.game; return { step: ui.step, phase: ui.phase, tutor, charges: state.plan.charges.length, result: ui.result && { title: ui.result.title, stars: ui.result.stars, inZone: Math.round(ui.result.inZonePct), windows: ui.result.windows, pay: ui.result.pay, bet: ui.result.betPct } }; });
  const planPoint = (x, z) => page.evaluate(([x, z]) => { const c = document.querySelector('#plan'), r = c.getBoundingClientRect(), s = Math.min(r.width / 33.2, r.height / 16.6); return [r.left + r.width / 2 + x * s, r.top + r.height / 2 + (z - 0.3) * s]; }, [x, z]);
  const onPlan = async (x, z) => { await page.locator('#plan').scrollIntoViewIfNeeded(); await tap(...await planPoint(x, z)); };
  const stroke = async (...pts) => { await page.locator('#plan').scrollIntoViewIfNeeded(); const list = []; for (const p of pts) list.push(await planPoint(...p)); await dragPts(list); };

  async function fire(name) {
    await page.waitForFunction(() => window.game.ui.phase === 'count', null, { timeout: 8000 });
    await shot(`${name}-countdown`);
    await page.waitForFunction(() => window.game.ui.phase === 'plunger', null, { timeout: 30000 });
    const boxText = await page.locator('#box').textContent();
    if (touch && /Space/i.test(boxText ?? '')) errors.push(`plunger box mentions Space on touch: "${boxText}"`);
    await shot(`${name}-plunger`);
    if (touch) {
      const b = await page.locator('#handle').boundingBox();
      await dragPts([[b.x + b.width / 2, b.y + 20], [b.x + b.width / 2, b.y + 170]], 500);
    } else { await page.keyboard.down('Space'); await wait(900); await page.keyboard.up('Space'); }
    await page.waitForFunction(() => window.game.ui.phase === 'playing' || window.game.ui.phase === 'done', null, { timeout: 8000 });
    console.log(name, 'plunger after', ((Date.now() - t0) / 1000).toFixed(1), 's');
    await wait(1300); await shot(`${name}-fall1`);
    await wait(1800); await shot(`${name}-fall2`);
    await page.waitForFunction(() => window.game.ui.phase === 'done', null, { timeout: 60000 });
    await wait(1800);
    const loadsOn = await page.evaluate(() => window.game.ui.loads);
    if (loadsOn) errors.push(`${name}: loads should be off by default after fall`);
    await shot(`${name}-inspection`);
    console.log(name, JSON.stringify(await info()));
  }

  // ------------------------------------------------------------------ the first job
  await shot('start');
  await act('try');
  await fire('nephew');
  await act('rewind');
  await page.waitForFunction(() => window.game.ui.step === 'look', null, { timeout: 20000 });
  await shot('again-standing');
  const ground = async (floor = 0) => {
    const tower = page.locator('#floors .tower');
    if (!(await tower.count())) return click(`#floors [data-act="floor ${floor}"]`);
    const t = await tower.boundingBox();
    await tap(t.x + t.width / 2, t.y + t.height * (1 - (floor + 0.5) / 6));
  };
  await ground();
  await wait(900);
  await shot('floors-lifted');
  await act('xray');
  await wait(400);
  await shot('load-view');
  const hot = await page.evaluate(() => window.game.toScreen([-3, 1.4, -2.1]));
  await tap(...hot);
  await shot('column-chosen');
  await act('step charges');
  const ticksKept = await page.evaluate(() => ({
    job: document.querySelector('[data-act="step job"]')?.classList.contains('done'),
    look: document.querySelector('[data-act="step look"]')?.classList.contains('done'),
  }));
  if (!ticksKept.job || !ticksKept.look) errors.push(`ticks disappeared: ${JSON.stringify(ticksKept)}`);
  const planBeforeBrush = await page.locator('#plan').boundingBox();
  await act('brush');
  const planAfterBrush = await page.locator('#plan').boundingBox();
  if (!touch && planBeforeBrush && planAfterBrush && Math.abs(planAfterBrush.y - planBeforeBrush.y) > 2) {
    errors.push(`plan jumped by ${Math.round(planAfterBrush.y - planBeforeBrush.y)} px on brush`);
  }
  await shot('brush');
  await stroke([0, 0], [7, 0], [14, 1]);
  await shot('painted');
  await act('playorder');
  await wait(700);
  await shot('play-order');
  await act('step fire');
  await shot('ready');
  await act('clear');
  await fire('ordered');
  if (touch) {
    await act('which last');
    await wait(350);
    await shot('last-time');
    await act('which this');
  }
  await act('why');
  await click('[data-act="cause 0"]');
  await wait(500);
  await shot('cause');
  const s = await page.locator('#time').boundingBox();
  await dragPts([[s.x + 10, s.y + s.height / 2], [s.x + s.width * 0.3, s.y + s.height / 2]]);
  await shot('scrub');

  if (!quick) {
    // ---------------------------------------------------------------- own charges, fewer
    await act('own');
    await shot('own-empty');
    await act('step prepare');
    for (const id of ['K1-0', 'K2-0']) { await act(`preview ${id}:weaken`); await act('doit'); }
    await act('step charges');
    const cols = [];
    for (const x of [-15, -9, -3, 3, 9, 15]) for (const z of [-6.3, -2.1, 2.1, 6.3]) if (!((x === 3 || x === 9) && Math.abs(z) < 3)) cols.push([x, z]);
    for (const [x, z] of cols.slice(0, 3)) await onPlan(x, z);
    const a = await planPoint(-16, -7.4), b = await planPoint(16, 7.4);
    await page.locator('#plan').scrollIntoViewIfNeeded();
    await dragPts([a, b]); // box over the whole floor
    await act('type cut');
    await shot('own-charged');
    await act('brush');
    await stroke([0, 0], [14, 0]);
    await shot('own-painted');
    await act('step protect');
    await act('toggle wrap');
    await act('toggle screen');
    await act('toggle water');
    await street();
    await act('bet');
    await wait(900);
    await shot('bet-drawing');
    const c1 = await page.evaluate(() => window.game.toScreen([-17, 0, -8])), c2 = await page.evaluate(() => window.game.toScreen([17, 0, 9]));
    await dragPts([c1, c2]);
    await wait(900);
    await shot('protect-bet');
    await act('step fire');
    await act('clear');
    await fire('own');
    // ---------------------------------------------------------------- the second job
    await act('step job');
    await shot('job-list');
    await act('job harbour carpark');
    await shot('job2');
    await act('step prepare');
    await act('preview S-0:remove');
    await shot('prepare-preview');
    await act('doit');
    await act('preview K1-0:weaken'); await act('doit');
    await act('preview K2-0:weaken'); await act('doit');
    await shot('prepared');
    await act('step charges');
    for (const x of [-15, -9, -3, 3, 9, 15]) for (const z of [6.3, 2.1]) if (!((x === 3 || x === 9) && z === 2.1)) await onPlan(x, z);
    await onPlan(6, -1.05); await onPlan(6, 1.05);
    await act('brush');
    await act('wavemode along');
    await stroke([0, 7.4], [0, 0], [0, -7]);
    await shot('job2-painted');
    if (!touch) { await page.keyboard.press('Control+z'); await page.keyboard.press('Control+z'); await act('brush'); await stroke([0, 7.4], [0, 0], [0, -7]); }
    await act('step protect');
    await act('toggle wrap'); await act('toggle screen'); await act('toggle water'); await street();
    await act('step fire');
    await act('clear');
    await fire('job2');
    const job2HasLast = await page.evaluate(() => !!window.game.ui.last);
    if (job2HasLast) errors.push('job2 first firing still shows last time from job1');
    if (!touch) {
      await page.keyboard.press('Digit3'); await wait(1100); await shot('drone');
      await page.keyboard.press('Digit4'); await wait(1100); await shot('inside-after');
    }
    await act('change');
    await shot('change-one-thing');
    await act('step look');
    await act('outside');
    const r = await page.evaluate(() => window.game.toScreen([-9, 3.4, 0]));
    await ground(1);
    await wait(1000);
    if (!touch) { await page.mouse.dblclick(...await page.evaluate(() => window.game.toScreen([-6, 3.4, 4]))); await wait(1500); await shot('room'); }
    await page.reload();
    await page.locator('#play').click(); // the page opens on the start screen
  await page.waitForFunction(() => window.game && window.menu.scene === 'off', null, { timeout: 60000 });
    await shot('reloaded');
  }
  // the floor ladder of a tall house: 24 floors, drawn by hand as no such building exists yet
  await act('step job');
  await page.evaluate(() => window.game.floorsWidget(24));
  { const t = await page.locator('#floors .tower').boundingBox();
    await dragPts([[t.x + t.width / 2, t.y + t.height * 0.8], [t.x + t.width / 2, t.y + t.height * 0.3]]);
    await page.evaluate(() => window.game.floorsWidget(24));
    await page.screenshot({ path: `${dir}/tall-floors.png` });
    await act('floor all'); }

} catch (e) {
  errors.push(`stopped: ${e.message.slice(0, 600)}`);
  const page = browser.contexts()[0]?.pages()[0];
  await page?.screenshot({ path: `${dir}/zz-stopped.png` }).catch(() => {});
} finally {
  await browser.close();
}
console.log(errors.length ? `ERRORS:\n${[...new Set(errors)].join('\n')}` : 'no errors', `\n${n} pictures in ${dir}`);
if (errors.length) process.exitCode = 1;
