// Plays Brick House (level 2) both jobs in the built page with real mouse (pc) or touch (phone).
// Measures Fire -> simulation ready / fall start, checks layout & zero errors, and saves screenshots.
//   node tools/turn.mjs node tools/page-brick.mjs [pc|phone]
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const mode = process.argv[2] ?? 'pc';
const SIZES = { pc: [1600, 900], phone: [390, 796] };
const [width, height] = SIZES[mode];
const touch = mode === 'phone';
const dir = `${root}out/page/brick-${mode}`;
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
  const onPlan = async (id) => {
    await page.locator('#plan').scrollIntoViewIfNeeded();
    const pt = await page.evaluate((mid) => window.game.planView.toPage(mid), id);
    await tap(pt[0], pt[1]);
  };
  const stroke = async (...pts) => {
    await page.locator('#plan').scrollIntoViewIfNeeded();
    const list = [];
    for (const [x, z] of pts) {
      const p = await page.evaluate(([px, pz]) => {
        const c = document.querySelector('#plan'), r = c.getBoundingClientRect();
        // Brick House has balcony on z+ (1.5m), so match plan2d framing via linear ratio from two members
        const a = window.game.planView.toPage('WA1-0'), b = window.game.planView.toPage('WF2-0');
        const sx = (b[0] - a[0]) / 25, sz = (b[1] - a[1]) / 5;
        return [a[0] + (px + 12.5) * sx, a[1] + (pz + 2.5) * sz];
      }, [x, z]);
      list.push(p);
    }
    await dragPts(list);
  };
  const info = () => page.evaluate(() => {
    const { ui, state } = window.game;
    return {
      level: state.level.id, job: state.job.id, step: ui.step, phase: ui.phase, charges: state.plan.charges.length,
      prep: state.plan.prep.length,
      result: ui.result && { title: ui.result.title, stars: ui.result.stars, inZone: Math.round(ui.result.inZonePct), hLeft: Math.round(ui.result.heightLeftPct), windows: ui.result.windows, tryThis: ui.result.tryThis },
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

  // First check: locked card without ?open=1
  const baseUrl = pathToFileURL(`${root}../release/drop-it-pro.html`).href;
  await page.goto(baseUrl);
  await page.waitForFunction(() => window.game && !document.querySelector('#loading'), null, { timeout: 60000 });
  const lockedText = await page.evaluate(() => {
    // skip nephew demo view only if needed — check state directly
    return { level: window.game.state.level.id, unlocked: window.game.state.isUnlocked({ unlock: { key: 'harbour:footprint', minStars: 1 } }) };
  });
  console.log('default load check:', JSON.stringify(lockedText));
  if (lockedText.level !== 'harbour' || lockedText.unlocked !== false) errors.push('Brick House should be locked on fresh start');

  // Direct load via ?level=brick&open=1
  await page.goto(`${baseUrl}?level=brick&open=1`);
  await page.waitForFunction(() => window.game && !document.querySelector('#loading'), null, { timeout: 60000 });
  await shot('job-a-start');

  // Check floor ladder exists for 12 floors
  await act('step look');
  const hasLadder = await page.evaluate(() => document.querySelector('#floors').classList.contains('ladder'));
  if (!hasLadder) errors.push('12-floor building did not show floor ladder');
  await act('xray');
  await wait(400);
  await shot('look-loads');

  // Fire the bad start plan (long dividing walls + core)
  await act('step protect');
  await act('toggle street');
  await act('step fire');
  const badRes = await fire('job-a-bad');
  if (badRes.inf.result?.title !== 'It still stands.') errors.push(`expected "It still stands.", got "${badRes.inf.result?.title}"`);

  // Prepare: the core from the 6th floor up with one click, and the two core walls of the ground floor
  await act('change');
  await act('step prepare');
  await shot('prepare-ground');
  await toFloor(6);
  await act('coreall');
  await toFloor(0);
  await act('preview K1-0:weaken'); await act('doit');
  await act('preview K2-0:weaken'); await act('doit');
  const prepCount = await page.evaluate(() => window.game.state.plan.prep.length);
  if (prepCount < 14) errors.push(`expected the core weakened on seven floors (>=14 prep), got ${prepCount}`);
  await shot('prepare-core-all');

  // Charges: clear floor, charge all 10 cross walls + both core walls via real plan clicks/taps
  await act('step charges');
  await act('clearfloor');
  await shot('plan-walls-plain');
  for (const id of ['WA1-0', 'WA2-0', 'WB1-0', 'WB2-0', 'WC2-0', 'WD2-0', 'WE1-0', 'WE2-0', 'WF1-0', 'WF2-0', 'K1-0', 'K2-0']) {
    await onPlan(id);
  }
  await act('brush');
  await stroke([0, 0], [12.5, 0]);
  await shot('job-a-painted');

  // Protect & Fire good footprint plan
  await act('step protect');
  await act('toggle wrap');
  await act('toggle screen');
  await act('toggle water');
  if (!(await page.evaluate(() => window.game.state.protect.street))) await act('toggle street');
  await act('step fire');
  const goodARes = await fire('job-a-good');
  if (goodARes.inf.result?.stars !== 3) errors.push(`expected 3 stars on Brick House footprint, got ${goodARes.inf.result?.stars}: ${JSON.stringify(goodARes.inf.result)}`);

  // after three stars the big red button leads on
  const red = await page.locator('button.red.big').filter({ visible: true }).first().textContent();
  if (!/^Next: /.test(red)) errors.push(`the red button after three stars says "${red}"`);

  // Job b: away (lay to the right x+)
  await act('change');
  await act('step job');
  await shot('job-list-brick');
  await act('job brick away');
  await shot('job-b-start');
  await act('step prepare');
  await act('preview K1-0:weaken'); await act('doit');
  await act('preview K2-0:weaken'); await act('doit');
  await act('step charges');
  for (const id of ['WB1-0', 'WB2-0', 'WC2-0', 'WD2-0', 'WE1-0', 'WE2-0', 'WF1-0', 'WF2-0', 'K1-0', 'K2-0']) {
    await onPlan(id);
  }
  await act('brush');
  await act('wavemode along');
  await stroke([12.5, 0], [-12.5, 0]);
  await shot('job-b-painted');
  await act('step protect');
  await act('toggle wrap'); await act('toggle screen'); await act('toggle water'); await act('toggle street');
  await act('step fire');
  const goodBRes = await fire('job-b-good');
  if (goodBRes.inf.result?.stars !== 3) errors.push(`expected 3 stars on Brick House away, got ${goodBRes.inf.result?.stars}: ${JSON.stringify(goodBRes.inf.result)}`);
  if (goodBRes.inf.result?.title !== 'It lay down to the right.') errors.push(`expected "It lay down to the right.", got "${goodBRes.inf.result?.title}"`);

  // Measure real text readability / no horizontal overflow
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  if (overflow) errors.push('horizontal overflow detected');
} catch (e) {
  errors.push(`stopped: ${e.message.slice(0, 600)}`);
  const page = browser.contexts()[0]?.pages()[0];
  await page?.screenshot({ path: `${dir}/zz-stopped.png` }).catch(() => {});
} finally {
  await browser.close();
}

console.log(errors.length ? `ERRORS:\n${[...new Set(errors)].join('\n')}` : 'no errors', `\n${n} pictures in ${dir}`);
if (errors.length) process.exitCode = 1;
