// Turns a building table (plain data, see buildings/) into members, pieces and rooms. Plain arithmetic, no special cases per building.
import brickHouse from './buildings/brick-house.js';
import pencilOffice from './buildings/pencil-office.js';
import harbourHouse from './buildings/harbour-house.js';
import glassTower from './buildings/glass-tower.js';
import oldStreet from './buildings/old-street.js';
import oldTheatre from './buildings/old-theatre.js';
import theDrum from './buildings/the-drum.js';
import theMushroom from './buildings/the-mushroom.js';
import thePyramid from './buildings/the-pyramid.js';
import theT from './buildings/the-t.js';
import theChair from './buildings/the-chair.js';
import theArch from './buildings/the-arch.js';
import theRobot from './buildings/the-robot.js';
import theZigzag from './buildings/the-zigzag.js';
import theHourglass from './buildings/the-hourglass.js';
import theDonut from './buildings/the-donut.js';
import theStairs from './buildings/the-stairs.js';
import theDino from './buildings/the-dino.js';
import theTwins from './buildings/the-twins.js';
import theDominoes from './buildings/the-dominoes.js';
import thePins from './buildings/the-pins.js';
import theThrone from './buildings/the-throne.js';
import theCake from './buildings/the-cake.js';
import theWobble from './buildings/the-wobble.js';
import theTee from './buildings/the-tee.js';
import trainingHouse from './buildings/training-house.js';
import { frontBodies, propId, tieId } from './front-view.js';
import { createLoad } from './load.js';
import { expandRing } from './ring.js';

export const floorName = (s) => (s === 0 ? 'ground floor' : `${s}${s % 10 === 1 && s % 100 !== 11 ? 'st' : s % 10 === 2 && s % 100 !== 12 ? 'nd' : s % 10 === 3 && s % 100 !== 13 ? 'rd' : 'th'} floor`);

