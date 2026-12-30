// Pure data. A chair for a giant: four legs, a seat and a back, eleven floors. shape and parts: which bays each storey has (see expand).
export default {
  id: 'the-chair', name: 'The Giant Chair',
  grid: { x: [-10, -5, 0, 5, 10], z: [-10, -5, 0, 5, 10], letters: ['A', 'B', 'C', 'D', 'E'], numbers: ['1', '2', '3', '4', '5'], storeys: 11, height: 3.2, plate: 0.42 },
  shape: [{ from: 0, x: [0, 4], z: [0, 4], parts: [{ x: [0, 1], z: [0, 1] }, { x: [3, 4], z: [0, 1] }, { x: [0, 1], z: [3, 4] }, { x: [3, 4], z: [3, 4] }] }, { from: 4, x: [0, 4], z: [0, 4] }, { from: 6, x: [0, 4], z: [0, 1] }],
  floorMass: 0.968,
  taper: 1,
  columns: { inner: { strength: 1, size: 0.7 }, edge: { strength: 1, size: 0.6 }, corner: { strength: 1, size: 0.6 }, mass: 4, use: 0.4, least: 60 },
  rooms: ['Office', 'Archive', 'Meeting room', 'Kitchen', 'Store'], hall: 'Lobby',
  facade: { ground: 'glass', upper: 'brick' },
  neighbours: [
    { id: 'bakery', name: 'Bakery', x0: -34, x1: -22, z0: -9, z1: 7, height: 8 },
    { id: 'museum', name: 'Museum', x0: 22, x1: 34, z0: -9, z1: 7, height: 9, goals: ['front'] }, // gone in the second job
  ],
  zones: { front: { x0: -17, x1: 17, z0: 0, z1: 38 }, right: { x0: 0, x1: 38, z0: -17, z1: 17 } },
  goals: { front: { two: 60, three: 70, block: 0.6, pile: 0.5, shock: 90 }, right: { two: 62, three: 70, block: 0.6, pile: 0.5, shock: 90 } },
  sides: { 'z+': 'to the front' },
  prices: { remove: { stair: 600 }, weaken: { column: 250 }, cut: 1000, push: 1300 },
};
