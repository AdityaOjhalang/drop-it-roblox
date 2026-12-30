// Pure data. Tail, two pairs of legs, a long neck and a head that hangs out over nothing. shape and parts: which bays each storey has (see expand).
export default {
  id: 'the-dino', name: 'The Dinosaur',
  grid: { x: [-20, -16, -12, -8, -4, 0, 4, 8, 12, 16, 20], z: [-5, 0, 5], letters: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K'], numbers: ['1', '2', '3'], storeys: 12, height: 3.2, plate: 0.42 },
  shape: [{ from: 0, x: [2, 6], z: [0, 2], parts: [{ x: [2, 3], z: [0, 2] }, { x: [5, 6], z: [0, 2] }] }, { from: 2, x: [0, 6], z: [0, 2], parts: [{ x: [0, 1], z: [0, 2] }, { x: [2, 3], z: [0, 2] }, { x: [5, 6], z: [0, 2] }] }, { from: 3, x: [0, 8], z: [0, 2] }, { from: 4, x: [1, 8], z: [0, 2] }, { from: 5, x: [2, 8], z: [0, 2], parts: [{ x: [2, 6], z: [0, 2] }, { x: [7, 8], z: [0, 2] }] }, { from: 6, x: [7, 8], z: [0, 2] }, { from: 10, x: [7, 10], z: [0, 2] }],
  floorMass: 0.968,
  taper: 1,
  columns: { inner: { strength: 1, size: 0.7 }, edge: { strength: 1, size: 0.6 }, corner: { strength: 1, size: 0.6 }, mass: 4, use: 0.4, least: 60 },
  rooms: ['Office', 'Archive', 'Meeting room', 'Kitchen', 'Store'],
  hall: 'Lobby',
  facade: { ground: 'glass', upper: 'brick' },
  neighbours: [
    { id: 'museum', name: 'Museum', x0: -43, x1: -31, z0: -9, z1: 7, height: 9 },
    { id: 'flower-shop', name: 'Flower shop', x0: 28, x1: 40, z0: -9, z1: 7, height: 8 },
  ],
  zones: { footprint: { x0: -23, x1: 23, z0: -10, z1: 10 }, front: { x0: -26, x1: 26, z0: -1, z1: 28 } },
  goals: { footprint: { two: 80, three: 90, block: 0.6, pile: 0.5, shock: 75 }, front: { two: 75, three: 84, block: 0.6, pile: 0.5, shock: 75 } },
  sides: { 'z+': 'to the front' },
  prices: { remove: { stair: 600 }, weaken: { column: 250 }, cut: 1000, push: 1300 },
};