export function expand(table) {
  const { x: X, z: Z, letters: LX, numbers: LZ, storeys: floors, height: one, plate: PLATE } = table.grid;
  // high up, several floors may be one piece (floorsPerPiece, from the ground up; the last number repeats)
  const per = table.grid.floorsPerPiece ?? [1], group = [];
  for (let f = 0; f < floors;) { const n = Math.min(floors - f, per[Math.min(group.length, per.length - 1)]); group.push({ first: f, n }); f += n; }
  // belts: stiff storeys. They cut the building into sections: one ends with each belt, the last one with the roof
  const at = (f) => group.findIndex((g) => f >= g.first && f < g.first + g.n), belts = table.belts && { ...table.belts, storeys: table.belts.floors.map(at) };
  if (belts) {
    belts.section = group.map((_, s) => belts.storeys.filter((b) => b < s).length);
    belts.over = group.map((g, s) => belts.storeys.find((b) => b >= s && group[b].first - g.first - g.n < belts.under) ?? -1); // the belt close above a storey, or -1
  }
  const strong = (s) => (belts && belts.over[s] >= 0 ? belts.strong : 1);
  const S = group.length, levels = [...group.map((g) => g.first * one), floors * one];
  const names = group.map((g) => (g.n === 1 ? floorName(g.first) : `${floorName(g.first)} to ${floorName(g.first + g.n - 1)}`));
  const nx = X.length, nz = Z.length;
  const node = (i, j) => i * nz + j; // a node is a crossing of two axes
  const members = [], bodies = [], rooms = [];
  const cores = table.cores ?? [], walls = table.walls ?? [], partitions = table.partitions ?? [];
  const roomId = (i, j, s) => `R${s}-${LX[i]}${LZ[j]}`;
  const coreAt = (i, j) => cores.find((c) => c.bay[0] === i && c.bay[1] === j);
  const inCore = new Set(cores.flatMap(({ bay: [i, j] }) => [node(i, j), node(i + 1, j), node(i, j + 1), node(i + 1, j + 1)]));
  const addBody = (b) => bodies.push({ parts: [{ pos: [0, 0, 0], size: b.size }], rebar: b.material === 'concrete', facade: [], beams: [], member: null, ...b }) - 1;
  const add = (m, b) => { m.body = addBody({ ...b, id: m.id, member: m.id, kind: m.kind, storey: m.storey, pos: m.pos, nodes: m.nodes }); members.push(m); };
  const inside = (i, j) => i >= 0 && i < nx - 1 && j >= 0 && j < nz - 1;
  // shape: from a storey on, only these bays are built (x and z: first bay, and the one after the last). A house may so get wider upwards.
  // parts: legs, arms: only these pieces of x and z are built
  const has = (i, j, s) => { if (!inside(i, j) || s >= S) return false; const o = table.shape?.findLast((p) => p.from <= s); return !o || (o.parts ?? [o]).some((p) => i >= p.x[0] && i < p.x[1] && j >= p.z[0] && j < p.z[1]); };
  const bare = table.shape && new Uint8Array(S * nx * nz); // crossings where no column was ever planned

  for (let s = 0; s < S; s++) {
    const n = group[s].n, H = n * one, tall = H - PLATE, y0 = levels[s], mid = y0 + tall / 2, down = (table.taper + (1 - table.taper) * (floors - group[s].first) / floors) * strong(s);
    for (let i = 0; i < nx - 1; i++) for (let j = 0; j < nz - 1; j++) {
      if (!has(i, j, s)) continue;
      const name = coreAt(i, j) ? 'Stairs and lift' : s === 0 && j === nz - 2 ? table.hall : table.rooms[(i + 2 * j + s) % table.rooms.length];
      rooms.push({ id: roomId(i, j, s), name, storey: s, x0: X[i], x1: X[i + 1], z0: Z[j], z1: Z[j + 1], y0, y1: y0 + tall });
    }
    const roomsAt = (bays) => bays.filter(([a, b]) => has(a, b, s)).map(([a, b]) => roomId(a, b, s));
    if (table.columns) for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      if (inCore.has(node(i, j))) continue;
      const around = [[i - 1, j - 1], [i, j - 1], [i - 1, j], [i, j]].filter(([a, b]) => has(a, b, s)).length;
      if (!around) { bare[s * nx * nz + node(i, j)] = 1; continue; }
      const sides = { 4: 0, 3: 0, 2: 1, 1: 2 }[around], c = table.columns[['inner', 'edge', 'corner'][sides]];
      add({ id: `${LX[i]}${LZ[j]}-${s}`, kind: 'column', name: `${LX[i]}${LZ[j]}, ${names[s]}`, storey: s, nodes: [node(i, j)], strength: c.strength * down, prep: ['weaken'], charges: 1, pos: [X[i], mid, Z[j]] },
        { size: [c.size, tall, c.size], mass: table.columns.mass * n, material: 'concrete', rooms: roomsAt([[i - 1, j - 1], [i, j - 1], [i - 1, j], [i, j]]) });
    }
    // a core is two U-shaped halves, back (1) and front (2), and a stair that ties them
    for (const c of cores) {
      const [i, j] = c.bay, w = X[i + 1] - X[i], D = (Z[j + 1] - Z[j]) / 2, t = c.thick, cx = (X[i] + X[i + 1]) / 2;
      [j, j + 1].forEach((row, k) => {
        const dir = k ? -1 : 1;
        add({ id: `${c.id}${k + 1}-${s}`, kind: 'core', name: `${c.name} ${k ? 'front' : 'back'} wall, ${names[s]}`, storey: s, nodes: [node(i, row), node(i + 1, row)], strength: c.strength * down, prep: ['weaken'], charges: 2, stair: `${c.stair}-${s}`, pos: [cx, y0 + H / 2, Z[row] + dir * D / 2] }, {
          size: [w, H, D], mass: c.mass * n, material: 'concrete', rooms: [roomId(i, j, s)],
          parts: [{ pos: [0, 0, -dir * (D - t) / 2], size: [w, H - 0.02, t] }, { pos: [-(w - t) / 2, 0, dir * t / 2], size: [t, H - 0.02, D - t] }, { pos: [(w - t) / 2, 0, dir * t / 2], size: [t, H - 0.02, D - t] }],
        });
      });
      const front = members[members.length - 1].body;
      bodies[front].mate = front - 1;
      members.push({ id: `${c.stair}-${s}`, kind: 'stair', name: `Stairs and lift, ${names[s]}`, storey: s, nodes: [], strength: 0, prep: ['remove'], charges: 0, pos: [cx, y0 + H / 2, (Z[j] + Z[j + 1]) / 2], body: front });
    }
    const wall = (w, spot, kind, prep, charges, strength) => {
      const [[a, b], [c, d]] = [spot.from, spot.to], alongX = a !== c, free = table.columns ? 0.7 : 0.1;
      const long = (alongX ? X[c] - X[a] : Z[d] - Z[b]) - free;
      add({ id: `${w.id}-${s}`, kind, name: `${w.name}, ${names[s]}`, storey: s, nodes: [node(a, b), node(c, d)], strength, prep, charges, pos: [(X[a] + X[c]) / 2, mid, (Z[b] + Z[d]) / 2] },
        { size: alongX ? [long, tall - 0.06, w.thick] : [w.thick, tall - 0.06, long], mass: w.mass * n, material: 'brick', rooms: roomsAt(alongX ? [[a, b - 1], [a, b]] : [[a - 1, b], [a, b]]) });
    };
    for (const w of walls) wall(w, w, 'wall', ['remove', 'weaken'], 1, w.strength * down);
    for (const p of partitions) wall(p, p.spots[s % p.spots.length], 'partition', ['remove'], p.charges ?? 0, p.strength);
    for (let i = 0; i < nx - 1; i++) for (let j = 0; j < nz - 1; j++) {
      const room = has(i, j, s), over = has(i, j, s + 1);
      if (coreAt(i, j) || !room && !over) continue; // a floor is also the underside of a wider storey over it
      const wide = 2 * (table.swell?.[s] ?? 0), w = X[i + 1] - X[i] + wide, d = Z[j + 1] - Z[j] + wide, skin = table.facade.upper, facade = []; // swell: the floor reaches this far out over its columns, all around (towers of one bay)
      if (room && !has(i - 1, j, s)) facade.push({ side: 'x-', material: skin });
      if (room && !has(i + 1, j, s)) facade.push({ side: 'x+', material: skin });
      if (room && !has(i, j - 1, s)) facade.push({ side: 'z-', material: skin });
      if (room && !has(i, j + 1, s)) facade.push({ side: 'z+', material: s === 0 ? table.facade.ground : skin });
      // extra weight on single floors (tanks, archives), and a balcony along one side: a thin plate that belongs to the floor
      let extra = 0;
      for (const h of table.heavy ?? []) if (h.bays.some(([a, b]) => a === i && b === j)) extra += h.mass * h.floors.filter((f) => f >= group[s].first && f < group[s].first + n).length;
      const bal = table.balconies, parts = [{ pos: [0, 0, 0], size: [w - 0.06, PLATE, d - 0.06] }], balcony = !!bal && facade.some((f) => f.side === bal.side);
      if (balcony) { const sign = bal.side[1] === '+' ? 1 : -1, alongX = bal.side[0] === 'z'; parts.push({ pos: alongX ? [0, 0, sign * (d + bal.depth) / 2] : [sign * (w + bal.depth) / 2, 0, 0], size: alongX ? [w - 0.4, 0.2, bal.depth] : [bal.depth, 0.2, d - 0.4] }); }
      if (table.rim && s === S - 1) for (const { side } of facade) { const { high, thick } = table.rim, sign = side[1] === '+' ? 1 : -1, y = (PLATE + high) / 2; parts.push(side[0] === 'x' ? { pos: [sign * (w - thick) / 2, y, 0], size: [thick, high, d - 0.06] } : { pos: [0, y, sign * (d - thick) / 2], size: [w - 0.06, high, thick] }); } // the edge of a cup
      addBody({ id: `F${s + 1}-${LX[i]}${LZ[j]}`, kind: 'slab', storey: s, pos: [(X[i] + X[i + 1]) / 2, y0 + H - PLATE / 2, (Z[j] + Z[j + 1]) / 2], size: [w - 0.06, PLATE, d - 0.06], parts, ...(balcony && { balcony: bal }), ...(extra && { heavy: extra }), ...(wide && { swell: wide / 2 }),
        mass: Math.round((w - 0.06) * (d - 0.06) * table.floorMass * n) + extra, floors: n, material: 'concrete', rooms: [roomId(i, j, s)], facade, ...(table.shape && { room, open: !over, edges: [['x-', i - 1, j], ['x+', i + 1, j], ['z-', i, j - 1], ['z+', i, j + 1]].filter(([, a, b]) => !has(a, b, s) && !has(a, b, s + 1)).map(([side]) => side) }), beams: ['x-', 'x+', 'z-', 'z+'].map((side) => ({ side })), nodes: [node(i, j), node(i + 1, j), node(i, j + 1), node(i + 1, j + 1)] });
    }
  }
  // a wall holds the floors at its ends if no column or core does (brick houses)
  const taken = new Set(members.filter((m) => m.kind === 'column' || m.kind === 'core').flatMap((m) => m.nodes));
  for (const b of bodies) b.holds = b.kind === 'column' || b.kind === 'core' || (b.kind === 'wall' && b.nodes.some((n) => !taken.has(n)));
  const grid = { ...table.grid, floors, storeys: S, levels, names, height: one };
  for (const m of members) m.short = m.name.split(',')[0]; // to say or show without the floor
  const { id, name, neighbours, zones, goals, prices } = table;
  const building = { id, name, grid, members, bodies, rooms, neighbours, zones, goals, prices, sides: table.sides ?? {}, ties: table.ties ?? {}, shockFull: table.shockFull, belts, ...(table.look && { look: table.look }), ...(table.golf && { golf: table.golf }), ...(table.wobble && { wobble: true }), ...(table.hinge && { hinge: table.hinge }), ...(table.sturdy && { sturdy: table.sturdy }), ...(bare && { bare, shape: table.shape }), index: new Map(members.map((m, i) => [m.id, i])) };
  if (!table.shape) return building;
  const load = createLoad(building).flow(); // every column is as strong as its load at rest asks for
  const foot = new Map(members.map((m, i) => [m.nodes[0], load.carries[i]]).reverse()), { even = 0 } = table.columns; // even: this share of every column is as strong as the lowest one has to be. So the upper ones have less to do
  members.forEach((m, i) => { m.strength = Math.max(table.columns.least, (even ? foot.get(m.nodes[0]) * even + load.carries[i] * (1 - even) : load.carries[i]) / table.columns.use); });
  return building;
}

