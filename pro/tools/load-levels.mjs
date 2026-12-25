// node tools/turn.mjs node tools/load-levels.mjs brick-house [variants] [goal] [fast]   the points of a level, goal by goal, with numbers
import { createRun, getBuilding, levelPlans, liveUse, loadSim } from '../src/sim/index.js';
await loadSim();
const id = process.argv[2], N = Number(process.argv[3] ?? 12), only = process.argv[4] ?? 'all', fast = process.argv[5] === 'fast', B = getBuilding(id);
let seed = 7, slowest = 0, bad = 0;
const rnd = (n) => { seed = (seed * 16807) % 2147483647; return seed % n; };
const clone = (p) => ({ ...p, charges: p.charges.map((c) => ({ ...c })) });
const move = (c, d) => { c.delay = Math.max(0, Math.min(6, Math.round(c.delay * 10 + d) / 10)); };
const vary = (p) => Array.from({ length: N }, (_, i) => { const q = clone(p); if (i) for (const c of q.charges) move(c, rnd(3) - 1); return q; });
const go = (p) => { const t = performance.now(), run = createRun(p); while (!run.done) run.advance(1000); slowest = Math.max(slowest, performance.now() - t); return run.result; };
const spread = (a) => { a = [...a].sort((x, y) => x - y); return [a[0], a[a.length >> 1], a.at(-1)].map((v) => Math.round(v)).join('/'); };
const tally = (a) => { const o = {}; for (const x of a) o[x] = (o[x] ?? 0) + 1; return Object.entries(o).map(([k, v]) => `${k} ${v}`).join(', '); };
const pct = (a) => Math.round(a.filter(Boolean).length / a.length * 100);
function row(point, name, plans, want, share = 0.9) {
  const r = plans.map(go), good = r.filter(want).length, ok = good >= share * r.length;
  if (!ok) bad++;
  console.log(`| ${point} | ${name} | ${plans[0].charges.length} | ${ok ? 'yes' : 'NO'}, ${good} of ${r.length} | ${tally(r.map((x) => `${x.how}${x.side && x.how === 'laid' ? ` ${x.side}` : ''}`))} | ${spread(r.map((x) => x.inZonePct))} | ${spread(r.map((x) => x.shock))} | ${spread(r.map((x) => x.heightLeftPct))} | ${spread(r.map((x) => 100 * Math.max(0, ...x.neighbours.map((n) => n.hit))))} | ${tally(r.map((x) => `${x.stars}*`))} |`);
  return r;
}
const use = liveUse({ building: id }).use, top = Math.max(...B.members.filter((m) => m.strength && m.kind !== 'partition').map((m) => use[m.id]));
for (const [goal, L] of Object.entries(levelPlans[id])) {
  if (only !== 'all' && only !== goal) continue;
  console.log(`\n**${goal}**\n\n| Point | Plan | Charges | As wanted | How it fell | In zone % | Shock | Height left % | Neighbour hit % | Stars |\n|---|---|---|---|---|---|---|---|---|---|`);
  row(1, `Nothing fired. Highest support ${Math.round(top * 100)} %`, [{ building: id, goal, prep: [], charges: [] }], (r) => r.how === 'stands' && top <= 0.6);
  for (const [text, p] of L.good) row(2, text, vary(p), (r) => r.stars === 3);
  for (const [text, p] of L.second) row(3, text, vary(p), (r) => r.stars >= 2);
  let told = [];
  for (const [text, p] of L.obvious) told.push([text, row(4, text, vary(p), (r) => r.stars <= 1)[0]]);
  for (const [text, p] of L.few) row(5, text, vary(p), (r) => r.how === 'stands');
  for (const [text, p] of [...L.good, ...L.second].slice(0, 1)) row(5, `${text}, all at 0.0 s`, vary({ ...p, charges: p.charges.map((c) => ({ ...c, delay: 0 })) }), (r) => r.stars <= 1);
  for (const [text, p] of L.beginner) row(7, text, vary(p), (r) => r.stars === 1 || r.stars === 2);
  for (const [text, p] of L.extra ?? []) row('-', text, vary(p), () => true);
  const most = Math.max(...[...L.good, ...L.second].map(([, p]) => p.charges.length)); if (most > 40 && !L.wholeFloors) { bad++; console.log(`Point 8 missed: ${most} charges`); }
  for (const [text, r] of told) console.log(`\n"${text}" says: ${r.title} ${r.causes.map((c) => c.text).join(' ')} **Advice:** ${r.advice}`);
  if (!fast) for (const [text, p] of [...L.good, ...L.second]) { // only the good plan has to pass, the second is for information
    const base = go(p), all = p.charges.length, picks = [...Array(all).keys()].filter((i) => i % Math.max(1, Math.floor(all / 12)) === 0);
    const kinds = {}, same = (q) => { const r = go(q); kinds[`${r.how} ${r.stars}*`] = (kinds[`${r.how} ${r.stars}*`] ?? 0) + 1; return r.how === base.how && Math.abs(r.stars - base.stars) <= 1; };
    const moved = picks.flatMap((i) => [-1, 1].filter((d) => p.charges[i].delay * 10 + d >= 0).map((d) => { const q = clone(p); move(q.charges[i], d); return same(q); }));
    const less = picks.map((i) => { const q = clone(p); q.charges.splice(i, 1); return same(q); });
    if (L.good.some((g) => g[1] === p) && (pct(moved) < 80 || pct(less) < 80)) bad++;
    console.log(`\nPoint 6, ${text} (${base.how}, ${base.stars} stars): one delay by 0.1 s ${pct(moved)} % of ${moved.length} the same; one charge left out ${pct(less)} % of ${less.length} the same. ${JSON.stringify(kinds)}`);
  }
}
console.log(`\nBodies ${B.bodies.length}. Slowest run ${Math.round(slowest)} ms. Points missed: ${bad}`);
