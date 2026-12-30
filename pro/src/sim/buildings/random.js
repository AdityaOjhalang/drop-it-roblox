// A building nobody has seen before, from a number. Pure: the same number is the same house. It writes the same plain data as the other
// tables here, and its paint, bolted-on parts and living faces in `look` (as STYLES in src/look/harbour.js).
// What would sink or tip by itself is found by arithmetic (stands), and then the next number is taken.
import { expand } from '../building.js';
import { createLoad } from '../load.js';
import { MORE } from './random-more.js';

export const LAST = 99999; // numbers go from 1 to this
const H = 3.2, MOST_BODIES = 430; // The Donut has 434
const WHITE = 0xf4f1e6, INK = 0x15191c, RED = 0xd8402f, GOLD = 0xf2c838;
/** loud colours: the body, its partner, and what is bolted on */
const PAINT = [
  [0xe0483a, 0xf2c838, 0x3c86cf, 0x4fae5a], [0xf27fb4, 0x3fb8b0, 0xf2c838, 0x7a4a8c], [0x4fae5a, 0xf0922e, 0xf4f1e6, 0xd8402f], [0x3c86cf, 0xf4f1e6, 0xf0922e, 0xe0483a],
  [0x8a5cc0, 0xb8d83c, 0xf27fb4, 0xf2c838], [0xf0922e, 0x2f5fa8, 0xf4f1e6, 0x3fb8b0], [0x3fb8b0, 0xe0483a, 0xf2c838, 0x35527a], [0xf2c838, 0x35527a, 0xf27fb4, 0xe0483a], [0xb8d83c, 0xc4262e, 0xf4f1e6, 0x8a5cc0],
];
const HOW = ['Nervous', 'Sleepy', 'Dizzy', 'Hungry', 'Grumpy', 'Wobbly', 'Polite', 'Famous', 'Secret', 'Lonely', 'Loud', 'Proud', 'Lazy', 'Jolly', 'Confused', 'Royal', 'Tiny', 'Late', 'Honest', 'Ticklish', 'Sneaky', 'Brave', 'Shy', 'Clumsy', 'Crunchy', 'Hiccuping',
  'Uncle Bernd', 'Aunt Olga', 'Captain Moss', 'Doctor Plum', 'Grandma Rosa', 'Mister Pim', 'Professor Knoll', 'Cousin Lars', 'Madame Sprout', 'Chef Alfonso', 'Miss Pepper', 'Baron Waffle', 'Little Otto', 'Queen Hilda'];
const OWNERS = 26; // from here on they are people, and it is their house
/** the character of its face (src/look/characters.js) goes with the name; the house of a person has any */
const LIKE = 'scared sleepy mad cheeky grumpy scared clueless vain grumpy weepy mad vain sleepy mad clueless vain weepy sleepy clueless mad cheeky grumpy scared clueless cheeky weepy'.split(' '), ANY = [...new Set(LIKE)];
const LIDS = { sleepy: 0.8, vain: 0.5, grumpy: 0.4, cheeky: 0.35, weepy: 0.22 };
const shade = (c, k) => [16, 8, 0].reduce((v, n) => v | Math.min(255, Math.round((c >> n & 255) * k)) << n, 0), light = (c) => ((c >> 16 & 255) * 0.3 + (c >> 8 & 255) * 0.59 + (c & 255) * 0.11) / 255;
const WHAT = ['Sofa', 'Teapot', 'Pickle', 'Trombone', 'Pancake', 'Sock', 'Toaster', 'Cupboard', 'Cactus', 'Sandwich', 'Suitcase', 'Potato', 'Umbrella', 'Noodle', 'Wardrobe', 'Pudding', 'Bathtub', 'Accordion', 'Doorbell', 'Cheese',
  'Giraffe', 'Penguin', 'Snail', 'Lobster', 'Walrus', 'Tower', 'Palace', 'Hotel', 'Garage', 'Lighthouse', 'Birdhouse', 'Elevator', 'Mailbox', 'Fridge', 'Lamp', 'Hat', 'Slipper', 'Waffle', 'Carrot', 'Biscuit'];
