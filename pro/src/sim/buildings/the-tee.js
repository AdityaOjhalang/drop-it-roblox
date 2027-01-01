// Pure data. A golf tee, nine floors high, with a giant golf ball on its roof. golf: the ball and the greens, one for each job (see golf.js). rim: the edge of the shallow cup.
export default {
  id: 'the-tee', name: 'Hole in One',
  grid: { x: [-8, -4, 0, 4, 8], z: [-8, -4, 0, 4, 8], letters: ['A', 'B', 'C', 'D', 'E'], numbers: ['1', '2', '3', '4', '5'], storeys: 9, height: 3.2, plate: 0.42 },
  shape: [{ from: 0, x: [1, 3], z: [1, 3] }, { from: 7, x: [0, 4], z: [0, 4] }],
  rim: { high: 0.8, thick: 0.8 },
  golf: { radius: 5, mass: 90, greens: { front: { x: 0, z: 48, r: 19, close: 11, hole: 6.6 }, right: { x: 51, z: 0, r: 19, close: 11, hole: 6.6, wall: { x0: 16, x1: 17.2, z0: -19, z1: 19, height: 2.4 } } } },
  hinge: 30, sturdy: 0.12, ties: { bend: 2500, bendColumn: 2500 },
  floorMass: 0.968,
  taper: 1,
  columns: { inner: { strength: 1, size: 0.7 }, edge: { strength: 1, size: 0.6 }, corner: { strength: 1, size: 0.6 }, mass: 4, use: 0.4, least: 60 },
  rooms: ['Club room', 'Golf shop', 'Bar', 'Kitchen', 'Store'], hall: 'Lobby',
  facade: { ground: 'glass', upper: 'brick' },
  neighbours: [
    { id: 'clubhouse', name: 'Clubhouse', x0: -38, x1: -26, z0: -9, z1: 7, height: 8 },
  ],
  zones: { front: { x0: -19, x1: 19, z0: 29, z1: 67 }, right: { x0: 32, x1: 70, z0: -19, z1: 19 } },
  goals: { front: { two: 60, three: 65, block: 0.6, pile: 0.5, shock: 900 }, right: { two: 60, three: 65, block: 0.6, pile: 0.5, shock: 900 } },
  sides: { 'z+': 'to the front' },
  prices: { remove: { stair: 600 }, weaken: { column: 250 }, cut: 1000, push: 1300 },
};
