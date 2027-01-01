const r = (v) => Math.max(0, Math.round(v * 10) / 10), copy = (p) => structuredClone(p), L = 'ABCDEFGH';
/** Twenty small changes of a plan, the same rule for every plan: [what, plan]. More with another k */
export function smallChanges(plan, k = 0) {
  const base = { hand: [], weaken: [], charges: [], ...plan }, out = [], cols = base.charges.map((c, i) => i).filter((i) => base.charges[i].id[0] !== 'R'), n = cols.length, at = (q) => cols[(k * 5 + q) % n], used = (id) => base.charges.some((c) => c.id === id);
  const add = (what, f) => { const p = copy(base); f(p); out.push([what, p]); };
  const moved = (q, d) => add(`${base.charges[at(q)].id} by ${d} s`, (p) => { const c = p.charges[at(q)]; c.delay = r(c.delay + d); });
  moved(0, 0.1); moved(5, 0.1); moved(10, 0.1); moved(3, -0.1); moved(8, -0.1); moved(13, -0.1);
  const times = [...new Set(cols.map((i) => base.charges[i].delay))].sort((a, b) => a - b), g = [times[k % times.length], times[(k + (times.length >> 1)) % times.length]];
  for (const [t, d] of [[g[0], 0.1], [g[1], 0.1], [g[1], -0.1]]) add(`all of ${t} s by ${d} s`, (p) => p.charges.forEach((c) => { if (c.id[0] !== 'R' && c.delay === t) c.delay = r(t + d); }));
  for (const q of [2, 7, 12]) add(`without ${base.charges[at(q)].id}`, (p) => p.charges.splice(at(q), 1));
  for (const q of [1, 6]) { const [a, b] = base.charges[at(q)].id.split('-'), id = `${a}-${Number(b) + 1}`; add(`${id} charged too`, (p) => { if (!used(id)) p.charges.push({ ...p.charges[at(q)], id }); }); }
  for (const q of [4, 9]) { const id = base.charges[at(q)].id; const next = `${L[(L.indexOf(id[0]) + 1) % 8]}${id.slice(1)}`; add(`${next} and ${id} swapped`, (p) => { const o = p.charges.find((c) => c.id === next), c = p.charges[at(q)]; if (o) [o.delay, c.delay] = [c.delay, o.delay]; else c.id = next; }); }
  add('one column weakened too', (p) => p.weaken.push(`${L[(k * 3 + 1) % 8]}2-0`));
  add('one column weakened too, 1st floor', (p) => p.weaken.push(`${L[(k * 3 + 4) % 8]}2-1`));
  const other = (id) => `R${(Number(id[1]) + k) % 4 + 1}${id.slice(2)}`; // another quarter of the same turn
  if (base.hand.length) add('another quarter of a turn cut by hand', (p) => { const i = k % p.hand.length; p.hand[i] = other(p.hand[i]); }); else moved(11, 0.1);
  add('another quarter of the lowest turn charged', (p) => { const id = p.charges.find((c) => c.id[0] === 'R')?.id; for (const c of p.charges) if (c.id === id) c.id = other(id); });
  return out;
}
