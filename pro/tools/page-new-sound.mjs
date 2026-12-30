// The new sounds in the built page: music on the start screen and its switch, gone in a job; meteor, ball and moon in chaos mode.
// Peaks of every AudioContext behind the volume.   node tools/turn.mjs node tools/page-new-sound.mjs out/try.html
import { chromium } from 'playwright-core';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const ear = () => {
  const Real = window.AudioContext, ears = window.ears = [], pitches = window.pitches = new Set(), open = window.open_ = new Set();
  // open: sources that are running and have no end written down, that is, loops
  const track = (s) => { const go = s.start.bind(s), end = s.stop.bind(s); s.start = (...a) => { if (!(s.buffer?.duration > 15)) open.add(s); go(...a); }; /* not the music of the board */ s.stop = (...a) => { open.delete(s); end(...a); }; s.addEventListener('ended', () => open.delete(s)); return s; };
  window.AudioContext = class extends Real {
    #tap = null;
    get destination() { if (!this.#tap) { this.#tap = this.createAnalyser(); this.#tap.fftSize = 8192; this.#tap.connect(super.destination); ears.push({ ctx: this, tap: this.#tap, now: 0, peak: 0 }); } return this.#tap; }
    createBufferSource() { const s = super.createBufferSource(), ctx = this; const go = s.start.bind(s); s.start = (...a) => { if (s.loop && s.buffer?.duration > 15) ctx.music = true; go(...a); }; return track(s); }
    // the first pitch of every oscillator tells which sound it belongs to
    createOscillator() { const s = super.createOscillator(), go = s.start.bind(s), set = s.frequency.setValueAtTime.bind(s.frequency); let first = null; s.frequency.setValueAtTime = (v, t) => { if (first === null) pitches.add((first = v)); return set(v, t); }; s.start = (...a) => { if (first === null) pitches.add(s.frequency.value); go(...a); }; return track(s); }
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
  let on = 0; for (let i = 0; i < 16; i++) { await wait(400); on = Math.max(on, await music()); } // it is made and faded in after the press: slow on a busy PC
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
// the big toys, one at a time, with no charge: each is heard, and silent after the mute, the skip, a hidden tab and the replay; no loop is left
const SOUNDS = { wrecker: { swing: 92, clang: 98 }, ufo: { hum: 118, beam: 260, pop: 190, zip: 160 }, tornado: { howl: 0.55, moo: 108 }, foot: { whistle: 2300, stomp: 58, squeak: 820 } };
for (const [toy, marks] of Object.entries(SOUNDS)) {
  const page = await (await browser.newContext({ viewport: { width: 1600, height: 900 }, reducedMotion: 'reduce' })).newPage(), wait = (ms) => page.waitForTimeout(ms);
  page.on('console', (m) => { if (m.type() === 'error') right(false, 'console', m.text().slice(0, 300)); });
  page.on('pageerror', (e) => right(false, 'page', e.stack.slice(0, 500)));
  await page.addInitScript(() => { if (!localStorage.getItem('dropit-pro-1')) localStorage.setItem('dropit-pro-1', JSON.stringify({ level: 'harbour', job: 'footprint', plans: {}, protect: {}, stars: { 'harbour:footprint': 1 }, trained: true, music: false })); });
  await page.addInitScript(ear);
  await page.goto(pathToFileURL(resolve(process.argv[2] ?? 'out/try.html')).href);
  await page.waitForFunction(() => document.querySelector('.city.seen') && !window.menu.busy, null, { timeout: 60000 });
  await page.locator('#mainkeys [data-go="chaos"]').click(); await wait(2600);
  if (await page.locator('#tags [data-go="house robot"]').count() === 0) { await page.locator('#bar [data-go="quarter odd"]').click(); await wait(2600); }
  await page.locator('#tags [data-go="house robot"]').click(); await wait(2400);
  await page.locator('#contract [data-go="take"]').click();
  await page.waitForFunction(() => window.menu.scene === 'off' && !window.menu.busy, null, { timeout: 90000 }); await wait(2500);
  await page.locator(`#tray [data-act="rock ${toy}"]`).click(); await wait(300);
  const loops = () => page.evaluate(() => window.open_.size), heard = () => page.evaluate(() => [...window.pitches]);
  const level = () => page.evaluate(() => Math.max(0, ...window.ears.map((e) => e.now)));
  const has = (list, hz) => list.some((v) => Math.abs(v - hz) < 0.01);
  const press = () => page.evaluate(() => document.querySelector('[data-act="mute"]').click());
  const hidden = (on) => page.evaluate((on) => { if (on) Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); else delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); }, on);
  await page.locator('#tray [data-act="firenow"]').click();
  await page.waitForFunction(() => window.game.ui.phase === 'plunger', null, { timeout: 90000 });
  const before = await loops();
  await page.evaluate(() => { window.pitches.clear(); window.ears.forEach((e) => { e.peak = 0; }); });
  await page.keyboard.down('Space'); await page.waitForFunction(() => window.game.ui.phase === 'playing', null, { timeout: 30000 }); await page.keyboard.up('Space');
  const run = await page.evaluate(() => { const r = window.game.ui.run.rocks[0]; return { start: r.start, land: r.land }; });
  const at = (s) => page.waitForFunction((t) => window.game.ui.tick >= t, run.start + s * 60, { timeout: 120000 });
  const land = run.land ?? 2;
  await at({ wrecker: 1, ufo: 2.5, tornado: 2.6, foot: 1.5 }[toy]);
  await press(); await wait(600);
  right(await level() < 0.001, toy, 'muted: silent', db(await level()), 'dB');
  await press();
  await at({ wrecker: 6, ufo: 6, tornado: 4, foot: land + 0.8 }[toy]);
  const got = await heard();
  for (const [name, hz] of Object.entries(marks)) right(has(got, hz), toy, 'sounds:', name);
  const peaks = await page.evaluate(() => window.ears.map((e) => e.peak));
  right(Math.max(...peaks) < 0.995, toy, 'peaks', peaks.map(db).join(' '), 'dB');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => window.game.ui.step === 'inspect' && window.game.ui.result, null, { timeout: 60000 }); await wait(1500);
  right(await loops() <= before, toy, 'after the skip: no loop left, open', await loops(), 'before the fall', before);
  const replay = () => page.evaluate(() => document.querySelector('[data-act="replay"], #playbtn').click());
  await page.evaluate(() => window.pitches.clear());
  await replay(); await at(2.5);
  right((await heard()).length > 0 && has(await heard(), Object.values(marks)[0]), toy, 'the replay sounds again');
  await hidden(true); await wait(500);
  right(await level() === 0 && await loops() <= before, toy, 'hidden tab: silent, open', await loops());
  await hidden(false);
  await page.waitForFunction(() => !window.game.ui.playing, null, { timeout: 120000 }); await wait(1500);
  right(await loops() <= before, toy, 'after the replay: no loop left, open', await loops());
  await page.keyboard.press('Escape'); await page.waitForFunction(() => window.menu.scene !== 'off', null, { timeout: 30000 }); await wait(1500);
  right(await loops() <= before, toy, 'left: no loop, open', await loops(), 'level', db(await level()), 'dB');
  await page.close();
}
await browser.close();
console.log(bad ? `${bad} wrong` : 'all ok'); process.exitCode = bad ? 1 : 0;
