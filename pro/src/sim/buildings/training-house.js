// Pure data. The training house: twelve columns on each of three floors, no core, a hut close on each side. All at once it bursts over
// both huts, middle first it folds in between them (test/training.test.js).
export default {
  id: 'training-house', name: 'Training House',
  grid: { x: [-9, -3, 3, 9], z: [-5, 0, 5], letters: ['A', 'B', 'C', 'D'], numbers: ['1', '2', '3'], storeys: 3, height: 3.2, plate: 0.42 },
  floorMass: 0.968,
  taper: 0.55,
  columns: { inner: { strength: 200, size: 0.6 }, edge: { strength: 130, size: 0.5 }, corner: { strength: 85, size: 0.42 }, mass: 4 },
  rooms: ['Office', 'Store', 'Workshop'], hall: 'Hall',
  facade: { ground: 'glass', upper: 'brick' },
  neighbours: [
    { id: 'left-hut', name: 'Left hut', x0: -17, x1: -11, z0: -4.5, z1: 3.5, height: 4 },
    { id: 'right-hut', name: 'Right hut', x0: 11, x1: 17, z0: -4.5, z1: 3.5, height: 4 },
  ],
  zones: { footprint: { x0: -10.4, x1: 10.4, z0: -7.2, z1: 7.2 } },
  goals: { footprint: { two: 80, three: 90, block: 0.6, pile: 0.5, shock: 55 } },
  prices: { remove: {}, weaken: { column: 250 }, cut: 1000, push: 1300 },
};
