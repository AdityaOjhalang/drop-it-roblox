// Pure data. A giant letter T: a slim tower with a long bar on top.
export default {
  id: 'the-t', name: 'The Big T',
  grid: { x: [-20, -15, -10, -5, 0, 5, 10, 15, 20], z: [-7.5, -2.5, 2.5, 7.5], letters: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I'], numbers: ['1', '2', '3', '4'], storeys: 13, height: 3.2, plate: 0.42 },
  shape: [{ from: 0, x: [3, 5], z: [0, 3] }, { from: 9, x: [2, 6], z: [0, 3] }, { from: 10, x: [0, 8], z: [0, 3] }],
  floorMass: 0.968,
  taper: 1,
  columns: { inner: { strength: 1, size: 0.8 }, edge: { strength: 1, size: 0.7 }, corner: { strength: 1, size: 0.7 }, mass: 4, use: 0.4, least: 60 },
  rooms: ['Office', 'Archive', 'Meeting room', 'Kitchen', 'Store'], hall: 'Lobby',
  facade: { ground: 'glass', upper: 'brick' },
  neighbours: [
    { id: 'left-row', name: 'Left row of houses', x0: -46, x1: -33, z0: -12, z1: 60, height: 9 },
    { id: 'right-row', name: 'Right row of houses', x0: 33, x1: 46, z0: -12, z1: 60, height: 9 },
  ],
  zones: { front: { x0: -24, x1: 24, z0: 0, z1: 60 }, down: { x0: -25, x1: 25, z0: -12, z1: 12 } },
  goals: { front: { two: 65, three: 75, block: 0.5, pile: 0.5, shock: 90 }, down: { two: 85, three: 90, block: 0.5, pile: 0.5, shock: 95 } },
  sides: { 'z+': 'to the front' },
  prices: { remove: { stair: 600 }, weaken: { column: 250 }, cut: 1000, push: 1300 },
};
