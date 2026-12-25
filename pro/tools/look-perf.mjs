// Frame time at 1600 x 900, each frame waited for on the graphics card (no vsync).  node tools/turn.mjs node tools/look-perf.mjs
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';

process.chdir(fileURLToPath(new URL('..', import.meta.url)));
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
try {
  for (const [quality, width, height] of [['pc', 1600, 900], ['pc', 1920, 1080], ['middle', 1600, 900], ['phone', 390, 796]]) {
    const page = await browser.newPage({ viewport: { width, height } });
    await page.goto(`${pathToFileURL('release/look.html').href}?q=${quality}`);
    await page.waitForFunction(() => window.__look, null, { timeout: 90000 });
    const result = await page.evaluate(async () => {
      const L = window.__look, v = L.view, gl = v.renderer.getContext(), px = new Uint8Array(4);
      v.pause(true);
      const time = (n, step) => {
        const times = [];
        for (let i = 0; i < n + 5; i++) {
          const t0 = performance.now();
          step?.(i);
          v.render(1 / 60);
          gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
          if (i >= 5) times.push(performance.now() - t0);
        }
        times.sort((a, b) => a - b);
        return { avg: +(times.reduce((a, b) => a + b) / times.length).toFixed(1), worst95: +times[(times.length * 0.95) | 0].toFixed(1), draws: v.stats.calls, ktris: Math.round(v.stats.triangles / 1000) };
      };
      v.setCamera([35, 17, 46], [0, 8, 3]);
      const out = { gpu: gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL).slice(0, 80), standing: time(90) };
      v.inside(2, 0.01);
      out.inside = time(60);
      const r = await L.run(L.demoPlan('fold'));
      v.setRun(r);
      v.setCamera([30, 14, 40], [0, 4, 2]);
      let tick = r.fireTick - 20;
      out.falling = time(200, () => v.setPose((tick += 1)));
      out.thickDust = time(60);
      return out;
    });
    console.log(quality, `${width}x${height}`, JSON.stringify(result));
    await page.close();
  }
} finally {
  await browser.close();
}
