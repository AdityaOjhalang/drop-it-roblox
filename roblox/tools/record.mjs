// Runs 80 plans (40 Harbour House, 20 Brick House, 20 Pencil Office)
// (+ building, wave, previewPrep, explain, activeNeighbours, windowCauses, rubbleBox/fitPct/money cases)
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
    ['buildings/brick-house.js', 'sim/buildings/brick-house.js'],
    ['buildings/pencil-office.js', 'sim/buildings/pencil-office.js'],
    ['building.js', 'sim/building.js'],
    ['load.js', 'sim/load.js'],
    ['plan.js', 'sim/plan.js'],
    ['explain.js', 'sim/explain.js'],
    ['examples.js', 'sim/examples.js'],
    ['examples-brick.js', 'sim/examples-brick.js'],
    ['examples-pencil.js', 'sim/examples-pencil.js'],
    ['game/wave.js', 'game/wave.js'],
    ['rules.js', 'game/rules.js'],
  ];
  for (const [src, dst] of copies) {
    fs.copyFileSync(path.join(sourceDir, src), path.join(tmpDir, dst));
  }
  // Tiny index.js for levels.js
  fs.writeFileSync(
    path.join(tmpDir, 'sim', 'index.js'),
    `import { brickExamples, brickPlans } from './examples-brick.js';\nimport { pencilExamples, pencilPlans } from './examples-pencil.js';\nexport { getBuilding, addBuilding } from './building.js';\nexport { examples } from './examples.js';\nexport const levelExamples = { 'brick-house': brickExamples, 'pencil-office': pencilExamples };\nexport const levelPlans = { 'brick-house': brickPlans, 'pencil-office': pencilPlans };\n`,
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
  const MAX_TICKS = (18 + Math.floor(grid.levels[S] / 6)) * TICK_HZ;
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
      heightLeftPct: 20.0,
      early: false,
      neighbours: 0,
      betPct: 25,
      betPays: true,
      surcharge: 0,
    };
    plans.push({ buildingId: 'harbour-house', levelId: 'harbour', label, category, plan: { building: 'harbour-house', ...plan }, floorExtra, protect, jobId, facts });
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
  }, {
    facts: { inZonePct: 95, fallenPct: 95, top: 8, heightLeftPct: 25, early: true, neighbours: 0, betPct: 20, betPays: true, surcharge: 0 },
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

    const logLuau = log.map((e) => {
      const o = { ...e };
      if (o.member !== undefined) o.member = o.member + 1;
      if (o.joint) o.joint = { a: o.joint.a + 1, b: o.joint.b + 1, node: o.joint.node };
      return o;
    });
    const hitsLuau = hits.map((h) => ({ ...h, first: h.first + 1 }));
    const joints = opts.joints ?? [];
    const jointsLuau = joints.map((j) => ({ a: j.a + 1, b: j.b + 1, alive: j.alive }));

    const result = explain({ plan, check, BUILDING: building, load, log, poses, tick, stride, absent, smashed, knocks, mass, hits, early, LEAD, joints });
    const expected = {
      ...result,
      neighbours: result.neighbours.map((n) => ({
        ...n,
        first: n.first ? { ...n.first, body: n.first.body + 1 } : null,
      })),
    };

    cases.push({
      buildingId: building.id,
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
        joints: jointsLuau,
      },
      expected,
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
    const core0 = building.bodies.findIndex((b) => b.kind === 'core' && b.storey === 0);
    const slabUp = building.bodies.findIndex((b) => b.kind === 'slab' && b.storey === 3);
    const p2High = makePose(building, (b, _i, pose, p) => {
      if (b.kind === 'slab' && b.storey === 3) pose[p + 1] = 10.0;
      else pose[p + 1] = 1.2;
      pose[p + 3] = 0.05; pose[p + 6] = Math.sqrt(1 - 0.05 * 0.05);
    });
    pack('folded-good', {
      plan: ex.examples.foldWell,
      setupLoad: (l) => { for (const m of groundCols) l.gone[mIdx(m)] = 1; },
      smashed,
      log,
      poses: [...p0, ...p1, ...p2High],
      tick,
      joints: [
        { a: core0, b: slabUp, alive: true },
        { a: core0, b: slabUp, alive: true },
      ],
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

  // Case 5: tall block left (no props standing, dropped but tall)
  {
    const tick = 1;
    const p0 = makePose(building);
    const p1 = makePose(building, (b, _i, pose, p) => {
      if (b.storey === 0 && b.kind !== 'slab') {
        pose[p + 1] = 0.2;
      } else {
        pose[p + 1] = b.pos[1] - 2.2;
      }
    });
    const groundSupports = building.members.filter((m) => m.storey === 0 && (m.kind === 'column' || m.kind === 'core' || m.kind === 'wall'));
    const smashed = new Array(B).fill(0);
    for (const m of groundSupports) smashed[m.body] = 1;
    const mIdx = (m) => building.index.get(m.id);
    pack('tall-block', {
      plan: ex.examples.middleFirst,
      setupLoad: (l) => { for (const m of groundSupports) l.gone[mIdx(m)] = 1; },
      smashed,
      log: [
        { type: 'release', tick: 30, storey: 0 },
        ...groundSupports.map((m, k) => ({ type: 'blast', tick: 30 + k * 2, member: mIdx(m) })),
      ],
      poses: [...p0, ...p1],
      tick,
    });
  }

  // Case 6: far more than it can carry + early prep
  {
    const tick = 1;
    const p0 = makePose(building);
    const p1 = makePose(building, (_b, _i, pose, p) => {
      pose[p + 1] = 1.5;
    });
    const c1 = building.index.get('B2-0');
    const c2 = building.index.get('B3-0');
    pack('early-far-more', {
      plan: { goal: 'footprint', prep: [], charges: [{ id: 'A1-0', type: 'cut', delay: 0 }] },
      setupLoad: (l) => { l.gone[c1] = 1; l.gone[c2] = 1; },
      early: true,
      log: [
        { type: 'over', tick: 0, member: c1, use: 2.8 },
        { type: 'release', tick: 0, storey: 0 },
      ],
      poses: [...p0, ...p1],
      tick,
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

function buildExtraExplainCases(brick, pencil, brickEx, pencilEx, deps) {
  const cases = [];
  const addCase = (building, label, opts) => {
    const B = building.bodies.length;
    const stride = B * 7;
    const plan = opts.plan;
    const check = deps.checkPlan(plan);
    const load = deps.prepared(plan);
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
    const joints = opts.joints ?? [];

    const logLuau = log.map((e) => {
      const o = { ...e };
      if (o.member !== undefined) o.member = o.member + 1;
      if (o.joint) o.joint = { a: o.joint.a + 1, b: o.joint.b + 1, node: o.joint.node };
      return o;
    });
    const hitsLuau = hits.map((h) => ({ ...h, first: h.first + 1 }));
    const jointsLuau = joints.map((j) => ({ a: j.a + 1, b: j.b + 1, alive: j.alive }));

    const result = deps.explain({ plan, check, BUILDING: building, load, log, poses, tick, stride, absent, smashed, knocks, mass, hits, early, LEAD, joints });
    const expected = {
      ...result,
      neighbours: result.neighbours.map((n) => ({
        ...n,
        first: n.first ? { ...n.first, body: n.first.body + 1 } : null,
      })),
    };
    cases.push({
      buildingId: building.id,
      label,
      input: {
        plan, loadGone: Array.from(load.gone), loadWeak: Array.from(load.weak), log: logLuau, poses, tick, stride,
        absent, smashed, knocks, mass, hits: hitsLuau, early, LEAD, joints: jointsLuau,
      },
      expected,
    });
  };

  // Brick House: idle partition charge, stands
  {
    const l1 = brick.index.get('L1-0');
    addCase(brick, 'brick-idle-partition', {
      plan: brickEx.longWalls(),
      log: [{ type: 'boom', tick: 30, member: l1 }, { type: 'blast', tick: 30, member: l1 }],
      poses: makePose(brick),
      tick: 0,
    });
  }

  // Pencil Office: slender tower folded over in two sections
  {
    const tick = 12;
    const stride = pencil.bodies.length * 7;
    const poses = [];
    for (let t = 0; t <= tick; t++) {
      const aTop = t === 0 ? 0 : 0.35; // > 26 deg tilt when raised
      const aLow = t === 0 ? 0 : 0.05;
      const p = makePose(pencil, (b, _i, pose, k) => {
        if (t > 0 && t < tick) {
          if (b.storey >= 6) {
            pose[k + 1] = b.pos[1] * 0.7;
            pose[k + 3] = Math.sin(aTop); pose[k + 6] = Math.cos(aTop);
          } else {
            pose[k + 3] = Math.sin(aLow); pose[k + 6] = Math.cos(aLow);
          }
        } else if (t === tick) {
          pose[k + 1] = 2.0;
          pose[k + 2] += 22.0;
          pose[k + 3] = Math.sin(0.6); pose[k + 6] = Math.cos(0.6);
        }
      });
      poses.push(...p);
    }
    const groundIdx = pencil.index.get('A4-0');
    const upperIdx = pencil.index.get('A4-5');
    const smashed = new Array(pencil.bodies.length).fill(0);
    smashed[pencil.members[groundIdx].body] = 1;
    smashed[pencil.members[upperIdx].body] = 1;
    addCase(pencil, 'pencil-tower-sections', {
      plan: pencilEx.pencilPlans.sections.good[0][1],
      setupLoad: (l) => { l.gone[groundIdx] = 1; l.gone[upperIdx] = 1; },
      smashed,
      log: [
        { type: 'release', tick: 30, storey: 5 },
        { type: 'blast', tick: 30, member: upperIdx },
        { type: 'blast', tick: 156, member: groundIdx },
      ],
      poses,
      tick,
    });

    // the first charges lie on the 5th floor, but the overloaded core on the ground floor gives way
    const row = ['A4-5', 'B4-5', 'C4-5', 'D4-5'].map((id) => pencil.index.get(id)), late = pencil.index.get('A3-5'), core = pencil.index.get('K1-0');
    addCase(pencil, 'pencil-first-on-upper', {
      plan: pencilEx.pencilPlans.sections.good[0][1],
      setupLoad: (l) => { for (const m of [...row, late, core, groundIdx]) l.gone[m] = 1; },
      smashed,
      log: [
        ...row.map((m) => ({ type: 'blast', tick: 30, member: m })),
        { type: 'blast', tick: 72, member: late },
        { type: 'over', tick: 72, member: core, use: 1.6 },
        { type: 'over', tick: 72, member: pencil.index.get('B1-5'), use: 1.42 },
        { type: 'fail', tick: 107, member: core },
        { type: 'release', tick: 107, storey: 0 },
        { type: 'blast', tick: 126, member: groundIdx },
      ],
      poses,
      tick,
    });
  }

  // Brick House: the middle first, then the others, and the last wall gives way without a charge
  {
    const walls = brick.members.filter((m) => m.storey === 0 && m.kind === 'wall' && m.id.startsWith('W')).map((m) => brick.index.get(m.id));
    addCase(brick, 'brick-last-fails', {
      plan: brickEx.brickPlans.footprint.good[0][1],
      setupLoad: (l) => { for (const m of walls) l.gone[m] = 1; },
      log: [
        ...walls.slice(0, -1).map((m, k) => ({ type: 'blast', tick: 30 + 4 * k, member: m })),
        { type: 'release', tick: 40, storey: 0 },
        { type: 'fail', tick: 110, member: walls.at(-1) },
      ],
      poses: [...makePose(brick), ...makePose(brick, (_b, _i, pose, p) => { pose[p + 1] = 1.5; })],
      tick: 1,
    });
  }

  return cases;
}

function buildBrickPlans(exB, building) {
  const plans = [];
  const add = (label, category, plan, extra = {}) => {
    const floorExtra = extra.floorExtra ?? Array(building.grid.storeys).fill(0);
    const protect = extra.protect ?? { wrap: false, screen: false, water: false };
    const jobId = extra.jobId ?? (plan.goal === 'away' ? 'away' : 'footprint');
    const facts = extra.facts ?? {
      inZonePct: plan.charges.length >= 10 ? 88.5 : 4.0,
      fallenPct: plan.charges.length >= 10 ? 96.0 : 0,
      top: 7.5,
      heightLeftPct: 20.8,
      early: false,
      neighbours: 0,
      betPct: 20,
      betPays: true,
      surcharge: 0,
    };
    plans.push({ buildingId: 'brick-house', levelId: 'brick', label: 'brick-' + label, category, plan: { building: 'brick-house', ...plan }, floorExtra, protect, jobId, facts });
  };
  add('none-empty', 'none', { goal: 'footprint', prep: [], charges: [] }, {
    facts: { inZonePct: 0, fallenPct: 0, top: 36, heightLeftPct: 100, early: false, neighbours: 0, betPct: 0, betPays: false, surcharge: 0 },
  });
  add('fold-good', 'good', exB.brickPlans.footprint.good[0][1], { protect: { wrap: true, screen: true, water: true } });
  add('fold-second', 'good', exB.brickPlans.footprint.second[0][1], {
    facts: { inZonePct: 92, fallenPct: 97, top: 12, heightLeftPct: 33.3, early: false, neighbours: 0, betPct: 10, betPays: true, surcharge: 0 },
  });
  add('fold-ground-only', 'good', exB.fold({ on: [0], step: 1 }));
  add('fold-pile-fail', 'bad', exB.fold({ on: [0, 3], step: 0.7 }), {
    facts: { inZonePct: 95, fallenPct: 98, top: 12, heightLeftPct: 33.3, early: false, neighbours: 0, betPct: 20, betPays: true, surcharge: 0 },
  });
  add('away-good', 'good', exB.brickPlans.away.good[0][1], { protect: { wrap: true, screen: false, water: true } });
  add('away-second', 'good', exB.brickPlans.away.second[0][1]);
  add('away-obvious', 'bad', exB.brickPlans.away.obvious[0][1], {
    facts: { inZonePct: 25, fallenPct: 96, top: 10, heightLeftPct: 27, early: false, neighbours: 1, betPct: 0, betPays: false, surcharge: 0 },
  });
  add('long-walls', 'bad', exB.longWalls(), {
    facts: { inZonePct: 0, fallenPct: 0, top: 36, heightLeftPct: 100, early: false, neighbours: 0, betPct: 0, betPays: false, surcharge: 0 },
  });
  add('few-B', 'bad', exB.few());
  add('few-F', 'bad', exB.brickPlans.away.few[0][1]);
  add('rough', 'bad', exB.rough());
  add('rough-away', 'bad', exB.roughAway());
  add('rough-away-core2', 'bad', exB.roughAway({ core: 2 }));
  add('at-once', 'bad', exB.atOnce(exB.fold({ on: [0], step: 0.6 })));
  add('early-prep-all-walls', 'tooMuchPrep', {
    goal: 'footprint',
    prep: building.members.filter((m) => m.storey === 0 && m.kind === 'wall').map((m) => ({ id: m.id, action: 'remove' })),
    charges: [],
  }, {
    facts: { inZonePct: 90, fallenPct: 90, top: 9, heightLeftPct: 25, early: true, neighbours: 0, betPct: 0, betPays: false, surcharge: 0 },
  });
  add('partitions-removed', 'tooMuchPrep', {
    goal: 'footprint',
    prep: [0, 1, 2, 3].map((s) => ({ id: `L1-${s}`, action: 'remove' })),
    charges: [{ id: 'L1-4', type: 'cut', delay: 0.1 }, { id: 'L2-0', type: 'push', delay: 0.2 }],
  });
  add('invalid-partition-push', 'invalid', {
    goal: 'footprint',
    prep: [{ id: 'L1-0', action: 'weaken' }],
    charges: [{ id: 'L1-0', type: 'cut', delay: 0.1 }, { id: 'L1-0', type: 'cut', delay: 0.2 }],
  });
  add('push-cross-wall', 'bad', {
    goal: 'away',
    prep: [{ id: 'S-0', action: 'remove' }, { id: 'K1-0', action: 'weaken' }],
    charges: [
      { id: 'WF1-0', type: 'push', delay: 0.0 },
      { id: 'WF2-0', type: 'push', delay: 0.2 },
      { id: 'WE1-0', type: 'cut', delay: 0.4 },
      { id: 'WE2-0', type: 'cut', delay: 0.4 },
    ],
  });
  add('weak-cores-0-to-5', 'tooMuchPrep', {
    goal: 'footprint',
    prep: [0, 1, 2, 3, 4, 5].flatMap((s) => [{ id: `K1-${s}`, action: 'weaken' }, { id: `K2-${s}`, action: 'weaken' }]),
    charges: [{ id: 'WC2-0', type: 'cut', delay: 0 }, { id: 'WD2-0', type: 'cut', delay: 0.3 }],
  });
  if (plans.length !== 20) throw new Error(`Expected 20 brick plans, got ${plans.length}`);
  return plans;
}

function buildPencilPlans(exP, building) {
  const plans = [];
  const add = (label, category, plan, extra = {}) => {
    const floorExtra = extra.floorExtra ?? Array(building.grid.storeys).fill(0);
    const protect = extra.protect ?? { wrap: false, screen: false, water: false };
    const jobId = extra.jobId ?? (plan.goal === 'sections' ? 'sections' : 'strip');
    const facts = extra.facts ?? {
      inZonePct: plan.charges.length >= 10 ? 82.0 : 5.0,
      fallenPct: plan.charges.length >= 10 ? 97.0 : 0,
      top: 16.0,
      heightLeftPct: 20.8,
      early: false,
      neighbours: 0,
      betPct: 25,
      betPays: true,
      surcharge: 0,
    };
    plans.push({ buildingId: 'pencil-office', levelId: 'pencil', label: 'pencil-' + label, category, plan: { building: 'pencil-office', ...plan }, floorExtra, protect, jobId, facts });
  };
  add('none-empty', 'none', { goal: 'strip', prep: [], charges: [] }, {
    facts: { inZonePct: 0, fallenPct: 0, top: 76.8, heightLeftPct: 100, early: false, neighbours: 0, betPct: 0, betPays: false, surcharge: 0 },
  });
  add('strip-good', 'good', exP.pencilPlans.strip.good[0][1], { protect: { wrap: true, screen: true, water: true } });
  add('strip-second', 'good', exP.pencilPlans.strip.second[0][1]);
  add('strip-obvious', 'bad', exP.pencilPlans.strip.obvious[0][1]);
  add('strip-few', 'bad', exP.pencilPlans.strip.few[0][1]);
  add('strip-beginner', 'bad', exP.pencilPlans.strip.beginner[0][1]);
  add('strip-hinge-3', 'bad', exP.lay(3, { step: 0.6 }));
  add('strip-hinge-6', 'bad', exP.lay(6, { step: 0.6 }));
  add('sections-good', 'good', exP.pencilPlans.sections.good[0][1], { protect: { wrap: true, screen: true, water: true } });
  add('sections-second', 'good', exP.pencilPlans.sections.second[0][1]);
  add('sections-obvious', 'bad', exP.pencilPlans.sections.obvious[0][1], {
    facts: { inZonePct: 60, fallenPct: 98, top: 15, heightLeftPct: 19.5, early: false, neighbours: 1, betPct: 0, betPays: false, surcharge: 0 },
  });
  add('sections-few', 'bad', exP.pencilPlans.sections.few[0][1]);
  add('sections-beginner', 'bad', exP.pencilPlans.sections.beginner[0][1]);
  add('sections-rough', 'bad', exP.rough('sections'));
  add('sections-no-hinge', 'bad', exP.noHinge());
  add('sections-together', 'bad', exP.sections([[9, 0], [0, 0]]));
  add('sections-pile-fail', 'bad', exP.pencilPlans.sections.good[0][1], {
    facts: { inZonePct: 90, fallenPct: 95, top: 40, heightLeftPct: 52.0, early: false, neighbours: 0, betPct: 10, betPays: true, surcharge: 0 },
  });
  add('upper-group-2floors', 'good', exP.lay(10, { step: 0.5 }, 'strip'), {
    facts: { inZonePct: 40, fallenPct: 45, top: 42, heightLeftPct: 55.0, early: false, neighbours: 0, betPct: 0, betPays: false, surcharge: 0 },
  });
  add('prep-overload-cols', 'tooMuchPrep', {
    goal: 'strip',
    prep: building.members.filter((m) => m.storey === 0 && (m.kind === 'column' || m.kind === 'core')).map((m) => ({ id: m.id, action: 'weaken' })),
    charges: [{ id: 'A4-0', type: 'push', delay: 0.0 }],
  });
  add('invalid-bad-goal', 'invalid', {
    goal: 'carpark',
    prep: [],
    charges: [{ id: 'A4-0', type: 'cut', delay: 0.2 }],
  });
  if (plans.length !== 20) throw new Error(`Expected 20 pencil plans, got ${plans.length}`);
  return plans;
}

function makeBuildingCheck(b) {
  return {
    id: b.id,
    memberCount: b.members.length,
    bodyCount: b.bodies.length,
    roomCount: b.rooms.length,
    totalMass: b.bodies.reduce((s, x) => s + x.mass, 0),
    holdsCount: b.bodies.filter((x) => x.holds).length,
    shortCheck: [0, 10, 20, b.members.length - 1].map((i) => ({ idx: i + 1, short: b.members[i].short })),
    sampleMembers: [0, 10, 20, Math.min(50, b.members.length - 1), Math.min(100, b.members.length - 1), b.members.length - 1].map((i) => {
      const m = b.members[i];
      return { idx: i + 1, id: m.id, kind: m.kind, name: m.name, short: m.short, storey: m.storey, strength: m.strength, pos: m.pos, body: m.body + 1 };
    }),
    sampleBodies: [0, 25, Math.min(60, b.bodies.length - 1), Math.min(150, b.bodies.length - 1), b.bodies.length - 1].map((i) => {
      const x = b.bodies[i];
      return { idx: i + 1, id: x.id, kind: x.kind, mass: x.mass, holds: x.holds, mate: x.mate !== undefined ? x.mate + 1 : null, pos: x.pos, size: x.size, heavy: x.heavy ?? null, partCount: x.parts.length, hasBalcony: !!x.balcony };
    }),
  };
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
    const brickExMod = await import(pathToFileURL(path.join(tmpDir, 'sim', 'examples-brick.js')).href + q);
    const pencilExMod = await import(pathToFileURL(path.join(tmpDir, 'sim', 'examples-pencil.js')).href + q);
    const waveMod = await import(pathToFileURL(path.join(tmpDir, 'game', 'wave.js')).href + q);
    const rulesMod = await import(pathToFileURL(path.join(tmpDir, 'game', 'rules.js')).href + q);
    const levelsMod = await import(pathToFileURL(path.join(tmpDir, 'game', 'levels.js')).href + q);

    const harbour = buildingMod.getBuilding('harbour-house');
    const brick = buildingMod.getBuilding('brick-house');
    const pencil = buildingMod.getBuilding('pencil-office');
    const building = harbour;
    const levelsById = Object.fromEntries(levelsMod.LEVELS.map((l) => [l.id, l]));

    const planSpecs = [
      ...buildPlans(examplesMod, harbour),
      ...buildBrickPlans(brickExMod, brick),
      ...buildPencilPlans(pencilExMod, pencil),
    ];
    if (planSpecs.length !== 80) throw new Error(`Expected 80 plans, got ${planSpecs.length}`);

    const recordedPlans = planSpecs.map((spec) => {
      const b = buildingMod.getBuilding(spec.buildingId);
      const lvl = levelsById[spec.levelId];
      const jobsById = Object.fromEntries(lvl.jobs.map((j) => [j.id, j]));
      const check = planMod.checkPlan(spec.plan);
      const live = planMod.liveUse(spec.plan);
      const gamePlan = levelsMod.fromSim(spec.plan, b.grid.storeys);
      gamePlan.floorExtra = spec.floorExtra;
      const fired = rulesMod.simPlan(gamePlan, b).charges;
      const job = jobsById[spec.jobId];
      const sc = rulesMod.score(
        job,
        gamePlan,
        fired,
        spec.protect,
        { ...spec.facts, price: check.price },
        lvl.prices
      );
      const fail = traceFailuresJS(spec.plan, {
        getBuilding: buildingMod.getBuilding,
        prepared: planMod.prepared,
        checkPlan: planMod.checkPlan,
        LOAD: tune.LOAD,
        TICK_HZ: contract.TICK_HZ,
      });

      return {
        buildingId: spec.buildingId,
        levelId: spec.levelId,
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
          useArray: b.members.map((m) => check.use[m.id]),
          tight: check.tight,
        },
        expectedLive: {
          movedArray: b.members.map((m) => live.moved[m.id]),
          loose: live.loose,
        },
        expectedScore: {
          goal: sc.goal,
          clean: sc.clean,
          wish: sc.wish,
          wishRaw: sc.wishRaw,
          down: sc.down,
          pileOk: sc.pileOk,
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

    // Building summary parity checks for all three houses
    const buildingChecks = [makeBuildingCheck(harbour), makeBuildingCheck(brick), makeBuildingCheck(pencil)];
    const buildingCheck = buildingChecks[0];

    // activeNeighbours cases
    const activeNeighboursCases = [
      { buildingId: 'harbour-house', goal: 'footprint', expected: rulesMod.activeNeighbours(harbour, 'footprint').map((n) => n.id) },
      { buildingId: 'brick-house', goal: 'footprint', expected: rulesMod.activeNeighbours(brick, 'footprint').map((n) => n.id) },
      { buildingId: 'brick-house', goal: 'away', expected: rulesMod.activeNeighbours(brick, 'away').map((n) => n.id) },
      { buildingId: 'pencil-office', goal: 'strip', expected: rulesMod.activeNeighbours(pencil, 'strip').map((n) => n.id) },
      { buildingId: 'pencil-office', goal: 'sections', expected: rulesMod.activeNeighbours(pencil, 'sections').map((n) => n.id) },
    ];

    // windowCauses cases
    const wcFired = [
      { id: 'A1-0', type: 'push', delay: 0.0 },
      { id: 'A2-0', type: 'push', delay: 0.0 },
      { id: 'A3-0', type: 'cut', delay: 0.0 },
      { id: 'A4-0', type: 'cut', delay: 0.0 },
      { id: 'B1-0', type: 'cut', delay: 0.0 },
      { id: 'B2-0', type: 'cut', delay: 0.0 },
      { id: 'B3-0', type: 'cut', delay: 0.0 },
      { id: 'B4-0', type: 'cut', delay: 0.0 },
    ];
    const windowCausesCases = [
      { label: 'unprotected', fired: wcFired, protect: { wrap: false, screen: false }, expected: rulesMod.windowCauses(wcFired, { wrap: false, screen: false }) },
      { label: 'wrap-only', fired: wcFired, protect: { wrap: true, screen: false }, expected: rulesMod.windowCauses(wcFired, { wrap: true, screen: false }) },
      { label: 'screen-only', fired: wcFired, protect: { wrap: false, screen: true }, expected: rulesMod.windowCauses(wcFired, { wrap: false, screen: true }) },
      { label: 'both', fired: wcFired, protect: { wrap: true, screen: true }, expected: rulesMod.windowCauses(wcFired, { wrap: true, screen: true }) },
    ];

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

    // explain cases (8 Harbour + 2 Brick + 2 Pencil)
    const explainCases = [
      ...buildExplainCases(examplesMod, building, {
        checkPlan: planMod.checkPlan,
        prepared: planMod.prepared,
        explain: explainMod.explain,
      }),
      ...buildExtraExplainCases(brick, pencil, brickExMod, pencilExMod, {
        checkPlan: planMod.checkPlan,
        prepared: planMod.prepared,
        explain: explainMod.explain,
      }),
    ];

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
      buildingChecks,
      activeNeighboursCases,
      windowCausesCases,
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
