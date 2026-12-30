// Chaos mode: any house, no budget, no rules. What counts is the damage. Pure, no DOM.
import { rubbleBox } from './rules.js';

/** the chaos job of a house. It stands beside level.jobs, so it has no stars and opens nothing */
export const chaosJob = (level) => (level.chaos ??= {
  id: 'chaos', chaos: true, goal: level.jobs[0].goal, need: 0, title: 'Chaos', client: 'Nobody', place: level.name, brief: 'Break as much as you can.',
  wish: '', wishMet: () => true, budget: Infinity, fee: 0, spots: [], intro: '', hintNotes: [], pace: { gap: 0.2, most: 1.2 },
});

export const TITLES = [[0, 'Nothing happened.'], [0.01, 'Only a scratch.'], [0.15, 'That tickled.'], [0.5, 'A good start.'], [0.95, 'A proper mess.'], [1.5, 'Total chaos.'], [2.3, 'Absolute legend.']];

/** what comes from outside and what it is called on the button */
export const TOYS = [['meteor', 'Meteor'], ['ball', 'Bowling ball'], ['wrecker', 'Wrecking ball'], ['ufo', 'UFO'], ['tornado', 'Tornado'], ['foot', 'Giant foot']];
const worthOf = (building) => Math.round(building.bodies.reduce((s, b) => s + b.mass, 0) * 1.2) * 1000;
// How many times its own worth a building can cost when all toys come (measured: tools/chaos-best.mjs). A slim tower throws its rubble further than
// a row of houses, so each has its own medals, equally hard to get.
const MOST = { 'harbour-house': 3.7, 'brick-house': 3.35, 'pencil-office': 3.05, 'glass-tower': 3.2, 'old-street': 2.75, 'old-theatre': 3.2, 'the-drum': 4.1, 'the-mushroom': 3.5, 'the-chair': 3.6, 'the-pyramid': 3.1, 'the-arch': 3.55, 'the-robot': 3.55, 'the-zigzag': 3.7, 'the-t': 3.7, 'the-hourglass': 3.55, 'the-stairs': 3.25, 'the-dino': 3.45, 'the-donut': 3.55, 'the-twins': 3.1 };
const MEDALS = [['bronze', 'Bronze', 0.15], ['silver', 'Silver', 0.46], ['gold', 'Gold', 0.74], ['much', 'Too much', 0.93]];
/** the medals of a building: [{ id, name, at }], at: the damage it takes */
export const medalsOf = (building) => MEDALS.map(([id, name, part]) => ({ id, name, at: Math.round(worthOf(building) * (MOST[building.id] ?? 3.3) * part / 1e5) * 1e5 }));
/** { got: the best medal of this damage or null, next: the one after it or null } */
export function medal(building, total = 0) { const all = medalsOf(building), n = all.filter((o) => total >= o.at).length; return { got: all[n - 1] ?? null, next: all[n] ?? null }; }

/** what it cost: { total, title, lines: [[text, amount]] }. m: measure() of the report */
export function damage(building, run, m, windows) {
  const lines = [], worth = worthOf(building), add = (text, n) => { if (n >= 1000) lines.push([text, Math.round(n / 1000) * 1000]); };
  add(`${Math.round(m.fallenPct)} % of the building`, worth * m.fallenPct / 100);
  for (const n of m.neighbourHits) if (n.hit > 0.02) add(`Hit: ${(n.name ?? n.id).replace(/^the /i, 'the ')}`, worth * 0.5 * Math.min(1, n.hit * 1.2));
  if (windows) add(`${windows} window${windows > 1 ? 's' : ''} next door`, windows * 6000);
  const r = rubbleBox(building, run.pose(run.ticks)), x = building.grid.x, z = building.grid.z, own = (x.at(-1) - x[0]) * (z.at(-1) - z[0]), wide = Math.min(6, Math.max(0, (r.x1 - r.x0) * (r.z1 - r.z0) / own - 1.3));
  add('Rubble all over town', worth * 0.16 * wide * Math.min(1, m.fallenPct / 10));
  const fast = m.fallenPct > 90 && run.ticks / 60 < 9 ? 0.1 : 0;
  add('Quick work', worth * fast);
  const toys = run.rocks.filter((o) => o.hit).length + (run.moon ? 1 : 0);
  if (toys > 1) add(`${toys} toys at once`, worth * 0.12 * (toys - 1) * Math.min(1, m.fallenPct / 10));
  const total = lines.reduce((s, l) => s + l[1], 0), share = total / worth;
  return { total, share, lines, title: TITLES.findLast(([least]) => share >= least)[1] };
}

const supports = (building) => building.members.filter((m) => m.charges && !['partition', 'stair', 'ramp'].includes(m.kind));
const shuffled = (list, rand) => list.map((v) => [rand(), v]).sort((a, b) => a[0] - b[0]).map((o) => o[1]);
/** charges on every floor, at most about `most`: [{ id, no }], from the ground up */
export function everywhere(building, most = 120, rand = Math.random) {
  const S = building.grid.storeys, each = Math.max(2, Math.floor(most / S)), all = supports(building);
  return Array.from({ length: S }, (_, s) => shuffled(all.filter((m) => m.storey === s), rand).slice(0, each).map((m) => ({ id: m.id, no: s + 1 }))).flat();
}
/** something nobody planned: { charges, chaos } */
export function surprise(building, rand = Math.random) {
  const all = supports(building), S = building.grid.storeys, floors = shuffled([...Array(S).keys()], rand).slice(0, 1 + Math.floor(rand() * 3)), charges = [];
  floors.forEach((s, k) => { const type = rand() < 0.4 ? 'mega' : rand() < 0.5 ? 'push' : 'cut', n = type === 'mega' ? 1 + Math.floor(rand() * 2) : 4 + Math.floor(rand() * 8); for (const m of shuffled(all.filter((o) => o.storey === s), rand).slice(0, n)) charges.push({ id: m.id, type, no: k + 1 }); });
  const rocks = shuffled(TOYS, rand).slice(0, 1 + Math.floor(rand() * 2.6)).map(([kind]) => ({ kind, storey: Math.floor(rand() * S) }));
  return { charges, chaos: { rocks, moon: rand() < 0.2 } };
}
