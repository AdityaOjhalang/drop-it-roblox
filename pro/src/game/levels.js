// The level table: everything that belongs to one building and its contracts. A new building (same data format as
// src/sim) is a new entry here; the interface code knows nothing about any of them.
import { examples, getBuilding, levelExamples } from '../sim/index.js';
import { DRUM } from './drum.js';
import { ODD } from './odd.js';
import { guest } from './surprise.js';

const harbour = () => getBuilding('harbour-house');
const brick = () => getBuilding('brick-house');
const pencil = () => getBuilding('pencil-office');
const glass = () => getBuilding('glass-tower');
const street = () => getBuilding('old-street');
const theatre = () => getBuilding('old-theatre');
const pile = (b, goal) => b.goals[goal].pile * 100;
// the share of the weight that has to end in the zone: what the building itself asks for two stars
const need = (b, goal) => b.goals[goal].two;

/** A plan of the simulation (delays) as the game keeps it (a time from the brush plus a time per floor). */
export const fromSim = (p, storeys) => ({ goal: p.goal, prep: p.prep.map((o) => ({ ...o })), charges: p.charges.map((c) => ({ id: c.id, type: c.type, base: c.delay })), floorExtra: Array(storeys).fill(0) });

export const emptyPlan = (goal, storeys) => ({ goal, prep: [], charges: [], floorExtra: Array(storeys).fill(0) });

/** 'A4 B4' on this storey */
const on = (storey, ids) => ids.split(' ').map((id) => `${id}-${storey}`);

