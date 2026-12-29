// Plays Drop It Pro as a stranger who ignores hints, tries strange actions, reloads mid-way, and blocks storage.
// Verifies clear explanations, one thing to try, no dead ends, and zero console/page errors.
//   node tools/turn.mjs node tools/page-stranger.mjs
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const url = pathToFileURL(`${root}../release/drop-it-pro.html`).href;
const dir = `${root}out/page/stranger`;
mkdirSync(dir, { recursive: true });

const errors = [];
const checks = [];
const note = (name, ok, detail = '') => {
  checks.push({ name, ok, detail });
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) errors.push(`${name}: ${detail}`);
};

const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
try {
  // ---------------- Run 1: main stranger session (ignores hints, random order, bad falls, reload)
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 } });
  await ctx.addInitScript(() => {
    if (!localStorage.getItem('dropit-pro-story')) localStorage.setItem('dropit-pro-story', JSON.stringify({ tutor: 3, shots: {} }));
  });
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text().slice(0, 300)}`); });
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.stack.slice(0, 500)}`));
  const wait = (ms) => page.waitForTimeout(ms);
  const act = async (a) => {
    const el = page.locator(`[data-act="${a}"]`).filter({ visible: true }).first();
    await el.waitFor({ state: 'visible', timeout: 8000 });
    await el.click();
    await wait(120);
  };
  const planPoint = (x, z) => page.evaluate(([x, z]) => {
    const c = document.querySelector('#plan'), r = c.getBoundingClientRect(), s = Math.min(r.width / 33.2, r.height / 16.6);
    return [r.left + r.width / 2 + x * s, r.top + r.height / 2 + (z - 0.3) * s];
  }, [x, z]);
  const onPlan = async (x, z) => { const p = await planPoint(x, z); await page.mouse.click(...p); await wait(100); };
  const stroke = async (...pts) => {
    const list = [];
    for (const p of pts) list.push(await planPoint(...p));
    await page.mouse.move(...list[0]);
    await page.mouse.down();
    for (const [nx, ny] of list.slice(1)) await page.mouse.move(nx, ny, { steps: 6 });
    await page.mouse.up();
    await wait(150);
  };
  const fireAndInspect = async (shotName) => {
    await act('step protect');
    if (!(await page.evaluate(() => window.game.state.protect.street))) await act('toggle street');
    await act('step fire');
    await act('clear');
    await page.waitForFunction(() => window.game.ui.phase === 'plunger', null, { timeout: 30000 });
    await page.keyboard.down('Space'); await wait(900); await page.keyboard.up('Space');
    await page.waitForFunction(() => window.game.ui.phase === 'done', null, { timeout: 60000 });
    await wait(600);
    if (shotName) await page.screenshot({ path: `${dir}/${shotName}.png` });
    const info = await page.evaluate(() => {
      const r = window.game.ui.result;
      const changeBtn = !!document.querySelector('[data-act="change"]');
      const jobsBtn = !!document.querySelector('[data-act="step job"]');
      return {
        summary: r?.summary ?? '', tryThis: r?.tryThis ?? '', down: r?.down,
        hasPct: (r?.summary ?? '').includes('%'),
        hasChange: changeBtn, hasJobs: jobsBtn,
        hasEmergency: !!document.querySelector('[data-act="emergency"]'),
        hasBall: !!document.querySelector('[data-act="ball"]'),
        causesOpen: !!document.querySelector('.causes'),
      };
    });
    return info;
  };

  await page.goto(url);
  await page.locator('#play').click(); // the page opens on the start screen
  await page.waitForFunction(() => window.game && window.menu.scene === 'off', null, { timeout: 60000 });

  // 1. Open every step in random order (including inspect before any run)
  for (const s of ['protect', 'fire', 'prepare', 'look', 'charges', 'job', 'charges', 'protect', 'look']) {
    await act(`step ${s}`);
  }
  await page.evaluate(() => { document.querySelector('[data-act="step inspect"]')?.click(); });
  note('random step order stays alive', await page.evaluate(() => window.game.ui.step === 'look'));

  // Switch to carpark job (no tutorial) to freely test stranger mistakes
  await act('step job');
  await act('job harbour carpark');

  // 2. Press Undo 10 times on an empty history
  for (let i = 0; i < 10; i++) await page.evaluate(() => window.game.ui.phase === 'idle' && document.querySelector('[data-act="undo"]')?.click());
  note('undo 10 times safely', await page.evaluate(() => window.game.state.plan.charges.length === 0));

  // 3. Fire with only 3 charges
  await act('step charges');
  await onPlan(-15, 6.3);
  await onPlan(-9, 6.3);
  await onPlan(-3, 6.3);
  const three = await fireAndInspect('01-three-charges');
  note('3 charges: plain summary & try-this', three.summary.length > 10 && !three.hasPct && three.tryThis.length > 5 && !three.causesOpen, `"${three.summary}" | Try: "${three.tryThis}"`);
  note('3 charges: no dead end (change/emergency/ball)', three.hasChange && three.hasJobs && (three.down || (three.hasEmergency && three.hasBall)));

  // 4. Test emergency charges button keeps plan and charges extra, and Change one thing carries tip to right step
  if (!three.down && three.hasEmergency) {
    await act('emergency');
    note('emergency charges returns to charges', await page.evaluate(() => window.game.ui.step === 'charges' && window.game.state.plan.charges.length === 3));
  } else {
    await act('change');
  }

  // 5. Paint from an edge, then paint twice
  await act('brush');
  await stroke([-15, 6.3], [15, -6.3]);
  const firstStroke = await page.evaluate(() => window.game.state.plan.stroke?.pts?.length ?? 0);
  await stroke([15, -6.3], [-15, 6.3]);
  const secondStroke = await page.evaluate(() => window.game.state.plan.stroke?.pts?.length ?? 0);
  note('paint from edge and paint twice', firstStroke >= 2 && secondStroke >= 2, `pts ${firstStroke} -> ${secondStroke}`);

  // 6. Reload in the middle — plan must survive
  const beforeReload = await page.evaluate(() => window.game.state.plan.charges.length);
  await page.reload();
  await page.locator('#play').click(); // the page opens on the start screen
  await page.waitForFunction(() => window.game && window.menu.scene === 'off', null, { timeout: 60000 });
  const afterReload = await page.evaluate(() => window.game.state.plan.charges.length);
  note('reload keeps plan', beforeReload === afterReload && afterReload === 3, `${beforeReload} -> ${afterReload}`);

  // 7. Charge only one upper floor (floor 3) and fire
  await act('step charges');
  await act('clearfloor');
  await page.evaluate(() => document.querySelector('#floors [data-act="floor 3"]')?.click());
  await wait(250);
  await act('type cut');
  for (const x of [-15, -9, -3, 3, 9, 15]) await onPlan(x, 6.3);
  await act('brush');
  await stroke([-15, 6.3], [15, 6.3]);
  const oneFloor = await fireAndInspect('02-one-upper-floor');
  note('one upper floor: plain summary & try-this', oneFloor.summary.length > 10 && !oneFloor.hasPct && oneFloor.tryThis.length > 5, `"${oneFloor.summary}" | Try: "${oneFloor.tryThis}"`);
  await act('change');
  const carried = await page.evaluate(() => ({ step: window.game.ui.step, hint: document.querySelector('#hint')?.textContent ?? '', hidden: document.querySelector('#hint')?.hidden }));
  note('change one thing repeats tip via Marta', !carried.hidden && carried.hint.includes(oneFloor.tryThis.slice(0, 20)), `step=${carried.step} hint="${carried.hint}"`);

  // 8. Weaken everything until needle says danger / falls
  await act('step job');
  await act('job harbour footprint');
  await act('reset');
  await act('step prepare');
  const prepList = await page.evaluate(() => {
    const acts = [...document.querySelectorAll('[data-act^="preview "]')].map((b) => b.dataset.act.replace('preview ', ''));
    return acts;
  });
  for (const item of prepList) {
    const sel = `[data-act="preview ${item}"]`;
    if (await page.locator(sel).count()) {
      await act(`preview ${item}`);
      await act('doit');
      await wait(80);
    }
  }
  const warnText = await page.locator('#gauge span').textContent();
  await page.screenshot({ path: `${dir}/03-weakened-danger.png` });
  note('weakening shows nervous/danger needle', /Nervous|Very nervous|Do not touch/i.test(warnText ?? ''), `needle="${warnText}"`);

  await ctx.close();

  // ---------------- Run 2: blocked localStorage
  const blockedCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await blockedCtx.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get() { throw new DOMException('blocked', 'SecurityError'); },
    });
  });
  const bpage = await blockedCtx.newPage();
  const berrs = [];
  bpage.on('pageerror', (e) => berrs.push(e.message));
  await bpage.goto(url);
  await bpage.locator('#play').click(); // the page opens on the start screen
  await bpage.waitForFunction(() => window.game && window.menu.scene === 'off', null, { timeout: 60000 });
  await bpage.locator('[data-act="step charges"]').click();
  await bpage.waitForTimeout(200);
  await bpage.locator('[data-act="step prepare"]').click();
  await bpage.waitForTimeout(200);
  note('blocked localStorage still plays cleanly', berrs.length === 0, berrs.join('; '));
  await blockedCtx.close();

  // ---------------- Run 3: own-plan hints are separate short lines (charge count vs weaken core)
  const hintCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await hintCtx.addInitScript(() => {
    localStorage.setItem('dropit-pro-story', JSON.stringify({ tutor: 2, shots: {} }));
    localStorage.setItem('dropit-pro-1', JSON.stringify({
      level: 'harbour', job: 'footprint',
      plans: { 'harbour:footprint': { goal: 'footprint', prep: [], charges: [], floorExtra: [0, 0, 0, 0, 0, 0] } },
      protect: {}, stars: {},
    }));
  });
  const hpage = await hintCtx.newPage();
  await hpage.goto(url);
  await hpage.locator('#play').click(); // the page opens on the start screen
  await hpage.waitForFunction(() => window.game && window.menu.scene === 'off', null, { timeout: 60000 });
  await hpage.locator('[data-act="step charges"]').click();
  await hpage.waitForTimeout(250);
  const hint1 = await hpage.locator('#hint').textContent();
  await hpage.screenshot({ path: `${dir}/04-own-hint-core.png` });
  const overlap1280 = await hpage.evaluate(() => {
    const h = document.querySelector('#hint').getBoundingClientRect();
    const m = document.querySelector('#money').getBoundingClientRect();
    return h.right > m.left - 2 && h.left < m.right + 2 && h.bottom > m.top && h.top < m.bottom;
  });
  note('1280px: Marta note does not cover money panel', !overlap1280);
  await hpage.locator('[data-act="step prepare"]').click();
  await hpage.waitForTimeout(200);
  const legendTxt = await hpage.locator('#legend').textContent();
  note('load view shows 4-colour word legend', /light/.test(legendTxt ?? '') && /heavy/.test(legendTxt ?? '') && /close to breaking/.test(legendTxt ?? ''), legendTxt);
  for (const id of ['K1-0', 'K2-0']) {
    await hpage.locator(`[data-act="preview ${id}:weaken"]`).click();
    await hpage.waitForTimeout(120);
    if (id === 'K1-0') {
      const ptrAtDoit = await hpage.evaluate(() => {
        const p = document.querySelector('#pointer').getBoundingClientRect();
        const d = document.querySelector('[data-act="doit"]').getBoundingClientRect();
        const b = document.querySelector('[data-act="preview K1-0:weaken"]').getBoundingClientRect();
        const distDo = Math.hypot(p.left - (d.left + d.width / 2), p.top - (d.top + d.height / 2));
        const distPrev = Math.hypot(p.left - (b.left + b.width / 2), p.top - (b.top + b.height / 2));
        return distDo < distPrev;
      });
      note('prepare preview arrow points to Do it', ptrAtDoit);
    }
    await hpage.locator('[data-act="doit"]').click();
    await hpage.waitForTimeout(120);
  }
  await hpage.locator('[data-act="step charges"]').click();
  await hpage.waitForTimeout(250);
  const hint2 = await hpage.locator('#hint').textContent();
  await hpage.screenshot({ path: `${dir}/05-own-hint-charges.png` });
  note('own plan hint 1 mentions core cheaper, not count', /core/i.test(hint1 ?? '') && /cheaper/i.test(hint1 ?? '') && !/16/.test(hint1 ?? ''), `"${hint1}"`);
  note('own plan hint 2 mentions ~16 charges, not core', /16/.test(hint2 ?? '') && !/core/i.test(hint2 ?? ''), `"${hint2}"`);
  await hintCtx.close();
} catch (e) {
  errors.push(`stopped: ${e.message.slice(0, 600)}`);
} finally {
  await browser.close();
}

console.log(`\n${checks.filter((c) => c.ok).length}/${checks.length} checks passed`);
if (errors.length) {
  console.error('ERRORS:\n' + errors.join('\n'));
  process.exitCode = 1;
} else {
  console.log('no errors');
}
