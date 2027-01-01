// The first visit on a phone: nothing in the cache, a slow processor, Play pressed as soon as it is there. How long does the page stand still, and where?
//   node tools/turn.mjs --alone node tools/page-stuck.mjs page.html [slowdown 4] [chrome|webkit] [seconds before the tap 0.3]
import * as pw from 'playwright-core';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const [file, slow = 4, engine = 'chrome', before = 0.3] = process.argv.slice(2), web = engine === 'webkit';
const b = web ? await pw.webkit.launch() : await pw.chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--disable-gpu-shader-disk-cache', '--disable-gpu-program-cache'] });
const p = await (await b.newContext({ viewport: { width: 393, height: 660 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true })).newPage();
p.on('pageerror', (e) => console.log('page', e.stack.slice(0, 300)));
if (process.argv.includes('--apple')) await p.addInitScript(() => { const P = WebGL2RenderingContext.prototype, g = P.getParameter; P.getParameter = function (k) { return k === 37446 ? 'Apple GPU' : g.call(this, k); }; });
await p.addInitScript(() => { window.gaps = []; let last = performance.now(); requestAnimationFrame(function f() { const n = performance.now(); if (n - last > 120) window.gaps.push([Math.round(last), Math.round(n - last), window.menu?.scene ?? '-']); last = n; requestAnimationFrame(f); }); });
if (!web) { const c = await p.context().newCDPSession(p); await c.send('Emulation.setCPUThrottlingRate', { rate: Number(slow) }); }
const t0 = Date.now(), s = () => ((Date.now() - t0) / 1000).toFixed(1);
await p.goto(file.startsWith('http') ? file : pathToFileURL(resolve(file)).href, { waitUntil: 'commit' });
await p.waitForFunction(() => window.menu && document.querySelector('#play'), null, { timeout: 90000 }); await p.waitForTimeout(before * 1000);
console.log('Play is there, tapped at', s()); const tap = await p.evaluate(() => Math.round(performance.now()));
await p.locator('#play').tap({ timeout: 60000 });
await p.waitForFunction(() => window.menu.scene === 'off' && !window.menu.busy, null, { timeout: 180000 }); console.log('in the game at', s());
await p.waitForTimeout(4000);
const gaps = await p.evaluate(() => window.gaps); const after = gaps.filter((g) => g[0] + g[1] > tap);
console.log('stood still (from ms, for ms, scene):', gaps.map((g) => g.join(' ')).join(' | '));
console.log(`longest after the tap ${Math.max(0, ...after.map((g) => g[1]))} ms, together ${after.reduce((n, g) => n + g[1], 0)} ms, tap at ${tap}`);
console.log('picture', await p.evaluate(() => { const c = window.game.view.renderer.domElement; return `${c.width} x ${c.height} on ${innerWidth} x ${innerHeight}, ${localStorage.getItem('dropit-pro-quality-2') ?? localStorage.getItem('dropit-pro-quality')}`; }));
console.log('gpu', await p.evaluate(() => { const g = document.createElement('canvas').getContext('webgl2'), d = g?.getExtension('WEBGL_debug_renderer_info'); return g ? [g.getParameter(d ? d.UNMASKED_RENDERER_WEBGL : g.RENDERER), !!g.getExtension('KHR_parallel_shader_compile')].join() : 'no webgl2'; }));
await b.close();
