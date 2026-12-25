// Plays Glass Tower (level 4), both jobs, in the built page with real mouse (pc) or touch (phone): the plan on the desk,
// then the three cuts for the square and the two for the park, to three stars. Checks as in page-pencil.mjs.
//   node tools/turn.mjs node tools/page-glass.mjs [pc|phone]
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const mode = process.argv[2] ?? 'pc';
const SIZES = { pc: [1600, 900], phone: [390, 796] };
const [width, height] = SIZES[mode];
const touch = mode === 'phone';
const dir = `${root}out/page/glass-${mode}`;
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
      result: ui.result && { title: ui.result.title, stars: ui.result.stars, inZone: Math.round(ui.result.inZonePct), windows: ui.result.windows, tryThis: ui.result.tryThis },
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

  // up or down the ladder with its own arrows until the wanted storey is chosen
  const toFloor = async (f) => {
    for (let i = 0; i < 20; i++) {
      const now = await page.evaluate(() => window.game.ui.floor);
      if (now === f) return;
      await act('floorstep ' + (now === null || now < f ? 1 : -1));
    }
    errors.push('the ladder did not reach storey ' + f);
  };
  const floorNow = () => page.evaluate(() => window.game.ui.floor);
  const onPlan = async (id) => { await page.locator('#plan').scrollIntoViewIfNeeded(); await tap(...await page.evaluate((mid) => window.game.planView.toPage(mid), id)); };
  const weaken = async (floors) => {
    await act('step prepare');
    for (const f of floors) {
      await toFloor(f);
      for (const k of ['K1', 'K2']) if (!(await page.evaluate((id) => window.game.state.plan.prep.some((p) => p.id === id), `${k}-${f}`))) { await act(`preview ${k}-${f}:weaken`); await act('doit'); }
    }
    await act('step charges');
  };
  // every support of these floors but the free ones: { storey: [columns without a charge] }
  const place = async (free) => {
    for (const f of Object.keys(free).map(Number).sort((a, b) => b - a)) {
      await toFloor(f);
      await act('chargefloor');
      for (const c of free[f]) await onPlan(`${c}-${f}`);
    }
  };
  // one stroke orders all floors
  const stroke = async (from, to) => {
    await act('brush');
    await page.locator('#plan').scrollIntoViewIfNeeded();
    const f = await floorNow(), at = (id) => page.evaluate((mid) => window.game.planView.toPage(mid), `${id}-${f}`);
    const a = await at('A4'), d = await at('D1'), p = ([x, z]) => [a[0] + ((d[0] - a[0]) * (x + 12)) / 24, a[1] + ((d[1] - a[1]) * (12 - z)) / 24];
    await dragPts([p(from), p(to)]);
  };
  const protectAll = async () => {
    await act('step protect');
    for (const key of ['wrap', 'screen', 'water', 'street']) if (!(await page.evaluate((k) => window.game.state.protect[k], key))) await act('toggle ' + key);
    await act('step fire');
  };
  const expect = (what, ok) => { if (!ok) errors.push(what); };

  await page.goto(pathToFileURL(`${root}../release/drop-it-pro.html`).href + '?level=glass&open=1');
  await page.waitForFunction(() => window.game && !document.querySelector('#loading'), null, { timeout: 60000 });
  await wait(800);
  await shot('job-a-start');
  expect('the ladder shows no floor 22', (await page.locator('#floors .tower i').allTextContents()).some((t) => Number(t) >= 20));

  // job a: the plan on the desk, then one cut in each part
  await protectAll();
  const bad = await fire('job-a-bad');
  expect('the plan on the desk should not win', bad.inf.result?.stars < 2);
  expect(`fire to plunger took ${bad.simReadySec} s`, bad.simReadySec < 8);
  await act('change');
  await shot('job-a-tip');
  await weaken([16, 10, 0]);
  const corners = ['A1', 'A4', 'D1', 'D4'];
  await place({ 16: corners, 10: corners, 0: corners });
  await stroke([0, 0], [12, 0]);
  await shot('job-a-order');
  await toFloor(10); await act('extra 1');
  await toFloor(0); await act('extra 1'); await act('extra 1');
  await shot('job-a-waits');
  await protectAll();
  const a = await fire('job-a-good');
  expect(`job a: ${JSON.stringify(a.inf.result)}`, a.inf.result?.stars === 3);

  // job b: a notch above the upper belt, three seconds later the one on the ground floor
  await act('job glass park');
  await shot('job-b-start');
  await weaken([16, 0]);
  await toFloor(0); await act('clearfloor');
  const back = ['A1', 'B1', 'C1', 'D1'];
  await place({ 16: back, 0: [...back, 'A2', 'D2'] });
  await stroke([0, 12], [0, -12]);
  await act('extra 1'); await act('extra 1'); await act('extra 1');
  await shot('job-b-wait');
  await protectAll();
  const b = await fire('job-b-good');
  expect(`job b: ${JSON.stringify(b.inf.result)}`, b.inf.result?.stars === 3);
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
