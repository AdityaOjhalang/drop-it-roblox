// Pictures of the Drum from release/look.html (node tools/look-build.mjs first).
//   node tools/turn.mjs --free 5 node tools/look-drum.mjs [names, comma] [width height]      -> out/drum/*.png
//   node tools/turn.mjs --free 5 node tools/look-drum.mjs perf                               frame times 1920x1080, high, in the fall
import { mkdirSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';

process.chdir(fileURLToPath(new URL('..', import.meta.url)));
const [only = 'all', width = 1600, height = 900] = process.argv.slice(2), perf = only === 'perf';
const set = (code) => `(() => { const v = window.__look.view; v.setCut(null); v.setXray(false); ${code}; for (let i = 0; i < 40; i++) v.render(1 / 20); v.render(1 / 60); return v.stats.calls + ' draws ' + Math.round(v.stats.triangles / 1000) + 'k'; })()`;
const cam = (p, t) => `v.setCamera([${p}], [${t}]);`, FAR = cam([51, 19, 67], [0, 14.5, 0]), PARK = cam([44, 25, 78], [7, 14.5, 0]);
/** the run of the good plan of this job, `after` seconds after the first charge */
const fall = (after, camera, plan = 'good') => `(async () => { const L = window.__look, v = L.view; v.setCut(null); v.setXray(false); const ex = L.sim.levelExamples['the-drum'][L.goal], r = (window.__runs ??= {})['${plan}'] ??= await L.run(ex['${plan}']);
  v.setRun(r); ${camera} const to = Math.min(r.ticks, Math.round(r.fireTick + ${after} * 60)); for (let t = r.fireTick - 10; t <= to; t += 2) { v.setPose(t); v.render(1 / 30); }
  return 'tick ' + to + '/' + r.ticks + ' stars ' + r.result.stars + ' ' + v.stats.calls + ' draws ' + Math.round(v.stats.triangles / 1000) + 'k'; })()`;
const seconds = (camera) => Object.fromEntries([1, 2, 3, 4].map((s) => [`fall-${s}`, fall(s, camera)]));
const SCENES = {
  down: {
    whole: set(FAR), close: set(cam([15.5, 5.2, 24], [2, 6.8, 0])), low: set(cam([20, 1.8, 20.5], [0, 13, 0])), top: set(cam([24, 47, 24], [0, 29, 0])),
    cut: set(`v.setCut(3); ${cam([15, 25, 17], [0, 10.6, 0])}`), spiral: set(`v.setXray(true); ${cam([30, 17, 38], [0, 14.5, 0])}`), inside: set(cam([-9.5, 11.3, 5.6], [3, 10.7, -1.6])), deck: set(cam([-10.6, 8.1, 7.6], [0, 6.9, 13])),
    ...seconds(FAR), 'fall-6': fall(7, FAR), pile: fall(12, cam([25, 11, 28], [0, 2, 0])), 'pile-close': fall(12, cam([15, 5, 17], [2, 1.5, 3])), 'mid-close': fall(2.4, cam([22, 7, 26], [0, 9, 0])),
  },
  vault: { whole: set(PARK), ...seconds(PARK), pile: fall(12, PARK), west: set(cam([-34, 13, 34], [-8, 6, 2])) },
};
mkdirSync('out/drum', { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu-rasterization'] }), errors = [];
try {
  for (const goal of Object.keys(SCENES)) {
    const list = Object.entries(SCENES[goal]).filter(([n]) => perf ? n === 'whole' : only === 'all' || only.split(',').includes(`${goal}-${n}`) || only === goal);
    if (!list.length) continue;
    const page = await browser.newPage({ viewport: perf ? { width: 1920, height: 1080 } : { width: Number(width), height: Number(height) } });
    page.on('pageerror', (e) => errors.push(e.stack ?? e.message)); page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.text().slice(0, 600)); });
    await page.goto(`${pathToFileURL('release/look.html').href}?q=high&building=the-drum&goal=${goal}`);
    await page.waitForFunction(() => window.__look, null, { timeout: 90000 });
    await page.evaluate((g) => { document.body.classList.add('shot'); window.__look.goal = g; window.__look.view.pause(true); }, goal);
    if (perf) {
      console.log(goal, JSON.stringify(await page.evaluate(async () => {
        const L = window.__look, v = L.view, gl = v.renderer.getContext(), px = new Uint8Array(4), r = await L.run(L.sim.levelExamples['the-drum'][L.goal].good), times = [];
        v.setRun(r); v.setCamera([51, 19, 67], [0, 14.5, 0]);
        for (let t = r.fireTick - 20; t < r.fireTick + 420; t++) { const t0 = performance.now(); v.setPose(Math.min(t, r.ticks)); v.render(1 / 60); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); times.push(performance.now() - t0); }
        const s = [...times].sort((a, b) => a - b), avg = s.reduce((a, b) => a + b, 0) / s.length;
        return { fps: +(1000 / avg).toFixed(1), avg: +avg.toFixed(1), worst95: +s[(s.length * 0.95) | 0].toFixed(1), max: +s.at(-1).toFixed(1), at: times.indexOf(s.at(-1)), draws: v.stats.calls, ktris: Math.round(v.stats.triangles / 1000) };
      })));
    } else for (const [name, scene] of list) {
      const info = await page.evaluate(scene), file = `out/drum/${goal}-${name}.png`;
      await page.waitForTimeout(100); await page.screenshot({ path: file }); console.log(file, info);
    }
    await page.close();
  }
} finally {
  await browser.close();
  if (errors.length) console.log('ERRORS:\n' + [...new Set(errors)].slice(0, 12).join('\n'));
}
