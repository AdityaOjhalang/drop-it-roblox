// The street of the proof, and the plans that are measured. Left to right: 1 frame, 2 brick, 3 firm frame, 4 frame, then the bakery that must stay.
import { row5, lay, weaken } from './data.js';
export const street = row5([
  ['frame', 9, 8, { name: 'House 1' }], ['brick', 9, 7, { name: 'House 2 (brick)' }],
  ['frame', 9, 8, { name: 'House 3 (firm)', use: 0.25, size: 0.75 }], ['frame', 9, 9, { name: 'House 4' }],
]);
const [h1, h2, h3, h4] = street.houses;
const left = (t, o = {}) => ({ charges: lay(t, { dir: -1, ...o }) }), right = (t, o) => ({ charges: lay(t, o) }), weak = (t, rows = [0, 1, 2, 3]) => ({ prep: weaken(t, { rows, dir: -1 }) });
const p = (name, houses, why = '') => ({ name, why, plan: { houses } });
export const good = {
  roll: p('Roll up from the right: 4 to the left, 3 weakened', { h4: left(h4), h3: weak(h3) }),
  ends: p('From both ends: 1 to the right, 4 to the left, 3 weakened', { h1: right(h1), h4: left(h4), h3: weak(h3) }),
  pairs: p('Two pairs: 4 pushes 3 (weakened), 2 pushes 1', { h2: left(h2), h4: left(h4), h3: weak(h3) }),
  firm: p('Charge the firm house itself, 2 weakened, 4 falls last', { h3: left(h3, { hinge: 0 }), h4: left(h4, { from: 2.5 }), h2: weak(h2, [0, 1]) }),
};
export const bad = {
  tooFirm: p('4 to the left, nothing prepared', { h4: left(h4) }, 'House 3 stood too firm'),
  wrongHouse: p('4 to the left, 2 weakened instead of 3', { h4: left(h4), h2: weak(h2) }, 'The wrong house was weakened: 3 still stood too firm'),
  bakery: p('1 to the right, 3 weakened', { h1: right(h1), h3: weak(h3) }, 'All fell, but the last one fell on the bakery'),
  wrongWay: p('4 to the right, 3 weakened', { h4: right(h4), h3: weak(h3) }, 'It fell away from the others, to the bakery'),
  straight: p('4 all at once, 3 weakened', { h4: left(h4, { step: 0, hinge: 0 }), h3: weak(h3) }, 'It fell straight down: only loose rubble rolled out, no push for house 3'),
  high: p('4 cut on the 4th floor, 3 weakened', { h4: left(h4, { s: 4 }), h3: weak(h3) }, 'Cut too high: the part that fell was too short and too light'),
  few: p('Only two charges in 4, 3 weakened', { h4: { charges: lay(h4, { dir: -1 }).slice(0, 2) }, h3: weak(h3) }, 'Too few charges: house 4 still stood'),
  half: p('Start in the middle: 2 to the left', { h2: left(h2), h3: weak(h3) }, 'A push goes one way only: 3 and 4 were never touched'),
};
export const plans = { ...good, ...bad };
