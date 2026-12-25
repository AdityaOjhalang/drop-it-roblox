// Records deterministic 10 s, 1920x1080, 60 fps H.264 .mp4 clips from the browser canvas (CPU libx264, low priority).
//   node tools/turn.mjs node tools/look-clip.mjs [harbour-house|brick-house|both]
// Outputs: ../release/fall-harbour-house.mp4, ../release/fall-brick-house.mp4 + 0.5 s inspection frames in out/look/.
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, statSync } from 'node:fs';
import os from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';

const FFMPEG = (process.env.FFMPEG ?? 'ffmpeg');
process.chdir(fileURLToPath(new URL('..', import.meta.url)));
mkdirSync('out/look', { recursive: true });

const FPS = 60;
const FRAMES = 600; // exact 10.00 s at 60 fps

const CONFIGS = {
  'harbour-house': {
    query: '?q=pc',
    out: '../release/fall-harbour-house.mp4',
    frameDir: 'out/look/frames-harbour',
    leadSec: 1.0,
    planExpr: 'L.sim.examples.foldWell',
    // single smooth crane-up + push-in: clear of trees/lamps/dust, whole house -> blasts -> fold -> clear pile
    camera(t) {
      const k = Math.max(0, Math.min(1, (t - 2.4) / 7.2));
      const e = k * k * (3 - 2 * k);
      return {
        pos: [29 - 3 * e, 10.5 + 4.2 * e, 43 - 7 * e],
        target: [-1 + 1 * e, 8.2 - 5.4 * e, 1.5],
      };
    },
  },
  'brick-house': {
    query: '?q=pc&building=brick-house&goal=footprint',
    out: '../release/fall-brick-house.mp4',
    frameDir: 'out/look/frames-brick',
    leadSec: 0.7,
    clearDt: 1 / 28,
    planExpr: "L.sim.levelExamples['brick-house'].footprint.good",
    // low street camera in front of street lamps (z=47) & trees (z=49): monumental 12f look-up -> blasts -> floor-by-floor fall & rolling street dust -> rising cleanly above dust to brick pile
    camera(t) {
      const k = Math.max(0, Math.min(1, (t - 2.8) / 6.6));
      const e = k * k * (3 - 2 * k);
      return {
        pos: [27.5 - 1.5 * e, 2.7 + 9.8 * e, 46.2 - 4.2 * e],
        target: [0.5 - 0.5 * e, 19.6 - 15.8 * e, 0],
      };
    },
  },
};

const arg = process.argv[2] ?? 'both';
const targets = arg === 'both' ? ['harbour-house', 'brick-house'] : [arg];

async function recordOne(browser, id) {
  const cfg = CONFIGS[id];
  if (!cfg) throw new Error(`Unknown clip target: ${id}`);
  mkdirSync(cfg.frameDir, { recursive: true });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.stack ?? e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

  const ff = spawn(FFMPEG, [
    '-v', 'error', '-y',
    '-f', 'image2pipe', '-vcodec', 'mjpeg', '-framerate', String(FPS), '-i', '-',
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '22', '-threads', '4',
    '-pix_fmt', 'yuv420p', '-movflags', '+faststart',
    cfg.out,
  ], { stdio: ['pipe', 'inherit', 'inherit'] });
  try { os.setPriority(ff.pid, os.constants.priority.PRIORITY_BELOW_NORMAL); } catch { /* ignore */ }

  let ffErr = null;
  ff.on('error', (e) => { ffErr = e; });
  const writeFrame = (buf) => new Promise((ok, bad) => {
    if (ffErr) return bad(ffErr);
    if (ff.stdin.write(buf)) ok();
    else ff.stdin.once('drain', ok);
  });

  try {
    await page.goto(`${pathToFileURL('release/look.html').href}${cfg.query}`);
    await page.waitForFunction(() => window.__look, null, { timeout: 90000 });
    const meta = await page.evaluate(async (planExpr) => {
      document.body.classList.add('shot');
      const L = window.__look, v = L.view;
      v.pause(true);
      const plan = eval(planExpr);
      const run = await L.run(plan);
      v.setRun(run);
      window.__clipRun = run;
      return { fireTick: run.fireTick, ticks: run.ticks, how: run.result.how, stars: run.result.stars };
    }, cfg.planExpr);

    const leadFrames = Math.round(cfg.leadSec * FPS);

    // Warm camera & shadows on frame 0 pose
    const c0 = cfg.camera(0);
    await page.evaluate(({ pos, target, startTick }) => {
      const v = window.__look.view;
      v.setCamera(pos, target);
      v.setPose(startTick);
      for (let i = 0; i < 6; i++) v.render(1 / 60);
    }, { pos: c0.pos, target: c0.target, startTick: Math.max(0, meta.fireTick - 15) });

    const tStart = performance.now();
    for (let fi = 0; fi < FRAMES; fi++) {
      const sec = fi / FPS;
      const cam = cfg.camera(sec);
      const simTick = fi < leadFrames
        ? Math.max(0, meta.fireTick - 15)
        : Math.min(meta.ticks, meta.fireTick + (fi - leadFrames));
      // accelerate dust clearing gently after the pile settles so the final pile is crystal clear by 9–10 s
      const dt = fi > leadFrames + (meta.ticks - meta.fireTick) ? (cfg.clearDt ?? 1 / 42) : 1 / 60;
      const b64 = await page.evaluate(({ pos, target, simTick, dt }) => {
        const v = window.__look.view;
        v.setCamera(pos, target);
        v.setPose(simTick);
        v.render(dt);
        const url = v.renderer.domElement.toDataURL('image/jpeg', 0.95);
        return url.slice(url.indexOf(',') + 1);
      }, { pos: cam.pos, target: cam.target, simTick, dt });
      await writeFrame(Buffer.from(b64, 'base64'));
      if (fi % 120 === 0) process.stdout.write(`  ${id} ${fi}/${FRAMES}\n`);
    }

    ff.stdin.end();
    await new Promise((ok, bad) => {
      ff.on('exit', (code) => (code === 0 ? ok() : bad(new Error(`ffmpeg exited ${code}`))));
    });

    // extract a frame every 0.5 s (20 frames: 0.0, 0.5, ..., 9.5) for visual inspection
    for (let k = 0; k < 20; k++) {
      const ts = (k * 0.5).toFixed(2);
      const outPng = `${cfg.frameDir}/f-${String(k).padStart(2, '0')}.png`;
      execFileSync(FFMPEG, ['-v', 'error', '-y', '-ss', ts, '-i', cfg.out, '-frames:v', '1', '-vf', 'scale=960:-1', outPng]);
    }

    const mb = +(statSync(cfg.out).size / 1048576).toFixed(2);
    const elapsed = +((performance.now() - tStart) / 1000).toFixed(1);
    console.log(`${cfg.out}  ${mb} MB  ${FRAMES}f @ ${FPS}fps  (${elapsed}s encode) `, meta);
    if (errors.length) {
      console.error('CONSOLE/PAGE ERRORS:', errors);
      process.exitCode = 1;
    }
    await page.evaluate(() => window.__clipRun?.dispose?.());
  } finally {
    await page.close();
  }
}

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
try {
  for (const id of targets) await recordOne(browser, id);
} finally {
  await browser.close();
}
