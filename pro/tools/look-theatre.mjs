// Pictures of the old theatre from release/look.html (node tools/look-build.mjs first).
//   node tools/turn.mjs --free 5 node tools/look-theatre.mjs [names, comma] [--q low|middle] [--phone]      -> out/theatre/look/*.png
import { mkdirSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';

process.chdir(fileURLToPath(new URL('..', import.meta.url)));
const args = process.argv.slice(2), phone = args.includes('--phone') && args.splice(args.indexOf('--phone'), 1), step = args.includes('--q') ? args.splice(args.indexOf('--q'), 2)[1] : 'high', only = args[0]?.split(',') ?? null;
const draw = 'for (let i = 0; i < 40; i++) v.render(1 / 20); v.render(1 / 60); return `${v.stats.calls} draws ${Math.round(v.stats.triangles / 1000)}k`;';
const cam = (p, t) => `v.setCamera([${p}], [${t}]);`, set = (code) => `(() => { const v = window.__look.view; v.setRun(null); v.setCut(null); ${code}; ${draw} })()`;
/** `after` seconds after the first charge. plan: 'good' or 'bad' */
const fall = (after, code, plan = 'good') => `(async () => { const L = window.__look, v = L.view; v.setCut(null); const r = (window.__runs ??= {})['${plan}'] ??= await L.run(L.sim.levelExamples['old-theatre'].yard['${plan}']);
  v.setRun(r); const to = Math.min(r.ticks, r.fireTick + ${after} * 60); ${code}; for (let t = r.fireTick - 4; t < to; t += 3) { v.setPose(t); v.render(1 / 20); } v.setPose(to); for (let i = 0; i < 24; i++) v.render(1 / 60); return r.ticks + ' ticks ' + v.stats.calls + ' draws ' + Math.round(v.stats.triangles / 1000) + 'k'; })()`;
const YARD = cam([17, 27, -27], [0, 6, 6]), FRONT = cam([20, 6, 50], [0, 10, 14]);
const SCENES = {
  front: set(FRONT), face: set(cam([0, 9, 46], [0, 10.5, 15])), door: set(cam([6, 1.9, 27], [-1, 4.5, 15])), crown: set(cam([5, 17, 31], [1, 18, 15])), side: set(cam([44, 22, 30], [0, 10, 0])), back: set(cam([30, 25, -42], [0, 10, 0])),
  hall: set(cam([4.4, 6.6, 7], [-2, 8.2, -6])), stalls: set(cam([-3.5, 1.9, 6.6], [1.5, 8.6, -5])), box: set(cam([-9, 7, 3], [5, 7.2, 1])), ceiling: set(cam([0, 5.5, 6.6], [0, 17, -1.5])), cut0: set(`v.setCut(0); ${cam([14, 26, 24], [0, 0, 0])}`), cut2: set(`v.setCut(2); ${cam([14, 32, 22], [0, 4, 0])}`),
  ...Object.fromEntries([1, 1.8, 2.1, 2.4, 2.7, 3, 4, 8].map((s) => [`yard-${s}`, fall(s, YARD)])), ...Object.fromEntries([1.8, 3].map((s) => [`fall-${s}`, fall(s, cam([33, 27, -4], [0, 6, 4]))])),
  pile: fall(9, cam([13, 7, -9], [0, 2.5, 3])), within: fall(9, cam([5, 9, -14], [0, 9, 15])), end: fall(9, FRONT), lost: fall(12, cam([34, 16, 42], [0, 5, 10]), 'bad'),
};
mkdirSync('out/theatre/look', { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] }), errors = [];
try {
  const page = await browser.newPage({ viewport: phone ? { width: 390, height: 796 } : { width: 1600, height: 900 }, deviceScaleFactor: phone ? 2 : 1 });
  page.on('pageerror', (e) => errors.push(e.stack ?? e.message)); page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.text().slice(0, 900)); });
  await page.goto(`${pathToFileURL('release/look.html').href}?q=${step}&building=old-theatre&goal=yard`);
  await page.waitForFunction(() => window.__look, null, { timeout: 90000 }).catch((e) => errors.push(e.message));
  if (!errors.length) await page.evaluate(() => { document.body.classList.add('shot'); window.__look.view.pause(true); });
  if (!errors.length) for (const [name, scene] of Object.entries(SCENES)) {
    if (only && !only.includes(name)) continue;
    const info = await page.evaluate(scene), file = `out/theatre/look/${step === 'high' ? '' : `${step}-`}${phone ? 'phone-' : ''}${name}.png`;
    await page.screenshot({ path: file }); console.log(file, info);
  }
} finally {
  await browser.close();
  if (errors.length) console.log('ERRORS:\n' + [...new Set(errors)].slice(0, 8).join('\n'));
}
