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

const M = 'the-mushroom', P = 'the-pyramid', T = 'the-t';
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
const example = (p, goal) => ({ [goal]: { bad: p[goal].obvious[0][1], good: p[goal].good[0][1] } });
export const mushroomExamples = example(mushroomPlans, 'footprint'), pyramidExamples = example(pyramidPlans, 'footprint'), tExamples = example(tPlans, 'front');
