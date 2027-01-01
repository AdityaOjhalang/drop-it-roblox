// Chaos mode has no film that could cut: where a house hangs for a long moment before it goes on, the time runs faster. Pure, no DOM.
import { kit } from './director.js';

const { hypot, max, min } = Math, EVERY = 6, LONG = 72, FAST = 3; // ticks; ticks of waiting that are worth it; how fast at most

/** how fast the time goes at each tick: 1, more in a long wait. Never while a charge or a toy is at work, never in the rest at the end */
export function hurry(run, building) {
  const { bodies } = building, end = run.ticks, rate = new Float32Array(end + 1).fill(1), rest = run.pose(end), fall = bodies.map((b, i) => b.pos[1] - rest[i * 7 + 1]), all = bodies.reduce((s, b) => s + b.mass, 0);
  const busy = new Uint8Array(end + 1);
  for (const e of run.events) if (e.type === 'blast') busy.fill(1, max(0, e.tick - 40), e.tick + 90);
  for (const r of run.rocks) busy.fill(1, 0, max(r.end && r.kind !== 'wrecker' ? r.start + r.end * 60 : 0, (r.hit || 0) + 90)); // toys count their end in seconds. The wrecking ball only swings out after its hit
  // what still hangs: pieces with a good part of their own fall before them. Their mean speed, m/s, every tenth of a second; a fast piece counts as 12
  const speed = [], most = [];
  for (let t = 0; t < end; t += EVERY) {
    const a = run.pose(t), b = run.pose(min(end, t + EVERY)); let m = 0, v = 0, w = 0;
    bodies.forEach((o, i) => {
      const k = i * 7, d = o.mass * min(12, hypot(a[k] - b[k], a[k + 1] - b[k + 1], a[k + 2] - b[k + 2]) * 60 / EVERY);
      if (b[k + 1] < -20) return;
      w += d; if (a[k + 1] - rest[k + 1] > max(2.5, fall[i] * 0.3)) { m += o.mass; v += d; }
    });
    speed.push(m < all * 0.12 || w > all * 3.5 ? Infinity : v / m); most.push(m < all * 0.12 ? 0 : v / m); // little is left up there, or the rest is still wild: that is no wait
  }
  // a wait: clearly slower than before it and than after it
  const after = most.slice(); for (let k = after.length - 2; k >= 0; k--) after[k] = max(after[k], after[k + 1]);
  let before = 0, from = -1;
  speed.forEach((v, k) => {
    before = max(before, most[k]);
    const waits = v < 0.8 * min(before, after[k]) && !busy[k * EVERY];
    if (waits && from < 0) from = k * EVERY;
    if (waits || from < 0) return;
    const a = from, to = k * EVERY, b = to - 24; from = -1; // at its own speed again a little before it goes on
    if (to - a >= LONG) for (let t = a; t < b; t++) rate[t] = 1 + (FAST - 1) * min(kit.soft((t - a) / 50), kit.soft((b - t) / 90));
  });
  return rate;
}
