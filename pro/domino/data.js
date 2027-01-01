// House tables for the proof. x0: left edge along the street.
const LETTERS = ['A', 'B', 'C', 'D', 'E'];
const prices = { remove: { wall: 600, stair: 600 }, weaken: { column: 250, wall: 250, core: 500 }, cut: 1000, push: 1300 };
const rest = { rooms: ['Room'], hall: 'Hall', facade: { ground: 'brick', upper: 'brick' }, neighbours: [], zones: { street: { x0: -200, x1: 200, z0: -20, z1: 20 } }, goals: { street: {} }, prices, partitions: [], shockFull: 5, taper: 0.3 };
const row = (x0, xs) => xs.reduce((l, w) => [...l, l.at(-1) + w], [x0]);

/** Slim concrete frame: columns, `xs` bays along the street, one or more across. use: share of its strength that a column carries at rest */
export function frame({ id, name = id, x0, xs = [4, 4], zs = [8], floors = 8, height = 3.2, per = [1], use = 0.37, heavy, size = 0.6, ties = {} }) {
  const x = row(x0, xs), z = row(-zs.reduce((a, b) => a + b, 0) / 2, zs), floorMass = 0.9;
  const w = (x.at(-1) - x0) / (x.length - 1) * (z.at(-1) - z[0]) / (z.length - 1) * floorMass / 4 * floors * 1.1; // load of one slab corner on the ground floor
  return { ...rest, id, name, grid: { x, z, letters: LETTERS.slice(0, x.length), numbers: ['1', '2', '3', '4'].slice(0, z.length), storeys: floors, height, plate: 0.4, floorsPerPiece: per }, floorMass,
    columns: { inner: { strength: 4 * w / use, size }, edge: { strength: 2 * w / use, size }, corner: { strength: w / use * 1.15, size }, mass: 3 }, cores: [], walls: [], heavy, ties: { thud: 4, rubble: 0.3, ...ties } };
}
/** Slim brick house: walls across the street direction carry, no columns. */
export function brick({ id, name = id, x0, xs = [4, 4], depth = 9, floors = 8, height = 3, per = [1], use = 0.36, heavy, ties = {} }) {
  const x = row(x0, xs), z = [-depth / 2, depth / 2], floorMass = 0.8, w = xs[0] / 2 * depth * floorMass * floors * 1.35;
  return { ...rest, id, name, grid: { x, z, letters: LETTERS.slice(0, x.length), numbers: ['1', '2'], storeys: floors, height, plate: 0.36, floorsPerPiece: per }, floorMass, columns: null, cores: [],
    walls: x.map((_, i) => ({ id: `W${LETTERS[i]}`, name: `Wall ${LETTERS[i]}`, from: [i, 0], to: [i, 1], strength: (i === 0 || i === x.length - 1 ? 1.4 : 2) * w / use, thick: 0.4, mass: 14 })), heavy, ties: { bend: 250, thud: 4, rubble: 0.15, ...ties } };
}
/** Lay one house over: the row on the falling side first, then row by row; the last row is the hinge. dir 1: towards x+ */
export function lay(t, { dir = 1, step = 0.5, from = 0, s = 0, hinge = 1, type = 'cut' } = {}) {
  const n = t.grid.x.length, rows = t.grid.x.map((_, i) => i).sort((a, b) => (dir > 0 ? b - a : a - b)).slice(0, n - hinge);
  return rows.flatMap((i, k) => ids(t, i, s).map((id) => ({ id, type, delay: Math.round((from + k * step) * 10) / 10 })));
}
/** Weaken rows of a house: 0 is the row on the side it shall fall to */
export const weaken = (t, { dir = 1, rows = [0], s = 0 } = {}) => rows.flatMap((k) => ids(t, dir > 0 ? t.grid.x.length - 1 - k : k, s)).map((id) => ({ id, action: 'weaken' }));
export const ids = (t, i, s) => (t.columns ? t.grid.numbers.map((n) => `${LETTERS[i]}${n}-${s}`) : [`W${LETTERS[i]}-${s}`]);

/** list: [kind, floors, gap after it, more]. The last gap leads to the bakery. */
export function row5(list, { bakery = true, xs = [3, 3, 3] } = {}) {
  let x = 0; const houses = [];
  for (const [k, [kind, floors, gap, more = {}]] of list.entries()) { const t = (kind === 'brick' ? brick : frame)({ id: `h${k + 1}`, x0: x, floors, xs, ...more }); houses.push(t); x = t.grid.x.at(-1) + gap; }
  const c = Math.round(x / 2); for (const t of houses) t.grid.x = t.grid.x.map((v) => v - c); x -= c;
  return { houses, neighbours: bakery ? [{ id: 'bakery', name: 'Bakery', x0: x, x1: x + 10, z0: -6, z1: 6, height: 7, tough: 4 }] : [] };
}
