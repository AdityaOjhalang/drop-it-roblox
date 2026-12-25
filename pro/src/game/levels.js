// The level table: everything that belongs to one building and its contracts. A new building (same data format as
// src/sim) is a new entry here; the interface code knows nothing about any of them.
import { examples, getBuilding, levelExamples } from '../sim/index.js';

const harbour = () => getBuilding('harbour-house');
const brick = () => getBuilding('brick-house');
// the share of the weight that has to end in the zone: what the building itself asks for two stars
const need = (b, goal) => b.goals[goal].two;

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
        wish: 'Spend no more than 24,000.', wishMaxSpent: 24000, wishMet: (m) => m.spent <= 24000,
        budget: 40000, fee: 9000, need: need(harbour(), 'footprint'),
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
        wish: 'Use at most 12 charges.', wishMaxCharges: 12, wishMet: (m) => m.charges <= 12,
        budget: 32000, fee: 14000, need: need(harbour(), 'carpark'),
      },
    ],
  },
  {
    id: 'brick',
    name: 'Brick House',
    blurb: 'Twelve floors of brick flats. No columns: walls carry. A long wall and a cross wall look the same from inside.',
    building: brick,
    floors: brick().grid.names,
    neighbour: 'music school',
    front: 'balcony side',
    mentor: 'Marta',
    unlock: { key: 'harbour:footprint', minStars: 1, text: 'Win the goal star of Harbour House job 1 to open.' },
    prices: { wrap: 100, screen: 1500, water: 800, window: 600, dust: 2000, damage: 9000, bet: 40, extraRound: 5000, ball: 1000 },
    jobs: [
      {
        id: 'footprint', goal: 'footprint', title: 'Between two neighbours',
        client: 'Mrs. Okafor, head of the music school',
        place: 'Brick House, twelve floors of flats',
        brief: 'Bring it down on its own ground. Lessons go on in the school on the left, and the corner shop stays whole.',
        wish: 'Use at most 24 charges.', wishMaxCharges: 24, wishMet: (m) => m.charges <= 24,
        budget: 52000, fee: 15000, need: need(brick(), 'footprint'), maxHeightPct: brick().goals.footprint.pile * 100,
        start: () => fromSim(levelExamples['brick-house'].footprint.bad, brick().grid.storeys),
        startNote: 'On the desk lies the plan of the firm before you. They fired it: six charges, and the house did not even notice. Find out why, and do it better.',
        intro: 'No columns in here. So who does the work?',
        hintNotes: [
          'Not every wall carries. Switch on the load view and look which walls glow.',
          'The walls across the house carry the floors. The long ones only divide rooms.',
          'Middle first, ends last. Weaken the core on every floor, or it stays a tall block.',
        ],
        waveMode: 'start',
      },
      {
        id: 'away', goal: 'away', title: 'Lean away from the school',
        client: 'Mrs. Okafor again',
        place: 'The same house, empty lot on the right',
        brief: 'The corner shop has moved out. Lay the house to the right, onto its empty lot. Nothing may fall towards the school.',
        wish: 'Use at most 10 charges.', wishMaxCharges: 10, wishMet: (m) => m.charges <= 10,
        budget: 30000, fee: 18000, need: need(brick(), 'away'),
        intro: 'Last time the middle went first. Is that still what you want?',
        hintNotes: [
          'A house leans to the side that loses its walls first.',
          'Start at the right end. Then wall by wall to the left, half a second apart.',
          'Leave the left end wall alone: it is the hinge. And an untouched core wall needs two charges, a weakened one only one.',
        ],
        waveMode: 'along',
      },
    ],
  },
];
export const findLevel = (id) => LEVELS.find((l) => l.id === id) ?? LEVELS[0];
