// The player is in charge of the film: buttons, drag, skip, the switches, "Watch again", less motion. Real mouse and keys on the page.
//   node tools/turn.mjs node tools/film-hands.mjs [--page x.html] [--size pc|tall]
import { withJobs, arg, SIZES, OUT } from './film-lib.mjs';

const size = arg('size', 'pc'), touch = size !== 'pc' && size !== 'hd', [W, H] = SIZES[size];
if (!process.argv.includes('--only')) process.argv.push('--only', 'harbour-fold');
let bad = 0;
const note = (what, ok, more = '') => { console.log(`${ok ? 'ok ' : 'BAD'} ${what} ${more}`); if (!ok) { bad++; process.exitCode = 1; } };
await withJobs({ size, extra: ['--mute-audio'] }, async (page, [, , , plans]) => {
  const wait = (ms) => page.waitForTimeout(ms), $ = (f, a) => page.evaluate(f, a);
  const now = () => $(() => ({ phase: game.ui.phase, step: game.ui.step, film: film.now, tick: game.ui.tick, showing: !!game.ui.showing, playing: game.ui.playing, pos: game.view.camera.position.toArray().map((v) => +v.toFixed(2)), desk: document.querySelector('#tray').getBoundingClientRect().height }));
  const press = async (act) => { const b = page.locator(`[data-act="${act}"]`).filter({ visible: true }).first(); await b.waitFor({ timeout: 6000 }); if (touch) await b.tap(); else await b.click(); };
  const fire = async () => {
    await $((p) => {
      const { state } = game, plan = state.plan;
      plan.stroke = null; plan.prep = []; plan.charges = p.charges.map((c) => ({ id: c.id, type: c.type, base: c.delay })); state.protect.street = true; state.job.budget = 1e6; state.save();
      for (const act of ['step fire', 'clear']) { const b = document.createElement('button'); b.dataset.act = act; document.body.append(b); b.click(); b.remove(); }
    }, plans.good);
    await page.waitForFunction(() => game.ui.phase === 'plunger', null, { timeout: 60000 });
    await wait(200); await page.keyboard.down('Space');
    await page.waitForFunction(() => game.ui.phase === 'playing', null, { timeout: 9000 }); await wait(150); // still down: that is no "skip"
    await page.keyboard.up('Space'); await wait(700);
  };
  const seconds = () => $(() => film.now?.t ?? null);
  await page.keyboard.press('Shift');

  await fire();
  let s = await now(); note('the film runs, Space that is still down does not skip it', s.phase === 'playing' && !!s.film, JSON.stringify(s.film));
  await wait(1200); await page.screenshot({ path: `${OUT}/hands-${size}-film.jpg`, quality: 85 });
  const t0 = Date.now(); await page.keyboard.press('Space');
  s = await now(); note('Space: the result at once', s.phase === 'done' && s.step === 'inspect' && !s.film, `${Date.now() - t0} ms`);
  await wait(500);
  note('skipping leaves no rest of the fall', !(await now()).playing);

  await press('again'); await wait(900);
  s = await now(); note('watch again: another film without the sheet', !!s.film && s.showing && s.desk === 0); const a = s.pos;
  await page.screenshot({ path: `${OUT}/hands-${size}-again.jpg`, quality: 85 });
  await page.keyboard.press('Escape'); await wait(500);
  s = await now(); note('Esc: back at the sheet', !s.film && !s.showing && s.desk > 0 && s.step === 'inspect');
  await press('again'); await wait(900); s = await now(); note('the third film stands somewhere else', JSON.stringify(s.pos) !== JSON.stringify(a), `${a} / ${s.pos}`);
  await page.waitForFunction(() => !game.ui.showing, null, { timeout: 40000 }); await wait(600);
  s = await now(); note('it ends at the sheet by itself', s.desk > 0 && s.step === 'inspect');
  await page.screenshot({ path: `${OUT}/hands-${size}-sheet.jpg`, quality: 85 });

  await fire();
  s = await now(); note('the second fall: the short film', s.film?.shot === 'break' && s.film.t < 2, JSON.stringify(s.film));
  if (!touch) {
    const p0 = await $(() => game.view.camera.position.toArray());
    await page.mouse.move(W / 2, H / 3); await page.mouse.down(); await page.mouse.move(W / 2 + 6, H / 3, { steps: 1 });
    const p1 = await $(() => game.view.camera.position.toArray());
    note('dragging takes the camera where it is', (await seconds()) === null && Math.hypot(...p0.map((v, i) => v - p1[i])) < 4, `${Math.hypot(...p0.map((v, i) => v - p1[i])).toFixed(2)} m`);
    await page.mouse.up();
  } else await press('cam drone');
  s = await now(); note('the fall goes on', s.phase === 'playing' && s.playing);
  await press('skip'); await wait(400); note('the button skips', (await now()).phase === 'done');

  await fire(); await press('cam roof'); await wait(300);
  s = await now(); note('a camera button switches the film off', s.phase === 'playing' && !s.film);
  await press('film'); await press('film'); await wait(200);
  s = await now(); note('the film comes back at this moment', !!s.film && s.film.t > 0.8, JSON.stringify(s.film));
  await press('film'); await press('skip'); await wait(300);
  await fire(); note('switched off: remembered', !(await now()).film); await page.keyboard.press('Escape'); await wait(300);
  note('Esc skips without a film, too', (await now()).phase === 'done');

  await $(() => game.state.set('film', true));
  await page.emulateMedia({ reducedMotion: 'reduce' }); await wait(200);
  note('less motion follows the system', await $(() => document.documentElement.classList.contains('calm')));
  await fire(); const c0 = (await now()).pos; await wait(1500); const c1 = (await now()).pos;
  note('less motion: the view stands still during the blast', !(await now()).film && JSON.stringify(c0) === JSON.stringify(c1), `${c0} / ${c1}`);
  await page.keyboard.press('Space'); await wait(300);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
});
console.log(bad ? `${bad} bad` : 'all good');
