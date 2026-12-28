// The Drum: a round car park that hangs in its spiral. Its two contracts with all texts, how a turn of the ramp is cut, how one stroke
// becomes the order round the ring, Marta's advice after a fall, and whether the player has done what she said. No DOM.
import { getBuilding, levelExamples, runs, spiralView } from '../sim/index.js';
import { money, simPlan } from './rules.js';
import { snapDelay } from './wave.js';

const { abs, atan2, hypot, PI, round } = Math;

/** Cuts a turn of the ramp 'hand' or 'charge', null: whole again. One quarter gone is a turn gone. */
export function cutTurn(plan, building, storey, by) {
  const own = building.members.filter((m) => m.kind === 'ramp' && m.storey === storey), mine = (o) => own.some((m) => m.id === o.id), { id, charges } = own[0];
  plan.prep = plan.prep.filter((o) => !mine(o));
  plan.charges = plan.charges.filter((o) => !mine(o));
  if (by === 'hand') plan.prep.push({ id, action: 'remove' });
  if (by === 'charge') for (let k = 0; k < charges; k++) plan.charges.push({ id, type: 'cut', base: 0 });
}

const HEAD = 0.6; // the ramp is cut first: a turn that goes after the columns has held the house up
const WAYS = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'];
/**
 * What one stroke over the ring plan means. It needs no switch: from the middle outwards = the inner ring, then the outer one;
 * round the ring = column after column from where it starts, the ring it runs on ahead of the other; across = from that side to the other.
 * @param stroke [[x, z], ...] in metres. per: 1 = the usual pace, more is slower
 * @returns {{ kind: 'out'|'round'|'across', time: (member) => number, text: string }} time: seconds; text: the same for the player
 */
export function readStroke(building, stroke, per = 1) {
  const { axes, radii } = building.ring, a = stroke[0], b = stroke.at(-1), step = 2 * PI / axes, axis = (x, z) => (round(atan2(z, x) / step) + axes) % axes;
  let sweep = 0;
  for (let i = 1; i < stroke.length; i++) { const p = stroke[i - 1], q = stroke[i]; if (hypot(...p) > 2 && hypot(...q) > 2) sweep += atan2(p[0] * q[1] - p[1] * q[0], p[0] * q[0] + p[1] * q[1]); }
  const read = (kind, f, text) => ({ kind, time: (m) => HEAD + per * f(m), text });
  if (hypot(...a) < radii[0] * 0.75) return read('out', (m) => 0.6 * m.ring, 'Inner ring first, then the outer ring');
  if (abs(sweep) > PI * 0.55) {
    const from = axis(...a), way = sweep > 0 ? 1 : -1, ahead = stroke.reduce((s, p) => s + hypot(...p), 0) / stroke.length > (radii[0] + radii[1]) / 2 ? 1 : 0;
    return read('round', (m) => 0.3 * (((m.axis - from) * way + axes) % axes) + (m.ring === ahead ? 0 : 0.8), `Round from the ${WAYS[from]}, ${ahead ? 'outer' : 'inner'} ring first`);
  }
  const l = hypot(b[0] - a[0], b[1] - a[1]) || 1, u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
  return read('across', (m) => (m.pos[0] * u[0] + m.pos[2] * u[1] + radii[1]) / (2 * radii[1]) * 2, `From the ${WAYS[axis(-u[0], -u[1])]} to the ${WAYS[axis(...u)]}`);
}
/** The charges with the times of the stroke. The ramp stays at 0. */
export function paintRing(charges, building, stroke, per) {
  const { time } = readStroke(building, stroke, per), member = new Map(building.members.map((m) => [m.id, m]));
  return charges.map((c) => { const m = member.get(c.id); return { ...c, base: m.kind === 'ramp' ? 0 : snapDelay(time(m)) }; });
}

// ---------------- the two contracts
const drum = () => getBuilding('the-drum');
/** a plan of the simulation as the game keeps it (as fromSim of levels.js, which imports this file) */
const desk = ({ goal, prep, charges }) => ({ goal, prep: prep.map((o) => ({ ...o })), charges: charges.map((c) => ({ id: c.id, type: c.type, base: c.delay })), floorExtra: Array(drum().grid.storeys).fill(0) });

