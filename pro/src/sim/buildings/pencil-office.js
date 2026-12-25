// Pure data. Level 3: a narrow tower. The storey with the notch is the hinge: it decides how far the roof reaches.
export default {
  id: 'pencil-office', name: 'Pencil Office',
  grid: { x: [-7.5, -2.5, 2.5, 7.5], z: [-7.5, -2.5, 2.5, 7.5], letters: ['A', 'B', 'C', 'D'], numbers: ['1', '2', '3', '4'], storeys: 24, height: 3.2, plate: 0.42, floorsPerPiece: [1, 1, 1, 1, 1, 1, 1, 1, 2] },
  floorMass: 0.968,
  taper: 0.25,
  columns: { inner: { strength: 2000, size: 1 }, edge: { strength: 1300, size: 0.9 }, corner: { strength: 900, size: 0.8 }, mass: 5 },
  cores: [{ id: 'K', stair: 'S', name: 'Core', bay: [1, 1], strength: 4800, mass: 30, thick: 0.35 }],
  shockFull: 15, // a tower hits harder than a house: this many times its weight is shock 100
  ties: { thud: 4, rubble: 0.15 }, // a tower that slams down does not bounce or slide on
  walls: [], partitions: [],
  rooms: ['Office', 'Archive', 'Meeting room', 'Kitchen', 'Store'], hall: 'Lobby',
  facade: { ground: 'glass', upper: 'glass' },
  neighbours: [
    { id: 'left-row', name: 'Left row of houses', x0: -39, x1: -27, z0: 4, z1: 78, height: 10, tough: 4 },
    { id: 'right-row', name: 'Right row of houses', x0: 27, x1: 39, z0: 4, z1: 78, height: 10, tough: 4 },
    { id: 'tram-depot', name: 'Tram depot', x0: -14, x1: 14, z0: 55, z1: 69, height: 7, tough: 2.5, goals: ['sections'] }, // built before the second job
  ],
  sides: { 'z+': 'to the front, along the strip' },
  zones: { strip: { x0: -14, x1: 14, z0: 0, z1: 78 }, sections: { x0: -14, x1: 14, z0: -14, z1: 36 } },
  goals: { strip: { two: 70, three: 77, block: 0.5, pile: 0.35, shock: 90 }, sections: { two: 74, three: 86, block: 0.5, pile: 0.4, shock: 90 } },
  prices: { remove: { stair: 600 }, weaken: { column: 250, core: 500 }, cut: 1000, push: 1300 },
};
