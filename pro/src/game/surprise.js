// The surprise building of the chaos mode: one at a time, made from a number (src/sim/buildings/random.js). It is a level like the others, but it
// stands in no list: no contract, no stars.
import { prices } from './odd.js';
import { addBuilding, getBuilding } from '../sim/index.js';
import { LAST, familyOf, randomTable } from '../sim/buildings/random.js';

let now = null;
export const guest = () => now;
/** a number nobody asked for: never the same kind of shape twice in a row */
export function anyNumber(rand = Math.random) {
  for (;;) { const no = 1 + Math.floor(rand() * LAST); if (!now || familyOf(no) !== familyOf(now.no)) return no; }
}
/** build it: the level, or null for none */
export function invite(no) {
  if (!no) return (now = null);
  const table = randomTable(no), b = addBuilding(table);
  return (now = { id: 'random', odd: true, no: table.no, name: table.name, blurb: table.blurb, building: () => getBuilding('random'), floors: b.grid.names, neighbour: b.neighbours[0].name.toLowerCase(), front: 'front', mentor: 'Marta', prices, jobs: [{ id: 'footprint', goal: 'footprint', title: 'Chaos', spots: [] }] });
}