/**
 * A street: a table with `houses`. To the rest of the game it is one building; every member and body carries `house`, its number in the row.
 * houses[k] is that house alone, as the load rules need it, with members0 and bodies0: where its own begin in the lists of the street.
 */
function expandStreet(table) {
  const members = [], bodies = [], rooms = [];
  const houses = table.houses.map((t, k) => {
    const h = { ...expand({ ...t, prices: table.prices }), number: k, members0: members.length, bodies0: bodies.length };
    for (const m of h.members) { const [what, where] = m.name.split(', '); members.push({ ...m, name: `${what} in the ${t.name}, ${where}`, house: k, body: m.body + h.bodies0 }); }
    for (const b of h.bodies) bodies.push({ ...b, house: k });
    for (const r of h.rooms) rooms.push({ ...r, house: k });
    return h;
  });
  const grids = houses.map((h) => h.grid), most = (f) => grids.reduce((a, b) => (f(b) > f(a) ? b : a));
  const grid = { ...most((g) => g.levels.at(-1)), x: grids.flatMap((g) => g.x), z: most((g) => g.z.at(-1)).z, letters: grids.flatMap((g) => g.letters) };
  const { id, name, neighbours, zones, goals, prices } = table;
  return { id, name, grid, houses, members, bodies, rooms, neighbours, zones, goals, prices, sides: table.sides ?? {}, ties: {}, index: new Map(members.map((m, i) => [m.id, i])) };
}

