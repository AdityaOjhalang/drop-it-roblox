// The plans of the load table. Delays in seconds, rounded to 0.1.
const L = ['A', 'B', 'C', 'D', 'E', 'F'];
const r = (t) => Math.round(t * 10) / 10;
const col = (x, z, s, t, type = 'cut') => ({ id: `${x}${z}-${s}`, type, delay: r(t) });
const isCore = (x, z) => (x === 'D' || x === 'E') && (z === 2 || z === 3);
const each = (f) => L.flatMap((x, i) => [1, 2, 3, 4].map((z) => (isCore(x, z) ? null : f(x, z, i)))).filter(Boolean);
const core = (s, t1, t2) => [{ id: `K1-${s}`, type: 'cut', delay: r(t1) }, { id: `K2-${s}`, type: 'cut', delay: r(t2) }];
export const corePrep = (s) => [{ id: `S-${s}`, action: 'remove' }, { id: `K1-${s}`, action: 'weaken' }, { id: `K2-${s}`, action: 'weaken' }];

/** Middle first, on the ground floor and one upper floor. */
export function fold({ up = 2, step = 0.5, lag = 0.3 } = {}) {
  const at = (x, z, i) => (Math.max(Math.abs(i - 2.5) - 0.5, Math.abs(z - 2.5) - 0.5)) * step;
  return { goal: 'footprint', prep: [...corePrep(0), ...corePrep(up)], charges: [
    ...each((x, z, i) => col(x, z, 0, at(x, z, i))), ...core(0, 0, 0),
    ...each((x, z, i) => ((z === 2 || z === 3) ? col(x, z, up, at(x, z, i) + lag) : null)), ...core(up, lag, lag) ] };
}
/** Front row first, then row by row to the back. The back row is the hinge. */
export function lay({ step = 0.6, back = false } = {}) {
  return { goal: 'carpark', prep: corePrep(0), charges: [
    ...each((x, z) => (z > 1 || back ? col(x, z, 0, (4 - z) * step) : null)), ...core(0, 2 * step, step) ] };
}
export const few = (list = ['B4', 'C3', 'B3']) => ({ goal: 'footprint', prep: [], charges: list.map((c, k) => col(c[0], c[1], 0, k * 0.3)) });
export function noCore({ step = 0.4 } = {}) {
  return { goal: 'footprint', prep: [], charges: each((x, z, i) => col(x, z, 0, i * 0 + Math.max(Math.abs(i - 2.5) - 0.5, Math.abs(z - 2.5) - 0.5) * step)) };
}
export const atOnce = (plan) => ({ ...plan, charges: plan.charges.map((c) => ({ ...c, delay: 0 })) });
