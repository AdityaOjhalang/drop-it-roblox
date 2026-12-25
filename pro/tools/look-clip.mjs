// Records a real fall in the browser: the page plays it live and MediaRecorder takes the canvas.
//   node tools/turn.mjs node tools/look-clip.mjs [plan]     -> ../release/first-fall.webm, stills of it in out/look
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';

process.chdir(fileURLToPath(new URL('..', import.meta.url)));
mkdirSync('out/look', { recursive: true });
const plan = process.argv[2] ?? 'fold';
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
try {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on('pageerror', (e) => console.log(e.stack));
  await page.goto(`${pathToFileURL('release/look.html').href}?q=pc`);
  await page.waitForFunction(() => window.__look, null, { timeout: 90000 });
  const made = await page.evaluate(async (plan) => {
    document.body.classList.add('shot');
    const L = window.__look, v = L.view;
    const run = await L.run(L.demoPlan(plan));
    v.setCamera([35, 14, 46], [0, 6.5, 2]);
    await new Promise((ok) => setTimeout(ok, 1500));
    const canvas = v.renderer.domElement;
    const stream = canvas.captureStream(60), sound = v.soundTrack();
    if (sound) stream.addTrack(sound);
    const chunks = [], recorder = new MediaRecorder(stream, { mimeType: 'video/webm;codecs=vp9,opus', videoBitsPerSecond: 10e6 });
    recorder.ondataavailable = (e) => chunks.push(e.data);
    recorder.start(500);
    // the frame times of the fall as it plays, 1920 x 1080
    const times = [];
    let last = 0, on = true;
    const watch = (now) => { if (last) times.push(now - last); last = now; if (on) requestAnimationFrame(watch); };
    requestAnimationFrame(watch);
    const wait = (s) => new Promise((ok) => setTimeout(ok, s * 1000));
    await wait(1.5);
    v.setPose(run.fireTick - 20);
    v.play(true);
    // slow motion while the charges go one after the other
    v.setTime(0.35);
    const t0 = performance.now();
    await wait(4.2);
    v.setTime(1);
    await wait(7.3);
    on = false;
    recorder.stop();
    await new Promise((ok) => (recorder.onstop = ok));
    const blob = new Blob(chunks, { type: 'video/webm' });
    const url = await new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(blob); });
    times.sort((a, b) => a - b);
    const avg = times.reduce((a, b) => a + b, 0) / times.length;
    return { data: url.slice(url.indexOf(',') + 1), how: run.result.how, seconds: (performance.now() - t0) / 1000 + 1.5, fps: +(1000 / avg).toFixed(1), p95: +times[(times.length * 0.95) | 0].toFixed(1), worst: +times.at(-1).toFixed(1), frames: times.length };
  }, plan);
  const data = Buffer.from(made.data, 'base64');
  writeFileSync('../release/first-fall.webm', data);
  delete made.data;
  console.log(`../release/first-fall.webm ${(data.length / 1048576).toFixed(1)} MB`, made);

  // look at it: a few frames of the file itself
  const viewer = await browser.newPage({ viewport: { width: 960, height: 540 } });
  writeFileSync('out/look/clip.html', '<video muted style="width:100%" src="../../../release/first-fall.webm"></video><style>body{margin:0}</style>');
  await viewer.goto(pathToFileURL('out/look/clip.html').href);
  for (const [i, t] of [0.5, 2.4, 3.8, 6.5, 8.5, 12].entries()) {
    await viewer.evaluate((t) => new Promise((ok) => { const v = document.querySelector('video'); v.onseeked = () => setTimeout(ok, 100); v.currentTime = t; }), t);
    await viewer.screenshot({ path: `out/look/clip-${i}.png` });
  }
} finally {
  await browser.close();
}
