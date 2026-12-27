// How smooth is it? Plays every level through the page, from the siren over the plunger to the result, and measures every picture.
//   node tools/turn.mjs --alone node tools/film-perf.mjs [--only harbour,glass] [--plans good,bad] [--size hd|pc|tall|wide] [--cpu 4] [--q low|middle|high] [--px 2] [--shots] [--again] [--page x.html]
// The table: pictures a second (middle), then ms for a picture: the middle one, the 99 % one, the longest and when that was
// (seconds from the plunger, tick of the fall, shot of the film), and how many took longer than 33 ms.
// "work": ms our own code took for a picture (99 % one and longest). When a picture came late but the work was short, something else had
// the computer. "idle": the longest picture in the two seconds before, when nothing happens: the noise of this measurement.
// "before": the longest picture while the siren sounds. There the page prepares everything (effects, film), so there a stop is allowed.
//
// The hook for tests and clips, picture by picture (it is in src/main.js, the page has it as `window.film`):
//   await film.start(plan, { take: 0, short: false })   opens the film of this plan (a plan of src/sim) in the open job. take 1 and 2:
//                                                       the other angles. only: true gives back only the film, nothing is shown.
//   film.at(seconds, 1 / 60)                            draws the picture of this moment; what happened since the last call is
//                                                       caught up in steps of 1/60 s. Gives back { pos, at, fov, shot, tick }.
//   film.stop()                                         back to the job.
//   For a clip: for (let i = 0; i <= seconds * 60; i++) { film.at(i / 60); take a picture of the page }
import { withJobs, arg, has, OUT } from './film-lib.mjs';

const kinds = (arg('plans') ?? 'good').split(','), size = arg('size', 'hd'), touch = size === 'tall' || size === 'wide', rows = [];
/** adds up how long the callbacks of one picture take */
const clockwork = () => {
  const real = window.requestAnimationFrame.bind(window), work = window.work = { at: 0, ms: 0, last: 0 };
  window.requestAnimationFrame = (fn) => real((now) => { if (now !== work.at) { work.last = work.ms; work.ms = 0; work.at = now; } const t = performance.now(); fn(now); work.ms += performance.now() - t; });
};
await withJobs({ size, extra: ['--mute-audio'], init: clockwork }, async (page, [name, , , plans]) => {
  if (arg('cpu')) { const c = await page.context().newCDPSession(page); await c.send('Emulation.setCPUThrottlingRate', { rate: Number(arg('cpu')) }); }
  for (const kind of kinds) {
    if (kind !== kinds[0]) { await page.evaluate(() => window.game.ui.step === 'inspect' && document.querySelector('[data-act="change"],[data-act="step charges"]')?.click()); await page.waitForTimeout(600); }
    await page.keyboard.press('Shift'); await page.waitForTimeout(700); // the first press wakes the sound, as it does for a player long before
    const idle = await page.evaluate(() => new Promise((ok) => { let last = 0, most = 0, n = 0; const f = (now) => { if (last) most = Math.max(most, now - last); last = now; if ((n += 1) < 240) requestAnimationFrame(f); else ok(most); }; requestAnimationFrame(f); }));
    const why = await page.evaluate((p) => {
      const { state, ui } = window.game, plan = state.plan;
      plan.prep = (p.prep ?? []).map((o) => ({ ...o })); plan.stroke = null; plan.floorExtra = plan.floorExtra.map(() => 0);
      plan.charges = p.charges.map((c) => ({ id: c.id, type: c.type, base: c.delay }));
      state.protect.street = true; state.job.budget = 1e6; state.save();
      const press = (act) => { const b = document.createElement('button'); b.dataset.act = act; document.body.append(b); b.click(); b.remove(); };
      const log = window.took = []; let last = 0;
      const tick = (now) => { if (last) log.push([now - last, ui.phase, now, ui.tick, window.film.now?.shot ?? '', work.last || work.ms]); last = now; if (window.took === log) requestAnimationFrame(tick); };
      requestAnimationFrame(tick);
      press('step fire'); press('clear');
      return ui.phase === 'count' ? null : document.querySelector('#tray').textContent.slice(0, 200);
    }, plans[kind]);
    if (why) { console.log(`${name} ${kind}: does not fire: ${why}`); continue; }
    const shot = async (what) => { if (has('shots')) await page.screenshot({ path: `${OUT}/play-${name}-${kind}-${size}-${what}.jpg`, quality: 80 }); };
    await page.waitForFunction(() => window.game.ui.phase === 'plunger', null, { timeout: 60000 });
    await page.waitForTimeout(300); // the hand takes the handle
    if (touch) { await page.evaluate(() => dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }))); } else await page.keyboard.down('Space');
    await page.waitForFunction(() => window.game.ui.phase === 'playing', null, { timeout: 20000 });
    if (touch) await page.evaluate(() => dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' }))); else await page.keyboard.up('Space');
    if (has('shots')) { await page.waitForTimeout(2200); await shot('film'); }
    await page.waitForFunction(() => window.game.ui.phase === 'done', null, { timeout: 90000 });
    await page.waitForTimeout(1500);
    await shot('result');
    if (has('again')) { // watch again: the other film, measured in place of the first one
      await page.evaluate(() => { window.took.length = 0; const b = document.createElement('button'); b.dataset.act = 'again'; document.body.append(b); b.click(); b.remove(); });
      await page.waitForFunction(() => { const { ui } = window.game; return !ui.playing || ui.settled; }, null, { timeout: 90000 }); await page.waitForTimeout(1500);
    }
    const log = await page.evaluate(() => { const l = window.took; window.took = null; return l; });
    const start = has('again') ? 0 : log.findIndex((o) => o[1] === 'plunger'), t0 = (log.find((o) => o[1] === 'playing') ?? log[start])[2];
    const run = log.slice(start + 1), ms = run.map((o) => o[0]).sort((a, b) => a - b), worst = run.reduce((a, b) => (b[0] > a[0] ? b : a));
    const own = run.map((o) => o[5]).sort((a, b) => a - b);
    const before = Math.max(...log.slice(0, start + 1).filter((o) => o[1] === 'count').map((o) => o[0]));
    rows.push({ level: `${name} ${kind}`, step: await page.evaluate(() => window.game.view.stats.level), pictures: ms.length, 'per s': Math.round(1000 / ms[ms.length >> 1]), middle: +ms[ms.length >> 1].toFixed(1), '99 %': +ms[Math.floor(ms.length * 0.99)].toFixed(1), longest: +worst[0].toFixed(1), at: `${((worst[2] - t0) / 1000).toFixed(2)} s, tick ${Math.round(worst[3])} ${worst[1]} ${worst[4]}`, '> 33 ms': ms.filter((v) => v > 33.4).length, 'work 99 %': +own[Math.floor(own.length * 0.99)].toFixed(1), 'work longest': +own.at(-1).toFixed(1), idle: Math.round(idle), before: Math.round(before) });
    if (has('list')) console.log(name, kind, run.filter((o) => o[0] > 25).map((o) => `${((o[2] - t0) / 1000).toFixed(2)}s:${o[0].toFixed(0)}ms`).join(' '));
  }
});
console.table(rows);
