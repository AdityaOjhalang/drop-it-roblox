// Frame time at 1600 x 900, each frame waited for on the graphics card (no vsync).  node tools/turn.mjs node tools/look-perf.mjs
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';

process.chdir(fileURLToPath(new URL('..', import.meta.url)));
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
try {
  const all = [['pc', 1600, 900], ['pc', 1920, 1080], ['pc', 1280, 720], ['middle', 1600, 900], ['phone', 390, 796], ['pc', 1920, 1080, 12], ['pc', 1920, 1080, 24], ['phone', 390, 796, 24]];
  for (const [quality, width, height, floors] of all.filter((c) => !process.env.ONLY || process.env.ONLY.split(',').includes(String(c[2])))) {
    const page = await browser.newPage({ viewport: { width, height } });
    await page.goto(`${pathToFileURL('release/look.html').href}?q=${quality}${floors ? `&floors=${floors}` : ''}`);
    await page.waitForFunction(() => window.__look, null, { timeout: 90000 });
    const result = await page.evaluate(async (floors) => {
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
        return { avg: +(times.reduce((a, b) => a + b) / times.length).toFixed(1), worst95: +times[(times.length * 0.95) | 0].toFixed(1), max: +times.at(-1).toFixed(1), draws: v.stats.calls, ktris: Math.round(v.stats.triangles / 1000) };
      };
      v.jump('home', 0.001);
      const out = { gpu: gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL).slice(0, 80), standing: time(90) };
      v.inside(2, 0.01);
      out.inside = time(60);
      // a tall stand-in cannot be fired: cut and structure view instead
      if (floors) {
        v.jump('home', 0.001); v.setCut(floors >> 1);
        out.cut = time(60);
        v.setCut(null); v.setXray(true);
        out.xray = time(60);
        return out;
      }
      const r = await L.run(L.demoPlan('fold'));
      v.setRun(r);
      v.setCamera([30, 14, 40], [0, 4, 2]);
      let tick = r.fireTick - 20;
      out.falling = time(240, () => v.setPose((tick += 1)), 0);
      out.thickDust = time(60);
      return out;
    }, floors ?? 0);
    console.log(quality, `${width}x${height}${floors ? ` ${floors} floors` : ''}`, JSON.stringify(result));
    await page.close();
  }
} finally {
  await browser.close();
}
