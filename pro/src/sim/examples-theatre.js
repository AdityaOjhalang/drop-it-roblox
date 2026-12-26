// The old theatre: plans built from an idea. Rows 1 (back wall of the stage tower) to 5 (right behind the front wall).
const ON = ['ABCD', 'ABCD', 'AD', 'ABCD', 'ABCD'], ALL = [1, 2, 3, 4], HIGH = [2, 3, 4];
/** Ties to cut. floors: 1 the lowest, 4 at the roof */
export const cutTies = (letters = 'ABCD', floors = ALL) => [...letters].flatMap((l) => floors.map((k) => ({ id: `T-${l}${k}`, action: 'untie' })));
export const props = (letters) => [...letters].map((l) => ({ id: `P-${l}`, action: 'prop' }));
/** list: [[row, delay], ...] on storey s */
export const rows = (list, s = 0, type = 'cut') => list.flatMap(([r, d]) => [...ON[r - 1]].map((l) => ({ id: `${l}${r}-${s}`, type, delay: Math.round(d * 10) / 10 })));
/** The delay of row 1, 2, 3, 4, 5. null: no charge */
export const order = (...d) => rows(d.map((v, k) => [k + 1, v]).filter((x) => x[1] !== null));
export const plan = (goal, prep, charges) => ({ building: 'old-theatre', goal, prep: prep.flat(), charges });

const lay = order(0, 0.5, 1, 1.5), hole = order(0.6, 0.3, 0, 0.6), four = props('ABCD'), two = props('BC'), free = cutTies(), high = cutTies('ABCD', HIGH);
/** The good orders of the older levels, on the ground floor of the theatre */
const old = {
  'The Harbour House way: middle first, outer rows last': order(1.2, 0.5, 0, 0.5, 1.2),
  'The Pencil Office way: one side first, the other side is the hinge': [...'ABC'].flatMap((l, k) => [1, 2, 3, 4, 5].filter((r) => ON[r - 1].includes(l)).map((r) => ({ id: `${l}${r}-0`, type: 'cut', delay: k * 0.5 }))),
  'The Glass Tower way: a cut higher up first, then the ground floor': [...rows([[3, 0], [4, 0], [2, 0], [1, 0], [5, 0]], 2), ...order(1.5, 1.5, 1.5, 1.5, 1.5)],
  'The Old Street way: one side goes and pushes the rest': rows([[1, 0], [2, 0.5], [3, 1], [4, 1.5]], 0, 'push'),
};
const older = (goal) => Object.entries(old).flatMap(([name, charges]) => [[name, plan(goal, [], charges)], [`${name}, four props`, plan(goal, [four], charges)]]);

/** Per job: the plans that are measured, [what it is, plan]. */
export const theatrePlans = {
  yard: {
    good: [['Back wall first, row by row to the front, all ties cut, four props', plan('yard', [free, four], lay)]],
    second: [
      ['The same, the low ties stay, two props in the middle', plan('yard', [high, two], lay)],
      ['Stage opening first, hall, back wall, foyer, all ties cut, four props', plan('yard', [free, four], order(1.2, 0, 0.9, 1.5))],
      ['Hall first, stage opening, then both ends, high ties cut, four props', plan('yard', [high, four], hole)],
    ],
    obvious: [
      ['Back wall first, two props, no tie cut', plan('yard', [two], lay)],
      ['Back wall first, four props, no tie cut', plan('yard', [four], lay)],
      ['Back wall first, two props, only the lower ties cut', plan('yard', [cutTies('ABCD', [1, 2]), two], lay)],
      ['Back wall first, all ties cut, no prop', plan('yard', [free], lay)],
      ['Back wall first, all ties cut, props only at the sides', plan('yard', [free, props('AD')], lay)],
      ['Foyer first, row by row to the back, all ties cut, two props', plan('yard', [free, two], order(2, 1.5, 1, 0.5, 0))],
      ['All rows at one moment, all ties cut, two props', plan('yard', [free, two], order(0, 0, 0, 0, 0))],
      ['Middle first, row 5 charged too, all ties cut, four props', plan('yard', [free, four], order(1.2, 0.5, 0, 0.5, 1.2))],
    ],
    few: [['Only the back wall, all ties cut, two props', plan('yard', [free, two], order(0))]],
    older: older('yard'),
  },
  workshop: {
    good: [['Hall first, stage opening, then both ends, high ties cut, four props', plan('workshop', [high, four], hole)]],
    second: [['Back wall first, everything else together later, all ties cut, four props', plan('workshop', [free, four], order(0, 1.2, 1.2, 1.2))]],
    obvious: [
      ['The best order of the first job, all ties cut, four props', plan('workshop', [free, four], lay)],
      ['Hall first, high ties cut, two props', plan('workshop', [high, two], hole)],
      ['Hall first, no tie cut, four props', plan('workshop', [four], hole)],
      ['Foyer before the hall, all ties cut, four props', plan('workshop', [free, four], order(1.5, 1, 0.5, 0))],
      ['Middle first, row 5 charged too, all ties cut, four props', plan('workshop', [free, four], order(1.2, 0.5, 0, 0.5, 1.2))],
      ['Hall first, all ties cut, no prop', plan('workshop', [free], hole)],
    ],
    few: [],
    older: older('workshop'),
  },
};
export const theatreExamples = {
  yard: { bad: theatrePlans.yard.obvious[0][1], good: theatrePlans.yard.good[0][1] },
  workshop: { bad: theatrePlans.workshop.obvious[0][1], good: theatrePlans.workshop.good[0][1] },
};
