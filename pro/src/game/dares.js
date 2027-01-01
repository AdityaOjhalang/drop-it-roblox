// One dare per building for the chaos mode. It reads only what the fall left behind. Pure, no DOM.
import { medalsOf } from './chaos.js';

const some = (n, what) => `${n} ${what}${n === 1 ? '' : 's'}`, name = (f, id) => f.names[id].replace(/^the | of houses$/gi, '');
// each condition says what is missing, or nothing
const down = (f) => (f.fallen > 90 ? '' : f.fallen < 3 ? 'It still stands.' : `Only ${Math.floor(f.fallen)} % came down.`);
const gold = (f) => (f.medal > 2 ? '' : f.medal ? `Only ${['bronze', 'silver'][f.medal - 1]}.` : 'No medal yet.');
const most = (bombs, toys) => (f) => (f.bombs > bombs ? !bombs ? 'No bombs, please.' : `${some(f.bombs, 'bomb')}: too many.` : f.toys > toys ? toys ? `${some(f.toys, 'toy')}: too many.` : 'A toy helped.' : '');
const mega = (f) => most(1, 0)(f) || (f.megas ? '' : 'That was no MEGA.');
const hit = (id) => (f) => (f.hit[id] ? '' : `Nothing hit the ${name(f, id).toLowerCase()}.`), spare = (id) => (f) => (f.hit[id] ? `The ${name(f, id).toLowerCase()} got hit.` : '');
const within = (s) => (f) => (f.seconds <= s ? '' : `It took ${f.seconds.toFixed(1)} seconds.`);
/** the height that is left, in %: what is higher must be gone, what is lower must stand */
const height = (least, high, top, rest) => (f) => (f.left > high ? `The ${top} is still up there.` : f.left < least ? `The ${rest} came down too.` : '');
const atMost = (pct, text) => (f) => (f.fallen <= pct ? '' : text);
const silver = (f) => (f.medal > 1 ? '' : f.medal ? 'Only bronze.' : 'No medal yet.');
const twoMegas = (f) => most(2, 0)(f) || (f.megas < 2 ? 'Only one MEGA.' : '');
const sleep = (f) => (Object.values(f.hit).some(Boolean) ? 'A neighbour got hit.' : '');
const wake = (f) => { const v = Object.values(f.hit); return v.length && v.every(Boolean) ? '' : 'Not both neighbours woke up.'; };
const half = (f) => (f.fallen < 40 ? `Only ${Math.floor(f.fallen)} % eaten.` : f.fallen > 60 ? `${Math.floor(f.fallen)} % eaten. Greedy.` : '');