/**
 * A row of towers: a table with `towers`, the bays of each one. To the rest of the game it is one building with legs, but in the simulation every
 * tower carries, falls and is hit on its own, like the houses of a street. Members and bodies stand in the list tower by tower.
 */
function expandTowers({ towers, ...table }) {
  const { x: X, z: Z, letters, numbers } = table.grid, whole = expand({ ...table, shape: [{ from: 0, x: [0, X.length - 1], z: [0, Z.length - 1], parts: towers }] });
  const members = [], bodies = [], of = (list) => new Map(list.map((o) => [o.id, o])), allM = of(whole.members), allB = of(whole.bodies);
  const list = towers.map(({ x: [i, i1], z: [j, j1], use = table.columns.use, push = 1 }, k) => { // use: a tower may work harder or less hard than the others. push: how much a push on it counts
    const grid = { ...table.grid, x: X.slice(i, i1 + 1), z: Z.slice(j, j1 + 1), letters: letters.slice(i, i1 + 1), numbers: numbers.slice(j, j1 + 1) };
    const t = { ...expand({ ...table, columns: { ...table.columns, use }, grid, shape: [{ from: 0, x: [0, i1 - i], z: [0, j1 - j] }] }), number: k, push, corner: [i, j], members0: members.length, bodies0: bodies.length };
    for (const m of t.members) members.push({ ...allM.get(m.id), strength: m.strength, body: m.body + t.bodies0, tower: k });
    for (const b of t.bodies) bodies.push({ ...allB.get(b.id), tower: k });
    return t;
  });
  return { ...whole, piece: table.piece, strike: table.strike, members, bodies, towers: list, index: new Map(members.map((m, i) => [m.id, i])) };
}

