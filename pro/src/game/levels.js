// The level table: everything that belongs to one building and its contracts. A new building (same data format as
// src/sim) is a new entry here; the interface code knows nothing about any of them.
import { examples, getBuilding, levelExamples } from '../sim/index.js';
import { DRUM } from './drum.js';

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
        spots: ['C2-0', 'C3-0', 'K1-0', 'K2-0'], // so many charges are asked for, and where Marta would put them, in her order
        // the taught job
        taught: { plan: () => fromSim(examples.allAtOnce, harbour().grid.storeys), ownCharges: 16 },
        hints: {
          try: 'My nephew made this: all charges at once. Fire it and see what happens.',
          street: 'Down, yes. But look at the street.',
          floors: 'Now you. What holds it up? Take the top floors off.',
          loads: 'Which columns work hardest? Switch on the load view.',
          column: 'Click the hottest column.',
          order: 'My nephew’s charges are still there, all at 0.0. Only change the order.',
          stroke: 'Click the middle: the blast starts there and runs outwards.',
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
        budget: 52000, fee: 15000, need: need(brick(), 'footprint'), maxHeightPct: brick().goals.footprint.pile * 100,
        start: () => fromSim(levelExamples['brick-house'].footprint.bad, brick().grid.storeys),
        startNote: 'On the desk lies the plan of the firm before you. They fired it: six charges, and the house did not even notice. Find out why, and do it better.',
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
        // the plan that lies on the desk costs 53,600: it has to be fireable
        budget: 60000, fee: 12000, need: need(pencil(), 'strip'), maxHeightPct: pile(pencil(), 'strip'),
        start: () => fromSim(levelExamples['pencil-office'].strip.bad, pencil().grid.storeys),
        startNote: 'On the desk lies the good plan of the Brick House, copied to the tower: middle first, two floors. Fire it, or do better.',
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
        start: () => fromSim(levelExamples['pencil-office'].sections.bad, pencil().grid.storeys),
        intro: 'It is 77 metres long. The strip is not. So make it shorter while it falls.',
        hintNotes: [
          'One hinge on the ground floor: the whole length lands on the depot. You need two hinges.',
          'Cut the 5th, 6th or 7th floor first. Wait two seconds. Then cut the ground floor.',
          'Weaken the core only on the ground floor. On the upper cut an untouched core wall takes two charges.',
        ],
        waveMode: 'along', rowStep: 0.6, cuts: [6, 0], wait: 2,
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
        start: () => fromSim(levelExamples['glass-tower']['sections-down'].bad, glass().grid.storeys),
        startNote: 'On the desk lies the good plan of the Pencil Office: one notch on the ground floor. Fire it, or do better.',
        intro: 'One hundred and fifty metres. Where does it break? Only where you tell it to.',
        hintNotes: [
          'Switch on the load view. Some floors stay pale: there a belt helps. A cut there does little.',
          'A belt stops the collapse. Cut one floor in each part: above the upper belt, between the belts, and the ground floor.',
          'The top part first, then one second to the next. On each floor the middle first. The corner columns break without your help.',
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
        start: () => fromSim(levelExamples['glass-tower'].gap.bad, glass().grid.storeys),
        intro: 'The park is 75 metres long. The tower is not. Fold it.',
        hintNotes: [
          'One notch on the ground floor: the top lands on the boat house.',
          'Make a notch above the upper belt first. Three seconds later one on the ground floor. Both to the front, the back row stays.',
          'More cuts make shorter pieces, and those often fall at the foot of the tower. Two cuts are enough.',
        ],
        waveMode: 'along', rowStep: 0.5, cuts: [16, 0], wait: 3,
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
        start: () => fromSim(levelExamples['old-street'].row.bad, street().grid.storeys),
        startNote: 'A quick plan is on the desk: six charges in the Hat Shop, nothing else. Fire it, or do better.',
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
        start: () => fromSim(levelExamples['old-theatre'].yard.bad, theatre().grid.storeys),
        startNote: 'A quick plan is on the desk: the back wall goes first, and two props hold the front. Fire it, or do better.',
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
        start: () => fromSim(levelExamples['old-theatre'].workshop.bad, theatre().grid.storeys),
        startNote: 'The plan on the desk is made for a long yard: back wall first, then row by row to the front.',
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
];
/** The training house stands in no city and gives no stars that count. Its steps: training.js */
export const TRAINING = {
  id: 'training', name: 'Training yard', building: () => getBuilding('training-house'), floors: ['ground floor', '1st floor', '2nd floor'], neighbour: 'hut', front: 'yard gate', mentor: 'Marta', training: true,
  prices: { wrap: 0, screen: 0, water: 0, window: 0, dust: 0, damage: 5000, bet: 0, extraRound: 0, ball: 0 },
  jobs: [{ id: 'fold', goal: 'footprint', title: 'Training', client: 'Marta', place: 'Training yard', brief: '', wish: '', wishMaxSpent: 15000, wishMet: (m) => m.spent <= 15000, budget: 20000, fee: 0, need: need(getBuilding('training-house'), 'footprint') }],
};
export const findLevel = (id) => (id === TRAINING.id ? TRAINING : LEVELS.find((l) => l.id === id) ?? LEVELS[0]);
