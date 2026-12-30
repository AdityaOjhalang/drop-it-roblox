// Pure data. Two legs and a bridge over nothing. shape and parts: which bays each storey has (see expand).
export default {
  id: 'the-arch', name: 'The Arch',
  grid: { x: [-18, -13.5, -9, -4.5, 0, 4.5, 9, 13.5, 18], z: [-5, 0, 5], letters: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I'], numbers: ['1', '2', '3'], storeys: 9, height: 3.2, plate: 0.42 },
  shape: [{ from: 0, x: [0, 8], z: [0, 2], parts: [{ x: [0, 2], z: [0, 2] }, { x: [6, 8], z: [0, 2] }] }, { from: 5, x: [0, 8], z: [0, 2], parts: [{ x: [0, 3], z: [0, 2] }, { x: [5, 8], z: [0, 2] }] }, { from: 6, x: [0, 8], z: [0, 2] }],
  floorMass: 0.968,
  taper: 1,
  columns: { inner: { strength: 1, size: 0.7 }, edge: { strength: 1, size: 0.6 }, corner: { strength: 1, size: 0.6 }, mass: 4, use: 0.4, least: 60 },
  rooms: ['Office', 'Archive', 'Meeting room', 'Kitchen', 'Store'], hall: 'Lobby',
  facade: { ground: 'glass', upper: 'brick' },
  neighbours: [
    { id: 'station', name: 'Station', x0: -41, x1: -29, z0: -9, z1: 7, height: 9 },
    { id: 'post', name: 'Post office', x0: 29, x1: 41, z0: -9, z1: 7, height: 9 },
  ],
  zones: { footprint: { x0: -21, x1: 21, z0: -10, z1: 10 }, front: { x0: -23, x1: 23, z0: 0, z1: 38 } },
  goals: { footprint: { two: 80, three: 90, block: 0.6, pile: 0.5, shock: 75 }, front: { two: 75, three: 85, block: 0.6, pile: 0.5, shock: 75 } },
  sides: { 'z+': 'to the front' },
  prices: { remove: { stair: 600 }, weaken: { column: 250 }, cut: 1000, push: 1300 },
};
