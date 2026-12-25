// Pure data. Level 2: the walls ACROSS the house carry, the long walls do not.
const cross = (letter, i, j, strength) => ({ id: `W${letter}${j + 1}`, name: `Wall ${letter} ${j ? 'front' : 'back'}`, from: [i, j], to: [i, j + 1], strength, thick: 0.36, mass: 11 });
const long = (n, name, ...spots) => ({ id: `L${n}`, name, spots, strength: 60, thick: 0.24, mass: 4, charges: 1, brittle: true });
export default {
  id: 'brick-house', name: 'Brick House',
  grid: { x: [-12.5, -7.5, -2.5, 2.5, 7.5, 12.5], z: [-5, 0, 5], letters: ['A', 'B', 'C', 'D', 'E', 'F'], numbers: ['1', '2', '3'], storeys: 12, height: 3, plate: 0.36 },
  floorMass: 0.8,
  taper: 0.3,
  columns: null,
  cores: [{ id: 'K', stair: 'S', name: 'Core', bay: [2, 0], strength: 1050, mass: 26, thick: 0.3 }],
  walls: [
    cross('A', 0, 0, 660), cross('A', 0, 1, 660), cross('B', 1, 0, 900), cross('B', 1, 1, 900), cross('C', 2, 1, 820),
    cross('D', 3, 1, 820), cross('E', 4, 0, 900), cross('E', 4, 1, 900), cross('F', 5, 0, 560), cross('F', 5, 1, 560),
  ],
  partitions: [
    long(1, 'Wall A to B', { from: [0, 1], to: [1, 1] }), long(2, 'Wall B to C', { from: [1, 1], to: [2, 1] }),
    long(3, 'Wall D to E', { from: [3, 1], to: [4, 1] }), long(4, 'Wall E to F', { from: [4, 1], to: [5, 1] }),
  ],
  // one heavier part: the water tanks and the laundry under the roof, at the left end
  heavy: [{ name: 'Laundry and water tanks', bays: [[0, 0], [0, 1]], floors: [10, 11], mass: 30 }],
  // floors only rest on brick walls: they hold together less than cast concrete. A smashed wall is loose bricks: it hits with a small part of its weight
  ties: { bend: 250, rubble: 0.15 },
  balconies: { side: 'z+', depth: 1.5 },
  rooms: ['Bedroom', 'Kitchen', 'Living room', 'Bathroom', 'Child’s room'], hall: 'Hall',
  facade: { ground: 'brick', upper: 'brick' },
  neighbours: [
    { id: 'school', name: 'Music school', x0: -34, x1: -22, z0: -7, z1: 7, height: 9 },
    { id: 'corner-shop', name: 'Corner shop', x0: 22, x1: 34, z0: -7, z1: 7, height: 6, goals: ['footprint'] }, // gone in the second job
  ],
  zones: { footprint: { x0: -16.5, x1: 16.5, z0: -10, z1: 10 }, away: { x0: -7.5, x1: 45, z0: -12, z1: 12 } },
  goals: { footprint: { two: 80, three: 90, block: 0.6, pile: 0.28, shock: 55 }, away: { two: 82, three: 88, block: 0.75, pile: 0.66, shock: 80 } },
  prices: { remove: { partition: 150, wall: 600, stair: 600 }, weaken: { wall: 300, core: 500 }, cut: 1000, push: 1300 },
};
