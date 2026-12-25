// Pure data (valid JSON values only). Nothing in the rules knows this building.
export default {
  id: 'harbour-house', name: 'Harbour House',
  grid: { x: [-15, -9, -3, 3, 9, 15], z: [-6.3, -2.1, 2.1, 6.3], letters: ['A', 'B', 'C', 'D', 'E', 'F'], numbers: ['1', '2', '3', '4'], storeys: 6, height: 3.2, plate: 0.42 },
  floorMass: 0.968,
  taper: 0.55,
  columns: { inner: { strength: 320, size: 0.6 }, edge: { strength: 205, size: 0.5 }, corner: { strength: 135, size: 0.42 }, mass: 4 },
  cores: [{ id: 'K', stair: 'S', name: 'Core', bay: [3, 1], strength: 950, mass: 32, thick: 0.3 }],
  walls: [{ id: 'WA', name: 'Gable wall', from: [0, 1], to: [0, 2], strength: 160, thick: 0.36, mass: 9 }],
  partitions: [{ id: 'P1', name: 'Partition', spots: [{ from: [1, 1], to: [1, 2] }, { from: [2, 1], to: [2, 2] }], strength: 60, thick: 0.14, mass: 3 }],
  rooms: ['Office', 'Archive', 'Meeting room', 'Kitchen', 'Store'], hall: 'Hall',
  facade: { ground: 'glass', upper: 'brick' },
  neighbours: [
    { id: 'bakery', name: 'Bakery', x0: -31, x1: -21, z0: -8, z1: 6, height: 6 },
    { id: 'workshop', name: 'Workshop', x0: -10, x1: 12, z0: -27, z1: -17, height: 5 },
  ],
  zones: { footprint: { x0: -18, x1: 18, z0: -9.3, z1: 9.3 }, carpark: { x0: -18, x1: 18, z0: 2.1, z1: 33 } },
  goals: { footprint: { two: 80, three: 90, block: 0.6, pile: 0.42, shock: 55 }, carpark: { two: 55, three: 70, block: 0.6, pile: 0.6, shock: 80 } },
  sides: { 'z+': 'to the front, into the car park' },
  prices: { remove: { partition: 150, wall: 500, stair: 600 }, weaken: { column: 250, wall: 250, core: 500 }, cut: 1000, push: 1300 },
};
