// Pure data. Six blocks, each one shoved to the other side. shape and parts: which bays each storey has (see expand).
export default {
  id: 'the-zigzag', name: 'The Zigzag',
  grid: { x: [-11.25, -6.75, -2.25, 2.25, 6.75, 11.25], z: [-6.75, -2.25, 2.25, 6.75], letters: ['A', 'B', 'C', 'D', 'E', 'F'], numbers: ['1', '2', '3', '4'], storeys: 12, height: 3.2, plate: 0.42 },
  shape: [{ from: 0, x: [0, 3], z: [0, 3] }, { from: 2, x: [2, 5], z: [0, 3] }, { from: 4, x: [0, 3], z: [0, 3] }, { from: 6, x: [2, 5], z: [0, 3] }, { from: 8, x: [0, 3], z: [0, 3] }, { from: 10, x: [2, 5], z: [0, 3] }],
  floorMass: 0.968,
  taper: 1,
  columns: { inner: { strength: 1, size: 0.7 }, edge: { strength: 1, size: 0.6 }, corner: { strength: 1, size: 0.6 }, mass: 4, use: 0.4, least: 60 },
  rooms: ['Office', 'Archive', 'Meeting room', 'Kitchen', 'Store'], hall: 'Lobby',
  facade: { ground: 'glass', upper: 'brick' },
  neighbours: [
    { id: 'pool', name: 'Pool', x0: -37, x1: -25, z0: -9, z1: 7, height: 8 },
    { id: 'library', name: 'Library', x0: 25, x1: 37, z0: -9, z1: 7, height: 9 },
  ],
  zones: { footprint: { x0: -15, x1: 15, z0: -11, z1: 11 }, front: { x0: -17, x1: 17, z0: 0, z1: 44 } },
  goals: { footprint: { two: 80, three: 88, block: 0.6, pile: 0.5, shock: 75 }, front: { two: 74, three: 80, block: 0.6, pile: 0.5, shock: 75 } },
  sides: { 'z+': 'to the front' },
  prices: { remove: { stair: 600 }, weaken: { column: 250 }, cut: 1000, push: 1300 },
};
