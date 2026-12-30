// Pure data. Five giant steps up to nothing. The right end is five times as high as the left one. shape and parts: which bays each storey has (see expand).
export default {
  id: 'the-stairs', name: 'The Staircase',
  grid: { x: [-20, -16, -12, -8, -4, 0, 4, 8, 12, 16, 20], z: [-5, 0, 5], letters: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K'], numbers: ['1', '2', '3'], storeys: 10, height: 3.2, plate: 0.42 },
  shape: [{ from: 0, x: [0, 10], z: [0, 2] }, { from: 2, x: [2, 10], z: [0, 2] }, { from: 4, x: [4, 10], z: [0, 2] }, { from: 6, x: [6, 10], z: [0, 2] }, { from: 8, x: [8, 10], z: [0, 2] }],
  floorMass: 0.968,
  taper: 1,
  columns: { inner: { strength: 1, size: 0.7 }, edge: { strength: 1, size: 0.6 }, corner: { strength: 1, size: 0.6 }, mass: 4, use: 0.4, least: 60 },
  rooms: ['Office', 'Archive', 'Meeting room', 'Kitchen', 'Store'],
  hall: 'Lobby',
  facade: { ground: 'glass', upper: 'brick' },
  neighbours: [
    { id: 'shoe-shop', name: 'Shoe shop', x0: -43, x1: -31, z0: -9, z1: 7, height: 8 },
    { id: 'lift-shop', name: 'Lift shop', x0: 31, x1: 43, z0: -9, z1: 7, height: 9, goals: ['footprint'] }, // gone in the second job
  ],
  zones: { footprint: { x0: -23, x1: 23, z0: -10, z1: 10 }, right: { x0: 6, x1: 52, z0: -11, z1: 11 } },
  goals: { footprint: { two: 80, three: 90, block: 0.6, pile: 0.5, shock: 75 }, right: { two: 57, three: 62, block: 0.6, pile: 0.5, shock: 75 } },
  sides: { 'z+': 'to the front' },
  prices: { remove: { stair: 600 }, weaken: { column: 250 }, cut: 1000, push: 1300 },
};
