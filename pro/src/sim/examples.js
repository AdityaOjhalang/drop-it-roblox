// Plans built from an idea. Delays in seconds, rounded to 0.1.
const L = ['A', 'B', 'C', 'D', 'E', 'F'];
const r = (t) => Math.round(t * 10) / 10;
const col = (x, z, s, t, type = 'cut') => ({ id: `${x}${z}-${s}`, type, delay: r(t) });
const isCore = (x, z) => (x === 'D' || x === 'E') && (z === 2 || z === 3);
const each = (f) => L.flatMap((x, i) => [1, 2, 3, 4].map((z) => (isCore(x, z) ? null : f(x, z, i)))).filter(Boolean);
const cores = (s, t1, t2) => [{ id: `K1-${s}`, type: 'cut', delay: r(t1) }, { id: `K2-${s}`, type: 'cut', delay: r(t2) }];
export const corePrep = (s) => [{ id: `S-${s}`, action: 'remove' }, { id: `K1-${s}`, action: 'weaken' }, { id: `K2-${s}`, action: 'weaken' }];

/** Middle first, on the ground floor and one upper floor. */
export function fold({ up = 2, step = 0.5, lag = 0.3, out = 0.3, core = [0, 1, 2, 3, 4, 5] } = {}) {
  const at = (x, z, i) => (Math.abs(i - 2.5) - 0.5) * step + (Math.abs(z - 2.5) - 0.5) * out; // the outer rows a little later
  return { goal: 'footprint', prep: core.flatMap(corePrep), charges: [
    ...each((x, z, i) => col(x, z, 0, at(x, z, i))), ...cores(0, 0, 0),
    ...each((x, z, i) => ((z === 2 || z === 3) ? col(x, z, up, at(x, z, i) + lag) : null)), ...cores(up, lag, lag) ] };
}
/** Front row first, then row by row to the back. The back row is the hinge. */
export function lay({ step = 0.8, back = false } = {}) {
  return { goal: 'carpark', prep: corePrep(0), charges: [
    ...each((x, z) => (z > 1 || back ? col(x, z, 0, (4 - z) * step) : null)), ...cores(0, 2 * step, step) ] };
}
/** Like lay, but the front rows are cut on more floors: a wedge, like the notch in a tree. */
export function wedge({ step = 0.6, back = false } = {}) {
  const p = lay({ step, back });
  for (const s of [1, 2]) for (const x of L) for (const z of s === 1 ? [4, 3] : [4]) if (!isCore(x, z)) p.charges.push(col(x, z, s, (4 - z) * step));
  p.prep.push(...corePrep(1)); p.charges.push(col('K', 2, 1, step));
  p.charges.at(-1).id = 'K2-1';
  return p;
}
export const few = (list = ['B4', 'C4', 'B3']) => ({ goal: 'footprint', prep: [], charges: list.map((c, k) => col(c[0], c[1], 0, k * 0.3)) });
export function noCore({ step = 0.4 } = {}) {
  return { goal: 'footprint', prep: [], charges: each((x, z, i) => col(x, z, 0, i * 0 + Math.max(Math.abs(i - 2.5) - 0.5, Math.abs(z - 2.5) - 0.5) * step)) };
}
/** A sensible beginner: everything on the ground floor, middle first, no preparation. */
export function rough({ step = 0.5 } = {}) {
  const p = noCore({ step });
  p.charges.push(...cores(0, 0, 0), ...cores(0, 0, 0));
  return p;
}
export const atOnce = (plan) => ({ ...plan, charges: plan.charges.map((c) => ({ ...c, delay: 0 })) });

export const examples = {
  allAtOnce: atOnce(rough()), // the bad example: every support of the ground floor at 0.0 s
  middleFirst: rough(), // the same charges, middle first
  foldWell: fold(), // core weakened on every floor, charges on two floors
  carpark: lay(),
};