const NEXT = [['sock-shop', 'Sock shop', 8], ['bakery', 'Bakery', 8], ['museum', 'Museum', 9], ['library', 'Library', 9], ['gym', 'Gym', 9], ['pet-shop', 'Pet shop', 8], ['ice-bar', 'Ice bar', 9], ['post-office', 'Post office', 9], ['toy-shop', 'Toy shop', 8], ['bank', 'Bank', 9]];

/** r(): 0 to 1, r.int(a, b): both included, r.of(list), r.yes(share) */
function dice(no) {
  let a = Math.imul(no, 2654435761) >>> 0;
  const r = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  r.int = (from, to) => from + Math.floor(r() * (to - from + 1)); r.of = (list) => list[Math.floor(r() * list.length)]; r.yes = (share = 0.5) => r() < share;
  r();
  return r;
}

// ---------------- the shapes. Each gives { bay: [x, z] in metres, blocks: [first storey, the one after the last, x from, to, z from, to], deco(d), say }
const SIGNS = {
  'Letter A': '.###. #...# ##### #...# #...#', 'Letter H': '#...# #...# ##### #...# #...#', 'Letter T': '##### ##### ..#.. ..#.. ..#..', 'Letter Y': '#...# #...# ##### ..#.. ..#..', 'Letter P': '###.. #.#.. ###.. #.... #....',
  'Letter R': '####. #..#. ####. #..#. #..#.', 'Letter F': '###.. #.... ###.. #.... #....', 'Letter E': '###.. #.... ###.. #.... ###..', 'Letter U': '#...# #...# #...# #...# #####', 'Letter O': '.###. #...# #...# #...# .###.', 'Letter X': '##.## .###. ..#.. .###. ##.##', 'Letter M': '##.## ##### #.#.# #...# #...#',
  Heart: '.##.##. ####### .#####. ..###.. ...#...', Arrow: '...#... ..###.. .#####. ...#... ...#...', Key: '.###. .#.#. .###. ..#.. ..##. ..#.. ..##.',
};
export const FAMILIES = {
  boxes(r) {
    const blocks = [], n = r.int(3, 5);
    let s = 0, x = r.int(1, 2), z = r.int(0, 1), side = r.yes() ? 1 : -1;
    for (let k = 0; k < n; k++) {
      const high = r.int(2, 3), w = k ? r.int(2, 4) : 3, d = r.int(2, 3);
      if (k) { const by = r.int(1, 2); if (x + side * by < 0 || x + side * by + w > 7) side = -side; x = Math.max(0, Math.min(7 - w, x + side * by)); z = Math.max(0, Math.min(4 - d, z + (r.yes() ? 1 : -1))); if (r.yes(0.7)) side = -side; }
      blocks.push([s, s + high, x, x + w, z, z + d]); s += high;
    }
    return { bay: [4.5, 4.5], blocks, say: 'Somebody piled up some boxes and rented them out.', deco(d) { const top = blocks.at(-1); if (r.yes(0.6)) d.face(top); else { d.dots(blocks[1]); d.also(top); } d.hat(top); } };
  },
  spiral(r) {
    const step = r.int(1, 2), turns = r.int(5, 12 / step), way = r.yes() ? 1 : 3, first = r.int(0, 3), corner = [[0, 0], [2, 0], [2, 2], [0, 2]], blocks = [];
    for (let k = 0; k < turns; k++) { const [x, z] = corner[(first + k * way) % 4]; blocks.push([k * step, (k + 1) * step, x, x + 2, z, z + 2], [k * step, (k + 1) * step, 1, 3, 1, 3]); }
    const S = turns * step; blocks.push([S, S + 2, 1, 3, 1, 3]);
    return { bay: [4.5, 4.5], blocks, rainbow: true, step, say: 'It goes round and round. So does the postman.', deco(d) { d.face(blocks.at(-1)); d.hat(blocks.at(-1)); } };
  },
  head(r) {
    const wide = r.int(5, 7), deep = r.int(2, 3), neck = wide % 2 ? 3 : 2, at = (wide - neck) / 2, foot = r.int(1, 2), long = r.int(2, 4), high = r.int(4, 5), z = deep === 3 ? [0, 3] : [0, 2];
    const blocks = [[0, foot, at - 1, at + neck + 1, ...z], [foot, foot + long, at, at + neck, ...z], [foot + long, foot + long + high, 0, wide, ...z]], head = blocks[2];
    if (r.yes()) blocks.push([head[1], head[1] + 1, 1, wide - 1, ...z]);
    return { bay: [wide > 6 ? 4 : 4.5, 4.5], blocks, say: 'A big head on a thin neck. It has opinions.', deco(d) { d.face(head, true); if (r.yes()) d.ears(head); d.hat(blocks.at(-1)); d.tie(blocks[1]); } };
  },
  legs(r) {
    const n = r.int(3, 4), low = r.int(1, 2), up = n > 3 ? 1 : r.int(1, 2), thick = r.int(2, 3), blocks = [], flip = r.yes(), all = n * 2 - 1, X = (a, b) => (flip ? [all - b, all - a] : [a, b]);
    for (let k = 0; k < n; k++) {
      const b = low + k * up;
      blocks.push([0, b, ...X(k * 2, k * 2 + 1), 0, 2], [b, b + thick + up, ...X(k * 2, Math.min(all, k * 2 + 2)), 0, 2]);
    }
    const head = [blocks.at(-1)[1], blocks.at(-1)[1] + 3, ...X(all - 2, all), 0, 2]; blocks.push(head);
    return { bay: [4.5, 5], blocks, say: 'Every leg has another length. Nobody measured.', deco(d) { d.face(head); d.hat(head); for (let k = 0; k < n; k++) d.shoe(blocks[k * 2]); } };
  },
  snake(r) {
    const humps = r.int(1, 2), flip = r.yes(), blocks = [[0, 1, 0, 1, 0, 2]], neck = r.int(6, 9);
    let x = 1;
    for (let k = 0; k < humps; k++) { const h = r.int(2, 4); blocks.push([0, h, x, x + 1, 0, 2], [h - 1, h + 1, x, x + 3, 0, 2], [0, h, x + 2, x + 3, 0, 2]); x += 3; if (k + 1 < humps) { blocks.push([0, 1, x, x + 1, 0, 2]); x++; } }
    blocks.push([0, 2, x, x + 1, 0, 2], [0, neck, x + 1, x + 2, 0, 2], [neck, neck + 3, x + (r.yes() ? 0 : 1), x + 3, 0, 2]);
    const all = x + 3; if (flip) for (const b of blocks) [b[2], b[3]] = [all - b[3], all - b[2]];
    const head = blocks.at(-1);
    return { bay: [4, 5], blocks, stripes: true, say: 'It came out of the harbour one night and never went back.', deco(d) { d.face(head); d.tongue(head, flip); d.spikes(blocks); } };
  },
  gate(r) {
    const leg = r.int(1, 2), gap = r.int(2, 3), high = r.int(3, 5), all = leg * 2 + gap, w = r.int(2, 3), x = r.int(0, all - w), thick = r.int(1, 2), tall = r.int(3, 6);
    const tower = [high + thick, high + thick + tall, x, x + w, 0, 2], blocks = [[0, high, 0, leg, 0, 2], [0, high, all - leg, all, 0, 2], [high, high + thick, 0, all, 0, 2], tower];
    if (all - w >= 3 && r.yes(0.7)) { const y = x > all - x - w ? 0 : all - 1; blocks.push([high + thick, high + thick + r.int(1, 3), y, y + 1, 0, 2]); }
    return { bay: [4.5, 5], blocks, say: 'The gate came first. The tower was a birthday present.', deco(d) { if (!r.yes()) d.face(tower); else if (!d.also(tower)) d.clock(tower); d.hat(tower); d.dots(blocks[2]); } };
  },
  monster(r) {
    const mid = 4, sym = (a, b, w, from = 0) => (from ? [[a, b, mid - w, mid - from, 0, 2], [a, b, mid + from, mid + w, 0, 2]] : [[a, b, mid - w, mid + w, 0, 2]]);
    const legs = r.int(1, 3), body = r.int(2, 4), belly = r.int(2, 3), arms = r.int(1, 2), wideHead = r.int(1, 3), head = r.int(2, 4), y1 = legs + body, y2 = y1 + arms, y3 = y2 + head, up = r.yes(0.6);
    const face = sym(y2, y3, wideHead)[0], blocks = [...sym(0, legs, belly, belly - 1), ...sym(legs, y1, belly), ...sym(y1, y2, 4), face];
    if (up) blocks.push(...sym(y2, y2 + r.int(1, 2), 4, 3)); else blocks.push(...sym(y1 - 1, y1, 4, 3));
    const horns = wideHead > 1 && r.yes(0.7); if (horns) blocks.push(...sym(y3, y3 + 1, wideHead, wideHead - 1));
    return { bay: [4.5, 5], blocks, say: 'It waves at everybody. Nobody waves back.', deco(d) { d.face(face, true); if (!horns) d.hat(face); d.buttons(blocks[2]); } };
  },
  sign(r) {
    const name = r.of(Object.keys(SIGNS)), rows = SIGNS[name].split(' ').reverse(), high = rows.length > 5 ? 2 : 2, blocks = [];
    rows.forEach((row, k) => { for (const m of row.matchAll(/#+/g)) blocks.push([k * high, (k + 1) * high, m.index, m.index + m[0].length, 0, 2]); });
    return { bay: [4.5, 5], blocks, what: name, one: true, colour: name === 'Heart' ? RED : null, say: name.startsWith('Letter') ? 'The rest of the word was too expensive.' : 'The architect drew it on a napkin. Nobody asked twice.', deco(d) { const wide = blocks.filter((b) => b[3] - b[2] > 2).at(-1); d.face(wide, wide[3] - wide[2] > 4); } };
  },
};
const KINDS = Object.keys(FAMILIES), NEW = Object.keys(MORE);
export const familyOf = (no) => (no % 7 ? KINDS[no % KINDS.length] : NEW[no / 7 % NEW.length]);

/** what the house of this number would be; it may not stand */
export function draw(no) {
  const r = dice(no), f = (FAMILIES[familyOf(no)] ?? MORE[familyOf(no)])(r), [bx, bz] = f.bay, S = Math.max(...f.blocks.map((b) => b[1])), low = (k) => Math.min(...f.blocks.map((b) => b[k])), high = (k) => Math.max(...f.blocks.map((b) => b[k]));
  const x0 = low(2), x1 = high(3), z0 = low(4), z1 = high(5), nx = x1 - x0, nz = z1 - z0;
  const X = (i) => (i - x0 - nx / 2) * bx, Z = (j) => (j - z0 - nz / 2) * bz, letters = [...'ABCDEFGHIJKLMNOP'].slice(0, nx + 1);
  const at = (s) => f.blocks.filter((b) => b[0] <= s && s < b[1]);
  const has = (i, j, s) => at(s).some((b) => i >= b[2] && i < b[3] && j >= b[4] && j < b[5]);
  // a storey as rows of bays that do not overlap
  const shape = [];
  for (let s = 0; s < S; s++) {
    const parts = [];
    for (let j = z0; j < z1; j++) for (let i = x0; i < x1; i++) {
      if (!has(i, j, s) || has(i - 1, j, s)) continue;
      let to = i; while (has(to, j, s)) to++;
      const p = { x: [i - x0, to - x0], z: [j - z0, j - z0 + 1] }, over = parts.find((o) => o.x[0] === p.x[0] && o.x[1] === p.x[1] && o.z[1] === p.z[0]);
      if (over) over.z[1]++; else parts.push(p);
    }
    if (!parts.length) return null;
    const o = { x: [Math.min(...parts.map((p) => p.x[0])), Math.max(...parts.map((p) => p.x[1]))], z: [Math.min(...parts.map((p) => p.z[0])), Math.max(...parts.map((p) => p.z[1]))], parts }, was = shape.at(-1);
    if (JSON.stringify(was && { ...was, from: 0 }) !== JSON.stringify({ from: 0, ...o })) shape.push({ from: s, ...o });
  }

  // ---------------- paint and what is bolted to the front
  const paint = r.of(PAINT), extras = [], faces = [], later = dice(no + LAST), // later: what came to these houses afterwards; it leaves the rest as it was
     turn = r.int(0, 3), [, , trim, trim2] = paint;
  let tints;
  if (f.colour) tints = [[0, f.colour]];
  else if (f.one) tints = r.yes() ? [[0, paint[0]]] : [...Array(S).keys()].map((s) => [s, paint[s >> 1 & 1]]);
  else if (f.rainbow) tints = [...Array(Math.ceil(S / f.step)).keys()].map((k) => [k * f.step, paint[(k + turn) % 4]]);
  else if (f.stripes) tints = [...Array(S).keys()].map((s) => [s, paint[s % 2]]);
  else tints = shape.map((o, k) => [o.from, paint[(k + turn) % 4]]);
  /** a box in front: middle x, middle y, half width, half height, how far out it begins and ends */
  const plate = (x, y, w, h, tint, out = 0.4, from = 0.2) => {
    const s = Math.max(0, Math.min(S - 1, Math.floor(y / H))), i = Math.max(x0, Math.min(x1 - 1, Math.floor(x / bx + nx / 2 + x0 + 1e-6)));
    let j = z1 - 1; while (j >= z0 && !has(i, j, s)) j--;
    if (j < z0) return;
    extras.push([s, [i - x0, j - z0], [x - w, y - h, Z(j + 1) + from, x + w, y + h, Z(j + 1) + out + 0.2], 'paintflat', tint]);
    return { s, z: Z(j + 1) };
  };
  /** a box on the roof of a block */
  const roof = (b, x, y, z, w, h, d, tint) => { const i = Math.max(b[2], Math.min(b[3] - 1, Math.floor(x / bx + nx / 2 + x0))), j = Math.max(b[4], Math.min(b[5] - 1, Math.floor(z / bz + nz / 2 + z0))); extras.push([b[1] - 1, [i - x0, j - z0], [x - w, b[1] * H + y, z - d, x + w, b[1] * H + y + h, z + d], 'paintflat', tint]); };
  const box = (b) => ({ x: (X(b[2]) + X(b[3])) / 2, w: X(b[3]) - X(b[2]), y: (b[0] + b[1]) / 2 * H, h: (b[1] - b[0]) * H, z: (Z(b[4]) + Z(b[5])) / 2 });
  const d = {
    face(b, wide, by = r) {
      const o = box(b), n = o.w > 12 && by.yes(0.25) ? 3 : o.w < 12 && by.yes(0.3) ? 1 : 2, big = Math.min(o.h * 0.27, o.w / n * 0.36, wide ? 2.9 : 2.3), y = o.y + o.h * 0.17, gap = n === 1 ? 0 : Math.max(big * 2.25, o.w * 0.44 / (n - 1)), look = [by.int(-1, 1) * 0.3 * big, by.int(-1, 1) * 0.3 * big];
      by.yes(); by.int(0, 3); // once a lid and a kind of mouth: the houses after it stay the same
      faces.push({ o, big, look, most: n === 1 ? 9 : gap / 2 - big * 0.14 - 0.04, eyes: Array.from({ length: n }, (_, k) => [o.x + (k - (n - 1) / 2) * gap, y]), my: o.y - o.h * 0.25, mw: Math.min(o.w * 0.3, 5.5), mh: Math.min(1.1, o.h * 0.1) });
    },
    /** some of the houses that had no face have one too */
    also(b) { if (!later.yes(0.65)) return false; d.face(b, false, later); return true; },
    hat(b) {
      const o = box(b), w = Math.min(o.w * 0.3, 3.4), kind = r.int(0, 4);
      if (kind === 0) { roof(b, o.x, 0.1, o.z, w * 1.5, 0.6, w * 1.2, INK); roof(b, o.x, 0.7, o.z, w, 3.8, w * 0.8, INK); roof(b, o.x, 0.9, o.z, w * 1.04, 0.9, w * 0.85, trim); }
      else if (kind === 1) for (let k = 0; k < 5; k++) roof(b, o.x, 0.1 + k * 1.1, o.z, w * (1 - k * 0.19), 1.15, w * (1 - k * 0.19), k % 2 ? trim : trim2);
      else if (kind === 2) for (const s of [-1, 1]) { const x = o.x + s * Math.min(o.w * 0.3, 4); roof(b, x, 0, o.z, 0.16, 4.6, 0.16, INK); roof(b, x, 4.6, o.z, 0.75, 1.5, 0.75, trim); }
      else if (kind === 3) { roof(b, o.x, 0.1, o.z, w * 1.1, 1.3, w, GOLD); for (let k = -2; k <= 2; k++) roof(b, o.x + k * w * 0.48, 1.4, o.z, w * 0.13, k % 2 ? 1.1 : 2, w * 0.9, GOLD); }
      else { roof(b, o.x, 0, o.z, 0.16, 7, 0.16, INK); roof(b, o.x + 1.9, 4.6, o.z, 1.8, 2.2, 0.08, trim); roof(b, o.x + 1.9, 5.3, o.z, 1.82, 0.8, 0.1, trim2); }
    },
    ears(b) { const o = box(b); for (const s of [-1, 1]) { const x = o.x + s * (o.w / 2 - 1.6); roof(b, x, 0.1, o.z, 1.5, 2.6, 0.9, paint[0]); roof(b, x, 0.6, o.z + 0.2, 0.8, 1.5, 0.9, trim); } },
    tie(b) { const o = box(b), y = o.y + o.h / 2 - 1.6; for (const s of [-1, 1]) { plate(o.x + s * 1.5, y, 1.1, 1.1, trim2, 0.5); plate(o.x + s * 2.7, y, 0.5, 1.5, trim2, 0.5); } plate(o.x, y, 0.6, 0.7, trim, 0.7); },
    buttons(b) { const o = box(b); for (let y = o.y - o.h / 2 + 1.6; y < o.y + o.h / 2; y += H) plate(o.x, y, 0.8, 0.8, trim, 0.55); },
    dots(b) { const o = box(b), n = Math.floor(o.w / 2.6); for (let k = 0; k < n; k++) plate(o.x + (k - (n - 1) / 2) * 2.6, o.y + (k % 2 ? 0.25 : -0.25) * o.h, 0.7, 0.7, k % 2 ? trim : trim2, 0.5); },
    shoe(b) { const o = box(b); plate(o.x, 0.9, o.w / 2 + 0.7, 0.85, trim2, 2.4, 0.3); plate(o.x, 0.2, o.w / 2 + 0.9, 0.2, WHITE, 2.6, 0.3); },
    clock(b) { const o = box(b), y = o.y + o.h / 2 - 3.4, q = Math.min(2.8, o.w * 0.4); plate(o.x, y, q, q, INK, 0.36); plate(o.x, y, q * 0.88, q * 0.88, WHITE, 0.46); plate(o.x, y + q * 0.34, 0.16, q * 0.36, INK, 0.56); plate(o.x + q * 0.24, y, q * 0.26, 0.16, RED, 0.6); },
    tongue(b, left) { const o = box(b), s = left ? -1 : 1, y = b[0] * H + 1; plate(o.x + s * (o.w / 2 - 0.6), y, 0.9, 0.35, RED, 1.5, 0.3); },
    spikes(list) { for (const b of list) { const o = box(b); for (let i = b[2]; i < b[3]; i++) { if (has(i, b[4], b[1])) continue; const x = (X(i) + X(i + 1)) / 2; for (const [w, y, h] of [[1.1, 0, 1.3], [0.68, 1.3, 1], [0.3, 2.3, 0.8]]) roof(b, x, y + 0.05, o.z, w, h, 0.45, trim); } } },
  };
  f.deco(d);

  const person = r.int(0, HOW.length - 1), what = f.what ?? r.of(WHAT), wide = nx * bx / 2, deep = nz * bz / 2, first = r.int(0, NEXT.length - 1);
  // the painted face is what one sees from far away, and what breaks off; at the desk it lives (src/look/faces.js)
  const who = person < OWNERS ? LIKE[person] : later.of(ANY), living = faces.map(({ o, big, look, most, eyes, my, mw, mh }) => {
    const from = extras.length, wall = tints.findLast(([t]) => t <= o.y / H)[1], lid = shade(wall, light(wall) > 0.25 ? 0.62 : 1.5), lip = who === 'vain' ? 0xd01f4a : Math.abs(light(wall) - light(RED)) < 0.12 && wall >> 16 > 0xb0 ? 0x5e1016 : RED, k = o.h / 9.6;
    const seen = eyes.map(([x, y]) => {
      const at = plate(x, y, big, big, INK, 0.36); plate(x, y, big * 0.86, big * 0.86, WHITE, 0.46); plate(x + look[0], y + look[1], big * 0.42, big * 0.42, INK, 0.56); plate(x + look[0] + big * 0.16, y + look[1] + big * 0.16, big * 0.12, big * 0.12, WHITE, 0.62);
      const shut = LIDS[who] ?? 0; if (shut) plate(x, y + big * 0.88 * (1 - shut), big * 0.88, big * 0.88 * shut, lid, 0.66);
      return at;
    });
    const mouth = plate(o.x, my, mw * (who === 'sleepy' || who === 'vain' ? 0.4 : 0.75), mh * 0.4, lip, 0.45), down = who === 'grumpy' || who === 'weepy' || who === 'scared' ? -1 : 1;
    if (who !== 'sleepy') for (const s of [-1, 1]) plate(o.x + s * mw * (who === 'vain' ? 0.5 : 0.88), my + mh * 0.6 * down, mw * 0.14, mh * 0.55, lip, 0.45);
    if (who === 'mad') { const t = Math.max(3, Math.round(mw / 0.9)); for (let i = 0; i < t; i++) plate(o.x + (i - (t - 1) / 2) * mw * 1.4 / t, my, mw * 0.6 / t, mh * 0.34, WHITE, 0.55); }
    if (who === 'cheeky') plate(o.x + mw * 0.2, my - mh * 0.7, mw * 0.22, mh * 0.6, 0xf0788c, 0.55);
    for (const e of extras.slice(from)) e.push(1);
    return { who, eyes, hw: big * 0.86, hh: big * 0.86, rim: big * 0.14, f: seen[0].s, mouth: [o.x, my], w: mw, h: Math.min(1.8, o.h * 0.115), g: mouth.s, z: seen[0].z, k: Math.max(0.75, Math.min(1.4, k)), ball: WHITE, lid, brow: light(wall) < 0.3 ? trim2 === wall || light(trim2) < 0.4 ? WHITE : trim2 : INK, lip, smile: 0.62 * k, bare: 0, most,
      heavy: who === 'grumpy' ? 1.9 : 1, full: who === 'vain' ? 1.7 : 1, lash: who === 'vain', tear: who === 'vain' ? INK : undefined, big: who === 'mad' && eyes.length > 1 ? eyes.map((_, i) => (i % 2 ? 0.8 : 1.12)) : undefined };
  });
  const next = (k, side) => { const [id, name, height] = NEXT[(first + k * 3) % NEXT.length], at = wide + 11; return { id, name, x0: side < 0 ? -at - 12 : at, x1: side < 0 ? -at : at + 12, z0: -9, z1: 7, height }; };
  return {
    id: 'random', no, name: person < OWNERS ? `The ${HOW[person]} ${what}` : `${HOW[person]}’s ${what}`, blurb: f.say,
    grid: { x: letters.map((_, i) => X(i + x0)), z: Array.from({ length: nz + 1 }, (_, j) => Z(j + z0)), letters, numbers: Array.from({ length: nz + 1 }, (_, j) => `${j + 1}`), storeys: S, height: H, plate: 0.42 },
    shape,
    look: { bandHeight: 1.6, tints, extras, faces: living },
    floorMass: 0.968,
    taper: 1,
    columns: { inner: { strength: 1, size: 0.7 }, edge: { strength: 1, size: 0.6 }, corner: { strength: 1, size: 0.6 }, mass: 4, use: 0.4, least: 60 },
    rooms: ['Office', 'Tea room', 'Storage', 'Kitchen', 'Library'], hall: 'Lobby',
    facade: { ground: 'glass', upper: 'brick' },
    neighbours: [next(0, -1), next(1, 1)],
    zones: { footprint: { x0: -wide - 3, x1: wide + 3, z0: -deep - 5, z1: deep + 5 } },
    goals: { footprint: { two: 80, three: 90, block: 0.6, pile: 0.5, shock: 75 } },
    sides: { 'z+': 'to the front' },
    prices: { remove: { stair: 600 }, weaken: { column: 250 }, cut: 1000, push: 1300 },
  };
}

/** Will it stand by itself? Plain arithmetic: what hangs over must find a support close by, and no column may work hard. */
export function stands(table) {
  const b = expand(table), S = b.grid.storeys, load = createLoad(b).flow();
  return S >= 5 && S <= 14 && b.bodies.length <= MOST_BODIES && !load.loose.some(Boolean) && !load.use.some((u) => u > 0.6);
}
/** the table of this number, or of the next one that stands: a number of the new kinds that fails takes the next number, which is of an old kind. */
export function randomTable(no) {
  for (let n = no; ; n = n % LAST + 1) { const t = draw(n); if (t && stands(t)) return t; }
}
