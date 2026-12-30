// Pure data. Six bowling pins in a triangle, the first one at the front. towers: the bays of each one (see expandTowers); swell: how far each floor
// reaches out over its four columns. That makes the belly, the neck and the head.
const pin = (i, j, push) => ({ x: [2 * i, 2 * i + 1], z: [2 * j, 2 * j + 1], push });
export default {
  id: 'the-pins', name: 'The Bowling Pins', piece: ['pin', 'pins'], strike: true,
  grid: { x: [-11.6, -8.4, -6.6, -3.4, -1.6, 1.6, 3.4, 6.6, 8.4, 11.6], z: [-11.6, -8.4, -1.6, 1.6, 8.4, 11.6], letters: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'], numbers: ['1', '2', '3', '4', '5', '6'], storeys: 12, height: 3.2, plate: 0.42 },
  towers: [pin(2, 2), pin(1, 1, 1.2), pin(3, 1, 1.2), pin(0, 0, 4), pin(2, 0, 4), pin(4, 0, 4)],
  swell: [0.9, 1.6, 2.3, 2.7, 2.7, 2.2, 1.5, 0.9, 0.8, 1.2, 1.45, 0.9],
  ties: { thud: 4, rubble: 0.3, most: 14, drag: 1 },
  floorMass: 0.968,
  taper: 1,
  columns: { inner: { strength: 1, size: 0.6 }, edge: { strength: 1, size: 0.6 }, corner: { strength: 1, size: 0.6 }, mass: 4, use: 0.55, least: 60 },
  rooms: ['Shoe store', 'Office', 'Snack bar', 'Kitchen', 'Trophy room'],
  hall: 'Lobby',
  facade: { ground: 'glass', upper: 'brick' },
  neighbours: [
    { id: 'shoe-rental', name: 'Shoe rental', x0: -46, x1: -34, z0: 8, z1: 24, height: 7 },
  ],
  zones: { footprint: { x0: -40, x1: 40, z0: -60, z1: 20 } },
  goals: { footprint: { two: 80, three: 90, block: 0.6, pile: 0.5, shock: 90 } },
  sides: { 'z+': 'to the front' },
  prices: { remove: { stair: 600 }, weaken: { column: 250 }, cut: 1000, push: 1300 },
};
