// Stops and memory: what the player feels when a level opens, at "Again", at the jump to the end and at the result, and
// whether opening and leaving levels eleven times lets memory grow.
//   node tools/turn.mjs --alone node tools/page-quality.mjs [pc|phone] [--q low|middle|high] [--page file.html] [--only glass]
import { chromium } from 'playwright-core';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { JOBS, SIZES, arg } from './film-lib.mjs';

const root = fileURLToPath(new URL('..', import.meta.url)), mode = process.argv[2] === 'phone' ? 'phone' : 'pc';
const [width, height] = SIZES[mode === 'phone' ? 'tall' : 'hd'], touch = mode === 'phone';
const q = arg('q') ? `?q=${arg('q')}` : '', file = pathToFileURL(resolve(arg('page') ?? `${root}../release/drop-it-pro.html`)).href;
const LEVELS = ['harbour', 'brick', 'pencil', 'glass', 'street', 'theatre', 'drum'].filter((l) => !arg('only') || arg('only').split(',').includes(l));
const errors = [], rows = [];
let fails = 0;
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--mute-audio', '--js-flags=--expose-gc'] });
try {
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch }), page = await context.newPage();
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
  page.on('pageerror', (e) => errors.push(e.stack.slice(0, 500)));
  await page.addInitScript(() => {
    localStorage.setItem('dropit-pro-story', JSON.stringify({ tutor: 3, shots: {} }));
    const log = window.pictures = []; let last = 0;
    const tick = (now) => { if (last) log.push([now - last, now]); last = now; requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  });
  await page.goto(file + q);
  await page.waitForFunction(() => window.menu, null, { timeout: 90000 });
  const press = (where, key, value) => page.evaluate(([w, k, v]) => { const b = document.createElement('button'); b.dataset[k] = v; (document.querySelector(w) ?? document.body).append(b); b.click(); b.remove(); }, [where, key, value]);
  const act = (value) => press('body', 'act', value);
  const since = () => page.evaluate(() => performance.now());
  /** the longest picture from t on */
  const longest = (t) => page.evaluate((from) => Math.round(window.pictures.filter((p) => p[1] - p[0] >= from).reduce((a, p) => Math.max(a, p[0]), 0)), t);
  const open = async (level) => {
    await press('#menu', 'go', `house ${level}`);
    await page.waitForTimeout(600);
    await press('#menu', 'go', 'take');
    await page.waitForFunction(() => window.menu.scene === 'off' && !window.menu.busy, null, { timeout: 120000 });
  };
  const leave = async () => {
    await act('city');
    await page.waitForFunction(() => window.menu.scene === 'board' && !window.menu.busy, null, { timeout: 60000 });
  };
  const row = (level, what, ms) => { rows.push({ level, what, 'longest ms': ms }); if (ms > 50) fails += 1; };
  const fire = async (plan) => {
    await page.evaluate((p) => {
      const { state } = window.game, mine = state.plan;
      mine.prep = (p.prep ?? []).map((o) => ({ ...o })); mine.stroke = null; mine.floorExtra = mine.floorExtra.map(() => 0);
      mine.charges = p.charges.map((c) => ({ id: c.id, type: c.type, base: c.delay }));
      state.protect.street = true; state.job.budget = 1e6; state.save();
    }, plan);
    await act('step fire'); await act('clear');
    await page.waitForFunction(() => window.game.ui.phase === 'plunger', null, { timeout: 60000 });
    await page.waitForTimeout(300);
    if (touch) await page.evaluate(() => dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }))); else await page.keyboard.down('Space');
    await page.waitForFunction(() => window.game.ui.phase === 'playing', null, { timeout: 20000 });
    if (touch) await page.evaluate(() => dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' }))); else await page.keyboard.up('Space');
  };

  for (const level of LEVELS) {
    const [, , job, plans] = JOBS.find(([, l]) => l === level);
    await open(level);
    let t = await since();
    await page.waitForTimeout(2500);
    row(level, `opens (${await page.evaluate(() => `${window.game.view.stats.level}, measured ${window.game.view.stats.measured?.toFixed(1)} ms`)})`, await longest(t));
    await act(`job ${level} ${job}`);
    await page.waitForTimeout(500);
    await page.keyboard.press('Shift'); await page.waitForTimeout(500);
    await fire(plans.good);
    await page.waitForTimeout(2500);
    t = await since();
    await act('skip'); // the jump to the end of the fall, and the result
    await page.waitForFunction(() => window.game.ui.phase === 'done', null, { timeout: 30000 });
    await page.waitForTimeout(2500);
    row(level, 'jump to the end and result', await longest(t));
    t = await since();
    await act('again');
    await page.waitForTimeout(2500);
    row(level, '"Watch again"', await longest(t));
    t = await since();
    await act('skip');
    await page.waitForTimeout(2000);
    row(level, 'jump to the end again', await longest(t));
    t = await since();
    await act('change');
    await page.waitForTimeout(1500);
    row(level, '"Change one thing"', await longest(t));
    await leave();
  }

  const cdp = await context.newCDPSession(page);
  const memory = async () => {
    for (let i = 0; i < 2; i++) await cdp.send('HeapProfiler.collectGarbage');
    await page.waitForTimeout(1500);
    const { usedSize } = await cdp.send('Runtime.getHeapUsage');
    return { heap: Math.round(usedSize / 1048576), canvases: await page.evaluate(() => document.querySelectorAll('canvas').length) };
  };
  const held = [], gpu = [];
  for (let i = 0; i < 11; i++) {
    const level = LEVELS[i % LEVELS.length];
    await open(level);
    await page.waitForTimeout(1200);
    gpu.push(await page.evaluate(() => { const { geometries, textures } = window.game.view.renderer.info.memory; return `${geometries}/${textures}`; }));
    await leave();
    held.push(await memory());
  }
  console.log(`memory after each of eleven times in and out, MB: ${held.map((h) => h.heap).join(' ')}; canvases: ${held.map((h) => h.canvases).join(' ')}; geometries/textures in the level: ${gpu.join(' ')}`);
  // the same level comes round every LEVELS.length times: compare like with like
  const grown = held.at(-1).heap - held.at(-1 - LEVELS.length).heap;
  if (grown > 25) { console.log(`memory grows: ${grown} MB`); process.exitCode = 1; }
} finally { await browser.close(); }
console.table(rows);
if (fails) { console.log(`${fails} of them over 50 ms`); process.exitCode = 1; }
if (errors.length) { console.log(`ERRORS:\n${[...new Set(errors)].join('\n')}`); process.exitCode = 1; }
