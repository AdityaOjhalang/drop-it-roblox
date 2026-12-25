// Records a real fall in the browser: street camera through the blasts and first floor impacts, then the same fall
// again from the drone through to the settled pile. ffmpeg makes the H.264 .mp4 (<= 20 MB).
//   node tools/turn.mjs node tools/look-clip.mjs [plan]     -> ../release/first-fall.mp4, stills of it in out/look
import { execFileSync } from 'node:child_process';
import { mkdirSync, statSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';

const FFMPEG = (process.env.FFMPEG ?? 'ffmpeg');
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
    const wait = (s) => new Promise((ok) => setTimeout(ok, s * 1000));
    const waitTick = (goal) => new Promise((ok) => {
      const check = () => (v.tick >= goal ? ok() : requestAnimationFrame(check));
      requestAnimationFrame(check);
    });

    let on = true, droneAt = 0;
    const drive = (now) => {
      if (droneAt) {
        const k = Math.min(1, (now - droneAt) / 11500);
        const e = k * k * (3 - 2 * k);
        v.setCamera([37 - 10 * e, 17 - 4 * e, 49 - 14 * e], [0, 5.5 - 3.2 * e, 3 - 1 * e]);
      }
      if (on) requestAnimationFrame(drive);
    };

    // Pass 1: street camera, close and low, staying until the first floors have hit the ground
    v.jump('street');
    v.setPose(run.fireTick - 15);
    await wait(1.0);
    const stream = v.renderer.domElement.captureStream(60), sound = v.soundTrack();
    if (sound) stream.addTrack(sound);
    const chunks = [], recorder = new MediaRecorder(stream, { mimeType: 'video/webm;codecs=vp9,opus', videoBitsPerSecond: 14e6 });
    recorder.ondataavailable = (e) => chunks.push(e.data);
    recorder.start(500);

    // Measure GPU/frame times during playback (skipping the single cut frame between Pass 1 and Pass 2)
    const times = [];
    let last = 0, measure = true;
    const watch = (now) => {
      if (measure && last) times.push(now - last);
      last = now;
      if (on) requestAnimationFrame(watch);
    };
    requestAnimationFrame(watch);
    requestAnimationFrame(drive);

    v.setTime(0.45);
    v.play(true);
    // first floors hit ground ~1.7s (102 ticks) after fireTick; hold through ~2.45s (147 ticks) so impacts land clearly
    await waitTick(Math.min(run.ticks, run.fireTick + 148));

    // Pass 2: replay the exact same fall from the drone through to the clear settled pile
    measure = false;
    v.play(false);
    v.setRun(run);
    v.setCamera([37, 17, 49], [0, 5.5, 3]);
    v.setPose(run.fireTick - 18);
    await wait(0.35);
    last = 0;
    measure = true;
    droneAt = performance.now();
    v.setTime(1);
    v.play(true);
    await wait(12.2);

    on = false;
    recorder.stop();
    await new Promise((ok) => (recorder.onstop = ok));
    const url = await new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(new Blob(chunks, { type: 'video/webm' })); });
    times.sort((a, b) => a - b);
    const avg = times.reduce((a, b) => a + b, 0) / times.length;
    return {
      data: url.slice(url.indexOf(',') + 1),
      how: run.result.how,
      frames: times.length,
      fps: +(1000 / avg).toFixed(1),
      p95: +times[(times.length * 0.95) | 0].toFixed(1),
      p99: +times[(times.length * 0.99) | 0].toFixed(1),
      worst: +times.at(-1).toFixed(1),
      over25: times.filter((t) => t > 25).length,
    };
  }, plan);
  writeFileSync('out/look/fall.webm', Buffer.from(made.data, 'base64'));
  delete made.data;
  execFileSync(FFMPEG, ['-v', 'error', '-y', '-i', 'out/look/fall.webm', '-r', '60', '-c:v', 'libx264', '-preset', 'medium', '-crf', '23', '-maxrate', '7.5M', '-bufsize', '15M', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', '../release/first-fall.mp4']);
  const mb = +(statSync('../release/first-fall.mp4').size / 1048576).toFixed(2);
  console.log(`../release/first-fall.mp4 ${mb} MB`, made);
  // extract frames across both passes (street blasts, street impacts, drone blasts, drone collapse, drone dust, drone clear pile)
  for (const [i, t] of [0.5, 2.2, 4.5, 6.2, 8.0, 10.0, 13.0, 16.5].entries()) {
    execFileSync(FFMPEG, ['-v', 'error', '-y', '-ss', String(t), '-i', '../release/first-fall.mp4', '-frames:v', '1', '-vf', 'scale=960:-1', `out/look/clip-${i}.png`]);
  }
} finally {
  await browser.close();
}
