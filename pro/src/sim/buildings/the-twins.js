// Pure data. Two thin towers, and a bridge between them high up. shape and parts: which bays each storey has (see expand).
export default {
  id: 'the-twins', name: 'The Twins',
  grid: { x: [-18, -13.5, -9, -4.5, 0, 4.5, 9, 13.5, 18], z: [-5, 0, 5], letters: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I'], numbers: ['1', '2', '3'], storeys: 14, height: 3.2, plate: 0.42 },
  shape: [{ from: 0, x: [0, 8], z: [0, 2], parts: [{ x: [0, 2], z: [0, 2] }, { x: [6, 8], z: [0, 2] }] }, { from: 9, x: [0, 8], z: [0, 2] }, { from: 11, x: [0, 8], z: [0, 2], parts: [{ x: [0, 2], z: [0, 2] }, { x: [6, 8], z: [0, 2] }] }],
  floorMass: 0.968,
  taper: 1,
  columns: { inner: { strength: 1, size: 0.7 }, edge: { strength: 1, size: 0.6 }, corner: { strength: 1, size: 0.6 }, mass: 4, use: 0.4, least: 60 },
  rooms: ['Office', 'Archive', 'Meeting room', 'Kitchen', 'Store'],
  hall: 'Lobby',
  facade: { ground: 'glass', upper: 'brick' },
  neighbours: [
    { id: 'ice-bar', name: 'Ice bar', x0: -41, x1: -29, z0: -9, z1: 7, height: 9 },
    { id: 'juice-bar', name: 'Juice bar', x0: 29, x1: 41, z0: -9, z1: 7, height: 8, goals: ['meet'] }, // built before the second job
  ],
  zones: { right: { x0: 0, x1: 60, z0: -11, z1: 11 }, meet: { x0: -22, x1: 22, z0: -11, z1: 11 } },
  goals: { right: { two: 60, three: 70, block: 0.6, pile: 0.5, shock: 90 }, meet: { two: 90, three: 93, block: 0.6, pile: 0.5, shock: 75 } },
  sides: { 'z+': 'to the front' },
  prices: { remove: { stair: 600 }, weaken: { column: 250 }, cut: 1000, push: 1300 },
};
