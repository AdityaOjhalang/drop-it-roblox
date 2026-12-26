// Pictures of the town in the built page, per level: start camera, street, workers at work, result (and extra close looks).
//   node tools/turn.mjs node tools/look-town.mjs <stage> [levels] [views]      -> out/town/<stage>-<level>-<view>.jpg
//   node tools/turn.mjs node tools/look-town.mjs join                          -> out/town/ba-<level>-<view>.jpg (before | after)
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';
import { examples, levelExamples } from '../src/sim/index.js';

process.chdir(fileURLToPath(new URL('..', import.meta.url)));
const LEVELS = ['harbour-house', 'brick-house', 'pencil-office', 'glass-tower'];
const VIEWS = ['start', 'street', 'workers', 'result'];
// extra looks: [position, target] in metres
const CLOSE = { trees: [[-27, 5, 33], [-42, 5, 4]], far: [[30, 26, 46], [-90, 30, -260]], side: [[-34, 9, 34], [-30, 6, -6]], right: [[30, 9, 34], [36, 6, -6]], back: [[4, 16, 34], [-6, 4, -40]], ground: [[22, 14, 34], [4, 0, 14]], high: [[60, 70, 75], [0, 0, 5]] };
const [stage = 'before', levels = LEVELS.join(','), views = VIEWS.join(',')] = process.argv.slice(2);
mkdirSync('out/town', { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--autoplay-policy=no-user-gesture-required'] });
const errors = [];
try {
  if (stage === 'join') await join();
  else for (const level of levels.split(',')) await shoot(level);
} finally {
  await browser.close();
  if (errors.length) console.log('ERRORS:\n' + [...new Set(errors)].slice(0, 10).join('\n'));
}

async function shoot(level) {
  const context = await browser.newContext({ viewport: { width: 1600, height: 900 } });
  await context.addInitScript(() => localStorage.setItem('dropit-pro-story', JSON.stringify({ tutor: 3, shots: {} })));
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(e.stack));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 500)); });
  const t0 = Date.now();
  await page.goto(`${pathToFileURL(process.env.PAGE ?? '../release/drop-it-pro.html').href}?level=${level.split("-")[0]}&open=1`);
  await page.waitForFunction(() => window.game?.crew, null, { timeout: 90000 });
  console.log(level, 'loaded after', ((Date.now() - t0) / 1000).toFixed(1), 's');
  await page.waitForTimeout(2500);
  const want = views.split(',');
  const bare = (on) => page.evaluate((on) => { for (const e of document.body.children) if (e.id !== 'view') e.style.visibility = on ? 'hidden' : ''; }, on);
  const shot = async (name) => { await bare(true); await page.screenshot({ path: `out/town/${stage}-${level}-${name}.jpg`, quality: 92, type: 'jpeg' }); await bare(false); };
  if (want.includes('start')) await shot('start');
  if (want.includes('street')) { await page.keyboard.press('Digit1'); await page.waitForTimeout(1800); await shot('street'); }
  for (const [name, [position, target]] of Object.entries(CLOSE)) {
    if (!want.includes(name)) continue;
    await page.evaluate(([position, target]) => window.game.view.setCamera(position, target), [position, target]);
    await page.waitForTimeout(600);
    await shot(name);
  }
  if (want.includes('workers') || want.includes('crew')) {
    await page.evaluate(() => window.game.show(window.game.level.jobs[1].id)); // the first job is taught: no "charge this floor"
    await page.waitForTimeout(1500);
    await page.locator('[data-act="step charges"]').first().click();
    await page.waitForTimeout(1500);
    await page.locator('[data-act="chargefloor"]').first().click();
    await page.waitForTimeout(330);
    if (want.includes('workers')) await shot('workers');
    if (want.includes('crew')) {
      // close to each worker, from the middle of the floor
      await page.waitForTimeout(3000);
      for (let n = 0; n < 4; n++) {
        await page.evaluate((n) => { const g = window.game, w = g.crew.crew[n], b = g.view.building, y = b.levels[g.ui.floor], dx = (b.xs[0] + b.xs.at(-1)) / 2 - w.x, dz = (b.zs[0] + b.zs.at(-1)) / 2 - w.z, d = Math.hypot(dx, dz) || 1; g.view.setCamera([w.x + (dx / d) * 2.6, y + 1.9, w.z + (dz / d) * 2.6 + 0.3], [w.x, y + 0.95, w.z]); }, n);
        await page.waitForTimeout(80);
        await shot('crew' + n);
      }
    }
  }
  if (want.includes('result') || want.includes('rubble')) {
    await page.evaluate(() => window.game.show(window.game.level.jobs[0].id));
    await page.waitForTimeout(800);
    const plan = level === 'harbour-house' ? examples.foldWell : Object.values(levelExamples[level])[0].good;
    await page.evaluate((plan) => {
      const s = window.game.state, p = s.plan;
      const has = new Set(window.game.level.building().members.map((m) => m.id)); p.prep = plan.prep.filter((o) => has.has(o.id)).map((o) => ({ ...o })); p.stroke = null; p.floorExtra = p.floorExtra.map(() => 0);
      p.charges = plan.charges.filter((c) => has.has(c.id)).map((c) => ({ id: c.id, type: c.type, base: c.delay }));
      s.protect.street = true;
      window.game.level.prices && Object.assign(window.game.state.job, { budget: 1e9 });
    }, plan);
    await page.locator('[data-act="step fire"]').first().click();
    await page.locator('[data-act="clear"]').first().click({ timeout: 4000 }).catch(() => {});
    await page.waitForFunction(() => window.game.ui.phase === 'plunger', null, { timeout: 40000 }).catch(async (e) => { await page.screenshot({ path: 'out/town/debug.jpg' }); console.log(await page.evaluate(() => [window.game.ui.phase, window.game.ui.step, document.querySelector('#tray').innerText])); throw e; });
    await page.keyboard.down('Space'); await page.waitForTimeout(900); await page.keyboard.up('Space');
    await page.waitForFunction(() => window.game.ui.phase === 'done', null, { timeout: 120000 });
    await page.waitForTimeout(4500);
    if (want.includes('result')) await shot('result');
    if (want.includes('rubble')) {
      for (const [name, [dx, dy, dz]] of [['rubble', [9, 6, 13]], ['rubble2', [-5, 2.6, 7]]]) {
        await page.evaluate(([dx, dy, dz]) => { const g = window.game, r = g.ui.result.rubble, x = (r.x0 + r.x1) / 2, z = (r.z0 + r.z1) / 2; g.view.setCamera([x + dx, dy, z + dz + (r.z1 - r.z0) * 0.2], [x, 1, z]); }, [dx, dy, dz]);
        await page.waitForTimeout(600);
        await shot(name);
      }
    }
  }
  await context.close();
}

async function join() {
  const page = await browser.newPage({ viewport: { width: 1920, height: 540 } });
  const src = (f) => `data:image/jpeg;base64,${readFileSync(f).toString('base64')}`;
  for (const level of LEVELS) for (const view of VIEWS) {
    const a = `out/town/before-${level}-${view}.jpg`, b = `out/town/after-${level}-${view}.jpg`;
    if (!existsSync(a) || !existsSync(b)) continue;
    const cell = (label, f) => `<figure><img src="${src(f)}"><figcaption>${label}</figcaption></figure>`;
    await page.setContent(`<style>body{margin:0;background:#111;display:grid;grid-template-columns:1fr 1fr;gap:8px}figure{margin:0;position:relative}img{width:100%;display:block}
      figcaption{position:absolute;left:8px;top:8px;font:600 18px Arial;color:#fff;background:#000a;padding:3px 10px}</style>${cell('before', a)}${cell('after', b)}`);
    await page.screenshot({ path: `out/town/ba-${level}-${view}.jpg`, quality: 90, type: 'jpeg', fullPage: true });
    console.log(`out/town/ba-${level}-${view}.jpg`);
  }
}
