// Plays The Old Theatre (level 6), both jobs, in the built page with real mouse (pc) or touch (phone): the plan on the desk, what Marta
// advises, then three stars; ties and props on the desk and in the picture, the two bars, save and reload, and the job with the workshop.
//   node tools/turn.mjs node tools/page-theatre.mjs [pc|phone] [page.html]
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const mode = process.argv[2] ?? 'pc';
const SIZES = { pc: [1600, 900], phone: [390, 796] };
const [width, height] = SIZES[mode];
const touch = mode === 'phone';
const dir = `${root}out/theatre/page-${mode}`, file = process.argv[3] ?? `${root}../release/drop-it-pro.html`;
mkdirSync(dir, { recursive: true });

const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const errors = [];
let n = 0;
try {
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch });
  const page = await context.newPage();
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text().slice(0, 300)}`); });
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.stack.slice(0, 500)}`));
  const cdp = touch ? await context.newCDPSession(page) : null;
  const wait = (ms) => page.waitForTimeout(ms);
  const shot = async (name) => { await wait(400); await page.screenshot({ path: `${dir}/${String(++n).padStart(2, '0')}-${name}.png` }); };

  const send = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  async function tap(x, y) {
    if (touch) { await send('touchStart', x, y); await wait(60); await send('touchEnd'); }
    else { await page.mouse.move(x, y, { steps: 4 }); await page.mouse.down(); await wait(40); await page.mouse.up(); }
    await wait(160);
  }
  async function dragPts(pts, hold = 0) {
    const [first, ...rest] = pts;
    if (touch) await send('touchStart', ...first); else { await page.mouse.move(...first, { steps: 3 }); await page.mouse.down(); }
    let [x, y] = first;
    for (const [nx, ny] of rest) {
      for (let i = 1; i <= 8; i++) {
        const px = x + ((nx - x) * i) / 8, py = y + ((ny - y) * i) / 8;
        if (touch) await send('touchMove', px, py); else await page.mouse.move(px, py);
        await wait(12);
      }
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
    const covered = await el.evaluate((e) => {
      const r = e.getBoundingClientRect();
      const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return top && !e.contains(top) ? `${top.tagName}#${top.id}.${top.className}` : null;
    });
    if (covered) errors.push(`${selector} is covered by ${covered}`);
    if (touch && box.height < 47.5) errors.push(`${selector} is only ${box.height.toFixed(0)} px high`);
    await tap(box.x + box.width / 2, box.y + box.height / 2);
  }
  const act = (a) => click(`[data-act="${a}"]`);
  const info = () => page.evaluate(() => {
    const { ui, state } = window.game;
    return {
      level: state.level.id, job: state.job.id, step: ui.step, phase: ui.phase, charges: state.plan.charges.length,
      prep: state.plan.prep.length,
      result: ui.result && { title: ui.result.title, stars: ui.result.stars, inZone: Math.round(ui.result.inZonePct), windows: ui.result.windows, tryThis: ui.result.tryThis, why: ui.result.front?.why },
    };
  });

  async function fire(name) {
    const tFire = Date.now();
    await act('clear');
    await page.waitForFunction(() => window.game.ui.phase === 'count', null, { timeout: 8000 });
    await page.waitForFunction(() => window.game.ui.run?.done, null, { timeout: 30000 });
    const simDoneSec = (Date.now() - tFire) / 1000;
    await page.waitForFunction(() => window.game.ui.phase === 'plunger', null, { timeout: 30000 });
    const simReadySec = (Date.now() - tFire) / 1000;
    await shot(`${name}-plunger`);
    if (touch) {
      const b = await page.locator('#handle').boundingBox();
      await dragPts([[b.x + b.width / 2, b.y + 20], [b.x + b.width / 2, b.y + 170]], 500);
    } else {
      await page.keyboard.down('Space'); await wait(900); await page.keyboard.up('Space');
    }
    const tPlunge = Date.now();
    await page.waitForFunction(() => window.game.ui.phase === 'playing' || window.game.ui.phase === 'done', null, { timeout: 8000 });
    await wait(1400); await shot(`${name}-fall1`);
    await wait(1800); await shot(`${name}-fall2`);
    await page.waitForFunction(() => window.game.ui.phase === 'done', null, { timeout: 60000 });
    await wait(1000);
    await shot(`${name}-inspect`);
    const inf = await info();
    console.log(`${name}: simDone=${simDoneSec.toFixed(2)}s, fire->plunger=${simReadySec.toFixed(2)}s, plunge->inspect=${((Date.now() - tPlunge) / 1000).toFixed(2)}s`, JSON.stringify(inf));
    return { simDoneSec, simReadySec, inf };
  }

  const plan = () => page.evaluate(() => JSON.parse(JSON.stringify(window.game.state.plan)));
  const onPlan = async (id) => { await page.locator('#plan').scrollIntoViewIfNeeded(); await tap(...await page.evaluate((mid) => window.game.planView.toPage(mid), id)); };
  const has = async (id) => (await plan()).prep.some((p) => p.id === id);
  const bars = async () => (await page.locator('.tipbar b').allTextContents()).map((t) => parseInt(t));
  const protect = async (...keys) => {
    await act('step protect');
    for (const key of ['wrap', 'screen', 'water', 'street']) if ((await page.evaluate((q) => window.game.state.protect[q], key)) !== (keys.includes(key) || key === 'street')) await act('toggle ' + key);
    await act('step fire');
  };
  const times = () => page.evaluate(() => window.game.state.plan.charges.reduce((m, c) => ({ ...m, [c.id[1]]: Math.max(m[c.id[1]] ?? 0, c.base) }), {}));
  /** the +: held down it goes on */
  const later = async (z, to, row) => {
    for (let i = 0; i < 40; i++) { const at = (await times())[row]; if (Math.abs(at - to) < 0.01) return; await click(`[data-act="rowtime ${z} ${at < to ? 0.1 : -0.1}"]`); }
    errors.push(`row ${row} does not get to ${to} s`);
  };
  const expect = (what, ok) => { if (!ok) errors.push(what); };

  // from the start screen over the contract board, with the one star that opens the theatre
  await page.addInitScript(() => { if (!localStorage.getItem('dropit-pro-1')) localStorage.setItem('dropit-pro-1', JSON.stringify({ level: 'street', job: 'row', plans: {}, protect: {}, stars: { 'street:row': 1 } })); });
  const scene = (name) => page.waitForFunction((s) => window.menu?.scene === s && !window.menu.busy, name, { timeout: 90000 });
  const enter = async (name) => {
    await scene('start'); await click('#menu [data-go="board"]'); await scene('board'); await wait(2500);
    if (name) await shot(`${name}-board`);
    await click('#menu [data-go="house theatre"]'); await scene('house'); await wait(2500);
    if (name) await shot(`${name}-contract`);
    await click('#menu [data-go="take"]');
    await page.waitForFunction(() => window.menu.scene === 'off' && window.game?.level.id === 'theatre', null, { timeout: 90000 });
    await wait(2500);
  };
  await page.goto(pathToFileURL(resolve(file)).href);
  await enter('menu');
  await shot('job-a-start');
  expect('nothing says that the wall stays', (await page.locator('#tray').textContent()).includes('THIS WALL STAYS'));

  // the plan on the desk: the front is calm now, but the ties would pull it down
  await act('step prepare'); await wait(900);
  await shot('desk-prepare');
  const b0 = await bars();
  expect(`bars of the desk: ${b0}`, b0[0] < 50 && b0[1] > 100);
  await protect('wrap', 'water');
  await shot('fire');
  const bad = await fire('desk');
  expect(`the plan on the desk should not win: ${JSON.stringify(bad.inf.result)}`, bad.inf.result?.stars === 0 && bad.inf.result.why === 'tie');
  await act('why'); await shot('desk-why');
  await act('change'); await wait(900);
  await shot('desk-change');
  expect('the advice does not lead to the ties', (await info()).step === 'prepare');

  // cut the three upper rows: two with the button of the row, one tie by tie
  await act('fitrow 3'); await act('fitrow 2');
  for (const l of 'ABCD') await act(`fit T-${l}2`);
  const b1 = await bars();
  expect(`bars after the cut: ${b1}`, b1.every((u) => u < 100));
  expect('the bar has not moved', b1[0] > b0[0]);
  expect('Marta still asks for it', !(await page.locator('#hint').isVisible()));
  await shot('ties-cut');
  // both props away: with the house gone nothing holds it. And back again
  await act('fit P-B'); await act('fit P-C'); expect(`without props: ${await bars()}`, (await bars())[1] > 100); await shot('no-prop'); await act('fit P-B'); await act('fit P-C');
  // in the picture: a press on the ghost of a prop sets it, one more takes it away. The desk hides some of it: a point that is free
  const spot = await page.evaluate(() => { for (const y of [7, 6, 5, 8]) for (const l of [-10.5, 10.5]) { const p = window.game.toScreen([l, y, 22.4 - y * 0.75]); if (p && document.elementFromPoint(...p)?.id === 'view') return [...p, l < 0 ? 'P-A' : 'P-D']; } return null; });
  expect('no prop to press in the picture', !!spot);
  if (spot) { await tap(spot[0], spot[1]); expect(`a press in the picture does not set ${spot[2]}`, await has(spot[2])); await shot('prop-in-picture'); if (await has(spot[2])) await act('fit ' + spot[2]); }
  await act('step charges'); await shot('charges');
  await protect('wrap', 'water');
  const a = await fire('good');
  expect(`two props, low ties left: ${JSON.stringify(a.inf.result)}`, a.inf.result?.stars === 3);
  if (!touch) { await act('again'); await wait(2500); await shot('again'); await act('skip'); await wait(800); }

  // save and reload
  const before = JSON.stringify(await plan());
  await page.reload();
  await enter();
  expect('the plan is not there after a reload', JSON.stringify(await plan()) === before);

  // the second job: the workshop stands close behind
  await act('job theatre workshop');
  await shot('job-b-start');
  await act('step prepare'); await wait(900); await act('fitrow 0'); await shot('job-b-prepare'); // the lowest ties may stay: that saves the wish
  await act('step charges'); await act('brush'); await shot('job-b-order');
  // one stroke from the back to the front, then every row by its buttons
  await page.locator('#plan').scrollIntoViewIfNeeded();
  const top = await page.evaluate(() => window.game.planView.toPage('B1-0')), low = await page.evaluate(() => window.game.planView.toPage('B4-0'));
  await dragPts([[top[0] + 18, top[1]], [low[0] + 18, low[1]]]);
  const painted = await times();
  expect(`the stroke: ${JSON.stringify(painted)}`, painted[1] === 0 && painted[2] > 0.3 && painted[4] > painted[3]);
  for (const [row, z, t] of [[3, 1, 0], [2, -6, 0.3], [1, -14, 0.6], [4, 8, 0.6]]) await later(z, t, row);
  await shot('job-b-plan');
  await protect('wrap', 'screen');
  const b = await fire('workshop');
  expect(`hall first: ${JSON.stringify(b.inf.result)}`, b.inf.result?.stars === 3);
  expect('horizontal overflow', !(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)));
} catch (e) {
  errors.push(`stopped: ${e.message.slice(0, 600)}`);
  const page = browser.contexts()[0]?.pages()[0];
  await page?.screenshot({ path: `${dir}/zz-stopped.png` }).catch(() => {});
} finally {
  await browser.close();
}

console.log(errors.length ? `ERRORS:\n${[...new Set(errors)].join('\n')}` : 'no errors', `\n${n} pictures in ${dir}`);
if (errors.length) process.exitCode = 1;
