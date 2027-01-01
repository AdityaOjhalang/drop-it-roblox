// The order of a plan: every charge has a number, and the numbers fire one after the other. Pure, no DOM.
// charge.no: 1, 2, 3 … Charges placed with one drag share their number and go off together. The seconds follow from the numbers.
import { MAX_DELAY } from '../contract.js';
import { snapDelay } from './wave.js';

const PAUSE = 1; // seconds before the first number on another floor

/** the numbers, first to last: [[ids], [ids], ...] */
export function groupsOf(charges) {
  const groups = new Map();
  for (const c of [...charges].sort((a, b) => a.no - b.no)) groups.set(c.no, (groups.get(c.no) ?? new Set()).add(c.id));
  return [...groups.values()].map((ids) => [...ids]);
}
/** when each number fires. floors: the storey of each (null: the ramp of the Drum). gap: seconds between two on one floor, most: for a whole floor */
export function startsOf(floors, { gap = 0.5, most = 2.4 } = {}) {
  const out = [];
  let t = 0;
  for (let i = 0; i < floors.length;) {
    let end = i + 1;
    while (end < floors.length && floors[end] === floors[i]) end++;
    const step = Math.min(gap, most / Math.max(1, end - i - 1));
    for (let k = i; k < end; k++) { if (k > i) t += step; out.push(t); }
    t += floors[i] === null ? gap : PAUSE;
    i = end;
  }
  const last = out.at(-1) ?? 0, k = last > MAX_DELAY ? MAX_DELAY / last : 1;
  return out.map((v) => snapDelay(v * k));
}
/** the charges with their numbers from 1 on and their seconds. The ramp of the Drum always goes first: it holds the house up */
export function numbered(building, charges, pace, groups = groupsOf(charges.filter((c) => !isRamp(building, c.id)))) {
  const storey = new Map(building.members.map((m) => [m.id, m.storey])), ramp = [...new Set(charges.filter((c) => isRamp(building, c.id)).map((c) => c.id))];
  const all = ramp.length ? [ramp, ...groups] : groups, starts = startsOf(all.map((ids) => (ids === ramp ? null : storey.get(ids[0]))), pace);
  return all.flatMap((ids, i) => ids.flatMap((id) => charges.filter((c) => c.id === id).map((c) => ({ ...c, no: i + 1, base: starts[i] }))));
}
export const isRamp = (building, id) => !!building.ring && id[0] === 'R';

/**
 * What each floor asks for and has: Map storey -> { want, have }, from the spots of the job. A support counts when it has all its charges.
 * full: id -> boolean; counts: which members belong here (a street: the open house). A floor nobody asks for is in the map once it has charges.
 */
export function floorsAsked({ spots }, building, charges, full, counts = () => true) {
  const out = new Map(), at = (id) => { const f = Number(id.split('-')[1]); if (!out.has(f)) out.set(f, { want: 0, have: 0 }); return out.get(f); };
  for (const id of spots.flat()) if (!isRamp(building, id) && counts(id)) at(id).want++;
  for (const id of new Set(charges.map((c) => c.id))) if (!isRamp(building, id) && counts(id) && full(id)) at(id).have++;
  return out;
}

/** which floors the bombs belong on, in a sentence: nobody has to fill a whole tower */
export function bombFloors({ spots }, building, names) {
  const list = [...new Set(spots.flat().filter((id) => !isRamp(building, id)).map((id) => Number(id.split('-')[1])))].sort((a, b) => a - b).map((f) => (names[f].includes(' to ') ? names[f] : `the ${names[f]}`)), one = list.length === 1;
  return list.length ? `Only on <b>${one ? list[0] : `${list.slice(0, -1).join(', ')} and ${list.at(-1)}`}</b>. The rest falls with ${one ? 'it' : 'them'}.` : '';
}

/** job.spots, one way that works, tells how many charges are asked for: { count, text: 'Place 10 charges on the ground floor' } */
export function asked({ spots }, building, names) {
  const floors = new Map();
  for (const id of spots.flat()) if (!isRamp(building, id)) { const f = Number(id.split('-')[1]); floors.set(f, (floors.get(f) ?? 0) + 1); }
  const list = [...floors].map(([f, n]) => [n, names[f].includes(' to ') ? names[f] : `the ${names[f]}`]), count = list.reduce((s, [n]) => s + n, 0);
  if (building.houses) { const n = new Set(spots.flat().map((id) => building.members.find((m) => m.id === id).house)).size; return { count, text: `Place ${count / n} charges in ${n > 1 ? `each of ${['', '', 'two', 'three'][n]} houses` : 'one house'}` }; }
  const and = (l) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l[0]);
  if (list.every(([n]) => n === list[0][0])) return { count, text: `Place ${list[0][0]} charges on ${list.length > 1 ? 'each of these: ' : ''}${and(list.map(([, f]) => f))}` };
  return { count, text: `Place ${and(list.map(([n, f]) => `${n} charges on ${f}`))}` };
}
