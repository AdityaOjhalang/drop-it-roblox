// The dust of a street: every house has its own cloud when it lands, and a puff where one house hits the next. One plan for all, in the shape of plan.js.
import { seeded } from '../geo.js';
import { planDust } from './plan.js';

export function planStreetDust(run, H, high) {
  let from = 0;
  const plans = H.houses.map((h, k) => {
    const first = from, to = (from += h.bodies.length), cx = (h.xs[0] + h.xs.at(-1)) / 2;
    const pose = (t) => { const p = run.pose(t).slice(first * 7, to * 7); for (let i = 0; i < p.length; i += 7) p[i] -= cx; return p; };
    const events = run.events.filter((e) => e.body >= first && e.body < to).map((e) => ({ ...e, x: e.x - cx }));
    const bodies = h.bodies.map((b) => ({ ...b, pos: [b.pos[0] - cx, b.pos[1], b.pos[2]] }));
    const plan = planDust({ ticks: run.ticks, fireTick: run.fireTick, pose, events }, { bodies, size: { ...h.size, w: h.xs.at(-1) - h.xs[0], d: h.zs.at(-1) - h.zs[0] } }, (x, z) => high(x + cx, z), { seed: 917 + k * 31, n: 270 });
    if (!plan) return null;
    // each cloud thins once its own house lies, so the next hit and the rubble can be seen
    const hits = events.filter((e) => e.type === 'impact' && e.y < 10 && e.strength > 0.22), all = hits.reduce((s, e) => s + e.strength, 0);
    let sum = 0;
    plan.clearFrom = Math.min(plan.clearFrom, (hits.find((e) => (sum += e.strength) > all * 0.75)?.tick ?? run.ticks) / 60 + 0.4);
    plan.spanX *= 1.7; plan.spanZ *= 1.7; // and thins as fast at its rim
    for (const p of plan.list) { p.x += cx; p.own = plan; if (p.path) for (let i = 0; i < p.path.length; i += 2) p.path[i] += cx; }
    plan.cx += cx;
    return { ...plan, at: cx };
  }).filter(Boolean);
  const list = plans.flatMap((p) => p.list), r = seeded(77);
  // where one house hits the next: plaster and mortar burst out of the gap, to the front, to the back and down
  let last = -99;
  for (const e of run.events) {
    if (e.type !== 'knock' || e.tick - last < 6) continue;
    last = e.tick;
    for (let i = 0; i < 30; i++) {
      const front = i % 3 ? 1 : -1;
      list.push({ layer: 5, t0: e.tick / 60 + r(0.22), x: e.x + r(2, -2), z: front * r(4.5, 1), y0: Math.max(1.5, e.y + r(3.5, -6)), dx: r(0.5, -0.5), dz: front, v: r(9, 2), sink: r(3.4, 1.4), r0: r(1.1, 0.5), r1: r(3.2, 1.6), alpha: r(0.6, 0.25), tone: 0, rank: (i * 0.618) % 1 });
    }
  }
  if (!list.length) return null;
  // the red dust goes with the bricks: how far their middle has moved, ten times a second
  const k = H.houses.findIndex((h) => h.bodies.some((b) => b.material === 'brick')), red = H.houses[k]?.bodies ?? [], first = H.houses.slice(0, Math.max(0, k)).reduce((s, h) => s + h.bodies.length, 0), way = [];
  for (let t = 0; red.length && t <= run.ticks; t += 6) { const p = run.pose(t); way.push(red.reduce((s, b, i) => s + p[(first + i) * 7] - b.pos[0], 0) / red.length); }
  const drift = (t) => way[Math.max(0, Math.min(way.length - 1, Math.round(t * 10)))] ?? 0;
  const ground = (t) => {
    const now = plans.map((p) => { const g = p.ground(t); return { ...g, x: g.x + p.at }; }).filter((g) => g.amount > 0);
    if (!now.length) return { x: 0, z: 0, radius: 0, amount: 0 };
    const x0 = Math.min(...now.map((g) => g.x - g.radius)), x1 = Math.max(...now.map((g) => g.x + g.radius));
    return { x: (x0 + x1) / 2, z: now[0].z, radius: Math.min(62, (x1 - x0) / 2), amount: Math.max(...now.map((g) => g.amount)) };
  };
  return { list, cx: 0, cz: 0, spanX: 1, spanZ: 1, end: run.ticks / 60, clearFrom: run.ticks / 60, ground, late: Infinity, drift };
}