export const DRUM = {
  id: 'drum',
  name: 'The Drum',
  blurb: 'An empty round car park, ten floors high. A ramp winds up its middle like a screw, and the whole house hangs on it.',
  building: drum,
  floors: drum().grid.names,
  neighbour: 'houses all around',
  front: 'south',
  mentor: 'Marta',
  unlock: { key: 'theatre:yard', minStars: 1, text: 'Win the goal star of The Old Theatre job 1 to open.' },
  prices: { wrap: 100, screen: 1500, water: 800, window: 600, dust: 2000, damage: 9000, bet: 40, extraRound: 5000, ball: 1000 },
  jobs: [
    {
      id: 'down', goal: 'down', title: 'Unscrew it',
      client: 'Mr. Holm, Kettledrum Car Park',
      place: 'The Drum, empty and checked, with houses on all four sides',
      brief: 'Bring the car park straight down on its own ground. People live all around it, eight metres away.',
      wish: 'Spend at most 26,500.', wishMaxSpent: 26500, wishMet: (m) => m.spent <= 26500,
      budget: 32000, fee: 58000, need: drum().goals.down.two, maxHeightPct: drum().goals.down.pile * 100,
      start: () => desk(levelExamples['the-drum'].down.bad), // a plan that fails, for the tests
      first: 'The ramp holds the house up. Cut turns of it first, so that no two whole ones follow each other.',
      spots: [['R1-0', 'R1-1'], [...'ABCDEFGH'].map((l) => `${l}1-0`), [...'ABCDEFGH'].map((l) => `${l}2-0`)],
      intro: 'It is round, with a screw in the middle. Take only the columns and the ramp will hold it up.',
      hintNotes: [
        'The ramp goes round once per floor: ten turns. A turn that is whole can carry its floor, even without columns.',
        'Two whole turns in a row hold each other. They light up as one chain. Never leave two in a row.',
        'Cutting by hand is cheap, but low down the columns then carry too much. Use a charge there: it cuts the turn at the last moment.',
      ],
      stroke: 'out', per: 1, spare: [2, 4, 6, 8], // turns that may stay whole when the ones beside them are cut
    },
    {
      id: 'vault', goal: 'vault', title: 'Not on the vault',
      client: 'Mr. Holm again',
      place: 'The Drum once more: an old brick vault under its west side, a park in the east',
      brief: 'Under the west side lies an old brick vault. It can bear a fifth of the floors, no more. Lay the Drum down in the park to the east.',
      wish: 'Spend at most 26,500.', wishMaxSpent: 26500, wishMet: (m) => m.spent <= 26500,
      budget: 32000, fee: 64000, need: drum().goals.vault.two, maxHeightPct: drum().goals.vault.pile * 100,
      pace: { gap: 0.3 }, // slower, and the drum turns onto the vault
      start: () => desk(levelExamples['the-drum'].vault.bad),
      first: 'The ramp holds the house up. Cut turns of it first, so that no two whole ones follow each other.',
      spots: [['R1-0', 'R1-1'], ...[...'ABCDFGH'].map((l) => [`${l}1-0`, `${l}2-0`])],
      intro: 'Same house, different ground. This time it must not sink. It must lean.',
      hintNotes: [
        'A house leans to the side where its columns go first.',
        'The park is in the east. The vault is in the west.',
        'The ramp must still let go: no two whole turns in a row.',
      ],
      stroke: 'across', per: 1, spare: [2],
    },
  ],
};

// ---------------- Marta's advice
const and = (l) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l[0]);
/** 'turn 2 by charge, turns 5 and 8 by hand' */
const cutWords = (list) => ['charge', 'hand'].map((by) => [by, list.filter((t) => t[1] === by).map((t) => t[0])]).filter(([, l]) => l.length).map(([by, l]) => `turn${l.length > 1 ? 's' : ''} ${and(l)} by ${by}`).join(' and ');
/** By hand is cheap; where the columns cannot carry alone it takes a charge */
function cheapest(building, plan, storey) { const p = { prep: plan.prep, charges: plan.charges }; cutTurn(p, building, storey, 'hand'); return spiralView(building, p)[storey].use > 1 ? 'charge' : 'hand'; }
/** The turns that still have to go: turn 0, and in every chain the lowest and then every second one: [[storey, by], ...] */
export function missingTurns(building, plan) {
  const whole = spiralView(building, plan).map((t) => !t.by), go = new Set(whole[0] ? [0] : []);
  whole[0] = false;
  for (const [a, b] of runs(whole)) if (b > a) for (let s = a; s <= b; s += 2) go.add(s);
  return [...go].map((s) => [s, cheapest(building, plan, s)]);
}
/** charges with their final times: does the ramp go first, and then the columns in the order of this job? */
function follows(building, charges, stroke) {
  const at = new Map(charges.map((c) => [c.id, c.delay])), cols = building.members.filter((m) => m.kind === 'column' && at.has(m.id)).map((m) => ({ ...m, t: at.get(m.id) }));
  if (building.members.some((m) => m.kind === 'ramp' && at.has(m.id) && cols.some((c) => c.t - at.get(m.id) < 0.2))) return false;
  if (stroke === 'out') return cols.every((a) => a.ring || cols.every((b) => !b.ring || b.t - a.t >= 0.2));
  return cols.every((a) => cols.every((b) => a.pos[0] - b.pos[0] < 6 || b.t - a.t >= 0.2));
}
const PATH = { out: 'Fire the inner ring first, then the outer ring.', across: 'Fire the columns one after the other, from A in the east to E in the west.' };

