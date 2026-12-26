// How the house tears, for the eye only: torn floor edges with bars and flaps, strips of the front that hang by their top and
// swing, beams that hang by one end, the uneven sinking of the bays, and what the pile is made of. Everything is worked out
// from the run and the tick alone, so the same moment always gives the same picture: pause, back and slow motion included.
// It moves nothing that counts: src/sim decides the fall and the stars.
import * as THREE from 'three';
import { seeded, raw } from './geo.js';
import { bars, brick, clump, crumple, gravel, heap, plate, rock, section, stub } from './pieces.js';

const LINKS = 3, UP = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0), Z = new THREE.Vector3(0, 0, 1);
const soft = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** red: for a street, which bodies belong to a brick house (the others are concrete). kind: 'concrete' | 'brick' | 'office' | 'steel'; detail 1 = all, 0.35 = phone; first: its first row in the table of poses; ring: a round building, its floors are wedges */
export function createBreak(list, kind, detail, first, red = null, ring = null) {
  const redStrip = (n) => red && n % 4 === 3;
  const N = list.length, slabs = [...list.keys()].filter((i) => list[i].kind === 'slab'), rim = new Map(slabs.map((i, k) => [i, first + k]));
  const strips = Math.round(4 + 4 * detail), beams = Math.round(3 + 5 * detail), stripRow = first + slabs.length, beamRow = stripRow + strips * LINKS;
  const top = Math.max(...list.map((b) => b.storey)), wide = Math.max(...slabs.map((i) => Math.abs(list[i].pos[0]) + list[i].size[0] / 2)), deep = Math.max(...slabs.map((i) => Math.abs(list[i].pos[2]) + list[i].size[2] / 2));
  const LINK = kind === 'steel' ? 2.6 : kind === 'office' ? 1.9 : 1.6; // length of one link of a hanging strip
  let hung = [], beamed = [];

  // ---------------- the bays sink unevenly: a slow wave through the house and two torn lines, more the further it has dropped
  const lr = seeded(3021), line = [0, 1].map(() => ({ at: lr(0.6, -0.6) * wide, slant: lr(0.35, -0.35), by: lr(0.7, 0.35) * (lr() < 0.5 ? -1 : 1) }));
  const most = { concrete: 0.55, round: 0.4, brick: 1.05, office: 0.6, steel: 0.7 }[kind];
  const sway = list.map((b) => {
    const [x, y, z] = b.pos, torn = line.reduce((s, l) => s + (x + l.slant * y + Math.sin(y * 0.9 + l.at) * 1.2 > l.at ? l.by : 0), 0);
    const wave = Math.sin(x * 0.31 + y * 0.11 + 1) * 0.5 + Math.sin(z * 0.37 - y * 0.17 + 2) * 0.35 + torn * 0.6, own = Math.min(1, (top - b.storey) / 3); // the roof stays with its body, so that its height tells the truth
    return { down: -most * own * Math.min(1, Math.max(0, 0.5 + wave * 0.5)), rx: 0.055 * own * Math.sin(z * 0.4 + y * 0.23 + torn * 3), rz: 0.07 * own * Math.sin(x * 0.33 + y * 0.19 + torn * 4) };
  });
  const e = new THREE.Euler(), q = new THREE.Quaternion(), q1 = new THREE.Quaternion(), turn = new THREE.Quaternion(), v = new THREE.Vector3(), w = new THREE.Vector3();
  /** changes pos and quat of a body in the air; hold 0..1 takes it back as the body comes to rest */
  function sag(i, drop, pos, quat, hold) {
    const s = sway[i], k = soft(0.8, 9, drop) * (1 - hold) * soft(0.6, 4, pos[1]);
    if (k <= 0) return;
    pos[1] += s.down * k;
    quat.multiply(q.setFromEuler(e.set(s.rx * k, 0, s.rz * k)));
  }

  // ---------------- shapes, made once
  const whole = kind;
  const stone = kind === 'brick' ? 'brickHeap' : 'broken', metal = kind === 'steel' ? 'beltSteel' : kind === 'office' ? 'alu' : 'rust', skin = { concrete: 'broken', round: 'broken', brick: 'brickHeap', office: 'panel', steel: 'skySteel' }[kind];
  const put = (geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => geo.applyMatrix4(new THREE.Matrix4().compose(v.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz, 'YXZ')), new THREE.Vector3(1, 1, 1)));

  /** the torn edge of a floor: teeth, bars hanging out of it and a flap or two that hang on the bars */
  function rimParts(i, add) {
    if (ring) return wedgeRim(i, add);
    const b = list[i], r = seeded(700 + i * 13), [sx, sy, sz] = b.size, row = rim.get(i);
    const to = (geo, side, u, y, out, tilt = 0, roll = 0) => {
      // side 0..3: z+, x+, z-, x-; the piece looks along +z
      const turn = side * Math.PI / 2, half = side % 2 ? sx / 2 : sz / 2;
      put(geo, u, y, out, tilt, 0, roll); put(geo, 0, 0, half, 0, 0, 0); put(geo, b.pos[0], b.pos[1], b.pos[2], 0, turn, 0);
      return geo;
    };
    for (let side = 0; side < 4; side++) {
      const len = side % 2 ? sz : sx, outer = Math.abs([b.pos[2], b.pos[0]][side % 2] * (side < 2 ? 1 : -1) + (side % 2 ? sx : sz) / 2) > (side % 2 ? wide : deep) - 0.6;
      const n = Math.round(len / (outer ? 0.95 : 1.8) * (0.4 + 0.6 * detail));
      for (let k = 0; k < n; k++) add('broken', raw(to(rock(r, r(0.75, 0.3), 0.6), side, ((k + r()) / n - 0.5) * len, r(0.05, -0.2) * sy, r(0.22, -0.08), r(0.5), r(0.4, -0.4)), 'broken', { bd: row }));
      for (let k = 0; k < (outer ? 3 : 1) * detail; k++) add('rust', raw(to(bars(r, 3, r(1.1, 0.5), [0, -0.15, 1], 0.7, 0.45), side, r(0.45, -0.45) * len, 0, 0.05), 'rust', { bd: row }));
      if (r() < (outer ? 0.75 : 0.2)) {
        const a = r(1.9, 0.9), d = r(1.5, 0.8), tilt = r(1.15, 0.45), u = r(0.3, -0.3) * len;
        add('broken', raw(to(plate(r, a, d, sy * 0.7, 0.35), side, u, -Math.sin(tilt) * d * 0.55, 0.12 + Math.cos(tilt) * d * 0.5, tilt, r(0.25, -0.25)), 'broken', { bd: row }));
        if (red ? red[i] : kind === 'brick') add('brickHeap', raw(to(clump(r, 4, 5), side, u + r(0.8, -0.8), -Math.sin(tilt) * d - 0.4, 0.35, 0.2, r(0.5, -0.5)), 'brickHeap', { bd: row }));
      }
    }
  }
  /** the same for a wedge: along its outer and inner arc and its two straight sides */
  function wedgeRim(i, add) {
    const b = list[i], r = seeded(700 + i * 13), sy = b.size[1], row = rim.get(i), w = Math.PI / ring.axes, mid = (b.axis * 2 + 1) * w, { radius: R, inside: I } = ring;
    // u 0..1 along the edge -> where, and the direction that looks out
    const edges = [[R * w * 2, (u) => [R, mid + (u * 2 - 1) * w, 0]], [I * w * 2, (u) => [I, mid + (u * 2 - 1) * w, Math.PI]], [R - I, (u) => [I + u * (R - I), mid + w, Math.PI / 2]], [R - I, (u) => [I + u * (R - I), mid - w, -Math.PI / 2]]];
    edges.forEach(([len, at], side) => {
      const outer = side === 0, to = (geo, u, y, out, tilt = 0, roll = 0) => { const [d, a, more] = at(u); put(geo, 0, y, out, tilt, 0, roll); return put(geo, Math.cos(a) * d, b.pos[1], Math.sin(a) * d, 0, Math.PI / 2 - a - more, 0); };
      const n = Math.round(len / (outer ? 0.95 : 1.6) * (0.4 + 0.6 * detail));
      for (let k = 0; k < n; k++) add('broken', raw(to(rock(r, outer ? r(0.5, 0.18) : r(0.75, 0.3), 0.6), (k + r()) / n, outer ? -sy * r(0.62, 0.4) : r(0.05, -0.2) * sy, outer ? r(0.02, -0.2) : r(0.2, -0.1), r(0.5), r(0.4, -0.4)), 'broken', { bd: row }));
      for (let k = 0; k < (outer ? 5 : 2) * detail; k++) add('rust', raw(to(bars(r, 3, r(1.1, 0.5), [0, -0.15, 1], 0.7, 0.45), r(0.95, 0.05), outer ? -sy * 0.45 : 0, outer ? -0.1 : 0.05), 'rust', { bd: row }));
      if (r() < (outer ? 0.4 : 0.3)) { const d = r(1.5, 0.8), tilt = r(1.15, 0.45); add('broken', raw(to(plate(r, r(2.3, 1), d, sy * 0.6, 0.35), r(0.8, 0.2), -Math.sin(tilt) * d * 0.55 - (outer ? sy * 0.5 : 0), (outer ? -0.25 : 0.12) + Math.cos(tilt) * d * 0.5, tilt, r(0.25, -0.25)), 'broken', { bd: row })); }
    });
  }
  /** link k of a hanging strip: it hangs from its own top edge, -y is down, +z is outside */
  function linkParts(n, k, add) {
    const kind = red ? (redStrip(n) ? 'brick' : 'concrete') : whole;
    const r = seeded(4000 + n * 31 + k), row = stripRow + n * LINKS + k, W = (kind === 'brick' ? r(3, 2.1) : r(2.4, 1.5)) * (k === 2 ? 0.7 : 1), t = (g, m) => add(m, raw(g, m, { bd: row }));
    if (kind === 'brick') { t(put(clump(r, Math.round(W / 0.43), 10, 1.2), 0, -LINK / 2, 0), 'brickHeap'); t(put(bars(r, 2, 0.8, [0, -1, 0], 0.1, 0.3), 0, -LINK * 0.8, 0), 'rust'); }
    else if (kind === 'concrete' || kind === 'round') {
      t(put(plate(r, W, LINK * 0.7, 0.2, 0.3), 0, -LINK * 0.5, 0, Math.PI / 2), 'broken');
      for (const x of [-0.6, -0.2, 0.25, 0.6]) t(put(bars(r, 1, LINK * 1.1, [0, -1, 0], 0, 0.16), x * W * 0.6, 0.1, 0), 'rust');
      if (k === 1 && kind === 'concrete') t(put(clump(r, 4, 5), 0, -LINK * 0.55, 0.16), 'pileBrick');
    } else {
      // thin posts that bend, with torn panels between them
      for (const x of [-0.5, 0, 0.5]) t(put(section(r, LINK * 1.02, 0.13, 0.12), x * W, -LINK / 2, 0, 0, 0, Math.PI / 2), metal);
      for (const y of [0.05, 0.55]) t(put(section(r, W * 1.05, 0.12, 0.14), 0, -LINK * y, 0), metal);
      t(put(crumple(r, W * 0.46, LINK * 0.42, 0.12), -W * 0.25, -LINK * 0.28, 0.03, Math.PI / 2), skin);
      if (r() < 0.7) t(put(crumple(r, W * 0.44, LINK * 0.36, 0.16), W * 0.25, -LINK * 0.76, 0.03, Math.PI / 2), skin);
    }
  }
  /** a beam that hangs by the end at the origin and points along +x */
  function beamParts(n, add) {
    const r = seeded(5200 + n * 17), row = beamRow + n, L = r(4.6, 2.8), t = (g, m) => add(m, raw(g, m, { bd: row }));
    if (kind === 'steel') { t(put(section(r, L * 1.4, 0.45, 0.5), L * 0.7, 0, 0), 'beltSteel'); return; }
    t(put(stub(r, L, kind === 'brick' ? 0.32 : 0.42, 0.34), L / 2 + 0.3, 0, 0), 'broken');
    t(bars(r, 4, 0.7, [1, 0, 0], 0, 0.25), 'rust'); t(put(bars(r, 4, 0.9, [1, 0, 0], 0.5, 0.5), L + 0.25, 0, 0), 'rust');
    t(put(rock(r, 0.5), L * 0.55, 0.22, 0), stone);
  }

  /** six mixtures for the pile in a bay of 6 x 4.2 m: material -> geometries. Every building has its own */
  function mixtures(like = kind) {
    return Array.from({ length: 6 }, (_, n) => {
      const r = seeded(6100 + n * 41), out = {}, t = (m, g) => (out[m] ??= []).push(g), D = (k) => (ring && !k ? 0 : Math.max(1, Math.round(k * (0.35 + 0.65 * detail))));
      const fines = heap(r, 5.6, 4.4, r(1.0, 0.65)), lie = (g, up = 0.05, tilt = 0.45) => { const x = r(2.6, -2.6), z = r(1.9, -1.9); return put(g, x, fines.high(x, z) + up, z, r(tilt, -tilt), r(6.28), r(tilt, -tilt)); };
      t(like === 'brick' ? 'brickRubble' : 'broken', fines.geo);
      t('broken', gravel(r, 6.4, 5, D(48), 0.17, (x, z) => Math.max(0, fines.high(x, z))));
      const some = { // plates, stubs, lumps, clumps, bricks, bars, steel, sheets
        concrete: [3, 3, 7, 2, 12, 5, 0, 0], round: [4, 3, 9, 0, 0, 6, 0, 0], brick: [1, 1, 3, 6, 34, 2, 0, 0], office: [3, 2, 6, 0, 0, 5, 2, 4], steel: [1, 1, 3, 0, 0, 3, 7, 6],
      }[like];
      for (let k = 0; k < some[0]; k++) t('broken', lie(plate(r, r(2.1, 0.9), r(1.5, 0.7), r(0.3, 0.16), 0.38), 0.14, 0.6));
      for (let k = 0; k < some[1]; k++) { const L = r(2.6, 1.1), g = stub(r, L, r(0.42, 0.3), r(0.4, 0.28)); const x = r(2, -2), z = r(1.5, -1.5), a = r(6.28), l = r(0.4, -0.15), y = fines.high(x, z) + 0.2; t('broken', put(g, x, y, z, 0, a, l)); t('rust', put(bars(r, 3, 0.7, [1, 0, 0], 0.3, 0.5), x + Math.cos(a) * L / 2, y + Math.sin(l) * L / 2, z - Math.sin(a) * L / 2, 0, a, 0)); }
      for (let k = 0; k < D(some[2]); k++) t('broken', lie(rock(r, r(0.95, 0.3)), 0.08, 1));
      const bricks = like === 'brick' ? 'brickHeap' : 'pileBrick';
      for (let k = 0; k < D(some[3]); k++) t(bricks, lie(put(clump(r, 3 + (r(3) | 0), 3 + (r(4) | 0)), 0, 0, 0, Math.PI / 2 - r(0.5)), 0.14, 0.4));
      for (let k = 0; k < D(some[4]); k++) t(bricks, lie(brick(r, 1.3), 0.05, 0.9));
      for (let k = 0; k < D(some[5]); k++) t('rust', lie(bars(r, 3, r(1.9, 0.8), [0.8, r(0.7, 0.1), 0.2], 0.7, 0.6), 0.05, 0.3));
      for (let k = 0; k < D(some[6]); k++) t(metal, lie(section(r, r(3.4, 1.5), r(0.34, 0.16), 0.7), 0.25, 0.35));
      for (let k = 0; k < D(some[7]); k++) t(skin, lie(crumple(r, r(1.8, 0.8), r(1.2, 0.5), 0.3), 0.22, 0.6));
      return out;
    });
  }

  // ---------------- which places tear: those that travel longest through the air, spread over the faces and the height
  function plan(run) {
    const r = seeded(811), end = run.pose(run.ticks), found = [];
    for (const i of slabs) {
      const b = list[i], o = i * 7, fall = b.pos[1] - end[o + 1];
      if (fall < 2 || b.storey === top) continue;
      if (ring) { found.push({ i, side: b.axis, worth: Math.min(fall, 24) + 6 * Math.sin((b.axis + 0.5) * 2 * Math.PI / ring.axes) + r(9) }); continue; }
      const faces = [];
      if (b.pos[2] + b.size[2] / 2 > deep - 0.6) faces.push(0); if (b.pos[0] + b.size[0] / 2 > wide - 0.6) faces.push(1);
      if (b.pos[2] - b.size[2] / 2 < 0.6 - deep) faces.push(2); if (b.pos[0] - b.size[0] / 2 < 0.6 - wide) faces.push(3);
      for (const side of faces) found.push({ i, side, worth: Math.min(fall, 24) + (side === 0 ? 7 : side === 2 ? -6 : 0) + r(9) });
    }
    found.sort((a, b) => b.worth - a.worth);
    const chosen = [];
    for (const f of found) {
      if (chosen.length >= strips + beams) break;
      if (chosen.some((c) => c.i === f.i || (c.side === f.side && Math.hypot(...[0, 1, 2].map((n) => list[c.i].pos[n] - list[f.i].pos[n])) < 6.5))) continue;
      chosen.push(f);
    }
    chosen.forEach((c) => { const b = list[c.i], half = c.side % 2 ? b.size[0] / 2 : b.size[2] / 2; c.yaw = c.side * Math.PI / 2; c.at = new THREE.Vector3(r(0.25, -0.25) * (c.side % 2 ? b.size[2] : b.size[0]), -b.size[1] / 2, half + 0.12).applyAxisAngle(UP, c.yaw);
      if (ring) { const a = (b.axis + 0.5 + r(0.25, -0.25)) * 2 * Math.PI / ring.axes, d = ring.radius + 0.12; c.yaw = Math.PI / 2 - a; c.at.set(Math.cos(a) * d - b.pos[0], -b.size[1] / 2, Math.sin(a) * d - b.pos[2]); }
      c.wait = r(40, 6); c.own = r(6.28); c.lie = r(0.5, -0.5); });
    // every third one is a beam
    beamed = chosen.filter((_, k) => k % 3 === 1).slice(0, beams); hung = chosen.filter((_, k) => k % 3 !== 1).slice(0, strips);
    // in a street a strip of bricks hangs only from the brick house
    if (red) hung = Array.from({ length: strips }, (_, n) => hung.find((c) => !c.used && red[c.i] === redStrip(n) && (c.used = true)));
  }

  const hide = (data, row) => data.fill(0, row * 16, row * 16 + 16);
  const write = (data, row, p, a, dust) => { const o = row * 16; data[o] = p.x; data[o + 1] = p.y; data[o + 2] = p.z; data[o + 3] = 1; data[o + 4] = a.x; data[o + 5] = a.y; data[o + 6] = a.z; data[o + 7] = a.w; data[o + 8] = data[o + 9] = data[o + 10] = 0; data[o + 11] = 1; data[o + 12] = 0; data[o + 13] = dust; data[o + 14] = data[o + 15] = 0; };

  /** went: the tick each body began to give way (-1: it stands), hit: the tick it broke on the pile (-1: not yet) */
  function pose(tick, run, data, went, hit) {
    const a = Math.max(0, Math.floor(tick) - 2), pa = run.pose(a), pb = run.pose(Math.min(run.ticks, a + 2));
    for (const [i, row] of rim) {
      // the edge shows its teeth a moment after the floor gave way, each at its own time
      if (went[i] < 0 || hit[i] >= 0 || tick < went[i] + (i * 37) % 31) { hide(data, row); continue; }
      data.copyWithin(row * 16, i * 16, i * 16 + 16);
      data[row * 16 + 11] = 1;
    }
    const each = (c, parts, from, make) => {
      const start = c && went[c.i] + c.wait;
      if (!c || went[c.i] < 0 || tick < start) { for (let k = 0; k < parts; k++) hide(data, from + k); return; }
      const o = c.i * 16, down = hit[c.i] >= 0 ? soft(0, 26, tick - hit[c.i]) : 0, src = hit[c.i] >= 0 ? (c.i + N) * 16 : o;
      turn.set(data[src + 4], data[src + 5], data[src + 6], data[src + 7]);
      w.copy(c.at).applyQuaternion(turn); w.x += data[src]; w.y += data[src + 1]; w.z += data[src + 2];
      make({ p: w, turn, since: (tick - start) / 60, speed: Math.min(26, Math.max(0, (pa[c.i * 7 + 1] - pb[c.i * 7 + 1]) * 30)), down, dust: data[o + 13] });
    };
    hung.forEach((c, n) => each(c, LINKS, stripRow + n * LINKS, (s) => {
      // the air lifts it away from the house, link by link, and it flaps; on the pile it lies down
      const open = soft(0, 0.5, s.since);
      let sum = 0;
      for (let k = 0; k < LINKS; k++) {
        const flap = Math.sin(s.since * (5.2 - k) + c.own - k * 0.9) * (0.06 + s.speed * 0.012);
        sum += open * (0.10 + s.speed * (0.017 + k * 0.006)) + flap * open;
        const angle = sum * (1 - s.down) + (1.42 + c.lie * 0.25) * s.down;
        q1.copy(s.turn).slerp(q.identity(), 0.55).multiply(q.setFromAxisAngle(UP, c.yaw)).multiply(q.setFromAxisAngle(X, -angle)).multiply(q.setFromAxisAngle(Z, c.lie * 0.4 * open));
        if (s.p.y < 0.25) s.p.y = 0.25;
        write(data, stripRow + n * LINKS + k, s.p, q1, s.dust);
        s.p.add(v.set(0, -LINK, 0).applyQuaternion(q1));
      }
    }));
    beamed.forEach((c, n) => each(c, 1, beamRow + n, (s) => {
      // it drops at its loose end, swings past and back
      const hang = (1.15 + c.lie * 0.5) * (1 - Math.exp(-s.since * 1.7) * Math.cos(s.since * 4.2)) * (1 - s.down * 0.95);
      q1.copy(s.turn).slerp(q.identity(), 0.4).multiply(q.setFromAxisAngle(UP, c.yaw + (c.own > 3.14 ? Math.PI : 0) + c.lie * 0.5)).multiply(q.setFromAxisAngle(Z, -hang));
      if (s.p.y < 0.4) s.p.y = 0.4;
      write(data, beamRow + n, s.p, q1, s.dust);
    }));
  }

  return {
    rows: slabs.length + strips * LINKS + beams,
    sag, plan, pose, mixtures,
    clear() { hung = []; beamed = []; },
    /** all shapes that move in the air, as parts for merge() */
    parts(add) { for (const i of slabs) rimParts(i, add); for (let n = 0; n < strips; n++) for (let k = 0; k < LINKS; k++) linkParts(n, k, add); for (let n = 0; n < beams; n++) beamParts(n, add); },
  };
}