export const DARED = '<i class="dared">✓</i>';
export const DARES = {
  harbour: { text: 'Down with one MEGA. No toys.', asks: [mega, down] },
  brick: { text: 'Down, but the music school plays on.', asks: [down, spare('school')] },
  pencil: { text: 'Hit the left row. Spare the right one.', asks: [hit('left-row'), spare('right-row')] },
  glass: { text: 'Down with 3 bombs or fewer. No toys.', asks: [most(3, 0), down] },
  street: { text: 'Three houses down. One keeps standing.', asks: [(f) => (f.houses === 3 ? '' : f.houses > 3 ? 'All four came down.' : f.houses ? `${f.houses} of 4 came down.` : 'All four still stand.')] },
  theatre: { text: 'Down, and both neighbours sleep on.', asks: [down, spare('left'), spare('right')] },
  drum: { text: 'Wake up three sides with one toy.', asks: [most(0, 1), (f) => { const n = Object.values(f.hit).filter(Boolean).length; return n > 2 ? '' : n ? `Only ${some(n, 'side')} woke up.` : 'Everybody sleeps on.'; }] },
  mushroom: { text: 'Gold with one toy. No bombs.', asks: [most(0, 1), gold] },
  chair: { text: 'Break the back. Keep the seat.', asks: [height(45, 80, 'back', 'seat'), atMost(35, 'The seat broke too.')] },
  pyramid: { text: 'Gold with 3 bombs or fewer. No toys.', asks: [most(3, 0), gold] },
  arch: { text: 'One MEGA: hit the station and the post.', asks: [mega, hit('station'), hit('post')] },
  robot: { text: 'Head off. The feet stay.', asks: [height(50, 78, 'head', 'body'), atMost(40, 'The body broke too.')] },
  zigzag: { text: 'Gold with one bomb and one toy.', asks: [most(1, 1), (f) => (f.bombs && f.toys ? '' : f.bombs ? 'The toy is missing.' : 'The bomb is missing.'), gold] },
  bigt: { text: 'Bar off. The post stays up.', asks: [height(65, 80, 'bar', 'post')] },
  hourglass: { text: 'Time is up: down in 7 seconds.', asks: [down, within(7)] },
  stairs: { text: 'Only the top step may go.', asks: [height(81, 87, 'top step', 'next step')] },
  dino: { text: 'Drop only its head on the flower shop.', asks: [hit('flower-shop'), atMost(25, 'More than the head came down.')] },
  donut: { text: 'Eat half of it. Bombs only.', asks: [most(Infinity, 0), (f) => (f.fallen < 40 ? `Only ${Math.floor(f.fallen)} % eaten.` : f.fallen > 60 ? `${Math.floor(f.fallen)} % eaten. Greedy.` : '')] },
  twins: { text: 'Both down together, in 8 seconds.', asks: [down, within(8)] },
  dominoes: { text: 'Four down, one keeps standing. No toys.', asks: [most(Infinity, 0), (f) => (f.fallen > 90 ? 'All five came down.' : f.fallen > 70 ? '' : f.fallen < 3 ? 'All five still stand.' : 'Not enough of them came down.')] },
  pins: { text: 'Strike with one MEGA. No toys.', asks: [mega, down] },
  throne: { text: 'The top of the cistern goes. The seat stays.', asks: [height(50, 65, 'top of the cistern', 'seat')] },
  cake: { text: 'Top tier off. The rest stays.', asks: [height(65, 80, 'top tier', 'rest')] },
  wobble: { text: 'Twelve bombs, no toys, and it still stands.', asks: [(f) => (f.toys ? 'No toys, please.' : f.bombs < 12 ? `Only ${some(f.bombs, 'bomb')}.` : ''), (f) => (f.fallen < 3 ? '' : 'It did not survive that.')] },
  golf: { text: 'A hole in one. No toys, no MEGA.', asks: [(f) => (f.toys ? 'No toys, please.' : f.megas ? 'No MEGA, please.' : ''), (f) => (f.lie === 'hole' ? '' : 'The ball is not in the hole.')] },
};

/** the dares of the surprise buildings: no names, they fit any house. Picked by the number (not by no % 7: that chooses the kind of house). */
export const GUEST = [
  { text: 'Down with 2 MEGAs. No toys.', asks: [twoMegas, down] },
  { text: 'Silver with one toy. No bombs.', asks: [most(0, 1), silver] },
  { text: 'Down, and both neighbours sleep on.', asks: [down, sleep] },
  { text: 'Eat half of it. Bombs only.', asks: [most(Infinity, 0), half] },
  { text: 'Down in 8 seconds.', asks: [down, within(8)] },
  { text: 'Wake both neighbours with one toy.', asks: [most(0, 1), wake] },
  { text: 'Take the top off. The rest stays.', asks: [height(75, 95, 'top', 'rest')] },
];
/** the dare of a level: its own, or the guest dare of its number */
export const dareFor = (level) => DARES[level.id] ?? (level.no ? GUEST[Math.floor(level.no / 7) % GUEST.length] : undefined);
/** what the dares may know. fired: the plan of the simulation, m: measure(), d: damage() */
export function factsOf(building, fired, run, m, d) {
  const bombs = new Map(fired.charges.map((c) => [c.id, c.type])), near = building.neighbours;
  return {
    bombs: bombs.size, megas: [...bombs.values()].filter((t) => t === 'mega').length, toys: (fired.chaos?.rocks?.length ?? 0) + (fired.chaos?.moon ? 1 : 0),
    lie: m.task?.lie, fallen: m.fallenPct, left: m.heightLeftPct, seconds: run.ticks / 60, medal: medalsOf(building).filter((o) => d.total >= o.at).length, houses: m.houses?.filter((h) => h.down).length ?? 0,
    hit: Object.fromEntries(m.neighbourHits.map((n) => [n.id, n.hit > 0.02])), names: Object.fromEntries(near.map((n) => [n.id, n.name])), // hit: from here on it stands on the bill
  };
}
/** '' when the dare is done, else in few words what was missing */
export const dareOf = (level, ...of) => { const f = factsOf(...of); return dareFor(level).asks.reduce((no, ask) => no || ask(f), ''); };
