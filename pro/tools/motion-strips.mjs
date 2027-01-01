// Strips of pictures of what moves by our own hand, before (upper row) and after (lower row). The clock of the page is ours, so every picture is exact.
//   node tools/turn.mjs node tools/motion-strips.mjs before.html after.html [scene ...]      pictures in out/motion
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { LEVELS } from '../src/game/levels.js';

const [before, after, ...only] = process.argv.slice(2), W = 1600, HIGH = 900;
mkdirSync('out/motion', { recursive: true });
// press: a button of the game. step(ms): time goes on, 60 pictures a second. shoot: pictures every `each` ms
const SCENES = {
  floors: { each: 67, async play({ press, step, shoot }) { await press('step charges'); await press('floor all'); await step(1500); await press('floor 1'); await shoot(8); } },
  close: { each: 67, async play({ press, step, shoot }) { await press('step charges'); await press('floor 1'); await step(1500); await press('floor all'); await shoot(8); } },
  broken: { each: 50, async play({ press, step, shoot }) { await press('step job'); await step(1500); await press('step charges'); await step(250); await press('step job'); await shoot(8); } },
  bet: { each: 67, async play({ press, step, shoot }) { await press('step protect'); await step(1500); await press('bet'); await shoot(8); } },
  aims: { chaos: true, each: 50, async play({ press, step, shoot }) { await step(1500); await press('rock meteor'); await press('rock ball'); await press('rock foot'); await shoot(8); } },
  tall: { level: 'glass', each: 100, async play({ press, step, shoot }) { await press('step charges'); await press('floor all'); await step(1500); await press('floor 3'); await shoot(8); await press('floor all'); await shoot(8); } },
  plunger: { chaos: true, ...fires(async ({ press }) => { await press('type mega'); await press('fillall'); }) },
  film: fires(columns),
  nofilm: fires(async (o) => { await o.page.evaluate(() => window.game.state.set('film', false)); await columns(o); }),
};
async function columns({ page, press }) {
  await page.evaluate(() => { const g = window.game; g.level.building().members.filter((m) => m.kind === 'column' && m.storey === 0).forEach((m, i) => g.state.plan.charges.push({ id: m.id, type: 'cut', no: i + 1, base: i * 0.1 })); g.state.protect.street = true; });
  await press('step charges');
}
/** from the press to the first fire: the plunger has to be gone by then */
function fires(ready) {
  return { each: 50, async play({ page, press, step, shoot }) {
    await ready({ page, press }); await press('firenow');
    for (let i = 0; i < 400 && !await page.evaluate(() => window.game.ui.phase === 'plunger'); i++) await step(50);
    await step(500); await page.keyboard.down('Space');
    for (let i = 0; i < 200 && !await page.evaluate(() => window.game.ui.phase === 'playing'); i++) await step(17);
    await shoot(8, async () => console.log('   ', JSON.stringify(await page.evaluate(() => ({ tick: Math.round(window.game.ui.tick), blast: window.game.ui.runDamage.blastTick, plunger: !document.querySelector('#plunger').hidden })))));
    await shoot(8); await page.keyboard.up('Space');
  } };
}
const clock = () => {
  const raf = window.requestAnimationFrame.bind(window), real = performance.now.bind(performance), known = new WeakSet();
  let at = null, list = [], id = 1e6;
  performance.now = () => at ?? real();
  window.requestAnimationFrame = (f) => { if (at !== null) { list.push([++id, f]); return id; } return raf((t) => { if (at !== null) list.push([++id, f]); else f(t); }); };
  const stop = window.cancelAnimationFrame.bind(window);
  window.cancelAnimationFrame = (n) => { list = list.filter(([k]) => k !== n); stop(n); };
  window.hold = () => { at = real(); };
  window.stepTo = (ms) => {
    at += ms;
    for (const a of document.getAnimations()) {
      if (!known.has(a)) { known.add(a); a.pause(); a.currentTime = 0; }
      a.currentTime += ms;
      if (a.currentTime >= a.effect.getComputedTiming().endTime) a.finish();
    }
    const now = list; list = [];
    for (const [, f] of now) f(at);
  };
};
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
let bad = 0;
async function film(file, name) {
  const { chaos, each, play, level = 'harbour' } = SCENES[name], page = await (await browser.newContext({ viewport: { width: W, height: HIGH } })).newPage(), shots = [];
  page.on('pageerror', (e) => { bad++; console.log('  WRONG', name, e.stack.slice(0, 400)); });
  await page.addInitScript(clock);
  await page.addInitScript((s) => localStorage.setItem('dropit-pro-1', JSON.stringify(s)), { level, job: LEVELS.find((l) => l.id === level).jobs[0].id, plans: {}, protect: {}, stars: Object.fromEntries(LEVELS.flatMap((l) => l.jobs.map((j) => [`${l.id}:${j.id}`, 3]))), trained: true });
  await page.goto(pathToFileURL(resolve(file)).href);
  await page.waitForFunction(() => document.querySelector('.city.seen') && !window.menu.busy, null, { timeout: 60000 });
  if (chaos) {
    await page.locator('#mainkeys [data-go="chaos"]').click(); await page.waitForTimeout(2600);
    await page.locator('#tags [data-go="house harbour"]').click(); await page.waitForTimeout(2400);
    await page.locator('#contract [data-go="take"]').click();
  } else await page.locator('#menu [data-go="play"]').first().click();
  await page.waitForFunction((l) => window.menu.scene === 'off' && !window.menu.busy && window.game?.level.id === l, level, { timeout: 90000 });
  await page.waitForTimeout(3000);
  await page.evaluate(() => window.hold());
  const step = async (ms) => { await page.evaluate((n) => { for (let i = 0; i < n; i++) window.stepTo(1000 / 60); }, Math.max(1, Math.round(ms * 0.06))); await page.waitForTimeout(0); };
  const press = (a) => page.evaluate((v) => { const b = document.createElement('button'); b.dataset.act = v; document.querySelector('#tray').append(b); b.click(); b.remove(); }, a);
  const shoot = async (n, each_) => { for (let i = 0; i < n; i++) { await each_?.(); shots.push((await page.screenshot({ type: 'jpeg', quality: 88 })).toString('base64')); await step(each); } };
  await play({ page, press, step, shoot });
  await page.close();
  return shots;
}
for (const name of only.length ? only : Object.keys(SCENES)) {
  const rows = [await film(before, name), await film(after, name)], page = await browser.newPage({ viewport: { width: 8 * 400, height: 2 * (225 * Math.ceil(rows[0].length / 8) + 30) } });
  await page.setContent(`<style>body{margin:0;background:#111;color:#fff;font:20px sans-serif}div{display:flex;flex-wrap:wrap}img{width:400px;height:225px;display:block}p{margin:0;height:30px;line-height:30px}</style>${rows.map((r, i) => `<p>${i ? 'after' : 'before'} · ${name} · every ${SCENES[name].each} ms</p><div>${r.map((s) => `<img src="data:image/jpeg;base64,${s}">`).join('')}</div>`).join('')}`);
  await page.screenshot({ path: `out/motion/${name}.jpg`, type: 'jpeg', quality: 88 }); await page.close();
  console.log(`out/motion/${name}.jpg`);
}
await browser.close(); process.exitCode = bad ? 1 : 0;
