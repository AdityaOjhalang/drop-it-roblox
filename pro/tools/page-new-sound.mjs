// The new sounds in the built page: music on the start screen and its switch, gone in a job; meteor, ball and moon in chaos mode.
// Peaks of every AudioContext behind the volume.   node tools/turn.mjs node tools/page-new-sound.mjs out/try.html
import { chromium } from 'playwright-core';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const ear = () => {
  const Real = window.AudioContext, ears = window.ears = [];
  window.AudioContext = class extends Real {
    #tap = null;
    get destination() { if (!this.#tap) { this.#tap = this.createAnalyser(); this.#tap.fftSize = 8192; this.#tap.connect(super.destination); ears.push({ ctx: this, tap: this.#tap, now: 0, peak: 0 }); } return this.#tap; }
    createBufferSource() { const s = super.createBufferSource(), ctx = this; const go = s.start.bind(s); s.start = (...a) => { if (s.loop && s.buffer?.duration > 15) ctx.music = true; go(...a); }; return s; }
  };
  const wave = new Float32Array(8192);
  setInterval(() => { for (const e of ears) { e.tap.getFloatTimeDomainData(wave); let top = 0; for (const v of wave) top = Math.max(top, Math.abs(v)); e.now = e.ctx.state === 'running' ? top : 0; e.peak = Math.max(e.peak, e.now); } }, 80);
};
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--autoplay-policy=no-user-gesture-required'] });
let bad = 0;
const right = (ok, ...a) => { if (!ok) bad++; console.log(ok ? 'ok ' : 'BAD', ...a); };
const db = (v) => +(20 * Math.log10(v + 1e-9)).toFixed(1);
for (const [lv, toys] of [['harbour', ['type mega', 'rock meteor', 'moon']], ['robot', ['rock ball']]]) {
  const page = await (await browser.newContext({ viewport: { width: 1600, height: 900 } })).newPage(), wait = (ms) => page.waitForTimeout(ms);
  page.on('console', (m) => { if (m.type() === 'error') right(false, 'console', m.text().slice(0, 300)); });
  page.on('pageerror', (e) => right(false, 'page', e.stack.slice(0, 500)));
  await page.addInitScript(() => { if (!localStorage.getItem('dropit-pro-1')) localStorage.setItem('dropit-pro-1', JSON.stringify({ level: 'harbour', job: 'footprint', plans: {}, protect: {}, stars: { 'harbour:footprint': 1 }, trained: true })); });
  await page.addInitScript(ear);
  await page.goto(pathToFileURL(resolve(process.argv[2] ?? 'out/try.html')).href);
  await page.waitForFunction(() => document.querySelector('.city.seen') && !window.menu.busy, null, { timeout: 60000 });
  const music = () => page.evaluate(() => Math.max(0, ...window.ears.filter((e) => e.ctx.music).map((e) => e.now)));
  right(await music() === 0, lv, 'no music before the first press');
  await page.locator('#mainkeys [data-go="settings"]').click(); await wait(3500);
  const on = await music();
  right(on > 0.02 && on < 0.25, lv, 'music on the start screen after a press, peak', db(on), 'dB');
  const flip = page.locator('#settings [data-go="music"]');
  await flip.click(); await wait(2200);
  right(await music() === 0 && await flip.getAttribute('aria-checked') === 'false', lv, 'switched off: silent');
  await flip.click(); let back = 0; for (let i = 0; i < 12 && back <= 0.02; i++) { await wait(500); back = await music(); }
  right(back > 0.02, lv, 'and on again');
  await page.keyboard.press('Escape'); await wait(900);
  await page.locator('#mainkeys [data-go="chaos"]').click(); await wait(2600);
  if (await page.locator(`#tags [data-go="house ${lv}"]`).count() === 0) { await page.locator('#bar [data-go="quarter odd"]').click(); await wait(2600); }
  right(await music() > 0.02, lv, 'music on the board');
  await page.locator(`#tags [data-go="house ${lv}"]`).click(); await wait(2400);
  await page.locator('#contract [data-go="take"]').click();
  await page.waitForFunction(() => window.menu.scene === 'off' && !window.menu.busy, null, { timeout: 90000 }); await wait(2500);
  right(await music() === 0, lv, 'in the job: no music');
  for (const a of toys) { await page.locator(`#tray [data-act="${a}"]`).click(); await wait(300); }
  if (lv === 'harbour') { await page.mouse.click(880, 380); await wait(500); }
  await page.locator('#tray [data-act="firenow"]').click();
  await page.waitForFunction(() => window.game.ui.phase === 'plunger', null, { timeout: 90000 });
  await page.evaluate(() => window.ears.forEach((e) => { e.peak = 0; }));
  await page.keyboard.down('Space'); await page.waitForFunction(() => window.game.ui.phase === 'playing', null, { timeout: 30000 }); await page.keyboard.up('Space');
  await page.waitForFunction(() => window.game.ui.step === 'inspect' && window.game.ui.result, null, { timeout: 150000 }); await wait(2500);
  const peaks = await page.evaluate(() => window.ears.map((e) => e.peak));
  right(Math.max(...peaks) < 0.995, lv, `${toys.join(', ')}: peaks of the contexts in the fall`, peaks.map(db).join(' '), 'dB');
  await page.close();
}
await browser.close();
console.log(bad ? `${bad} wrong` : 'all ok'); process.exitCode = bad ? 1 : 0;
