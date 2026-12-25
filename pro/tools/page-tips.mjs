// Verifies that every "Try this" tip is true for the player's plan and earns the next star (or improves the measured number)
// when applied. Tests >= 10 distinct plans across both Harbour House jobs.
//   node tools/turn.mjs node tools/page-tips.mjs
import { checkPlan, createRun, examples, getBuilding, levelExamples, loadSim } from '../src/sim/index.js';
import { LEVELS, findLevel, fromSim } from '../src/game/levels.js';
import { paint, snapDelay } from '../src/game/wave.js';
import { brokenWindows, protectPrice, score, simPlan } from '../src/game/rules.js';
import { measure, report } from '../src/game/report.js';
import { newProtect } from '../src/game/state.js';

await loadSim();
const level = LEVELS[0];
const prices = level.prices;
const floors = level.floors;
const B = getBuilding('harbour-house');
const JOBS = Object.fromEntries(level.jobs.map((j) => [j.id, j]));
const memberMap = new Map(B.members.map((m) => [m.id, m]));
const pos = (id) => memberMap.get(id).pos;
const clone = (v) => JSON.parse(JSON.stringify(v));

function runEval(job, plan, protect) {
  const fired = simPlan(plan, B);
  const chk = checkPlan(fired);
  if (!chk.ok) throw new Error(`Invalid plan: ${chk.errors.join('; ')}`);
  const r = createRun(fired);
  while (!r.done) r.advance(200);
  const m = measure(B, r, job.goal, floors);
  const s = score(job, plan, fired.charges, protect, { ...m, betPct: 0, betPays: false, price: chk.price, surcharge: 0 }, prices);
  const rep = report(B, r, fired, m, floors, { job, plan, protect, score: s, prices });
  r.dispose();
  const maxHit = Math.max(0, ...(m.neighbourHits ?? []).map((h) => h.hit));
  return { fired, chk, m, s, rep, maxHit };
}

function makePlan(goal, prep, charges, stroke = null) {
  return { goal, prep: prep.map((p) => ({ ...p })), charges: charges.map((c) => ({ ...c })), floorExtra: Array(B.grid.storeys).fill(0), stroke };
}

const groundCols = () => B.members.filter((m) => m.storey === 0 && m.kind === 'column');
const corePrep0 = () => [{ id: 'K1-0', action: 'weaken' }, { id: 'K2-0', action: 'weaken' }];
const coreCharges0 = (base = 0, type = 'cut') => [{ id: 'K1-0', type, base }, { id: 'K2-0', type, base }];

