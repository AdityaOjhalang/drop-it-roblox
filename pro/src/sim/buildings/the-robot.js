// Pure data. Two legs, a belly, two arms and a head. shape and parts: which bays each storey has (see expand).
export default {
  id: 'the-robot', name: 'The Robot',
  grid: { x: [-18, -13.5, -9, -4.5, 0, 4.5, 9, 13.5, 18], z: [-5, 0, 5], letters: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I'], numbers: ['1', '2', '3'], storeys: 14, height: 3.2, plate: 0.42 },
  shape: [{ from: 0, x: [2, 6], z: [0, 2], parts: [{ x: [2, 3], z: [0, 2] }, { x: [5, 6], z: [0, 2] }] }, { from: 4, x: [2, 6], z: [0, 2] }, { from: 7, x: [1, 7], z: [0, 2] }, { from: 8, x: [0, 8], z: [0, 2] }, { from: 10, x: [3, 5], z: [0, 2] }],
  floorMass: 0.968,
  taper: 1,
  columns: { inner: { strength: 1, size: 0.7 }, edge: { strength: 1, size: 0.6 }, corner: { strength: 1, size: 0.6 }, mass: 4, use: 0.4, least: 60 },
  rooms: ['Office', 'Archive', 'Meeting room', 'Kitchen', 'Store'], hall: 'Lobby',
  facade: { ground: 'glass', upper: 'brick' },
  neighbours: [
    { id: 'toy-shop', name: 'Toy shop', x0: -42, x1: -30, z0: -12, z1: 45, height: 9 },
    { id: 'arcade', name: 'Arcade', x0: 30, x1: 42, z0: -12, z1: 45, height: 9 },
  ],
  zones: { front: { x0: -22, x1: 22, z0: 0, z1: 50 }, sit: { x0: -21, x1: 21, z0: -11, z1: 11 } },
  goals: { front: { two: 58, three: 72, block: 0.6, pile: 0.5, shock: 90 }, sit: { two: 92, three: 93, block: 0.6, pile: 0.5, shock: 75 } },
  sides: { 'z+': 'to the front' },
  prices: { remove: { stair: 600 }, weaken: { column: 250 }, cut: 1000, push: 1300 },
};
