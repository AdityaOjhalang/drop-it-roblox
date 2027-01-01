// Pure data. A tall thin tower of wooden blocks. wobble: it leans and swings while it stands (see wobble.js). holes: so many columns gone for one, two and three stars. lean: so many metres its roof has to stand out in the end. And it must still stand.
export default {
  id: 'the-wobble', name: 'The Wobbly Tower', wobble: true,
  grid: { x: [-5, 0, 5], z: [-5, 0, 5], letters: ['A', 'B', 'C'], numbers: ['1', '2', '3'], storeys: 14, height: 3.2, plate: 0.42 },
  shape: [{ from: 0, x: [0, 2], z: [0, 2] }],
  floorMass: 0.968,
  taper: 1,
  columns: { inner: { strength: 1, size: 0.7 }, edge: { strength: 1, size: 0.6 }, corner: { strength: 1, size: 0.6 }, mass: 4, use: 0.58, even: 0.2, least: 60 },
  rooms: ['Studio', 'Office', 'Game room', 'Kitchen', 'Store'], hall: 'Lobby',
  facade: { ground: 'glass', upper: 'brick' },
  neighbours: [
    { id: 'toy-shop', name: 'Toy shop', x0: -36, x1: -24, z0: -9, z1: 7, height: 8 },
  ],
  zones: { stands: { x0: -9, x1: 9, z0: -9, z1: 9 }, lean: { x0: -9, x1: 9, z0: -9, z1: 9 } },
  goals: { stands: { two: 80, three: 90, block: 0.6, pile: 0.5, shock: 90, holes: [8, 14, 20] }, lean: { two: 80, three: 90, block: 0.6, pile: 0.5, shock: 90, lean: [0.6, 1.2, 2] } },
  sides: { 'z+': 'to the front' },
  prices: { remove: { stair: 600 }, weaken: { column: 250 }, cut: 1000, push: 1300 },
};
