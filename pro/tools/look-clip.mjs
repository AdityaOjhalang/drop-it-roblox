// Records a real fall in the browser: the page plays it live and MediaRecorder takes the canvas and the sound.
// ffmpeg (borrowed from another project, only run) makes the H.264 .mp4 of it.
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
    // first close and low at the street, where each charge is seen; then high and wide, creeping in, for the fall
    let on = true, wide = 0;
    const drive = (now) => {
      if (wide) {
        const k = Math.min(1, (now - wide) / 10000);
        v.setCamera([37 - 7 * k, 17 - 2 * k, 49 - 9 * k], [0, 5.5, 3]);
      }
      if (on) requestAnimationFrame(drive);
    };
    v.jump('street');
    v.setPose(run.fireTick - 12);
    await wait(1.5);
    const stream = v.renderer.domElement.captureStream(60), sound = v.soundTrack();
    if (sound) stream.addTrack(sound);
    const chunks = [], recorder = new MediaRecorder(stream, { mimeType: 'video/webm;codecs=vp9,opus', videoBitsPerSecond: 16e6 });
    recorder.ondataavailable = (e) => chunks.push(e.data);
    recorder.start(500);
    // the frame times of the fall as it plays, 1920 x 1080
    const times = [];
    let last = 0;
    const watch = (now) => { if (last) times.push(now - last); last = now; if (on) requestAnimationFrame(watch); };
    requestAnimationFrame(watch);
    requestAnimationFrame(drive);
    v.setTime(0.3);
    v.play(true);
    await wait(4.6);
    v.setTime(1);
    wide = performance.now();
    await wait(10.4);
    on = false;
    recorder.stop();
    await new Promise((ok) => (recorder.onstop = ok));
    const url = await new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(new Blob(chunks, { type: 'video/webm' })); });
    times.sort((a, b) => a - b);
    const avg = times.reduce((a, b) => a + b, 0) / times.length;
    return { data: url.slice(url.indexOf(',') + 1), how: run.result.how, fps: +(1000 / avg).toFixed(1), p95: +times[(times.length * 0.95) | 0].toFixed(1), worst: +times.at(-1).toFixed(1) };
  }, plan);
  writeFileSync('out/look/fall.webm', Buffer.from(made.data, 'base64'));
  delete made.data;
  execFileSync(FFMPEG, ['-v', 'error', '-y', '-i', 'out/look/fall.webm', '-r', '60', '-c:v', 'libx264', '-preset', 'medium', '-crf', '23', '-maxrate', '9M', '-bufsize', '18M', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', '../release/first-fall.mp4']);
  console.log(`../release/first-fall.mp4 ${(statSync('../release/first-fall.mp4').size / 1048576).toFixed(1)} MB`, made);
  // look at it: a few frames of the file itself
  for (const [i, t] of [0.3, 1.5, 3, 5.5, 7.5, 10, 14].entries()) execFileSync(FFMPEG, ['-v', 'error', '-y', '-ss', String(t), '-i', '../release/first-fall.mp4', '-frames:v', '1', '-vf', 'scale=960:-1', `out/look/clip-${i}.png`]);
} finally {
  await browser.close();
}
