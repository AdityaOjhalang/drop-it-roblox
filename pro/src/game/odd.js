// The odd buildings: a mushroom, a chair, a pyramid on its tip, an arch, a robot, a zigzag, a T, an hourglass, stairs, a dinosaur, a donut, twins. Their contracts with all texts.
import { getBuilding, levelExamples } from '../sim/index.js';

export const prices = { wrap: 100, screen: 1500, water: 800, window: 600, dust: 2000, damage: 9000, bet: 40, extraRound: 5000, ball: 1000 };
const on = (ids, storey = 0) => ids.split(' ').map((id) => `${id}-${storey}`), first = (l) => on(l);
/** a plan of the simulation as the game keeps it (as fromSim of levels.js, which imports this file) */
const desk = ({ goal, prep, charges }, storeys) => ({ goal, prep: prep.map((o) => ({ ...o })), charges: charges.map((c) => ({ id: c.id, type: c.type, base: c.delay })), floorExtra: Array(storeys).fill(0) });
function odd(id, { job, ...level }) {
  const building = () => getBuilding(level.house), b = building(), goal = b.goals[job.goal];
  const { house, ...rest } = level;
  return { id, odd: true, building, floors: b.grid.names, front: 'front', mentor: 'Marta', prices, ...rest,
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
      spots: ['C5 D5 E5', 'C4 D4 E4'].map(first),
      intro: 'All that weight on nine columns. It will not take much. But where does the cap go?',
      hintNotes: [
        'Only the stem touches the ground. The columns in the cap can stay as they are.',
        'All nine at the same moment: the cap slams down flat and bursts to all sides.',
        'Take the front row first, then the middle row. The back row breaks by itself, a moment later.',
      ],
    },
  }),
  odd('chair', {
    house: 'the-chair', name: 'The Giant Chair',
    blurb: 'A furniture shop in the shape of its best chair. Four legs, a red seat, a high back.',
    neighbour: 'bakery',
    unlock: { key: 'harbour:footprint', minStars: 1, text: 'Win the goal star of Harbour House job 1 to open.' },
    job: {
      id: 'front', goal: 'front', title: 'Do not lean back',
      client: 'Mr. Stool, furniture', place: 'The Giant Chair, between a bakery and a museum',
      brief: 'Tip the chair over to the front, away from its own back.',
      wish: 'Use at most 12 charges.', wishMaxCharges: 12, wishMet: (m) => m.charges <= 12,
      budget: 24000, fee: 18000,
      spots: ['A5 B5 D5 E5', 'A4 B4 D4 E4', 'A2 B2 D2 E2'].map(first),
      intro: 'Everybody has fallen off a chair. Today the chair falls.',
      hintNotes: [
        'A chair tips to the side where its legs give way first.',
        'Both front legs go first, each with both its rows. Then the front of the back legs.',
        'The last row stays. It is the hinge the chair turns on.',
      ],
    },
  }),
  odd('pyramid', {
    house: 'the-pyramid', name: 'Upside-down Pyramid',
    blurb: 'A library that stands on its tip. Every floor is wider than the one under it.',
    neighbour: 'cinema',
    unlock: { key: 'harbour:footprint', minStars: 1, text: 'Win the goal star of Harbour House job 1 to open.' },
    job: {
      id: 'footprint', goal: 'footprint', title: 'On its tip',
      client: 'Mrs. Pham, city library', place: 'The old library, between a cinema and a school',
      brief: 'Bring it down on its own ground. Almost nothing may roll out of the yellow zone.',
      wish: 'Use at most 6 charges.', wishMaxCharges: 6, wishMet: (m) => m.charges <= 6,
      budget: 20000, fee: 20000,
      spots: ['D3 D4 D5', 'E3 E4 E5'].map(first),
      intro: 'It is widest at the top. So the top is what lands on the edge of the zone.',
      hintNotes: [
        'The nine columns of the tip carry everything. You need no others.',
        'If it drops flat, the wide floors burst at their edges.',
        'Start at one end of the tip, then the middle. The other end breaks by itself, and the long floors fold down one side after the other.',
      ],
    },
  }),
  odd('arch', {
    house: 'the-arch', name: 'The Arch',
    blurb: 'A gate for a road that was never built. The bridge in the middle hangs from both sides.',
    neighbour: 'station',
    unlock: { key: 'harbour:footprint', minStars: 1, text: 'Win the goal star of Harbour House job 1 to open.' },
    job: {
      id: 'footprint', goal: 'footprint', title: 'Both legs at once',
      client: 'Ms. Gates, road office', place: 'The Arch, between a station and a post office',
      brief: 'Bring the arch down on its own ground. If one leg goes first, it falls on the neighbour.',
      wish: 'Use at most 12 charges.', wishMaxCharges: 12, wishMet: (m) => m.charges <= 12,
      budget: 24000, fee: 22000,
      spots: ['C1 C2 C3 G1 G2 G3', 'B1 B2 B3 H1 H2 H3'].map(first),
      intro: 'Two legs. Think of what you do when somebody kicks only one of yours.',
      hintNotes: [
        'Give the left leg and the right leg the same numbers.',
        'The columns beside the gap go first. Then both legs lean towards each other.',
        'The outer columns can stay. The falling bridge pulls them in.',
      ],
    },
  }),
  odd('robot', {
    house: 'the-robot', name: 'The Robot',
    blurb: 'A toy factory with a face. It has looked down on the town for forty years.',
    neighbour: 'toy shop',
    unlock: { key: 'harbour:footprint', minStars: 1, text: 'Win the goal star of Harbour House job 1 to open.' },
    job: {
      id: 'front', goal: 'front', title: 'Face down',
      client: 'Dr. Bolt, toy factory', place: 'The Robot, a toy shop and an arcade beside it',
      brief: 'Lay the robot on its face, to the front, between the toy shop and the arcade.',
      wish: 'Use at most 8 charges.', wishMaxCharges: 8, wishMet: (m) => m.charges <= 8,
      budget: 20000, fee: 26000,
      spots: ['C3 D3 F3 G3', 'C2 D2 F2 G2'].map(first),
      intro: 'It looks at me. Does it look at you too?',
      hintNotes: [
        'It stands on two thin legs. Both must bend at the same moment, or it turns.',
        'Front of both legs first, then the middle. The back of the legs stays and bends like knees.',
        'One leg first: it falls sideways into the toy shop.',
      ],
    },
  }),
  odd('zigzag', {
    house: 'the-zigzag', name: 'The Zigzag',
    blurb: 'Six blocks in six colours, each one pushed to the other side. Nobody knows why it stands.',
    neighbour: 'pool',
    unlock: { key: 'harbour:footprint', minStars: 1, text: 'Win the goal star of Harbour House job 1 to open.' },
    job: {
      id: 'footprint', goal: 'footprint', title: 'Which way now?',
      client: 'Mr. Wobble, architect', place: 'The Zigzag, between a pool and a library',
      brief: 'Bring it down on its own ground. It would love to fall into the library.',
      wish: 'Use at most 12 charges.', wishMaxCharges: 12, wishMet: (m) => m.charges <= 12,
      budget: 24000, fee: 26000,
      spots: ['A1 A2 A3 A4', 'B1 B2 B3 B4', 'C1 C2 C3 C4'].map(first),
      intro: 'I drew it on paper to see where the weight is. Then I drew it again.',
      hintNotes: [
        'The second block hangs out to the right. So the house already wants to go to the right.',
        'Start on the left. Then the lean to the left and the weight on the right cancel each other.',
        'The last row on the right can stay.',
      ],
    },
  }),
  odd('bigt', {
    house: 'the-t', name: 'The Big T',
    blurb: 'A slim tower with a long bar on top, thirteen floors. The arms hang ten metres out over nothing.',
    neighbour: 'left row of houses',
    unlock: { key: 'harbour:footprint', minStars: 1, text: 'Win the goal star of Harbour House job 1 to open.' },
    job: {
      id: 'front', goal: 'front', title: 'Dot the T',
      client: 'Tanaka and Tern, architects', place: 'The Big T, between two rows of houses',
      brief: 'Lay it down to the front, between the two rows of houses. The arms must not touch them.',
      wish: 'Use at most 9 charges.', wishMaxCharges: 9, wishMet: (m) => m.charges <= 9,
      budget: 22000, fee: 26000,
      spots: ['D4 E4 F4', 'D3 E3 F3', 'D2 E2 F2'].map(first),
      intro: 'A tree with all its branches at the top. Make it fall straight to the front.',
      hintNotes: [
        'It falls to the side that loses its columns first.',
        'Take the front row first, then row by row to the back. Give left and right the same number, or it turns.',
        'The back row can stay: it bends like a hinge.',
      ],
    },
  }),
  odd('hourglass', {
    house: 'the-hourglass', name: 'The Hourglass',
    blurb: 'Wide at the bottom, wide at the top, and almost nothing in between.',
    neighbour: 'clock shop',
    unlock: { key: 'harbour:footprint', minStars: 1, text: 'Win the goal star of Harbour House job 1 to open.' },
    job: {
      id: 'footprint', goal: 'footprint', title: 'Time is up',
      client: 'Mrs. Sands, clock maker', place: 'The Hourglass, between a clock shop and a tea house',
      brief: 'Bring down all of it on its own ground. The top half alone does not count.',
      wish: 'Use at most 18 charges.', wishMaxCharges: 18, wishMet: (m) => m.charges <= 18,
      budget: 32000, fee: 34000,
      spots: [on('C3', 3), on('B2 B3 B4 C2 C4 D2 D3 D4', 3), on('C3'), on('B2 B3 B4 C2 C4 D2 D3 D4')],
      intro: 'Turn it over and you have three more minutes. I would rather have charges.',
      hintNotes: [
        'The waist is thin: nine columns on the 3rd floor carry the whole top.',
        'Only the waist: the top falls, and the bottom half stays. You need the ground floor too.',
        'The waist first. A second later the middle of the ground floor, while the top is on its way down.',
      ],
    },
  }),
  odd('stairs', {
    house: 'the-stairs', name: 'The Staircase',
    blurb: 'Five giant steps, ten floors high, and no door at the top. Built for the view.',
    neighbour: 'lift shop',
    unlock: { key: 'harbour:footprint', minStars: 1, text: 'Win the goal star of Harbour House job 1 to open.' },
    job: {
      id: 'footprint', goal: 'footprint', title: 'Mind the step',
      client: 'Mr. Lifton, who sells lifts', place: 'The Staircase, between a shoe shop and a lift shop',
      brief: 'Bring the stairs down on their own ground. The lift shop stands right behind the high end.',
      wish: 'Use at most 18 charges.', wishMaxCharges: 18, wishMet: (m) => m.charges <= 18,
      budget: 32000, fee: 28000,
      spots: ['D1 D2 D3 E1 E2 E3', 'F1 F2 F3 G1 G2 G3', 'H1 H2 H3 I1 I2 I3'].map(first),
      intro: 'I took the stairs once. There is nothing up there. Not even a chair.',
      hintNotes: [
        'The weight is at the high end. If that goes first, it falls over backwards into the lift shop.',
        'Pull the high end down over its own steps. So the ground under the steps goes first.',
        'Start in the middle of the stairs and walk up to the right. The low steps on the left and the last lines on the right can stay.',
      ],
    },
  }),
  odd('dino', {
    house: 'the-dino', name: 'The Dinosaur',
    blurb: 'A museum in the shape of its oldest guest. The head hangs out over nothing.',
    neighbour: 'flower shop',
    unlock: { key: 'harbour:footprint', minStars: 1, text: 'Win the goal star of Harbour House job 1 to open.' },
    job: {
      id: 'footprint', goal: 'footprint', title: 'Sit!',
      client: 'Prof. Digger, museum', place: 'The Dinosaur, between a museum and a flower shop',
      brief: 'Make it sit down on its own ground. Its head must not land in the flower shop.',
      wish: 'Use at most 10 charges.', wishMaxCharges: 10, wishMet: (m) => m.charges <= 10,
      budget: 20000, fee: 24000,
      spots: ['C1 C2 C3 D1 D2 D3', 'F2 F3 G2 G3'].map(first),
      intro: 'It has looked at those flowers for sixty years. Do not let it have them.',
      hintNotes: [
        'Neck and head pull it to the right. If the front legs go first, it dives into the flowers.',
        'How does a dog sit down? The back goes first.',
        'All of the hind legs at once, then the front legs. The back row of the front legs can stay.',
      ],
    },
  }),
  odd('donut', {
    house: 'the-donut', name: 'The Donut',
    blurb: 'A bakery school, twelve floors high, with a hole where the lift should be.',
    neighbour: 'coffee bar',
    unlock: { key: 'harbour:footprint', minStars: 1, text: 'Win the goal star of Harbour House job 1 to open.' },
    job: {
      id: 'front', goal: 'front', title: 'Icing side down',
      client: 'Mrs. Glaze, bakery school', place: 'The Donut, between a coffee bar and a gym',
      brief: 'Lay it flat to the front, between the coffee bar and the gym. Like on a plate.',
      wish: 'Use at most 13 charges.', wishMaxCharges: 13, wishMet: (m) => m.charges <= 13,
      budget: 22000, fee: 28000,
      spots: ['D3 E3 F3 G3 H3', 'D2 E2 F2 G2 H2', 'E1 F1 G1'].map(first),
      intro: 'They always land on the icing. This time somebody pays for it.',
      hintNotes: [
        'Only the foot of the ring touches the ground: fifteen columns in three rows.',
        'Row by row from the front. If the whole back row stays, the ring breaks and a part of it drops behind.',
        'The back row goes last. Its two outer columns can stay: they hold the ring straight.',
      ],
    },
  }),
  odd('twins', {
    house: 'the-twins', name: 'The Twins',
    blurb: 'Two thin towers that hold hands on the ninth floor. They do everything together.',
    neighbour: 'ice bar',
    unlock: { key: 'harbour:footprint', minStars: 1, text: 'Win the goal star of Harbour House job 1 to open.' },
    job: {
      id: 'right', goal: 'right', title: 'You go first',
      client: 'Ada and Ida, twins', place: 'The Twins, an empty field on the right, an ice bar on the left',
      brief: 'Lay both twins down to the right, into the empty field.',
      wish: 'Use at most 12 charges.', wishMaxCharges: 12, wishMet: (m) => m.charges <= 12,
      budget: 22000, fee: 30000,
      spots: ['H1 H2 H3 I1 I2 I3', 'B1 B2 B3 C1 C2 C3'].map(first),
      intro: 'If one jumps, the other jumps too. Ask any mother.',
      hintNotes: [
        'The bridge is strong. The twin that falls first pulls the other one along.',
        'The right twin goes first. Take its two right lines; the left line bends like a hinge.',
        'Then the same for the left twin, a moment later. The other way round, both fall on the ice bar.',
      ],
    },
  }),
];
