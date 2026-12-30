// The odd buildings: mushroom, pyramid on its tip, giant T. Delays in seconds, rounded to 0.1.
import { getBuilding } from './building.js';
const r = (t) => Math.round(t * 10) / 10;
/** Charges on the columns of one storey; at(x, z) says when, null: none there. */
const cut = (building, goal, storey, at) => ({ building, goal, prep: [], charges: getBuilding(building).members.filter((m) => m.storey === storey).map((m) => ({ id: m.id, type: 'cut', delay: at(m.pos[0], m.pos[2]) })).filter((c) => c.delay !== null).map((c) => ({ ...c, delay: r(c.delay) })) });
/** Row by row from the front to the back, z0: the front row, rows: how many of them. */
const rows = (id, goal, z0, bay, step, count = 9, storey = 0) => cut(id, goal, storey, (x, z) => { const k = Math.round((z0 - z) / bay); return k < count ? k * step : null; });
const once = (id, goal) => cut(id, goal, 0, () => 0);
/** From the left end to the right. */
const across = (id, goal, step) => cut(id, goal, 0, (x) => (x + 4.5) / 4.5 * step);
const middle = (id, goal, step) => cut(id, goal, 0, (x, z) => Math.max(Math.abs(x), Math.abs(z)) / 4.5 * step);

/** Plans of several floors: lists of names, one after the other, half a second apart; the next floor a second later. */
const list = (building, goal, groups, step = 0.5) => { let t = -step; return { building, goal, prep: [], charges: groups.flatMap(([storey, names], i) => { t += i && groups[i - 1][0] !== storey ? 1 : step; return names.split(' ').map((n) => ({ id: `${n}-${storey}`, type: 'cut', delay: r(t) })); }) }; };

const M = 'the-mushroom', P = 'the-pyramid', T = 'the-t', C = 'the-chair', A = 'the-arch', R = 'the-robot', Z = 'the-zigzag', H = 'the-hourglass';
export const mushroomPlans = { footprint: {
  good: [['Row by row from the front', rows(M, 'footprint', 4.5, 4.5, 0.5)]],
  second: [['Two rows, the back one stays', rows(M, 'footprint', 4.5, 4.5, 0.5, 2)]],
  obvious: [['Everything at the same moment', once(M, 'footprint')]],
  few: [['Too few: only the front row', rows(M, 'footprint', 4.5, 4.5, 0.5, 1)]],
  beginner: [['Middle first', middle(M, 'footprint', 0.6)]],
} };
export const pyramidPlans = { footprint: {
  good: [['From left to right', across(P, 'footprint', 0.6)]],
  second: [['Middle first', middle(P, 'footprint', 0.6)]],
  obvious: [['Everything at the same moment', once(P, 'footprint')]],
  few: [['Too few: only the front row', rows(P, 'footprint', 4.5, 4.5, 0.5, 1)]],
} };
export const tPlans = { front: {
  good: [['Row by row from the front', rows(T, 'front', 7.5, 5, 0.3)]],
  second: [['Three rows, the back one is the hinge', rows(T, 'front', 7.5, 5, 0.4, 3)]],
  obvious: [['Everything at the same moment', once(T, 'front')]],
  few: [['Too few: only the front row', rows(T, 'front', 7.5, 5, 0.4, 1)]],
  extra: [['Hinge on the 4th floor', rows(T, 'front', 7.5, 5, 0.8, 3, 4)]],
} };
const obvious = (id, goal) => [['Everything at the same moment', once(id, goal)]];
export const chairPlans = { front: {
  good: [['Three rows from the front, the last one is the hinge', rows(C, 'front', 10, 5, 0.5, 4)]],
  obvious: obvious(C, 'front'), few: [['Too few: only the front row', rows(C, 'front', 10, 5, 0.5, 1)]],
} };
export const archPlans = { footprint: {
  good: [['Both legs, the inner columns first', list(A, 'footprint', [[0, 'C1 C2 C3 G1 G2 G3'], [0, 'B1 B2 B3 H1 H2 H3']])]],
  obvious: obvious(A, 'footprint'), few: [['Too few: only the front row', rows(A, 'footprint', 5, 5, 0.5, 1)]],
} };
export const robotPlans = { front: {
  good: [['Row by row from the front', rows(R, 'front', 5, 5, 0.5)]], second: [['The back row stays', rows(R, 'front', 5, 5, 0.5, 2)]],
  obvious: obvious(R, 'front'), few: [['Too few: only the front row', rows(R, 'front', 5, 5, 0.5, 1)]],
} };
export const zigzagPlans = { footprint: {
  good: [['From the left, the last row stays', list(Z, 'footprint', ['A', 'B', 'C'].map((l) => [0, [1, 2, 3, 4].map((n) => l + n).join(' ')]))]],
  obvious: obvious(Z, 'footprint'), few: [['Too few: two rows', list(Z, 'footprint', ['A', 'B'].map((l) => [0, [1, 2, 3, 4].map((n) => l + n).join(' ')]))]],
} };
export const hourglassPlans = { footprint: {
  good: [['The waist first, then the middle of the ground floor', list(H, 'footprint', [[3, 'C3'], [3, 'B2 B3 B4 C2 C4 D2 D3 D4'], [0, 'C3'], [0, 'B2 B3 B4 C2 C4 D2 D3 D4']])]],
  obvious: obvious(H, 'footprint'), waist: [['Only the waist', cut(H, 'footprint', 3, () => 0)]],
} };
export const example = (p, goal) => ({ [goal]: { bad: p[goal].obvious[0][1], good: p[goal].good[0][1] } });
export const mushroomExamples = example(mushroomPlans, 'footprint'), pyramidExamples = example(pyramidPlans, 'footprint'), tExamples = example(tPlans, 'front');
