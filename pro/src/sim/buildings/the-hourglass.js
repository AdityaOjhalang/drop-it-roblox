// Pure data. Wide, thin, wide. The waist is the weak spot, and it is not on the ground. shape and parts: which bays each storey has (see expand).
export default {
  id: 'the-hourglass', name: 'The Hourglass',
  grid: { x: [-9, -4.5, 0, 4.5, 9], z: [-9, -4.5, 0, 4.5, 9], letters: ['A', 'B', 'C', 'D', 'E'], numbers: ['1', '2', '3', '4', '5'], storeys: 9, height: 3.2, plate: 0.42 },
  shape: [{ from: 0, x: [0, 4], z: [0, 4] }, { from: 2, x: [1, 3], z: [1, 3] }, { from: 6, x: [0, 4], z: [0, 4] }],
  floorMass: 0.968,
  taper: 1,
  columns: { inner: { strength: 1, size: 0.7 }, edge: { strength: 1, size: 0.6 }, corner: { strength: 1, size: 0.6 }, mass: 4, use: 0.4, least: 60 },
  rooms: ['Office', 'Archive', 'Meeting room', 'Kitchen', 'Store'], hall: 'Lobby',
  facade: { ground: 'glass', upper: 'brick' },
  neighbours: [
    { id: 'clock-shop', name: 'Clock shop', x0: -34, x1: -22, z0: -9, z1: 7, height: 9, goals: ['footprint'] }, // gone in the second job
    { id: 'tea-house', name: 'Tea house', x0: 22, x1: 34, z0: -9, z1: 7, height: 8 },
  ],
  zones: { footprint: { x0: -14, x1: 14, z0: -14, z1: 14 }, left: { x0: -46, x1: 0, z0: -14, z1: 14 } },
  goals: { footprint: { two: 80, three: 90, block: 0.6, pile: 0.5, shock: 75 }, left: { two: 73, three: 79, block: 0.6, pile: 0.5, shock: 75 } },
  sides: { 'z+': 'to the front' },
  prices: { remove: { stair: 600 }, weaken: { column: 250 }, cut: 1000, push: 1300 },
};
