// node tools/turn.mjs node tools/load-table.mjs [variants]   the ten points of the brief, with numbers
import { createRun, getBuilding, liveUse, loadSim } from '../src/sim/index.js';
import { atOnce, corePrep, few, fold, lay, noCore, rough, wedge } from './load-plans.mjs';
await loadSim();
const N = Number(process.argv[2] ?? 12), B = getBuilding();
let seed = 7, slowest = 0;
const rnd = (n) => { seed = (seed * 16807) % 2147483647; return seed % n; };
const clone = (p) => ({ ...p, charges: p.charges.map((c) => ({ ...c })) });
const move = (c, d) => { c.delay = Math.max(0, Math.min(6, Math.round(c.delay * 10 + d) / 10)); };
const shake = (p) => { const q = clone(p); for (const c of q.charges) move(c, rnd(3) - 1); return q; }; // every delay up to 0.1 s off
const go = (p) => { const t = performance.now(), run = createRun(p); while (!run.done) run.advance(1000); slowest = Math.max(slowest, performance.now() - t); return run; };
const spread = (a) => { a = [...a].sort((x, y) => x - y); return [a[0], a[a.length >> 1], a.at(-1)].map((v) => Math.round(v)).join('/'); };
const tally = (a) => { const o = {}; for (const x of a) o[x] = (o[x] ?? 0) + 1; return Object.entries(o).map(([k, v]) => `${k} ${v}`).join(', '); };
const max = (o) => Math.max(...Object.entries(o).filter(([k]) => k[0] !== 'P' && k[0] !== 'S').map((e) => e[1]));
let bad = 0;
/** One line: plans -> numbers, and how many of them do what the point asks. */
function row(point, name, plans, want, share = 0.9) {
  const r = plans.map((p) => go(p).result), good = r.filter(want).length, ok = good >= share * r.length;
  if (!ok) bad++;
  console.log(`| ${point} | ${name} | ${ok ? 'yes' : 'NO'}, ${good} of ${r.length} | ${tally(r.map((x) => x.how))} | ${spread(r.map((x) => x.inZonePct))} | ${spread(r.map((x) => x.shock))} | ${spread(r.map((x) => x.heightLeftPct))} | ${spread(r.map((x) => 100 * Math.max(...x.neighbours.map((n) => n.hit))))} | ${tally(r.map((x) => `${x.stars}*`))} |`);
  return r;
}
const vary = (p) => Array.from({ length: N }, (_, i) => (i ? shake(p) : p));

console.log('| Point | Plan | As wanted | How it fell | In zone % | Shock | Height left % | Neighbour hit % | Stars |\n|---|---|---|---|---|---|---|---|---|');
const rest = liveUse().use;
row(1, `Nothing fired. Highest column ${Math.round(max(rest) * 100)} %`, [{ prep: [], charges: [] }], (r) => r.how === 'stands' && max(rest) <= 0.6);
row(2, 'Fold: middle first, two floors', vary(fold()), (r) => r.how === 'folded' && r.inZonePct >= 85);
row(3, 'Lay: front row first, row by row', vary(lay()), (r) => r.how === 'laid' && r.side === 'z+');
const lists = ['B4 C4 B3', 'B3 B2 C2', 'B2 B3 C2 C3', 'B4 C4 B3 C3', 'B1 C1 B2', 'C4 D4', 'C1 C2', 'A4 B4', 'E4 F4', 'F2 F3', 'C2 B1', 'C3 C4'].map((l) => few(l.split(' ')));
row(4, 'Too few: 2 to 4 columns', lists, (r) => r.how === 'stands');
row(5, 'Core forgotten', vary(noCore()), (r) => r.how === 'turned' && r.standing.some((id) => id[0] === 'K'));
row(6, 'Plan 2, all at 0.0 s', vary(atOnce(fold())), (r) => r.how === 'dropped' && r.shock > 50 && r.inZonePct < 90);
row(8, 'Rough beginner: ground floor, middle first', vary(rough()), (r) => r.stars >= 1 && r.stars <= 2 && r.heightLeftPct <= 60);
row(9, 'The same with the core weakened on purpose', vary({ ...rough(), prep: [0, 1, 2, 3, 4, 5].flatMap(corePrep), charges: rough().charges.filter((c, i, a) => a.findIndex((d) => d.id === c.id) === i) }), (r) => r.stars === 3, 0.8);
row(9, 'Plan 2 gets 3 stars', vary(fold()), (r) => r.stars === 3, 0.8);
row(10, 'Example allAtOnce', vary(atOnce(rough())), (r) => r.stars === 0 && r.neighbours[0].hit > 0.1 && r.heightLeftPct <= 45);
row('-', 'Wedge: front rows cut on three floors', vary(wedge()), (r) => r.how === 'laid', 0);
row('-', 'Lay, back row charged too', vary(lay({ step: 0.7, back: true })), (r) => r.how === 'laid', 0);
row('-', 'Every second floor (0, 2, 4)', vary((() => { const a = fold(), b = fold({ up: 4 }); return { ...a, charges: [...a.charges, ...b.charges.filter((c) => c.id.endsWith('-4')).map((c) => ({ ...c, delay: Math.round(c.delay * 10 + 3) / 10 }))] }; })()), (r) => r.how === 'folded', 0);
row('-', 'Core first, columns 0.8 s later', vary((() => { const p = fold(); for (const c of p.charges) if (c.id[0] !== 'K') move(c, 8); return p; })()), (r) => r.how === 'folded', 0);
row('-', 'Lay to the back (mirrored)', vary((() => { const p = clone(lay()); p.charges.forEach((c) => { if (c.id[0] === 'K') c.id = c.id.replace(/^K./, (k) => (k === 'K1' ? 'K2' : 'K1')); else c.id = c.id[0] + (5 - c.id[1]) + c.id.slice(2); }); p.goal = 'footprint'; return p; })()), (r) => r.how === 'laid' && r.side === 'z-', 0);

console.log('\nPoint 7, one change to the plan. Same kind of result, and stars at most one apart:');
for (const [name, p] of [['fold', fold()], ['lay', lay()], ['core forgotten', noCore()], ['rough', rough()]]) {
  const base = go(p).result, all = p.charges.length, picks = [...Array(all).keys()].filter((i) => i % Math.max(1, Math.floor(all / 16)) === 0);
  const same = (q) => { const r = go(q).result; return r.how === base.how && Math.abs(r.stars - base.stars) <= 1; };
  const moved = picks.flatMap((i) => [-1, 1].filter((d) => p.charges[i].delay * 10 + d >= 0).map((d) => { const q = clone(p); move(q.charges[i], d); return same(q); }));
  const less = picks.map((i) => { const q = clone(p); q.charges.splice(i, 1); return same(q); });
  const pct = (a) => Math.round(a.filter(Boolean).length / a.length * 100);
  if (pct(moved) < 80 || pct(less) < 80) bad++;
  console.log(`- ${name} (${base.how}, ${base.stars} stars): one delay by 0.1 s ${pct(moved)} % of ${moved.length}; one charge left out ${pct(less)} % of ${less.length}`);
}
console.log(`\nBodies ${B.bodies.length}. Slowest run ${Math.round(slowest)} ms. Points missed: ${bad}`);
