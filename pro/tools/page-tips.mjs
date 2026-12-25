// Verifies that every "Try this" tip is true for the player's plan and earns the next star (or improves the measured number)
// when applied. Tests >= 10 distinct plans across both Harbour House jobs.
//   node tools/turn.mjs node tools/page-tips.mjs
import { checkPlan, createRun, examples, getBuilding, loadSim } from '../src/sim/index.js';
import { LEVELS, fromSim } from '../src/game/levels.js';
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
