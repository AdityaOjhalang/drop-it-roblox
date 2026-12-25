// Pure data. Level 4: a skyscraper with two belt floors. They hold a section together, so every section needs its own cut.
export default {
  id: 'glass-tower', name: 'Glass Tower',
  // joined floors where nobody cuts, single floors where a cut is good and at the belts: 19 storeys for 44 floors
  grid: { x: [-12, -4, 4, 12], z: [-12, -4, 4, 12], letters: ['A', 'B', 'C', 'D'], numbers: ['1', '2', '3', '4'], storeys: 44, height: 3.4, plate: 0.45, floorsPerPiece: [1, 3, 3, 1, 3, 3, 1, 3, 3, 1, 1, 3, 3, 1, 3, 3, 1, 3, 4] },
  belts: { floors: [14, 29], under: 6, share: 0.6, feel: 0.05, strong: 3 },
  floorMass: 0.968,
  taper: 0.25,
  columns: { inner: { strength: 7000, size: 1.6 }, edge: { strength: 4800, size: 1.4 }, corner: { strength: 2800, size: 1.3 }, mass: 8 },
  cores: [{ id: 'K', stair: 'S', name: 'Core', bay: [1, 1], strength: 13500, mass: 55, thick: 0.5 }],
  shockFull: 15,
  ties: { bend: 1500, bendColumn: 1500, bendCore: 20000, thud: 4, rubble: 0.15, calm: 3000, drag: 4, most: 40, iterations: 4 },
  walls: [], partitions: [],
  rooms: ['Office', 'Meeting room', 'Kitchen', 'Office', 'Server room'], hall: 'Lobby',
  facade: { ground: 'glass', upper: 'glass' },
  neighbours: [
    { id: 'left-offices', name: 'Left office block', x0: -54, x1: -36, z0: -20, z1: 20, height: 20, tough: 20, goals: ['sections-down'] },
    { id: 'right-offices', name: 'Right office block', x0: 36, x1: 54, z0: -20, z1: 20, height: 20, tough: 20, goals: ['sections-down'] },
    { id: 'boat-house', name: 'Boat house', x0: -18, x1: 18, z0: 100, z1: 114, height: 8, tough: 30, goals: ['gap'] },
  ],
  zones: { 'sections-down': { x0: -27, x1: 27, z0: -27, z1: 27 }, gap: { x0: -27, x1: 27, z0: 0, z1: 87 } },
  goals: { 'sections-down': { two: 80, three: 88, block: 0.35, pile: 0.2, shock: 90 }, gap: { two: 72, three: 74, block: 0.35, pile: 0.25, shock: 40 } },
  prices: { remove: { stair: 600 }, weaken: { column: 250, core: 500 }, cut: 1000, push: 1300 },
};