// spots: one way that reaches the goal, one entry for each number; what goes off together stands together. The desk asks for so many charges.
// first: the charges alone are not enough; the desk says what to prepare
// start: a plan that fails, for the tests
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
        spots: ['K1-0', 'K2-0', 'E1-0', 'E4-0', 'D1-0', 'D4-0'], // so many charges are asked for, and where Marta would put them, in her order. The stairs and the columns around them: it falls in any order, 3 s after the first bang
        // the first job: Marta says where to press. plan: a bad one, for the tests
        taught: { plan: () => fromSim(examples.allAtOnce, harbour().grid.storeys) },
      },
      {
        id: 'carpark', goal: 'carpark', title: 'Lay it in the car park', client: 'Harbour Estate Office', place: 'The same building, a second yard behind it',
        brief: 'Lay it over towards the front, into the empty car park.',
        wish: 'Use at most 12 charges.', wishMaxCharges: 12, wishMet: (m) => m.charges <= 12,
        budget: 32000, fee: 14000, need: need(harbour(), 'carpark'),
        spots: ['A4-0', 'B4-0', 'C4-0', 'D4-0', 'E4-0', 'F4-0', 'A3-0', 'F3-0', 'K2-0', 'K1-0'],
        intro: 'It falls to the side that loses its columns. So clear the whole front row, then the stairs.',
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
        wish: 'Spend no more than 23,500.', wishMaxSpent: 23500, wishMet: (m) => m.spent <= 23500,
        budget: 52000, fee: 15000, need: need(brick(), 'footprint'), maxHeightPct: 36,
        spots: [on(0, 'WC2 WD2 K1 K2'), on(0, 'WB1 WB2 WE1 WE2')],
        start: () => fromSim(levelExamples['brick-house'].footprint.bad, brick().grid.storeys),
        intro: 'No columns in here. So who does the work?',
        hintNotes: [
          'Not every wall carries. Switch on the load view and look which walls glow.',
          'The walls across the house carry the floors. The long ones only divide rooms.',
          'Middle first, ends last. A strong core stays up as a tall block. But every core you weaken costs money: which floors get crushed anyway?',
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
        spots: [on(0, 'WF1 WF2'), on(0, 'WE1 WE2'), on(0, 'K1 K2'), on(0, 'WD2'), on(0, 'WC2'), on(0, 'WB1 WB2')],
        intro: 'Last time the middle went first. Is that still what you want?',
        hintNotes: [
          'A house leans to the side that loses its walls first.',
          'Start at the right end. Then wall by wall to the left, each with its own number.',
          'Leave the left end wall alone: it is the hinge. And an untouched core wall needs two charges, a weakened one only one.',
        ],
        waveMode: 'along',
      },
    ],
  },
  {
    id: 'pencil',
    name: 'Pencil Office',
    blurb: 'A narrow tower, 24 floors, 77 m high. Too tall to fold: choose the floors you cut.',
    building: pencil,
    floors: pencil().grid.names,
    neighbour: 'houses',
    front: 'strip',
    mentor: 'Marta',
    unlock: { key: 'brick:footprint', minStars: 1, text: 'Win the goal star of Brick House job 1 to open.' },
    prices: { wrap: 100, screen: 1500, water: 800, window: 600, dust: 2000, damage: 9000, bet: 40, extraRound: 5000, ball: 1000 },
    jobs: [
      {
        id: 'strip', goal: 'strip', title: 'Like a tree',
        client: 'Mr. Lindqvist, city roads office',
        place: 'Pencil Office, two streets and a long empty strip',
        brief: 'Lay the tower down along the strip, between the two streets.',
        wish: 'Use at most 10 charges.', wishMaxCharges: 10, wishMet: (m) => m.charges <= 10,
        budget: 60000, fee: 12000, need: need(pencil(), 'strip'), maxHeightPct: pile(pencil(), 'strip'),
        first: 'The core is too strong. Weaken it and cut the stairs on the ground floor first.',
        spots: [on(0, 'A4 B4 C4 D4'), on(0, 'A3 D3 K2'), on(0, 'A2 D2 K1')],
        start: () => fromSim(levelExamples['pencil-office'].strip.bad, pencil().grid.storeys),
        intro: 'Straight down? The rubble would sit on its own feet. They want it on the strip.',
        hintNotes: [
          'A tree falls to the side where you cut the notch.',
          'Take the front row first, then row by row to the back. The back row stays: it is the hinge.',
          'The lower the hinge, the more comes down. A hinge on the 3rd floor leaves three floors standing.',
        ],
        waveMode: 'along', rowStep: 0.6, cuts: [0],
      },
      {
        id: 'sections', goal: 'sections', title: 'Too long for the gap',
        client: 'Mr. Lindqvist again',
        place: 'The same tower, a tram depot on the far end of the strip',
        brief: 'Same tower, shorter strip. Do not touch the depot.',
        wish: 'Use at most 22 charges.', wishMaxCharges: 22, wishMet: (m) => m.charges <= 22,
        budget: 40000, fee: 26000, need: need(pencil(), 'sections'), maxHeightPct: pile(pencil(), 'sections'),
        spots: [5, 0].flatMap((s) => [on(s, 'A4 B4 C4 D4'), on(s, 'A3 D3 K2'), on(s, 'A2 D2 K1')]),
        start: () => fromSim(levelExamples['pencil-office'].sections.bad, pencil().grid.storeys),
        intro: 'It is 77 metres long. The strip is not. So make it shorter while it falls.',
        hintNotes: [
          'One hinge on the ground floor: the whole length lands on the depot. You need two hinges.',
          'Cut the 5th, 6th or 7th floor first. Then cut the ground floor.',
          'Weaken the core only on the ground floor. On the upper cut an untouched core wall takes two charges.',
        ],
        waveMode: 'along', rowStep: 0.6, cuts: [6, 0], wait: 1,
      },
    ],
  },
  {
    id: 'glass',
    name: 'Glass Tower',
    blurb: 'A glass tower, 44 floors, 150 m high. Two stiff belts hold it together. Find them first.',
    building: glass,
    floors: glass().grid.names,
    neighbour: 'office block',
    front: 'park',
    mentor: 'Marta',
    unlock: { key: 'pencil:strip', minStars: 1, text: 'Win the goal star of Pencil Office job 1 to open.' },
    prices: { wrap: 100, screen: 1500, water: 800, window: 600, dust: 2000, damage: 9000, bet: 40, extraRound: 5000, ball: 1000 },
    jobs: [
      {
        id: 'square', goal: 'sections-down', title: 'One piece at a time',
        client: 'Ms. Adeyemi, city square office',
        place: 'Glass Tower, office blocks left and right',
        brief: 'Bring it down on its own square. On Monday people work in the office blocks next to it: they stay whole.',
        wish: 'Use at most 30 charges.', wishMaxCharges: 30, wishMet: (m) => m.charges <= 30,
        budget: 60000, fee: 30000, need: need(glass(), 'sections-down'), maxHeightPct: pile(glass(), 'sections-down'),
        spots: [16, 10, 0].flatMap((s) => [on(s, 'K1 K2'), on(s, 'A2 A3 B1 B4 C1 C4 D2 D3')]),
        start: () => fromSim(levelExamples['glass-tower']['sections-down'].bad, glass().grid.storeys),
        intro: 'One hundred and fifty metres. Where does it break? Only where you tell it to.',
        hintNotes: [
          'Switch on the load view. Some floors stay pale: there a belt helps. A cut there does little.',
          'A belt stops the collapse. Cut one floor in each part: above the upper belt, between the belts, and the ground floor.',
          'The top part first, then the next. On each floor the middle first. The corner columns break without your help.',
        ],
        waveMode: 'start', cuts: [16, 10, 0], wait: 1,
      },
      {
        id: 'park', goal: 'gap', title: 'Half a park',
        client: 'Mr. Brandt, parks office',
        place: 'The same tower, a park in front of it and a boat house at its end',
        brief: 'Lay the tower into the park. The park is only half as long as the tower. Do not touch the boat house.',
        wish: 'Use at most 18 charges.', wishMaxCharges: 18, wishMet: (m) => m.charges <= 18,
        budget: 40000, fee: 34000, need: need(glass(), 'gap'), maxHeightPct: pile(glass(), 'gap'),
        spots: [on(16, 'A4 B4 C4 D4'), on(16, 'A3 D3'), on(16, 'A2 D2 K1'), on(16, 'K2'), on(0, 'A4 B4 C4 D4'), on(0, 'A3 D3'), on(0, 'K1'), on(0, 'K2')],
        start: () => fromSim(levelExamples['glass-tower'].gap.bad, glass().grid.storeys),
        intro: 'The park is 75 metres long. The tower is not. Fold it.',
        hintNotes: [
          'One notch on the ground floor: the top lands on the boat house.',
          'Make a notch above the upper belt first. Then one on the ground floor. Both to the front, the back row stays.',
          'More cuts make shorter pieces, and those often fall at the foot of the tower. Two cuts are enough.',
        ],
        waveMode: 'along', rowStep: 0.5, cuts: [16, 0], wait: 1,
      },
    ],
  },
  {
    id: 'street',
    name: 'The Old Street',
    blurb: 'Four empty old houses in a row, and a bakery at the end. There is money for only one or two of them. Let the houses do the rest.',
    building: street,
    floors: street().grid.names,
    neighbour: 'bakery',
    front: 'street',
    mentor: 'Marta',
    unlock: { key: 'glass:square', minStars: 1, text: 'Win the goal star of Glass Tower job 1 to open.' },
    prices: { wrap: 100, screen: 1500, water: 800, window: 600, dust: 2000, damage: 9000, bet: 40, extraRound: 5000, ball: 1000 },
    jobs: [
      {
        id: 'row', goal: 'row', title: 'One takes the next',
        client: 'Mr. Bruno, baker',
        place: 'The old street, four empty houses and his bakery at the right end',
        brief: 'Bring down all four houses. There is money for charges in two of them. The bakery stays open.',
        wish: 'Spend at most 16,000.', wishMaxSpent: 16000, wishMet: (m) => m.spent <= 16000,
        budget: 20000, fee: 36000, need: need(street(), 'row'), maxHeightPct: pile(street(), 'row'),
        first: 'One house is too firm: the push ends there. Weaken its walls first.',
        spots: ['N1 N2', 'P1 P2', 'Q1 Q2', 'D1 D2', 'C1 C2', 'B1 B2'].map((l) => on(0, l)),
        start: () => fromSim(levelExamples['old-street'].row.bad, street().grid.storeys),
        intro: 'They stand close together. Let one house push the next.',
        hintNotes: [
          'A house falls to the side that loses its supports first. Leave the last row whole: it is the hinge.',
          'Look inside and compare the four houses. One ground floor works much less than the others: that house is firm. Weaken it, or the push ends there.',
          'Push from both ends towards the middle. Then nothing falls on the bakery.',
        ],
        waveMode: 'along', per: 0.17, ends: 2, firm: 2,
        secret: {
          met: ({ plan, houses }) => plan.charges.every((c) => 'NPQR'.includes(c.id[0])) && houses.slice(0, 3).every((h, k) => h.cause === k + 1),
          text: 'One house, six small bangs, and the whole street lay down, one after the other, away from the bakery. I have done this for thirty years, and today I just stood there and watched. Thank you for that.',
        },
      },
      {
        id: 'one', goal: 'one', title: 'One push',
        client: 'Mr. Bruno again',
        place: 'The same street, the bakery at the left end',
        brief: 'Bring down all four houses. There is money for charges in one of them only. Nothing may fall on the bakery.',
        wish: 'Spend at most 9,000.', wishMaxSpent: 9000, wishMet: (m) => m.spent <= 9000,
        budget: 10000, fee: 40000, need: need(street(), 'one'), maxHeightPct: pile(street(), 'one'),
        first: 'One house is too firm: the push ends there. Weaken its walls first.',
        spots: ['D1 D2', 'C1 C2', 'B1 B2'].map((l) => on(0, l)),
        intro: 'One push for the whole street. Where do you start, so that the last house hits nobody?',
        hintNotes: [
          'The last house falls the same way as the first one. There must be room on that side.',
          'Start right beside the bakery and push away from it.',
          'One push has to get through three houses. Compare how hard they work, and weaken the firm one before you fire.',
        ],
        waveMode: 'along', per: 0.17, ends: 1, firm: 2,
      },
    ],
  },
  {
    id: 'theatre',
    name: 'The Old Theatre',
    blurb: 'An old, empty theatre. The city keeps the front wall and builds a new house behind it. Everything else must go.',
    building: theatre,
    floors: theatre().grid.names,
    neighbour: 'houses next door',
    front: 'the front wall stays',
    mentor: 'Marta',
    unlock: { key: 'street:row', minStars: 1, text: 'Win the goal star of The Old Street job 1 to open.' },
    prices: { wrap: 100, screen: 1500, water: 800, window: 600, dust: 2000, damage: 9000, bet: 40, extraRound: 5000, ball: 1000 },
    jobs: [
      {
        id: 'yard', goal: 'yard', title: 'The front stays',
        client: 'Mrs. Lund, city architect',
        place: 'The Old Theatre, a long empty yard behind it',
        brief: 'Bring down the whole house behind the front wall. The front wall must stand at the end, whole.',
        wish: 'Spend at most 23,000.', wishMaxSpent: 23000, wishMet: (m) => m.spent <= 23000,
        budget: 28000, fee: 46000, need: 0,
        first: 'The front wall cannot stand alone yet. Cut its ties and set props first.',
        spots: ['A1 B1 C1 D1', 'A2 B2 C2 D2', 'A3 D3', 'A4 B4 C4 D4'].map((l) => on(0, l)),
        start: () => fromSim(levelExamples['old-theatre'].yard.bad, theatre().grid.storeys),
        intro: 'The front wall has to stay. Everything behind it goes.',
        hintNotes: [
          'Steel ties join the front wall to the house. Today they hold it up. When the house falls, they pull it down.',
          'Two bars show how near the front is to falling: now, and when the house goes. Cut ties and set props until both are low.',
          'The house should fall away from the front. The yard is behind the stage.',
        ],
        waveMode: 'along', per: 0.07, order: [0, 0.5, 1, 1.5], spare: ['A', 'D'],
      },
      {
        id: 'workshop', goal: 'workshop', title: 'No room behind',
        client: 'Mrs. Lund again',
        place: 'The Old Theatre, with a workshop close behind the stage',
        brief: 'The front wall must stand at the end, whole. This time a workshop stands close behind the stage. Nothing may fall into it.',
        wish: 'Spend at most 27,000.', wishMaxSpent: 27000, wishMet: (m) => m.spent <= 27000,
        budget: 30000, fee: 52000, need: 0,
        first: 'The front wall cannot stand alone yet. Cut its ties and set props first.',
        spots: ['A3 D3', 'A2 B2 C2 D2', 'A1 B1 C1 D1 A4 B4 C4 D4'].map((l) => on(0, l)),
        start: () => fromSim(levelExamples['old-theatre'].workshop.bad, theatre().grid.storeys),
        intro: 'There is no yard now. The front wall stays, and so does the workshop. So where can it all fall?',
        hintNotes: [
          'The hall is one big empty room. What falls into it hits nobody.',
          'The row that goes first pulls the others towards it.',
          'Rubble spreads to the sides too. Look at the props on strips A and D.',
        ],
        waveMode: 'along', per: 0.07, order: [0.6, 0.3, 0, 0.6], spare: [],
      },
    ],
  },
  DRUM,
  ...ODD,
];
/** The training house stands in no city and gives no stars that count. Its steps: training.js */
export const TRAINING = {
  id: 'training', name: 'Training yard', building: () => getBuilding('training-house'), floors: getBuilding('training-house').grid.names, neighbour: 'hut', front: 'yard gate', mentor: 'Marta', training: true,
  prices: { wrap: 0, screen: 0, water: 0, window: 0, dust: 0, damage: 5000, bet: 0, extraRound: 0, ball: 0 },
  jobs: [{ id: 'fold', goal: 'footprint', title: 'Training', client: 'Marta', place: 'Training yard', brief: '', wish: '', wishMaxSpent: 15000, wishMet: (m) => m.spent <= 15000, budget: 20000, pace: { gap: 0.3 }, fee: 0, need: need(getBuilding('training-house'), 'footprint') }],
};
export const findLevel = (id) => (id === TRAINING.id ? TRAINING : id === 'random' && guest() ? guest() : LEVELS.find((l) => l.id === id) ?? LEVELS[0]);
