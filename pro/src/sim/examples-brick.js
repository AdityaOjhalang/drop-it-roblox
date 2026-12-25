// Brick House: plans built from an idea. Delays in seconds, rounded to 0.1.
const r = (t) => Math.round(Math.max(0, t) * 10) / 10;
const ALL = [...Array(12).keys()];
const WALLS = [['WA1', 0], ['WA2', 0], ['WB1', 1], ['WB2', 1], ['WC2', 2], ['WD2', 3], ['WE1', 4], ['WE2', 4], ['WF1', 5], ['WF2', 5]];
const cut = (id, s, t) => ({ id: `${id}-${s}`, type: 'cut', delay: r(t) });
const corePrep = (floors) => floors.flatMap((s) => [{ id: `S-${s}`, action: 'remove' }, { id: `K1-${s}`, action: 'weaken' }, { id: `K2-${s}`, action: 'weaken' }]);
const plan = (goal, prep, charges) => ({ building: 'brick-house', goal, prep, charges });
/** All carrying walls of some floors. when(i): delay of axis i (0 = A, left). */
const storey = (s, when, core) => [...WALLS.map(([id, i]) => cut(id, s, when(i))), cut('K1', s, core), cut('K2', s, core)];

/** Middle first, on several floors, core weakened everywhere. */
export function fold({ on = [0, 4, 8], step = 0.4, lag = 0.3, core = ALL } = {}) {
  return plan('footprint', corePrep(core), on.flatMap((s, k) => storey(s, (i) => (Math.abs(i - 2.5) - 0.5) * step + k * lag, k * lag)));
}
/** Right end first, then wall by wall towards the left. The left end wall stays as the hinge. */
export function away({ on = [0], step = 0.5, hinge = true, lag = 0, core = on } = {}) {
  return plan('away', corePrep(core), on.flatMap((s, k) => storey(s, (i) => (5 - i) * step + k * lag, 1.5 * step + k * lag)).filter((c) => !hinge || c.id[1] !== 'A'));
}
/** Without a look at the loads: the long walls in the middle look like the ones that carry. */
export const longWalls = () => plan('footprint', corePrep([0]), [1, 2, 3, 4].map((n) => cut(`L${n}`, 0, n === 2 || n === 3 ? 0 : 0.4)).concat(cut('K1', 0, 0), cut('K2', 0, 0)));
/** The beginner's way to the side: right end first, no preparation. core: charges on each core wall, last: how many walls before the core goes. */
export const roughAway = ({ step = 0.4, core = 1, last = 2 } = {}) => plan('away', [], [...storey(0, (i) => (5 - i) * step, last * step), ...(core > 1 ? [cut('K1', 0, last * step), cut('K2', 0, last * step)] : [])]);
/** A sensible beginner: every carrying wall of the ground floor, middle first, no preparation. */
export const rough = ({ step = 0.5 } = {}) => plan('footprint', [], [...storey(0, (i) => (Math.abs(i - 2.5) - 0.5) * step, 0), cut('K1', 0, 0), cut('K2', 0, 0)]);
export const few = (ids = ['WB1', 'WB2']) => plan('footprint', [], ids.map((id, k) => cut(id, 0, k * 0.3)));
export const atOnce = (p) => ({ ...p, charges: p.charges.map((c) => ({ ...c, delay: 0 })) });

/** Per goal: the plans that tools/load-levels.mjs measures, [what it is, plan]. */
export const brickPlans = {
  footprint: {
    good: [['Two floors (0 and 3), middle first, core weakened on every floor', fold({ on: [0, 3], step: 0.7 })]],
    second: [['Three floors (0, 4, 8), middle first, core weakened only there', fold({ on: [0, 4, 8], step: 0.8, core: [0, 4, 8] })]],
    obvious: [['The walls along the middle and the core', longWalls()]],
    few: [['Too few: both walls of axis B', few()]],
    beginner: [['Ground floor, middle first, no preparation', rough()]],
    extra: [['Ground floor only, core weakened on every floor', fold({ on: [0], step: 1 })]],
  },
  away: {
    good: [['Right end first, wall by wall, left end wall stays', away({ step: 0.4 })]],
    second: [['The same on two floors (0 and 3)', away({ on: [0, 3], step: 0.4 })]],
    obvious: [['The good plan of the first job: middle first', { ...fold({ on: [0, 3], step: 0.7 }), goal: 'away' }]],
    few: [['Too few: the right end wall', { ...few(['WF1', 'WF2']), goal: 'away' }]],
    beginner: [['Ground floor, right end first, no preparation, the core at the very end', roughAway({ step: 0.6, core: 2, last: 5 })]],
    extra: [['Core not weakened and one charge short', roughAway()], ['The same with two charges on each core wall, in its turn', roughAway({ core: 2 })]],
  },
};
export const brickExamples = {
  footprint: { bad: longWalls(), good: brickPlans.footprint.good[0][1] },
  away: { bad: brickPlans.away.obvious[0][1], good: brickPlans.away.good[0][1] },
};
