// Does the picture stop while the house falls? Real times of every picture from the plunger to the result, through the page.
//   node tools/turn.mjs --alone node tools/fall-frames.mjs page.html name [--cpu 1,4] [--times 3] [--only harbour,glass,dino,chaos] [--why]
// Each fall in a new browser, so no shader is kept. A table, and out/fall/<name>.json. --why: what ran in the long pictures (a page built with PLAIN=1).
// over 33: pictures longer than 33 ms (40 in the list: a 60 Hz screen that misses one picture shows 33.4). own: the longest work of our code in one picture.
import { chromium } from 'playwright-core';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { LEVELS } from '../src/game/levels.js';

const args = process.argv.slice(2), opt = (n, d) => { const i = args.indexOf(`--${n}`); return i < 0 ? d : args[i + 1]; }, why = args.includes('--why');
const [file, name] = args, url = pathToFileURL(resolve(file)).href, only = opt('only')?.split(','), rows = [], all = [];
const CASES = [['harbour', 'harbour'], ['glass', 'glass'], ['dino', 'dino'], ['chaos', 'harbour', 'rock ball']].filter(([k]) => !only || only.includes(k));
mkdirSync('out/fall', { recursive: true });

function spy(save) {
  if (!localStorage.getItem('dropit-pro-1')) localStorage.setItem('dropit-pro-1', JSON.stringify(save));
  localStorage.setItem('dropit-pro-story', JSON.stringify({ tutor: 3, shots: {} }));
  const S = window.S = { log: [], gl: [], on: false }, real = window.requestAnimationFrame.bind(window); let at = 0, ms = 0;
  const note = (now) => { if (now === at) return; if (S.on && at) { const g = window.game; S.log.push([at, now - at, ms, g.view.tick, g.ui.phase, g.view.stats.level, performance.memory?.usedJSHeapSize ?? 0, [g.view.renderer.domElement.width, g.view.renderer.info.programs.length, g.view.renderer.info.memory.textures, g.view.renderer.info.memory.geometries]]); } at = now; ms = 0; };
  window.requestAnimationFrame = (fn) => real((now) => { note(now); const t = performance.now(); fn(now); ms += performance.now() - t; });
  for (const n of ['linkProgram', 'getProgramParameter', 'getShaderParameter', 'getProgramInfoLog', 'getActiveUniform', 'texImage2D', 'texSubImage2D', 'texImage3D', 'texStorage2D', 'bufferData', 'bufferSubData', 'readPixels', 'drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'renderbufferStorageMultisample']) {
    const P = WebGL2RenderingContext.prototype, was = P[n]; if (!was) continue;
    P[n] = function (...a) { const t = performance.now(), r = was.apply(this, a), d = performance.now() - t; if (S.on && d > 4) S.gl.push([t, d, n]); return r; };
  }
}
for (let n = 0; n < Number(opt('times', 3)); n++) for (const cpu of opt('cpu', '1,4').split(',').map(Number)) for (const [key, id, toy] of CASES) {
  const level = LEVELS.find((l) => l.id === id), job = level.jobs[0], need = new Map(level.building().members.map((m) => [m.id, m.charges ?? 1]));
  const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--enable-precise-memory-info'] });
  try {
    const page = await (await browser.newContext({ viewport: { width: 1600, height: 900 } })).newPage(), cdp = await page.context().newCDPSession(page);
    page.on('pageerror', (e) => console.log('  PAGE', e.stack.slice(0, 400))); page.on('console', (m) => { if (m.type() === 'error') console.log('  CONSOLE', m.text().slice(0, 300)); });
    await page.addInitScript(spy, { level: id, job: job.id, plans: {}, protect: {}, stars: Object.fromEntries(LEVELS.flatMap((l) => l.jobs.map((j) => [`${l.id}:${j.id}`, 3]))), trained: true });
    await page.goto(`${url}?open=1&level=${id}`);
    await page.waitForFunction((l) => window.game?.level.id === l && window.menu.scene === 'off' && window.game.ui.phase === 'idle' && !document.querySelector('#loading'), id, { timeout: 120000 }); await page.waitForTimeout(2500);
    const press = async (act) => { await page.evaluate((a) => { const b = document.createElement('button'); b.dataset.act = a; document.querySelector('#tray').append(b); b.click(); b.remove(); }, act); await page.waitForTimeout(400); };
    if (toy) { await press(`job ${id} chaos`); await press(toy); if (!await page.evaluate(() => window.game.state.plan.chaos?.rocks.length)) throw new Error('no toy in the plan'); }
    else {
      await press('step charges');
      await page.evaluate((spots) => spots.forEach((ids, i) => ids.forEach((o) => window.game.state.plan.charges.push({ id: o, type: 'cut', no: i + 1, base: i * 0.5 }))), job.spots.map((g) => [g].flat().flatMap((o) => Array(need.get(o)).fill(o))));
      await press('type cut');
    }
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
    await press('firenow');
    await page.waitForFunction(() => window.game.ui.phase === 'plunger', null, { timeout: 240000 }); await page.waitForTimeout(600);
    let off = 0; if (why) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 500 }); await cdp.send('Profiler.start'); }
    off = await page.evaluate(() => { window.S.on = true; return performance.now(); });
    await page.keyboard.down('Space'); await page.waitForFunction(() => window.game.ui.phase === 'playing', null, { timeout: 60000 }); await page.keyboard.up('Space');
    await page.waitForFunction(() => window.game.ui.phase !== 'playing' || window.game.ui.replay, null, { timeout: 240000 });
    const S = await page.evaluate(() => { window.S.on = false; return { log: window.S.log, gl: window.S.gl }; }), profile = why && (await cdp.send('Profiler.stop')).profile;
    const fall = S.log.filter((o) => o[4] === 'playing'), t0 = fall[0][0], ms = fall.map((o) => o[1]).sort((a, b) => a - b), worst = fall.reduce((a, b) => (b[1] > a[1] ? b : a));
    const steps = fall.map((o) => o[5]).filter((v, i, l) => i && v !== l[i - 1]);
    rows.push({ fall: key, cpu: `${cpu}x`, pictures: ms.length, middle: +ms[ms.length >> 1].toFixed(1), '99 %': +ms[Math.floor(ms.length * 0.99)].toFixed(1), longest: Math.round(worst[1]), 'at tick': Math.round(worst[3]), 'over 33': ms.filter((v) => v > 34).length, 'over 50': ms.filter((v) => v > 51).length, 'own longest': Math.round(Math.max(...fall.map((o) => o[2]))), quality: [fall[0][5], ...steps].join(' > ') });
    all.push({ key, cpu, n, log: fall, gl: S.gl });
    const long = fall.map((o, i) => [...o, i]).filter((o) => o[1] > 40).sort((a, b) => b[1] - a[1]).slice(0, 12).sort((a, b) => a[0] - b[0]);
    console.log(`\n${key} ${cpu}x, run ${n + 1}:`);
    for (const [at, d, own, tick, , step, heap, kept, i] of long) {
      const changed = ['width', 'programs', 'textures', 'shapes'].map((k, n) => { const next = fall[i + 1]?.[7][n] ?? kept[n], was = fall[i - 1]?.[7][n] ?? kept[n]; return next !== was ? `${k} ${was} > ${next}` : ''; }).filter(Boolean).join(', ');
      const gl = S.gl.filter((g) => g[0] >= at - 1 && g[0] < at + d), freed = ((fall[i - 1]?.[6] ?? heap) - heap) / 1048576; let inside = '';
      if (profile) { // the profile's clock starts at `off`, near enough
        const byId = new Map(profile.nodes.map((o) => [o.id, o])), up = new Map(), sum = new Map(); for (const o of profile.nodes) for (const c of o.children ?? []) up.set(c, o.id);
        let t = 0; profile.samples.forEach((id, k) => { t += profile.timeDeltas[k] / 1000; if (t + off < at || t + off > at + d) return; const seen = new Set(); for (let q = id; q !== undefined; q = up.get(q)) seen.add(byId.get(q).callFrame.functionName || 'anon'); for (const s of seen) sum.set(s, (sum.get(s) ?? 0) + (profile.timeDeltas[k + 1] ?? 0) / 1000); });
        inside = `\n      ${[...sum].filter(([k]) => !/^\((root|idle)/.test(k)).sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, v]) => `${k} ${v.toFixed(0)}`).join(', ')}`;
      }
      console.log(`  ${((at - t0) / 1000).toFixed(2)} s, tick ${tick.toFixed(0)}: ${d.toFixed(0)} ms, own ${own.toFixed(0)}, ${step}${changed ? `, ${changed}` : ''}${freed > 5 ? `, garbage ${freed.toFixed(0)} MB` : ''}${gl.length ? `, card: ${gl.map((g) => `${g[2]} ${g[1].toFixed(0)}`).slice(0, 6).join(', ')}` : ''}${inside}`);
    }
  } catch (e) { console.log(`${key} ${cpu}x: FAILED ${e.message.slice(0, 300)}`); process.exitCode = 1; } finally { await browser.close(); }
}
console.table(rows);
writeFileSync(`out/fall/${name}.json`, JSON.stringify({ rows, all }));