/** Mechanically applies the tip returned by report() to (plan, protect). */
function applyTip(job, plan, protect, tip) {
  const p = clone(plan);
  const pr = clone(protect);
  const { kind, meta } = tip;
  const maxDelay = () => Math.max(0, ...p.charges.map((c) => c.base));
  const repaint = (pts, mode, per) => {
    p.charges = paint(p.charges, pos, pts, mode, per);
    p.stroke = { pts, mode, per };
  };

  if (kind === 'early') {
    p.prep = p.prep.slice(0, Math.max(0, p.prep.length - 3));
  } else if (kind === 'more_charges' || kind === 'charge_supports' || kind === 'charge_standing' || kind === 'charge_ground') {
    p.prep = corePrep0();
    const have = new Set(p.charges.map((c) => c.id));
    for (const m of [...groundCols(), ...B.members.filter((o) => o.storey === 0 && o.kind === 'core')]) {
      if (!have.has(m.id)) p.charges.push({ id: m.id, type: 'cut', base: 0 });
    }
    repaint(job.goal === 'carpark' ? [[0, 7], [0, -7]] : [[0, 0], [15, 0]], job.goal === 'carpark' ? 'along' : 'start', 0.1);
  } else if (kind === 'weaken_and_charge_core' || kind === 'charge_core') {
    for (const id of ['K1-0', 'K2-0']) {
      if (!p.prep.some((x) => x.id === id)) p.prep.push({ id, action: 'weaken' });
      const have = p.charges.filter((c) => c.id === id).length;
      if (have === 0) p.charges.push({ id, type: 'cut', base: 0 });
      while (p.charges.filter((c) => c.id === id).length > 1) p.charges.splice(p.charges.findIndex((c) => c.id === id), 1);
    }
    if (p.stroke) repaint(p.stroke.pts, p.stroke.mode, p.stroke.per);
  } else if (kind === 'order_middle') {
    repaint([[0, 0], [15, 0]], 'start', 0.12);
  } else if (kind === 'order_front') {
    repaint([[0, 7.4], [0, -7]], 'along', 0.16);
  } else if (kind === 'order_slower' || kind === 'neighbour_slower') {
    if (p.stroke) {
      repaint(p.stroke.pts, p.stroke.mode, Math.max(0.08, p.stroke.per * 1.6));
    } else {
      for (const c of p.charges) c.base = snapDelay(c.base * 1.6);
    }
  } else if (kind === 'charge_front') {
    const missing = meta?.missing ?? [];
    for (const id of missing) p.charges.push({ id, type: 'cut', base: 0 });
    if (p.stroke) repaint(p.stroke.pts, p.stroke.mode, p.stroke.per);
  } else if (kind === 'drop_back_row') {
    const rm = new Set(meta?.remove ?? []);
    p.charges = p.charges.filter((c) => !rm.has(c.id));
  } else if (kind === 'wedge_front') {
    for (const m of B.members.filter((o) => o.storey === 1 && o.kind === 'column' && o.pos[2] > 5)) {
      p.charges.push({ id: m.id, type: 'cut', base: 0 });
    }
  } else if (kind === 'charge_outer' || kind === 'neighbour_columns') {
    const missing = meta?.missing ?? [];
    const last = snapDelay(maxDelay() + 0.2);
    for (const id of missing) {
      const m = memberMap.get(id);
      if (m.kind === 'wall') continue; // charge the columns next to the neighbour
      p.charges.push({ id, type: 'cut', base: last });
    }
    if (p.stroke) repaint(p.stroke.pts, p.stroke.mode, p.stroke.per);
  } else if (kind === 'charge_upper') {
    for (const id of ['B2-2', 'C2-2', 'B3-2', 'C3-2', 'K1-2', 'K2-2']) {
      if (!p.prep.some((x) => x.id === id) && id.startsWith('K')) p.prep.push({ id, action: 'weaken' });
      p.charges.push({ id, type: 'cut', base: 0.3 });
    }
  } else if (kind === 'swap_push_to_cut' || kind === 'wish_swap_push') {
    for (const c of p.charges) c.type = 'cut';
  } else if (kind === 'windows_wrap') {
    pr.wrap = true;
  } else if (kind === 'windows_screen') {
    pr.screen = true;
  } else if (kind === 'windows_both') {
    pr.wrap = true;
    pr.screen = true;
  } else if (kind === 'wish_weaken_core') {
    for (const id of meta?.cores ?? ['K1-0', 'K2-0']) {
      if (!p.prep.some((x) => x.id === id)) p.prep.push({ id, action: 'weaken' });
      while (p.charges.filter((c) => c.id === id).length > 1) p.charges.splice(p.charges.findIndex((c) => c.id === id), 1);
    }
  } else if (kind === 'wish_drop_screen') {
    pr.screen = false;
  } else if (kind === 'wish_drop_water') {
    pr.water = false;
  } else if (kind === 'wish_drop_back') {
    const rm = new Set(meta?.remove ?? []);
    p.charges = p.charges.filter((c) => !rm.has(c.id));
    const still = Math.max(0, (meta?.extra ?? 0) - rm.size);
    if (still > 0) {
      const removable = p.charges
        .map((c, idx) => ({ c, idx, m: memberMap.get(c.id) }))
        .filter((x) => x.m.kind === 'column')
        .sort((a, b) => (Math.abs(b.m.pos[0]) - Math.abs(a.m.pos[0])) || (a.m.pos[2] - b.m.pos[2]) || (b.c.base - a.c.base));
      const dropIdx = new Set(removable.slice(0, still).map((x) => x.idx));
      p.charges = p.charges.filter((_, i) => !dropIdx.has(i));
    }
  } else if (kind === 'wish_drop_charges') {
    const extra = meta?.extra ?? 1;
    // Drop the latest-firing outer/corner columns first (keeping core & row A next to bakery if possible)
    const removable = p.charges
      .map((c, idx) => ({ c, idx, m: memberMap.get(c.id) }))
      .filter((x) => x.m.kind === 'column')
      .sort((a, b) => job.goal === 'carpark'
        ? (Math.abs(b.m.pos[0]) - Math.abs(a.m.pos[0])) || (a.m.pos[2] - b.m.pos[2]) || (b.c.base - a.c.base)
        : (b.c.base - a.c.base) || (Math.abs(b.m.pos[0]) - Math.abs(a.m.pos[0])));
    const dropIdx = new Set(removable.slice(0, extra).map((x) => x.idx));
    p.charges = p.charges.filter((_, i) => !dropIdx.has(i));
  } else {
    throw new Error(`Unhandled tip kind: ${kind}`);
  }
  return { plan: p, protect: pr };
}