export function drumTip({ building, job, plan, fired, res, s, prices, protect, misses = 9 }) {
  const { why } = res.spiral, brief = misses < 1 && !s.goal, view = spiralView(building, plan), charged = new Set(fired.charges.map((c) => c.id));
  const tip = (step, kind, reason, how, meta) => ({ text: brief ? reason : `${reason.replace(/ [^.]*\?$/, '')} ${how}`, step, kind: `drum_${kind}`, meta });
  const cut = (reason, list) => (list.length ? tip(list.some((t) => t[1] === 'charge') ? 'charges' : 'prepare', 'turns', reason, `Cut ${cutWords(list)}.`, { turns: list }) : null);
  const order = () => (follows(building, fired.charges, job.stroke) ? null : why === 'late' ? tip('order', 'order', 'The ramp held the house up until its columns were gone. What has to go first?', `The ramp has to go first. ${PATH[job.stroke]}`, { stroke: job.stroke }) : tip('order', 'order', job.stroke === 'out' ? 'The inner ring cannot hold the house alone. Which ring should go first?' : 'A house leans to the side that lets go first. On which side is the park?', PATH[job.stroke], { stroke: job.stroke }));
  const bare = building.members.filter((m) => m.kind === 'column' && m.storey === 0 && !charged.has(m.id)), columns = () => (bare.length ? tip('charges', 'columns', 'Some columns of the ground floor are still there. Which ones had no charge?', `Charge ${bare.length > 8 ? 'all columns of the ground floor' : and(bare.map((m) => m.short))}.`, { ids: bare.map((m) => m.id) }) : null);
  const weak = plan.prep.filter((p) => p.action === 'weaken').map((p) => p.id);
  const strong = () => (weak.length ? tip('prepare', 'strong', 'Weak columns break before their turn. Which ones did you weaken?', 'Do not weaken columns here.', { ids: weak }) : null);
  if (why === 'early') return cut('It fell before you fired: without the ramp the low columns carry too much. Which turns were cut by hand?', view.filter((t) => t.use > 1 && t.by === 'hand').map((t) => [t.storey, 'charge'])) ?? strong();
  if (why === 'nothing' || why === 'few') return columns() ?? strong();
  const rest = view.filter((t) => !t.by).map((t) => [t.storey, cheapest(building, plan, t.storey)]), light = rest.filter((t) => t[1] === 'hand');
  const more = () => cut('Whole turns stopped the fall too early, and the pile stayed high. Which ones could go too?', light.length ? light : rest);
  if (why === 'hangs' || why === 'chain') return cut(view[0].by ? `Two whole turns in a row hold each other, and ${why === 'hangs' ? 'the house hangs in them' : 'their floors stay one block'}. Which ones light up as a chain?` : 'The house hangs in its ramp. Which turns hold it?', missingTurns(building, plan)) ?? more();
  if (why) return order() ?? cut('Whole turns in a row held a part of it. Which ones light up as a chain?', missingTurns(building, plan)) ?? columns() ?? strong() ?? more();
  // the wish: what does not have to be paid
  if (!s.goal || !s.clean || s.wish) return null; // windows: as for every house
  const have = `You spent ${money(s.spent)}, the client wants at most ${money(job.wishMaxSpent)}.`, over = s.spent - job.wishMaxSpent;
  if (protect?.water && over <= prices.water) return { text: `${have} Drop the water to save ${money(prices.water)}.`, step: 'protect', kind: 'wish_drop_water', meta: { over } };
  const dear = view.filter((t) => t.by === 'charge' && cheapest(building, plan, t.storey) === 'hand').map((t) => [t.storey, 'hand']);
  if (dear.length) return { text: `${have} Higher up the columns can carry alone: cut ${cutWords(dear)}.`, step: 'prepare', kind: 'drum_turns', meta: { turns: dear } };
  const by = view.map((t) => t.by), spare = []; // cut turns between two cut ones may stay
  for (const k of job.spare) if (by[k] && by[k - 1] && (k + 1 === by.length || by[k + 1])) { by[k] = null; spare.push([k, null]); }
  return spare.length ? { text: `${have} Every second turn is enough: leave turn${spare.length > 1 ? 's' : ''} ${and(spare.map((t) => t[0]))} whole.`, step: 'prepare', kind: 'drum_turns', meta: { turns: spare } } : null;
}

/** Has the player done it? undefined: not a tip of this file */
export function drumDone(building, { kind, meta }, plan) {
  switch (kind) {
    case 'drum_turns': { const view = spiralView(building, plan); return meta.turns.every(([s, by]) => view[s].by === by); }
    case 'drum_columns': return meta.ids.every((id) => plan.charges.some((c) => c.id === id));
    case 'drum_strong': return !meta.ids.some((id) => plan.prep.some((p) => p.id === id));
    case 'drum_order': return follows(building, simPlan(plan, building).charges, meta.stroke);
  }
}
