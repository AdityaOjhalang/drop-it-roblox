// The sound on an iPhone: there a context wakes only inside pointerup, touchend, click or a key, and "interrupted" after another app.
//   node tools/turn.mjs node tools/page-iphone-sound.mjs page.html
import { chromium } from 'playwright-core';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--autoplay-policy=no-user-gesture-required'] });
const p = await (await b.newContext({ viewport: { width: 393, height: 660 }, hasTouch: true, isMobile: true })).newPage();
let bad = 0; const right = (ok, ...a) => { if (!ok) bad++; console.log(ok ? '  ok' : '  WRONG', ...a); };
p.on('pageerror', (e) => right(false, e.stack.slice(0, 300)));
await p.addInitScript(() => {
  let now = null; window.made = [];
  for (const t of ['pointerdown', 'pointerup', 'touchstart', 'touchend', 'click', 'keydown']) { addEventListener(t, () => { now = t; setTimeout(() => { if (now === t) now = null; }, 0); }, true); }
  const Real = window.AudioContext;
  Object.defineProperty(navigator, 'audioSession', { value: { type: 'auto' } });
  window.AudioContext = class extends Real {
    now = 'suspended';
    constructor(...a) { super(...a); window.made.push(this); }
    get state() { return this.now; }
    resume() { if (!['pointerup', 'touchend', 'click', 'keydown'].includes(now)) return new Promise(() => {}); this.now = 'running'; return Promise.resolve(); }
    suspend() { this.now = 'suspended'; return Promise.resolve(); }
  };
});
const states = () => p.evaluate(() => window.made.map((c) => c.state).join());
await p.goto(pathToFileURL(resolve(process.argv[2])).href); await p.waitForTimeout(600);
await p.locator('#play').tap(); await p.waitForTimeout(100);
right(/^running(,running)*$/.test(await states()), 'after the tap on Play:', await states());
await p.waitForFunction(() => window.menu.scene === 'off' && !window.menu.busy, null, { timeout: 90000 }); await p.waitForTimeout(500);
await p.touchscreen.tap(200, 200); await p.waitForTimeout(100);
right(/^running(,running)*$/.test(await states()), 'after the first tap in the game:', await states());
await p.evaluate(() => window.made.forEach((c) => { c.now = 'interrupted'; })); await p.touchscreen.tap(200, 200); await p.waitForTimeout(100);
right(/^running(,running)*$/.test(await states()), 'back from another app, one tap:', await states());
right(await p.evaluate(() => navigator.audioSession.type) === 'playback', 'the ring switch does not mute it');
await b.close(); console.log(bad ? `${bad} wrong` : 'all ok'); process.exitCode = bad ? 1 : 0;