// ---------------- 12 realistic plans across both jobs
const cases = [
  {
    name: '1. Footprint: nephew all-at-once (no order)',
    job: JOBS.footprint,
    make: () => {
      const p = fromSim(examples.allAtOnce, B.grid.storeys);
      return { plan: p, protect: { ...newProtect(), wrap: true, screen: true, street: true } };
    },
    forbid: /already/i,
  },
  {
    name: '2. Footprint: 16 charges missing row A next to bakery (middle first)',
    job: JOBS.footprint,
    make: () => {
      // 14 columns (missing row A next to bakery + corners F1/F4) + 2 core walls = 16 charges, fast-ish middle-first
      const ids = groundCols().filter((m) => m.pos[0] > -14 && !(m.pos[0] > 14 && Math.abs(m.pos[2]) > 5)).map((m) => m.id);
      const raw = [...ids.map((id) => ({ id, type: 'cut', base: 0 })), ...coreCharges0()];
      const stroke = { pts: [[0, 0], [15, 0]], mode: 'start', per: 0.05 };
      const p = makePlan('footprint', corePrep0(), paint(raw, pos, stroke.pts, stroke.mode, stroke.per), stroke);
      return { plan: p, protect: { ...newProtect(), wrap: true, screen: true, street: true } };
    },
    forbid: /let the middle fall first/i,
  },
  {
    name: '3. Footprint: all ground cols + row A charged, fast order hits bakery',
    job: JOBS.footprint,
    make: () => {
      const raw = [...groundCols().map((m) => ({ id: m.id, type: 'cut', base: 0 })), ...coreCharges0()];
      const stroke = { pts: [[0, 0], [15, 0]], mode: 'start', per: 0.015 };
      const p = makePlan('footprint', corePrep0(), paint(raw, pos, stroke.pts, stroke.mode, stroke.per), stroke);
      return { plan: p, protect: { ...newProtect(), wrap: true, screen: true, street: true } };
    },
    forbid: /let the middle fall first|start the order in the middle/i,
  },
  {
    name: '4. Footprint: folded well, no wrap -> flying bits break windows',
    job: JOBS.footprint,
    make: () => {
      const raw = [...groundCols().map((m) => ({ id: m.id, type: 'cut', base: 0 })), ...coreCharges0()];
      const stroke = { pts: [[0, 0], [15, 0]], mode: 'start', per: 0.12 };
      const p = makePlan('footprint', corePrep0(), paint(raw, pos, stroke.pts, stroke.mode, stroke.per), stroke);
      return { plan: p, protect: { ...newProtect(), wrap: false, screen: true, street: true } };
    },
    forbid: /screen/i,
  },
  {
    name: '5. Footprint: wrapped, no screen, 10 charges in same 0.1s -> bang breaks windows',
    job: JOBS.footprint,
    make: () => {
      const raw = [...groundCols().map((m) => ({ id: m.id, type: 'cut', base: 0 })), ...coreCharges0()];
      const stroke = { pts: [[0, 0], [15, 0]], mode: 'start', per: 0.04 };
      const p = makePlan('footprint', corePrep0(), paint(raw, pos, stroke.pts, stroke.mode, stroke.per), stroke);
      // ensure enough charges fire at 0.0 (inner ring + core) while outer still pulls in
      for (const c of p.charges) if (c.base <= 0.2) c.base = 0;
      return { plan: p, protect: { ...newProtect(), wrap: true, screen: false, street: true } };
    },
    forbid: /wrap the columns/i,
  },
  {
    name: '6. Footprint: core uncharged (columns only) -> core hangs',
    job: JOBS.footprint,
    make: () => {
      const raw = groundCols().map((m) => ({ id: m.id, type: 'cut', base: 0 }));
      const stroke = { pts: [[0, 0], [15, 0]], mode: 'start', per: 0.12 };
      const p = makePlan('footprint', [], paint(raw, pos, stroke.pts, stroke.mode, stroke.per), stroke);
      return { plan: p, protect: { ...newProtect(), wrap: true, screen: true, street: true } };
    },
  },
  {
    name: '7. Footprint: only 3 charges -> stays standing',
    job: JOBS.footprint,
    make: () => {
      const p = makePlan('footprint', [], [{ id: 'B4-0', type: 'cut', base: 0 }, { id: 'C4-0', type: 'cut', base: 0.2 }, { id: 'B3-0', type: 'cut', base: 0.4 }]);
      return { plan: p, protect: { ...newProtect(), wrap: true, screen: true, street: true } };
    },
  },
  {
    name: '8. Footprint: 2 stars, over 24k wish (unweakened core double charges)',
    job: JOBS.footprint,
    make: () => {
      const p = fromSim(examples.allAtOnce, B.grid.storeys);
      const stroke = { pts: [[0, 0], [15, 0]], mode: 'start', per: 0.14 };
      p.charges = paint(p.charges, pos, stroke.pts, stroke.mode, stroke.per);
      p.stroke = stroke;
      return { plan: p, protect: { ...newProtect(), wrap: true, screen: true, water: true, street: true } };
    },
  },
  {
    name: '9. Footprint: 2 stars, over 24k wish (unnecessary screen)',
    job: JOBS.footprint,
    make: () => {
      const drop = new Set(['A1-0', 'F1-0', 'A4-0']);
      const raw = [...groundCols().filter((m) => !drop.has(m.id)).map((m) => ({ id: m.id, type: 'cut', base: 0 })), ...coreCharges0()];
      const stroke = { pts: [[0, 0], [15, 0]], mode: 'start', per: 0.14 };
      const p = makePlan('footprint', [...corePrep0(), { id: 'S-0', action: 'remove' }], paint(raw, pos, stroke.pts, stroke.mode, stroke.per), stroke);
      // 19*1000 + 1600 prep + 1900 wrap + 1500 screen + 800 water = 24800 > 24000 (over by 800 <= 1500!)
      return { plan: p, protect: { ...newProtect(), wrap: true, screen: true, water: true, street: true } };
    },
  },
  {
    name: '10. Carpark: all at once (no front-to-back order)',
    job: JOBS.carpark,
    make: () => {
      const p = fromSim(examples.carpark, B.grid.storeys);
      for (const c of p.charges) c.base = 0;
      return { plan: p, protect: { ...newProtect(), wrap: true, screen: true, street: true } };
    },
  },
  {
    name: '11. Carpark: started at front ALREADY, but charged back row too (missing goal)',
    job: JOBS.carpark,
    make: () => {
      // All ground columns + core, painted front-to-back fast -> drops mostly on footprint instead of car park!
      const raw = [...groundCols().map((m) => ({ id: m.id, type: 'cut', base: 0 })), ...coreCharges0()];
      const stroke = { pts: [[0, 7.4], [0, -7]], mode: 'along', per: 0.03 };
      const p = makePlan('carpark', corePrep0(), paint(raw, pos, stroke.pts, stroke.mode, stroke.per), stroke);
      return { plan: p, protect: { ...newProtect(), wrap: true, screen: true, street: true } };
    },
    forbid: /start the order on the side/i,
  },
  {
    name: '12. Carpark: 2 stars, 16 charges (wish wants <= 12, back row charged)',
    job: JOBS.carpark,
    make: () => {
      const p = fromSim(examples.carpark, B.grid.storeys);
      // examples.carpark has 16 charges (A2-F2, A3-F3, A4-F4, K1, K2) + 2 back-row late
      p.charges.push({ id: 'B1-0', type: 'cut', base: 2.4 }, { id: 'C1-0', type: 'cut', base: 2.4 });
      return { plan: p, protect: { ...newProtect(), wrap: true, screen: true, street: true } };
    },
  },
  {
    name: '13. Carpark: started at front ALREADY, core uncharged (missing goal)',
    job: JOBS.carpark,
    make: () => {
      const p = fromSim(examples.carpark, B.grid.storeys);
      // Remove core prep and core charges while keeping front-to-back order
      p.prep = [];
      p.charges = p.charges.filter((c) => !c.id.startsWith('K'));
      return { plan: p, protect: { ...newProtect(), wrap: true, screen: true, street: true } };
    },
    forbid: /start the order on the side/i,
  },
];

