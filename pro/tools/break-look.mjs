// How a building breaks up: six pictures from the first crack to the pile, or the time of a picture through the fall.
//   node tools/turn.mjs node tools/break-look.mjs look.html to-folder [id:goal ...]
//   node tools/turn.mjs --alone node tools/break-look.mjs --time a.html b.html [id:goal ...]      A B A B
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';

const args = process.argv.slice(2), timing = args[0] === '--time'; if (timing) args.shift();
const [one, two, ...asked] = args, ALL = ['harbour-house:footprint', 'the-robot:front', 'the-mushroom:footprint', 'pencil-office:strip'], jobs = asked.length ? asked : ALL, Q = process.env.Q ?? 'pc';
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio'] });
let bad = 0;
async function open(file, job) {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  page.on('pageerror', (e) => { bad++; console.log('ERROR', e.stack.slice(0, 600)); });
  page.on('console', (m) => { if (m.type() === 'error') { bad++; console.log('ERROR', m.text().slice(0, 600)); } });
  const [id, goal] = job.split(':');
  await page.goto(`${pathToFileURL(resolve(file)).href}?q=${Q}&building=${id}&goal=${goal}`);
  const from = Date.now(); await page.waitForFunction(() => window.__look, null, { timeout: 120000 }); page.ready = Date.now() - from;
  await page.evaluate(async ([goal, cam]) => {
    const L = window.__look, v = L.view, b = L.sim.getBuilding(v.building.style); v.pause(true);
    const r = window.__run = await L.run(L.demoPlan(b.id === 'harbour-house' && goal === 'footprint' ? 'foldWell' : goal)), end = r.pose(r.ticks), S = b.bodies.map((o, i) => i).filter((i) => b.bodies[i].kind === 'slab'), high = b.grid.levels.at(-1), top = S.filter((i) => b.bodies[i].storey === b.grid.storeys - 1);
    const h = (t) => { const p = r.pose(t); return top.reduce((a, i) => a + p[i * 7 + 1], 0) / top.length; }, h1 = h(r.ticks), at = (k) => { let t = r.fireTick; while (t < r.ticks && h(t) > high + (h1 - high) * k) t++; return t; };
    window.__ticks = [at(0.12), at(0.4), at(0.7), at(0.95), Math.min(r.ticks, at(0.97) + 90), r.ticks];
    const cx = S.reduce((a, i) => a + end[i * 7], 0) / S.length, cz = S.reduce((a, i) => a + end[i * 7 + 2], 0) / S.length, D = Math.max(34, high * 1.1);
    window.__cams = [[[D * 0.62, high * 0.42 + 3, D], [cx * 0.4, high * 0.45, cz * 0.4]], [[cx + 19, 9.5, cz + 27], [cx, 2, cz]]];
    v.setCamera(...window.__cams[0]);
  }, [goal, null]);
  return page;
}
if (timing) {
  for (const job of jobs) {
    const sum = { [one]: [], [two]: [] };
    for (const file of [one, two, one, two]) {
      const page = await open(file, job), ready = page.ready;
      sum[file].push(await page.evaluate(() => {
        const L = window.__look, v = L.view, r = window.__run, gl = v.renderer.getContext(), px = new Uint8Array(4), ms = [], end = window.__ticks[4]; let tris = 0;
        for (let t = r.fireTick - 30; t < end; t++) { const t0 = performance.now(); v.setPose(t); v.render(1 / 60); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); ms.push(performance.now() - t0); tris = Math.max(tris, v.stats.triangles); }
        const s = [...ms].sort((a, b) => a - b), rest = ms.slice(20); return { mean: rest.reduce((a, b) => a + b, 0) / rest.length, mid: s[s.length >> 1], p95: s[s.length * 0.95 | 0], tris: tris / 1000 | 0, calls: v.stats.calls };
      }));
      sum[file].at(-1).ready = ready; await page.close();
    }
    for (const [f, l] of Object.entries(sum)) console.log(job, f, l.map((o) => `mean ${o.mean.toFixed(2)} mid ${o.mid.toFixed(2)} p95 ${o.p95.toFixed(2)} open ${o.ready}`).join(' | '), `${l[0].tris}k triangles, ${l[0].calls} draws`);
    const m = (f, k) => sum[f].reduce((a, o) => a + o[k], 0) / sum[f].length; console.log(`  ${job}: mean ${((m(two, 'mean') / m(one, 'mean') - 1) * 100).toFixed(1)} %, middle ${((m(two, 'mid') / m(one, 'mid') - 1) * 100).toFixed(1)} %`);
  }
} else {
  mkdirSync(two, { recursive: true });
  for (const job of jobs) {
    const page = await open(one, job), id = job.split(':')[0];
    for (let k = 0; k < 7; k++) {
      const jpg = await page.evaluate((k) => {
        const v = window.__look.view, T = window.__ticks, from = k ? T[Math.min(k, 6) - 1] : window.__run.fireTick - 10, to = T[Math.min(k, 5)];
        if (k === 6) v.setCamera(...window.__cams[1]);
        for (let t = from; t <= to; t++) { v.setPose(t); if (t % 2 === 0 || t === to) v.render(1 / 30); }
        if (k > 5) for (let n = 0; n < 60; n++) v.render(1 / 60);
        v.render(1 / 60); return v.renderer.domElement.toDataURL('image/jpeg', 0.88);
      }, k);
      writeFileSync(`${two}/${id}-${k + 1}.jpg`, Buffer.from(jpg.split(',')[1], 'base64'));
    }
    const sheet = await page.evaluate(async (list) => { const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = 1600; c.height = 1350; for (let i = 0; i < list.length; i++) { const m = new Image(); m.src = list[i]; await m.decode(); g.drawImage(m, (i % 2) * 800, (i >> 1) * 450, 800, 450); } return c.toDataURL('image/jpeg', 0.86); },
      await Promise.all([1, 2, 3, 4, 5, 7].map(async (k) => `data:image/jpeg;base64,${(await import('node:fs')).readFileSync(`${two}/${id}-${k}.jpg`).toString('base64')}`)));
    writeFileSync(`${two}/${id}-sheet.jpg`, Buffer.from(sheet.split(',')[1], 'base64'));
    console.log(id, await page.evaluate(() => `${window.__ticks} of ${window.__run.ticks}, ${window.__run.result.stars} stars, ${window.__run.result.inZonePct} %`));
    await page.close();
  }
}
await browser.close(); process.exitCode = bad ? 1 : 0;
