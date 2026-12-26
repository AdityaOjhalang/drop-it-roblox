// What the view shows of a spiral before firing. Plain arithmetic.
import { prepared } from './plan.js';

/** Whole turns that follow each other: [[from, to], ...]. Two and more are a chain that holds its floors together. */
export function runs(whole) {
  const out = [];
  whole.forEach((w, s) => { if (w) { if (out.at(-1)?.[1] === s - 1) out.at(-1)[1] = s; else out.push([s, s]); } });
  return out;
}

/**
 * What the view shows before firing, turn by turn from the ground up. use: the busiest column of that storey after the preparation, 1 = it breaks.
 * by: 'hand' or 'charge', how the turn is cut (null: it stays whole). chain: [from, to] if it stays whole together with a turn next to it.
 */
export function spiralView(building, plan = {}) {
  const load = prepared(plan, building), { members, grid } = building, count = {};
  for (const c of plan.charges ?? []) count[c.id] = (count[c.id] ?? 0) + 1;
  const list = grid.names.map((_, s) => {
    const own = members.map((m, i) => i).filter((i) => members[i].storey === s), turn = own.filter((i) => members[i].kind === 'ramp');
    return { storey: s, use: Math.max(...own.filter((i) => members[i].kind === 'column').map((i) => load.use[i])), by: !load.whole(s) ? 'hand' : turn.some((i) => count[members[i].id] >= members[i].charges) ? 'charge' : null, chain: null };
  });
  for (const r of runs(list.map((t) => !t.by))) if (r[1] > r[0]) for (let s = r[0]; s <= r[1]; s++) list[s].chain = r;
  return list;
}
