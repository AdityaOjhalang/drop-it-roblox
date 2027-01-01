import drum from '../../src/sim/buildings/the-drum.js';
export { drum };
/** The limits, the zones and the neighbours stand in the building table */
export const jobs = { show: { goal: 'down', name: 'Houses all around' }, hard: { goal: 'vault', name: 'An old vault under the west side, the park to the east' } };
const L = drum.ring.letters, r1 = (v) => Math.round(v * 10) / 10;
/** Quarters of the ramp: which storeys, which quarter (a number, or a function of the storey) */
export const ramp = (storeys, q = 1) => storeys.map((s) => `R${typeof q === 'function' ? q(s) : q}-${s}`);
export const blast = (ids, delay = 0) => ids.flatMap((id) => [0, 1].map(() => ({ id, type: 'cut', delay })));
/** Columns of one storey: delay as a function of axis (0 to 7) and ring (0 inside, 1 outside); null: no charge */
export const columns = (delay, s = 0, type = 'cut') => [...L].flatMap((l, a) => [0, 1].map((r) => [`${l}${r + 1}-${s}`, delay(a, r)])).filter((x) => x[1] !== null).map(([id, d]) => ({ id, type, delay: r1(d) }));
export const around = (from, step, first = 0, dir = 1) => (a) => from + step * ((dir * (a - first)) % 8 + 8 & 7);
const far = (a) => Math.min(a, 8 - a); // axes away from A (east)
/** Order: from the start, the outer ring `ring` s after the inner one (negative: before it), `turn` s per axis around the ring, `side` s per axis away from the east, `left` axes at the far side get no charge */
export const order = ({ from = 0.6, ring = 0, turn = 0, side = 0, left = 0 }) => (a, r) => (far(a) > 4 - left / 2 ? null : from + side * far(a) + turn * a + (ring > 0 ? ring * r : -ring * (1 - r)));
const EVEN = [[4, 6, 8], [0, 2]], ODD = [[3, 5, 7, 9], [0, 1]], ALL = [[3, 4, 5, 6, 7, 8, 9], [0, 1, 2]], MOST = [[4, 6, 7, 8, 9], [0, 2]], NONE = [[], []];
/** cuts: [turns cut by hand before, turns cut by charges at the start], then the columns of the ground floor in their order */
export const plan = ([hand, charged], o, more = []) => ({ hand: ramp(hand), charges: [...blast(ramp(charged)), ...columns(typeof o === 'function' ? o : order(o)), ...more] });
const P = (name, p, why) => ({ name, plan: p, why });
/** The same plan, but the low turns are charged last, when all columns are gone */
const late = (p) => ({ ...p, charges: p.charges.map((c) => (c.id[0] === 'R' ? { ...c, delay: 2.4 } : c)) });
export const good = {
  show: {
    inner: P('Every second turn cut, inner ring first, outer ring 0.6 s later', plan(ODD, { ring: 0.6 })),
    around: P('Every turn cut, around the ring in turn, the inner ring ahead', plan(ALL, { ring: 0.8, turn: 0.2 })),
    side: P('Every turn cut, from the east to the west, the inner ring ahead', plan(ALL, { ring: 0.8, side: 0.45 })),
  },
  hard: {
    around: P('Turns 0, 1 and 3 to 9 cut, around the ring in turn from the east, the outer ring ahead, the two western columns without a charge', plan([[3, 4, 5, 6, 7, 8, 9], [0, 1]], { ring: -0.8, turn: 0.3, left: 1 })),
    side: P('Turns 0, 2, 4 and 6 to 9 cut, from the east to the west on both sides, the outer ring ahead', plan(MOST, { ring: -0.4, side: 0.3, turn: 0.1 })),
    both: P('The same turns, around the ring from the east, both rings together', plan(MOST, { side: 0.2, turn: 0.3 })),
  },
};
export const bad = {
  show: {
    columns: P('All columns of the ground floor, the spiral whole', plan(NONE, { ring: 0.8 }), 'The building hangs in its spiral and stands'),
    ground: P('Only the lowest turn cut', plan([[], [0]], { ring: 0.8 }), 'The rest of the spiral holds the floors together: it drops one storey and stands there'),
    third: P('Every third turn cut', plan([[3, 6, 9], [0]], { ring: 0.8 }), 'Two whole turns in a row are still a chain, that part stays whole'),
    low: P('Only the three lowest turns cut', plan([[], [0, 1, 2]], { ring: 0.8 }), 'The upper half stays one block on the pile'),
    once: P('Spiral right, all columns at one moment', plan(ODD, {}), 'It lands flat on the whole ring and shakes the ground: the houses crack'),
    outer: P('Spiral right, outer ring first', plan(ODD, { ring: -0.8 }), 'The inner ring cannot carry alone and breaks at once: the same flat landing'),
    late: P('The first good plan, but the low turns cut last', late(good.show.inner.plan), 'The spiral held everything until the last column was gone, then the whole block landed flat'),
    drift: P('Spiral right, around the ring in turn, both rings together', plan(EVEN, { turn: 0.2 }), 'It leans to where the turn began and hits the house there'),
    early: P('Every turn cut by hand, also the lowest', { hand: ramp([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]), charges: columns(order({ ring: 0.8 })) }, 'The columns were too weak without the spiral: it fell before the first charge'),
  },
  hard: {
    straight: P('The best plan of the first job', good.show.inner.plan, 'It falls straight down, a third of it onto the vault'),
    columns: P('From the east to the west, the spiral whole', plan(NONE, { side: 0.3 }), 'The building hangs in its spiral and stands'),
    third: P('From the east to the west, every third turn cut', plan([[3, 6, 9], [0]], { side: 0.3 }), 'Two whole turns in a row are still a chain'),
    west: P('Around the ring in turn, but begun in the west', plan(ALL, (a, r) => 0.6 + 0.3 * ((a + 4) % 8) + 0.8 * (1 - r)), 'It leans to where the turn began: onto the vault'),
    once: P('Spiral right, all columns at one moment', plan(EVEN, {}), 'It lands flat: the ground shakes, and too much lies on the vault'),
    ahead: P('From the east to the west, but the whole inner ring ahead', good.show.side.plan, 'Without the inner ring it drops at once, before it can lean'),
    late: P('Around the ring in turn, but the low turns cut last', late(good.hard.around.plan), 'The spiral held it upright while the columns went, so it never leaned'),
    hand: P('Around the ring in turn, turn 1 cut by hand too', { hand: ramp([1, 3, 4, 5, 6, 7, 8, 9]), charges: [...blast(ramp([0])), ...columns(order({ ring: -0.8, turn: 0.3, left: 1 }))] }, 'The columns of the 1st floor were too weak without their turn: it fell before the first charge'),
  },
};
const floors = (f) => columns(order({ ring: 0.4, from: 1.4 }), f), pushed = (cuts) => ({ hand: ramp(cuts[0]), charges: [...blast(ramp(cuts[1])), ...columns((a, r) => (far(a) >= 3 && r ? null : 0.6 + 0.2 * far(a))), ...columns((a, r) => (far(a) >= 3 && r ? 1 : null), 0, 'push')] });
/** The good plans of the older levels in spirit: as they were, and with the spiral cut as well (…Free) */
export const older = {
  middle: P('Middle first, then outwards', plan(NONE, { ring: 0.5 })), middleFree: P('The same, spiral cut', plan(ODD, { ring: 0.5 })),
  hinge: P('One side as a hinge', plan(NONE, { side: 0.3, left: 3 })), hingeFree: P('The same, spiral cut', plan(ODD, { side: 0.3, left: 3 })),
  sections: P('Two floors at a time, sections', plan(NONE, { ring: 0.4 }, floors(5))), sectionsFree: P('The same, spiral cut', plan(ODD, { ring: 0.4 }, floors(5))),
  push: P('Push from the far side', pushed(NONE)), pushFree: P('The same, spiral cut', pushed(ODD)),
};
