// Chaos mode: any house, no budget, no rules. What counts is the damage. Pure, no DOM.
import { rubbleBox } from './rules.js';

/** the chaos job of a house. It stands beside level.jobs, so it has no stars and opens nothing */
export const chaosJob = (level) => (level.chaos ??= {
  id: 'chaos', chaos: true, goal: level.jobs[0].goal, need: 0, title: 'Chaos', client: 'Nobody', place: level.name, brief: 'Break as much as you can.',
  wish: '', wishMet: () => true, budget: Infinity, fee: 0, spots: [], intro: '', hintNotes: [], pace: { gap: 0.2, most: 1.2 },
});

export const TITLES = [[0, 'Nothing happened.'], [0.01, 'Only a scratch.'], [0.15, 'That tickled.'], [0.5, 'A good start.'], [0.95, 'A proper mess.'], [1.5, 'Total chaos.'], [2.3, 'Absolute legend.']];

/** what it cost: { total, title, lines: [[text, amount]] }. m: measure() of the report */
export function damage(building, run, m, windows) {
  const lines = [], mass = building.bodies.reduce((s, b) => s + b.mass, 0), worth = Math.round(mass * 1.2) * 1000, add = (text, n) => { if (n >= 1000) lines.push([text, Math.round(n / 1000) * 1000]); };
  add(`${Math.round(m.fallenPct)} % of the building`, worth * m.fallenPct / 100);
  for (const n of m.neighbourHits) if (n.hit > 0.02) add(`Hit: ${(n.name ?? n.id).replace(/^the /i, 'the ')}`, worth * 0.5 * Math.min(1, n.hit * 1.2));
  if (windows) add(`${windows} windows next door`, windows * 6000);
  const r = rubbleBox(building, run.pose(run.ticks)), x = building.grid.x, z = building.grid.z, own = (x.at(-1) - x[0]) * (z.at(-1) - z[0]), wide = Math.min(6, Math.max(0, (r.x1 - r.x0) * (r.z1 - r.z0) / own - 1.3));
  add('Rubble all over town', worth * 0.16 * wide * Math.min(1, m.fallenPct / 10));
  const fast = m.fallenPct > 90 && run.ticks / 60 < 9 ? 0.1 : 0;
  add('Quick work', worth * fast);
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
  const kind = [null, 'meteor', 'ball', 'meteor'][Math.floor(rand() * 4)];
  return { charges, chaos: { rocks: kind ? [{ kind, storey: Math.floor(rand() * S) }] : [], moon: rand() < 0.25 } };
}
