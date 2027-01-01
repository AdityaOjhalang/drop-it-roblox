// The look of any building made from the load model's contract (contract.js): frame or bearing walls, slabs, facade,
// core, stairs, interiors and roof. Every architectural difference lives in STYLES — nothing special-cased by building id.
import * as THREE from 'three';
import { box, bar, raw, seeded } from './geo.js';
import { streetHouse } from './street.js';
import { OLD, oldHouse } from './old-houses.js';
import { theatreHouse } from './theatre.js';
import { drumHouse } from './drum.js';

const SLAB = 0.18, OUT = 0.28;

/** All visual differences between building archetypes live in this table. */
export const STYLES = {
  'harbour-house': {
    sign: 'houseSign',
    bands: 0xd9661f,
    frameMat: 'frame',
    wallMat: 'brick',
    wallTint: 0xffffff,
    mullionMat: 'paint',
    glassMat: 'glass',
    windowStyle: 'industrial',
    bandHeight: 0.42,
    brokenPanes: 0.09,
    balconies: null,
    interior: { floorMat: 'floor', tileMat: null, wallFinish: 'partition', mode: 'strip', pipes: true, labels: true },
    roof: { parapetH: 0.8, parapetMat: 'render', copingMat: 'frame', waterTank: true, liftHouse: true, plantRoom: null, chimneys: false, vents: 9, antenna: true, drains: true },
  },
  'brick-house': {
    sign: null,
    bands: null,
    frameMat: 'frame',
    wallMat: 'brick',
    wallTint: 0xf4dbd0,
    mullionMat: 'enamel',
    glassMat: 'glass',
    windowStyle: 'punched',
    bandHeight: 0.24,
    brokenPanes: 0.03,
    sameWalls: true,
    balconies: { depth: 1.5, railH: 1.0, mat: 'frame', railMat: 'steel' },
    interior: { floorMat: 'parquet', tileMat: 'tile', wallFinish: 'wallpaper', mode: 'flat', pipes: false, labels: false },
    roof: { parapetH: 0.95, parapetMat: 'brick', copingMat: 'stone', waterTank: false, liftHouse: true, plantRoom: null, chimneys: true, vents: 5, antenna: true, drains: false },
  },
  'office-tower': {
    sign: null,
    bands: null,
    frameMat: 'panel',
    wallMat: 'panel',
    wallTint: 0xf2f5f7,
    mullionMat: 'alu',
    glassMat: 'towerGlass',
    windowStyle: 'band',
    bandHeight: 0.96,
    brokenPanes: 0.0,
    balconies: null,
    interior: { floorMat: 'officeFloor', tileMat: null, wallFinish: 'panel', mode: 'office', pipes: false, labels: false },
    roof: { parapetH: 1.35, parapetMat: 'panel', copingMat: 'alu', waterTank: false, liftHouse: false, plantRoom: { wFrac: 0.58, dFrac: 0.56, h: 4.4, mat: 'panel', louvreMat: 'louvre', chillers: true }, chimneys: false, vents: 2, antenna: true, drains: false },
  },
  skyscraper: {
    sign: null,
    bands: null,
    frameMat: 'skySteel',
    wallMat: 'skySpandrel',
    wallTint: 0xffffff,
    mullionMat: 'skySteel',
    glassMat: 'skyGlass',
    windowStyle: 'curtain',
    bandHeight: 0.34,
    brokenPanes: 0.0,
    balconies: null,
    interior: { floorMat: 'officeFloor', tileMat: null, wallFinish: 'panel', mode: 'skyscraper', pipes: false, labels: false },
    roof: { parapetH: 1.1, parapetMat: 'skySteel', copingMat: 'beltSteel', waterTank: false, liftHouse: false, plantRoom: null, crown: { h1: 6.0, h2: 7.4, mastH: 24.0 }, chimneys: false, vents: 0, antenna: false, drains: false },
  },
};
Object.assign(STYLES, OLD);
STYLES['pencil-office'] = STYLES['office-tower'];
STYLES.default = STYLES['harbour-house'];
// the odd ones: white bands and long windows. tints: the colour of the bands from a storey on
const ODD = { ...STYLES['office-tower'], bandHeight: 1.1, roof: { ...STYLES['office-tower'].roof, parapetH: 1.1, plantRoom: null, vents: 0, antenna: false } };
STYLES['the-mushroom'] = { ...ODD, tints: [[0, 0xf3ead8], [5, 0xd9402c]] };
STYLES['the-pyramid'] = { ...ODD, tints: [[0, 0xe9c07a]] };
STYLES['the-t'] = { ...ODD, tints: [[0, 0xf2f5f7], [9, 0x2f7fb8]] };
const WOOD = 0xa8703c, STEEL = 0xaebdc8, RAINBOW = [0xe0483a, 0xf0922e, 0xf2c838, 0x4fae5a, 0x3c86cf, 0x8a5cc0];
STYLES['the-chair'] = { ...ODD, tints: [[0, WOOD], [4, 0xc93434], [6, WOOD]] };
STYLES['the-arch'] = { ...ODD, tints: [[0, 0xf2f5f7], [5, 0x38a08a]] };
STYLES['the-zigzag'] = { ...ODD, tints: RAINBOW.map((c, i) => [i * 2, c]) };
STYLES['the-hourglass'] = { ...ODD, tints: [[0, 0x7a4a8c], [2, 0xf0d9a0], [6, 0x7a4a8c]] };
// extras: what is bolted to a floor: [storey, bay (or the name of a column), box, material, tint, live: of a face that moves (faces.js)]
STYLES['the-robot'] = { ...ODD, tints: [[0, 0x5f7280], [4, STEEL], [8, 0xe08a2c], [10, STEEL]], extras: [
  ...[-1, 1].flatMap((s) => { const j = 1, i = s < 0 ? 3 : 4, eye = (w, h, z, m, t) => [11, [i, j], [s * 2.25 - w, 38.6 - h, 5.2, s * 2.25 + w, 38.6 + h, z], m, t]; return [eye(1.75, 1.75, 5.62, 'paintflat', 0x20272c), eye(1.45, 1.45, 5.74, 'lobbyGlow'), eye(0.55, 0.55, 5.86, 'paintflat', 0x15191c)]; }),
  ...[3, 4].map((i) => [10, [i, 1], [i === 3 ? -3 : 0, 33.4, 5.2, i === 3 ? 0 : 3, 35, 5.62], 'paintflat', 0x20272c]),
  ...[-2.4, -1.2, 0.05, 1.25, 2.45].map((x) => [10, [x < 0 ? 3 : 4, 1], [x - 0.45, 33.6, 5.6, x + 0.45, 34.8, 5.74], 'paintflat', 0xf4f1e6]),
  ...[[-3, 0xd8402f], [0.1, 0xf2c838], [3, 0x4fae5a]].map(([x, c]) => [5, [x < 0 ? 3 : 4, 1], [x - 0.9, 18, 5.2, x + 0.9, 19.8, 5.75], 'paintflat', c]),
  [13, [4, 0], [0.4, 44.8, -0.9, 0.6, 49.2, -0.7], 'galv'], [13, [4, 0], [-0.1, 49.2, -1.4, 1.1, 50.4, -0.2], 'paintflat', 0xd8402f],
] };
// a donut with icing and sprinkles, stairs with a carpet, a dinosaur with a back full of spikes, twins with a face each
const PINK = 0xf27fb4, DOUGH = 0xd99a4e, SCALE = 0x5fa83c, GOLD = 0xf2c838, INK = 0x15191c, CARPET = 0xc4262e;
STYLES['the-donut'] = { ...ODD, bandHeight: 1.7, tints: [[0, DOUGH], [2, PINK]], extras: [
  [2, 5.6, 9.2, 1], [3, -7.4, 12.2, 0], [4, 13.5, 15.4, 1], [4, -14.6, 14.2, 0], [5, -17, 18.2, 1], [5, 17.4, 17.2, 0], [6, 14, 21.8, 0], [6, -13.4, 21.6, 1], [7, -17.4, 24, 0], [7, 17.2, 24.4, 1], [8, -12, 27.6, 1], [8, 12.4, 27.4, 0], [9, -6.2, 30.2, 0], [9, 1.6, 30.8, 1], [9, 8.2, 30.6, 1], [10, -2.4, 34, 1], [10, 5.4, 34.4, 0], [10, -9.6, 33.4, 1], [2, -2.2, 8.6, 0], [2, 12.6, 9, 0], [2, -12.6, 8.8, 1], [11, 1.4, 37, 0], [11, -5, 37.2, 0],
].flatMap(([s, x, y, up], k) => [1, -1].map((z) => { const w = up ? 0.5 : 1.4, h = up ? 1.4 : 0.5, i = Math.floor(x / 4) + 5; return [s, [i, z > 0 ? 1 : 0], [x - w, y - h, z * 4.7, x + w, y + h, z * 5.25], 'paintflat', [0x3c86cf, GOLD, 0xf4f1e6, 0x4fae5a, 0xe0483a][k % 5]]; })) };
STYLES['the-stairs'] = { ...ODD, bandHeight: 1.5, tints: [0, 1, 2, 3, 4].map((k) => [k * 2, k % 2 ? 0xd8c9a8 : 0xf4efe2]), extras: [0, 1, 2, 3, 4].flatMap((k) => { // the carpet: over the edge of each step, along it and up the next
  const x = -20 + k * 8, y = 6.4 + k * 6.4, s = k * 2 + 1, i = k * 2, c = (dx0, dy0, dx1, dy1) => [[x + dx0, y + dy0, -2.1, x + dx1, y + dy1, 2.1], 'paintflat', CARPET];
  return [[s, [i, 0], ...c(-0.55, -6.3, -0.4, 1.4)], [s, [i, 0], ...c(-0.55, 1.25, 0.6, 1.4)], [s, [i, 0], ...c(0.45, 0.05, 0.6, 1.4)], [s, [i, 0], ...c(0.45, 0.05, 4, 0.18)], [s, [i + 1, 0], ...c(4, 0.05, 7.4, 0.18)]];
}) };
STYLES['the-dino'] = { ...ODD, bandHeight: 1.7, tints: [[0, 0x4c8a30], [3, SCALE]], extras: [
  ...[[3, 0, -18, 12.8, 1], [4, 1, -14, 16, 1.2], [5, 2, -10, 19.2, 1.5], [5, 3, -6, 19.2, 1.8], [5, 4, -2, 19.2, 1.8], [5, 5, 2, 19.2, 1.4], [11, 7, 10, 38.4, 1.1]].flatMap(([s, i, x, y, k]) => [[1, 0, 1.4], [0.62, 1.4, 2.5], [0.28, 2.5, 3.4]].map(([w, a, b]) => [s, [i, 1], [x - w * k, y + a * k, -0.5, x + w * k, y + b * k, 0.5], 'paintflat', 0xe08a2c])),
  [11, [8, 1], [12.1, 35.3, 5.2, 14.7, 37.7, 5.6], 'paintflat', 0xf4f1e6], [11, [8, 1], [13.2, 35.7, 5.5, 14.4, 36.9, 5.75], 'paintflat', INK], [11, [9, 1], [18.4, 36.2, 5.2, 19.1, 36.9, 5.6], 'paintflat', INK],
  ...[12.6, 14.2, 15.4, 16.8, 18.2, 19.4].map((x) => [9, [x < 16 ? 8 : 9, 1], [x - 0.45, 29.7, 4.6, x + 0.45, 31, 5.25], 'paintflat', 0xf4f1e6]),
] };
STYLES['the-twins'] = { ...ODD, bandHeight: 1.5, tints: [[0, 0x35527a], [5, GOLD], [11, 0xf0bd8c]], extras: [[-13.5, 0, 0xd8402f], [13.5, 6, 0x2f7fb8]].flatMap(([m, i, c]) => {
  const p = (s, x0, y0, z0, x1, y1, z1, t, mat = 'paintflat') => [s, [(x0 + x1) / 2 < 0 ? i : i + 1, 1], [m + x0, y0, z0, m + x1, y1, z1], mat, t];
  return [...[-2.1, 2.1].flatMap((x) => [p(12, x - 1.1, 39.6, 5.2, x + 1.1, 42.2, 5.6, 0xf4f1e6), p(12, x - 0.15, 39.9, 5.5, x + 0.85, 41.2, 5.75, INK)]), p(11, -2, 36.4, 5.2, 0, 37.1, 5.6, CARPET), p(11, 0, 36.4, 5.2, 2, 37.1, 5.6, CARPET), p(11, -2.7, 37.1, 5.2, -2, 37.9, 5.6, CARPET), p(11, 2, 37.1, 5.2, 2.7, 37.9, 5.6, CARPET),
    p(13, -3.6, 44.9, -0.6, -0.7, 48.9, 0.6, c), p(13, 0.7, 44.9, -0.6, 3.6, 48.9, 0.6, c), p(13, 0, 45.6, -0.9, 0.8, 47.6, 0.9, c), p(13, -0.8, 45.6, -0.9, 0, 47.6, 0.9, c)];
}) };
// dominoes: ivory with black pips on both faces, the line across the middle goes all around. Seven numbers in an extra: a round one, x y z to x y z and its radius
const IVORY = 0xf6f1e4, PIPS = { 1: [[0, 0]], 2: [[-1, 1], [1, -1]], 3: [[-1, 1], [0, 0], [1, -1]], 4: [[-1, 1], [1, 1], [-1, -1], [1, -1]], 5: [[-1, 1], [1, 1], [0, 0], [-1, -1], [1, -1]], 6: [[-1, 1], [1, 1], [-1, 0], [1, 0], [-1, -1], [1, -1]] };
STYLES['the-dominoes'] = { ...ODD, bandHeight: 2.3, tints: [[0, IVORY]], extras: [[6, 1], [1, 4], [4, 3], [3, 5], [5, 2]].flatMap((tile, k) => {
  const x0 = -23.25 + k * 10.5, x1 = x0 + 4.5, i = k * 2;
  return [...[[x0 - 0.52, x0 - 0.3], [x1 + 0.3, x1 + 0.52]].flatMap(([a, b]) => [
    ...tile.flatMap((n, half) => PIPS[n].map(([u, v]) => { const y = (half ? 6.7 : 19.2) + v * 3.7, z = u * 3.5; return [Math.floor(y / 3.2), [i, z < 0 ? 0 : 1], [a, y, z, b, y, z, 1.15], 'paintflat', INK]; })),
    ...[0, 1].map((j) => [3, [i, j], [a, 12.5, j ? 0 : -6.52, b, 13.1, j ? 6.52 : 0], 'paintflat', INK])]),
  ...[[1, 6.3, 6.52], [0, -6.52, -6.3]].map(([j, a, b]) => [3, [i, j], [x0 - 0.52, 12.5, a, x1 + 0.52, 13.1, b], 'paintflat', INK])];
}) };
// bowling pins are round. round: how wide at the foot of each storey, and at the top
STYLES['the-pins'] = { ...ODD, round: [2.85, 3.2, 3.95, 4.55, 4.75, 4.5, 3.8, 3.15, 2.8, 2.85, 3.2, 3.3, 2.85], tints: [[0, IVORY], [7, CARPET], [8, IVORY], [9, CARPET], [10, IVORY]] };
// a giant toilet: porcelain, a wooden seat around the water, the lid up against the cistern, a lever, a button and the paper
const CHINA = 0xf2f5f7;
STYLES['the-throne'] = { ...ODD, bandHeight: 1.7, tints: [[0, CHINA], [4, 0xa8d4e8], [5, CHINA]], extras: [
  ...[0, 1, 2, 3, 4, 5].map((i) => [10, [i, 0], [-12 + i * 4 - (i ? 0 : 0.8), 35.2, -12.8, -8 + i * 4 + (i < 5 ? 0 : 0.8), 36.7, -3.2], 'paintflat', CHINA]),
  [10, [3, 0], [0, 36.7, -8, 0, 37.5, -8, 1.9], 'galv'], [9, [0, 0], [-10.4, 33.4, -3.6, -10.4, 33.4, -2.7, 0.7], 'galv'], [9, [0, 0], [-10.4, 33.4, -2.8, -6.6, 32.6, -2.8, 0.36], 'galv'],
  [7, [3, 0], [0, 26.6, -3.6, 0, 26.6, -2.7, 6.6], 'paintflat', WOOD], [7, [3, 0], [0, 26.6, -2.8, 0, 26.6, -2.5, 5.6], 'paintflat', 0xbd8450],
  [5, [3, 3], [0, 19.2, 4.4, 0, 19.75, 4.4, 5.9], 'paintflat', 0x3fa9dc],
  ...Array.from({ length: 20 }, (_, k) => { const p = (n) => [Math.cos(n / 10 * Math.PI) * 8.6, 20.2, 4.4 + Math.sin(n / 10 * Math.PI) * 6.5], u = p(k), w = p(k + 1), at = (v) => Math.floor(((u[v] + w[v]) / 2 + 12) / 4); return [5, [at(0), at(2)], [...u, ...w, 1.15], 'paintflat', WOOD]; }),
  [8, [5, 0], [12.3, 29, -8, 15.6, 29, -8, 2.3], 'paintflat', 0xffffff], [8, [5, 0], [15.5, 29, -8, 15.8, 29, -8, 0.8], 'paintflat', 0xb08a5a], [8, [5, 0], [12.5, 20.5, -5.85, 15.4, 29, -5.65], 'paintflat', 0xffffff],
] };
// a wedding cake: three tiers with icing that runs over the edge, strawberries and candles on the steps, the couple on top
const ICING = 0xfffaf0;
STYLES['the-cake'] = { ...ODD, bandHeight: 1.9, tints: [[0, 0xf2a0bc], [4, 0xf6dfae], [8, 0xf2a0bc]], extras: [
  ...[[3, 0, 5, 12.8], [7, 1, 4, 25.6], [10, 2, 3, 35.2]].flatMap(([s, lo, hi, y]) => [0, 1, 2, 3].flatMap((side) => Array.from({ length: hi - lo }, (_, n) => lo + n).flatMap((k) => {
    const e = hi * 5 - 12.5, sign = side % 2 ? 1 : -1, j = sign > 0 ? hi - 1 : lo, bay = side < 2 ? [k, j] : [j, k], u = k * 5 - 12.5, on = (x, d) => (side < 2 ? [x, d * sign] : [d * sign, x]);
    const [ax, az] = on(u - (k === lo ? 0.75 : 0), e - 0.35), [bx, bz] = on(u + 5 + (k === hi - 1 ? 0.75 : 0), e + 0.75);
    return [[s, bay, [ax, y - 0.5, az, bx, y + 1.3, bz], 'paintflat', ICING], ...[0.7, 1.9, 3.1, 4.3].map((d, n) => { const [x, z] = on(u + d, e + 0.3), l = [1.3, 2.6, 1.7, 3.1, 1.1, 2.2, 2.9][(k * 4 + n + side * 3) % 7]; return [s, bay, [x, y - 0.4 - l, z, x, y - 0.4, z, [0.42, 0.62]], 'paintflat', ICING]; })];
  }))),
  ...[[3, 0, 5, 12.8], [7, 1, 4, 25.6]].flatMap(([s, lo, hi, y]) => Array.from({ length: (hi - lo) ** 2 }, (_, n) => [lo + n % (hi - lo), lo + Math.floor(n / (hi - lo))]).filter(([i, j]) => i === lo || j === lo || i === hi - 1 || j === hi - 1).flatMap(([i, j]) => {
    const x = i * 5 - 10, z = j * 5 - 10, b = [i, j];
    return (i + j) % 2 ? [[s, b, [x, y, z, x, y + 4, z, 0.38], 'paintflat', 0x7cc4e8], [s, b, [x, y + 4.1, z, x, y + 5.3, z, [0.36, 0.05]], 'lobbyGlow']]
      : [[s, b, [x, y, z, x, y + 0.7, z, [1.3, 1.5]], 'paintflat', ICING], [s, b, [x, y + 0.7, z, x, y + 2.7, z, [1.15, 0.2]], 'paintflat', 0xd8263a]];
  })),
  ...[[-1.15, INK, [0.75, 0.6]], [1.15, 0xffffff, [1.35, 0.4]]].flatMap(([x, c, r]) => [[10, [2, 2], [x, 35.2, 0, x, 39, 0, r], 'paintflat', c], [10, [2, 2], [x, 39, 0, x, 40.3, 0, 0.62], 'paintflat', 0xf0bd8c]]),
  [10, [2, 2], [-1.15, 40.2, 0, -1.15, 40.4, 0, 0.95], 'paintflat', INK], [10, [2, 2], [-1.15, 40.4, 0, -1.15, 41.5, 0, 0.6], 'paintflat', INK], [10, [2, 2], [1.15, 40.2, -0.1, 1.15, 40.7, -0.1, [0.75, 0.3]], 'paintflat', 0xffffff],
] };
// a tower of wooden blocks: three to a storey, each storey a quarter turn on and never quite straight. A block hangs on its column and goes with it, so a hole is a hole
const BLOCKS = [0xd0a067, 0xc48c4c, 0xdab27c, 0xb98043, 0xcb985b], GRAIN = 0x96632f, own = (n) => { const v = Math.sin(n * 91.7 + 1.3) * 43758.5453; return v - Math.floor(v); };
STYLES['the-wobble'] = { ...ODD, bandHeight: 1.2, tints: [[0, 0x7a5230]], extras: Array.from({ length: 14 }, (_, s) => s).flatMap((s) => {
  const turn = (own(s + 3) - 0.5) * 0.11, sx = (own(s + 20) - 0.5) * 0.5, sz = (own(s + 40) - 0.5) * 0.5, y0 = s * 3.2 + 0.2, y1 = y0 + 2.75, c = Math.cos(turn), sn = Math.sin(turn), flip = s % 2;
  // u across the three ends, v outward; the ends look to the front and the back on even storeys, to the sides on odd ones
  const put = (name, u, v, w, d, a, b, t) => { const [x, z, dx, dz] = flip ? [v, u, d, w] : [u, v, w, d]; return [s, name, [x * c + z * sn + sx - dx / 2, a, z * c - x * sn + sz - dz / 2, x * c + z * sn + sx + dx / 2, b, z * c - x * sn + sz + dz / 2, { ry: turn }], 'paintflat', t]; };
  const at = (k, e) => (flip ? `${'ABC'[e + 1]}${k + 1}` : `${'ABC'[k]}${e + 2}`), tint = (k) => BLOCKS[Math.floor(own(s * 5 + k) * 5)];
  return [-1, 1].flatMap((e) => [
    ...[0, 1, 2].flatMap((k) => { const out = 5.75 + own(s * 9 + k * 2 + e) * 0.55, u = (k - 1) * 3.84, n = at(k, e); return [put(n, u, e * (out - 0.35), 3.7, 0.7, y0, y1, tint(k)), put(n, u, e * out, 2.9, 0.06, y0 + 0.4, y1 - 0.4, GRAIN), put(n, u, e * (out + 0.03), 2.3, 0.06, y0 + 0.7, y1 - 0.7, tint(k)), put(n, u, e * (out + 0.06), 1.1, 0.06, y0 + 1.1, y1 - 1.1, GRAIN)]; }),
    put(flip ? `B${e + 2}` : `${'ABC'[e + 1]}2`, e * 5.55, 0, 0.5, 10.6, y0, y1, tint(e + 1)),
  ]);
}) };
// a golf tee: a thin stem that opens into a cup, and in the cup lies the ball (golf.js)
const TEE = 0xe8622c, PALE = 0xf7efe0;
STYLES['the-tee'] = { ...ODD, bandHeight: 1.7, tints: [[0, TEE], [1, PALE], [2, TEE]], extras: [
  ...[[6, 20.4, 21.1, 5.3], [6, 21.1, 21.8, 6.3], [6, 21.8, 22.6, 7.5]].flatMap(([s, a, b, w]) => [[-1, 0], [1, 0], [0, -1], [0, 1]].flatMap(([x, z]) => [0, 1].map((h) => { const u = h ? [0, w] : [-w, 0], v = (n) => (n > 0 ? [3.9, w] : [-w, -3.9]), [x0, x1] = x ? v(x) : u, [z0, z1] = z ? v(z) : u; return [s, [(x0 + x1) / 2 < 0 ? 1 : 2, (z0 + z1) / 2 < 0 ? 1 : 2], [x0, a, z0, x1, b, z1], 'paintflat', TEE]; }))),
  ...Array.from({ length: 20 }, (_, k) => { const p = (n) => [Math.cos(n / 10 * Math.PI) * 4, 29.5, Math.sin(n / 10 * Math.PI) * 4], u = p(k), w = p(k + 1), at = (v) => Math.floor(((u[v] + w[v]) / 2 + 8) / 4); return [8, [at(0), at(2)], [...u, ...w, 0.75], 'paintflat', PALE]; }),
] };
STYLES['training-house'] = { ...STYLES['harbour-house'], sign: 'trainingSign', bands: 0xe0a81c, roof: { ...STYLES['harbour-house'].roof, waterTank: false, liftHouse: false, vents: 4, drains: false } };

