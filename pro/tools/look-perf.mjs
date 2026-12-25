// Frame time at 1600 x 900, each frame waited for on the graphics card (no vsync).  node tools/turn.mjs node tools/look-perf.mjs
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';

process.chdir(fileURLToPath(new URL('..', import.meta.url)));
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
try {
  // [quality, width, height, building, floors]
  const all = [
    ['pc', 1920, 1080, 'harbour-house', 0],
    ['pc', 1920, 1080, 'brick-house', 0],
    ['pc', 1920, 1080, 'pencil-office', 0],
    ['pc', 1920, 1080, 'glass-tower', 0],
    ['pc', 1600, 900, 'harbour-house', 0],
    ['phone', 390, 796, 'harbour-house', 0],
    ['phone', 390, 796, 'brick-house', 0],
    ['phone', 390, 796, 'pencil-office', 0],
    ['phone', 390, 796, 'glass-tower', 0],
  ];
  for (const [quality, width, height, building, floors] of all.filter((c) => !process.env.ONLY || process.env.ONLY.split(',').some((k) => String(c[2]) === k || c[3] === k))) {
    const page = await browser.newPage({ viewport: { width, height } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.stack ?? e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    const q = `?q=${quality}${building !== 'harbour-house' ? `&building=${building}` : ''}${floors ? `&floors=${floors}` : ''}`;
    await page.goto(`${pathToFileURL('release/look.html').href}${q}`);
    await page.waitForFunction(() => window.__look, null, { timeout: 90000 });
    const result = await page.evaluate(async ({ building, floors }) => {
      const L = window.__look, v = L.view, gl = v.renderer.getContext(), px = new Uint8Array(4);
      v.pause(true);
      const time = (n, step, skip = 5) => {
        const times = [];
        for (let i = 0; i < n + skip; i++) {
          const t0 = performance.now();
          step?.(i);
          v.render(1 / 60);
          gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
          if (i >= skip) times.push(performance.now() - t0);
        }
        times.sort((a, b) => a - b);
        const avg = times.reduce((a, b) => a + b, 0) / times.length;
        return { avg: +avg.toFixed(1), fps: +(1000 / avg).toFixed(1), worst95: +times[(times.length * 0.95) | 0].toFixed(1), max: +times.at(-1).toFixed(1), draws: v.stats.calls, ktris: Math.round(v.stats.triangles / 1000) };
      };
      v.jump('home', 0.001);
      const out = { gpu: gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL).slice(0, 80), standing: time(60) };
      v.inside(2, 0.01);
      out.inside = time(45);
      if (floors) {
        v.jump('home', 0.001); v.setCut(floors >> 1);
        out.cut = time(45);
        v.setCut(null); v.setXray(true);
        out.xray = time(45);
        return out;
      }
      const plan = building === 'glass-tower'
        ? L.sim.levelExamples['glass-tower']['sections-down'].good
        : building === 'brick-house'
          ? L.sim.levelExamples['brick-house'].footprint.good
          : building === 'pencil-office'
            ? L.sim.levelExamples['pencil-office'].strip.good
            : L.sim.examples.foldWell;
      const r = await L.run(plan);
      v.setRun(r);
      const camPos = building === 'glass-tower' ? [-48, 2.2, 106] : building === 'pencil-office' ? [23.5, 4.6, 112] : building === 'brick-house' ? [26, 3.2, 46] : [30, 14, 40];
      const camTgt = building === 'glass-tower' ? [0, 72, 2] : building === 'pencil-office' ? [-1.5, 34, 14] : building === 'brick-house' ? [0, 16, 0] : [0, 4, 2];
      v.setCamera(camPos, camTgt);
      let tick = r.fireTick - 20;
      const stepN = building === 'glass-tower' ? 600 : building === 'pencil-office' ? 460 : 300;
      out.falling = time(stepN, () => v.setPose((tick += 1)), 0);
      // measure thickest cloud peak explicitly (right after landing)
      const peakTick = building === 'glass-tower' ? r.fireTick + 660 : building === 'pencil-office' ? r.fireTick + 420 : building === 'brick-house' ? r.fireTick + 270 : r.fireTick + 240;
      v.setPose(peakTick);
      out.thickDust = time(60);
      r.dispose();
      return out;
    }, { building, floors });
    console.log(building, quality, `${width}x${height}${floors ? ` ${floors}f` : ''}`, JSON.stringify(result));
    if (errors.length) { console.error('ERRORS:', errors); process.exitCode = 1; }
    if (quality === 'pc' && width === 1920 && result.falling) {
      if (result.falling.fps < 60 || result.falling.max >= 50) {
        console.error(`PERF FAIL ${building} 1920x1080: fps=${result.falling.fps} max=${result.falling.max}ms`);
        process.exitCode = 1;
      }
    }
    await page.close();
  }
} finally {
  await browser.close();
}
