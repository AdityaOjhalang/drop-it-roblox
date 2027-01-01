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

const M = 'the-mushroom', P = 'the-pyramid', T = 'the-t', C = 'the-chair', A = 'the-arch', R = 'the-robot', Z = 'the-zigzag', H = 'the-hourglass', O = 'the-donut', S = 'the-stairs', D = 'the-dino', W = 'the-twins', N = 'the-dominoes', K = 'the-pins', TH = 'the-throne', CA = 'the-cake', WO = 'the-wobble', TE = 'the-tee';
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
export const donutPlans = { front: {
  good: [['Row by row, only the two outer columns at the back stay', list(O, 'front', [[0, 'D3 E3 F3 G3 H3'], [0, 'D2 E2 F2 G2 H2'], [0, 'E1 F1 G1']])]],
  second: [['Row by row from the front', rows(O, 'front', 4.5, 4.5, 0.5)]], hinge: [['The whole back row stays', rows(O, 'front', 4.5, 4.5, 0.5, 2)]],
  obvious: obvious(O, 'front'), few: [['Too few: only the front row', rows(O, 'front', 4.5, 4.5, 0.5, 1)]],
} };
/** Whole lines of columns, from the front to the back: 'DE' is D1 D2 D3 E1 E2 E3. */
const lines = (id, goal, groups) => list(id, goal, groups.map((g) => [0, [...g].flatMap((l) => [1, 2, 3].map((n) => l + n)).join(' ')]));
export const stairsPlans = { footprint: {
  good: [['From the middle of the stairs to the high end', lines(S, 'footprint', ['DE', 'FG', 'HI'])]], second: [['From the low end to the high end', lines(S, 'footprint', ['ABC', 'DEFG', 'HIJ'])]],
  obvious: obvious(S, 'footprint'), wrong: [['From the high end down', lines(S, 'footprint', ['IJK', 'EFGH', 'BCD'])]], few: [['Too few: four lines', lines(S, 'footprint', ['FG', 'HI'])]],
} };
export const dinoPlans = { footprint: {
  good: [['The hind legs first, then the front legs', list(D, 'footprint', [[0, 'C1 C2 C3 D1 D2 D3'], [0, 'F2 F3 G2 G3']])]], second: [['The same with all columns', lines(D, 'footprint', ['CD', 'FG'])]],
  obvious: obvious(D, 'footprint'), wrong: [['The front legs first', lines(D, 'footprint', ['FG', 'CD'])]], few: [['Too few: only the hind legs', lines(D, 'footprint', ['CD'])]],
} };
export const twinsPlans = { right: {
  good: [['The right twin first, then the left one', lines(W, 'right', ['HI', 'BC'])]], second: [['Line by line from the right', lines(W, 'right', ['I', 'H', 'C', 'B'])]],
  obvious: obvious(W, 'right'), wrong: [['The left twin first', lines(W, 'right', ['BC', 'HI'])]], few: [['Too few: only the right twin', lines(W, 'right', ['HI'])]],
} };
// The second jobs. 'CG12' is C1 C2 G1 G2, '4' the whole row 4, 'A' the whole line A. Each time the good plan of the first job is the bad one.
const ground = (id) => { const { members, grid } = getBuilding(id), on = new Set(members.filter((m) => m.storey === 0).map((m) => m.id)); return (text) => { const l = text.match(/[A-K]/g) ?? grid.letters, n = text.match(/\d/g) ?? grid.numbers; return l.flatMap((a) => n.map((k) => a + k)).filter((c) => on.has(`${c}-0`)).join(' '); }; };
const second = (id, plans, first, goal, good, wrong, few) => {
  const names = ground(id), by = (text) => list(id, goal, text.split(' / ').map((g) => [0, g.split(' ').map(names).join(' ')]));
  plans[goal] = { good: [[good[0], by(good[1])]], obvious: [['The good plan of the first job', { ...plans[first].good[0][1], goal }]], wrong: [[wrong[0], by(wrong[1])], ['Everything at the same moment', once(id, goal)]], few: few ? [[few[0], by(few[1])]] : [] };
};
second(M, mushroomPlans, 'footprint', 'kiosk', ['Row by row from the back', '3 / 4 / 5'], ['The left side first', 'C / D / E'], ['The front row stays', '3 / 4']);
second(C, chairPlans, 'front', 'right', ['From the right to the left', 'E / D / B / A'], ['The left side first', 'A / B / D'], ['Too few: only the right legs', 'E / D']);
second(P, pyramidPlans, 'footprint', 'popcorn', ['From right to left', 'F / E / D'], ['The left side first', 'D / E'], ['Too few: only the front row', '5']);
second(A, archPlans, 'footprint', 'front', ['The front row, the outer lines, then the inner ones', '3 / BH12 / CG1'], ['From the back', '1 / 2 / 3'], ['Two rows', '3 / 2']);
second(R, robotPlans, 'front', 'sit', ['The inner sides of the legs first', 'DF / CG23'], ['The outer sides first', 'CG / DF'], ['Only the inner sides', 'DF']);
second(Z, zigzagPlans, 'footprint', 'front', ['Row by row from the front', '4 / 3 / 2 / 1'], ['From the back', '1 / 2 / 3 / 4'], ['Two rows', '4 / 3']);
second(T, tPlans, 'front', 'down', ['The middle of two rows, then their ends', 'E23 / DF23'], ['The sides first', 'DF / E'], ['Too few: only the middle line', 'E']);
second(H, hourglassPlans, 'footprint', 'left', ['Line by line from the left', 'A / B / C / D'], ['From the right', 'E / D / C / B'], ['Three lines', 'A / B / C']);
second(S, stairsPlans, 'footprint', 'right', ['From the high end down', 'KJI / HGF / ED'], ['The low end first', 'ABC / DEFG / HIJ']); // only the high end, K J I: 2 stars
second(D, dinoPlans, 'footprint', 'front', ['Row by row from the front', '3 / 2 / 1'], ['From the back', '1 / 2 / 3'], ['Two rows', '3 / 2']);
second(O, donutPlans, 'front', 'down', ['From the middle to the sides', 'F / EG / DH13'], ['Row by row from the back', '1 / 2 / 3'], ['Too few: the ends stay', 'EFG']);
second(W, twinsPlans, 'right', 'meet', ['The inner lines first, then the middle ones', 'CG / BH13'], ['The left twin first', 'BC / GH'], ['Too few: only the inner lines', 'CG']);
export const thronePlans = { front: {
  good: [['The front legs first, then the back ones, the last two hold', list(TH, 'front', [[0, 'B6 C6 E6 F6'], [0, 'B5 C5 E5 F5'], [0, 'B3 C3 E3 F3'], [0, 'B2 C2']])]],
  obvious: obvious(TH, 'front'), few: [['Too few: only the front row', list(TH, 'front', [[0, 'B6 C6 E6 F6']])]],
} };
export const cakePlans = { footprint: {
  good: [['The middle first, then left and right of it, then front and back', list(CA, 'footprint', [[0, 'C3 D3 C4 D4'], [0, 'B3 B4 E3 E4'], [0, 'C2 D2 C5 D5']])]],
  obvious: obvious(CA, 'footprint'), few: [['Too few: only the middle', list(CA, 'footprint', [[0, 'C3 D3 C4 D4']])]],
} };
second(TH, thronePlans, 'front', 'footprint', ['The middle rows first, then the front row', 'B5 C5 E5 F5 B3 C3 E3 F3 / B6 C6 E6 F6'], ['The front legs first', 'B5 C5 B6 C6 E5 F5 E6 F6'], ['Too few: only the front row', 'B6 C6 E6 F6']);
second(CA, cakePlans, 'footprint', 'left', ['Three lines from the left, the corners stay', 'A2 A3 A4 A5 / B2 B3 B4 B5 / C2 C3 C4 C5'], ['From the right', 'F / E / D'], ['Too few: only the left line', 'A']);
/** the same names on several floors, from the top down */
const floors = (names, ...on) => on.map((s) => [s, names]);
export const wobblePlans = { stands: {
  good: [['The four corners of the five top floors', list(WO, 'stands', floors('A1 A3 C1 C3', 13, 12, 11, 10, 9))]],
  second: [['The middles of the sides, top floors', list(WO, 'stands', [...floors('A2 C2 B1 B3', 13, 12, 11), [10, 'A2 C2']])]],
  obvious: [['The twenty corners at the same moment', { building: WO, goal: 'stands', prep: [], charges: [13, 12, 11, 10, 9].flatMap((s) => ['A1', 'A3', 'C1', 'C3'].map((n) => ({ id: `${n}-${s}`, type: 'cut', delay: 0 }))) }]],
  few: [['Too few: only the top corners', list(WO, 'stands', floors('A1 A3 C1 C3', 13))]],
  wrong: [['The corners of the lowest five floors', list(WO, 'stands', floors('A1 A3 C1 C3', 4, 3, 2, 1, 0))]],
}, lean: {
  good: [['The left line of the 6th and the 5th floor', list(WO, 'lean', floors('A1 A2 A3', 6, 5))]],
  second: [['The same, one floor higher', list(WO, 'lean', floors('A1 A2 A3', 7, 6))]],
  obvious: [['The left line of the ground floor', list(WO, 'lean', floors('A1 A2 A3', 0))]],
  few: [['Too high up', list(WO, 'lean', floors('A1 A2 A3', 13))]], wrong: [['The right line', list(WO, 'lean', floors('C1 C2 C3', 7, 6))]],
} };
export const teePlans = { front: {
  good: [['The front row, the middle row, then one column at the back', list(TE, 'front', [[0, 'B4 C4 D4'], [0, 'B3 C3 D3'], [0, 'C2']])]],
  obvious: obvious(TE, 'front'), few: [['Too few: only the front row', list(TE, 'front', [[0, 'B4 C4 D4']])]], wrong: [['From the back', list(TE, 'front', [[0, 'B2 C2 D2'], [0, 'B3 C3 D3'], [0, 'B4 C4 D4']])]],
}, right: {
  good: [['The right and the middle line at the same moment', list(TE, 'right', [[0, 'D2 D3 D4 C2 C3 C4']])]],
  obvious: obvious(TE, 'right'), few: [['Too few: only the right line', list(TE, 'right', [[0, 'D2 D3 D4']])]], wrong: [['From the left', list(TE, 'right', [[0, 'B2 B3 B4'], [0, 'C2 C3 C4'], [0, 'D2 D3 D4']])]],
} };
export const examplesOf = (plans) => Object.fromEntries(Object.entries(plans).map(([goal, { obvious, good }]) => [goal, { bad: obvious[0][1], good: good[0][1] }]));
export const dominoPlans = { right: {
  good: [['The first domino: the side next to the row, then the far side', list(N, 'right', [[0, 'B1 B2 B3'], [0, 'A1 A2 A3']])]],
  second: [['The same, one after the other', list(N, 'right', 'B1 B2 B3 A1 A2 A3'.split(' ').map((n) => [0, n]), 0.4)]],
  obvious: [['All of the first domino at once', list(N, 'right', [[0, 'A1 A2 A3 B1 B2 B3']])]], few: [['Only the side next to the row', list(N, 'right', [[0, 'B1 B2 B3']])]],
  wrong: [['The far side first', list(N, 'right', [[0, 'A1 A2 A3'], [0, 'B1 B2 B3']])], ['The one in the middle', list(N, 'right', [[0, 'F1 F2 F3'], [0, 'E1 E2 E3']])]],
} };
export const pinPlans = { footprint: {
  good: [['The front pin: its back legs, then its front legs', list(K, 'footprint', [[0, 'E5 F5'], [0, 'E6 F6']])]],
  second: [['The same, one after the other', list(K, 'footprint', 'E5 F5 E6 F6'.split(' ').map((n) => [0, n]), 0.4)]],
  obvious: [['All of the front pin at once', list(K, 'footprint', [[0, 'E5 F5 E6 F6']])]], few: [['Only its back legs', list(K, 'footprint', [[0, 'E5 F5']])]],
  wrong: [['The front legs first', list(K, 'footprint', [[0, 'E6 F6'], [0, 'E5 F5']])]],
} };