/**
 * A hall: a table with `rows` of different height and `plates` that may span the whole house or hang on one side only.
 * With `front` a wall stands before it that must stay (front.js). Its pieces come after those of the house; `inner` is the house alone.
 * fittings: what holds the wall, ties and props. They are no members: they carry no floor and take no charge, but the plan prepares them like parts.
 */
function expandHall(table) {
  const { x: X, z: Z, letters: LX, numbers: LZ, storeys: S, height: H, plate: P } = table.grid, nz = Z.length, last = X.length - 1, N = X.length * nz, c = table.column;
  const node = (i, j) => i * nz + j, members = [], bodies = [], rooms = [], bare = new Uint8Array(S * N); // bare: crossings where no column was ever planned
  const levels = Array.from({ length: S + 1 }, (_, s) => s * H), names = Array.from({ length: S }, (_, s) => floorName(s));
  const add = (b) => bodies.push({ parts: [{ pos: [0, 0, 0], size: b.size }], material: 'concrete', rebar: true, facade: [], beams: [], rooms: [], member: null, ...b }) - 1;
  for (let s = 0; s < S; s++) {
    for (let i = 0; i <= last; i++) for (let j = 0; j < nz; j++) {
      if (!table.rows[j].on.includes(LX[i]) || s >= table.rows[j].to) { bare[s * N + node(i, j)] = 1; continue; }
      const short = `${LX[i]}${LZ[j]}`, id = `${short}-${s}`, pos = [X[i], s * H + (H - P) / 2, Z[j]], nodes = [node(i, j)];
      members.push({ id, kind: 'column', name: `${short}, ${names[s]}`, short, storey: s, nodes, strength: 1, prep: ['weaken'], charges: 1, pos,
        body: add({ id, member: id, kind: 'column', storey: s, pos, size: [c.size, H - P, c.size], mass: c.mass, nodes, holds: true }) });
    }
    for (const p of table.plates) if (p.floors.includes(s)) {
      const [j, k] = p.rows, z = (Z[j] + Z[k]) / 2, d = Z[k] - Z[j] - 0.06, y = (s + 1) * H - P / 2;
      const put = (name, x, w, nodes) => {
        const id = `${p.id}${s}-${name}${LZ[k]}`, room = `R-${id}`;
        rooms.push({ id: room, name: p.name, storey: s, x0: x - w / 2, x1: x + w / 2, z0: Z[j], z1: Z[k], y0: levels[s], y1: levels[s + 1] - P });
        add({ id, part: p.id, say: p.say, kind: 'slab', storey: s, pos: [x, y, z], size: [w, P, d], mass: Math.round(w * d * p.load), floors: 1, nodes, rooms: [room] });
      };
      if (p.span) put('AD', (X[0] + X[last]) / 2, X[last] - X[0] - 0.06, [node(0, j), node(last, j), node(0, k), node(last, k)]);
      else if (p.deep) { put('A', X[0] + p.deep / 2, p.deep, [node(0, j), node(0, k)]); put('D', X[last] - p.deep / 2, p.deep, [node(last, j), node(last, k)]); }
      else for (let i = 0; i < last; i++) put(LX[i], (X[i] + X[i + 1]) / 2, X[i + 1] - X[i] - 0.06, [node(i, j), node(i + 1, j), node(i, k), node(i + 1, k)]);
    }
  }
  const { id, name, neighbours, zones, goals, prices, front } = table, grid = { ...table.grid, floors: S, levels, names, rowNames: table.rows.map((r) => r.name) };
  const inner = { id, name, grid, members, bodies, rooms, neighbours, zones, goals, prices, sides: table.sides ?? {}, ties: table.ties ?? {}, bare, front, index: new Map(members.map((m, i) => [m.id, i])) };
  const load = createLoad(inner).flow(); // every column is as strong as its load at rest asks for
  members.forEach((m, i) => { m.strength = Math.max(c.least, load.carries[i] / c.use); });
  if (!front) return inner;
  const fittings = [
    ...LX.flatMap((l, i) => Array.from({ length: front.storeys }, (_, s) => ({ id: tieId(l, s + 1), kind: 'tie', action: 'untie', strip: i, storey: s, name: `Tie ${l}, ${names[s]}`, pos: [X[i], (s + 1) * front.height - 0.3, (Z.at(-1) + front.z) / 2] }))),
    ...LX.map((l, i) => ({ id: propId(l), kind: 'prop', action: 'prop', strip: i, storey: 0, name: `Prop ${l}`, pos: [X[i], 0, front.z + front.prop.at * 0.75] })),
  ];
  return { ...inner, inner, bodies: [...bodies, ...frontBodies(front, table.grid)], fittings: new Map(fittings.map((f) => [f.id, f])) };
}

