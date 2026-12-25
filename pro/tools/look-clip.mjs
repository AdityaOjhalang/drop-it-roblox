// Records deterministic 10 s, 1920x1080, 60 fps H.264 .mp4 clips from the browser canvas (CPU libx264, low priority).
//   node tools/turn.mjs node tools/look-clip.mjs [harbour-house|brick-house|pencil-office|all]
// Outputs: ../release/fall-harbour-house.mp4, ../release/fall-brick-house.mp4, ../release/fall-pencil-office.mp4
//   + inspection frames at 0.2, 0.5, 1, 1.5, 2, 3..9 s in out/look/.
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
const INSPECT_TIMES = [0.2, 0.5, 1.0, 1.5, 2.0, 3.0, 4.0, 5.0, 6.0, 7.0, 8.0, 9.0];

const CONFIGS = {
  'harbour-house': {
    query: '?q=pc',
    out: '../release/fall-harbour-house.mp4',
    frameDir: 'out/look/frames-harbour',
    leadSec: 0.15,
    planExpr: 'L.sim.examples.foldWell',
    // single smooth crane-up + push-in on the clear side: whole house -> readable blasts -> fold -> clear pile
    camera(t) {
      const k = Math.max(0, Math.min(1, (t - 2.0) / 7.2));
      const e = k * k * (3 - 2 * k);
      return {
        pos: [29 - 3 * e, 10.5 + 4.5 * e, 43 - 7 * e],
        target: [-1 + 1 * e, 8.2 - 5.4 * e, 1.5],
      };
    },
  },
  'brick-house': {
    query: '?q=pc&building=brick-house&goal=footprint',
    out: '../release/fall-brick-house.mp4',
    frameDir: 'out/look/frames-brick',
    leadSec: 0.15,
    clearDt: 1 / 28,
    planExpr: "L.sim.levelExamples['brick-house'].footprint.good",
    // low street camera in front of lamps & trees: monumental 12f look-up -> blasts -> floor-by-floor fall & rolling low dust -> brick pile
    camera(t) {
      const k = Math.max(0, Math.min(1, (t - 2.4) / 6.8));
      const e = k * k * (3 - 2 * k);
      return {
        pos: [27.5 - 1.5 * e, 2.7 + 10.2 * e, 46.2 - 4.2 * e],
        target: [0.5 - 0.5 * e, 19.6 - 15.8 * e, 0],
      };
    },
  },
  'pencil-office': {
    query: '?q=pc&building=pencil-office&goal=strip',
    out: '../release/fall-pencil-office.mp4',
    frameDir: 'out/look/frames-pencil',
    leadSec: 0.15,
    planExpr: "L.sim.levelExamples['pencil-office'].strip.good",
    // low down near the street beside the strip -> tower passes across the picture and lands along it -> clean high-arc slow rise above rooftops to full-length inspection view
    camera(t) {
      // Phase 1 (0..6.9 s): low street-side camera in the open east strip street, tilting gently down as the 24f tower crashes along the strip
      const track = Math.max(0, Math.min(1, (t - 3.7) / 3.0));
      const te = track * track * (3 - 2 * track);
      const lowPos = [21.5 + 1.0 * te, 4.6 + 1.8 * te, 110 - 2 * te];
      const lowTgt = [-1.5 + 1.5 * te, 36 - 23 * te, 14 + 22 * te];
      if (t <= 6.9) return { pos: lowPos, target: lowTgt };
      // Phase 2 (6.9..9.6 s): rise vertically above the adjacent 4-6f rooftops first, then glide out to the full-length inspection view
      const rise = Math.max(0, Math.min(1, (t - 6.9) / 2.6));
      const re = rise * rise * (3 - 2 * rise);
      const upCurve = Math.pow(re, 0.45);
      const outCurve = re * re;
      const hiPos = [88, 62, 92];
      const hiTgt = [0, 3.5, 36];
      return {
        pos: [
          lowPos[0] + (hiPos[0] - lowPos[0]) * outCurve,
          lowPos[1] + (hiPos[1] - lowPos[1]) * upCurve,
          lowPos[2] + (hiPos[2] - lowPos[2]) * re,
        ],
        target: lowTgt.map((v, i) => v + (hiTgt[i] - v) * re),
      };
    },
  },
};

const arg = process.argv[2] ?? 'all';
const targets = arg === 'all' ? ['harbour-house', 'brick-house', 'pencil-office'] : arg === 'both' ? ['harbour-house', 'brick-house'] : [arg];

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
      v.setBought?.({ water: true });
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

    // extract inspection frames at 0.2, 0.5, 1, 1.5, 2, 3..9 s
    for (const tsVal of INSPECT_TIMES) {
      const ts = tsVal.toFixed(2);
      const tag = tsVal.toFixed(1).replace('.', 'p');
      const outPng = `${cfg.frameDir}/t-${tag}s.png`;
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
