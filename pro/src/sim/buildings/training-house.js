// Pure data. The training house: a slim tower of six floors on six columns, no core, a hut close on each side. Left side first it tips
// over like a tree and lands on the left hut, middle first it folds in between them (test/training.test.js).
// frail: only for the eye, a hit crushes the hut from end to end (look/bite.js).
export default {
  id: 'training-house', name: 'Training House',
  grid: { x: [-3.5, 0, 3.5], z: [-3.5, 3.5], letters: ['A', 'B', 'C'], numbers: ['1', '2'], storeys: 6, height: 3.2, plate: 0.42 },
  floorMass: 0.968,
  taper: 0.55,
  columns: { inner: { strength: 200, size: 0.6 }, edge: { strength: 130, size: 0.5 }, corner: { strength: 85, size: 0.42 }, mass: 4 },
  rooms: ['Office', 'Store', 'Workshop'], hall: 'Hall',
  facade: { ground: 'glass', upper: 'brick' },
  neighbours: [
    { id: 'left-hut', name: 'Left hut', x0: -12.5, x1: -6.5, z0: -4, z1: 4, height: 4, frail: true },
    { id: 'right-hut', name: 'Right hut', x0: 6.5, x1: 12.5, z0: -4, z1: 4, height: 4, frail: true },
  ],
  zones: { footprint: { x0: -6, x1: 6, z0: -6.5, z1: 6.5 } },
  goals: { footprint: { two: 80, three: 90, block: 0.6, pile: 0.5, shock: 55 } },
  prices: { remove: {}, weaken: { column: 250 }, cut: 1000, push: 1300 },
};
