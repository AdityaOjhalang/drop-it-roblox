// Pure data. A wide head on a thin stem: nine columns at the bottom carry everything. shape: which bays each storey has (see expand).
export default {
  id: 'the-mushroom', name: 'The Mushroom',
  grid: { x: [-13.5, -9, -4.5, 0, 4.5, 9, 13.5], z: [-13.5, -9, -4.5, 0, 4.5, 9, 13.5], letters: ['A', 'B', 'C', 'D', 'E', 'F', 'G'], numbers: ['1', '2', '3', '4', '5', '6', '7'], storeys: 9, height: 3.2, plate: 0.42 },
  shape: [{ from: 0, x: [2, 4], z: [2, 4] }, { from: 5, x: [1, 5], z: [1, 5] }, { from: 6, x: [0, 6], z: [0, 6] }, { from: 8, x: [1, 5], z: [1, 5] }],
  floorMass: 0.968,
  taper: 1,
  columns: { inner: { strength: 1, size: 0.7 }, edge: { strength: 1, size: 0.6 }, corner: { strength: 1, size: 0.6 }, mass: 4, use: 0.4, least: 60 },
  rooms: ['Studio', 'Gallery', 'Meeting room', 'Kitchen', 'Store'], hall: 'Lobby',
  facade: { ground: 'glass', upper: 'brick' },
  neighbours: [
    { id: 'hotel', name: 'Hotel', x0: -38, x1: -26, z0: -9, z1: 7, height: 9 },
    { id: 'bank', name: 'Bank', x0: -9, x1: 11, z0: -39, z1: -27, height: 7 },
    { id: 'kiosk', name: 'Kiosk', x0: -7, x1: 7, z0: 16, z1: 23, height: 4, goals: ['kiosk'] }, // it opened before the second job
  ],
  zones: { footprint: { x0: -17, x1: 17, z0: -17, z1: 17 }, kiosk: { x0: -17, x1: 17, z0: -20, z1: 15.5 } },
  goals: { footprint: { two: 80, three: 90, block: 0.6, pile: 0.5, shock: 70 }, kiosk: { two: 85, three: 92, block: 0.6, pile: 0.5, shock: 70 } },
  sides: { 'z+': 'to the front' },
  prices: { remove: { stair: 600 }, weaken: { column: 250 }, cut: 1000, push: 1300 },
};
