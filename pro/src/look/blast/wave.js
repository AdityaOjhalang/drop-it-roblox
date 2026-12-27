// How the charges of the Glass Tower are seen: only looks, the fall is the same. Pure data, no three.js: the film asks it too.
//   shownAt: the charges of one floor that go in one tick are seen one after the other, along the floor; the last one at its own tick, so no
//   column breaks before its charge is seen.
//   floorWave: between the floors that are fired the wave goes from floor to floor: windows burst, dust comes out, a short warm light behind
//   the glass, clearly weaker than a charge.
const EACH = 3, MOST = 27; // ticks between two neighbours on a floor, and for a whole floor

/** event -> tick at which this charge is seen and heard. It begins at the back right corner and goes round both ways to the front left one */
export function shownAt(events) {
  const out = new Map(), floors = new Map();
  for (const e of events) if (e.type === 'blast') { const k = `${e.tick} ${e.storey}`; (floors.get(k) ?? floors.set(k, []).get(k)).push(e); }
  for (const list of floors.values()) {
    // no drum machine: one to four pictures lie between two of them. The first and the last keep their moments
    const n = list.length - 1, all = Math.round(n * Math.min(EACH, MOST / Math.max(1, n))), gap = Array.from({ length: n }, (_, i) => 1 + 3 * ((Math.sin((i + 1) * 78.233 + list[0].storey * 3.7) * 43758.5453 % 1 + 1) % 1)), sum = gap.reduce((a, b) => a + b, 0);
    let past = 0;
    [...list].sort((a, b) => (a.z - a.x * 0.8) - (b.z - b.x * 0.8)).forEach((e, i) => { if (i) past += gap[i - 1]; out.set(e, e.tick - all + (n ? Math.round(all * past / sum) : 0)); });
  }
  return out;
}

/** The same wave for the eye, one entry for every real floor (3.4 m) that has no charge: [{ tick, y, strength }]. An even beat down the house: from one
 *  charged floor to the next every floor takes the same time. Above the first and beyond the last charged floor it runs on, weaker and weaker, so a plan
 *  with charges at the foot only is seen as one: strong at the foot, a short weak run above it. */
export function rhythm(events, high, floor = 3.4) {
  const seen = shownAt(events), at = new Map(), out = [], most = Math.round(high / floor) - 1;
  for (const [e, tick] of seen) { const f = Math.floor(e.y / floor); at.set(f, Math.min(at.get(f) ?? Infinity, tick)); }
  const list = [...at].sort((a, b) => a[1] - b[1] || b[0] - a[0]), add = (f, tick, strength) => { if (f >= 0 && f <= most && !at.has(f)) out.push({ tick, y: (f + 0.5) * floor, strength }); };
  for (let k = 0; k + 1 < list.length; k++) { const [a, t0] = list[k], [b, t1] = list[k + 1], n = Math.abs(a - b); for (let i = 1; i < n; i++) add(a + Math.sign(b - a) * i, t0 + (t1 - t0) * i / n, 1); }
  if (!list.length) return out;
  const run = (from, tick, dir, strength, floors) => { for (let i = 1; i <= floors; i++) add(from + dir * i, tick + i * 3, strength * (1 - i / (floors + 1))); };
  if (list.length > 1) run(list[0][0], list[0][1], Math.sign(list[0][0] - list[1][0]), 1, 12);
  else run(list[0][0], list[0][1], list[0][0] > most / 2 ? -1 : 1, 0.75, 14);
  return out.sort((a, b) => a.tick - b.tick);
}

/** [{ tick, storey, strength }] in the order of the ticks. storeys: how many the house has */
export function floorWave(events, storeys) {
  const seen = shownAt(events), fired = new Map(), out = [];
  for (const [e, tick] of seen) { const f = fired.get(e.storey) ?? fired.set(e.storey, { storey: e.storey, from: tick, to: tick }).get(e.storey); f.from = Math.min(f.from, tick); f.to = Math.max(f.to, tick); }
  const list = [...fired.values()].sort((a, b) => a.from - b.from || b.storey - a.storey), has = (s) => fired.has(s);
  for (let k = 0; k + 1 < list.length; k++) {
    const a = list[k], b = list[k + 1], n = Math.abs(a.storey - b.storey), dir = Math.sign(b.storey - a.storey), t0 = a.from + 8, t1 = Math.max(b.from, t0 + n * 3);
    for (let i = 1; i < n; i++) if (!has(a.storey + dir * i)) out.push({ tick: t0 + (t1 - t0) * i / n, storey: a.storey + dir * i, strength: 1 });
  }
  // from the last floor, and from an only one, it runs on and dies away
  const last = list.at(-1);
  if (last) for (const dir of [1, -1]) for (let i = 1; i < 9; i++) { const s = last.storey + dir * i; if (s < 0 || s >= storeys || has(s) || out.some((o) => o.storey === s)) break; out.push({ tick: last.from + 8 + i * 8, storey: s, strength: 1 - i / 10 }); }
  return out.sort((a, b) => a.tick - b.tick);
}
