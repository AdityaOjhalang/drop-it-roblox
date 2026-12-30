// More kinds of surprise building, for the numbers that can be divided by 7. The same contract as FAMILIES in random.js.
/** a list that is filled with blocks two bays deep: add(first storey, one after the last, x from, x to) */
const pile = () => { const blocks = []; return [blocks, (a, b, x0, x1) => { const o = [a, b, x0, x1, 0, 2]; blocks.push(o); return o; }]; };
const mirror = (blocks, wide) => { for (const b of blocks) [b[2], b[3]] = [wide - b[3], wide - b[2]]; };

export const MORE = {
  giraffe(r) {
    const [blocks, add] = pile(), leg = r.int(2, 3), up = leg + 2, neck = up + r.int(4, 6);
    for (const x of [0, 2, 4, 6]) add(0, leg, x, x + 1);
    const body = add(leg, up, 0, 7); add(up, neck, 6, 7);
    const head = add(neck, neck + 2, 6, 8);
    if (r.yes()) mirror(blocks, 8);
    return { bay: [4.5, 4.5], blocks, what: 'Giraffe', say: 'It can see your balcony. It has seen everything.', deco(d) { d.face(head); d.ears(head); d.dots(body); } };
  },
  snowman(r) {
    const [blocks, add] = pile(), a = r.int(2, 3), b = a + 1 + r.int(2, 3), c = b + 1 + r.int(2, 3), wide = r.yes() ? 1 : 0; // wide: a thicker neck
    add(0, a, 0, 7); add(a, a + 1, 2, 5);
    const belly = add(a + 1, b, 1, 6); add(b, b + 1, 3 - wide, 4 + wide);
    const head = add(b + 1, c, 2, 5);
    return { bay: [4.5, 4.5], blocks, what: 'Snowman', say: 'It was meant to be gone by spring.', deco(d) { d.face(head); d.hat(head); d.buttons(belly); } };
  },
  teapot(r) {
    const [blocks, add] = pile(), high = r.int(4, 5), top = 1 + high, all = 10;
    add(0, 1, 3, 6); const body = add(1, top, 2, 7);
    add(2, 3, 0, 2); add(3, top - 1, 0, 1); add(top - 1, top, 0, 2); // the handle, with a hole
    add(2, 3, 7, 8); add(3, 4, 7, 9); add(4, 5, 8, 9); add(5, 6, 8, 10); // the spout
    add(top, top + 1, 3, 6); add(top + 1, top + 2, 4, 5);
    if (r.yes()) mirror(blocks, all);
    return { bay: [4.5, 4.5], blocks, what: 'Teapot', say: 'Nobody has dared to lift it and pour.', deco(d) { d.face(body); } };
  },
  crab(r) {
    const [blocks, add] = pile(), leg = r.int(1, 2), top = leg + 3, wide = r.int(0, 1) * 2 + 5, all = wide + 6, claw = top + r.int(0, 1);
    for (let x = 0; x < wide; x += 2) add(0, leg, 3 + x, 4 + x);
    const body = add(leg, top, 3, 3 + wide);
    for (const [a, b] of [[1, 3], [1, 2], [0, 3], [0, 1], [2, 3]].map((o, k) => [o, k])) {
      const [y0, y1] = [[leg + 1, leg + 2], [leg + 2, claw + 1], [claw + 1, claw + 2], [claw + 2, claw + 3], [claw + 2, claw + 3]][b];
      add(y0, y1, a[0], a[1]); add(y0, y1, all - a[1], all - a[0]);
    }
    return { bay: [4, 4.5], blocks, what: 'Crab', say: 'The front door is at the side. So is everything else.', deco(d) { d.face(body, true); } };
  },
  octopus(r) {
    const [blocks, add] = pile(), n = r.int(4, 5), leg = r.int(2, 4), wide = n * 2 - 1, high = leg + r.int(2, 3);
    for (let k = 0; k < n; k++) add(0, leg, k * 2, k * 2 + 1);
    const head = add(leg, high, 0, wide), dome = add(high, high + 2, 1, wide - 1), top = add(high + 2, high + 3, 2, wide - 2);
    return { bay: [4.5, 4.5], blocks, what: 'Octopus', say: 'Eight legs were planned. Then the money ran out.', deco(d) { d.face(r.yes() ? head : dome, true); d.hat(top); } };
  },
  rocket(r) {
    const [blocks, add] = pile(), fin = r.int(2, 3), high = r.int(6, 8), w = r.yes() ? 3 : 5;
    add(0, fin, 0, 1); add(0, fin, 1 + w, 2 + w); add(0, 1, 1, 1 + w);
    const body = add(1, high, 1, 1 + w); if (w > 3) add(high, high + 2, 2, w);
    const y = w > 3 ? high + 2 : high, m = (w + 1) / 2; add(y, y + 3, m, m + 1);
    return { bay: [4.5, 4.5], blocks, what: 'Rocket', say: 'The countdown stopped at four, for lunch, in 1974.', deco(d) { d.face(body); } };
  },
  duck(r) {
    const [blocks, add] = pile(), high = r.int(3, 4), top = 1 + high, wide = r.int(6, 7), neck = r.int(0, 1);
    add(0, 1, 3, 4); add(0, 1, 5, 6);
    const body = add(1, top, 1, 1 + wide); if (neck) add(top, top + 1, 2, 3);
    const y = top + neck, head = add(y, y + 3, 1, 4); add(y + 1, y + 2, 0, 1);
    add(top, top + 1, wide - 1, wide + 1); add(top + 1, top + 2, wide, wide + 1);
    if (r.yes()) mirror(blocks, 1 + wide);
    return { bay: [4.5, 4.5], blocks, what: 'Duck', say: 'It is waiting for bread. Please do not feed the building.', deco(d) { d.face(head); d.dots(body); } };
  },
  cactus(r) {
    const [blocks, add] = pile(), a = r.int(2, 4), b = a + r.int(2, 3), high = b + r.int(4, 5);
    const trunk = add(0, high, 2, 4);
    add(a, a + 1, 0, 2); add(a + 1, a + r.int(3, 4), 0, 1);
    add(b, b + 1, 4, 6); add(b + 1, b + r.int(3, 4), 5, 6);
    if (r.yes()) mirror(blocks, 6);
    return { bay: [4.5, 4.5], blocks, what: 'Cactus', say: 'Free hugs on Sundays.', deco(d) { d.face([high - 4, high, trunk[2], trunk[3], 0, 2]); d.hat(trunk); } };
  },
};