const tables = new Map(), made = new Map();
export const addBuilding = (table) => { tables.set(table.id, table); made.delete(table.id); return getBuilding(table.id); };
export function getBuilding(id = harbourHouse.id) {
  if (!made.has(id)) {
    if (!tables.has(id)) throw new Error(`There is no building called ${id}.`);
    const table = tables.get(id);
    made.set(id, table.houses ? expandStreet(table) : table.towers ? expandTowers(table) : table.rows ? expandHall(table) : table.ring ? expandRing(table) : expand(table));
  }
  return made.get(id);
}
addBuilding(harbourHouse); addBuilding(trainingHouse);
addBuilding(brickHouse);
addBuilding(pencilOffice);
addBuilding(glassTower);
addBuilding(oldStreet);
addBuilding(oldTheatre);
addBuilding(theDrum);
addBuilding(theMushroom);
addBuilding(thePyramid);
addBuilding(theT);
addBuilding(theChair);
addBuilding(theArch);
addBuilding(theRobot);
addBuilding(theZigzag);
addBuilding(theHourglass);
addBuilding(theDonut);
addBuilding(theStairs);
addBuilding(theDino);
addBuilding(theTwins);
addBuilding(theDominoes);
addBuilding(thePins);
addBuilding(theThrone);
addBuilding(theCake);
addBuilding(theWobble);
addBuilding(theTee);
