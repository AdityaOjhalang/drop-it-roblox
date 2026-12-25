// Frame times of the blasts at 1920 x 1080, each frame waited for on the graphics card: the ready plan and 30 charges in one second.
// node tools/turn.mjs node tools/look-blast-perf.mjs [building,...] [pc|phone]
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';

process.chdir(fileURLToPath(new URL('..', import.meta.url)));
const only = process.argv[2]?.split(','), quality = process.argv[3] ?? 'pc';
const GOALS = { 'harbour-house': 'footprint', 'brick-house': 'footprint', 'pencil-office': 'strip', 'glass-tower': 'sections-down' };
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
let bad = 0;
try {
  for (const [building, goal] of Object.entries(GOALS).filter(([b]) => !only || only.includes(b))) for (const many of [false, true]) {
    const page = await browser.newPage({ viewport: quality === 'phone' ? { width: 390, height: 796 } : { width: 1920, height: 1080 } });
    page.on('pageerror', (e) => { bad++; console.error(e.stack); });
    await page.goto(`${pathToFileURL('release/look.html').href}?q=${quality}&building=${building}&goal=${goal}`);
    await page.waitForFunction(() => window.__look, null, { timeout: 90000 });
    const r = await page.evaluate(async ({ building, goal, many }) => {
      const L = window.__look, v = L.view, gl = v.renderer.getContext(), px = new Uint8Array(4);
      v.pause(true);
      let plan = { building, goal, prep: [], charges: [] };
      if (many) {
        // 30 columns of the lowest floors, one every 1/30 s as close as the clock of the plan allows
        const m = L.sim.getBuilding(building).members.filter((o) => o.kind === 'column' || o.kind === 'wall').sort((a, b) => a.storey - b.storey).slice(0, 30);
        plan.charges = m.map((o, i) => ({ id: o.id, type: i % 2 ? 'push' : 'cut', delay: Math.floor(i / 3) / 10 }));
      } else plan = L.sim.levelExamples?.[building]?.[goal]?.good ?? L.sim.examples.foldWell;
      const run = await L.run(plan), first = run.events.find((e) => e.type === 'blast').tick, frames = [];
      for (let i = 0; i < 10; i++) { v.render(1 / 60); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); }
      for (let t = first - 20; t < Math.min(run.ticks, first + 480); t++) {
        const from = performance.now();
        v.setPose(t); const mid = performance.now();
        v.render(1 / 60); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
        frames.push([performance.now() - from, t - first, mid - from]);
        if (t % 60 === 0) await new Promise((ok) => setTimeout(ok));
      }
      const early = frames.filter((f) => f[1] >= 0 && f[1] < 90), avg = (l) => l.reduce((s, f) => s + f[0], 0) / l.length;
      return { charges: run.events.filter((e) => e.type === 'blast').length, all: avg(frames), blast: avg(early), worst: frames.sort((a, b) => b[0] - a[0]).slice(0, 4) };
    }, { building, goal, many });
    const ok = 1000 / r.blast > 60 && r.worst[0][0] < 50;
    if (!ok) bad++;
    console.log(`${ok ? 'ok  ' : 'SLOW'} ${building} ${quality} ${many ? '30 in one second' : 'ready plan'} (${r.charges} charges): first 1.5 s ${(1000 / r.blast).toFixed(0)} fps, 8 s ${(1000 / r.all).toFixed(0)} fps, longest ${r.worst.map(([ms, t, pose]) => `${ms.toFixed(1)} ms at ${(t / 60).toFixed(2)} s (pose ${pose.toFixed(1)})`).join(', ')}`);
    await page.close();
  }
} finally { await browser.close(); }
process.exit(bad ? 1 : 0);
