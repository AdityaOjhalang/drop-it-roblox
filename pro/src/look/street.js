// A row of houses for the eye: each house is built as if it stood alone, then all of them are put together as one, with the bodies counted through the street.
const LOOK = { bookshop: 'old-bookshop', laundry: 'old-laundry', bank: 'old-bank', hats: 'old-hats' }; // their faces: old-houses.js

/** @param make  harbourHouse(building): the drawing of one house */
export function streetHouse(building, make) {
  const subs = building.houses.map((h) => make({ ...h, belts: null, style: LOOK[h.id] }));
  const falls = new Map(), parts = [], windows = [], labels = [], members = new Map();
  subs.forEach((s, k) => {
    const { bodies0 } = building.houses[k], on = (b) => (b >= 0 ? b + bodies0 : b);
    for (const p of s.parts) parts.push({ ...p, bd: on(p.bd), id: p.id });
    for (const w of s.windows) windows.push({ ...w, b: on(w.b) });
    for (const l of s.labels) labels.push({ ...l, b: on(l.b) });
    for (const [b, list] of s.falls) falls.set(on(b), list);
    for (const [id, m] of s.members) members.set(id, { ...m, body: on(m.body), house: k });
  });
  const { x: xs, z: zs, levels } = building.grid, tallest = subs.reduce((a, b) => (b.size.roofTop > a.size.roofTop ? b : a));
  return { ...tallest, falls, parts, windows, labels, members, xs, zs, levels, bodies: building.bodies, belts: null, style: 'old-street',
    size: { ...tallest.size, w: xs.at(-1) - xs[0], d: zs.at(-1) - zs[0], h: levels.at(-1) }, houses: subs };
}
