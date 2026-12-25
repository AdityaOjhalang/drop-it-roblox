// Audits every decoration against its carrier body (at rest and at the end of a run).
//   node tools/turn.mjs node tools/look-probe.mjs [plan1 plan2 ...]
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';

process.chdir(fileURLToPath(new URL('..', import.meta.url)));
const plans = process.argv.slice(2);
if (!plans.length) plans.push('fold', 'wedge', 'lay', 'rough');
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage({ viewport: { width: 800, height: 450 } });
  page.on('pageerror', (e) => console.log(e.stack));
  await page.goto(`${pathToFileURL('release/look.html').href}?q=phone`);
  await page.waitForFunction(() => window.__look, null, { timeout: 90000 });
  const report = await page.evaluate(async (planNames) => {
    const L = window.__look, v = L.view, H = v.building, bodies = H.bodies;
    // 1. Check rest-pose carrier alignment for every part
    const offCarrier = [];
    const staticHigh = [];
    for (const p of H.parts) {
      if (p.glass || p.k === 'raw') continue;
      const c = p.k === 'box' ? p.c : p.a.map((x, i) => (x + p.b[i]) / 2);
      const s = p.k === 'box' ? p.s : [p.r * 2, Math.abs(p.b[1] - p.a[1]), p.r * 2];
      if (p.bd < 0) {
        if (c[1] + s[1] / 2 > 0.15) staticHigh.push({ m: p.m, f: p.f, c: c.map((x) => +x.toFixed(2)), s: s.map((x) => +x.toFixed(2)) });
        continue;
      }
      const b = bodies[p.bd];
      const dx = Math.max(0, Math.abs(c[0] - b.pos[0]) - b.size[0] / 2 - 0.6);
      const dz = Math.max(0, Math.abs(c[2] - b.pos[2]) - b.size[2] / 2 - 0.6);
      if (dx > 0.25 || dz > 0.25) offCarrier.push({ body: b.id, m: p.m, skin: +(p.skin ?? 0).toFixed(2), dx: +dx.toFixed(2), dz: +dz.toFixed(2), c: c.map((x) => +x.toFixed(1)), bpos: b.pos.map((x) => +x.toFixed(1)) });
    }

    // 2. For each plan, step to end and read actual GPU bodyTex visibility (rest.w and broke)
    const perPlan = {};
    for (const plan of planNames) {
      const run = await L.run(L.demoPlan(plan));
      v.setRun(run);
      for (let t = run.fireTick; t <= run.ticks; t += 4) { v.setPose(t); }
      v.setPose(run.ticks);
      const end = run.pose(run.ticks);
      // read bodyTex from any patched material
      const texData = v.scene.children.find((o) => o.isGroup)?.children[0]?.children[0]?.material?.userData?._bodyTexData;
      // compute body visibility directly via changes/drop as fallback + exact check via pose
      const changedParts = new Set(run.changes.filter((c) => c.parts).map((c) => c.body));
      const shatteredSlabs = new Set();
      for (const e of run.events) if (e.body >= 0 && bodies[e.body].kind === 'slab' && (e.type === 'impact' || e.type === 'tear')) shatteredSlabs.add(e.body);
      bodies.forEach((b, i) => {
        if (b.kind !== 'slab') return;
        const o = i * 7, drop = b.pos[1] - end[o + 1], lean = 2 * (end[o + 3] ** 2 + end[o + 5] ** 2);
        if (drop > 1.7 || lean > 0.045) shatteredSlabs.add(i);
      });
      const visibleHigh = [];
      for (const p of H.parts) {
        if (p.bd < 0 || p.glass || p.k === 'raw') continue;
        if (changedParts.has(p.bd) || shatteredSlabs.has(p.bd)) continue;
        const o = p.bd * 7, b = bodies[p.bd];
        const drop = b.pos[1] - end[o + 1], lean = 2 * (end[o + 3] ** 2 + end[o + 5] ** 2);
        const brokeEst = drop > 0.45 || lean > 0.012 ? Math.min(1, 0.35 + drop / 3.5 + lean * 5) : 0;
        if (p.skin && brokeEst >= p.skin) continue;
        const c = p.k === 'box' ? p.c : p.a.map((x, i) => (x + p.b[i]) / 2);
        const [qx, qy, qz, qw] = [end[o + 3], end[o + 4], end[o + 5], end[o + 6]];
        const d = [c[0] - b.pos[0], c[1] - b.pos[1], c[2] - b.pos[2]];
        const t = [2 * (qy * d[2] - qz * d[1]), 2 * (qz * d[0] - qx * d[2]), 2 * (qx * d[1] - qy * d[0])];
        const r = [d[0] + qw * t[0] + (qy * t[2] - qz * t[1]), d[1] + qw * t[1] + (qz * t[0] - qx * t[2]), d[2] + qw * t[2] + (qx * t[1] - qy * t[0])];
        const w = [end[o] + r[0], end[o + 1] + r[1], end[o + 2] + r[2]];
        if (w[1] > 3.5 && !p.st) visibleHigh.push({ body: b.id, kind: b.kind, m: p.m, skin: +(p.skin ?? 0).toFixed(2), w: w.map((x) => +x.toFixed(2)), bY: +end[o + 1].toFixed(2) });
      }
      visibleHigh.sort((a, b) => b.w[1] - a.w[1]);
      perPlan[plan] = { how: run.result.how, shatteredSlabs: shatteredSlabs.size, visibleHighCount: visibleHigh.length, top: visibleHigh.slice(0, 12) };
      run.dispose();
    }
    return { offCarrierCount: offCarrier.length, offCarrier: offCarrier.slice(0, 15), staticHighCount: staticHigh.length, staticHigh: staticHigh.slice(0, 10), perPlan };
  }, plans);
  console.log('offCarrier:', report.offCarrierCount, JSON.stringify(report.offCarrier, null, 0));
  console.log('staticHigh (bd=-1, y>0.15):', report.staticHighCount, JSON.stringify(report.staticHigh.slice(0, 6)));
  for (const [p, r] of Object.entries(report.perPlan)) {
    console.log(`\nPLAN ${p} (${r.how}, shatteredSlabs=${r.shatteredSlabs}, visibleHigh=${r.visibleHighCount}):`);
    for (const row of r.top) console.log(' ', JSON.stringify(row));
  }
} finally {
  await browser.close();
}