export function harbourHouse(building) {
  if (building.houses) return streetHouse(building, harbourHouse);
  if (building.front) return theatreHouse(building, fallsOf);
  if (building.ring) return drumHouse(building, fallsOf);
  const { x: xs, z: zs, storeys: F, height: H, letters, numbers } = building.grid;
  const levels = building.grid.levels ?? Array.from({ length: F + 1 }, (_, i) => i * H);
  const PLATE = building.grid.plate ?? 0.42;
  const r = seeded(1964);
  const NX = xs.length - 1, NZ = zs.length - 1, x0 = xs[0], x1 = xs[NX], z0 = zs[0], z1 = zs[NZ], top = levels[F];
  const shaped = !!building.shape; // its storeys differ in width: every floor knows its own edges
  const look = building.look ? { ...ODD, ...building.look } : STYLES[building.style] ?? STYLES[building.id] ?? (building.belts || top >= 110 ? STYLES.skyscraper : STYLES.default);
  const style = look.tints ? { ...look } : look;
  const paint = (s) => { if (style.tints) style.wallTint = style.tints.findLast(([from]) => from <= s)[1]; };
  const beltSet = new Set(building.belts?.storeys ?? []);
  const hasColumns = building.members.some((m) => m.kind === 'column');
  const parts = [], windows = [], labels = [], members = new Map();
  let id = null, f = 0, b = -1, skin = 0, loose = 0, onRoof = false, face = false;
  // the front goes in ragged patches, a few pieces stay behind: neighbours have nearly the same place in the order
  const patchy = (p) => {
    const [x, y, z] = p.c ?? p.a ?? [0, 0, 0], n = 0.5 + 0.3 * Math.sin(x * 0.83 + y * 0.41 + 1.7) * Math.cos(z * 0.71 - y * 0.29) + 0.2 * Math.sin((x + z) * 1.9 + y * 1.3);
    return skin + (0.99 - skin) * Math.min(1, Math.max(0, n * 0.72 + r() * 0.28));
  };
  const add = (p) => {
    const rawSkin = p.skin !== undefined ? p.skin : (skin ? loose || patchy(p) : 0);
    // roof pieces sit in [0.84, 0.99] so they stay bolted to the roof until it lands; non-roof skin on the top storey stays <= 0.74
    const s = !rawSkin ? 0 : onRoof ? 0.84 + rawSkin * 0.15 : (f === F - 1 ? Math.min(0.74, rawSkin * 0.75) : rawSkin);
    parts.push({ ...p, id: p.id !== undefined ? p.id : id, f: p.f ?? f, bd: p.bd ?? b, skin: s, ...(onRoof && { roof: 1 }), ...(face && { face: 1 }) });
    return p;
  };
  const shade = (k = 0.08) => { const c = 1 - r(k); return new THREE.Color(c, c, c).getHex(); };
  const mulTint = (hex, k = 0.1) => new THREE.Color(hex).multiplyScalar(1 - r(k)).getHex();
  const bodyOf = new Map(building.bodies.map((o, i) => [o.id, i]));
  const use = (bid) => { id = bid; b = bodyOf.get(bid) ?? -1; return building.bodies[b]; };
  const slabs = building.bodies.filter((o) => o.kind === 'slab');
  const slabId = (i, j, s) => `F${s + 1}-${letters[i]}${numbers[j]}`;
  const findIdx = (arr, v) => Math.max(0, Math.min(arr.length - 2, arr.findIndex((a) => a > v) - 1));
  const slabAt = (x, z, s) => {
    const i = findIdx(xs, x), j = findIdx(zs, z);
    let k = slabId(i, j, s);
    if (!bodyOf.has(k)) k = slabId(Math.min(NX - 1, i + 1), j, s);
    if (!bodyOf.has(k)) k = slabId(Math.max(0, i - 1), j, s);
    return bodyOf.get(k) ?? -1;
  };

  // locate core bay dynamically from data (or null if building has no core)
  const core0 = building.members.filter((m) => m.kind === 'core' && m.storey === 0);
  let coreI = -1, coreJ = -1;
  if (core0.length) {
    coreI = findIdx(xs, core0[0].pos[0]);
    coreJ = findIdx(zs, (core0[0].pos[2] + (core0[1]?.pos[2] ?? core0[0].pos[2])) / 2);
  }
  const hasCore = coreI >= 0 && coreJ >= 0;
  const coreX = hasCore ? [xs[coreI], xs[coreI + 1]] : [0, 0];
  const coreZ = hasCore ? [zs[coreJ], zs[coreJ + 1]] : [0, 0];
  const coreAt = coreX[0], coreW = coreX[1] - coreX[0], mid = coreZ[1] - 1.1;
  const inCore = (i, j) => !shaped && !bodyOf.has(slabId(i, j, 0));
  const rooms = new Set(building.rooms.map((o) => o.id)), noRoom = (i, j, s) => shaped && !rooms.has(`R${s}-${letters[i]}${numbers[j]}`);

  // detect outer wall members dynamically so facade never double-draws over a structural outer wall
  const outerWallEdges = new Set();
  for (const m of building.members.filter((o) => o.kind === 'wall' && o.storey === 0)) {
    const o = building.bodies[m.body];
    if (Math.abs(o.pos[0] - x0) < 0.25 && o.size[2] > o.size[0]) outerWallEdges.add(`x-|${findIdx(zs, o.pos[2])}`);
    if (Math.abs(o.pos[0] - x1) < 0.25 && o.size[2] > o.size[0]) outerWallEdges.add(`x+|${findIdx(zs, o.pos[2])}`);
    if (Math.abs(o.pos[2] - z0) < 0.25 && o.size[0] > o.size[2]) outerWallEdges.add(`z-|${findIdx(xs, o.pos[0])}`);
    if (Math.abs(o.pos[2] - z1) < 0.25 && o.size[0] > o.size[2]) outerWallEdges.add(`z+|${findIdx(xs, o.pos[0])}`);
  }

  // facade coordinates: u along the wall, d inwards from the outer face
  // For curtain-wall skyscrapers, wrap the sleek glass skin cleanly outside the edge columns so only thin steel lines show outside
  const maxEdgeCol = style.windowStyle === 'curtain'
    ? Math.max(0, ...building.members.filter((m) => m.kind === 'column' && m.storey === 0).map((m) => building.bodies[m.body].size[0] / 2))
    : 0;
  const fOut = style.windowStyle === 'curtain' ? Math.max(OUT, maxEdgeCol + 0.08) : OUT;
  const SIDES = { 'z+': { axis: 'x', at: z1 + fOut, s: -1 }, 'z-': { axis: 'x', at: z0 - fOut, s: 1 }, 'x+': { axis: 'z', at: x1 + fOut, s: -1 }, 'x-': { axis: 'z', at: x0 - fOut, s: 1 } };
  /** the faces of a building with different storeys stand where this floor ends */
  const faces = (o, ax, bx, az, bz) => {
    if (!shaped) return [];
    SIDES['x-'].at = ax - fOut; SIDES['x+'].at = bx + fOut; SIDES['z-'].at = az - fOut; SIDES['z+'].at = bz + fOut;
    paint(o.room ? o.storey : o.storey + 1);
    return ['x-', 'x+', 'z-', 'z+'].map((side) => o.edges.includes(side));
  };
  const fbox = (side, u0, u1, y0, y1, d0, d1, m, extra) => {
    const S = SIDES[side], a = S.at + S.s * d0, c = S.at + S.s * d1;
    return add(S.axis === 'x' ? box(u0, y0, a, u1, y1, c, m, extra) : box(a, y0, u0, c, y1, u1, m, extra));
  };
  const fpoint = (side, u, y, d) => { const S = SIDES[side], a = S.at + S.s * d; return S.axis === 'x' ? new THREE.Vector3(u, y, a) : new THREE.Vector3(a, y, u); };

  /** jagged glass triangles left in a broken pane */
  function shards(side, u0, u1, y0, y1) {
    const pts = [];
    const w = u1 - u0, h = y1 - y0;
    for (let k = 0; k < 6; k++) {
      const edge = (r() * 4) | 0, a = r(0.9, 0.05), len = r(0.4, 0.1), deep = r(0.35, 0.05);
      const tri = edge < 2
        ? [[a * w, edge ? h : 0], [Math.min(w, a * w + len * w), edge ? h : 0], [Math.min(w, a * w + len * w * r()), edge ? h - deep * h : deep * h]]
        : [[edge === 3 ? w : 0, a * h], [edge === 3 ? w : 0, Math.min(h, a * h + len * h)], [edge === 3 ? w - deep * w : deep * w, Math.min(h, a * h + len * h * r())]];
      for (const [du, dv] of tri) pts.push(fpoint(side, u0 + du, y0 + dv, 0.2));
    }
    const nin = fpoint(side, 0, 0, 1).sub(fpoint(side, 0, 0, 0));
    for (const flip of [false, true]) {
      const list = flip ? pts.map((_, i) => pts[i - (i % 3) + [0, 2, 1][i % 3]]) : pts;
      const geo = new THREE.BufferGeometry().setFromPoints(list);
      geo.computeVertexNormals();
      const nn = geo.attributes.normal.array;
      for (let i = 0; i < nn.length; i += 3) { nn[i] = -nin.x; nn[i + 1] = 0; nn[i + 2] = -nin.z; }
      add(raw(geo, style.glassMat, { glass: 1 }));
    }
  }

  /** a framed window filling u0..u1, y0..y1, with cols x rows panes */
  function window_(side, u0, u1, y0, y1, cols, { sill = true, transom = true, d0 = 0.15, d1 = 0.22 } = {}) {
    const t = 0.055, mm = style.mullionMat, gm = style.glassMat;
    if (f < 8 || style.windowStyle === 'band') windows.push({ side, u0, u1, y0, y1, f, b, at: fpoint(side, (u0 + u1) / 2, (y0 + y1) / 2, (d0 + d1) / 2) });
    if (sill) fbox(side, u0 - 0.06, u1 + 0.06, y0 - 0.09, y0, -0.05, 0.3, style.frameMat, { t: shade(0.1) });
    fbox(side, u0, u1, y0, y0 + t, d0, d1, mm); fbox(side, u0, u1, y1 - t, y1, d0, d1, mm);
    const cw = (u1 - u0) / cols, ty = y1 - (y1 - y0) * 0.3;
    if (transom) fbox(side, u0, u1, ty, ty + t * 0.8, d0, d1, mm, { d: 1 });
    for (let k = 0; k <= cols; k++) {
      const u = u0 + k * cw;
      fbox(side, Math.max(u0, u - t / 2), Math.min(u1, u + t / 2), y0, y1, d0 - 0.01, d1 - 0.01, mm);
    }
    const gMid = (d0 + d1) / 2;
    const rows = transom ? [[y0 + t, ty], [ty + t * 0.8, y1 - t]] : [[y0 + t, y1 - t]];
    for (let k = 0; k < cols; k++) {
      for (const [a, c] of rows) {
        const u = u0 + k * cw + t / 2, v = u0 + (k + 1) * cw - t / 2;
        if (style.brokenPanes > 0 && r() < style.brokenPanes) { shards(side, u, v, a, c); continue; }
        fbox(side, u, v, a, c, gMid - 0.005, gMid + 0.005, gm, { t: shade(0.28), glass: 1 });
      }
    }
  }

  const oldFace = style.old && oldHouse({ fbox, fpoint, window_, add, r, shade, mulTint }, style);
  for (const m of building.members) members.set(m.id, { id: m.id, kind: m.kind, floor: m.storey, body: m.body });

  // ---------------- columns
  for (const m of building.members.filter((o) => o.kind === 'column')) {
    const o = use(m.id); f = m.storey;
    const [x, , z] = o.pos, w = o.size[0], y0 = levels[f], y1 = levels[f + 1], edge = Math.abs(x - x0) < 0.1 || Math.abs(x - x1) < 0.1 || Math.abs(z - z0) < 0.1 || Math.abs(z - z1) < 0.1;
    add(box(x - w / 2, y0, z - w / 2, x + w / 2, y1 - PLATE, z + w / 2, edge ? style.frameMat : 'column', { t: shade(0.1), st: 'column' }));
    if (style.bands) {
      for (const [a, c] of [[0.02, 0.2], [y1 - y0 - PLATE - 0.22, y1 - y0 - PLATE - 0.08]]) add(box(x - w / 2 - 0.008, y0 + a, z - w / 2 - 0.008, x + w / 2 + 0.008, y0 + c, z + w / 2 + 0.008, 'paintflat', { t: style.bands, skip: [2, 3] }));
    }
    if (style.interior.labels) {
      const name = m.id.split('-')[0];
      for (const [dx, dz, ry] of [[0, 1, 0], [1, 0, Math.PI / 2], [0, -1, Math.PI], [-1, 0, -Math.PI / 2]]) {
        if ((dx === 1 && Math.abs(x - x1) < 0.1) || (dx === -1 && Math.abs(x - x0) < 0.1) || (dz === 1 && Math.abs(z - z1) < 0.1) || (dz === -1 && Math.abs(z - z0) < 0.1)) continue;
        labels.push({ id, f, b, name, w: Math.min(w, 0.5), pos: [x + dx * (w / 2 + 0.006), y0 + 1.2, z + dz * (w / 2 + 0.006)], ry });
      }
    }
  }

  // ---------------- slabs, beams, spandrel bands and facade (supports multi-floor grouped pieces via o.floors)
  for (const o of slabs) {
    use(o.id); f = o.storey;
    const [cx, , cz] = o.pos;
    const i = findIdx(xs, cx), j = findIdx(zs, cz);
    const out = o.swell ?? 0, ax = xs[i] - out, bx = xs[i + 1] + out, az = zs[j] - out, bz = zs[j + 1] + out;
    const [eX0 = i === 0, eX1 = i === NX - 1, eZ0 = j === 0, eZ1 = j === NZ - 1] = faces(o, ax, bx, az, bz);
    const y0 = levels[f], y1 = levels[f + 1], nSub = Math.max(1, o.floors ?? Math.round((y1 - y0) / H));
    const subH = (y1 - y0) / nSub;
    if (style.round) { roundFloor(cx, cz, y0, y1); continue; }

    for (let k = 0; k < nSub; k++) {
      const fy0 = y0 + k * subH, yt = fy0 + subH, under = yt - SLAB, low = yt - PLATE;
      const tint = shade(0.1);
      add(box(ax - (eX0 ? 0.2 : 0), under, az - (eZ0 ? 0.2 : 0), bx + (eX1 ? 0.2 : 0), yt, bz + (eZ1 ? 0.2 : 0), 'ceiling', { t: tint, st: 'slab' }));
      if (hasColumns) {
        const beamX = (z, edge) => add(box(ax + 0.22, low, z - 0.17, bx - 0.22, under, z + 0.17, edge ? style.frameMat : 'ceiling', { t: shade(0.08), st: 'beam' }));
        const beamZ = (x, edge) => add(box(x - 0.17, low, az + 0.22, x + 0.17, under, bz - 0.22, edge ? style.frameMat : 'ceiling', { t: shade(0.08), st: 'beam' }));
        beamX(az + (eZ0 ? 0 : 0.01), eZ0); beamZ(ax + (eX0 ? 0 : 0.01), eX0);
        if (eZ1) beamX(bz, true);
        if (eX1) beamZ(bx, true);
      }
      // exterior spandrel / slab band
      const bh = style.bandHeight;
      const bandLo = yt - bh + 0.02, bandHi = yt + 0.02;
      const isCurtain = style.windowStyle === 'curtain';
      const bandMat = isCurtain ? (beltSet.has(f) ? 'beltSteel' : 'skySpandrel') : style.bandMat ?? style.frameMat;
      const bIn = isCurtain ? 0.06 : 0.17, bOut = isCurtain ? fOut - 0.04 : style.bandOut ?? 0.34;
      const band = (a, c, d, e) => add(box(a, bandLo, d, c, bandHi, e, bandMat, { t: mulTint(style.wallTint, 0.07), st: 'slab' }));
      const cornerPad = isCurtain ? fOut - 0.04 : hasColumns ? 0.3 : 0.34;
      if (eZ1) band(ax - (eX0 ? cornerPad : 0), bx + (eX1 ? cornerPad : 0), bz + bIn, bz + bOut);
      if (eZ0) band(ax - (eX0 ? cornerPad : 0), bx + (eX1 ? cornerPad : 0), az - bOut, az - bIn);
      if (eX1) band(bx + bIn, bx + bOut, az - (eZ0 ? bIn : 0), bz + (eZ1 ? bIn : 0));
      if (eX0) band(ax - bOut, ax - bIn, az - (eZ0 ? bIn : 0), bz + (eZ1 ? bIn : 0));

      // data-driven balcony attached to this slab body (body.balcony = { side, depth })
      if (o.balcony && k === nSub - 1) {
        const bSide = o.balcony.side, bd = o.balcony.depth;
        const bCfg = style.balconies ?? { railH: 1.0, mat: 'frame', railMat: 'steel' };
        const alongB = SIDES[bSide].axis === 'x';
        const ba = (alongB ? ax : az) + 0.2, bc = (alongB ? bx : bz) - 0.2;
        if (f < F - 1) {
          // concrete deck (matches body.parts[1]: w - 0.4 x 0.2 x depth)
          fbox(bSide, ba, bc, yt - 0.18, yt + 0.02, -bd, 0.08, bCfg.mat, { t: shade(0.08), st: 'slab' });
          // railing & kick-panel (detachable skin on collapse)
          skin = 0.28;
          const rh = bCfg.railH;
          fbox(bSide, ba + 0.04, bc - 0.04, yt + 0.02, yt + 0.30, -bd + 0.02, -bd + 0.07, bCfg.mat, { t: shade(0.1) });
          fbox(bSide, ba, bc, yt + rh - 0.05, yt + rh, -bd, -bd + 0.06, bCfg.railMat);
          fbox(bSide, ba, ba + 0.05, yt + rh - 0.05, yt + rh, -bd, 0.04, bCfg.railMat);
          fbox(bSide, bc - 0.05, bc, yt + rh - 0.05, yt + rh, -bd, 0.04, bCfg.railMat);
          fbox(bSide, ba + 0.01, ba + 0.06, yt + 0.02, yt + 0.30, -bd + 0.02, 0.04, bCfg.mat, { t: shade(0.1) });
          fbox(bSide, bc - 0.06, bc - 0.01, yt + 0.02, yt + 0.30, -bd + 0.02, 0.04, bCfg.mat, { t: shade(0.1) });
          const step = (bc - ba) / 8;
          for (let bk = 0; bk <= 8; bk++) fbox(bSide, ba + bk * step - 0.02, ba + bk * step + 0.02, yt + 0.02, yt + rh, -bd + 0.01, -bd + 0.05, bCfg.railMat, { d: bk % 2 });
          skin = 0;
        } else {
          // top-floor weather canopy/eaves matching roof balcony overhang
          fbox(bSide, ba, bc, yt - 0.16, yt + 0.04, -bd * 0.72, 0.08, bCfg.mat, { t: shade(0.08), st: 'slab' });
        }
      }

      skin = 0.3;
      face = true;
      for (const sk of o.facade) facade(o, sk, ax, bx, az, bz, fy0, subH, i, j, k === 0 && f === 0, k, nSub);
      skin = 0; face = false;
    }
  }

  for (const [s, on, [x0, y0, z0, x1, y1, z1, round], m, t, live] of style.extras ?? []) { use(typeof on === 'string' ? `${on}-${s}` : slabId(on[0], on[1], s)); f = s; const more = { ...(t !== undefined && { t }), skin: 0.6, face: 1, ...(live && { live }), ...(round?.ry && { ry: round.ry }) }; add(round && !round.ry ? bar([x0, y0, z0], [x1, y1, z1], round[0] ?? round, m, { ...more, r1: round[1], seg: round < 1 || round[0] < 1 ? 10 : 20 }) : box(x0, y0, z0, x1, y1, z1, m, more)); }

  // ---------------- structural belt storeys (open steel outrigger trusses from core to outer columns, visible inside & outside)
  if (beltSet.size) {
    for (const s of beltSet) {
      f = s;
      const y0 = levels[s], y1 = levels[s + 1], yLo = y0 + 0.24, yHi = y1 - PLATE - 0.12;
      const brace = (a, c, rad = 0.22) => add(bar(a, c, rad, 'beltSteel', { st: 'brace', skin: 0 }));
      const girder = (a, c, d, e, yA, yB) => add(box(a, yA, d, c, yB, e, 'beltSteel', { st: 'brace', skin: 0 }));
      if (hasCore) {
        // 4 cardinal full-bay radial outrigger X-braces from core corners out to the perimeter columns
        const radials = [
          // along x = coreX[0], coreX[1] toward z0 and z1
          ...coreX.flatMap((cx) => [
            [[cx, yLo, z0 + 0.45], [cx, yHi, coreZ[0]], [cx, yHi, z0 + 0.45], [cx, yLo, coreZ[0]], slabAt(cx + (cx === coreX[0] ? 0.2 : -0.2), (z0 + coreZ[0]) / 2, s)],
            [[cx, yLo, coreZ[1]], [cx, yHi, z1 - 0.45], [cx, yHi, coreZ[1]], [cx, yLo, z1 - 0.45], slabAt(cx + (cx === coreX[0] ? 0.2 : -0.2), (coreZ[1] + z1) / 2, s)],
          ]),
          // along z = coreZ[0], coreZ[1] toward x0 and x1
          ...coreZ.flatMap((cz) => [
            [[x0 + 0.45, yLo, cz], [coreX[0], yHi, cz], [x0 + 0.45, yHi, cz], [coreX[0], yLo, cz], slabAt((x0 + coreX[0]) / 2, cz + (cz === coreZ[0] ? 0.2 : -0.2), s)],
            [[coreX[1], yLo, cz], [x1 - 0.45, yHi, cz], [coreX[1], yHi, cz], [x1 - 0.45, yLo, cz], slabAt((coreX[1] + x1) / 2, cz + (cz === coreZ[0] ? 0.2 : -0.2), s)],
          ]),
        ];
        for (const [p1, p2, p3, p4, bd] of radials) {
          id = null; b = bd;
          brace(p1, p2, 0.22);
          brace(p3, p4, 0.22);
          brace([p1[0], yLo, p1[2]], [p2[0], yLo, p2[2]], 0.16);
          brace([p1[0], yHi, p1[2]], [p2[0], yHi, p2[2]], 0.16);
        }
        // 4 diagonal corner outrigger trusses from core corners to the 4 outer corner columns
        const corners = [
          [coreX[0], coreZ[0], x0 + 0.55, z0 + 0.55],
          [coreX[1], coreZ[0], x1 - 0.55, z0 + 0.55],
          [coreX[0], coreZ[1], x0 + 0.55, z1 - 0.55],
          [coreX[1], coreZ[1], x1 - 0.55, z1 - 0.55],
        ];
        for (const [cx, cz, ox, oz] of corners) {
          id = null; b = slabAt((cx + ox) / 2, (cz + oz) / 2, s);
          brace([cx, yLo, cz], [ox, yHi, oz], 0.2);
          brace([cx, yHi, cz], [ox, yLo, oz], 0.2);
        }
      }
      // recessed dark mechanical louvre core screen inside the perimeter so the open steel belt storey pops in silhouette
      for (const o of slabs.filter((sl) => sl.storey === s)) {
        use(o.id);
        const [cx, , cz] = o.pos, i = findIdx(xs, cx), j = findIdx(zs, cz);
        const ax = xs[i], bx = xs[i + 1], az = zs[j], bz = zs[j + 1];
        for (const { side } of o.facade) {
          const along = SIDES[side].axis === 'x', bayNo = along ? i : j, nBays = along ? NX : NZ;
          const a = (along ? ax : az) + (bayNo === 0 ? 0.22 : 0.18);
          const c = (along ? bx : bz) - (bayNo === nBays - 1 ? 0.22 : 0.18);
          const aFull = (along ? ax : az) - (bayNo === 0 ? fOut + 0.08 : 0);
          const cFull = (along ? bx : bz) + (bayNo === nBays - 1 ? fOut + 0.08 : 0);
          // dark deeply recessed louvred inner enclosure (gives crisp contrast behind bright steel X-braces)
          fbox(side, along ? ax : az, along ? bx : bz, y0 + 0.04, y1 - PLATE, fOut + 0.85, fOut + 1.05, 'louvre', { t: 0x303940, skin: 0 });
          // bold exposed steel top & bottom perimeter belt girders
          fbox(side, aFull, cFull, y0 - 0.02, y0 + 0.38, -0.06, 0.34, 'beltSteel', { st: 'brace', skin: 0 });
          fbox(side, aFull, cFull, y1 - 0.44, y1 + 0.04, -0.06, 0.34, 'beltSteel', { st: 'brace', skin: 0 });
          // big exterior steel diagonal X-braces across every bay (unmistakable from the street)
          const bl = fpoint(side, a, y0 + 0.26, 0.12).toArray();
          const br = fpoint(side, c, y0 + 0.26, 0.12).toArray();
          const tl = fpoint(side, a, y1 - 0.34, 0.12).toArray();
          const tr = fpoint(side, c, y1 - 0.34, 0.12).toArray();
          brace(bl, tr, 0.25);
          brace(br, tl, 0.25);
          // central vertical steel stiffener post
          const um = (a + c) / 2;
          fbox(side, um - 0.12, um + 0.12, y0 + 0.32, y1 - 0.4, 0.02, 0.26, 'skySteel', { st: 'brace', skin: 0 });
        }
      }
      // heavy steel belt corner collars aligned with outer curtain plane
      for (const cx of [x0, x1]) for (const cz of [z0, z1]) {
        id = null; b = slabAt(cx + (cx === x0 ? 0.5 : -0.5), cz + (cz === z0 ? 0.5 : -0.5), s);
        const ox = cx === x0 ? cx - fOut - 0.04 : cx + fOut - 0.46;
        const oz = cz === z0 ? cz - fOut - 0.04 : cz + fOut - 0.46;
        girder(ox, ox + 0.5, oz, oz + 0.5, y0 - 0.02, y1 + 0.04);
      }
    }
  }

  /** a storey of a round tower: the floor is a disc, the wall three rings (wall, window, wall) that come off one by one */
  function roundFloor(x, z, y0, y1) {
    const at = (t) => style.round[f] + (style.round[f + 1] - style.round[f]) * t, h = y1 - y0, t = style.wallTint;
    const ring = (a, c, inset, m, more) => { skin = [0.3, 0.55, 0.8][ringNo++ % 3]; add(bar([x, y0 + a * h, z], [x, y0 + c * h, z], at(a) - inset, m, { r1: at(c) - inset, open: 1, shell: 1, seg: 28, ...more })); };
    let ringNo = f;
    add(bar([x, y1 - PLATE, z], [x, y1, z], at(1) - 0.1, 'ceiling', { t: shade(0.1), st: 'slab', seg: 28 }));
    face = true;
    if (t === CARPET) ring(0, 1, 0, 'paintflat', { t });
    else { ring(0, 0.42, 0, 'paintflat', { t }); ring(0.42, 0.58, 0.05, 'paintflat', { t: 0x93a5ad }); ring(0.58, 1, 0, 'paintflat', { t }); }
    skin = 0; face = false;
  }
  function facade(o, sk, ax, bx, az, bz, y, subH, bi, bj, isGround, subIdx = 0, nSub = 1) {
    const side = sk.side, along = SIDES[side].axis === 'x', bayNo = along ? bi : bj;
    if (outerWallEdges.has(`${side}|${bayNo}`)) return;
    const nBays = along ? NX : NZ, ends = o.facade.map((q) => q.side), start = ends.includes(along ? 'x-' : 'z-'), stop = ends.includes(along ? 'x+' : 'z+'); // does the front turn a corner here?
    if (oldFace) {
      const A = along ? ax : az, C = along ? bx : bz;
      if (along) oldFace.front(side, A - (bayNo ? 0 : 0.31), C + (bayNo === nBays - 1 ? 0.31 : 0), A, C, y, subH, f, F, bayNo, nBays);
      else oldFace.end(side, y, subH, f, z1, true);
      return;
    }
    const head = style.windowStyle === 'punched'
      ? y + subH - style.bandHeight + 0.03
      : y + subH - Math.max(PLATE, style.bandHeight - 0.02);
    const inset = style.windowStyle === 'band' ? 0.02 : hasColumns ? 0.24 : 0;
    const cornerWrap = !hasColumns && style.windowStyle !== 'band' ? 0.24 : 0;
    const a = (along ? ax : az) + inset - (start ? cornerWrap : 0);
    const c = (along ? bx : bz) - inset + (stop ? cornerWrap : 0);
    const midU = (a + c) / 2;
    const wm = style.wallMat, wt = style.wallTint, wf = style.interior.wallFinish;

    const bayA = along ? ax : az, bayC = along ? bx : bz;
    const both = (u0, u1, v0, v1) => {
      if (u1 - u0 < 0.04 || v1 - v0 < 0.04) return;
      const stepU = F > 10 ? 2.2 : 1.1, stepV = F > 10 ? 1.1 : 0.55;
      const nu = Math.max(1, Math.ceil((u1 - u0) / stepU)), nv = Math.max(1, Math.ceil((v1 - v0) / stepV));
      for (let ii = 0; ii < nu; ii++) {
        for (let jj = 0; jj < nv; jj++) {
          const p0 = u0 + ((u1 - u0) / nu) * ii, p1 = u0 + ((u1 - u0) / nu) * (ii + 1);
          const q0 = v0 + ((v1 - v0) / nv) * jj, q1 = v0 + ((v1 - v0) / nv) * (jj + 1);
          loose = r(0.95, 0.12);
          fbox(side, p0, p1, q0, q1, 0.04, 0.24, wm, { t: mulTint(wt, hasColumns ? 0.18 : 0.1) });
          const wp0 = Math.max(bayA, p0), wp1 = Math.min(bayC, p1);
          if (wp1 - wp0 > 0.04) fbox(side, wp0, wp1, q0, q1, 0.24, 0.28, wf, { t: shade(0.08) });
          loose = 0;
        }
      }
    };

    // style 0: sleek blue-green reflective glass & thin steel curtain wall (skyscraper)
    if (style.windowStyle === 'curtain') {
      if (beltSet.has(f)) return; // open steel truss belt storey is drawn separately above
      const aFull = (along ? ax : az) - (bayNo === 0 ? fOut - 0.01 : 0);
      const cFull = (along ? bx : bz) + (bayNo === nBays - 1 ? fOut - 0.01 : 0);
      const yTop = y + subH;
      if (isGround) {
        // tall clear lit-lobby glazing with thin steel mullions & cantilevered entrance canopy on z+
        const cols = Math.max(3, Math.round((cFull - aFull) / 2.2));
        const cw = (cFull - aFull) / cols;
        windows.push({ side, u0: aFull, u1: cFull, y0: y + 0.06, y1: yTop - PLATE, f, b, at: fpoint(side, (aFull + cFull) / 2, (y + yTop) / 2, 0.04) });
        fbox(side, aFull, cFull, y + 0.06, yTop - 0.28, 0.01, 0.02, 'lobbyGlass', { t: shade(0.06), glass: 1 });
        fbox(side, aFull, cFull, y, y + 0.1, -0.02, 0.08, 'skySteel');
        fbox(side, aFull, cFull, yTop - 0.3, yTop + 0.02, -0.03, 0.1, 'skySteel');
        for (let k = 0; k <= cols; k++) {
          const u = aFull + k * cw;
          fbox(side, Math.max(aFull, u - 0.045), Math.min(cFull, u + 0.045), y, yTop, -0.03, 0.08, 'skySteel');
        }
        if (side === 'z+' && bayNo === Math.floor(nBays / 2)) {
          // sleek steel-and-glass entrance canopy with warm glowing soffit strip
          fbox(side, aFull - 0.3, cFull + 0.3, yTop - 0.24, yTop - 0.04, -3.2, 0.1, 'skySteel');
          fbox(side, aFull - 0.1, cFull + 0.1, yTop - 0.3, yTop - 0.23, -2.9, -0.15, 'lobbyGlow');
          for (const u of [aFull + 0.6, cFull - 0.6]) add(bar(fpoint(side, u, yTop - 0.04, -2.7).toArray(), fpoint(side, u, yTop + 1.6, -0.04).toArray(), 0.04, 'beltSteel'));
        }
        return;
      }
      // regular curtain-wall real floor: one fast reflective blue-green glass panel + crisp floor spandrel & bright-edged steel rail (44 clear floors!)
      windows.push({ side, u0: aFull, u1: cFull, y0: y + 0.02, y1: yTop - 0.42, f, b, at: fpoint(side, (aFull + cFull) / 2, (y + yTop - 0.42) / 2, 0.02) });
      // subtle per-floor variation so the 44 floors catch the sky differently
      const paneTint = mulTint(0xf5ffff, 0.16);
      fbox(side, aFull, cFull, y + 0.02, yTop - 0.40, 0.005, 0.015, style.glassMat, { t: paneTint, glass: 1 });
      // crisp dark-slate floor spandrel + bright thin steel drip edge at every single real floor
      fbox(side, aFull, cFull, yTop - 0.42, yTop - 0.07, -0.02, 0.12, 'skySpandrel');
      fbox(side, aFull, cFull, yTop - 0.08, yTop + 0.03, -0.06, 0.08, 'beltSteel', { t: 0xd0dce2 });
      // continuous vertical slender steel mullions & corner fins: emit once per storey spanning all sub-floors (3x fewer triangles!)
      if (subIdx === 0) {
        const yEnd = y + subH * nSub;
        const cols = 4, cw = (cFull - aFull) / cols;
        for (let k = 0; k <= cols; k++) {
          const isCorner = (k === 0 && bayNo === 0) || (k === cols && bayNo === nBays - 1);
          const half = isCorner ? 0.14 : 0.042;
          const u = aFull + k * cw;
          fbox(side, Math.max(aFull, u - half), Math.min(cFull, u + half), y, yEnd, isCorner ? -0.1 : -0.045, 0.08, isCorner ? 'beltSteel' : 'skySteel');
        }
      }
      return;
    }

    // style 1: sleek continuous curtain-wall glass bands (office tower / skyscraper)
    if (style.windowStyle === 'band') {
      const aFull = (along ? ax : az) - (start ? OUT - 0.04 : 0);
      const cFull = (along ? bx : bz) + (stop ? OUT - 0.04 : 0);
      const cols = Math.max(3, Math.round((cFull - aFull) / 1.45));
      if (isGround && side === 'z+') {
        // tall glazed lobby entrance
        window_(side, aFull, cFull, y + 0.04, y + subH - PLATE, cols, { sill: false, transom: true, d0: 0.02, d1: 0.1 });
        if (bayNo === Math.floor((along ? NX : NZ) / 2)) {
          fbox(side, a + 0.1, c - 0.1, y + subH - PLATE - 0.04, y + subH - PLATE + 0.12, -1.7, 0.1, style.frameMat);
          for (const u of [a + 0.4, c - 0.4]) add(bar(fpoint(side, u, y + subH - PLATE + 0.08, -1.5).toArray(), fpoint(side, u, y + subH - PLATE + 0.85, -0.05).toArray(), 0.025, 'alu'));
        }
      } else {
        // continuous wrap-around horizontal glass ribbon flush outside the structural columns, between light metal/stone spandrel bands
        window_(side, aFull, cFull, y + 0.02, head, cols, { sill: false, transom: false, d0: -0.02, d1: 0.06 });
        // thin dark architectural shadow reveal along top & bottom of each spandrel panel
        fbox(side, aFull, cFull, head, head + 0.05, -0.04, 0.05, 'alu');
        fbox(side, aFull, cFull, y - 0.03, y + 0.02, -0.04, 0.05, 'alu');
      }
      return;
    }

    // style 2: domestic punched small windows + balcony doors (brick apartment block)
    if (style.windowStyle === 'punched') {
      const hasBal = !isGround && !!o.balcony && o.balcony.side === side;
      if (isGround && side === 'z+' && bayNo === Math.floor(NX / 2)) {
        // brick residential entrance
        both(a, midU - 1.1, y, head); both(midU + 1.1, c, y, head);
        both(midU - 1.1, midU + 1.1, y + 2.2, head);
        fbox(side, midU - 1.25, midU + 1.25, y + 2.2, y + 2.42, -0.9, 0.24, style.frameMat);
        fbox(side, midU - 0.95, midU + 0.95, y, y + 2.2, 0.16, 0.24, 'wood', { t: 0x6b4730 });
        both(midU - 1.1, midU - 0.95, y, y + 2.2);
        both(midU + 0.95, midU + 1.1, y, y + 2.2);
        return;
      }
      const sill = y + 0.92, lintel = y + subH - PLATE - 0.26;
      const wW = Math.min(1.18, (bayC - bayA) * 0.24);
      const uA = bayA + (bayC - bayA) * 0.26 - wW / 2, uB = bayA + (bayC - bayA) * 0.74 - wW / 2;
      const doorLo = hasBal ? y + 0.04 : sill;
      // masonry around the two small domestic openings (tight against floor band & corners)
      both(a, c, lintel + 0.12, head);
      both(a, uA, y, lintel + 0.12);
      both(uA + wW, uB, y, lintel + 0.12);
      both(uB + wW, c, y, lintel + 0.12);
      if (hasBal) fbox(side, uA - 0.04, uA + wW + 0.04, y - 0.02, y + 0.05, 0.02, 0.28, style.frameMat, { t: shade(0.08) });
      else both(uA, uA + wW, y, sill - 0.09);
      both(uB, uB + wW, y, sill - 0.09);
      for (const [u, lo] of [[uA, doorLo], [uB, sill]]) {
        fbox(side, u - 0.1, u + wW + 0.1, lintel, lintel + 0.12, -0.02, 0.26, style.frameMat, { t: shade(0.08) });
        window_(side, u, u + wW, lo, lintel, 2, { sill: lo > y + 0.2, transom: true });
      }
      return;
    }

    // style 3: industrial frame & brick apron (Harbour House default)
    if (sk.material === 'glass') {
      if (bayNo === Math.floor((along ? NX : NZ) / 2)) {
        both(a, a + 0.8, y, head); both(c - 0.8, c, y, head);
        window_(side, a + 0.8, midU, y + 0.04, head - 0.04, 2); window_(side, midU, c - 0.8, y + 0.04, head - 0.04, 2);
        fbox(side, a + 0.2, c - 0.2, head - 0.02, head + 0.1, -1.4, 0.1, style.frameMat);
        if (style.sign) fbox(side, midU - 1.7, midU + 1.7, head + 0.11, head + 0.53, -0.14, -0.08, style.sign, { fit: 1 });
        for (const u of [a + 0.4, c - 0.4]) add(bar(fpoint(side, u, head + 0.05, -1.25).toArray(), fpoint(side, u, head + 0.75, -0.05).toArray(), 0.022, 'steel'));
      } else { both(a, c, y, y + 0.45); window_(side, a, c, y + 0.54, head, 4); }
    } else if (!along) {
      const sill = y + 1.05, lintel = y + 2.4;
      both(a, c, y, sill - 0.09); both(a, c, lintel + 0.14, head);
      const w1 = a + 0.6, w2 = c - 0.6, ww = 1.05;
      both(a, w1, sill - 0.09, lintel + 0.14); both(w1 + ww, w2 - ww, sill - 0.09, lintel + 0.14); both(w2, c, sill - 0.09, lintel + 0.14);
      for (const u of [w1, w2 - ww]) { fbox(side, u - 0.1, u + ww + 0.1, lintel, lintel + 0.14, -0.03, 0.26, style.frameMat); window_(side, u, u + ww, sill, lintel, 2); }
    } else {
      const sill = y + (f ? 0.98 : 1.3);
      both(a, c, y, sill - 0.09);
      window_(side, a, c, sill, head, f ? 4 : 3);
    }
  }

  /** a patch of old plaster on a wall across x, with a torn outline */
  function ragged(x, y0, y1, z0, z1, fromTop) {
    const pts = [];
    const jag = () => r(0.09, -0.09);
    const n = 7;
    for (let k = 0; k <= n; k++) pts.push([z0 + ((z1 - z0) * k) / n + jag(), (fromTop ? y0 : y1) + jag() * 2.2]);
    for (let k = 1; k <= n; k++) pts.push([z1 + jag(), (fromTop ? y0 + ((y1 - y0) * k) / n : y1 - ((y1 - y0) * k) / n)]);
    pts.push([z0, fromTop ? y1 : y0]);
    const shape = new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y)));
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.025, bevelEnabled: false });
    geo.applyMatrix4(new THREE.Matrix4().set(0, 0, 1, x - 0.0125, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1));
    const flat = geo.index ? geo.toNonIndexed() : geo;
    const index = flat.attributes.position.count;
    for (const name of ['position', 'uv']) {
      const a = flat.attributes[name];
      for (let i = 0; i < index; i += 3) for (let k = 0; k < a.itemSize; k++) { const t = a.array[(i + 1) * a.itemSize + k]; a.array[(i + 1) * a.itemSize + k] = a.array[(i + 2) * a.itemSize + k]; a.array[(i + 2) * a.itemSize + k] = t; }
    }
    flat.computeVertexNormals();
    add(raw(flat, style.interior.wallFinish, { t: shade(0.15) }));
  }

  /** a brick end wall laid in blocks of a few courses: whole while it stands, then it crumbles from its edges inwards */
  const wr = seeded(88);
  function brokenWall(xa, xb, y, head, zLo, zHi, wzLo, wzHi, inner, st, zm, ym) {
    const t = mulTint(style.wallTint, 0.1), ft = shade(0.08), rows = 6, h = (head - y) / rows;
    for (let k = 0; k < rows; k++) {
      const n = Math.max(2, Math.round((zHi - zLo) / 0.85)), w = (zHi - zLo) / n;
      for (let i = k % 2 ? -1 : 0; i < n; i++) {
        const a = Math.max(zLo, zLo + (i + (k % 2 ? 0.5 : 0)) * w), c = Math.min(zHi, zLo + (i + (k % 2 ? 1.5 : 1)) * w);
        if (c - a < 0.02) continue;
        // 0 at the edge of the wall, 1 in its middle; round the window it holds a little longer than the window
        const edge = Math.min(1, Math.min(a - zLo, zHi - c, (k + 0.5) * h * 0.8, (rows - k - 0.5) * h * 0.8) / 1.1);
        const near = Math.abs((a + c) / 2 - zm) < 0.9 && Math.abs(y + (k + 0.5) * h - ym) < 0.9;
        const skinAt = Math.min(0.97, Math.max(near ? 0.36 : 0.1, 0.12 + edge * 0.5 + wr(0.36)));
        add(box(xa, y + k * h, a, xb, y + (k + 1) * h, c, 'brick', { t, st, skin: skinAt, seam: 1 }));
        const fa = Math.max(wzLo, a), fc = Math.min(wzHi, c), fx = inner > 0 ? xb : xa;
        if (fc - fa > 0.04) add(box(fx, y + k * h, fa, fx + inner * 0.02, y + (k + 1) * h, fc, style.interior.wallFinish, { t: ft, skin: skinAt, seam: 1 }));
      }
    }
  }

  // ---------------- structural walls and partitions (handles both x-running and z-running, outer & interior walls)
  for (const m of building.members.filter((o) => o.kind === 'wall' || o.kind === 'partition')) {
    const o = use(m.id); f = m.storey;
    const y = levels[f], y1 = levels[f + 1], [x, , z] = o.pos;
    const alongX = o.size[0] > o.size[2];
    const len = alongX ? o.size[0] : o.size[2], th = alongX ? o.size[2] : o.size[0];
    const outerX0 = !alongX && Math.abs(x - x0) < 0.25, outerX1 = !alongX && Math.abs(x - x1) < 0.25;
    const outerZ0 = alongX && Math.abs(z - z0) < 0.25, outerZ1 = alongX && Math.abs(z - z1) < 0.25;
    const isOuter = outerX0 || outerX1 || outerZ0 || outerZ1;
    const head = isOuter && !hasColumns
      ? y1 - style.bandHeight + 0.03
      : !hasColumns ? y1 - SLAB : y1 - PLATE - 0.03;
    const wallSt = style.sameWalls ? 'wall' : 'core';

    if (m.kind === 'wall') {
      if (isOuter && style.windowStyle === 'industrial' && outerX0) {
        add(box(x0 - 0.24, y, z - len / 2 - 0.12, x0 + 0.1, head, z + len / 2 + 0.12, 'brick', { t: shade(0.1), st: 'core' }));
        add(box(x0 + 0.1, y, z - len / 2, x0 + 0.14, head, z + len / 2, style.interior.wallFinish));
        add(box(x0 - 0.27, y + 0.9, z - 0.8, x0 - 0.24, y + 2.3, z + 0.8, 'render', { t: 0xd6cbb4 }));
        add(box(x0 - 0.32, y + 0.8, z - 0.9, x0 - 0.2, y + 0.9, z + 0.9, style.frameMat));
      } else if (alongX) {
        add(box(x - len / 2, y, z - th / 2, x + len / 2, head, z + th / 2, 'brick', { t: mulTint(style.wallTint, 0.1), st: wallSt }));
        if (!outerZ0) add(box(x - len / 2 + 0.02, y, z - th / 2 - 0.02, x + len / 2 - 0.02, head, z - th / 2, style.interior.wallFinish, { t: shade(0.08) }));
        if (!outerZ1) add(box(x - len / 2 + 0.02, y, z + th / 2, x + len / 2 - 0.02, head, z + th / 2 + 0.02, style.interior.wallFinish, { t: shade(0.08) }));
      } else {
        // flush outer face at x0 - 0.24 / x1 + 0.24 so corners meet the z+/z- brick facade cleanly with zero gap
        const ox = outerX0 ? -(0.24 - th / 2) : outerX1 ? (0.24 - th / 2) : 0;
        const zLo = isOuter ? Math.max(z0 - 0.08, z - len / 2 - 0.12) : z - len / 2 - 0.04;
        const zHi = isOuter ? Math.min(z1 + 0.08, z + len / 2 + 0.12) : z + len / 2 + 0.04;
        const wzLo = Math.max(z0 + 0.02, zLo + 0.04), wzHi = Math.min(z1 - 0.02, zHi - 0.04);
        const loose1 = isOuter && (style.windowStyle === 'punched' || style.old);
        if (loose1) {
          brokenWall(x + ox - th / 2, x + ox + th / 2, y, head, zLo, zHi, wzLo, wzHi, outerX0 ? 1 : -1, wallSt, z, y + 1.55);
        } else add(box(x + ox - th / 2, y, zLo, x + ox + th / 2, head, zHi, 'brick', { t: mulTint(style.wallTint, 0.1), st: wallSt }));
        if (loose1) { /* its finish is on the pieces */ } else if (!outerX0) add(box(x + ox - th / 2 - 0.02, y, wzLo, x + ox - th / 2, head, wzHi, style.interior.wallFinish, { t: shade(0.08) }));
        if (style.old && isOuter) { skin = 0.3; oldFace.end(outerX0 ? 'x-' : 'x+', y, y1 - y, f, z1, false); skin = 0; }
        if (!outerX1 && !loose1) add(box(x + ox + th / 2, y, wzLo, x + ox + th / 2 + 0.02, head, wzHi, style.interior.wallFinish, { t: shade(0.08) }));
        // small gable window on outer brick walls for residential style (proud of outer brick face with recessed dark glass)
        if (isOuter && style.windowStyle === 'punched' && len > 2.5) {
          const faceX = x + ox + (outerX0 ? -th / 2 : th / 2), dir = outerX0 ? -1 : 1;
          loose = 0.3; skin = 0.3; // it falls out before the bricks round it
          add(box(faceX, y + 1.02, z - 0.48, faceX + dir * 0.02, y + 2.11, z + 0.48, 'dark'));
          add(box(faceX + dir * 0.02, y + 1.03, z - 0.46, faceX + dir * 0.035, y + 2.10, z + 0.46, style.glassMat, { glass: 1 }));
          for (const [ya, yb, za, zb] of [[0.98, 1.04, -0.54, 0.54], [2.09, 2.15, -0.54, 0.54], [0.98, 2.15, -0.54, -0.46], [0.98, 2.15, 0.46, 0.54], [0.98, 2.15, -0.025, 0.025], [1.74, 1.79, -0.46, 0.46]]) {
            add(box(faceX, y + ya, z + za, faceX + dir * 0.055, y + yb, z + zb, style.mullionMat));
          }
          add(box(faceX - dir * 0.02, y + 0.89, z - 0.64, faceX + dir * 0.1, y + 0.98, z + 0.64, style.frameMat));
          add(box(faceX - dir * 0.02, y + 2.15, z - 0.64, faceX + dir * 0.07, y + 2.27, z + 0.64, style.frameMat));
          loose = skin = 0;
        }
      }
    } else if (style.sameWalls) {
      // thin dividing walls inside Brick House: visually match carrying walls (brick core + wallpaper faces, no giveaway doorway)
      if (alongX) {
        add(box(x - len / 2 - 0.04, y, z - th / 2, x + len / 2 + 0.04, head, z + th / 2, 'brick', { t: mulTint(style.wallTint, 0.1) }));
        add(box(x - len / 2, y, z - th / 2 - 0.02, x + len / 2, head, z - th / 2, style.interior.wallFinish, { t: shade(0.08) }));
        add(box(x - len / 2, y, z + th / 2, x + len / 2, head, z + th / 2 + 0.02, style.interior.wallFinish, { t: shade(0.08) }));
      } else {
        add(box(x - th / 2, y, z - len / 2 - 0.04, x + th / 2, head, z + len / 2 + 0.04, 'brick', { t: mulTint(style.wallTint, 0.1) }));
        add(box(x - th / 2 - 0.02, y, z - len / 2, x - th / 2, head, z + len / 2, style.interior.wallFinish, { t: shade(0.08) }));
        add(box(x + th / 2, y, z - len / 2, x + th / 2 + 0.02, head, z + len / 2, style.interior.wallFinish, { t: shade(0.08) }));
      }
    } else {
      // partition with doorway
      if (alongX) {
        add(box(x - len / 2, y, z - 0.07, x - 0.55, head, z + 0.07, style.interior.wallFinish, { t: shade(0.1) }));
        add(box(x + 0.55, y, z - 0.07, x + len / 2, head, z + 0.07, style.interior.wallFinish, { t: shade(0.1) }));
        add(box(x - 0.55, y + 2.12, z - 0.07, x + 0.55, head, z + 0.07, style.interior.wallFinish, { t: shade(0.1) }));
        add(box(x - 0.6, y + 2.08, z - 0.09, x + 0.6, y + 2.14, z + 0.09, 'wood'));
      } else {
        const pm = style.interior.mode === 'strip' ? 'brick' : style.interior.wallFinish;
        const pt = style.interior.mode === 'strip' ? 0xd8b0a0 : shade(0.1);
        add(box(x - 0.07, y, z - len / 2, x + 0.07, head, z - 0.55, pm, { t: pt }));
        add(box(x - 0.07, y, z + 0.55, x + 0.07, head, z + len / 2, pm, { t: pt }));
        add(box(x - 0.07, y + 2.15, z - 0.55, x + 0.07, head, z + 0.55, pm, { t: pt }));
        add(box(x - 0.09, y + 2.1, z - 0.62, x + 0.09, y + 2.17, z + 0.62, 'wood'));
        if (style.interior.mode === 'strip') {
          for (const dx of [-0.085, 0.085]) {
            ragged(x + dx, y, y + r(2.4, 1.2), z - len / 2, z - r(1.2, 0.7), false);
            ragged(x + dx, y + r(1.5, 0.3), head, z + 0.58, z + r(1.8, 1.1), true);
          }
        }
      }
    }
  }

  // ---------------- core walls, stairs, lift
  const stairs = new Map();
  if (hasCore) {
    for (const m of building.members.filter((o) => o.kind === 'core')) {
      const o = use(m.id); f = m.storey;
      const y = levels[f], y1 = levels[f + 1], [cx, , cz] = o.pos, front = cz > (coreZ[0] + coreZ[1]) / 2;
      o.parts.forEach((p, k) => {
        const px = cx + p.pos[0], pz = cz + p.pos[2], [sx, , sz] = p.size;
        if (k === 0 && front && coreW >= 5.5) {
          const za = pz - sz / 2, zb = pz + sz / 2;
          for (const [a, c] of [[0, 0.7], [1.8, 3.3], [4.8, coreW]].map((v) => v.map((xx) => coreAt + xx))) add(box(a, y, za, c, y1, zb, 'column', { t: shade(0.08), st: 'core' }));
          add(box(coreAt + 0.7, y + 2.15, za, coreAt + 1.8, y1, zb, 'column', { st: 'core' }));
          add(box(coreAt + 3.3, y + 2.2, za, coreAt + 4.8, y1, zb, 'column', { st: 'core' }));
          skin = 0.28;
          add(box(coreAt + 3.36, y, zb - 0.12, coreAt + 4.03, y + 2.18, zb - 0.08, 'galv', { t: 0x9a9c99 }));
          add(box(coreAt + 4.07, y, zb - 0.12, coreAt + 4.74, y + 2.18, zb - 0.08, 'galv', { t: 0x9a9c99 }));
          add(box(coreAt + 0.72, y, zb, coreAt + 0.77, y + 2.1, zb + 0.9, 'wood', { t: 0x8d6a50, d: 1 }));
          skin = 0;
        } else add(box(px - sx / 2, y, pz - sz / 2, px + sx / 2, y1, pz + sz / 2, 'column', { t: shade(0.08), st: 'core' }));
      });
      // if the core sits on the outer z- edge (Brick House), seal its exterior face flush with the brick facade
      if (!front && !hasColumns && Math.abs(coreZ[0] - z0) < 0.25) {
        const bh = style.bandHeight;
        add(box(coreX[0], y, z0 - 0.24, coreX[1], y1 - bh + 0.03, z0, style.wallMat, { t: mulTint(style.wallTint, 0.1) }));
        add(box(coreX[0], y1 - bh + 0.02, z0 - 0.34, coreX[1], y1 + 0.02, z0 - 0.17, style.frameMat, { t: mulTint(style.wallTint, 0.07), st: 'slab' }));
        // small stairwell landing window on the back face
        const cxm = (coreX[0] + coreX[1]) / 2;
        add(box(cxm - 0.55, y + 1.0, z0 - 0.26, cxm + 0.55, y + 2.25, z0 - 0.24, 'dark'));
        add(box(cxm - 0.52, y + 1.03, z0 - 0.275, cxm + 0.52, y + 2.22, z0 - 0.26, style.glassMat, { glass: 1 }));
        for (const [xa, xb, ya, yb] of [[-0.58, 0.58, 0.98, 1.04], [-0.58, 0.58, 2.21, 2.27], [-0.58, -0.52, 0.98, 2.27], [0.52, 0.58, 0.98, 2.27], [-0.025, 0.025, 0.98, 2.27]]) {
          add(box(cxm + xa, y + ya, z0 - 0.295, cxm + xb, y + yb, z0 - 0.24, style.mullionMat));
        }
        add(box(cxm - 0.66, y + 0.9, z0 - 0.34, cxm + 0.66, y + 0.98, z0 - 0.22, style.frameMat));
        add(box(cxm - 0.66, y + 2.27, z0 - 0.31, cxm + 0.66, y + 2.38, z0 - 0.22, style.frameMat));
      }
      if (style.interior.labels) {
        labels.push({ id, f, b, name: front ? 'K2' : 'K1', w: 0.6, pos: [cx - coreW * 0.38, y + 1.6, cz + (front ? 1 : -1) * (o.size[2] / 2 + 0.006)], ry: front ? 0 : Math.PI });
      }
      if (!front) stairs.set(f, b);
    }
    for (const m of building.members.filter((o) => o.kind === 'stair')) {
      f = m.storey; id = m.id; b = stairs.get(f) ?? -1;
      if (f >= F - 1) continue;
      const y = levels[f], sH = levels[f + 1] - y, nSub = Math.max(1, Math.round(sH / H)), subH = sH / nSub;
      const n = 9, run = Math.min(0.26, (mid - coreZ[0] - 0.8) / n);
      for (let sub = 0; sub < nSub; sub++) {
        const sy = y + sub * subH, rise = subH / 2 / n, zf = mid;
        for (let k = 0; k < n; k++) {
          add(box(coreAt + 0.45, sy + k * rise, zf - (k + 1) * run, coreAt + 1.65, sy + (k + 1) * rise, zf - k * run, 'screed'));
          add(box(coreAt + 1.8, sy + subH / 2 + k * rise, zf - n * run + k * run, coreAt + 3, sy + subH / 2 + (k + 1) * rise, zf - n * run + (k + 1) * run, 'screed'));
        }
        add(box(coreAt + 0.4, sy + subH / 2 - 0.18, coreZ[0] + 0.3, coreAt + 3.1, sy + subH / 2, zf - n * run, 'screed'));
        for (const x of [coreAt + 1.68, coreAt + 1.77]) add(bar([x, sy + 0.95, zf], [x, sy + subH / 2 + 0.95, zf - n * run], 0.025, style.mullionMat));
      }
    }
    for (f = 0; f < F; f++) { id = null; b = stairs.get(f) ?? -1; add(box(coreAt + 3.15, levels[f], coreZ[0] + 0.3, coreAt + 3.3, levels[f + 1], mid, 'column', { t: 0xcccccc })); }
  }

  interior();
  roof();

  // ---------------- inside: controlled by style.interior
  function interior() {
    const desk = (x, y, z, ry, tipped) => {
      const t = shade(0.25), c = Math.cos(ry), s = Math.sin(ry);
      const at = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c];
      const put = (lx, ly, lz, sx, sy, sz, m) => { const [px, pz] = at(lx, lz); add({ k: 'box', c: [px, y + ly, pz], s: [sx, sy, sz], ry, m, t }); };
      if (tipped) { put(0, 0.4, 0, 1.4, 0.8, 0.05, 'wood'); put(-0.65, 0.4, 0.38, 0.05, 0.05, 0.7, 'steel'); put(0.65, 0.4, 0.38, 0.05, 0.05, 0.7, 'steel'); return; }
      put(0, 0.75, 0, 1.4, 0.045, 0.72, 'wood');
      for (const lx of [-0.65, 0.65]) for (const lz of [-0.31, 0.31]) put(lx, 0.37, lz, 0.045, 0.73, 0.045, 'steel');
      put(0.42, 0.48, 0, 0.42, 0.46, 0.64, 'wood');
      put(0.42, 0.55, 0.33, 0.2, 0.025, 0.025, 'galv');
    };
    const cabinet = (x, y, z, ry) => {
      add({ k: 'box', c: [x, y + 0.65, z], s: [0.46, 1.3, 0.62], ry, m: 'paintflat', t: 0x55604f });
      const c = Math.cos(ry), s = Math.sin(ry);
      for (let k = 0; k < 4; k++) {
        add({ k: 'box', c: [x + s * 0.315, y + 0.17 + k * 0.32, z + c * 0.315], s: [0.42, 0.29, 0.012], ry, m: 'paintflat', t: 0x6f7a69 });
        add({ k: 'box', c: [x + s * 0.33, y + 0.25 + k * 0.32, z + c * 0.33], s: [0.14, 0.025, 0.02], ry, m: 'galv', d: 1 });
      }
    };
    const chair = (x, y, z, ry, tipped) => {
      const m = 'cloth', t = r() < 0.5 ? 0x4d5a63 : 0x6b4a3a, c = Math.cos(ry), s = Math.sin(ry);
      if (tipped) { add({ k: 'box', c: [x, y + 0.24, z], s: [0.45, 0.45, 0.07], ry, rz: 0.2, m, t }); add({ k: 'box', c: [x + s * 0.25, y + 0.05, z + c * 0.25], s: [0.45, 0.07, 0.45], ry, m, t }); return; }
      add({ k: 'box', c: [x, y + 0.46, z], s: [0.45, 0.07, 0.45], ry, m, t });
      add({ k: 'box', c: [x - s * 0.21, y + 0.76, z - c * 0.21], s: [0.42, 0.34, 0.05], ry, m, t });
      add(bar([x, y + 0.05, z], [x, y + 0.45, z], 0.03, 'galv'));
      add(box(x - 0.24, y + 0.02, z - 0.025, x + 0.24, y + 0.06, z + 0.025, 'dark')); add(box(x - 0.025, y + 0.02, z - 0.24, x + 0.025, y + 0.06, z + 0.24, 'dark'));
    };
    const rubble = (x, y, z, rad, n, m) => {
      for (let k = 0; k < n; k++) {
        const a = r(7), d = Math.sqrt(r()) * rad, s = r(0.24, 0.04) * (1.3 - (d / rad) * 0.7);
        add({ k: 'box', c: [x + Math.cos(a) * d, y + s * 0.3 + (1 - d / rad) * r(0.16), z + Math.sin(a) * d], s: [s * r(2, 0.8), s * r(0.8, 0.4), s], ry: r(7), rx: r(0.6, -0.6), rz: r(0.6, -0.6), m, t: shade(0.3), d: k % 2 });
      }
    };

    const mode = style.interior.mode;
    const denseFloors = F <= 8;
    for (f = 0; f < F; f++) {
      const y = levels[f], y1 = levels[f + 1], yt = y1 - PLATE, fy = f ? 0.04 : 0.06;
      for (let i = 0; i < NX; i++) {
        for (let j = 0; j < NZ; j++) {
          if (inCore(i, j) || noRoom(i, j, f)) continue;
          id = f ? slabId(i, j, f - 1) : null; b = f ? bodyOf.get(id) : -1;
          const cx = (xs[i] + xs[i + 1]) / 2, cz = (zs[j] + zs[j + 1]) / 2;
          const isTiled = style.interior.tileMat && ((i + j) % 2 === 1);
          const fMat = f ? (isTiled ? style.interior.tileMat : style.interior.floorMat) : (mode === 'office' ? 'officeFloor' : 'screed');
          add(box(xs[i], y, zs[j], xs[i + 1], y + fy, zs[j + 1], fMat, { t: shade(0.08), skip: [3] }));

          if (!f) { id = slabId(i, j, 0); b = bodyOf.get(id) ?? -1; }
          skin = f ? 0.25 : 0.15;

          if (mode === 'strip') {
            const px = cx + r(1.6, -1.6), pz = cz + r(1.0, -1.0), roll = r();
            if (roll < 0.5) { const ry = r(7), tip = r() < 0.2; desk(px, y + fy, pz, ry, tip); if (r() < 0.6) chair(px + Math.sin(ry) * 0.9, y + fy, pz + Math.cos(ry) * 0.9, ry + 3.14 + r(1, -0.5), r() < 0.25); }
            else if (roll < 0.62) cabinet(px, y + fy, pz, r(7));
            else if (roll < 0.72) chair(px, y + fy, pz, r(7), true);
            if (r() < 0.5) rubble(cx + r(2, -2), y + fy, cz + r(1.4, -1.4), r(0.9, 0.4), denseFloors ? 16 : 6, r() < 0.6 ? 'brick' : 'screed');
            const sheets = r() < 0.55 ? (denseFloors ? 15 : 5) : 3, ax = cx + r(1.5, -1.5), az = cz + r(1, -1);
            for (let k = 0; k < sheets; k++) add({ k: 'box', c: [ax + r(1.3, -1.3), y + fy + 0.004 + k * 0.0004, az + r(1.1, -1.1)], s: [0.21, 0.003, 0.3], ry: r(7), m: 'cloth', t: r() < 0.8 ? 0xe9e4d4 : 0xc9b98e, d: k % 3 ? 1 : 0 });
            if (r() < 0.3 && i > 0) {
              const x = xs[i] + 0.02, a = zs[j] + 0.3, c = zs[j + 1] - 0.3, wall = r(2.6, 0.8);
              for (let z = a; z <= c; z += 0.6) add(box(x - 0.035, y, z, x + 0.035, yt, z + 0.05, 'wood', { t: shade(0.2) }));
              add(box(x - 0.035, y + 1.25, a, x + 0.035, y + 1.3, c, 'wood'));
              if (r() < 0.7) add(box(x - 0.05, y, a, x + 0.05, y + r(1.3, 0.5), a + wall, 'partition', { t: shade(0.12) }));
            }
            if (f && (j === 0 || j === NZ - 1)) {
              id = slabId(i, j, f - 1); b = bodyOf.get(id);
              const z = j ? z1 - 0.12 : z0 + 0.12, a = xs[i] + 1.6 + r(0.8);
              for (let k = 0; k < 14; k++) add(box(a + k * 0.11, y + 0.2, z - 0.06, a + k * 0.11 + 0.08, y + 0.8, z + 0.06, 'enamel', { d: k % 3 ? 1 : 0 }));
              add(bar([a - 0.3, y + 0.25, z], [a, y + 0.25, z], 0.02, 'rust'));
              add(bar([a - 0.3, y, z], [a - 0.3, y + 0.25, z], 0.02, 'rust'));
            }
          } else if (mode === 'flat') {
            const belowSlab = f ? building.bodies[bodyOf.get(slabId(i, j, f - 1))] : null;
            if (belowSlab?.heavy) {
              // heavy upper-floor laundry and indoor water tank rooms (body.heavy)
              add(box(xs[i], y + 0.005, zs[j], xs[i + 1], y + fy + 0.005, zs[j + 1], style.interior.tileMat ?? 'screed', { t: shade(0.08), skip: [3] }));
              if (j === NZ - 1) {
                // communal laundry: row of heavy industrial washers/dryers + exhaust duct + sorting table
                const wz = zs[j] + 0.52;
                for (let wk = 0; wk < 4; wk++) {
                  const wx = xs[i] + 0.72 + wk * 1.05;
                  add(box(wx - 0.42, y + fy, wz - 0.4, wx + 0.42, y + 1.15, wz + 0.4, 'enamel', { t: 0xd8dce0 }));
                  add(box(wx - 0.44, y + 1.05, wz - 0.41, wx + 0.44, y + 1.16, wz + 0.42, 'galv'));
                  add(bar([wx, y + 0.62, wz + 0.4], [wx, y + 0.62, wz + 0.46], 0.26, 'dark'));
                  add(bar([wx, y + 0.62, wz + 0.42], [wx, y + 0.62, wz + 0.47], 0.21, 'glass'));
                }
                add(bar([xs[i] + 0.4, y + 2.3, wz - 0.15], [xs[i + 1] - 0.4, y + 2.3, wz - 0.15], 0.14, 'galv'));
                add(box(cx - 1.1, y + fy + 0.75, cz + 0.7, cx + 1.1, y + fy + 0.82, cz + 1.4, 'wood', { t: 0x9c7b5a }));
                for (const lx of [cx - 1.0, cx + 1.0]) for (const lz of [cz + 0.76, cz + 1.34]) add(box(lx - 0.04, y + fy, lz - 0.04, lx + 0.04, y + fy + 0.75, lz + 0.04, 'steel'));
              } else {
                // indoor water storage tanks & boiler manifold on heavy steel cradles
                for (const dz of [-0.95, 0.95]) {
                  for (const dx of [-1.2, 0, 1.2]) add(box(cx + dx - 0.08, y + fy, cz + dz - 0.55, cx + dx + 0.08, y + 0.55, cz + dz + 0.55, 'steel'));
                  add(bar([cx - 1.55, y + 1.18, cz + dz], [cx + 1.55, y + 1.18, cz + dz], 0.62, 'galv', { t: 0x9ba2a6 }));
                  for (const dx of [-1.0, 1.0]) add(bar([cx + dx - 0.04, y + 1.18, cz + dz], [cx + dx + 0.04, y + 1.18, cz + dz], 0.64, 'rust'));
                }
                add(bar([cx + 1.75, y + fy, cz - 1.1], [cx + 1.75, y + 2.4, cz - 1.1], 0.09, 'rust'));
                add(bar([cx + 1.75, y + 1.9, cz - 1.1], [cx + 1.75, y + 1.9, cz + 1.1], 0.08, 'galv'));
              }
            } else if (isTiled) {
              const kz = j === 0 ? zs[j] + 0.4 : zs[j + 1] - 0.4;
              add(box(cx - 1.3, y + fy, kz - 0.32, cx + 1.3, y + 0.88, kz + 0.32, 'enamel', { t: 0xddd9ce }));
              add(box(cx - 1.32, y + 0.88, kz - 0.34, cx + 1.32, y + 0.93, kz + 0.34, 'wood', { t: 0x8f7458 }));
            } else if (r() < 0.55) {
              const px = cx + r(1.1, -1.1), pz = cz + r(0.7, -0.7), ry = r(7);
              desk(px, y + fy, pz, ry, r() < 0.15);
              if (r() < 0.6) chair(px + Math.sin(ry) * 0.85, y + fy, pz + Math.cos(ry) * 0.85, ry + 3.14, false);
            }
            if (f && (j === 0 || j === NZ - 1) && !belowSlab?.heavy) {
              const z = j ? z1 - 0.14 : z0 + 0.14;
              add(box(cx - 0.6, y + 0.2, z - 0.06, cx + 0.6, y + 0.78, z + 0.06, 'enamel'));
            }
          } else if (mode === 'office') {
            // sleek commercial office tower: open-plan workstations, filing cabinets, chairs & ceiling light strips (detach as furniture debris)
            if (r() < 0.78) {
              const px = cx + r(0.7, -0.7), pz = cz + r(0.5, -0.5);
              add(box(px - 0.85, y + fy + 0.72, pz - 0.42, px + 0.85, y + fy + 0.76, pz + 0.42, 'wood', { t: 0xcfb89a }));
              add(box(px - 0.8, y + fy, pz - 0.38, px - 0.75, y + fy + 0.72, pz + 0.38, 'alu'));
              add(box(px + 0.75, y + fy, pz - 0.38, px + 0.8, y + fy + 0.72, pz + 0.38, 'alu'));
              add(box(px - 0.28, y + fy + 0.76, pz - 0.28, px + 0.28, y + fy + 1.12, pz - 0.24, 'dark'));
              chair(px, y + fy, pz + 0.65, Math.PI + r(0.4, -0.2), false);
              if (r() < 0.45) cabinet(px + 1.1, y + fy, pz - 0.3, r(3.14));
            }
            id = slabId(i, j, f); b = bodyOf.get(id) ?? -1;
            add(box(cx - 0.9, yt - 0.06, cz - 0.14, cx + 0.9, yt - 0.01, cz + 0.14, 'enamel', { t: 0xebeee8 }));
          } else if (mode === 'skyscraper') {
            if (f === 0) {
              // grand warmly lit lobby visible from street: warm cream stone floor, full-bay luminous ceiling coffers & glowing core surround
              add(box(xs[i] + 0.05, y + fy, zs[j] + 0.05, xs[i + 1] - 0.05, y + fy + 0.03, zs[j + 1] - 0.05, 'paving', { t: 0xf0e7d6, skip: [3] }));
              id = slabId(i, j, 0); b = bodyOf.get(id) ?? -1;
              add(box(xs[i] + 0.6, yt - 0.12, zs[j] + 0.6, xs[i + 1] - 0.6, yt - 0.01, zs[j + 1] - 0.6, 'lobbyGlow', { skin: 0 }));
              // warm illuminated feature wall panels wrapping the core on all sides so the lobby glows warmly from every angle
              if (hasCore && i === coreI && j === NZ - 1) {
                add(box(cx - 2.5, y + fy, cz - 1.4, cx + 2.5, y + fy + 1.15, cz - 0.55, 'wood', { t: 0x8a6445 }));
                add(box(cx - 2.58, y + fy + 1.15, cz - 1.48, cx + 2.58, y + fy + 1.23, cz - 0.48, 'paving', { t: 0xf4efe4 }));
                add(box(coreX[0] + 0.2, y + 0.25, coreZ[1] + 0.04, coreX[1] - 0.2, yt - 0.2, coreZ[1] + 0.14, 'lobbyGlow', { skin: 0 }));
                add(box(coreX[0] + 0.2, y + 0.25, coreZ[0] - 0.14, coreX[1] - 0.2, yt - 0.2, coreZ[0] - 0.04, 'lobbyGlow', { skin: 0 }));
                add(box(coreX[0] - 0.14, y + 0.25, coreZ[0] + 0.2, coreX[0] - 0.04, yt - 0.2, coreZ[1] - 0.2, 'lobbyGlow', { skin: 0 }));
                add(box(coreX[1] + 0.04, y + 0.25, coreZ[0] + 0.2, coreX[1] + 0.14, yt - 0.2, coreZ[1] - 0.2, 'lobbyGlow', { skin: 0 }));
              }
            } else if (!beltSet.has(f)) {
              // keep 44-floor triangle count lean: full desks on single cuttable floors, lightweight glowing ceiling strips on grouped floors
              const singleFloor = (y1 - y) < H * 1.5;
              if (singleFloor && r() < 0.72) {
                const px = cx + r(0.9, -0.9), pz = cz + r(0.7, -0.7);
                add(box(px - 1.0, y + fy + 0.72, pz - 0.45, px + 1.0, y + fy + 0.77, pz + 0.45, 'wood', { t: 0xd4be9e, d: 1 }));
                add(box(px - 0.94, y + fy, pz - 0.4, px - 0.88, y + fy + 0.72, pz + 0.4, 'skySteel', { d: 1 }));
                add(box(px + 0.88, y + fy, pz - 0.4, px + 0.94, y + fy + 0.72, pz + 0.4, 'skySteel', { d: 1 }));
              }
              id = slabId(i, j, f); b = bodyOf.get(id) ?? -1;
              if (singleFloor || r() < 0.45) {
                add(box(cx - 1.6, yt - 0.07, cz - 0.22, cx + 1.6, yt - 0.01, cz + 0.22, r() < 0.35 ? 'lobbyGlow' : 'enamel', { t: 0xf0f2ec, d: 1 }));
              }
            }
          }
          skin = 0;
        }
      }
      if (style.interior.pipes && NX >= 5 && NZ >= 3) {
        skin = 0.3;
        const py = yt - 0.16;
        for (let i = 0; i < NX; i++) {
          const a = xs[i], c = xs[i + 1];
          id = slabId(i, 2, f); b = bodyOf.get(id);
          const z = zs[2] + 0.6;
          add(bar([a, py, z], [c, py, z], 0.07, i % 2 ? 'rust' : 'galv'));
          add(bar([a, py, z + 0.25], [c, py, z + 0.25], 0.045, 'rust'));
          for (const x of [a + 1.5, a + 4.5]) { add(bar([x, py, z], [x, yt, z], 0.012, 'steel')); add(box(x - 0.03, py - 0.09, z - 0.09, x + 0.03, py + 0.09, z + 0.09, 'steel')); }
          for (const dz of [0.55, 0.93]) add(box(a, py + 0.02, z + dz - 0.015, c, py + 0.09, z + dz + 0.015, 'galv'));
          for (let x = a + 0.15; x < c; x += 0.3) add(box(x, py + 0.02, z + 0.55, x + 0.04, py + 0.04, z + 0.93, 'galv', { d: 1 }));
          add(bar([a, py + 0.07, z + 0.65], [c, py + 0.07, z + 0.65], 0.022, 'dark'));
          add(bar([a, py + 0.06, z + 0.8], [c, py + 0.06, z + 0.8], 0.018, 'dark'));
          for (const zl of [zs[0] + (zs[1] - zs[0]) / 2, zs[2] + (zs[3] - zs[2]) / 2]) {
            if (r() < 0.45) continue;
            id = slabId(i, zl < 0 ? 0 : 2, f); b = bodyOf.get(id);
            const x = a + 3 + r(1, -1), drop = r() < 0.3;
            add({ k: 'box', c: [x, drop ? yt - 0.55 : yt - 0.05, zl], s: [1.25, 0.09, 0.22], rz: drop ? 0.7 : 0, m: 'enamel', t: 0xcfccbf });
            if (drop) add(bar([x + 0.45, yt - 0.16, zl], [x + 0.45, yt + PLATE - SLAB, zl], 0.008, 'dark'));
          }
        }
        skin = 0.22;
        id = null; b = slabAt(xs[2] + 0.45, coreZ[0] + 0.3, f);
        add(bar([xs[2] + 0.45, y, coreZ[0] + 0.3], [xs[2] + 0.45, y1, coreZ[0] + 0.3], 0.08, 'rust'));
        b = slabAt(xs[4] - 0.45, coreZ[0] - 0.25, f);
        add(bar([xs[4] - 0.45, y, coreZ[0] - 0.25], [xs[4] - 0.45, y1, coreZ[0] - 0.25], 0.06, 'galv'));
        skin = 0;
      }
    }
  }

  // ---------------- roof: controlled by style.roof
  function roof() {
    f = F - 1;
    const R = style.roof;
    onRoof = true;
    skin = 0.35;
    for (const o of slabs.filter((s) => (shaped ? s.open : s.storey === F - 1))) {
      use(o.id); f = o.storey;
      const [cx, , cz] = o.pos, i = findIdx(xs, cx), j = findIdx(zs, cz), top = levels[f + 1], out = o.swell ?? 0;
      const ax = xs[i] - out, bx = xs[i + 1] + out, az = zs[j] - out, bz = zs[j + 1] + out, [eX0 = i === 0, eX1 = i === NX - 1, eZ0 = j === 0, eZ1 = j === NZ - 1] = faces(o, ax, bx, az, bz);
      if (style.round) { const cap = (r, r1, y, h) => add(bar([cx, top + y, cz], [cx, top + y + h, cz], r, 'paintflat', { r1, t: IVORY, shell: 1, seg: 28 })); cap(style.round.at(-1), 2.2, 0, 0.8); cap(2.2, 1.1, 0.8, 0.5); cap(1.1, 0.02, 1.3, 0.2); continue; }
      add(box(ax - (eX0 ? 0.25 : 0), top, az - (eZ0 ? 0.25 : 0), bx + (eX1 ? 0.25 : 0), top + 0.05, bz + (eZ1 ? 0.25 : 0), 'roof', { skip: [3], skin: 0 }));
      if (oldFace) { oldFace.roof(i, NX, ax, bx, z1, top); continue; }
      for (const { side } of o.facade) {
        const along = SIDES[side].axis === 'x';
        const a = along ? ax - (eX0 ? OUT : 0) : az - (eZ0 ? OUT : 0);
        const c = along ? bx + (eX1 ? OUT : 0) : bz + (eZ1 ? OUT : 0);
        fbox(side, a, c, top, top + R.parapetH, 0.02, 0.3, R.parapetMat, { t: mulTint(style.wallTint, 0.1) });
        fbox(side, a, c, top + R.parapetH, top + R.parapetH + 0.14, -0.06, 0.38, R.copingMat);
      }
    }
    skin = 0;

    // core roof cap & lift house
    if (hasCore) {
      const front = core0.find((m) => m.pos[2] > (coreZ[0] + coreZ[1]) / 2), back = core0.find((m) => m.pos[2] <= (coreZ[0] + coreZ[1]) / 2);
      const czMid = (coreZ[0] + coreZ[1]) / 2;
      id = `K1-${f}`; b = bodyOf.get(id) ?? back?.body ?? -1;
      skin = 0.3;
      add(box(coreAt, top - PLATE, coreZ[0], coreAt + coreW, top + 0.05, czMid, 'ceiling', { st: 'slab', skin: 0 }));
      if (!hasColumns && Math.abs(coreZ[0] - z0) < 0.25) {
        fbox('z-', coreX[0], coreX[1], top, top + R.parapetH, 0.02, 0.3, R.parapetMat, { t: mulTint(style.wallTint, 0.1) });
        fbox('z-', coreX[0], coreX[1], top + R.parapetH, top + R.parapetH + 0.14, -0.06, 0.38, R.copingMat);
      }
      if (R.liftHouse) {
        add(box(coreAt + 0.2, top, coreZ[0] + 0.2, coreAt + coreW - 0.2, top + 2.5, czMid, R.parapetMat));
        add(box(coreAt, top + 2.5, coreZ[0], coreAt + coreW, top + 2.7, czMid, R.copingMat));
      }
      id = `K2-${f}`; b = bodyOf.get(id) ?? front?.body ?? -1;
      add(box(coreAt, top - PLATE, czMid, coreAt + coreW, top + 0.05, coreZ[1], 'ceiling', { st: 'slab', skin: 0 }));
      if (R.liftHouse) {
        add(box(coreAt + 0.2, top, czMid, coreAt + coreW - 0.2, top + 2.5, coreZ[1] - 0.1, R.parapetMat));
        add(box(coreAt, top + 2.5, czMid, coreAt + coreW, top + 2.7, coreZ[1] + 0.1, R.copingMat));
        add(box(coreAt + 1, top, coreZ[1] - 0.12, coreAt + 2, top + 2.0, coreZ[1] - 0.06, style.mullionMat));
      }
      skin = 0;
    }

    // data-driven heavy rooftop loads (body.heavy: water tanks and rooftop laundry house, visible from outside)
    const heavyRoofBays = new Set();
    for (const o of slabs.filter((s) => s.storey === f && s.heavy > 0)) {
      use(o.id);
      const [cx, , cz] = o.pos, i = findIdx(xs, cx), j = findIdx(zs, cz);
      const ax = xs[i], bx = xs[i + 1], az = zs[j], bz = zs[j + 1];
      heavyRoofBays.add(`${i},${j}`);
      skin = 0.22;
      if (j === 0) {
        // twin elevated galvanized steel water tanks on structural trestle frame (clearly readable from street & skyline)
        const tw = (bx - ax) * 0.76, td = (bz - az) * 0.72;
        for (const dx of [-tw * 0.42, 0, tw * 0.42]) for (const dz of [-td * 0.42, td * 0.42]) {
          add(box(cx + dx - 0.09, top, cz + dz - 0.09, cx + dx + 0.09, top + 1.6, cz + dz + 0.09, 'rust'));
        }
        add(box(cx - tw * 0.46, top + 1.5, cz - td * 0.46, cx + tw * 0.46, top + 1.68, cz + td * 0.46, 'steel'));
        for (const dx of [-tw * 0.24, tw * 0.24]) {
          add(box(cx + dx - tw * 0.21, top + 1.68, cz - td * 0.42, cx + dx + tw * 0.21, top + 3.65, cz + td * 0.42, 'galv', { t: 0xb2b8ba }));
          for (const hy of [2.15, 2.75, 3.35]) add(box(cx + dx - tw * 0.225, top + hy, cz - td * 0.435, cx + dx + tw * 0.225, top + hy + 0.08, cz + td * 0.435, 'rust'));
          add(bar([cx + dx, top, cz + td * 0.3], [cx + dx, top + 1.7, cz + td * 0.3], 0.09, 'galv'));
        }
        add(bar([cx - tw * 0.24, top + 3.76, cz], [cx + tw * 0.24, top + 3.76, cz], 0.08, 'rust'));
      } else {
        // rooftop laundry & pump penthouse with louvered vent and steel header cylinder
        add(box(ax + 0.5, top, az + 0.35, bx - 0.5, top + 2.75, bz - 0.45, R.parapetMat, { t: mulTint(style.wallTint, 0.08) }));
        add(box(ax + 0.38, top + 2.75, az + 0.22, bx - 0.38, top + 2.95, bz - 0.32, R.copingMat));
        add(box(ax + 1.05, top + 1.0, bz - 0.47, bx - 1.05, top + 2.2, bz - 0.39, 'louvre'));
        add(bar([cx - 0.95, top + 3.48, cz - 0.1], [cx + 0.95, top + 3.48, cz - 0.1], 0.48, 'galv', { t: 0xbcc2c4 }));
        for (const dx of [-0.65, 0.65]) add(box(cx + dx - 0.07, top + 2.95, cz - 0.4, cx + dx + 0.07, top + 3.35, cz + 0.2, 'rust'));
        add(bar([cx, top + 2.95, az + 0.4], [cx, top + 3.85, az + 0.4], 0.14, 'steel'));
      }
      skin = 0;
    }

    // rooftop mechanical plant room + chillers (office tower / skyscraper)
    if (R.plantRoom) {
      const P = R.plantRoom;
      const pw = (x1 - x0) * P.wFrac, pd = (z1 - z0) * P.dFrac, ph = P.h;
      const px0 = -pw / 2, px1 = pw / 2, pz0 = -pd / 2, pz1 = pd / 2;
      id = null; b = hasCore ? (bodyOf.get(`K2-${f}`) ?? slabAt(0, 0, f)) : slabAt(0, 0, f);
      skin = 0.68;
      // main louvered mechanical enclosure
      add(box(px0, top, pz0, px1, top + ph, pz1, P.mat, { t: 0xdfe4e8 }));
      add(box(px0 - 0.18, top + ph, pz0 - 0.18, px1 + 0.18, top + ph + 0.24, pz1 + 0.18, 'alu'));
      // louvered intake panels on all four sides
      add(box(px0 + 0.7, top + 0.7, pz1 - 0.02, px1 - 0.7, top + ph - 0.6, pz1 + 0.06, P.louvreMat));
      add(box(px0 + 0.7, top + 0.7, pz0 - 0.06, px1 - 0.7, top + ph - 0.6, pz0 + 0.02, P.louvreMat));
      add(box(px1 - 0.02, top + 0.7, pz0 + 0.7, px1 + 0.06, top + ph - 0.6, pz1 - 0.7, P.louvreMat));
      add(box(px0 - 0.06, top + 0.7, pz0 + 0.7, px0 + 0.02, top + ph - 0.6, pz1 - 0.7, P.louvreMat));
      if (P.chillers) {
        for (const dx of [-pw * 0.26, pw * 0.26]) {
          add(box(dx - 1.1, top + ph + 0.24, -1.1, dx + 1.1, top + ph + 1.45, 1.1, 'galv', { t: 0xc2c8cc }));
          add(bar([dx, top + ph + 1.45, 0], [dx, top + ph + 1.75, 0], 0.75, 'dark'));
        }
        // architectural crown fin / communication mast
        add(bar([0, top + ph + 0.24, 0], [0, top + ph + 7.5, 0], 0.09, 'galv'));
        add(bar([0, top + ph + 7.5, 0], [0, top + ph + 10.5, 0], 0.035, 'galv'));
        add(box(-0.14, top + ph + 10.35, -0.14, 0.14, top + ph + 10.65, 0.14, 'paintflat', { t: 0xe63b2e }));
      }
      skin = 0;
    }

    // skyscraper architectural stepped glass-and-steel crown with tall spire mast (all bolted via onRoof = true)
    if (R.crown) {
      const C = R.crown;
      const w = x1 - x0, d = z1 - z0;
      // Tier 1: perimeter architectural glass-and-steel crown screen attached to each outer top slab
      skin = 0.72;
      for (const o of slabs.filter((s) => s.storey === f)) {
        use(o.id);
        const [cx, , cz] = o.pos, i = findIdx(xs, cx), j = findIdx(zs, cz);
        const ax = xs[i], bx = xs[i + 1], az = zs[j], bz = zs[j + 1];
        for (const { side } of o.facade) {
          const along = SIDES[side].axis === 'x', bayNo = along ? i : j, nBays = along ? NX : NZ;
          const a = (along ? ax : az) - (bayNo === 0 ? fOut - 0.01 : 0);
          const c = (along ? bx : bz) + (bayNo === nBays - 1 ? fOut - 0.01 : 0);
          fbox(side, a, c, top + R.parapetH, top + C.h1, 0.01, 0.02, style.glassMat, { t: 0xe6fafa, glass: 1 });
          fbox(side, a, c, top + C.h1 - 0.26, top + C.h1 + 0.1, -0.08, 0.26, 'beltSteel');
          fbox(side, a, c, top + C.h1 + 0.1, top + C.h1 + 0.28, -0.05, 0.14, 'crownGlow');
          const cols = 4, cw = (c - a) / cols;
          for (let k = 0; k <= cols; k++) {
            const u = a + k * cw;
            fbox(side, Math.max(a, u - 0.06), Math.min(c, u + 0.06), top + R.parapetH, top + C.h1, -0.07, 0.16, 'skySteel');
          }
        }
      }
      // Tier 2: stepped glazed steel lantern + central mechanical core + tall tapering spire mast (bolted to top core)
      id = null; b = hasCore ? (bodyOf.get(`K2-${f}`) ?? slabAt(0, 0, f)) : slabAt(0, 0, f);
      skin = 0.78;
      // recessed louvered mechanical box inside tier 1
      const mw = w * 0.7, md = d * 0.7;
      add(box(-mw / 2, top, -md / 2, mw / 2, top + C.h1 - 0.2, md / 2, 'louvre', { t: 0x4b5862 }));
      add(box(-mw / 2 - 0.2, top + C.h1 - 0.2, -md / 2 - 0.2, mw / 2 + 0.2, top + C.h1 + 0.12, md / 2 + 0.2, 'skySteel'));
      // tall stepped upper glazed lantern crown (boldly visible from street level)
      const lw = w * 0.64, ld = d * 0.64, y1 = top + C.h1, y2 = y1 + C.h2;
      add(box(-lw / 2, y1, -ld / 2, lw / 2, y2, ld / 2, 'skySpandrel', { t: 0x264b58 }));
      add(box(-lw / 2 - 0.08, y1, -ld / 2 - 0.08, lw / 2 + 0.08, y2, ld / 2 + 0.08, style.glassMat, { t: 0xe6fafa, glass: 1 }));
      add(box(-lw / 2 - 0.28, y2 - 0.3, -ld / 2 - 0.28, lw / 2 + 0.28, y2 + 0.18, ld / 2 + 0.28, 'beltSteel'));
      add(box(-lw / 2 - 0.2, y2 + 0.18, -ld / 2 - 0.2, lw / 2 + 0.2, y2 + 0.42, ld / 2 + 0.2, 'crownGlow'));
      // crisp steel corner posts, mid ribs & open pyramid steel crown struts into mast base
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const cx = sx * (lw / 2 + 0.12), cz = sz * (ld / 2 + 0.12);
        add(box(cx - 0.22, y1, cz - 0.22, cx + 0.22, y2 + 0.5, cz + 0.22, 'beltSteel'));
        add(bar([cx, y2 + 0.1, cz], [0, y2 + 5.8, 0], 0.2, 'beltSteel'));
      }
      // tall tapering structural spire mast with cross-rings & aviation beacon
      add(bar([0, y2, 0], [0, y2 + C.mastH * 0.52, 0], 0.42, 'beltSteel', { r1: 0.2 }));
      add(bar([0, y2 + C.mastH * 0.52, 0], [0, y2 + C.mastH, 0], 0.18, 'galv', { r1: 0.06 }));
      for (const [my, mw2] of [[y2 + 5.8, 1.8], [y2 + 11.5, 1.2], [y2 + 17.0, 0.75]]) {
        add(box(-mw2, my - 0.1, -0.1, mw2, my + 0.1, 0.1, 'beltSteel'));
        add(box(-0.1, my - 0.1, -mw2, 0.1, my + 0.1, mw2, 'beltSteel'));
      }
      add(box(-0.28, y2 + C.mastH - 0.25, -0.28, 0.28, y2 + C.mastH + 0.35, 0.28, 'paintflat', { t: 0xe63b2e }));
      skin = 0;
    }

    // residential brick chimney stacks (brick apartment block, skipping bays with heavy rooftop plant)
    if (R.chimneys) {
      skin = 0.22;
      for (const [cx, cz] of [[x0 + 2.2, z0 + 2.0], [x1 - 2.2, z0 + 2.0], [x0 + 2.2, z1 - 2.0], [x1 - 2.2, z1 - 2.0]]) {
        if (heavyRoofBays.has(`${findIdx(xs, cx)},${findIdx(zs, cz)}`)) continue;
        id = null; b = slabAt(cx, cz, f);
        add(box(cx - 0.55, top, cz - 0.45, cx + 0.55, top + 1.9, cz + 0.45, 'brick', { t: mulTint(style.wallTint, 0.12) }));
        add(box(cx - 0.62, top + 1.9, cz - 0.52, cx + 0.62, top + 2.04, cz + 0.52, 'stone'));
        for (const dx of [-0.25, 0.25]) add(bar([cx + dx, top + 2.04, cz], [cx + dx, top + 2.38, cz], 0.11, 'clay'));
      }
      skin = 0;
    }

    if (R.waterTank && NX >= 2) {
      const tx = (xs[1] + xs[2]) / 2, tz = (zs[0] + zs[1]) / 2;
      use(slabId(1, 0, f));
      skin = 0.16;
      for (const [dx, dz] of [[-1.3, -1.1], [1.3, -1.1], [-1.3, 1.1], [1.3, 1.1]]) add(box(tx + dx - 0.07, top, tz + dz - 0.07, tx + dx + 0.07, top + 1.2, tz + dz + 0.07, 'rust'));
      add(box(tx - 1.6, top + 1.2, tz - 1.35, tx + 1.6, top + 2.7, tz + 1.35, 'galv', { t: 0x9ea29e }));
      for (const hy of [1.6, 2.3]) add(box(tx - 1.63, top + hy, tz - 1.38, tx + 1.63, top + hy + 0.07, tz + 1.38, 'rust'));
    }

    for (let k = 0; k < R.vents; k++) {
      const vx = x0 + 2 + r(Math.max(1, x1 - x0 - 4)), vz = zs[NZ - 1] + 0.8 + r(Math.max(0.5, z1 - zs[NZ - 1] - 1.4));
      id = null; b = slabAt(vx, vz, f);
      skin = 0.18;
      add(bar([vx, top, vz], [vx, top + r(0.8, 0.4), vz], 0.14, 'galv'));
      add(bar([vx, top + 0.8, vz], [vx, top + 0.92, vz], 0.24, 'galv'));
    }

    if (R.antenna && !R.plantRoom) {
      const ax = x0 + 3.8, az = -1.8;
      id = null; b = slabAt(ax, az, f);
      skin = 0.15;
      add(bar([ax, top, az], [ax, top + 3.6, az], 0.03, 'steel'));
      add(box(ax - 0.6, top + 3.0, az - 0.02, ax + 0.6, top + 3.03, az + 0.02, 'steel'));
    }

    onRoof = false;
    if (R.drains && NX >= 5) {
      for (const x of [xs[1] + 0.4, xs[4] - 0.4]) {
        skin = 0.22;
        for (f = 0; f < F; f++) { b = slabAt(x, z1 - 1, f); add(bar([x, levels[f], z1 + 0.4], [x, levels[f + 1], z1 + 0.4], 0.065, 'dark')); }
      }
    }
    skin = 0;
  }

  const R = style.roof;
  const roofTop = top + (R.crown ? R.crown.h1 + R.crown.h2 + R.crown.mastH : R.plantRoom ? R.plantRoom.h + 11 : 4);
  return { falls: fallsOf(parts), parts, members, windows, labels, levels, storey: H, size: { w: x1 - x0, d: z1 - z0, h: top, roofTop }, xs, zs, bodies: building.bodies, core: { x: coreX, z: coreZ }, belts: building.belts ?? null, style: building.style ?? building.id, shape: building.shape, paints: look.tints?.map(([, c]) => c) };
}

