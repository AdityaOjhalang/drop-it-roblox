// Pure data. A giant toilet for a bathroom company: a narrow foot, a bowl that reaches to the front, a flat seat and a tall cistern behind it. shape: which bays each storey has (see expand).
export default {
  id: 'the-throne', name: 'The Throne',
  grid: { x: [-12, -8, -4, 0, 4, 8, 12], z: [-12, -8, -4, 0, 4, 8, 12], letters: ['A', 'B', 'C', 'D', 'E', 'F', 'G'], numbers: ['1', '2', '3', '4', '5', '6', '7'], storeys: 11, height: 3.2, plate: 0.42 },
  shape: [{ from: 0, x: [1, 5], z: [1, 5], parts: [{ x: [1, 2], z: [1, 2] }, { x: [4, 5], z: [1, 2] }, { x: [1, 2], z: [4, 5] }, { x: [4, 5], z: [4, 5] }] }, { from: 3, x: [1, 5], z: [1, 6] }, { from: 5, x: [0, 6], z: [0, 6] }, { from: 6, x: [0, 6], z: [0, 1] }],
  floorMass: 0.968,
  taper: 1,
  columns: { inner: { strength: 1, size: 0.7 }, edge: { strength: 1, size: 0.6 }, corner: { strength: 1, size: 0.6 }, mass: 4, use: 0.4, least: 60 },
  rooms: ['Office', 'Archive', 'Meeting room', 'Kitchen', 'Store'], hall: 'Lobby',
  facade: { ground: 'glass', upper: 'brick' },
  neighbours: [
    { id: 'restaurant', name: 'Restaurant', x0: -34, x1: -22, z0: -9, z1: 7, height: 8 },
    { id: 'car-wash', name: 'Car wash', x0: 22, x1: 34, z0: -9, z1: 7, height: 8 },
  ],
  zones: { front: { x0: -17, x1: 17, z0: 0, z1: 38 }, footprint: { x0: -17, x1: 17, z0: -14, z1: 12 } },
  goals: { front: { two: 60, three: 65, block: 0.6, pile: 0.5, shock: 90 }, footprint: { two: 82, three: 85, block: 0.6, pile: 0.5, shock: 75 } },
  sides: { 'z+': 'to the front' },
  prices: { remove: { stair: 600 }, weaken: { column: 250 }, cut: 1000, push: 1300 },
};
