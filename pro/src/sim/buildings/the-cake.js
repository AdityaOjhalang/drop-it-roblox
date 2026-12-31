// Pure data. A wedding cake hotel: four tiers, each stepped in from the one below. shape: which bays each storey has (see expand).
export default {
  id: 'the-cake', name: 'The Wedding Cake',
  grid: { x: [-12.5, -7.5, -2.5, 2.5, 7.5, 12.5], z: [-12.5, -7.5, -2.5, 2.5, 7.5, 12.5], letters: ['A', 'B', 'C', 'D', 'E', 'F'], numbers: ['1', '2', '3', '4', '5', '6'], storeys: 11, height: 3.2, plate: 0.42 },
  shape: [{ from: 0, x: [0, 5], z: [0, 5] }, { from: 3, x: [1, 4], z: [1, 4] }, { from: 6, x: [1, 3], z: [1, 3] }, { from: 9, x: [2, 3], z: [2, 3] }],
  floorMass: 0.968,
  taper: 1,
  columns: { inner: { strength: 1, size: 0.7 }, edge: { strength: 1, size: 0.6 }, corner: { strength: 1, size: 0.6 }, mass: 4, use: 0.4, least: 60 },
  rooms: ['Suite', 'Office', 'Meeting room', 'Kitchen', 'Store'], hall: 'Lobby',
  facade: { ground: 'glass', upper: 'brick' },
  neighbours: [
    { id: 'flower-shop', name: 'Flower shop', x0: -38, x1: -26, z0: -9, z1: 7, height: 9, goals: ['footprint'] }, // gone in the second job
    { id: 'church', name: 'Church', x0: 26, x1: 38, z0: -9, z1: 7, height: 8, goals: ['left'] }, // only in the second job
  ],
  zones: { footprint: { x0: -17, x1: 17, z0: -17, z1: 17 }, left: { x0: -46, x1: 0, z0: -17, z1: 17 } },
  goals: { footprint: { two: 85, three: 90, block: 0.6, pile: 0.5, shock: 75 }, left: { two: 60, three: 65, block: 0.6, pile: 0.5, shock: 90 } },
  sides: { 'z+': 'to the front' },
  prices: { remove: { stair: 600 }, weaken: { column: 250 }, cut: 1000, push: 1300 },
};
