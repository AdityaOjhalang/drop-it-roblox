// A wall that must stay: Marta's advice after a fall, and whether the player has done what she said. No DOM.
import { money, simPlan } from './rules.js';

const and = (l) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l[0]);
/** The rows of columns on the ground floor from the back to the front: when each begins (null: no charge) and which columns have none */
export function rowStarts(building, charges) {
  const at = new Map();
  for (const c of charges) at.set(c.id, Math.min(at.get(c.id) ?? Infinity, c.delay));
  return building.grid.z.map((z) => {
    const ids = building.members.filter((m) => m.storey === 0 && m.pos[2] === z).map((m) => m.id), list = ids.filter((id) => at.has(id));
    return { ids, bare: ids.filter((id) => !at.has(id)), start: list.length ? Math.min(...list.map((id) => at.get(id))) : null };
  });
}
/** order: the seconds that work. A plan follows it when every row that should wait for another one does */
const follows = (rows, order) => order.every((a, i) => rows[i].start !== null && order.every((b, k) => b <= a || rows[k].start - rows[i].start >= 0.2));

const HOLDS = ['B', 'C']; // the two strips with the heavy figures
export function theatreTip({ building, job, plan, fired, res, s, prices, protect, misses = 9 }) {
  const { grid, fittings } = building, done = new Set(plan.prep.map((p) => p.id)), rows = rowStarts(building, fired.charges), brief = misses < 1 && !s.goal;
  const tip = (step, kind, why, how, meta) => ({ text: brief ? why : `${why.replace(/ [^.]*\?$/, '')} ${how}`, step, kind: `theatre_${kind}`, meta });
  const lacks = (letters) => letters.filter((l) => !done.has(`P-${l}`)).map((l) => `P-${l}`), names = (ids) => `strip${ids.length > 1 ? 's' : ''} ${and(ids.map((id) => id[2]))}`;
  const props = (letters, why) => { const ids = lacks(letters); return ids.length ? tip('prepare', 'props', why, `Put a prop on ${names(ids)}.`, { ids }) : null; };
  const order = (why) => {
    const steps = [...new Set(job.order)].sort((a, b) => a - b).map((t) => `${and(job.order.flatMap((v, i) => (v === t ? [grid.rowNames[i]] : [])))} at ${t.toFixed(1)} s`);
    return tip('order', 'order', why, `Try this: ${steps.join(', ')}.`, { order: job.order });
  };
  const row5 = () => (rows[4].start === null ? null : tip('charges', 'row5', 'What stands close behind the front falls against it. Which row needs no charge?', 'Take the charges off the row behind the front: it comes down with the rest.', { ids: rows[4].ids }));
  const { why } = res.front ?? {};
  if (why === 'tie' || why === 'swing' || why === 'hangs') {
    const ids = [...fittings.values()].filter((f) => f.kind === 'tie' && f.storey > 0 && !done.has(f.id)).map((f) => f.id), more = lacks(HOLDS);
    if (ids.length) return tip('prepare', 'ties', 'What holds the front today pulls it down when the house goes. Which ties pull hardest?', `Cut the ties of the three upper rows${more.length ? ` and put a prop on ${names(more)}` : ''}. The lowest row may stay.`, { ids: [...ids, ...more] });
  }
  if (why === 'early' || why === 'lean' || why === 'suck') {
    const t = props(HOLDS, 'The heavy figures pull the front into the street. Who holds it when the ties are cut?') ?? props([...grid.letters], 'The front had nothing to lean on. Which strip has no prop?');
    if (t) return t;
  }
  if (why === 'rubble' || why === 'struck') {
    const t = row5() ?? (follows(rows, job.order) ? null : order('The house fell towards the front. Which rows have to go first, so that it falls away?')) ?? props([...grid.letters], 'Rubble leaned on the front. Which strip had no prop?');
    return t ?? order('Too much fell near the front. Which row could wait longer?');
  }
  if (why === 'stands' || why === 'hangs') {
    const bare = rows.slice(0, 4).flatMap((r) => r.bare), left = rows.slice(0, 4).flatMap((r, i) => (r.bare.length ? [grid.rowNames[i]] : []));
    if (bare.length) return tip('charges', 'rows', 'A part of the house kept its columns. Which rows had no charge?', `Charge every column in these rows on the ground floor: ${and(left)}.`, { ids: bare });
    return order('A part of the house did not come down. Did a row go too late?');
  }
  if (why === 'neighbour') return order(res.front.neighbour === 'workshop' ? 'The stage tower had no room behind it. Where inside the house is there a hole that it can fall into?' : 'The house fell to the side. Do both ends of a row go together?');
  // the wish: what does not have to be paid
  if (!s.goal || !s.clean || s.wish) return null; // windows: as for every house
  const have = `You spent ${money(s.spent)}, the client wants at most ${money(job.wishMaxSpent)}.`, over = s.spent - job.wishMaxSpent;
  if (protect?.water && over <= prices.water) return { text: `${have} Drop the water to save ${money(prices.water)}.`, step: 'protect', kind: 'wish_drop_water', meta: { over } };
  const spare = [...job.spare.filter((l) => done.has(`P-${l}`)).map((l) => `P-${l}`), ...grid.letters.map((l) => `T-${l}1`).filter((id) => done.has(id))];
  if (!spare.length) return null;
  if (job.spare.length && !follows(rows, job.order)) return order(`${have} Two props are enough when the house falls into the yard.`);
  const said = [spare.some((id) => id[0] === 'T') && 'The ties of the lowest row pull only a little: leave them in.', spare.some((id) => id[0] === 'P') && `${spare.filter((id) => id[0] === 'P').length} props are enough in the middle: take the ones at the sides away.`].filter(Boolean);
  return { text: `${have} ${said.join(' ')}`, step: 'prepare', kind: 'theatre_spare', meta: { ids: spare } };
}

/** Has the player done it? undefined: not a tip of this file */
export function theatreDone(building, { kind, meta }, plan) {
  const has = (id) => plan.prep.some((p) => p.id === id), charged = (id) => plan.charges.some((c) => c.id === id);
  switch (kind) {
    case 'theatre_ties': case 'theatre_props': return meta.ids.every(has);
    case 'theatre_spare': return !meta.ids.some(has);
    case 'theatre_row5': return !meta.ids.some(charged);
    case 'theatre_rows': return meta.ids.every(charged);
    case 'theatre_order': return follows(rowStarts(building, simPlan(plan, building).charges), meta.order);
  }
}
