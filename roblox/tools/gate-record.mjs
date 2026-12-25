// node roblox/tools/gate-record.mjs   size of a recorded fall, and the error when it is played back smoothly
import zlib from 'node:zlib';
import { createRun, getBuilding, loadSim } from '../../pro/src/sim/index.js';
import { fold, lay } from '../../pro/tools/load-plans.mjs';
await loadSim();
const n = getBuilding().bodies.length;
for (const [name, plan] of [['middle', fold()], ['side', lay()]]) {
  const run = createRun(plan); while (!run.done) run.advance(500);
  for (const every of [6, 4, 3]) {
    const frames = []; for (let t = 0; t <= run.ticks; t += every) frames.push(run.pose(t));
    // 9 bytes a piece: x y z in cm as 16 bit, rotation as three 8 bit numbers... coarse, so 10 bit each in 4 bytes: 10 bytes
    const raw = Buffer.alloc(frames.length * n * 10), delta = Buffer.alloc(raw.length); let o = 0;
    const code = (p, i) => { const s = p[i * 7 + 6] < 0 ? -1 : 1; const q = [3, 4, 5].map((k) => Math.round((p[i * 7 + k] * s + 1) * 511)); return [0, 1, 2].map((k) => Math.round(p[i * 7 + k] * 100) & 65535).concat([q[0] | (q[1] & 31) << 10, q[1] >> 5 | q[2] << 5]); };
    let before = null;
    for (const f of frames) { const now = []; for (let i = 0; i < n; i++) for (const v of code(f, i)) now.push(v); now.forEach((v, k) => { raw.writeUInt16LE(v & 65535, o); delta.writeUInt16LE((v - (before ? before[k] : 0)) & 65535, o); o += 2; }); before = now; }
    let worst = 0, sum = 0, c = 0;
    for (let t = 0; t + every <= run.ticks; t += every) for (let u = 1; u < every; u++) { const a = run.pose(t), b = run.pose(t + every), m = run.pose(t + u); for (let i = 0; i < n; i++) { const d = Math.hypot(...[0, 1, 2].map((k) => a[i * 7 + k] + (b[i * 7 + k] - a[i * 7 + k]) * u / every - m[i * 7 + k])); if (d > 0.001) { sum += d; c++; } worst = Math.max(worst, d); } }
    console.log(name, `${60 / every} per second, ${(run.ticks / 60).toFixed(1)} s, ${n} pieces: ${(raw.length / 1024).toFixed(0)} KB raw, ${(zlib.deflateSync(delta, { level: 6 }).length / 1024).toFixed(0)} KB packed as differences; playback error mean ${(sum / c * 100).toFixed(1)} cm, worst ${(worst * 100).toFixed(0)} cm`);
  }
}
