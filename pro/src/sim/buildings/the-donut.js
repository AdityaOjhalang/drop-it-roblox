// Pure data. A ring that stands up: one looks through the hole in the middle. shape and parts: which bays each storey has (see expand).
export default {
  id: 'the-donut', name: 'The Donut',
  grid: { x: [-20, -16, -12, -8, -4, 0, 4, 8, 12, 16, 20], z: [-4.5, 0, 4.5], letters: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K'], numbers: ['1', '2', '3'], storeys: 12, height: 3.2, plate: 0.42 },
  shape: [{ from: 0, x: [3, 7], z: [0, 2] }, { from: 1, x: [2, 8], z: [0, 2] }, { from: 2, x: [1, 9], z: [0, 2] }, { from: 3, x: [1, 9], z: [0, 2], parts: [{ x: [1, 4], z: [0, 2] }, { x: [6, 9], z: [0, 2] }] }, { from: 4, x: [0, 10], z: [0, 2], parts: [{ x: [0, 3], z: [0, 2] }, { x: [7, 10], z: [0, 2] }] }, { from: 8, x: [1, 9], z: [0, 2], parts: [{ x: [1, 4], z: [0, 2] }, { x: [6, 9], z: [0, 2] }] }, { from: 9, x: [1, 9], z: [0, 2] }, { from: 10, x: [2, 8], z: [0, 2] }, { from: 11, x: [3, 7], z: [0, 2] }],
  floorMass: 0.968,
  taper: 1,
  columns: { inner: { strength: 1, size: 0.7 }, edge: { strength: 1, size: 0.6 }, corner: { strength: 1, size: 0.6 }, mass: 4, use: 0.4, least: 60 },
  rooms: ['Office', 'Archive', 'Meeting room', 'Kitchen', 'Store'],
  hall: 'Lobby',
  facade: { ground: 'glass', upper: 'brick' },
  neighbours: [
    { id: 'coffee-bar', name: 'Coffee bar', x0: -44, x1: -32, z0: -12, z1: 45, height: 9 },
    { id: 'gym', name: 'Gym', x0: 32, x1: 44, z0: -12, z1: 45, height: 9 },
  ],
  zones: { front: { x0: -24, x1: 24, z0: 0, z1: 48 }, down: { x0: -23, x1: 23, z0: -10, z1: 10 } },
  goals: { front: { two: 70, three: 75, block: 0.6, pile: 0.5, shock: 90 }, down: { two: 88, three: 92, block: 0.6, pile: 0.5, shock: 75 } },
  sides: { 'z+': 'to the front' },
  prices: { remove: { stair: 600 }, weaken: { column: 250 }, cut: 1000, push: 1300 },
};