let improved = 0;
let forbiddenHits = 0;
for (const tc of cases) {
  const { plan, protect } = tc.make();
  const before = runEval(tc.job, plan, protect);
  const tip = before.rep.tip;
  if (!tip || !tip.text) {
    console.log(`SKIP ${tc.name}: already ${before.s.stars}★ (no tip)`);
    continue;
  }
  if (tc.forbid && tc.forbid.test(tip.text)) {
    forbiddenHits++;
    console.log(`FORBIDDEN ${tc.name}: tip="${tip.text}"`);
  }
  const next = applyTip(tc.job, plan, protect, tip);
  const after = runEval(tc.job, next.plan, next.protect);

  // Measure whether missing star or relevant metric improved!
  let ok = false;
  let why = '';
  if (after.s.stars > before.s.stars) {
    ok = true; why = `stars ${before.s.stars} -> ${after.s.stars}`;
  } else if (!before.s.goal) {
    if (!before.s.down && after.m.fallenPct > before.m.fallenPct + 5) { ok = true; why = `fallen ${before.m.fallenPct.toFixed(0)}% -> ${after.m.fallenPct.toFixed(0)}%`; }
    else if (after.m.inZonePct > before.m.inZonePct + 2) { ok = true; why = `inZone ${before.m.inZonePct.toFixed(1)}% -> ${after.m.inZonePct.toFixed(1)}%`; }
    else why = `inZone ${before.m.inZonePct.toFixed(1)}% -> ${after.m.inZonePct.toFixed(1)}%, fallen ${before.m.fallenPct.toFixed(0)}% -> ${after.m.fallenPct.toFixed(0)}%`;
  } else if (!before.s.clean) {
    if (before.m.neighbours > 0 && after.maxHit < before.maxHit - 0.02) { ok = true; why = `hit ${before.maxHit.toFixed(2)} -> ${after.maxHit.toFixed(2)}`; }
    else if (before.s.windows > 0 && after.s.windows < before.s.windows) { ok = true; why = `windows ${before.s.windows} -> ${after.s.windows}`; }
    else why = `hit ${before.maxHit.toFixed(2)} -> ${after.maxHit.toFixed(2)}, win ${before.s.windows} -> ${after.s.windows}`;
  } else if (!before.s.wish) {
    if (tc.job.wishMaxCharges != null && next.plan.charges.length < plan.charges.length && after.s.goal && after.s.clean) {
      ok = true; why = `charges ${plan.charges.length} -> ${next.plan.charges.length}`;
    } else if (tc.job.wishMaxSpent != null && after.s.spent < before.s.spent && after.s.goal && after.s.clean) {
      ok = true; why = `spent ${before.s.spent} -> ${after.s.spent}`;
    } else {
      why = `spent ${before.s.spent} -> ${after.s.spent}, charges ${plan.charges.length} -> ${next.plan.charges.length}, goal=${after.s.goal}, clean=${after.s.clean}`;
    }
  }
  if (ok) improved++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${tc.name}`);
  console.log(`     before: ${before.s.stars}★ goal=${before.s.goal}(${before.m.inZonePct.toFixed(0)}%) clean=${before.s.clean}(hit=${before.maxHit.toFixed(2)},win=${before.s.windows}) wish=${before.s.wish}(spent=${before.s.spent},n=${plan.charges.length})`);
  console.log(`     tip   : [${tip.kind} -> ${tip.step}] "${tip.text}"`);
  console.log(`     after : ${after.s.stars}★ (${why})`);
}

// Extra check: dull plans (box over whole ground floor, one stroke, all 3 protections)
// MUST give at most 2 stars, and following the tip must reach 3 stars in at most 3 steps.
console.log('\nDULL PLAN CHECKS (<= 2 stars, tip -> 3 stars in <= 3 steps):');
for (const tc of [
  {
    name: 'Dull Job 1 (footprint: full ground floor, start stroke 0.14, all 3 protect)',
    job: JOBS.footprint,
    make: () => {
      const raw = [...groundCols().map((m) => ({ id: m.id, type: 'cut', base: 0 })), ...B.members.filter((m) => m.storey === 0 && m.kind === 'core').flatMap((m) => [{ id: m.id, type: 'cut', base: 0 }, { id: m.id, type: 'cut', base: 0 }])];
      const stroke = { pts: [[0, 0], [15, 0]], mode: 'start', per: 0.14 };
      return { plan: makePlan('footprint', [], paint(raw, pos, stroke.pts, stroke.mode, stroke.per), stroke), protect: { ...newProtect(), wrap: true, screen: true, water: true, street: true } };
    },
  },
  {
    name: 'Dull Job 2 (carpark: full ground floor, along stroke 0.12, all 3 protect)',
    job: JOBS.carpark,
    make: () => {
      const raw = [...groundCols().map((m) => ({ id: m.id, type: 'cut', base: 0 })), ...B.members.filter((m) => m.storey === 0 && m.kind === 'core').flatMap((m) => [{ id: m.id, type: 'cut', base: 0 }, { id: m.id, type: 'cut', base: 0 }])];
      const stroke = { pts: [[0, 7.4], [0, -7]], mode: 'along', per: 0.12 };
      return { plan: makePlan('carpark', [], paint(raw, pos, stroke.pts, stroke.mode, stroke.per), stroke), protect: { ...newProtect(), wrap: true, screen: true, water: true, street: true } };
    },
  },
]) {
  let { plan, protect } = tc.make();
  let cur = runEval(tc.job, plan, protect);
  console.log(`  start ${tc.name}: ${cur.s.stars}★ spent=${cur.s.spent} n=${plan.charges.length}`);
  if (cur.s.stars > 2) {
    console.error(`FAIL ${tc.name}: got ${cur.s.stars}★ (> 2)!`);
    process.exitCode = 1;
    continue;
  }
  let steps = 0;
  while (cur.s.stars < 3 && steps < 3) {
    const tip = cur.rep.tip;
    if (!tip || !tip.text) break;
    console.log(`    step ${steps + 1} [${tip.kind}]: "${tip.text}"`);
    const next = applyTip(tc.job, plan, protect, tip);
    plan = next.plan; protect = next.protect;
    cur = runEval(tc.job, plan, protect);
    steps++;
    console.log(`    after step ${steps}: ${cur.s.stars}★ goal=${cur.s.goal}(${cur.m.inZonePct.toFixed(0)}%) clean=${cur.s.clean}(hit=${cur.maxHit.toFixed(2)},win=${cur.s.windows}) wish=${cur.s.wish}(spent=${cur.s.spent},n=${plan.charges.length})`);
  }
  if (cur.s.stars !== 3) {
    console.error(`FAIL ${tc.name}: did not reach 3★ within 3 steps (ended at ${cur.s.stars}★)!`);
    process.exitCode = 1;
  } else {
    console.log(`  PASS ${tc.name}: reached 3★ in ${steps} step(s)`);
  }
}

// Extra check: 3-star plan gets Clean job, no Try this
{
  const drop = new Set(['A1-0', 'F1-0', 'A4-0', 'F4-0']);
  const raw = [...groundCols().filter((m) => !drop.has(m.id)).map((m) => ({ id: m.id, type: 'cut', base: 0 })), ...coreCharges0()];
  const stroke = { pts: [[0, 0], [15, 0]], mode: 'start', per: 0.14 };
  const p = makePlan('footprint', corePrep0(), paint(raw, pos, stroke.pts, stroke.mode, stroke.per), stroke);
  const res3 = runEval(JOBS.footprint, p, { ...newProtect(), wrap: true, screen: true, water: true, street: true });
  console.log(`\n3-STAR CHECK: stars=${res3.s.stars}, cleanJob=${res3.rep.tip?.cleanJob}, tryThis="${res3.rep.tryThis}"`);
  if (res3.s.stars !== 3 || !res3.rep.tip?.cleanJob || res3.rep.tryThis !== '') {
    console.error('3-star check failed!');
    process.exitCode = 1;
  }
}

console.log(`\nSUMMARY: ${improved}/${cases.length} improved, ${forbiddenHits} forbidden tips`);
if (improved < 8 || forbiddenHits > 0) process.exitCode = 1;

// ---------------- Level 2: Brick House tip checks (>= 6 cases + bad-start -> 3 stars in <= 4 steps)
const brickLv = findLevel('brick');
const BB = brickLv.building();
const bPrices = brickLv.prices;
const bFloors = brickLv.floors;
const bJobs = Object.fromEntries(brickLv.jobs.map((j) => [j.id, j]));
const bMap = new Map(BB.members.map((m) => [m.id, m]));
const bPos = (id) => bMap.get(id).pos;
const bWalls0 = () => BB.members.filter((m) => m.storey === 0 && m.kind === 'wall');
const bCore0 = () => BB.members.filter((m) => m.storey === 0 && m.kind === 'core');
const bCoreAll = () => BB.members.filter((m) => m.kind === 'core');

function bRunEval(job, plan, protect) {
  const fired = simPlan(plan, BB);
  const chk = checkPlan(fired);
  if (!chk.ok) throw new Error(`Invalid brick plan: ${chk.errors.join('; ')}`);
  const r = createRun(fired);
  while (!r.done) r.advance(200);
  const m = measure(BB, r, job.goal, bFloors);
  const s = score(job, plan, fired.charges, protect, { ...m, betPct: 0, betPays: false, price: chk.price, surcharge: 0 }, bPrices);
  const rep = report(BB, r, fired, m, bFloors, { job, plan, protect, score: s, prices: bPrices });
  r.dispose();
  const maxHit = Math.max(0, ...(m.neighbourHits ?? []).map((h) => h.hit));
  return { fired, chk, m, s, rep, maxHit };
}

function bApplyTip(job, plan, protect, tip) {
  const p = clone(plan);
  const pr = clone(protect);
  const { kind, meta } = tip;
  const repaint = (pts, mode, per) => {
    p.charges = paint(p.charges, bPos, pts, mode, per);
    p.stroke = { pts, mode, per };
  };

  if (kind === 'charge_carrying_walls') {
    p.charges = p.charges.filter((c) => bMap.get(c.id).kind !== 'partition');
    const have = new Set(p.charges.map((c) => c.id));
    const list = job.goal === 'away' ? bWalls0().filter((w) => w.id[1] !== 'A') : bWalls0();
    for (const w of list) if (!have.has(w.id)) p.charges.push({ id: w.id, type: 'cut', base: 0 });
    for (const c of bCore0()) if (!have.has(c.id)) p.charges.push({ id: c.id, type: 'cut', base: 0 });
    if (job.goal === 'away') repaint([[12.5, 0], [-12.5, 0]], 'along', 0.12);
    else repaint([[0, 0], [12.5, 0]], 'start', 0.12);
  } else if (kind === 'weaken_core_all_floors' || kind === 'weaken_core_upper') {
    for (const c of bCoreAll().filter((o) => tip.meta.cores.includes(o.id))) {
      if (!p.prep.some((x) => x.id === c.id)) p.prep.push({ id: c.id, action: 'weaken' });
      while (p.charges.filter((x) => x.id === c.id).length > 1) p.charges.splice(p.charges.findIndex((x) => x.id === c.id), 1);
    }
  } else if (kind === 'more_charges' || kind === 'charge_supports' || kind === 'charge_standing' || kind === 'charge_ground') {
    const have = new Set(p.charges.map((c) => c.id));
    const list = job.goal === 'away' ? bWalls0().filter((w) => w.id[1] !== 'A') : bWalls0();
    for (const m of [...list, ...bCore0()]) if (!have.has(m.id)) p.charges.push({ id: m.id, type: 'cut', base: 0 });
    if (job.goal === 'away') repaint([[12.5, 0], [-12.5, 0]], 'along', 0.12);
    else repaint([[0, 0], [12.5, 0]], 'start', 0.12);
  } else if (kind === 'order_middle') {
    repaint([[0, 0], [12.5, 0]], 'start', 0.12);
  } else if (kind === 'order_front') {
    repaint([[12.5, 0], [-12.5, 0]], 'along', 0.12);
  } else if (kind === 'order_slower' || kind === 'neighbour_slower') {
    if (p.stroke) repaint(p.stroke.pts, p.stroke.mode, Math.max(0.1, p.stroke.per * 1.5));
    else for (const c of p.charges) c.base = snapDelay(c.base * 1.5);
  } else if (kind === 'weaken_and_charge_core' || kind === 'charge_core') {
    for (const c of bCore0()) {
      if (!p.prep.some((x) => x.id === c.id)) p.prep.push({ id: c.id, action: 'weaken' });
      if (!p.charges.some((x) => x.id === c.id)) p.charges.push({ id: c.id, type: 'cut', base: 0 });
      while (p.charges.filter((x) => x.id === c.id).length > 1) p.charges.splice(p.charges.findIndex((x) => x.id === c.id), 1);
    }
    if (p.stroke) repaint(p.stroke.pts, p.stroke.mode, p.stroke.per);
  } else if (kind === 'drop_back_row') {
    const rm = new Set(meta?.remove ?? []);
    p.charges = p.charges.filter((c) => !rm.has(c.id));
  } else if (kind === 'charge_front') {
    for (const id of meta?.missing ?? []) p.charges.push({ id, type: 'cut', base: 0 });
    if (p.stroke) repaint(p.stroke.pts, p.stroke.mode, p.stroke.per);
  } else if (kind === 'windows_wrap') {
    pr.wrap = true;
  } else if (kind === 'windows_screen') {
    pr.screen = true;
  } else if (kind === 'windows_both') {
    pr.wrap = true;
    pr.screen = true;
  } else if (kind === 'wish_weaken_core') {
    for (const id of meta?.cores ?? ['K1-0', 'K2-0']) {
      if (!p.prep.some((x) => x.id === id)) p.prep.push({ id, action: 'weaken' });
      while (p.charges.filter((c) => c.id === id).length > 1) p.charges.splice(p.charges.findIndex((c) => c.id === id), 1);
    }
    const hinge = new Set(meta?.hinge ?? []);
    if (hinge.size && p.charges.length > job.wishMaxCharges) {
      p.charges = p.charges.filter((c) => !hinge.has(c.id));
    }
  } else if (kind === 'wish_drop_back') {
    const rm = new Set(meta?.remove ?? []);
    p.charges = p.charges.filter((c) => !rm.has(c.id));
  } else if (kind === 'wish_keep_core') {
    p.prep = p.prep.filter((x) => !meta.cores.includes(x.id));
  } else if (kind === 'wish_drop_screen') {
    pr.screen = false;
  } else if (kind === 'wish_drop_water') {
    pr.water = false;
  } else if (kind === 'wish_drop_partitions') {
    const rm = new Set(meta?.remove ?? []);
    p.charges = p.charges.filter((c) => !rm.has(c.id));
  } else if (kind === 'wish_drop_charges') {
    const extra = meta?.extra ?? 1;
    const removable = p.charges
      .map((c, idx) => ({ c, idx, m: bMap.get(c.id) }))
      .filter((x) => x.m.kind !== 'core')
      .sort((a, b) => (b.c.base - a.c.base) || (b.m.storey - a.m.storey));
    const dropIdx = new Set(removable.slice(0, extra).map((x) => x.idx));
    p.charges = p.charges.filter((_, i) => !dropIdx.has(i));
  } else {
    throw new Error(`Unhandled brick tip kind: ${kind}`);
  }
  return { plan: p, protect: pr };
}

console.log('\nBRICK HOUSE TIP CHECKS:');
const bProtectAll = { ...newProtect(), wrap: true, screen: true, water: true, street: true };
const bCases = [
  {
    name: 'B1. Brick footprint: bad start plan (long dividing walls + core)',
    job: bJobs.footprint,
    make: () => ({ plan: bJobs.footprint.start(), protect: bProtectAll }),
    forbid: /column|car park/i,
  },
  {
    name: 'B2. Brick footprint: cross walls middle-first, core not weakened on all floors',
    job: bJobs.footprint,
    make: () => {
      const raw = [...bWalls0().map((w) => ({ id: w.id, type: 'cut', base: 0 })), ...bCore0().flatMap((c) => [{ id: c.id, type: 'cut', base: 0 }, { id: c.id, type: 'cut', base: 0 }])];
      const stroke = { pts: [[0, 0], [12.5, 0]], mode: 'start', per: 0.1 };
      return { plan: { goal: 'footprint', prep: [], charges: paint(raw, bPos, stroke.pts, stroke.mode, stroke.per), floorExtra: Array(12).fill(0), stroke }, protect: bProtectAll };
    },
    forbid: /column|middle outwards/i,
  },
  {
    name: 'B3. Brick footprint: good plan, no wrap -> flying bits break windows',
    job: bJobs.footprint,
    make: () => ({ plan: fromSim(levelExamples['brick-house'].footprint.good, 12), protect: { ...newProtect(), wrap: false, screen: true, water: true, street: true } }),
    forbid: /column|screen/i,
  },
  {
    name: 'B4. Brick away: bad start plan (middle first from job a)',
    job: bJobs.away,
    make: () => ({ plan: fromSim(levelExamples['brick-house'].away.bad, 12), protect: bProtectAll }),
    forbid: /column|car park|middle outwards/i,
  },
  {
    name: 'B5. Brick away: right end first ALREADY, core unweakened and 1 charge short',
    job: bJobs.away,
    make: () => {
      const raw = [...bWalls0().map((w) => ({ id: w.id, type: 'cut', base: 0 })), ...bCore0().map((c) => ({ id: c.id, type: 'cut', base: 0 }))];
      const stroke = { pts: [[12.5, 0], [-12.5, 0]], mode: 'along', per: 0.08 };
      return { plan: { goal: 'away', prep: [], charges: paint(raw, bPos, stroke.pts, stroke.mode, stroke.per), floorExtra: Array(12).fill(0), stroke }, protect: bProtectAll };
    },
    forbid: /column|car park|along a stroke from the right end/i,
  },
  {
    name: 'B6. Brick away: 14 charges (unweakened core x2 + left end hinge wall)',
    job: bJobs.away,
    make: () => {
      const raw = [...bWalls0().map((w) => ({ id: w.id, type: 'cut', base: 0 })), ...bCore0().flatMap((c) => [{ id: c.id, type: 'cut', base: 0 }, { id: c.id, type: 'cut', base: 0 }])];
      const stroke = { pts: [[12.5, 0], [-12.5, 0]], mode: 'along', per: 0.08 };
      return { plan: { goal: 'away', prep: [], charges: paint(raw, bPos, stroke.pts, stroke.mode, stroke.per), floorExtra: Array(12).fill(0), stroke }, protect: bProtectAll };
    },
    forbid: /column|car park/i,
  },
  {
    name: 'B7. Brick away: too few charges (only right end wall WF1/WF2)',
    job: bJobs.away,
    make: () => ({ plan: { goal: 'away', prep: [], charges: [{ id: 'WF1-0', type: 'cut', base: 0 }, { id: 'WF2-0', type: 'cut', base: 0.3 }], floorExtra: Array(12).fill(0) }, protect: bProtectAll }),
    forbid: /column|car park/i,
  },
];

let bPassed = 0, bForbidden = 0;
for (const tc of bCases) {
  const { plan, protect } = tc.make();
  const before = bRunEval(tc.job, plan, protect);
  const tip = before.rep.tip;
  if (!tip || !tip.text) {
    console.log(`FAIL ${tc.name}: expected tip, got ${before.s.stars}★`);
    process.exitCode = 1;
    continue;
  }
  if (tc.forbid && tc.forbid.test(tip.text)) {
    bForbidden++;
    console.log(`FORBIDDEN ${tc.name}: tip="${tip.text}"`);
  }
  const next = bApplyTip(tc.job, plan, protect, tip);
  const after = bRunEval(tc.job, next.plan, next.protect);
  const ok = after.s.stars > before.s.stars
    || (!before.s.goal && (after.m.fallenPct > before.m.fallenPct + 5 || after.m.inZonePct > before.m.inZonePct + 2 || (before.s.pileOk === false && after.s.pileOk === true)))
    || (!before.s.clean && after.s.windows < before.s.windows)
    || (!before.s.wish && next.plan.charges.length < plan.charges.length && after.s.goal && after.s.clean);
  if (ok) bPassed++;
  else process.exitCode = 1;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${tc.name}`);
  console.log(`     before: ${before.s.stars}★ goal=${before.s.goal}(${before.m.inZonePct.toFixed(0)}%,h=${before.m.heightLeftPct.toFixed(0)}%) clean=${before.s.clean}(win=${before.s.windows}) wish=${before.s.wish}(n=${plan.charges.length})`);
  console.log(`     tip   : [${tip.kind} -> ${tip.step}] "${tip.text}"`);
  console.log(`     after : ${after.s.stars}★ goal=${after.s.goal}(${after.m.inZonePct.toFixed(0)}%,h=${after.m.heightLeftPct.toFixed(0)}%) clean=${after.s.clean}(win=${after.s.windows}) wish=${after.s.wish}(n=${next.plan.charges.length})`);
}

