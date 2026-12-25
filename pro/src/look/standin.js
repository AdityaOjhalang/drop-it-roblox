// Stand-in buildings in the exact load-model contract format (contract.js) for testing styles and tall buildings.
// Plain data tables built through sim.addBuilding() so every member, body, slab, wall and room matches the contract.

export const BRICK_HOUSE_TABLE = {
  id: 'brick-house',
  name: 'Elm Court Flats',
  grid: {
    x: [-12, -6, 0, 6, 12],
    z: [-6.3, -2.1, 2.1, 6.3],
    letters: ['A', 'B', 'C', 'D', 'E'],
    numbers: ['1', '2', '3', '4'],
    storeys: 12,
    height: 2.95,
    plate: 0.34,
  },
  floorMass: 0.92,
  taper: 0.6,
  // load-bearing brick walls carry the floors (no columns)
  columns: null,
  cores: [{ id: 'K', stair: 'S', name: 'Stair core', bay: [1, 1], strength: 880, mass: 28, thick: 0.28 }],
  walls: [
    // outer gable & cross load-bearing walls along z
    { id: 'WA1', name: 'West wall back', from: [0, 0], to: [0, 1], strength: 220, thick: 0.34, mass: 11 },
    { id: 'WA2', name: 'West wall mid', from: [0, 1], to: [0, 2], strength: 220, thick: 0.34, mass: 11 },
    { id: 'WA3', name: 'West wall front', from: [0, 2], to: [0, 3], strength: 220, thick: 0.34, mass: 11 },
    { id: 'WB1', name: 'Party wall B back', from: [1, 0], to: [1, 1], strength: 240, thick: 0.3, mass: 10 },
    { id: 'WB3', name: 'Party wall B front', from: [1, 2], to: [1, 3], strength: 240, thick: 0.3, mass: 10 },
    { id: 'WC1', name: 'Party wall C back', from: [2, 0], to: [2, 1], strength: 240, thick: 0.3, mass: 10 },
    { id: 'WC3', name: 'Party wall C front', from: [2, 2], to: [2, 3], strength: 240, thick: 0.3, mass: 10 },
    { id: 'WD1', name: 'Party wall D back', from: [3, 0], to: [3, 1], strength: 240, thick: 0.3, mass: 10 },
    { id: 'WD2', name: 'Party wall D mid', from: [3, 1], to: [3, 2], strength: 240, thick: 0.3, mass: 10 },
    { id: 'WD3', name: 'Party wall D front', from: [3, 2], to: [3, 3], strength: 240, thick: 0.3, mass: 10 },
    { id: 'WE1', name: 'East wall back', from: [4, 0], to: [4, 1], strength: 220, thick: 0.34, mass: 11 },
    { id: 'WE2', name: 'East wall mid', from: [4, 1], to: [4, 2], strength: 220, thick: 0.34, mass: 11 },
    { id: 'WE3', name: 'East wall front', from: [4, 2], to: [4, 3], strength: 220, thick: 0.34, mass: 11 },
    // spine walls along x
    { id: 'WS1', name: 'Spine wall west', from: [0, 1], to: [1, 1], strength: 210, thick: 0.28, mass: 12 },
    { id: 'WS2', name: 'Spine wall east', from: [2, 1], to: [3, 1], strength: 210, thick: 0.28, mass: 12 },
    { id: 'WS3', name: 'Spine wall far east', from: [3, 2], to: [4, 2], strength: 210, thick: 0.28, mass: 12 },
  ],
  partitions: [
    { id: 'P1', name: 'Room wall', spots: [{ from: [0, 2], to: [1, 2] }, { from: [2, 2], to: [3, 2] }], strength: 55, thick: 0.14, mass: 3 },
  ],
  rooms: ['Living room', 'Kitchen', 'Bedroom', 'Bathroom', 'Hallway'],
  hall: 'Lobby',
  facade: { ground: 'brick', upper: 'brick' },
  neighbours: [
    { id: 'bakery', name: 'Bakery', x0: -31, x1: -21, z0: -8, z1: 6, height: 6 },
    { id: 'workshop', name: 'Workshop', x0: -10, x1: 12, z0: -27, z1: -17, height: 5 },
  ],
  zones: { footprint: { x0: -15, x1: 15, z0: -9.3, z1: 9.3 }, carpark: { x0: -15, x1: 15, z0: 2.1, z1: 33 } },
  goals: { footprint: { two: 80, three: 90, block: 0.6, pile: 0.48, shock: 55 }, carpark: { two: 55, three: 70, block: 0.6, pile: 0.6, shock: 80 } },
  prices: { remove: { partition: 150, wall: 500, stair: 600 }, weaken: { column: 250, wall: 250, core: 500 }, cut: 1000, push: 1300 },
};

