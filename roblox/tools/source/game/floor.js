// Charges for a whole storey. everySupport is the button "Charge this floor": it only places, all at 0.0 s. notch is what a
// good cut looks like, for the tips: the good number of charges on everything that carries, front row first. The front is
// the side the goal zone lies on; the row at the far side gets nothing and stays as the hinge. A goal on the building's
// own ground has no front: there it goes from the middle outwards. No DOM, no building named.
import { laySideOf } from './report.js';
import { snapDelay } from './wave.js';

/** Everything that carries on the storey and still stands there. */
const supportsOn = (building, storey, action) => building.members.filter((m) => m.storey === storey && m.charges && building.bodies[m.body].holds && action.get(m.id) !== 'remove');
const counted = (m, action) => Array.from({ length: m.charges === 2 && action.get(m.id) === 'weaken' ? 1 : m.charges }, () => m.id);

/** @returns {{id,type,base}[]} the good number of charges on every support, all at the same moment: the order is the player's */
export function everySupport(building, storey, prep, type = 'cut') {
  const action = new Map(prep.map((p) => [p.id, p.action]));
  return supportsOn(building, storey, action).flatMap((m) => counted(m, action)).map((id) => ({ id, type, base: 0 }));
}

/**
 * @param prep  the plan's preparation; step: seconds from one row to the next
 * @returns {{ charges: {id,type,base}[], hinge: string[], side: string|null }} hinge: the members left free on purpose
 */
export function notch(building, goal, storey, prep, { step = 0.5, type = 'cut' } = {}) {
  const action = new Map(prep.map((p) => [p.id, p.action]));
  const supports = supportsOn(building, storey, action);
  const side = laySideOf(building, goal);
  const axis = side?.[0] === 'x' ? 0 : 2, sign = side?.[1] === '+' ? 1 : -1;
  // the rows are where the columns (or walls) stand; a core wall between two rows goes with the nearer one
  const rows = [...new Set(supports.filter((m) => m.kind !== 'core').map((m) => m.pos[axis]))].sort((a, b) => (b - a) * sign);
  const rowOf = (m) => rows.reduce((best, at, i) => (Math.abs(at - m.pos[axis]) < Math.abs(rows[best] - m.pos[axis]) ? i : best), 0);
  const middle = (list) => (Math.min(...list) + Math.max(...list)) / 2;
  const cx = middle(building.grid.x), cz = middle(building.grid.z);
  const time = (m) => (side ? rowOf(m) * step : Math.hypot(m.pos[0] - cx, m.pos[2] - cz) * 0.1);
  const hinge = side ? supports.filter((m) => m.kind !== 'core' && rowOf(m) === rows.length - 1) : [];
  const taken = supports.filter((m) => !hinge.includes(m));
  const first = Math.min(...taken.map(time));
  return {
    side,
    hinge: hinge.map((m) => m.id),
    charges: taken.flatMap((m) => counted(m, action).map((id) => ({ id, type, base: snapDelay(time(m) - first) }))),
  };
}
