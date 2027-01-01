const r = (v) => Math.max(0, Math.round(v * 10) / 10), copy = (p) => structuredClone(p);
const LET = 'ABCD', other = (id, d) => { const [l, row, , ...s] = id; return `${l}${Number(row) + d}-${s.join('')}`; };
/** Twenty small changes of a plan, the same rule for every plan: [what, plan]. More with another k. has(id): is there such a column */
export function smallChanges(plan, has, k = 0) {
  const base = { cut: [], props: [], weaken: [], charges: [], ...plan }, out = [], n = base.charges.length, times = [...new Set(base.charges.map((c) => c.delay))].sort((a, b) => a - b);
  const add = (what, f) => { const p = copy(base); f(p); out.push([what, p]); }, at = (q) => ((k * 3 + q) % n + n) % n;
  const moved = (q, d) => add(`${base.charges[at(q)].id} ${d > 0 ? 'later' : 'earlier'} by 0.1 s`, (p) => { const c = p.charges[at(q)]; c.delay = r(c.delay + d); });
  moved(0, 0.1); moved(5, 0.1); moved(9, 0.1); moved(7, -0.1); moved(11, -0.1);
  for (const g of times.slice(-3)) { add(`whole group ${g} s later by 0.1 s`, (p) => p.charges.forEach((c) => { if (c.delay === g) c.delay = r(g + 0.1); })); if (g) add(`whole group ${g} s earlier by 0.1 s`, (p) => p.charges.forEach((c) => { if (c.delay === g) c.delay = r(g - 0.1); })); }
  for (const q of [2, 6, 10]) add(`without ${base.charges[at(q)].id}`, (p) => p.charges.splice(at(q), 1));
  for (const q of [1, 4, 8]) { const id = base.charges[at(q)].id.replace(/\d+$/, (s) => Number(s) + 1); if (has(id) && !base.charges.some((c) => c.id === id)) add(`${id} charged too`, (p) => p.charges.push({ ...p.charges[at(q)], id })); }
  for (const q of [3, 12]) for (const d of [-1, 1]) { const id = other(base.charges[at(q)].id, d); if (has(id) && !base.charges.some((c) => c.id === id)) add(`${id} instead of ${base.charges[at(q)].id}`, (p) => { p.charges[at(q)].id = id; }); }
  for (const q of [0, 1, 2]) add(`${'ABCD'[(q + k) % 4]}5 on the ground floor weakened too`, (p) => { const id = `${'ABCD'[(q + k) % 4]}5-0`; if (!p.weaken.includes(id)) p.weaken.push(id); });
  if (base.cut.length) for (const q of [0, 5, 7]) add(`tie ${base.cut[(k * 3 + q) % base.cut.length]} forgotten`, (p) => p.cut.splice((k * 3 + q) % base.cut.length, 1));
  for (const q of [13, 14, 15, 16, 17]) if (out.length < 20) moved(q, q % 2 ? 0.1 : -0.1);
  return out.slice(0, 20);
}