export function officeTowerTable(floors = 24) {
  return {
    id: 'office-tower',
    name: floors >= 40 ? 'Skyline Tower' : 'Meridian Tower',
    grid: {
      x: [-9, -3, 3, 9],
      z: [-7.2, -2.4, 2.4, 7.2],
      letters: ['A', 'B', 'C', 'D'],
      numbers: ['1', '2', '3', '4'],
      storeys: floors,
      height: 3.3,
      plate: 0.44,
      // 50-floor skyscraper can group upper floors cleanly while 24-floor stays 1:1
      ...(floors > 30 ? { floorsPerPiece: [1, 1, 1, 2, 2, 3] } : {}),
    },
    floorMass: 1.05,
    taper: 0.45,
    columns: { inner: { strength: 520, size: 0.72 }, edge: { strength: 360, size: 0.6 }, corner: { strength: 260, size: 0.56 }, mass: 6 },
    cores: [{ id: 'K', stair: 'S', name: 'Core', bay: [1, 1], strength: 1650, mass: 48, thick: 0.36 }],
    walls: [],
    partitions: [
      { id: 'P1', name: 'Office divider', spots: [{ from: [0, 1], to: [1, 1] }, { from: [2, 2], to: [3, 2] }], strength: 50, thick: 0.14, mass: 2.5 },
    ],
    rooms: ['Open office', 'Boardroom', 'Reception', 'Break room', 'Server room'],
    hall: 'Atrium',
    facade: { ground: 'glass', upper: 'glass' },
    neighbours: [
      { id: 'bakery', name: 'Bakery', x0: -31, x1: -21, z0: -8, z1: 6, height: 6 },
      { id: 'workshop', name: 'Workshop', x0: -10, x1: 12, z0: -27, z1: -17, height: 5 },
    ],
    zones: { footprint: { x0: -12, x1: 12, z0: -10, z1: 10 }, carpark: { x0: -12, x1: 12, z0: 2.4, z1: 33 } },
    goals: { footprint: { two: 80, three: 90, block: 0.6, pile: 0.48, shock: 55 }, carpark: { two: 55, three: 70, block: 0.6, pile: 0.6, shock: 80 } },
    prices: { remove: { partition: 150, wall: 500, stair: 600 }, weaken: { column: 250, wall: 250, core: 500 }, cut: 1000, push: 1300 },
  };
}

/** legacy helper: repeat upper floor of an existing building */
export function standIn(building, storeys) {
  const H = building.grid.height, bodies = [], members = [], index = new Map();
  const rename = (id, s) => (id.startsWith('F') ? id.replace(/^F\d+/, `F${s + 1}`) : id.replace(/-\d+$/, `-${s}`));
  const up = (pos, k) => [pos[0], pos[1] + k * H, pos[2]];
  for (let s = 0; s < storeys; s++) {
    const t = s ? 1 : 0;
    building.bodies.forEach((o, i) => {
      if (o.storey !== t) return;
      index.set(`${i}/${s}`, bodies.length);
      bodies.push({ ...o, id: rename(o.id, s), storey: s, pos: up(o.pos, s - t) });
    });
    for (const m of building.members) {
      if (m.storey === t) members.push({ ...m, id: rename(m.id, s), storey: s, pos: up(m.pos, s - t), body: index.get(`${m.body}/${s}`) ?? -1 });
    }
  }
  return { ...building, id: 'stand-in', grid: { ...building.grid, storeys, floors: storeys, levels: Array.from({ length: storeys + 1 }, (_, i) => i * H) }, bodies, members };
}
