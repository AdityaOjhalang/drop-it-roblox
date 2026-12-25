// Runs 40 plans (+ building, wave, previewPrep, explain, rubbleBox/fitPct/money cases)
// through the frozen JS source in roblox/tools/source/ and writes roblox/test/plans.luau.
// Usage: node roblox/tools/record.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { toLuau } from './gen-data.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const sourceDir = path.join(__dirname, 'source');
const tmpDir = path.join(__dirname, '.rec-tmp');

// Copy source files into a temporary directory with fixed relative imports so we never mutate source/.
function prepareTmp() {
  fs.rmSync(tmpDir, { recursive: true, force: true });
  fs.mkdirSync(path.join(tmpDir, 'sim', 'buildings'), { recursive: true });
  fs.mkdirSync(path.join(tmpDir, 'game'), { recursive: true });

  const copies = [
    ['contract.js', 'contract.js'],
    ['tune.js', 'sim/tune.js'],
    ['buildings/harbour-house.js', 'sim/buildings/harbour-house.js'],
    ['building.js', 'sim/building.js'],
    ['load.js', 'sim/load.js'],
    ['plan.js', 'sim/plan.js'],
    ['explain.js', 'sim/explain.js'],
    ['examples.js', 'sim/examples.js'],
    ['game/wave.js', 'game/wave.js'],
    ['rules.js', 'game/rules.js'],
  ];
  for (const [src, dst] of copies) {
    fs.copyFileSync(path.join(sourceDir, src), path.join(tmpDir, dst));
  }
  // Tiny index.js for levels.js
  fs.writeFileSync(
    path.join(tmpDir, 'sim', 'index.js'),
    `export { getBuilding, addBuilding } from './building.js';\nexport { examples } from './examples.js';\n`,
    'utf8'
  );
  fs.copyFileSync(path.join(sourceDir, 'game', 'levels.js'), path.join(tmpDir, 'game', 'levels.js'));
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Pure JS failure trace matching pro/src/sim/run.js up to release or settle (no physics).
function traceFailuresJS(plan, { getBuilding, prepared, checkPlan, LOAD, TICK_HZ }) {
  const check = checkPlan(plan);
  if (!check.ok) return null;
  const BUILDING = getBuilding(plan.building);
  const { members, grid } = BUILDING;
  const M = members.length;
  const S = grid.storeys;
  const NZ = grid.z.length;
  const NODES = grid.x.length * NZ;
  const DT = 1 / TICK_HZ;
  const LEAD = 30;
  const MAX_TICKS = (15 + Math.floor(grid.levels[S] / 8)) * TICK_HZ;
  const wide = [grid.x.at(-1) - grid.x[0], grid.z.at(-1) - grid.z[0]];
  const bay = [wide[0] / (grid.x.length - 1), wide[1] / (NZ - 1)];

  const load = prepared(plan);
  const charges = (plan.charges ?? [])
    .map((c) => ({ m: BUILDING.index.get(c.id), type: c.type, tick: LEAD + Math.round(c.delay * 10) * 6 }))
    .sort((a, b) => a.tick - b.tick || a.m - b.m || (a.type < b.type ? -1 : 1));
  const lastCharge = charges.length ? charges[charges.length - 1].tick : LEAD;

  let tick = 0;
  let released = S;
  let releaseTick = null;
  const events = [];
  const failed = [];
  const hurt = new Float64Array(M);
  const told = new Uint8Array(M);

  const smash = (m, how) => {
    if (load.gone[m]) return;
    load.gone[m] = 1;
    failed.push({ tick, member: members[m].id, how, storey: members[m].storey });
  };

  const fire = (c) => {
    const m = members[c.m];
    events.push({ tick, type: 'blast', member: m.id, storey: m.storey });
    if (load.gone[c.m]) {
      events.push({ tick, type: 'wasted', member: m.id, storey: m.storey });
      return;
    }
    hurt[c.m] += 1;
    const need = load.weak[c.m] < 1 ? 1 : m.charges;
    if (hurt[c.m] >= need) smash(c.m, 'blast');
    else {
      load.weak[c.m] *= 0.75;
      events.push({ tick, type: 'held', member: m.id, storey: m.storey });
    }
    if (c.type !== 'push') return;
    const x = m.pos[0], z = m.pos[2];
    members.forEach((o, k) => {
      const dx = (o.pos[0] - x) / bay[0], dz = (o.pos[2] - z) / bay[1], d = dx * dx + dz * dz;
      if (o.storey === m.storey && k !== c.m && d < 2.2) load.weak[k] *= 1 - LOAD.shake;
    });
  };

  const loads = () => {
    load.flow();
    for (let m = 0; m < M; m++) {
      const u = load.use[m];
      if (u > 0.7 && told[m] < 1) {
        told[m] = 1;
        events.push({ tick, type: 'creak', member: members[m].id, storey: members[m].storey, use: u });
      }
      if (u > 1 && told[m] < 2) {
        told[m] = 2;
        events.push({ tick, type: 'crack', member: members[m].id, storey: members[m].storey, use: u });
      }
    }
    for (const m of load.wear(DT)) {
      events.push({ tick, type: 'fail', member: members[m].id, storey: members[m].storey, use: load.use[m] });
      smash(m, 'fail');
    }
    for (let s = 0; s < released; s++) {
      for (let n = 0; n < NODES; n++) {
        if (load.loose[s * NODES + n]) {
          released = s;
          releaseTick = tick;
          events.push({ tick, type: 'release', member: null, storey: s });
          return;
        }
      }
    }
  };

  loads();
  const early = members.some((_, m) => load.use[m] > 1);
  for (let m = 0; m < M; m++) if (load.use[m] > 1) load.harm[m] = 1;

  let next = 0;
  let done = false;
  while (!done) {
    while (next < charges.length && charges[next].tick <= tick) fire(charges[next++]);
    loads();
    tick++;
    const over = members.some((_, m) => load.use[m] > 1);
    if (released < S) done = true;
    else if (next >= charges.length && !over && tick > lastCharge + 1) done = true;
    else if (tick >= MAX_TICKS) done = true;
  }

  return {
    early,
    released,
    releaseTick,
    ticks: tick,
    events,
    failed,
    useArray: Array.from(load.use),
  };
}

function buildPlans(ex, building) {
  const plans = [];
  const add = (label, category, plan, extra = {}) => {
    const floorExtra = extra.floorExtra ?? [0, 0, 0, 0, 0, 0];
    const protect = extra.protect ?? { wrap: false, screen: false, water: false };
    const jobId = extra.jobId ?? (plan.goal === 'carpark' ? 'carpark' : 'footprint');
    const facts = extra.facts ?? {
      inZonePct: plan.charges.length >= 12 ? 93.4 : 2.1,
      fallenPct: plan.charges.length >= 12 ? 98.5 : 0,
      top: 6.4,
      neighbours: 0,
      betPct: 25,
      betPays: true,
      surcharge: 0,
    };
    plans.push({ label, category, plan, floorExtra, protect, jobId, facts });
  };

  // 1. none
  add('none-empty', 'none', { goal: 'footprint', prep: [], charges: [] }, {
    facts: { inZonePct: 0, fallenPct: 0, top: 19.2, neighbours: 0, betPct: 10, betPays: false, surcharge: 0 },
  });

  // 2. good (8)
  add('good-foldWell', 'good', ex.examples.foldWell, {
    protect: { wrap: true, screen: true, water: true },
    facts: { inZonePct: 96.5, fallenPct: 99.1, top: 5.0, neighbours: 0, betPct: 50, betPays: true, surcharge: 0 },
  });
  add('good-carpark', 'good', ex.examples.carpark, {
    protect: { wrap: false, screen: true, water: false },
    facts: { inZonePct: 94.2, fallenPct: 98.8, top: 9.8, neighbours: 0, betPct: 30, betPays: true, surcharge: 0 },
  });
  add('good-fold-up3', 'good', ex.fold({ up: 3, step: 0.4, lag: 0.2 }), {
    floorExtra: [0, 0, 0, 0.2, 0, 0],
    protect: { wrap: true, screen: false, water: true },
    facts: { inZonePct: 91.0, fallenPct: 97.0, top: 6.2, neighbours: 0, betPct: 0, betPays: false, surcharge: 5000 },
  });
  add('good-fold-up1', 'good', ex.fold({ up: 1, step: 0.6, out: 0.2 }), {
    protect: { wrap: true, screen: true, water: false },
    facts: { inZonePct: 88.5, fallenPct: 95.0, top: 7.0, neighbours: 0, betPct: 20, betPays: true, surcharge: 0 },
  });
  add('good-lay-fast', 'good', ex.lay({ step: 0.5 }), {
    facts: { inZonePct: 90.0, fallenPct: 99.0, top: 9.6, neighbours: 0, betPct: 15, betPays: true, surcharge: 0 },
  });
  add('good-lay-slow', 'good', ex.lay({ step: 1.0 }), {
    protect: { wrap: false, screen: false, water: true },
    facts: { inZonePct: 95.4, fallenPct: 99.4, top: 10.1, neighbours: 0, betPct: 40, betPays: true, surcharge: 0 },
  });
  add('good-wedge', 'good', ex.wedge(), {
    protect: { wrap: true, screen: true, water: true },
    facts: { inZonePct: 82.0, fallenPct: 96.2, top: 10.5, neighbours: 0, betPct: 10, betPays: true, surcharge: 0 },
  });
  add('good-wedge-fast', 'good', ex.wedge({ step: 0.4 }), {
    facts: { inZonePct: 79.3, fallenPct: 97.1, top: 11.0, neighbours: 1, betPct: 10, betPays: true, surcharge: 0 },
  });

  // 3. bad (7)
  add('bad-allAtOnce', 'bad', ex.examples.allAtOnce, {
    facts: { inZonePct: 83.2, fallenPct: 98.0, top: 4.8, neighbours: 1, betPct: 50, betPays: true, surcharge: 0 },
  });
  add('bad-middleFirst', 'bad', ex.examples.middleFirst, {
    facts: { inZonePct: 96.0, fallenPct: 98.5, top: 9.5, neighbours: 0, betPct: 20, betPays: true, surcharge: 0 },
  });
  add('bad-rough-03', 'bad', ex.rough({ step: 0.3 }), {
    facts: { inZonePct: 92.1, fallenPct: 94.0, top: 9.9, neighbours: 1, betPct: 0, betPays: false, surcharge: 0 },
  });
  add('bad-lay-back', 'bad', ex.lay({ back: true }), {
    facts: { inZonePct: 54.0, fallenPct: 97.0, top: 13.0, neighbours: 1, betPct: 25, betPays: true, surcharge: 0 },
  });
  add('bad-few-default', 'bad', ex.few(), {
    facts: { inZonePct: 0.5, fallenPct: 0.0, top: 19.2, neighbours: 0, betPct: 10, betPays: false, surcharge: 0 },
  });
  add('bad-few-corner', 'bad', ex.few(['A1', 'B1']), {
    facts: { inZonePct: 0, fallenPct: 0, top: 19.2, neighbours: 0, betPct: 0, betPays: false, surcharge: 0 },
  });
  const allPush = {
    goal: 'footprint',
    prep: [],
    charges: ex.examples.middleFirst.charges.map((c, i) => ({ ...c, type: i % 3 === 0 ? 'push' : 'cut' })),
  };
  add('bad-push-mix', 'bad', allPush, {
    protect: { wrap: false, screen: false, water: false },
    facts: { inZonePct: 86.0, fallenPct: 99.0, top: 6.5, neighbours: 0, betPct: 30, betPays: true, surcharge: 0 },
  });

  // 4. tooMuchPrep (6)
  const cols0 = building.members.filter((m) => m.storey === 0 && m.kind === 'column');
  const allWeak0 = cols0.map((m) => ({ id: m.id, action: 'weaken' }));
  add('prep-overloaded-all-cols', 'tooMuchPrep', {
    goal: 'footprint',
    prep: [{ id: 'P1-0', action: 'remove' }, { id: 'S-0', action: 'remove' }, ...allWeak0],
    charges: [],
  }, {
    facts: { inZonePct: 70, fallenPct: 80, top: 8, neighbours: 0, betPct: 0, betPays: false, surcharge: 0 },
  });
  add('prep-overloaded-wall-cols', 'tooMuchPrep', {
    goal: 'footprint',
    prep: [{ id: 'WA-0', action: 'remove' }, ...allWeak0.slice(0, 14)],
    charges: [{ id: 'B2-0', type: 'cut', delay: 0.5 }],
  }, {
    facts: { inZonePct: 50, fallenPct: 75, top: 10, neighbours: 1, betPct: 0, betPays: false, surcharge: 0 },
  });
  add('prep-heavy-walls-cores', 'tooMuchPrep', {
    goal: 'footprint',
    prep: [
      { id: 'WA-0', action: 'remove' }, { id: 'WA-1', action: 'remove' }, { id: 'WA-2', action: 'remove' },
      ...ex.corePrep(0), ...ex.corePrep(1), ...ex.corePrep(2),
    ],
    charges: [{ id: 'A1-0', type: 'cut', delay: 0 }, { id: 'A4-0', type: 'cut', delay: 0.2 }],
  });
  add('prep-partitions-only', 'tooMuchPrep', {
    goal: 'footprint',
    prep: [0, 1, 2, 3, 4, 5].map((s) => ({ id: `P1-${s}`, action: 'remove' })),
    charges: [],
  });
  add('prep-weak-core-only', 'tooMuchPrep', {
    goal: 'footprint',
    prep: ex.corePrep(0),
    charges: [{ id: 'K1-0', type: 'cut', delay: 0.2 }, { id: 'K2-0', type: 'cut', delay: 0.4 }],
  });
  add('prep-overloaded-push', 'tooMuchPrep', {
    goal: 'footprint',
    prep: [
      { id: 'WA-0', action: 'remove' }, { id: 'S-0', action: 'remove' },
      { id: 'K1-0', action: 'weaken' }, { id: 'K2-0', action: 'weaken' },
      ...allWeak0.slice(0, 16),
    ],
    charges: [{ id: 'C2-0', type: 'push', delay: 0.3 }],
  });

  // 5. noCore (5)
  add('nocore-default', 'noCore', ex.noCore(), {
    facts: { inZonePct: 42.0, fallenPct: 43.0, top: 19.2, neighbours: 0, betPct: 20, betPays: true, surcharge: 0 },
  });
  add('nocore-fast', 'noCore', ex.noCore({ step: 0.2 }), {
    facts: { inZonePct: 41.0, fallenPct: 44.0, top: 19.2, neighbours: 0, betPct: 10, betPays: false, surcharge: 0 },
  });
  add('nocore-slow', 'noCore', ex.noCore({ step: 0.6 }), {
    facts: { inZonePct: 43.5, fallenPct: 42.5, top: 19.2, neighbours: 0, betPct: 0, betPays: false, surcharge: 0 },
  });
  add('nocore-held-single', 'noCore', {
    goal: 'footprint',
    prep: [],
    charges: [{ id: 'K1-0', type: 'cut', delay: 0.1 }, { id: 'C2-0', type: 'cut', delay: 0.4 }],
  }, {
    facts: { inZonePct: 0, fallenPct: 0, top: 19.2, neighbours: 0, betPct: 0, betPays: false, surcharge: 0 },
  });
  add('nocore-double-core', 'noCore', {
    goal: 'footprint',
    prep: [],
    charges: [
      { id: 'K1-0', type: 'cut', delay: 0.0 },
      { id: 'K1-0', type: 'cut', delay: 0.3 },
      { id: 'K2-0', type: 'push', delay: 0.1 },
      { id: 'K2-0', type: 'cut', delay: 0.5 },
    ],
  }, {
    facts: { inZonePct: 10, fallenPct: 20, top: 19.2, neighbours: 0, betPct: 0, betPays: false, surcharge: 0 },
  });

  // 6. invalid (4)
  add('invalid-unknown-part', 'invalid', {
    goal: 'footprint',
    prep: [{ id: 'ZZ-9', action: 'weaken' }],
    charges: [{ id: 'NOPE', type: 'cut', delay: 0.2 }],
  });
  add('invalid-double-prep', 'invalid', {
    goal: 'footprint',
    prep: [{ id: 'B2-0', action: 'weaken' }, { id: 'B2-0', action: 'weaken' }, { id: 'B2-0', action: 'remove' }],
    charges: [{ id: 'B2-0', type: 'cut', delay: 0.1 }],
  });
  add('invalid-too-many-bad-delay', 'invalid', {
    goal: 'footprint',
    prep: [],
    charges: [
      { id: 'B2-0', type: 'cut', delay: 0.15 },
      { id: 'B2-0', type: 'cut', delay: 6.1 },
      { id: 'C3-0', type: 'cut', delay: -0.1 },
      { id: 'K1-0', type: 'cut', delay: 0.1 },
      { id: 'K1-0', type: 'cut', delay: 0.2 },
      { id: 'K1-0', type: 'cut', delay: 0.3 },
    ],
  });
  add('invalid-removed-charge-goal', 'invalid', {
    goal: 'sky',
    prep: [{ id: 'WA-0', action: 'remove' }],
    charges: [
      { id: 'WA-0', type: 'cut', delay: 0.1 },
      { id: 'P1-0', type: 'cut', delay: 0.2 },
      { id: 'B2-0', type: 'boom', delay: 0.3 },
    ],
  });

  // 7. random (9) — seeded deterministic PRNG
  const rand = mulberry32(0x5eed1234);
  const chargeables = (s) => building.members.filter((m) => m.storey === s && m.charges > 0);
  const prepables = (s) => building.members.filter((m) => m.storey === s && m.prep.length > 0);
  for (let r = 0; r < 9; r++) {
    const goal = rand() < 0.5 ? 'footprint' : 'carpark';
    const prep = [];
    const seenPrep = new Set();
    const removed = new Set();
    const pPool = [...prepables(0), ...prepables(1)];
    const pCount = Math.floor(rand() * 10);
    for (let k = 0; k < pCount; k++) {
      const m = pPool[Math.floor(rand() * pPool.length)];
      if (seenPrep.has(m.id)) continue;
      seenPrep.add(m.id);
      const action = m.prep[Math.floor(rand() * m.prep.length)];
      prep.push({ id: m.id, action });
      if (action === 'remove') removed.add(m.id);
    }
    const charges = [];
    const used = {};
    const cPool = [...chargeables(0), ...chargeables(1), ...chargeables(2)];
    const cCount = 2 + Math.floor(rand() * 26);
    for (let k = 0; k < cCount; k++) {
      const m = cPool[Math.floor(rand() * cPool.length)];
      if (removed.has(m.id)) continue;
      used[m.id] = used[m.id] ?? 0;
      if (used[m.id] >= m.charges) continue;
      used[m.id]++;
      const delay = Math.floor(rand() * 25) / 10;
      const type = rand() < 0.25 ? 'push' : 'cut';
      charges.push({ id: m.id, type, delay });
    }
    const floorExtra = [0, 1, 2, 3, 4, 5].map(() => Math.floor(rand() * 5) / 10);
    const protect = { wrap: rand() < 0.5, screen: rand() < 0.5, water: rand() < 0.5 };
    const facts = {
      inZonePct: Math.round(rand() * 1000) / 10,
      fallenPct: Math.round(rand() * 1000) / 10,
      top: Math.round((4 + rand() * 16) * 10) / 10,
      neighbours: rand() < 0.2 ? 1 : 0,
      betPct: Math.floor(rand() * 5) * 10,
      betPays: rand() < 0.6,
      surcharge: rand() < 0.3 ? 5000 : 0,
    };
    add(`random-${r + 1}`, 'random', { goal, prep, charges }, { floorExtra, protect, facts });
  }

  return plans;
}

function makePose(building, modifier) {
  const B = building.bodies.length;
  const pose = new Array(B * 7).fill(0);
  building.bodies.forEach((b, i) => {
    const p = i * 7;
    pose[p] = b.pos[0];
    pose[p + 1] = b.pos[1];
    pose[p + 2] = b.pos[2];
    pose[p + 6] = 1;
    if (modifier) modifier(b, i, pose, p);
  });
  return pose;
}

function buildExplainCases(ex, building, { checkPlan, prepared, explain }) {
  const cases = [];
  const B = building.bodies.length;
  const stride = B * 7;
  const totalMass = building.bodies.reduce((s, b) => s + b.mass, 0);

  const pack = (label, opts) => {
    const plan = opts.plan;
    const check = checkPlan(plan);
    const load = prepared(plan);
    if (opts.setupLoad) opts.setupLoad(load, building);
    load.flow();
    const absent = opts.absent ?? new Array(B).fill(0);
    const smashed = opts.smashed ?? new Array(B).fill(0);
    const knocks = opts.knocks ?? [0, 0, 0];
    const hits = opts.hits ?? building.neighbours.map((n) => ({ ...n, hit: 0, tick: 0, first: 0 }));
    const log = opts.log ?? [];
    const tick = opts.tick ?? 60;
    const poses = opts.poses;
    const early = opts.early ?? false;
    const LEAD = 30;
    const mass = building.bodies.reduce((s, b, i) => s + (absent[i] ? 0 : b.mass), 0);

    const result = explain({ plan, check, BUILDING: building, load, log, poses, tick, stride, absent, smashed, knocks, mass, hits, early, LEAD });

    // Convert 0-based JS indices in log/hits to 1-based for Luau table
    const logLuau = log.map((e) => {
      const o = { ...e };
      if (o.member !== undefined) o.member = o.member + 1;
      if (o.joint) o.joint = { a: o.joint.a + 1, b: o.joint.b + 1, node: o.joint.node };
      return o;
    });
    const hitsLuau = hits.map((h) => ({ ...h, first: h.first + 1 }));

    cases.push({
      label,
      input: {
        plan,
        loadGone: Array.from(load.gone),
        loadWeak: Array.from(load.weak),
        log: logLuau,
        poses,
        tick,
        stride,
        absent,
        smashed,
        knocks,
        mass,
        hits: hitsLuau,
        early,
        LEAD,
      },
      expected: result,
    });
  };

  // Case 1: stands, nothing fired
  {
    const pose0 = makePose(building);
    pack('stands-nothing', {
      plan: { goal: 'footprint', prep: [], charges: [] },
      poses: pose0,
      tick: 0,
    });
  }

  // Case 2: stands, some fired (neighbours took load)
  {
    const pose0 = makePose(building);
    const m1 = building.index.get('B4-0');
    const m2 = building.index.get('C4-0');
    const smashed = new Array(B).fill(0);
    smashed[building.members[m1].body] = 1;
    smashed[building.members[m2].body] = 1;
    pack('stands-few', {
      plan: ex.few(['B4', 'C4']),
      setupLoad: (l) => { l.gone[m1] = 1; l.gone[m2] = 1; },
      smashed,
      log: [
        { type: 'blast', tick: 30, member: m1 },
        { type: 'blast', tick: 48, member: m2 },
      ],
      poses: pose0,
      tick: 0,
    });
  }

  // Case 3: folded, 3 stars (with hinge, wasted charges)
  {
    const tick = 2;
    const p0 = makePose(building);
    const p1 = makePose(building, (b, _i, pose, p) => {
      if (b.kind === 'slab' && b.storey === 5 && Math.abs(b.pos[0]) < 10) pose[p + 1] -= 1.5;
    });
    const p2 = makePose(building, (b, _i, pose, p) => {
      pose[p + 1] = 1.2;
      pose[p + 3] = 0.05; pose[p + 6] = Math.sqrt(1 - 0.05 * 0.05);
    });
    const smashed = building.members.filter((m) => m.storey === 0 && m.kind !== 'partition' && m.kind !== 'stair').reduce((a, m) => { a[m.body] = 1; return a; }, new Array(B).fill(0));
    const groundCols = building.members.filter((m) => m.storey === 0 && m.kind === 'column');
    const mIdx = (m) => building.index.get(m.id);
    const log = [
      { type: 'release', tick: 30, storey: 0 },
      { type: 'blast', tick: 30, member: mIdx(groundCols[0]) },
      { type: 'blast', tick: 35, member: mIdx(groundCols[1]) },
      { type: 'blast', tick: 40, member: mIdx(groundCols[2]) },
      { type: 'blast', tick: 55, member: mIdx(groundCols[3]) },
      { type: 'over', tick: 30, member: mIdx(groundCols[4]), use: 1.45 },
      { type: 'hinge', tick: 36, joint: { a: 0, b: 1, node: 5 } },
      { type: 'wasted', tick: 42, member: mIdx(groundCols[0]) },
      { type: 'wasted', tick: 43, member: mIdx(groundCols[1]) },
      { type: 'wasted', tick: 44, member: mIdx(groundCols[2]) },
    ];
    pack('folded-good', {
      plan: ex.examples.foldWell,
      setupLoad: (l) => { for (const m of groundCols) l.gone[mIdx(m)] = 1; },
      smashed,
      log,
      poses: [...p0, ...p1, ...p2],
      tick,
      knocks: new Array(20).fill(totalMass * 9.81 * 0.02),
    });
  }

  // Case 4: dropped with burst & blastShock > 20 & neighbour hit
  {
    const tick = 1;
    const p0 = makePose(building);
    const p1 = makePose(building, (_b, _i, pose, p) => {
      pose[p + 1] = 2.0;
    });
    const cols0 = building.members.filter((m) => m.storey === 0 && m.kind === 'column');
    const mIdx = (m) => building.index.get(m.id);
    const log = [
      { type: 'release', tick: 30, storey: 0 },
      { type: 'burst', tick: 40, storey: 0, share: 0.92 },
      ...cols0.slice(0, 18).map((m) => ({ type: 'boom', tick: 30, member: mIdx(m) })),
      ...cols0.slice(0, 8).map((m, k) => ({ type: 'blast', tick: 30 + k, member: mIdx(m) })),
      ...cols0.slice(0, 6).map((m) => ({ type: 'crushed', tick: 50, member: mIdx(m) })),
    ];
    const slabEnd = building.bodies.findIndex((b) => b.kind === 'slab' && b.storey === 0 && b.pos[0] < -10);
    const hits = building.neighbours.map((n, k) =>
      k === 0 ? { ...n, hit: 0.22, tick: 60, first: slabEnd } : { ...n, hit: 0, tick: 0, first: 0 }
    );
    pack('dropped-burst', {
      plan: ex.examples.allAtOnce,
      setupLoad: (l) => { for (const m of cols0.slice(0, 8)) l.gone[mIdx(m)] = 1; },
      log,
      poses: [...p0, ...p1],
      tick,
      hits,
      knocks: new Array(20).fill(totalMass * 9.81 * 0.08),
    });
  }

  // Case 5: laid into carpark, neighbour scratch
  {
    const tick = 1;
    const p0 = makePose(building);
    const p1 = makePose(building, (_b, _i, pose, p) => {
      pose[p + 1] = 2.5;
      pose[p + 2] += 10.0;
    });
    const cols0 = building.members.filter((m) => m.storey === 0 && m.kind === 'column');
    const mIdx = (m) => building.index.get(m.id);
    const log = [
      { type: 'release', tick: 30, storey: 0 },
      { type: 'blast', tick: 30, member: mIdx(cols0[0]) },
      { type: 'blast', tick: 40, member: mIdx(cols0[1]) },
      { type: 'blast', tick: 55, member: mIdx(cols0[2]) },
      { type: 'blast', tick: 90, member: mIdx(cols0[3]) },
    ];
    pack('laid-carpark', {
      plan: ex.examples.carpark,
      setupLoad: (l) => { for (const m of cols0.slice(0, 4)) l.gone[mIdx(m)] = 1; },
      log,
      poses: [...p0, ...p1],
      tick,
      knocks: new Array(20).fill(totalMass * 9.81 * 0.01),
    });
  }

  // Case 6: turned around standing core, early prep, held core
  {
    const tick = 1;
    const p0 = makePose(building);
    const p1 = makePose(building, (b, _i, pose, p) => {
      if (b.kind !== 'core') {
        pose[p + 1] = 2.0;
      }
    });
    const k1 = building.index.get('K1-0');
    const c1 = building.index.get('B2-0');
    pack('turned-early-held', {
      plan: { goal: 'footprint', prep: [], charges: [{ id: 'K1-0', type: 'cut', delay: 0 }] },
      setupLoad: (l) => { l.gone[c1] = 1; },
      early: true,
      log: [
        { type: 'over', tick: 0, member: c1, use: 1.32 },
        { type: 'release', tick: 0, storey: 0 },
        { type: 'held', tick: 30, member: k1 },
      ],
      poses: [...p0, ...p1],
      tick,
    });
  }

  return cases;
}

async function main() {
  prepareTmp();
  try {
    const q = `?t=${Date.now()}`;
    const contract = await import(pathToFileURL(path.join(tmpDir, 'contract.js')).href + q);
    const tune = await import(pathToFileURL(path.join(tmpDir, 'sim', 'tune.js')).href + q);
    const buildingMod = await import(pathToFileURL(path.join(tmpDir, 'sim', 'building.js')).href + q);
    const planMod = await import(pathToFileURL(path.join(tmpDir, 'sim', 'plan.js')).href + q);
    const explainMod = await import(pathToFileURL(path.join(tmpDir, 'sim', 'explain.js')).href + q);
    const examplesMod = await import(pathToFileURL(path.join(tmpDir, 'sim', 'examples.js')).href + q);
    const waveMod = await import(pathToFileURL(path.join(tmpDir, 'game', 'wave.js')).href + q);
    const rulesMod = await import(pathToFileURL(path.join(tmpDir, 'game', 'rules.js')).href + q);
    const levelsMod = await import(pathToFileURL(path.join(tmpDir, 'game', 'levels.js')).href + q);

    const building = buildingMod.getBuilding('harbour-house');
    const level = levelsMod.findLevel('harbour');
    const jobsById = Object.fromEntries(level.jobs.map((j) => [j.id, j]));

    const planSpecs = buildPlans(examplesMod, building);
    if (planSpecs.length !== 40) throw new Error(`Expected 40 plans, got ${planSpecs.length}`);

    const recordedPlans = planSpecs.map((spec) => {
      const check = planMod.checkPlan(spec.plan);
      const live = planMod.liveUse(spec.plan);
      const gamePlan = levelsMod.fromSim(spec.plan, building.grid.storeys);
      gamePlan.floorExtra = spec.floorExtra;
      const fired = rulesMod.simPlan(gamePlan, building).charges;
      const job = jobsById[spec.jobId];
      const sc = rulesMod.score(
        job,
        gamePlan,
        fired,
        spec.protect,
        { ...spec.facts, price: check.price },
        level.prices
      );
      const fail = traceFailuresJS(spec.plan, {
        getBuilding: buildingMod.getBuilding,
        prepared: planMod.prepared,
        checkPlan: planMod.checkPlan,
        LOAD: tune.LOAD,
        TICK_HZ: contract.TICK_HZ,
      });

      return {
        label: spec.label,
        category: spec.category,
        plan: spec.plan,
        floorExtra: spec.floorExtra,
        protect: spec.protect,
        jobId: spec.jobId,
        facts: spec.facts,
        expectedCheck: {
          ok: check.ok,
          errors: check.errors,
          price: check.price,
          warning: check.warning,
          warningText: check.warningText,
          useArray: building.members.map((m) => check.use[m.id]),
          tight: check.tight,
        },
        expectedLive: {
          movedArray: building.members.map((m) => live.moved[m.id]),
          loose: live.loose,
        },
        expectedScore: {
          goal: sc.goal,
          clean: sc.clean,
          wish: sc.wish,
          down: sc.down,
          windows: sc.windows,
          spent: sc.spent,
          betPaid: sc.betPaid,
          stars: sc.stars,
          pay: sc.pay,
          lines: sc.lines.map(([label, amount]) => ({ label, amount })),
        },
        expectedFailures: fail,
      };
    });

    // Building summary parity check
    const buildingCheck = {
      memberCount: building.members.length,
      bodyCount: building.bodies.length,
      roomCount: building.rooms.length,
      totalMass: building.bodies.reduce((s, b) => s + b.mass, 0),
      holdsCount: building.bodies.filter((b) => b.holds).length,
      sampleMembers: [0, 10, 20, 50, 100, building.members.length - 1].map((i) => {
        const m = building.members[i];
        return { idx: i + 1, id: m.id, kind: m.kind, name: m.name, storey: m.storey, strength: m.strength, pos: m.pos, body: m.body + 1 };
      }),
      sampleBodies: [0, 25, 60, 150, building.bodies.length - 1].map((i) => {
        const b = building.bodies[i];
        return { idx: i + 1, id: b.id, kind: b.kind, mass: b.mass, holds: b.holds, mate: b.mate !== undefined ? b.mate + 1 : null, pos: b.pos, size: b.size };
      }),
    };

    // Wave / paint cases
    const posOf = (id) => building.members[building.index.get(id)].pos;
    const sampleCharges = [
      { id: 'A1-0', type: 'cut', base: 0 },
      { id: 'C2-0', type: 'cut', base: 0 },
      { id: 'F4-0', type: 'push', base: 0 },
      { id: 'K1-0', type: 'cut', base: 0 },
    ];
    const waveCases = [
      {
        label: 'start-mode',
        charges: sampleCharges,
        stroke: [[0, 0], [10, 5]],
        mode: 'start',
        perMetre: 0.1,
        expected: waveMod.paint(sampleCharges, posOf, [[0, 0], [10, 5]], 'start', 0.1),
      },
      {
        label: 'along-mode',
        charges: sampleCharges,
        stroke: [[-15, -6], [0, 0], [15, 6]],
        mode: 'along',
        perMetre: 0.15,
        expected: waveMod.paint(sampleCharges, posOf, [[-15, -6], [0, 0], [15, 6]], 'along', 0.15),
      },
      {
        label: 'empty',
        charges: [],
        stroke: [[0, 0]],
        mode: 'start',
        perMetre: 0.1,
        expected: [],
      },
    ];

    // previewPrep cases
    const previewCases = [
      {
        label: 'weaken-B2',
        plan: { goal: 'footprint', prep: [], charges: [] },
        step: { id: 'B2-0', action: 'weaken' },
      },
      {
        label: 'remove-stair-after-core',
        plan: { goal: 'footprint', prep: [{ id: 'K1-0', action: 'weaken' }, { id: 'K2-0', action: 'weaken' }], charges: [] },
        step: { id: 'S-0', action: 'remove' },
      },
    ].map((c) => {
      const r = planMod.previewPrep(c.plan, c.step);
      return {
        ...c,
        expected: {
          warning: r.warning,
          warningText: r.warningText,
          tight: r.tight,
          useArray: building.members.map((m) => r.use[m.id]),
          movedArray: building.members.map((m) => r.moved[m.id]),
        },
      };
    });

    // explain cases
    const explainCases = buildExplainCases(examplesMod, building, {
      checkPlan: planMod.checkPlan,
      prepared: planMod.prepared,
      explain: explainMod.explain,
    });

    // rubbleBox + fitPct + money cases
    const rubblePose1 = makePose(building, (b, i, pose, p) => {
      if (i % 7 === 0) {
        pose[p + 1] = -50;
      } else {
        pose[p] += 1.5;
        pose[p + 2] += 3.0;
        const a = 0.25;
        pose[p + 3] = Math.sin(a);
        pose[p + 6] = Math.cos(a);
      }
    });
    const box1 = rulesMod.rubbleBox(building, rubblePose1);
    const box2 = rulesMod.rubbleBox(building, makePose(building));
    const rubbleCases = {
      box1,
      box2,
      fit: rulesMod.fitPct(box1, box2),
      money: [0, 1234, -5678, 40000, -1250000].map((v) => ({ input: v, expected: rulesMod.money(v) })),
    };

    const payload = {
      buildingCheck,
      plans: recordedPlans,
      waveCases,
      previewCases,
      explainCases,
      rubbleCases,
    };

    const outPath = path.join(root, 'test', 'plans.luau');
    const body = `--!nocheck
-- Generated by roblox/tools/record.mjs from roblox/tools/source/. Do not edit by hand.

return ${toLuau(payload)}
`;
    fs.writeFileSync(outPath, body, 'utf8');
    console.log(`wrote ${path.relative(root, outPath)} (${recordedPlans.length} plans, ${explainCases.length} explain cases, ${(body.length / 1024).toFixed(1)} KB)`);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

await main();
