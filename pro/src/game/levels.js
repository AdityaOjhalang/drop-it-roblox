// The level table: everything that belongs to one building and its contracts. A new building (same data format as
// src/sim) is a new entry here; the interface code knows nothing about any of them.
import { getBuilding } from '../sim/index.js';

/** The nephew's plan for Harbour House: ground floor and one upper floor, every charge at 0.0. */
function harbourFirstPlan() {
  const core = (s) => [`K1-${s}`, `K2-${s}`];
  const cols = ['A', 'B', 'C', 'D', 'E', 'F'].flatMap((x) => [1, 2, 3, 4].map((z) => `${x}${z}`)).filter((c) => !/^[DE][23]$/.test(c));
  const ids = [...cols.map((c) => `${c}-0`), ...core(0), ...core(0), ...cols.filter((c) => /[23]$/.test(c)).map((c) => `${c}-2`), ...core(2), ...core(2)];
  return {
    goal: 'footprint',
    prep: [...core(0), ...core(2)].map((id) => ({ id, action: 'weaken' })).concat({ id: 'S-0', action: 'remove' }, { id: 'S-2', action: 'remove' }),
    charges: ids.map((id) => ({ id, type: 'cut', base: 0 })),
    floorExtra: [0, 0, 0, 0, 0, 0],
  };
}

export const emptyPlan = (goal, storeys) => ({ goal, prep: [], charges: [], floorExtra: Array(storeys).fill(0) });

export const LEVELS = [
  {
    id: 'harbour',
    name: 'Harbour House',
    blurb: 'Six floors of concrete frame, a stiff core off centre, a bakery next door.',
    building: getBuilding,
    floors: ['ground floor', '1st floor', '2nd floor', '3rd floor', '4th floor', '5th floor'],
    // who suffers from broken windows, and what lies in front of the building (+z)
    neighbour: 'bakery',
    front: 'car park',
    mentor: 'Marta',
    // game money
    prices: { wrap: 100, screen: 1500, water: 800, window: 250, dust: 2000, damage: 9000, bet: 40, extraRound: 5000, ball: 1000 },
    jobs: [
      {
        id: 'footprint', goal: 'footprint', title: 'Fold it in', client: 'Harbour Estate Office', place: 'Harbour House, empty since May',
        brief: 'Bring it down inside its own outline. The bakery next door stays open.',
        wish: 'Spend no more than 46,000.', wishMet: (m) => m.spent <= 46000,
        budget: 52000, fee: 9000, need: 85, // share of the weight that has to end in the zone
        // the taught job: it starts with a finished bad plan; the player only changes the order
        taught: { plan: harbourFirstPlan, follow: { storey: 2, extra: 0.3 }, ownCharges: 16 },
        hints: {
          try: 'My nephew made this: all charges at once. Try it on the model.',
          street: 'Down, yes. But look at the street.',
          floors: 'Now you. What holds it up? Take the top floors off.',
          loads: 'Which columns work hardest? Switch on the load view.',
          column: 'Click the hottest column.',
          order: 'My nephew’s charges are still there, all at 0.0. Only change the order.',
          stroke: 'One stroke: start in the middle, drag outwards.',
          learned: 'Same charges, other order, other fall. Now it is your turn.',
          own: 'Your own charges now. Start in the middle of the ground floor',
        },
      },
      {
        id: 'carpark', goal: 'carpark', title: 'Lay it in the car park', client: 'Harbour Estate Office', place: 'The same building, a second yard behind it',
        brief: 'Lay it over towards the front, into the empty car park.',
        wish: 'Use at most 16 charges.', wishMet: (m) => m.charges <= 16,
        budget: 32000, fee: 14000, need: 65,
      },
    ],
  },
];
export const findLevel = (id) => LEVELS.find((l) => l.id === id) ?? LEVELS[0];
