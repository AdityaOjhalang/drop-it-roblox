// The first building: a concrete frame of 5 x 3 bays and 6 storeys, core off centre, car park in front (+z).
const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'], NUMBERS = ['1', '2', '3', '4'];
const X = [-15, -9, -3, 3, 9, 15], Z = [-6.3, -2.1, 2.1, 6.3];
const STOREYS = 6, H = 3.2, PLATE = 0.42;
const CORE = { x: 3, z: 1 }; // bay D-E, 2-3
const FLOOR = ['ground floor', '1st floor', '2nd floor', '3rd floor', '4th floor', '5th floor'];
const USES = ['Hall', 'Office', 'Archive', 'Meeting room', 'Kitchen', 'Store'];

export const nodeOf = (i, j) => i * 4 + j; // a node is a crossing of two axes
export const NODES = 24;

function build() {
  const members = [], bodies = [], rooms = [], links = [];
  const roomId = (i, j, s) => `R${s}-${LETTERS[i]}${NUMBERS[j]}`;
  const isCore = (i, j) => i === CORE.x && j === CORE.z;
  const addBody = (b) => bodies.push({ parts: [{ pos: [0, 0, 0], size: b.size }], rebar: b.material === 'concrete', facade: [], beams: [], member: null, ...b }) - 1;
  const add = (m, b) => { m.body = addBody({ ...b, id: m.id, member: m.id, kind: m.kind, storey: m.storey, pos: m.pos }); members.push(m); };

  for (let s = 0; s < STOREYS; s++) {
    const y0 = s * H, mid = y0 + (H - PLATE) / 2, tall = H - PLATE;
    const down = 0.55 + 0.45 * (STOREYS - s) / STOREYS; // upper columns are a little thinner
    for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) {
      rooms.push({ id: roomId(i, j, s), name: isCore(i, j) ? 'Stairs and lift' : USES[s === 0 && j === 2 ? 0 : 1 + (i + 2 * j + s) % 5], storey: s, x0: X[i], x1: X[i + 1], z0: Z[j], z1: Z[j + 1], y0, y1: y0 + tall });
    }
    const roomsAt = (i, j) => [[i - 1, j - 1], [i, j - 1], [i - 1, j], [i, j]].filter(([a, b]) => a >= 0 && a < 5 && b >= 0 && b < 3).map(([a, b]) => roomId(a, b, s));
    for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) {
      if ((i === 3 || i === 4) && (j === 1 || j === 2)) continue; // the core stands here
      const sides = (i === 0 || i === 5 ? 1 : 0) + (j === 0 || j === 3 ? 1 : 0);
      const w = [0.6, 0.5, 0.42][sides];
      const id = `${LETTERS[i]}${NUMBERS[j]}-${s}`;
      add({ id, kind: 'column', name: `${LETTERS[i]}${NUMBERS[j]}, ${FLOOR[s]}`, storey: s, nodes: [nodeOf(i, j)], strength: [320, 205, 135][sides] * down, prep: ['weaken'], charges: 1, pos: [X[i], mid, Z[j]] },
        { size: [w, tall, w], mass: 4, material: 'concrete', rooms: roomsAt(i, j) });
    }
    // core: two U-shaped halves, back (K1, axis 2) and front (K2, axis 3)
    [1, 2].forEach((j, k) => {
      const dir = k ? -1 : 1, D = 2.1, t = 0.3, cz = Z[j] + dir * D / 2;
      add({ id: `K${k + 1}-${s}`, kind: 'core', name: `Core ${k ? 'front' : 'back'} wall, ${FLOOR[s]}`, storey: s, nodes: [nodeOf(3, j), nodeOf(4, j)], strength: 950 * down, prep: ['weaken'], charges: 2, pos: [6, y0 + H / 2, cz] }, {
        size: [6, H, D], mass: 32, material: 'concrete', rooms: [roomId(3, 1, s)],
        parts: [{ pos: [0, 0, -dir * (D - t) / 2], size: [6, H - 0.02, t] }, { pos: [-3 + t / 2, 0, dir * t / 2], size: [t, H - 0.02, D - t] }, { pos: [3 - t / 2, 0, dir * t / 2], size: [t, H - 0.02, D - t] }],
      });
    });
    members.push({ id: `S-${s}`, kind: 'stair', name: `Stairs and lift, ${FLOOR[s]}`, storey: s, nodes: [], strength: 0, prep: ['remove'], charges: 0, pos: [6, y0 + H / 2, 0], body: members[members.length - 1].body });
    add({ id: `WA-${s}`, kind: 'wall', name: `Gable wall, ${FLOOR[s]}`, storey: s, nodes: [nodeOf(0, 1), nodeOf(0, 2)], strength: 160 * down, prep: ['remove', 'weaken'], charges: 1, pos: [X[0], mid, 0] },
      { size: [0.36, tall - 0.06, 3.5], mass: 9, material: 'brick', rooms: [roomId(0, 1, s)] });
    const p = s % 2; // partitions change place from floor to floor
    add({ id: `P1-${s}`, kind: 'partition', name: `Partition ${p ? 'C' : 'B'}, ${FLOOR[s]}`, storey: s, nodes: [nodeOf(1 + p, 1), nodeOf(1 + p, 2)], strength: 60, prep: ['remove'], charges: 0, pos: [X[1 + p], mid, 0] },
      { size: [0.14, tall - 0.06, 3.4], mass: 3, material: 'brick', rooms: [roomId(p, 1, s), roomId(1 + p, 1, s)] });
    for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) {
      if (isCore(i, j)) continue;
      const facade = [], glass = s === 0 ? 'glass' : 'brick';
      if (i === 0) facade.push({ side: 'x-', material: 'brick' });
      if (i === 4) facade.push({ side: 'x+', material: 'brick' });
      if (j === 0) facade.push({ side: 'z-', material: 'brick' });
      if (j === 2) facade.push({ side: 'z+', material: glass });
      addBody({ id: `F${s + 1}-${LETTERS[i]}${NUMBERS[j]}`, kind: 'slab', storey: s, pos: [(X[i] + X[i + 1]) / 2, y0 + H - PLATE / 2, (Z[j] + Z[j + 1]) / 2], size: [5.94, PLATE, 4.14],
        mass: 24, material: 'concrete', rooms: [roomId(i, j, s)], facade, beams: ['x-', 'x+', 'z-', 'z+'].map((side) => ({ side })), nodes: [nodeOf(i, j), nodeOf(i + 1, j), nodeOf(i, j + 1), nodeOf(i + 1, j + 1)] });
    }
  }
  for (const m of members) if (m.kind !== 'stair') bodies[m.body].nodes = m.nodes;
  return {
    id: 'harbour-house', name: 'Harbour House', grid: { x: X, z: Z, letters: LETTERS, numbers: NUMBERS, storeys: STOREYS, height: H }, members, bodies, rooms,
    neighbours: [
      { id: 'bakery', name: 'Bakery', x0: -31, x1: -21, z0: -8, z1: 6, height: 6 },
      { id: 'workshop', name: 'Workshop', x0: -10, x1: 12, z0: -27, z1: -17, height: 5 },
    ],
    zones: { footprint: { x0: -18, x1: 18, z0: -9.3, z1: 9.3 }, carpark: { x0: -18, x1: 18, z0: 2.1, z1: 33 } },
  };
}
export const BUILDING = build();
