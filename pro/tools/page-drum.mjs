// Plays The Drum (level 7), both jobs, in the built page with real mouse (pc) or touch (phone): the city with all seven houses, the plan on
// the desk, what Marta advises, turns cut by hand and by charge, a column weakened in the picture, one stroke over the ring, three stars.
//   node tools/turn.mjs node tools/page-drum.mjs [pc|phone] [page.html]
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const mode = process.argv[2] ?? 'pc';
const SIZES = { pc: [1600, 900], phone: [390, 796] };
const [width, height] = SIZES[mode];
const touch = mode === 'phone';
const dir = `${root}out/drum/page-${mode}`, file = process.argv[3] ?? `${root}../release/drop-it-pro.html`;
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
      result: ui.result && { title: ui.result.title, stars: ui.result.stars, inZone: Math.round(ui.result.inZonePct), windows: ui.result.windows, tryThis: ui.result.tryThis, why: ui.result.spiral?.why },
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
    const short = await page.evaluate(() => window.game.ui.reel?.film?.short);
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
    return { simDoneSec, simReadySec, inf, short };
  }

  const plan = () => page.evaluate(() => JSON.parse(JSON.stringify(window.game.state.plan)));
  const onPlan = async (id) => { await page.locator('#plan').scrollIntoViewIfNeeded(); await tap(...await page.evaluate((mid) => window.game.planView.toPage(mid), id)); };
  const by = () => page.evaluate(() => [...document.querySelectorAll('.turns button')].map((b) => b.querySelector('em')?.className ?? '-'));
  const protect = async (...keys) => {
    await act('step protect');
    for (const key of ['wrap', 'screen', 'water', 'street']) if ((await page.evaluate((q) => window.game.state.protect[q], key)) !== (keys.includes(key) || key === 'street')) await act('toggle ' + key);
    await act('step fire');
  };
  const expect = (what, ok) => { if (!ok) errors.push(what); };

  // from the start screen over the contract board, with the one star that opens the Drum
  await page.addInitScript(() => { if (!localStorage.getItem('dropit-pro-1')) localStorage.setItem('dropit-pro-1', JSON.stringify({ level: 'theatre', job: 'yard', plans: {}, protect: {}, stars: { 'theatre:yard': 1 } })); });
  const scene = (name) => page.waitForFunction((s) => window.menu?.scene === s && !window.menu.busy, name, { timeout: 90000 });
  const enter = async (name) => {
    await scene('start'); await click('#menu [data-go="board"]'); await scene('board'); await wait(3000);
    if (name) {
      await shot(`${name}-board`);
      const seen = await page.evaluate(() => [...document.querySelectorAll('.tag')].map((t) => { const r = t.getBoundingClientRect(), p = window.menu.city.above(t.dataset.house), h = window.menu.city.houses[t.dataset.house]; return { id: t.dataset.house, in: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight, over: !!document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.closest(`[data-house="${t.dataset.house}"]`), at: p.map(Math.round), house: !!h && p[0] > 0 && p[0] < innerWidth && p[1] < innerHeight }; }));
      expect(`the board does not show seven houses: ${JSON.stringify(seen)}`, seen.length === 7 && seen.every((t) => t.in && t.over && t.house));
    }
    await click('#menu [data-go="house drum"]'); await scene('house'); await wait(2500);
    if (name) { await shot(`${name}-contract`); await click('#menu [data-go="job vault"]'); await shot(`${name}-contract-b`); await click('#menu [data-go="job down"]'); }
    await click('#menu [data-go="take"]');
    await page.waitForFunction(() => window.menu.scene === 'off' && window.game?.level.id === 'drum', null, { timeout: 90000 });
    await wait(2500);
  };
  await page.goto(pathToFileURL(resolve(file)).href);
  await enter('menu');
  await shot('job-a-start');

  // the plan on the desk: every third turn is cut, so whole turns hang together in pairs
  await act('step prepare'); await wait(900);
  await shot('desk-prepare');
  expect(`turns of the desk: ${await by()}`, (await by()).join() === 'charge,-,-,hand,-,-,hand,-,-,hand');
  expect('whole turns in a row are not lit', await page.locator('.turns .road.chain').count() === 6);
  expect('nothing says how a column is weakened', (await page.locator('#tray').textContent()).includes('To weaken a column'));
  await protect('wrap', 'water');
  await shot('fire');
  const bad = await fire('desk');
  expect(`the plan on the desk should not win: ${JSON.stringify(bad.inf.result)}`, bad.inf.result?.stars === 0 && !!bad.inf.result.why);
  expect(`the first miss says too much: ${bad.inf.result?.tryThis}`, /\?$/.test(bad.inf.result?.tryThis));
  await act('why'); await shot('desk-why');
  await act('change'); await wait(900);
  await shot('desk-change');

  // a low turn by hand: it asks first. By charge instead
  await act('step prepare'); await wait(600);
  const planAt = async () => { const r = await page.locator('.turns').boundingBox(); return [r.x, r.y]; };
  const stands = async (first, what) => { const now = await planAt(); expect(`${what}: the ramp plan moved from ${first.map(Math.round)} to ${now.map(Math.round)}`, Math.abs(now[0] - first[0]) <= 2 && Math.abs(now[1] - first[1]) <= 2); };
  const planFirst = await planAt();
  await act('turn 1');
  if (!touch) await stands(planFirst, 'the warning opened');
  expect('a turn that must not go by hand went without a question', (await by())[1] === '-' && await page.locator('[data-act="bycharge 1"]').isVisible());
  await wait(400); await shot('low-turn-asks');
  // the ramp and the question (on a phone) are both in sight without scrolling, and after each answer the ramp still is
  const inSight = (sel) => page.evaluate((s) => { const e = document.querySelector(s), r = e?.getBoundingClientRect(), t = document.querySelector('#tray').getBoundingClientRect(); return !!r && r.top >= t.top - 1 && r.bottom <= Math.min(t.bottom, innerHeight) + 1; }, sel);
  if (touch) for (const b of ['.turns', '[data-act="bycharge 1"]', '[data-act="doit"]', '[data-act="cancel"]']) expect(`the question: ${b} is not in sight`, await inSight(b));
  const answer = async (a) => { await page.evaluate(() => { document.querySelector('#tray').scrollTop = 999; }); await act(a); await wait(400); if (touch) expect(`after "${a}" the ramp is out of sight`, await inSight('.turns')); else await stands(planFirst, `after "${a}"`); };
  await answer('cancel'); await act('turn 1'); await answer('bycharge 1'); await shot('by-charge'); // the third button starts the fall
  for (const s of [4, 7]) { await act(`turn ${s}`); if (!touch) await stands(planFirst, `turn ${s}`); }
  expect(`turns after the taps: ${await by()}`, (await by()).join() === 'charge,charge,-,hand,hand,-,hand,hand,-,hand');
  expect('a chain is still lit', await page.locator('.turns .road.chain').count() === 0);
  await act('turn 7'); expect('the same tap again does not make it whole', (await by())[7] === '-'); await act('turn 7');
  expect('Marta still asks for it', !(await page.locator('#hint').isVisible()));
  await shot('turns-cut');
  // a column in the picture: weaker, and whole again
  const spot = await page.evaluate(() => { for (const m of window.game.level.building().members) { if (m.kind !== 'column' || m.ring !== 1 || m.storey < 2) continue; const p = window.game.toScreen(m.pos); if (p && document.elementFromPoint(...p)?.id === 'view' && window.game.view.pick(...p) === m.id) return [...p, m.id]; } return null; });
  expect('no column to press in the picture', !!spot);
  if (spot) {
    await tap(spot[0], spot[1]); await shot('column-chosen');
    await act(`preview ${spot[2]}:weaken`); await shot('column-preview'); await act('doit'); await wait(700);
    expect(`${spot[2]} is not weakened`, (await plan()).prep.some((p) => p.id === spot[2] && p.action === 'weaken'));
    await shot('column-weak'); await act(`putback ${spot[2]}`);
  }
  // the order: one stroke from the middle outwards
  const stroke = async (pts) => { await act('brush'); await wait(300); await page.locator('#plan').scrollIntoViewIfNeeded(); const at = await page.evaluate(() => { const r = document.querySelector('#plan').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, Math.min(r.width, r.height) / 2]; }); await dragPts(pts.map(([x, y]) => [at[0] + x * at[2], at[1] + y * at[2]])); };
  const starts = () => page.evaluate(() => { const at = {}; for (const c of window.game.state.plan.charges) { const k = c.id[0] === 'R' ? 'ramp' : c.id[1]; at[k] = Math.min(at[k] ?? 9, c.base); } return at; });
  await act('step charges'); await wait(900); await shot('charges');
  await act('turn 7'); expect('a turn on the second desk does not go by charge', (await by())[7] === 'charge'); await act('step prepare'); await act('turn 7'); expect('back to by hand', (await by())[7] === 'hand'); await act('step charges');
  await stroke([[0, 0], [0.45, 0.25], [0.8, 0.45]]);
  const t = await starts(); expect(`out: ${JSON.stringify(t)}`, t.ramp === 0 && t[1] > 0.2 && t[2] - t[1] > 0.3);
  await shot('stroke-out');
  await protect('wrap', 'screen');
  const a = await fire('good');
  expect(`turns cut, inner ring first: ${JSON.stringify(a.inf.result)}`, a.inf.result?.stars === 3);
  if (!touch) { await act('again'); await wait(2500); await shot('again'); await act('skip'); await wait(800); }

  // save and reload
  const before = JSON.stringify(await plan());
  await page.reload();
  await enter();
  expect('the plan is not there after a reload', JSON.stringify(await plan()) === before);

  // the second job: the vault in the west
  await act('job drum vault'); await wait(1500);
  await shot('job-b-start');
  await act('step prepare'); await wait(900); await shot('job-b-prepare');
  await act('step charges'); await stroke([[0.75, 0], [0.1, 0.02], [-0.75, 0]]);
  const e = await page.evaluate(() => Object.fromEntries(window.game.state.plan.charges.map((c) => [c.id, c.base]))); expect(`across: ${JSON.stringify(e)}`, e['A2-0'] < e['C2-0'] && e['C2-0'] < e['E2-0']);
  await shot('job-b-stroke');
  await protect('wrap');
  const late = await fire('vault-high');
  expect(`whole turns below keep the pile high: ${JSON.stringify(late.inf.result)}`, late.inf.result?.stars === 0 && late.inf.result.why === 'high');
  // the whole film: the first fall, and the first that reaches the goal. All others are short
  if (!touch) { await act('change'); await act('step fire'); const again = await fire('vault-lost-again'); expect('a lost second try should have the short film', again.short === true && again.inf.result?.stars === 0); }
  await act('change'); await act('step prepare'); await wait(600); for (const s of [4, 6, 8]) await act(`turn ${s}`);
  await act('step fire');
  const b = await fire('vault');
  expect(`from the east to the west: ${JSON.stringify(b.inf.result)}`, b.inf.result?.stars === 3);
  expect(`the films: ${[bad, a, late, b].map((f) => f.short)}`, [bad, a, late, b].every((f) => f.short === false));
  if (!touch) { await act('change'); await act('step fire'); expect('a job that is won should have the short film', (await fire('vault-won-again')).short === true); }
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
