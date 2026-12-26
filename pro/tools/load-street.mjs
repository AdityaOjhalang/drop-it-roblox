// The old street: every plan of src/sim/examples-street.js with small changes.
//   node tools/turn.mjs node tools/load-street.mjs [row|one] [rounds of ten changes, 2] [only plans with this word]
import { performance } from 'node:perf_hooks';
import { pathToFileURL } from 'node:url';
import { checkPlan, createRun, getBuilding, levelPlans, loadSim } from '../src/sim/index.js';

const B = getBuilding('old-street'), r = (v) => Math.max(0, Math.round(v * 10) / 10);
const houseOf = (id) => B.members[B.index.get(id)].house, up = (id) => id.replace(/\d+$/, (s) => Number(s) + 1);
/** Ten small changes of a plan, the same rule for every plan (that of domino/small.js): [what, plan]. k: which charge or column is taken */
export function smallChanges(plan, k = 0) {
  const fired = [...new Set(plan.charges.map((c) => houseOf(c.id)))].sort(), first = fired[0], last = fired.at(-1), others = B.houses.map((h) => h.number).filter((h) => !fired.includes(h)), out = [];
  const of = (p, h) => p.charges.filter((c) => houseOf(c.id) === h).sort((a, b) => a.delay - b.delay || (a.id < b.id ? -1 : 1));
  const add = (what, f) => { const p = structuredClone(plan); f(p); out.push([what, p]); };
  const one = (p, h, i) => { const l = of(p, h); return l[(i % l.length + l.length) % l.length]; };
  const row = (h, i) => B.houses[h].members.filter((m) => m.storey === 0 && m.strength && m.pos[0] === B.houses[h].grid.x[i]).map((m) => m.id);
  const extra = (p, h, i) => { const id = h === undefined ? null : row(h, i).find((x) => !p.prep.some((o) => o.id === x)); if (id) p.prep.push({ id, action: 'weaken' }); };
  const second = (p, d) => { const l = of(p, first), t = l[0].delay; for (const c of l) if (c.delay > t) c.delay = r(c.delay + d); };
  add('one charge 0.1 s later', (p) => { const c = one(p, first, k); c.delay = r(c.delay + 0.1); });
  add('another charge 0.1 s later', (p) => { const c = one(p, last, k + 3); c.delay = r(c.delay + 0.1); });
  add('one charge 0.1 s earlier', (p) => { const c = one(p, last, -1 - k); c.delay = r(c.delay - 0.1); });
  add('second row on 0.1 s later', (p) => second(p, 0.1));
  add('second row on 0.1 s earlier', (p) => second(p, -0.1));
  add('one charge more, one floor up', (p) => { const c = one(p, first, k); p.charges.push({ ...c, id: up(c.id) }); });
  add('one charge less in the last row', (p) => { const l = of(p, last); if (B.houses[last].number === 1) p.charges.push({ ...l[0], id: up(l[0].id) }); else p.charges.splice(p.charges.indexOf(l[l.length - 1 - k % 2]), 1); });
  add('one column more weakened in a neighbour', (p) => extra(p, others[k % others.length], 1 + k % 2));
  add('one column more weakened in another neighbour', (p) => extra(p, others[(k + 1) % others.length], 2 - k % 2));
  add('one column weakened in the house that starts', (p) => extra(p, first, 1 + k % 2));
  return out;
}
export const go = (plan) => { const run = createRun(plan); while (!run.done) run.advance(1000); const { result, hash } = run; run.dispose(); return { ...result, hash }; };

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  await loadSim();
  const [only, rounds = 2, word = ''] = process.argv.slice(2);
  let slowest = 0;
  for (const [goal, L] of Object.entries(levelPlans['old-street'])) {
    if (only && only !== 'all' && only !== goal) continue;
    console.log(`\n**${goal}**\n\n| Plan | Charges | Price | Houses down | Stars | The same after small changes | Bakery hit % | Last house down | What it says |\n|---|---|---|---|---|---|---|---|---|`);
    for (const [name, p] of Object.values(L).flat()) {
      if (!name.toLowerCase().includes(word.toLowerCase())) continue;
      const t = performance.now(), a = go(p); slowest = Math.max(slowest, performance.now() - t);
      const list = [...Array(Number(rounds)).keys()].flatMap((k) => smallChanges(p, k)).map(([what, q]) => [what, go(q).stars]), off = list.filter(([, s]) => (s === 3) !== (a.stars === 3)).map(([what]) => what);
      const lands = a.houses.map((h) => h.land ?? 0), down = a.houses.filter((h) => h.down).length;
      console.log(`| ${name} | ${p.charges.length} | ${checkPlan(p).price} | ${down} | ${a.stars} | ${list.length - off.length} of ${list.length}${off.length ? ` (not: ${off.join('; ')})` : ''} | ${Math.round(a.neighbours[0].hit * 100)} | ${Math.max(...lands).toFixed(1)} s | ${a.summary} |`);
    }
  }
  console.log(`\nSlowest run ${Math.round(slowest)} ms`);
}
