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
  for (const list of floors.values()) [...list].sort((a, b) => (a.z - a.x * 0.8) - (b.z - b.x * 0.8)).forEach((e, i) => out.set(e, e.tick - Math.round((list.length - 1 - i) * Math.min(EACH, MOST / Math.max(1, list.length - 1)))));
  return out;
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
