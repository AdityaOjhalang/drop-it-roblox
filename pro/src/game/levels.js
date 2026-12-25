// The level table: everything that belongs to one building and its contracts. A new building (same data format as
// src/sim) is a new entry here; the interface code knows nothing about any of them.
import { examples, getBuilding } from '../sim/index.js';

const harbour = () => getBuilding('harbour-house');
// the share of the weight that has to end in the zone: what the building itself asks for two stars
const need = (goal) => harbour().goals[goal].two;

/** A plan of the simulation (delays) as the game keeps it (a time from the brush plus a time per floor). */
export const fromSim = (p, storeys) => ({ goal: p.goal, prep: p.prep.map((o) => ({ ...o })), charges: p.charges.map((c) => ({ id: c.id, type: c.type, base: c.delay })), floorExtra: Array(storeys).fill(0) });

export const emptyPlan = (goal, storeys) => ({ goal, prep: [], charges: [], floorExtra: Array(storeys).fill(0) });

export const LEVELS = [
  {
    id: 'harbour',
    name: 'Harbour House',
    blurb: 'Six floors of concrete frame, a stiff core (the thick walls around the stairs) off centre, a bakery next door.',
    building: harbour,
    floors: ['ground floor', '1st floor', '2nd floor', '3rd floor', '4th floor', '5th floor'],
    // who suffers from broken windows, and what lies in front of the building (+z)
    neighbour: 'bakery',
    front: 'car park',
    mentor: 'Marta',
    // game money (the prices of charges and preparation are the building's own)
    prices: { wrap: 100, screen: 1500, water: 800, window: 600, dust: 2000, damage: 9000, bet: 40, extraRound: 5000, ball: 1000 },
    jobs: [
      {
        id: 'footprint', goal: 'footprint', title: 'Fold it in', client: 'Harbour Estate Office', place: 'Harbour House, empty since May',
        brief: 'Bring it down inside its own outline. The bakery next door stays open.',
        wish: 'Spend no more than 28,000.', wishMaxSpent: 28000, wishMet: (m) => m.spent <= 28000,
        budget: 40000, fee: 9000, need: need('footprint'),
        // the taught job: it starts with a finished bad plan; the player only changes the order
        taught: { plan: () => fromSim(examples.allAtOnce, harbour().grid.storeys), ownCharges: 16 },
        hints: {
          try: 'My nephew made this: all charges at once. Try it on the model.',
          street: 'Down, yes. But look at the street.',
          floors: 'Now you. What holds it up? Take the top floors off.',
          loads: 'Which columns work hardest? Switch on the load view.',
          column: 'Click the hottest column.',
          order: 'My nephew’s charges are still there, all at 0.0. Only change the order.',
          stroke: 'One stroke: start in the middle, drag outwards.',
          learned: 'Same charges, other order, other fall. Now it is your turn.',
          clean: 'Three stars. Now try your own plan, with fewer charges.',
          own: 'Try about 16 charges on the ground floor.',
          weaken: 'Weaken the core (the thick walls around the stairs) first to make it cheaper.',
        },
      },
      {
        id: 'carpark', goal: 'carpark', title: 'Lay it in the car park', client: 'Harbour Estate Office', place: 'The same building, a second yard behind it',
        brief: 'Lay it over towards the front, into the empty car park.',
        wish: 'Use at most 16 charges.', wishMaxCharges: 16, wishMet: (m) => m.charges <= 16,
        budget: 32000, fee: 14000, need: need('carpark'),
      },
    ],
  },
];
export const findLevel = (id) => LEVELS.find((l) => l.id === id) ?? LEVELS[0];
