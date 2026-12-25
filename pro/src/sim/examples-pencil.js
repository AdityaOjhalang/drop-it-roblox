// Pencil Office: plans that choose whole floors. Delays in seconds, rounded to 0.1.
const r = (t) => Math.round(Math.max(0, t) * 10) / 10;
const ALL = [...Array(16).keys()];
const cut = (id, s, t) => ({ id: `${id}-${s}`, type: 'cut', delay: r(t) });
const corePrep = (floors) => floors.flatMap((s) => [{ id: `S-${s}`, action: 'remove' }, { id: `K1-${s}`, action: 'weaken' }, { id: `K2-${s}`, action: 'weaken' }]);
const plan = (goal, prep, charges) => ({ building: 'pencil-office', goal, prep, charges });
const COLUMNS = ['A', 'B', 'C', 'D'].flatMap((x) => [1, 2, 3, 4].map((z) => [x, z])).filter(([x, z]) => !((x === 'B' || x === 'C') && (z === 2 || z === 3)));

/** The notch: front row first, then row by row. The back row stays: it is the hinge. s: which storey, from: when it starts, dir: 1 to the front, -1 to the back. */
export function notch(s, { from = 0, step = 0.7, dir = 1, hinge = true } = {}) {
  const row = (z) => (dir > 0 ? 4 - z : z - 1);
  return [...COLUMNS.filter(([, z]) => !hinge || row(z) < 3).map(([x, z]) => cut(`${x}${z}`, s, from + row(z) * step)), cut('K1', s, from + row(2) * step), cut('K2', s, from + row(3) * step)];
}
/** Lay the tower over a hinge on one storey. */
export const lay = (s, o = {}, goal = 'strip') => plan(goal, corePrep([s]), notch(s, o));
/** Several notches, one after the other: [[storey, start, direction], ...]. weak: storeys where the core is weakened; elsewhere a core wall gets two charges. */
export const sections = (list, o = {}, goal = 'sections', weak = list.map(([s]) => s)) => plan(goal, corePrep(weak), list.flatMap(([s, from, dir = 1]) => { const n = notch(s, { ...o, from, dir }); return weak.includes(s) ? n : [...n, ...n.filter((c) => c.id[0] === 'K')]; }));
/** The idea of the Brick House: middle first, two storeys, core weakened everywhere. */
export const drop = (goal = 'strip', on = [0, 6], step = 0.6) => plan(goal, corePrep(ALL), on.flatMap((s, k) => [cut('K1', s, k * 0.3), cut('K2', s, k * 0.3), ...COLUMNS.map(([x, z]) => cut(`${x}${z}`, s, k * 0.3 + ((x === 'A' || x === 'D') && (z === 1 || z === 4) ? 2 : 1) * step))]));
/** A sensible beginner: the notch without any preparation, two charges on every core wall. */
export const rough = (goal = 'strip', step = 0.6) => { const p = lay(0, { step }, goal); return { ...p, prep: [], charges: [...p.charges, ...p.charges.filter((c) => c.id[0] === 'K')] }; };
/** Two cuts, the lower one without a hinge: every row goes. */
export const noHinge = (upper = 7, wait = 1.5) => plan('sections', corePrep([upper, 0]), [...notch(upper), ...notch(0, { from: wait, hinge: false })]);
/** Only the front row. */
export const few = (goal = 'strip') => { const p = lay(0, {}, goal); return { ...p, charges: p.charges.filter((c) => c.id[1] === '4') }; };

/** Per goal: the plans that tools/load-levels.mjs measures, [what it is, plan]. */
export const pencilPlans = {
  strip: {
    good: [['Hinge on the ground floor, front row first', lay(0, { step: 0.6 })]],
    second: [['Notch on the ground floor and the 1st floor', sections([[0, 0], [1, 0]], { step: 0.6 }, 'strip')]],
    obvious: [['The good plan of the Brick House: middle first, two floors', drop()]],
    few: [['Too few: only the front row', few()]],
    beginner: [['Hinge on the ground floor, core not weakened, two charges each', rough()]],
    extra: [['Hinge on the 3rd floor', lay(3, { step: 0.6 })], ['Hinge on the 6th floor', lay(6, { step: 0.6 })]],
  },
  sections: {
    good: [['5th floor first, ground floor 2 s later, both to the front, core weakened only on the ground floor', sections([[5, 0], [0, 2.1]], { step: 0.7 }, 'sections', [0])]],
    second: [['7th floor to the front, ground floor 2.5 s later to the back', sections([[7, 0], [0, 2.5, -1]], {}, 'sections', [0])]],
    obvious: [['The good plan of the first job: one hinge on the ground floor', lay(0, { step: 0.6 }, 'sections')]],
    few: [['Too few: only the front row', few('sections')]],
    beginner: [['Two cuts, 4th and ground floor, core weakened on both', sections([[4, 0], [0, 2]])]],
    extra: [['One hinge on the ground floor, core not weakened, two charges each', rough('sections')], ['Two cuts, back row of the ground floor charged too: no hinge there', noHinge()], ['Both cuts at the same time', sections([[9, 0], [0, 0]])]],
  },
};
export const pencilExamples = {
  strip: { bad: drop(), good: pencilPlans.strip.good[0][1] },
  sections: { bad: pencilPlans.sections.obvious[0][1], good: pencilPlans.sections.good[0][1] },
};
