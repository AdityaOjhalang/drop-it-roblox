// Does the sound stop when it should? Fires in the built page and listens to every AudioContext behind the volume: mute in the middle of a fall,
// skip, watch again and skip, away into the plan and to the city in the middle of it, in slow motion.
//   node tools/turn.mjs --free 5 node tools/page-sound.mjs [--page x.html] [--only harbour]
import { withJobs, arg, has, root } from './film-lib.mjs';

const ear = () => {
  const Real = window.AudioContext, ears = [];
  window.AudioContext = class extends Real {
    #tap = null;
    get destination() { if (!this.#tap) { this.#tap = this.createAnalyser(); this.#tap.fftSize = 4096; this.#tap.connect(super.destination); ears.push([this, this.#tap]); } return this.#tap; }
  };
  const wave = new Float32Array(4096);
  window.heard = [];
  setInterval(() => { let sum = 0; for (const [ctx, tap] of ears) if (ctx.state === 'running') { tap.getFloatTimeDomainData(wave); let s = 0; for (const v of wave) s += v * v; sum += s / 4096; } window.heard.push([performance.now(), 10 * Math.log10(sum + 1e-12)]); }, 50);
};
let bad = 0;
if (!arg('only')) process.argv.push('--only', 'harbour-fold,theatre-yard');
if (!arg('page')) process.argv.push('--page', `${root}../release/drop-it-pro.html`);
await withJobs({ extra: ['--mute-audio'], init: ear }, async (page, [name, , , plans]) => {
  const wait = (ms) => page.waitForTimeout(ms), press = (act) => page.evaluate((a) => { const b = document.createElement('button'); b.dataset.act = a; document.body.append(b); b.click(); b.remove(); }, act);
  const now = () => page.evaluate(() => performance.now());
  const level = (from, to = 1e12) => page.evaluate(([a, b]) => { const l = window.heard.filter(([t]) => t >= a && t <= b).map((o) => o[1]); return { most: +Math.max(...l).toFixed(1), last: +l.slice(-6).reduce((s, v) => s + v / Math.min(6, l.length), 0).toFixed(1), row: l.filter((_, i) => i % 5 === 0).map(Math.round).join(' ') }; }, [from, to]);
  const say = (what, ok, r) => { if (!ok) bad++; console.log(ok ? 'ok  ' : 'BAD ', name, what, `most ${r.most} dB, last ${r.last} dB`, has('list') ? r.row : ''); };
  async function fire() {
    await page.evaluate((p) => { const { state } = window.game, plan = state.plan; plan.prep = (p.prep ?? []).map((o) => ({ ...o })); plan.charges = p.charges.map((c) => ({ id: c.id, type: c.type, base: c.delay })); plan.floorExtra = plan.floorExtra.map(() => 0); state.protect.street = true; state.job.budget = 1e6; state.save(); }, plans.good);
    await press('step fire'); await press('clear');
    await page.waitForFunction(() => window.game.ui.phase === 'plunger', null, { timeout: 60000 });
    await wait(200); await page.keyboard.down('Space');
    await page.waitForFunction(() => window.game.ui.phase === 'playing', null, { timeout: 20000 });
    await page.keyboard.up('Space');
  }
  const tick = (n) => page.waitForFunction((k) => window.game.ui.tick >= window.game.ui.run.fireTick + k, n, { timeout: 30000 });
  await page.evaluate(() => window.game.state.set('music', false)); // the city has its music; here the job must be silent
  await page.keyboard.press('Shift'); await wait(500);

  await fire(); await tick(100);
  let t = await now(); await press('mute'); await wait(3000);
  const before = await level(t - 1200, t), after = await level(t + 250);
  say('the fall before mute', before.most > -30, before);
  say('muted in the middle of a fall: silent after 0.25 s', after.most < -90, after);
  await page.waitForFunction(() => window.game.ui.phase === 'done', null, { timeout: 60000 }); await wait(1500);
  say('still silent on the result', (await level(t + 250)).most < -90, await level(t + 250));
  t = await now(); await press('mute'); await wait(1500);
  say('sound on again: the town and the last stones, no rumble', (await level(t)).last < -30, await level(t));

  // the town alone lies near -35 dB
  const skipped = async (what) => { const t = await now(); await page.keyboard.press('Escape'); await wait(8000); const early = await level(t + 1000, t + 2500), late = await level(t + 4500); say(`${what}: one second later the fall is over`, early.most < -20, early); say(`${what}: after 4.5 s only the town`, late.most < -30, late); };
  await wait(2500); await press('again'); await tick(100); await skipped('watch again, skipped');
  await press('step charges'); await wait(500); await fire(); await tick(100); await skipped('skipped in the middle of a fall');

  // a job is left while the fall is shown again: into another tab, and to the city; both while the time runs slowly
  const slowly = () => page.evaluate(() => new Promise((ok) => { const t0 = performance.now(); let last = 0; const look = () => { const { tick, run } = window.game.ui, d = tick - last; last = tick; if (tick > run.fireTick && d > 0 && d < 0.7) ok(+d.toFixed(2)); else if (performance.now() - t0 > 12000) ok(null); else requestAnimationFrame(look); }; look(); }));
  for (const [what, out] of [['into the plan', 'step charges'], ['to the city', 'city']]) {
    if (out === 'city') { await fire(); await page.waitForFunction(() => window.game.ui.phase === 'done', null, { timeout: 60000 }); await wait(2500); }
    await press('again'); const slow = await slowly(); if (!slow) console.log('     no slow motion found');
    const t = await now(); await press(out); await wait(8000);
    const r = await level(t + 4500), early = await level(t + 1000, t + 2500);
    if (out !== 'city') say(`left ${what} in slow motion: one second later the fall is over`, early.most < -30, early);
    say(`left ${what} in slow motion (${slow} ticks a picture): silent after 4.5 s`, r.most < -60, r);
  }
});
process.exitCode ||= bad ? 1 : 0;