/** what comes off a body on the way down: body -> its loose pieces, the first ones first */
function fallsOf(parts) {
  const falls = new Map();
  for (const p of parts) {
    if (!p.skin || p.bd < 0 || p.glass || p.k === 'raw') continue;
    if (p.shell) { // a ring breaks into eight plates
      for (let k = 0; k < 8; k++) { const a = (k + 0.5) * Math.PI / 4, [x, y, z] = p.a, R = (p.r + p.r1) / 2; (falls.get(p.bd) ?? falls.set(p.bd, []).get(p.bd)).push({ u: p.skin, c: [x + Math.cos(a) * R, (y + p.b[1]) / 2, z + Math.sin(a) * R], size: [0.12, p.b[1] - y, R * 0.7], quat: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -a), m: p.m, roof: !!p.roof }); }
      continue;
    }
    let c, size, quat;
    if (p.k === 'box') {
      c = p.c; size = p.s;
      quat = new THREE.Quaternion().setFromEuler(new THREE.Euler(p.rx || 0, p.ry || 0, p.rz || 0, 'YXZ'));
    } else {
      const d = new THREE.Vector3(...p.b).sub(new THREE.Vector3(...p.a));
      c = p.a.map((v, k) => (v + p.b[k]) / 2); size = [p.r * 2, d.length(), p.r * 2];
      quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    }
    if (size[0] * size[1] * size[2] < 0.0012) continue;
    (falls.get(p.bd) ?? falls.set(p.bd, []).get(p.bd)).push({ u: p.skin, c, size, quat, m: p.m, roof: !!p.roof });
  }
  for (const list of falls.values()) list.sort((a, c) => a.u - c.u);
  return falls;
}
