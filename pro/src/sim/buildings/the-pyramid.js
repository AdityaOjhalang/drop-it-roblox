// Pure data. A pyramid on its tip: every storey is wider than the one under it.
export default {
  id: 'the-pyramid', name: 'Upside-down Pyramid',
  grid: { x: [-18, -13.5, -9, -4.5, 0, 4.5, 9, 13.5, 18], z: [-13.5, -9, -4.5, 0, 4.5, 9, 13.5], letters: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I'], numbers: ['1', '2', '3', '4', '5', '6', '7'], storeys: 6, height: 3.2, plate: 0.42 },
  shape: [{ from: 0, x: [3, 5], z: [2, 4] }, { from: 2, x: [2, 6], z: [1, 5] }, { from: 3, x: [1, 7], z: [1, 5] }, { from: 4, x: [0, 8], z: [0, 6] }],
  floorMass: 0.968,
  taper: 1,
  columns: { inner: { strength: 1, size: 0.7 }, edge: { strength: 1, size: 0.6 }, corner: { strength: 1, size: 0.6 }, mass: 4, use: 0.4, least: 60 },
  rooms: ['Library', 'Reading room', 'Archive', 'Office', 'Store'], hall: 'Entrance',
  facade: { ground: 'glass', upper: 'brick' },
  neighbours: [
    { id: 'cinema', name: 'Cinema', x0: -42, x1: -31, z0: -9, z1: 7, height: 9 },
    { id: 'art-school', name: 'School', x0: 31, x1: 42, z0: -9, z1: 7, height: 9 },
    { id: 'popcorn', name: 'Popcorn stand', x0: -29, x1: -22, z0: -6, z1: 6, height: 4, goals: ['popcorn'] }, // it opened before the second job
  ],
  zones: { footprint: { x0: -22, x1: 22, z0: -17, z1: 17 }, popcorn: { x0: -21, x1: 25, z0: -17, z1: 17 } },
  goals: { footprint: { two: 90, three: 95, block: 0.6, pile: 0.5, shock: 70 }, popcorn: { two: 90, three: 95, block: 0.6, pile: 0.5, shock: 70 } },
  sides: { 'z+': 'to the front' },
  prices: { remove: { stair: 600 }, weaken: { column: 250 }, cut: 1000, push: 1300 },
};
