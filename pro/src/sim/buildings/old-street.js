// Pure data. Level 5: four empty old houses in a row, a bakery that stays. Each one has its own supports and its own load; they only meet when one falls on the next.
// Street and numbers are those of the proof (domino/PROOF.md). Every change has to be measured again.
const common = { cores: [], partitions: [], taper: 0.3, facade: { ground: 'brick', upper: 'brick' } };
/** A slim concrete frame: four rows of two columns. Every house has its own letters, so a column is named once in the street. */
const frame = (id, name, x, letters, size, [inner, edge, corner], more) => ({
  ...common, id, name, floorMass: 0.9, walls: [], ties: { thud: 4, rubble: 0.3 },
  grid: { x, z: [-4, 4], letters, numbers: ['1', '2'], storeys: 9, height: 3.2, plate: 0.4 },
  columns: { inner: { strength: inner, size }, edge: { strength: edge, size }, corner: { strength: corner, size }, mass: 3 }, ...more,
});
const usual = [577.945945945946, 288.972972972973, 166.15945945945947];
const bakery = { name: 'Bakery', z0: -6, z1: 6, height: 7, tough: 4 };
export default {
  id: 'old-street', name: 'The old street',
  houses: [
    frame('bookshop', 'Bookshop', [-34, -31, -28, -25], ['A', 'B', 'C', 'D'], 0.6, usual, { rooms: ['Reading room', 'Store', 'Flat'], hall: 'Shop' }),
    // the brick one: four walls across the street carry, there are no columns
    { ...common, id: 'laundry', name: 'Laundry', floorMass: 0.8, columns: null, ties: { bend: 250, thud: 4, rubble: 0.15 }, rooms: ['Drying room', 'Flat', 'Kitchen'], hall: 'Wash house',
      grid: { x: [-17, -14, -11, -8], z: [-4.5, 4.5], letters: ['E', 'F', 'G', 'H'], numbers: ['1', '2'], storeys: 9, height: 3, plate: 0.36 },
      walls: ['E', 'F', 'G', 'H'].map((l, i) => ({ id: `W${l}`, name: `Wall ${l}`, from: [i, 0], to: [i, 1], strength: i % 3 ? 729 : 510.3, thick: 0.4, mass: 14 })) },
    // the firm one: thicker columns that carry only a small part of what they could
    frame('bank', 'Old Bank', [-1, 2, 5, 8], ['J', 'K', 'L', 'M'], 0.75, [855.3600000000001, 427.68000000000006, 245.91600000000003], { rooms: ['Office', 'Archive', 'Office'], hall: 'Counter hall' }),
    frame('hats', 'Hat Shop', [16, 19, 22, 25], ['N', 'P', 'Q', 'R'], 0.6, usual, { rooms: ['Workshop', 'Flat', 'Store'], hall: 'Shop' }),
  ],
  neighbours: [
    { ...bakery, id: 'bakery', x0: 34, x1: 44, goals: ['row'] },
    { ...bakery, id: 'bakery-left', x0: -53, x1: -43, goals: ['one'] }, // in the second job the baker has moved to the other end
  ],
  zones: { row: { x0: -70, x1: 33, z0: -14, z1: 14 }, one: { x0: -42, x1: 61, z0: -14, z1: 14 } },
  goals: { row: { two: 80, three: 90, pile: 0.5 }, one: { two: 80, three: 90, pile: 0.5 } },
  prices: { remove: { wall: 600 }, weaken: { column: 250, wall: 250 }, cut: 1000, push: 1300 },
};
