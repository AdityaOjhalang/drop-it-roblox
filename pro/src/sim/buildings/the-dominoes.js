// Pure data. Five slim towers in a row. towers: the bays of each one; every tower falls and is hit on its own (see expandTowers).
export default {
  id: 'the-dominoes', name: 'The Dominoes', piece: ['domino', 'dominoes'],
  grid: { x: [-23.25, -18.75, -12.75, -8.25, -2.25, 2.25, 8.25, 12.75, 18.75, 23.25], z: [-6, 0, 6], letters: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'], numbers: ['1', '2', '3'], storeys: 8, height: 3.2, plate: 0.42 },
  towers: [0, 2, 4, 6, 8].map((i) => ({ x: [i, i + 1], z: [0, 2], push: i > 2 ? 5 : 1 })), // the last three give in to a push easily, so the row never stops half way; the second one asks for a real push
  ties: { thud: 4, rubble: 0.3, most: 12, drag: 2 },
  floorMass: 0.968,
  taper: 1,
  columns: { inner: { strength: 1, size: 0.6 }, edge: { strength: 1, size: 0.6 }, corner: { strength: 1, size: 0.6 }, mass: 4, use: 0.55, least: 60 },
  rooms: ['Game room', 'Office', 'Store', 'Kitchen', 'Archive'],
  hall: 'Lobby',
  facade: { ground: 'glass', upper: 'brick' },
  neighbours: [
    { id: 'chess-club', name: 'Chess club', x0: -50, x1: -38, z0: -9, z1: 7, height: 9 },
  ],
  zones: { right: { x0: -27, x1: 60, z0: -13, z1: 13 } },
  goals: { right: { two: 80, three: 90, block: 0.6, pile: 0.5, shock: 90 } },
  sides: { 'z+': 'to the front' },
  prices: { remove: { stair: 600 }, weaken: { column: 250 }, cut: 1000, push: 1300 },
};
