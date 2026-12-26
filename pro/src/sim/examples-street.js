// The old street: plans built from an idea. Delays in seconds, rounded to 0.1.
const r = (t) => Math.round(Math.max(0, t) * 10) / 10;
/** The rows of supports of every house, from left to right. */
export const ROWS = { shop: ['A', 'B', 'C', 'D'], laundry: ['E', 'F', 'G', 'H'], bank: ['J', 'K', 'L', 'M'], hats: ['N', 'P', 'Q', 'R'] };
const parts = (house, i, s) => (house === 'laundry' ? [`W${ROWS.laundry[i]}-${s}`] : [`${ROWS[house][i]}1-${s}`, `${ROWS[house][i]}2-${s}`]);
/** Lay one house over: the row on that side first, then row by row. The last `hinge` rows stay. */
export const lay = (house, to, { step = 0.5, from = 0, s = 0, hinge = 1, type = 'cut' } = {}) =>
  (to === 'left' ? [0, 1, 2, 3] : [3, 2, 1, 0]).slice(0, 4 - hinge).flatMap((i, k) => parts(house, i, s).map((id) => ({ id, type, delay: r(from + k * step) })));
export const weaken = (house, rows = [0, 1, 2, 3], s = 0) => rows.flatMap((i) => parts(house, i, s)).map((id) => ({ id, action: 'weaken' }));
const plan = (goal, prep, ...charges) => ({ building: 'old-street', goal, prep, charges: charges.flat() });
const whole = (goal, houses, prep = []) => plan(goal, prep, ...houses.map((h) => lay(h, 'left', { step: 0, hinge: 0 })));
/** middle rows first, then the outer ones: how the houses of the first levels are folded */
const fold = (house, from = 0) => [1, 2].flatMap((i) => parts(house, i, 0)).map((id) => ({ id, type: 'cut', delay: r(from) })).concat([0, 3].flatMap((i) => parts(house, i, 0)).map((id) => ({ id, type: 'cut', delay: r(from + 0.6) })));

/** Per goal: the plans that are measured, [what it is, plan]. */
export const streetPlans = {
  row: {
    good: [['Both ends: Bookshop to the right, Hat Shop to the left, Old Bank weakened', plan('row', weaken('bank'), lay('shop', 'right'), lay('hats', 'left'))]],
    second: [
      ['Two pairs: Hat Shop and Laundry to the left, Old Bank weakened', plan('row', weaken('bank'), lay('laundry', 'left'), lay('hats', 'left'))],
      ['Roll up from the right: Hat Shop to the left, Old Bank weakened', plan('row', weaken('bank'), lay('hats', 'left'))],
      ['The Old Bank itself, Laundry weakened, Hat Shop last', plan('row', weaken('laundry', [0, 1]), lay('bank', 'left', { hinge: 0 }), lay('hats', 'left', { from: 2.5 }))],
    ],
    obvious: [
      ['Hat Shop to the left, nothing prepared', plan('row', [], lay('hats', 'left'))],
      ['Both ends, nothing prepared', plan('row', [], lay('shop', 'right'), lay('hats', 'left'))],
      ['Both ends, the Laundry weakened instead', plan('row', weaken('laundry'), lay('shop', 'right'), lay('hats', 'left'))],
      ['Bookshop to the right, Old Bank weakened', plan('row', weaken('bank'), lay('shop', 'right'))],
      ['Hat Shop to the right, Old Bank weakened', plan('row', weaken('bank'), lay('hats', 'right'))],
      ['Both ends, cut on the 4th floor', plan('row', weaken('bank'), lay('shop', 'right', { s: 4 }), lay('hats', 'left', { s: 4 }))],
      ['Whole ground floors of Bookshop and Hat Shop at one moment, Old Bank weakened', whole('row', ['shop', 'hats'], weaken('bank'))],
      ['Whole ground floors of three houses at one moment', whole('row', ['laundry', 'bank', 'hats'])],
      ['The Brick House way: middle first, ends last, in both end houses', plan('row', weaken('bank'), fold('shop'), fold('hats'))],
      ['The Glass Tower way: two cuts in each end house, middle first', plan('row', [], fold('shop'), fold('hats', 1))],
    ],
    few: [['Only one row in both end houses', plan('row', weaken('bank'), lay('shop', 'right', { hinge: 3 }), lay('hats', 'left', { hinge: 3 }))]],
    beginner: [],
  },
  one: {
    good: [['Bookshop to the right, Old Bank weakened', plan('one', weaken('bank'), lay('shop', 'right'))]],
    second: [],
    obvious: [
      ['Bookshop to the right, nothing prepared', plan('one', [], lay('shop', 'right'))],
      ['Hat Shop to the left, Old Bank weakened', plan('one', weaken('bank'), lay('hats', 'left'))],
      ['Hat Shop to the right, Old Bank weakened', plan('one', weaken('bank'), lay('hats', 'right'))],
      ['Laundry to the right, Old Bank weakened', plan('one', weaken('bank'), lay('laundry', 'right'))],
      ['Laundry to the right, Bookshop to the right after it, nothing prepared', plan('one', [], lay('laundry', 'right'), lay('shop', 'right', { from: 2 }))],
      ['Bookshop to the right, the Laundry weakened instead', plan('one', weaken('laundry'), lay('shop', 'right'))],
      ['Bookshop at one moment, Old Bank weakened', whole('one', ['shop'], weaken('bank'))],
      ['Bookshop cut on the 4th floor, Old Bank weakened', plan('one', weaken('bank'), lay('shop', 'right', { s: 4 }))],
      ['The Brick House way: Bookshop middle first, Old Bank weakened', plan('one', weaken('bank'), fold('shop'))],
      ['Old Bank to the right, nothing prepared', plan('one', [], lay('bank', 'right', { hinge: 0 }))],
    ],
    few: [['Two charges only', plan('one', weaken('bank'), lay('shop', 'right', { hinge: 3 }))]],
    beginner: [],
  },
};
export const streetExamples = {
  row: { bad: streetPlans.row.obvious[0][1], good: streetPlans.row.good[0][1] },
  one: { bad: streetPlans.one.obvious[0][1], good: streetPlans.one.good[0][1] },
};
