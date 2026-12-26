// The Drum: plans built from an idea. Turns 0 to 9 of the ramp, axes A (east) to H around the ring, inner ring 1, outer ring 2.
const L = 'ABCDEFGH', r1 = (v) => Math.round(v * 10) / 10, far = (a) => Math.min(a, 8 - a); // axes away from the east
/** One quarter of each of these turns, which is enough to cut it */
export const quarters = (turns, q = 1) => turns.map((s) => `R${q}-${s}`);
export const byHand = (turns, q) => quarters(turns, q).map((id) => ({ id, action: 'remove' }));
export const byCharge = (turns, delay = 0, q = 1) => quarters(turns, q).flatMap((id) => [0, 1].map(() => ({ id, type: 'cut', delay })));
/** Columns of storey s: delay as a function of axis (0 to 7) and ring (0 inside, 1 outside); null: no charge */
export const columns = (delay, s = 0, type = 'cut') => [...L].flatMap((l, a) => [0, 1].map((r) => [`${l}${r + 1}-${s}`, delay(a, r)])).filter((x) => x[1] !== null).map(([id, d]) => ({ id, type, delay: r1(d) }));
/** From `from` on: the outer ring `ring` s after the inner one (negative: before it), `turn` s per axis around the ring, `side` s per axis away from the east, `left`: axes in the west without a charge */
export const order = ({ from = 0.6, ring = 0, turn = 0, side = 0, left = 0 }) => (a, r) => (far(a) > 4 - left / 2 ? null : from + side * far(a) + turn * a + (ring > 0 ? ring * r : -ring * (1 - r)));
/** hand, charged: turns. o: the order of the ground floor */
export const plan = (goal, [hand, charged], o, more = []) => ({ building: 'the-drum', goal, prep: byHand(hand), charges: [...byCharge(charged), ...columns(typeof o === 'function' ? o : order(o)), ...more] });

const EVEN = [[4, 6, 8], [0, 2]], ODD = [[3, 5, 7, 9], [0, 1]], ALL = [[3, 4, 5, 6, 7, 8, 9], [0, 1, 2]], MOST = [[4, 6, 7, 8, 9], [0, 2]], THIRD = [[3, 6, 9], [0]], NONE = [[], []];
/** The same plan, but the low turns are charged last, when all columns are gone */
const late = (p) => ({ ...p, charges: p.charges.map((c) => (c.id[0] === 'R' ? { ...c, delay: 2.4 } : c)) });
const floors = (s) => columns(order({ ring: 0.4, from: 1.4 }), s), push = (goal) => ({ building: 'the-drum', goal, prep: [], charges: [...columns((a, r) => (far(a) >= 3 && r ? null : 0.6 + 0.2 * far(a))), ...columns((a, r) => (far(a) >= 3 && r ? 1 : null), 0, 'push')] });
/** The good orders of the older levels: they only know columns */
const older = (goal) => [
  ['The Harbour House way: middle first, then outwards', plan(goal, NONE, { ring: 0.5 })],
  ['The Pencil Office way: one side first, the other side is the hinge', plan(goal, NONE, { side: 0.3, left: 3 })],
  ['The Glass Tower way: a second cut higher up', plan(goal, NONE, { ring: 0.4 }, floors(5))],
  ['The Old Street way: one side goes and pushes the rest', push(goal)],
  ['The Old Theatre way: row by row from the back, the front row stays', plan(goal, NONE, (a, r) => { const z = Math.sin(a * Math.PI / 4) * (r ? 14 : 5.8); return z > 12 ? null : 0.6 + 0.05 * (z + 14); })],
];
const inner = plan('down', ODD, { ring: 0.6 }), side = { ring: 0.8, side: 0.45 }, around = { ring: -0.8, turn: 0.3, left: 1 };

/** Per job: the plans that are measured, [what it is, plan]. */
export const drumPlans = {
  down: {
    good: [['Every second turn cut, inner ring first, outer ring 0.6 s later', inner]],
    second: [['Every turn cut, around the ring in turn, the inner ring ahead', plan('down', ALL, { ring: 0.8, turn: 0.2 })], ['Every turn cut, from the east to the west, the inner ring ahead', plan('down', ALL, side)]],
    obvious: [
      ['Every third turn cut', plan('down', THIRD, { ring: 0.8 })],
      ['All columns of the ground floor, the spiral whole', plan('down', NONE, { ring: 0.8 })],
      ['Only the lowest turn cut', plan('down', [[], [0]], { ring: 0.8 })],
      ['Only the three lowest turns cut', plan('down', [[], [0, 1, 2]], { ring: 0.8 })],
      ['Every second turn cut, all columns at one moment', plan('down', ODD, {})],
      ['Every second turn cut, outer ring first', plan('down', ODD, { ring: -0.8 })],
      ['The good plan, but the low turns cut last', late(inner)],
      ['Around the ring in turn, both rings together', plan('down', EVEN, { turn: 0.2 })],
      ['Every turn cut by hand, also the low ones', plan('down', [[0, 1, 2, 3, 4, 5, 6, 7, 8, 9], []], { ring: 0.8 })],
    ],
    few: [['Every second turn cut, only the columns in the east', plan('down', ODD, (a, r) => (far(a) > 1 || !r ? null : 0.6))]],
    older: older('down'),
  },
  vault: {
    good: [['Around the ring in turn from the east, the outer ring ahead, two columns in the west without a charge', plan('vault', [[3, 4, 5, 6, 7, 8, 9], [0, 1]], around)]],
    second: [['From the east to the west on both sides, the outer ring ahead', plan('vault', MOST, { ring: -0.4, side: 0.3, turn: 0.1 })], ['Around the ring from the east, both rings together', plan('vault', MOST, { side: 0.2, turn: 0.3 })]],
    obvious: [
      ['The best plan of the first job', { ...inner, goal: 'vault' }],
      ['From the east to the west, the spiral whole', plan('vault', NONE, { side: 0.3 })],
      ['From the east to the west, every third turn cut', plan('vault', THIRD, { side: 0.3 })],
      ['Around the ring in turn, but begun in the west', plan('vault', ALL, (a, r) => 0.6 + 0.3 * ((a + 4) % 8) + 0.8 * (1 - r))],
      ['All columns at one moment', plan('vault', EVEN, {})],
      ['From the east to the west, but the whole inner ring ahead', plan('vault', ALL, side)],
      ['A good order, but the low turns cut last', late(plan('vault', [[3, 4, 5, 6, 7, 8, 9], [0, 1]], around))],
      ['A good order, turn 1 cut by hand too', plan('vault', [[1, 3, 4, 5, 6, 7, 8, 9], [0]], around)],
    ],
    few: [],
    older: older('vault'),
  },
};
export const drumExamples = {
  down: { bad: drumPlans.down.obvious[0][1], good: drumPlans.down.good[0][1] },
  vault: { bad: drumPlans.vault.obvious[0][1], good: drumPlans.vault.good[0][1] },
};
