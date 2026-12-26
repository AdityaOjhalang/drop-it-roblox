// Plays The Old Street (level 5), both jobs, in the built page with real mouse (pc) or touch (phone): the plan on the desk,
// then what Marta advises, then both ends to three stars, the long row with her remark, save and reload, and the job with one push.
//   node tools/turn.mjs node tools/page-street.mjs [pc|phone] [page.html]
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const mode = process.argv[2] ?? 'pc';
const SIZES = { pc: [1600, 900], phone: [390, 796] };
const [width, height] = SIZES[mode];
const touch = mode === 'phone';
const dir = `${root}out/street/page-${mode}`, file = process.argv[3] ?? `${root}../release/drop-it-pro.html`;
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

  const plan = () => page.evaluate(() => JSON.parse(JSON.stringify(window.game.state.plan)));
  const onPlan = async (id) => { await page.locator('#plan').scrollIntoViewIfNeeded(); await tap(...await page.evaluate((mid) => window.game.planView.toPage(mid), id)); };
  const house = async (k) => { if ((await page.evaluate(() => window.game.ui.house)) !== k) await act('house ' + k); };
  const LETTERS = ['ABCD', 'EFGH', 'JKLM', 'NPQR'], id = (k, i, z) => (k === 1 ? `W${LETTERS[k][i]}-0` : `${LETTERS[k][i]}${z}-0`);
  /** three rows of a house, the last one stays, and one stroke for their order */
  const push = async (k, to) => {
    await act('step charges'); await house(k);
    if (await page.evaluate(() => window.game.ui.mode === 'brush')) await act('type cut');
    const have = new Set((await plan()).charges.map((c) => c.id)), rows = to === 'left' ? [0, 1, 2] : [3, 2, 1];
    for (const i of rows) for (const z of k === 1 ? [1] : [1, 2]) if (!have.has(id(k, i, z))) await onPlan(id(k, i, z));
    await act('brush');
    await page.locator('#plan').scrollIntoViewIfNeeded();
    const at = (i) => page.evaluate((m) => window.game.planView.toPage(m), id(k, i, 1)), a = await at(rows[0]), b = await at(to === 'left' ? 3 : 0), y = (a[1] + (await page.evaluate((m) => window.game.planView.toPage(m), id(k, 0, k === 1 ? 1 : 2)))[1]) / 2;
    await dragPts([[a[0], y], [b[0], y]]);
  };
  const weaken = async (k) => { await act('step prepare'); await house(k); await act('weakenfloor'); };
  const protect = async (...keys) => {
    await act('step protect');
    for (const key of ['wrap', 'screen', 'water', 'street']) if ((await page.evaluate((q) => window.game.state.protect[q], key)) !== (keys.includes(key) || key === 'street')) await act('toggle ' + key);
    await act('step fire');
  };
  const expect = (what, ok) => { if (!ok) errors.push(what); };
  const arrows = () => page.locator('.street em').allTextContents().then((l) => l.map((t) => t.trim()).join('|'));

  // from the start screen over the contract board, with the one star that opens the street
  await page.addInitScript(() => { if (!localStorage.getItem('dropit-pro-1')) localStorage.setItem('dropit-pro-1', JSON.stringify({ level: 'glass', job: 'square', plans: {}, protect: {}, stars: { 'glass:square': 1 } })); });
  const scene = (name) => page.waitForFunction((s) => window.menu?.scene === s && !window.menu.busy, name, { timeout: 90000 });
  const enter = async (name) => {
    await scene('start'); await click('#menu [data-go="board"]'); await scene('board'); await wait(2500);
    if (name) await shot(`${name}-board`);
    await click('#menu [data-go="house street"]'); await scene('house'); await wait(2500);
    if (name) await shot(`${name}-contract`);
    await click('#menu [data-go="take"]');
    await page.waitForFunction(() => window.menu.scene === 'off' && window.game?.level.id === 'street', null, { timeout: 90000 });
    await wait(2500);
  };
  await page.goto(pathToFileURL(resolve(file)).href);
  await enter('menu');
  await shot('job-a-start');

  // look: the four loads side by side; a press on a house in the picture opens it
  await act('step look'); await wait(900);
  await shot('look');
  const loads = (await page.locator('.street i b').allTextContents()).map((t) => parseInt(t));
  expect(`loads ${loads}: the firm house does not stand out`, loads.length === 4 && Math.min(...loads) === loads[2] && loads.filter((u) => u > loads[2] + 8).length === 3);
  const spot = await page.evaluate(() => window.game.toScreen([-29.5, 12, 4.4]));
  await tap(...spot);
  expect('a press on the Bookshop does not open it', (await page.evaluate(() => window.game.ui.house)) === 0);

  // the plan on the desk, and the advice after it
  expect(`arrows before firing: ${await arrows()}`, (await arrows()).includes('◀'));
  await protect('wrap', 'water');
  await shot('fire');
  const bad = await fire('desk');
  expect(`the plan on the desk should not win: ${JSON.stringify(bad.inf.result)}`, bad.inf.result?.stars === 0);
  await act('why'); await shot('desk-why');
  await act('change');
  await shot('desk-change');

  // both ends, the Old Bank weakened
  await push(0, 'right'); await shot('order');
  await weaken(2); await shot('weakened');
  await act('step charges'); await shot('plan-of-the-street');
  expect(`arrows of both ends: ${await arrows()}`, (await arrows()).startsWith('▶') && (await arrows()).includes('◀'));
  await protect('wrap', 'water');
  const a = await fire('ends');
  expect(`both ends: ${JSON.stringify(a.inf.result)}`, a.inf.result?.stars === 3);
  expect('the remark comes without the long row', !(await page.locator('#tray').textContent()).includes('One house, six small bangs'));

  // again, with one push less: the long row, and what Marta says about it
  await act('change');
  await act('step charges'); await house(0);
  if (await page.evaluate(() => window.game.ui.mode === 'brush')) await act('type cut');
  await act('clearfloor');
  await act('step fire');
  const roll = await fire('roll');
  expect(`the long row: ${JSON.stringify(roll.inf.result)}`, roll.inf.result?.stars === 3);
  expect('no remark for the long row', (await page.locator('#tray').textContent()).includes('One house, six small bangs'));

  // save and reload
  const before = JSON.stringify(await plan());
  await page.reload();
  await enter();
  expect('the plan is not there after a reload', JSON.stringify(await plan()) === before);
  expect('the remark is not kept', (await page.locator('#tray').textContent()).includes('One house, six small bangs'));

  // the second job: one push
  await act('job street one');
  await shot('job-b-start');
  await weaken(2);
  await push(0, 'right');
  await shot('job-b-plan');
  await protect('wrap');
  const b = await fire('one');
  expect(`one push: ${JSON.stringify(b.inf.result)}`, b.inf.result?.stars === 3);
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