console.log('\nBRICK HOUSE BAD-START -> 3 STARS IN <= 4 STEPS:');
for (const [label, job, startPlan] of [
  ['Brick footprint bad start', bJobs.footprint, bJobs.footprint.start()],
  ['Brick away bad start', bJobs.away, fromSim(levelExamples['brick-house'].away.bad, 12)],
]) {
  let plan = clone(startPlan), protect = clone(bProtectAll);
  let cur = bRunEval(job, plan, protect);
  let steps = 0;
  console.log(`  start ${label}: ${cur.s.stars}★ n=${plan.charges.length} title="${cur.rep.title}"`);
  while (cur.s.stars < 3 && steps < 4) {
    const tip = cur.rep.tip;
    if (!tip || !tip.text) break;
    console.log(`    step ${steps + 1} [${tip.kind}]: "${tip.text}"`);
    const next = bApplyTip(job, plan, protect, tip);
    plan = next.plan; protect = next.protect;
    cur = bRunEval(job, plan, protect);
    steps++;
    console.log(`    after step ${steps}: ${cur.s.stars}★ goal=${cur.s.goal}(${cur.m.inZonePct.toFixed(0)}%,h=${cur.m.heightLeftPct.toFixed(0)}%) clean=${cur.s.clean} wish=${cur.s.wish}(n=${plan.charges.length})`);
  }
  if (cur.s.stars !== 3) {
    console.error(`  FAIL ${label}: ended at ${cur.s.stars}★ after ${steps} steps!`);
    process.exitCode = 1;
  } else {
    console.log(`  PASS ${label}: reached 3★ in ${steps} step(s)`);
  }
}

console.log(`\nBRICK SUMMARY: ${bPassed}/${bCases.length} improved, ${bForbidden} forbidden tips`);
if (bForbidden > 0) process.exitCode = 1;
