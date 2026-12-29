// The odd buildings: a mushroom, a pyramid on its tip, a giant T. Their contracts with all texts.
import { getBuilding, levelExamples } from '../sim/index.js';

const prices = { wrap: 100, screen: 1500, water: 800, window: 600, dust: 2000, damage: 9000, bet: 40, extraRound: 5000, ball: 1000 };
const on = (ids) => ids.split(' ').map((id) => `${id}-0`);
/** a plan of the simulation as the game keeps it (as fromSim of levels.js, which imports this file) */
const desk = ({ goal, prep, charges }, storeys) => ({ goal, prep: prep.map((o) => ({ ...o })), charges: charges.map((c) => ({ id: c.id, type: c.type, base: c.delay })), floorExtra: Array(storeys).fill(0) });
function odd(id, { job, ...level }) {
  const building = () => getBuilding(level.house), b = building(), goal = b.goals[job.goal];
  const { house, ...rest } = level;
  return { id, building, floors: b.grid.names, front: 'front', mentor: 'Marta', prices, ...rest,
    jobs: [{ need: goal.two, maxHeightPct: goal.pile * 100, start: () => desk(levelExamples[house][job.goal].bad, b.grid.storeys), waveMode: 'along', ...job }] };
}

export const ODD = [
  odd('mushroom', {
    house: 'the-mushroom', name: 'The Mushroom',
    blurb: 'A wide red cap on a thin stem, nine floors high. Nine columns at the foot carry all of it.',
    neighbour: 'hotel',
    unlock: { key: 'harbour:footprint', minStars: 1, text: 'Win the goal star of Harbour House job 1 to open.' },
    job: {
      id: 'footprint', goal: 'footprint', title: 'Pick the mushroom',
      client: 'Mr. Fungi, who had it built in 1971', place: 'The Mushroom, between a hotel and a bank',
      brief: 'Bring it down on its own shadow. The hotel and the bank stay whole.',
      wish: 'Use at most 6 charges.', wishMaxCharges: 6, wishMet: (m) => m.charges <= 6,
      budget: 20000, fee: 16000,
      spots: ['C5 D5 E5', 'C4 D4 E4'].map(on),
      intro: 'All that weight on nine columns. It will not take much. But where does the cap go?',
      hintNotes: [
        'Only the stem touches the ground. The columns in the cap can stay as they are.',
        'All nine at the same moment: the cap slams down flat and bursts to all sides.',
        'Take the front row first, then the middle row. The back row breaks by itself, a moment later.',
      ],
    },
  }),
  odd('pyramid', {
    house: 'the-pyramid', name: 'Upside-down Pyramid',
    blurb: 'A library that stands on its tip. Every floor is wider than the one under it.',
    neighbour: 'cinema',
    unlock: { key: 'mushroom:footprint', minStars: 1, text: 'Win the goal star of The Mushroom to open.' },
    job: {
      id: 'footprint', goal: 'footprint', title: 'On its tip',
      client: 'Mrs. Pham, city library', place: 'The old library, between a cinema and a school',
      brief: 'Bring it down on its own ground. Almost nothing may roll out of the yellow zone.',
      wish: 'Use at most 6 charges.', wishMaxCharges: 6, wishMet: (m) => m.charges <= 6,
      budget: 20000, fee: 20000,
      spots: ['D3 D4 D5', 'E3 E4 E5'].map(on),
      intro: 'It is widest at the top. So the top is what lands on the edge of the zone.',
      hintNotes: [
        'The nine columns of the tip carry everything. You need no others.',
        'If it drops flat, the wide floors burst at their edges.',
        'Start at one end of the tip, then the middle. The other end breaks by itself, and the long floors fold down one side after the other.',
      ],
    },
  }),
  odd('bigt', {
    house: 'the-t', name: 'The Big T',
    blurb: 'A slim tower with a long bar on top, thirteen floors. The arms hang ten metres out over nothing.',
    neighbour: 'left row of houses',
    unlock: { key: 'pyramid:footprint', minStars: 1, text: 'Win the goal star of Upside-down Pyramid to open.' },
    job: {
      id: 'front', goal: 'front', title: 'Dot the T',
      client: 'Tanaka and Tern, architects', place: 'The Big T, between two rows of houses',
      brief: 'Lay it down to the front, between the two rows of houses. The arms must not touch them.',
      wish: 'Use at most 9 charges.', wishMaxCharges: 9, wishMet: (m) => m.charges <= 9,
      budget: 22000, fee: 26000,
      spots: ['D4 E4 F4', 'D3 E3 F3', 'D2 E2 F2'].map(on),
      intro: 'A tree with all its branches at the top. Make it fall straight to the front.',
      hintNotes: [
        'It falls to the side that loses its columns first.',
        'Take the front row first, then row by row to the back. Give left and right the same number, or it turns.',
        'The back row can stay: it bends like a hinge.',
      ],
    },
  }),
];
