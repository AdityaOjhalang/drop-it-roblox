// Glass Tower: plans that choose whole floors. Delays in seconds, rounded to 0.1.
// Storeys are those of the model (building.grid.names): 0 ground floor, 3 the 7th, 6 the lower belt, 9 the 21st, 10 the 22nd, 13 the upper belt, 16 the 36th floor.
const r = (t) => Math.round(Math.max(0, t) * 10) / 10;
const cut = (id, s, t) => ({ id: `${id}-${s}`, type: 'cut', delay: r(t) });
const corePrep = (floors) => floors.flatMap((s) => [{ id: `K1-${s}`, action: 'weaken' }, { id: `K2-${s}`, action: 'weaken' }]);
const plan = (goal, prep, charges) => ({ building: 'glass-tower', goal, prep, charges });
const COLUMNS = ['A', 'B', 'C', 'D'].flatMap((x) => [1, 2, 3, 4].map((z) => [x, z])).filter(([x, z]) => !((x === 'B' || x === 'C') && (z === 2 || z === 3)));
const isCorner = ([x, z]) => 'AD'.includes(x) && (z === 1 || z === 4);

/** A storey from the middle outwards: core, then the edges, then the corners. Without the corners it takes 10 charges: they break on their own. */
export const ring = (s, { from = 0, step = 0.6, corners = false } = {}) => [cut('K1', s, from), cut('K2', s, from), ...COLUMNS.filter((c) => corners || !isCorner(c)).map((c) => cut(c.join(''), s, from + step * (isCorner(c) ? 2 : 1)))];
/** The notch: front row first, then row by row. The back row stays: it is the hinge. skip: columns that get no charge, for example 'A2'. */
export function notch(s, { from = 0, step = 0.5, skip = [] } = {}) {
  return [...COLUMNS.filter(([x, z]) => z > 1 && !skip.includes(x + z)).map(([x, z]) => cut(`${x}${z}`, s, from + (4 - z) * step)), cut('K1', s, from + 2 * step), cut('K2', s, from + 3 * step)];
}
/** Cuts one after the other: [[storey, start, options], ...]. The core is weakened on the floors that are cut. */
export const down = (list, o = {}, goal = 'sections-down') => plan(goal, corePrep(list.map(([s]) => s)), list.flatMap(([s, from, more]) => ring(s, { ...o, ...more, from })));
export const lay = (list, o = {}, goal = 'gap') => plan(goal, corePrep(list.map(([s]) => s)), list.flatMap(([s, from, more]) => notch(s, { ...o, ...more, from })));
/** No preparation, two charges on every core wall. */
const rough = (p) => ({ ...p, prep: [], charges: [...p.charges, ...p.charges.filter((c) => c.id[0] === 'K')] });
const only = (p, keep) => ({ ...p, charges: p.charges.filter(keep) });
const frontRow = (goal) => ({ ...only(lay([[0, 0]], {}, goal), (c) => c.id[1] === '4'), prep: [] });

/** Per goal: the plans that tools/load-levels.mjs measures, [what it is, plan]. */
export const glassPlans = {
  'sections-down': {
    wholeFloors: true,
    good: [['Three cuts, 36th, 22nd and ground floor, 1 s apart, middle first, no charge on the corners', down([[16, 0], [10, 1], [0, 2]])]],
    second: [['37th, 18th and ground floor (each with the floors joined to it), 1.5 s apart', down([[17, 0], [8, 1.5], [0, 3]])], ['The good plan with the corners charged too', down([[16, 0], [10, 1], [0, 2]], { corners: true })]],
    obvious: [['The good plan of Pencil Office: one notch on the ground floor', lay([[0, 0]], { step: 0.6 }, 'sections-down')], ['Cuts directly under both belts, and the ground floor', down([[12, 0], [5, 1], [0, 2]])]],
    few: [['Too few: only the front row', frontRow('sections-down')], ['Only the two cuts under the belts', down([[12, 0], [5, 1]])]],
    beginner: [['Three cuts, the lowest on the 4th to 6th floor', down([[17, 0], [10, 1.5], [2, 3]])]],
    extra: [['Two cuts, 36th and ground floor', down([[16, 0], [0, 1.5]])], ['Two cuts, 21st and ground floor', down([[9, 0], [0, 1.5]])], ['The good plan from the bottom up', down([[0, 0], [10, 1], [16, 2]])], ['Core not weakened, two charges each', rough(down([[16, 0], [10, 1], [0, 2]]))]],
  },
  gap: {
    good: [['36th floor first, ground floor 3 s later, both to the front, A2 and D2 of the ground floor left out', lay([[16, 0], [0, 3, { skip: ['A2', 'D2'] }]])]],
    second: [['33rd to 35th floor first, ground floor 3 s later', lay([[15, 0], [0, 3]])]],
    obvious: [['The good plan of Pencil Office: one notch on the ground floor', lay([[0, 0]], { step: 0.6 })], ['The good plan of the first job', down([[16, 0], [10, 1], [0, 2]], {}, 'gap')], ['Cuts directly under both belts, and the ground floor', lay([[12, 0], [5, 1.5], [0, 3]])], ['Cut directly under the upper belt, and the ground floor', lay([[12, 0], [0, 3]])]],
    few: [['Too few: only the front row', frontRow('gap')]],
    beginner: [['21st floor first, ground floor 2 s later', lay([[9, 0], [0, 2]], { step: 0.6 })]],
    extra: [['The good plan with A2 and D2 charged too', lay([[16, 0], [0, 3.5]], { step: 0.6 })], ['Three cuts, 36th, 21st and ground floor, 1 s apart', lay([[16, 0], [9, 1], [0, 2]], { step: 0.6 })], ['Core not weakened, two charges each', rough(lay([[16, 0], [0, 3]]))]],
  },
};
export const glassExamples = {
  'sections-down': { bad: glassPlans['sections-down'].obvious[0][1], good: glassPlans['sections-down'].good[0][1] },
  gap: { bad: glassPlans.gap.obvious[0][1], good: glassPlans.gap.good[0][1] },
};
