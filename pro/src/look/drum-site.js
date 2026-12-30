// The town round the Drum: a small square with houses close on all sides (job "down"), or a park in the east and an old
// brick vault under the west side (job "vault"). Same form as buildSite in site.js.
import * as THREE from 'three';
import { bar, box, merge, raw, seeded } from './geo.js';
import { sector } from './drum.js';
import { fitUVs } from './site.js';
import { buildTrees, buildSightlines } from './world/trees.js';
import { buildGroundDetails } from './world/ground.js';
import { Quads, emitPerimeterBlock, finalizeTownQuads } from './world/neighbours.js';
import { buildStreetProps } from './world/props.js';
import { buildHorizon, buildSkyline } from './world/distance.js';
import { Fronts, setFrontDetail } from './world/fronts.js';
import { createDust } from './world/dust.js';
import { createKnocks, drumDamage, panesOf } from './drum-damage.js';

const TAU = Math.PI * 2, ROAD = 41; // the four streets round the block begin here

export function* drumSite(M, { detail = 1, trees = detail, building, goal }) {
  setFrontDetail(detail);
  const r = seeded(29), parts = [], group = new THREE.Group(), byGoal = { down: [], vault: [] }, taken = [], roads = [], lawns = [], forGoals = [], R = building.ring.radius;
  const shade = (k = 0.1) => { const c = 1 - r(k); return new THREE.Color(c, c, c).getHex(); };
  const add = (p, into = parts) => into.push(p);
  const slab = (x0, z0, x1, z1, y, m, extra, into = parts) => add(box(x0, y - 0.3, z0, x1, y, z1, m, { skip: [3], ...extra }), into);
  const rod = (a, b, rad, m, extra, into = parts) => add(bar(a, b, rad, m, extra), into);
  const mesh = (list) => {
    const g = new THREE.Group(), mats = new Map();
    for (const p of list) (mats.get(p.m) ?? mats.set(p.m, []).get(p.m)).push(p);
    for (const [m, l] of mats) {
      const geo = merge(l, undefined, detail < 1), o = new THREE.Mesh(geo, M[m]);
      if (l[0].fit) fitUVs(geo, l);
      o.castShadow = !['glass', 'line', 'earth', 'drumPaint'].includes(m); o.receiveShadow = true; o.matrixAutoUpdate = false; g.add(o);
    }
    return g;
  };
  // light things in the yard: a piece of the falling house crushes them or pushes them over. Built of parts that move by themselves
  const things = [], axis = new THREE.Vector3();
  /** parts of a thing, turning round the point p */
  const loose = (list, p) => { const inner = mesh(list), o = new THREE.Group(); inner.position.set(...p.map((v) => -v)); o.position.set(...p); o.add(inner); group.add(o); return { o, p, lean: (k, way, angle, shift, y = 0) => { o.quaternion.setFromAxisAngle(axis.set(way[1], 0, -way[0]), angle * k); o.position.set(p[0] + way[0] * shift * k, p[1] + y * k, p[2] + way[1] * shift * k); } }; };
  const only = (object, goals) => { object.userData.goals = goals; group.add(object); forGoals.push(object); };

  // ---------------- the ground: streets round the block, pavements, the worn yard round the Drum
  slab(-400, -400, 400, 400, -0.06, 'earth');
  slab(-ROAD, -ROAD, ROAD, ROAD, 0, 'paving', { t: 0xc8c3b8 });
  add(raw(sector(0.1, 20.4, 0, TAU, [-0.2, -0.2], [0.015, 0.015], 96, 'to'), 'lot', { t: 0xd9d6cc }));
  add(raw(sector(20.4, 20.75, 0, TAU, [-0.1, -0.1], [0.12, 0.12], 96, 'tio'), 'stone', { t: 0xc9c2b2 }));
  for (const [x0, z0, x1, z1, axis] of [[-200, ROAD, 200, ROAD + 9, 'x'], [-200, -ROAD - 9, 200, -ROAD, 'x'], [ROAD, -200, ROAD + 9, 200, 'z'], [-ROAD - 9, -200, -ROAD, 200, 'z']]) {
    slab(x0, z0, x1, z1, axis === 'x' ? 0.02 : 0.026, 'asphalt');
    roads.push({ x0, x1, z0, z1, axis, y: 0.02, curbY: 0.13 });
    for (let u = -118; u < 118; u += 6) if (Math.abs(Math.abs(u + 1) - ROAD - 4) > 8) axis === 'x' ? slab(u, z0 + 4.4, u + 2.6, z0 + 4.55, 0.034, 'line', { t: shade(0.2) }) : slab(x0 + 4.4, u, x0 + 4.55, u + 2.6, 0.034, 'line', { t: shade(0.2) });
  }
  // the way in, from the corner of two streets to the round house
  { const k = Math.SQRT1_2, at = (u, v) => [u * k - v * k, u * k + v * k];
    add({ k: 'box', c: [(20.3 + 57) / 2 * k, -0.13, (20.3 + 57) / 2 * k], s: [57 - 20.3, 0.3, 7], ry: -TAU / 8, m: 'lot', t: 0xcfccc2 });
    for (let u = 22; u < 55; u += 4) { const [x, z] = at(u, 0); add({ k: 'box', c: [x, 0.024, z], s: [2, 0.012, 0.12], ry: -TAU / 8, m: 'line', skip: [3], t: shade(0.3) }); }
    // the ticket hut on its island, with two barriers
    let into = parts;
    const put = (u, v, y0, y1, long, wide, m, extra) => { const [x, z] = at(u, v); add({ k: 'box', c: [x, (y0 + y1) / 2, z], s: [long, y1 - y0, wide], ry: -TAU / 8, m, ...extra }, into); };
    const low = [], mid = [], roof = [], [hx, hz] = at(24.8, 0);
    put(24.6, 0, 0, 0.17, 5.4, 1.9, 'stone', { t: 0xd2ccbd });
    into = low; put(24.8, 0, 0.17, 1.15, 2.3, 1.5, 'paintflat', { t: 0xd8a02a }); into = mid; put(24.8, 0, 1.15, 2.15, 2.2, 1.4, 'neighbourGlass');
    for (const du of [-1.1, 0, 1.1]) for (const dv of [-0.7, 0.7]) put(24.8 + du, dv, 1.1, 2.2, 0.08, 0.08, 'enamel', { t: 0xf0ead8 });
    into = roof; put(24.8, 0, 2.15, 2.6, 2.7, 1.9, 'yellow');
    for (const [w, out, turn] of [[1.8, 1.36, 0], [2.6, 0.96, 1], [2.6, 0.96, -1]]) { const [x, z] = at(24.8, 0); add(raw(new THREE.PlaneGeometry(w, 0.42).translate(0, 2.375, out).rotateY(TAU / 8 + turn * TAU / 4).translate(x, 0, z), 'drumHut'), roof); } put(24.8, 0, 2.6, 2.7, 2.9, 2.1, 'frame');
    { const a = loose(low, [hx, 0.17, hz]), b = loose(mid, [hx, 1.15, hz]), c = loose(roof, [hx, 2.15, hz]);
      things.push({ at: [hx, hz], reach: 1.5, high: 2.7, put(k, way) { a.lean(k, way, 0.16, 0.45); a.o.scale.y = 1 - 0.55 * k; b.lean(k, way, 0.3, 0.9, -0.5); b.o.scale.y = 1 - 0.93 * k; c.lean(k, way, 0.42, 1.25, -1.42); } }); }
    for (const s of [-1, 1]) {
      into = []; put(22.6, s * 0.7, 0.17, 1.15, 0.34, 0.34, 'yellow');
      const [x, z] = at(22.6, s * 0.7), [X, Z] = at(22.6, s * 3.6), up = s > 0 ? 0 : 2.4;
      for (let j = 0; j < 6; j++) { const p = (t) => [x + (X - x) * t * (up ? 0.55 : 1), 1.05 + up * t, z + (Z - z) * t * (up ? 0.55 : 1)]; rod(p(j / 6), p((j + 1) / 6), 0.05, 'paintflat', { t: j % 2 ? 0xc23a2b : 0xf2eee2 }, into); }
      const post = loose(into, [x, 0.17, z]), [mx, mz] = at(22.6, s * 1.9);
      things.push({ at: [mx, mz], reach: 1.3, high: up ? 2.2 : 1.2, put(k, way) { post.lean(k, way, 1.42, 0.5); } });
    } }

  // ---------------- the houses beside it: a row of three on each side, close
  function row(n, into) {
    const along = n.x1 - n.x0 > n.z1 - n.z0 ? 'x' : 'z', from = along === 'x' ? n.x0 : n.z0, len = (along === 'x' ? n.x1 - n.x0 : n.z1 - n.z0) / 3, f = new Fronts();
    for (let k = 0; k < 3; k++) {
      const [x0, x1, z0, z1] = along === 'x' ? [from + k * len, from + (k + 1) * len, n.z0, n.z1] : [n.x0, n.x1, from + k * len, from + (k + 1) * len], h = n.height - 1.2 + ((k * 2 + (n.x0 > 0 ? 1 : 0)) % 3) * 0.6;
      const st = Object.assign(f.style((x0 + x1) / 2, (z0 + z1) / 2, h, {}), { bay: 2.5, floor: 2.75, ground: 3.1, balcony: 0, bayWin: false }), end = (s) => (along === 'x' ? (s < 0 ? k === 0 : k === 2) : (s < 0 ? k === 0 : k === 2));
      f.face([x0, z1], [x1, z1], h, st, {}); f.face([x1, z0], [x0, z0], h, st, {}); f.face([x1, z1], [x1, z0], h, st, {}); f.face([x0, z0], [x0, z1], h, st, {});
      // a roof with two slopes; its ends close the gable
      const o = 0.3, ridge = h + 2.7, geo = new THREE.BufferGeometry(), a0 = along === 'x' ? x0 - (end(-1) ? o : 0) : z0 - (end(-1) ? o : 0), a1 = along === 'x' ? x1 + (end(1) ? o : 0) : z1 + (end(1) ? o : 0), b0 = (along === 'x' ? z0 : x0) - o, b1 = (along === 'x' ? z1 : x1) + o, bm = (b0 + b1) / 2, p = (a, b, y) => (along === 'x' ? [a, y, b] : [b, y, a]), pos = [], uv = [], slope = Math.hypot(b1 - bm, ridge - h);
      const face = (pts, t, turn) => { const q = pts.map((v, i) => [v, t[i]]); if (turn !== (along === 'x')) q.reverse(); for (let i = 1; i < q.length - 1; i++) for (const j of [0, i, i + 1]) { pos.push(...q[j][0]); uv.push(...q[j][1]); } };
      face([p(a0, b1, h), p(a1, b1, h), p(a1, bm, ridge), p(a0, bm, ridge)], [[a0, 0], [a1, 0], [a1, slope], [a0, slope]], true);
      face([p(a0, b0, h), p(a1, b0, h), p(a1, bm, ridge), p(a0, bm, ridge)], [[a0, 0], [a1, 0], [a1, slope], [a0, slope]], false);
      face([p(a0, b0, h), p(a0, b1, h), p(a0, bm, ridge)], [[b0, 0], [b1, 0], [bm, slope]], true);
      face([p(a1, b0, h), p(a1, b1, h), p(a1, bm, ridge)], [[b0, 0], [b1, 0], [bm, slope]], false);
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.computeVertexNormals();
      add(raw(geo, (k + (n.z0 > 0 ? 1 : 0)) % 2 ? 'slate' : 'clay', { t: shade(0.15) }), into);
      const c = p((a0 + a1) / 2 + 2.4, bm + 1.3, 0); add(box(c[0] - 0.45, h + 1, c[2] - 0.35, c[0] + 0.45, ridge + 0.9, c[2] + 0.35, 'brick', { t: 0xb8846e }), into);
      for (const s of [-0.2, 0.2]) rod([c[0] + s, ridge + 0.9, c[2]], [c[0] + s, ridge + 1.3, c[2]], 0.11, 'clay', {}, into);
    }
    return f;
  }
  const houses = [];
  for (const n of building.neighbours) {
    const list = [], fronts = row(n, list), g = mesh(list);
    g.add(...fronts.meshes()); yield;
    houses.push({ ...n, panes: panesOf(fronts, []) });
    only(g, n.goals);
    byGoal[n.goals[0]].push({ x0: n.x0, x1: n.x1, z0: n.z0, z1: n.z1 });
  }

  // ---------------- job "vault": its brick back shows in the yard, a gate leads down; in the east lies the park
  {
    const v = building.vault, list = [], brick = { t: 0xc58d74 };
    for (const s of [-1, 1]) for (let x = v.x0; x < v.x1 - 0.1; x += 1.45) { // ribs of the vault, level with the ground, where the yard is worn away
      const inner = Math.sqrt(Math.max(0, (R + 0.5) ** 2 - Math.max(0, Math.abs(x + 0.6)) ** 2)), far = Math.sqrt(Math.max(0, 20.2 ** 2 - x * x));
      if (far - inner > 0.6) add(box(x, 0, s * inner, x + 1.2, 0.05 + r(0.02), s * far, 'brick', { t: shade(0.25) }), list);
    }
    const line = (x0, z0, x1, z1) => { for (let k = 0, n = Math.round(Math.hypot(x1 - x0, z1 - z0) / 1.2); k < n; k += 2) add(box(Math.min(x0 + (x1 - x0) * k / n, x0 + (x1 - x0) * (k + 1) / n) - 0.09, 0, Math.min(z0 + (z1 - z0) * k / n, z0 + (z1 - z0) * (k + 1) / n) - 0.09, Math.max(x0 + (x1 - x0) * k / n, x0 + (x1 - x0) * (k + 1) / n) + 0.09, 0.075, Math.max(z0 + (z1 - z0) * k / n, z0 + (z1 - z0) * (k + 1) / n) + 0.09, 'yellow'), list); };
    line(v.x1, R + 0.7, v.x1, 19.6); line(v.x1, -19.6, v.x1, -R - 0.7);
    // the gate: a low arch of bricks over a stair
    const gx = -17.6, gz = 17.2;
    for (let k = 0; k <= 12; k++) { const a = Math.PI * k / 12, c = Math.cos(a), s = Math.sin(a); add({ k: 'box', c: [gx + c * 1.35, 1.15 + s * 1.35, gz], s: [0.42, 0.46, 1.5], rz: a, ry: 0, m: 'brick', t: brick.t }, list); }
    for (const s of [-1, 1]) add(box(gx + s * 1.35 - 0.24, 0, gz - 0.75, gx + s * 1.35 + 0.24, 1.2, gz + 0.75, 'brick', brick), list);
    add(box(gx - 1.15, 0, gz - 0.5, gx + 1.15, 2.2, gz - 0.4, 'dark'), list);
    for (let k = 0; k < 7; k++) rod([gx - 1.02 + k * 0.34, 0.05, gz + 0.5], [gx - 1.02 + k * 0.34, 1.15 + Math.sqrt(Math.max(0, 1.15 ** 2 - (k * 0.34 - 1.02) ** 2)), gz + 0.5], 0.025, 'steel', {}, list);
    // the park: grass in stripes, a round path, benches of stone
    for (let x = 21, i = 0; x < ROAD - 2.5; x += 3, i++) slab(x, -34, Math.min(ROAD - 2.5, x + 3), 12, 0.05, 'grass', { t: i % 2 ? 0x9db570 : 0xa9bf7a }, list);
    lawns.push({ x0: 21, x1: ROAD - 2.5, z0: -34, z1: 12, y: 0.05 });
    slab(20.6, 11.6, ROAD - 2.5, 12, 0.14, 'stone', {}, list); slab(20.6, -34, 21, 12, 0.14, 'stone', {}, list);
    add(raw(sector(19, 21.6, -0.62, 0.62, [0, 0], [0.055, 0.055], 30, 't').translate(8.5, 0, 0), 'gravel'), list);
    for (const [x, z] of [[34, -8], [35.5, 2]]) { add(box(x - 0.25, 0.42, z - 1, x + 0.25, 0.54, z + 1, 'stone'), list); for (const s of [-0.7, 0.7]) add(box(x - 0.18, 0, z + s - 0.15, x + 0.18, 0.44, z + s + 0.15, 'stone'), list); }
    only(mesh(list), ['vault']);
  }

  // ---------------- a site fence between the houses, open at the way in; a stack of kerbs, a van
  for (const [a0, a1] of [[0.27, 0.36], [0.64, 0.73], [0.77, 0.86]]) {
    const n = Math.round((a1 - a0) * TAU * 21.4 / 2.8);
    for (let k = 0; k < n; k++) {
      const a = (a0 + (a1 - a0) * (k + 0.5) / n) * TAU, ry = -(a + TAU / 4), x = Math.cos(a) * 21.4, z = Math.sin(a) * 21.4, w = (a1 - a0) * TAU * 21.4 / n - 0.12, parts = [], add = (p) => parts.push(p), rod = (p, q, rad, m) => add(bar(p, q, rad, m));
      add({ k: 'box', c: [x, 1.15, z], s: [w, 1.8, 0.004], ry, m: 'mesh', skip: [0, 1, 2, 3] });
      for (const y of [0.25, 2.05]) add({ k: 'box', c: [x, y, z], s: [w, 0.045, 0.045], ry, m: 'galv' });
      for (const s of [-1, 1]) { const px = x + Math.cos(ry) * s * w / 2, pz = z - Math.sin(ry) * s * w / 2; rod([px, 0, pz], [px, 2.1, pz], 0.028, 'galv'); add({ k: 'box', c: [px, 0.07, pz], s: [0.2, 0.14, 0.7], ry, m: 'paving', t: 0x8b867d }); }
      if (k === 1) add({ k: 'box', c: [x + Math.cos(a) * 0.05, 1.25, z + Math.sin(a) * 0.05], s: [2.2, 0.55, 0.02], ry, m: 'siteSign', fit: 'u' });
      const panel = loose(parts, [x, 0, z]), way = [Math.cos(a), Math.sin(a)];
      things.push({ at: [x, z], reach: 1.35, high: 2.1, put(k) { panel.lean(k, way, 1.44, 1.1, 0.1); } });
    }
  }

  // ---------------- the town: closed blocks on the other side of the streets, an open square in front (south-east)
  const walls = new Quads(), roofs = new Quads(), yard = [], aerials = [], acUnits = [], shopSpots = [], cars = [], O = ROAD + 12.5;
  const blocks = [[-30, O, 14, O + 36], [-O - 42, O, -O, O + 36], [-ROAD + 4, -O - 36, ROAD - 4, -O], [-O - 42, -O - 36, -O, -O], [O, -O - 36, O + 42, -O], [-O - 40, -34, -O, 34], [O, -34, O + 40, 14], [-30, O + 48, 60, O + 84], [O + 24, O + 6, O + 64, O + 46], [-O - 42, O + 48, -O, O + 84], [-ROAD + 4, -O - 86, ROAD - 4, -O - 48], [O, -O - 86, O + 42, -O - 48], [-O - 42, -O - 86, -O, -O - 48]];
  for (const [x0, z0, x1, z1] of blocks) {
    slab(x0 - 1.5, z0 - 1.5, x1 + 1.5, z1 + 1.5, 0.1, 'paving', { t: 0xcbc6bc });
    yield* emitPerimeterBlock(walls, roofs, r, x0, z0, x1, z1, { minH: 9, maxH: 13.8, wingDepth: 11, officeChance: 0.1, bldgBoxes: taken, yardTrees: yard, aerials, acUnits, shopSpots });
  }
  slab(O - 34, O - 3, O + 22, O + 34, 0.04, 'grass', { t: 0xa3b975 }); lawns.push({ x0: O - 34, x1: O + 22, z0: O - 3, z1: O + 34, y: 0.04 });
  slab(-200, O - 3.4, 200, O - 1.6, 0.09, 'paving'); slab(O - 3.4, -200, O - 1.6, 200, 0.095, 'paving');
  for (let x = -92; x <= 92; x += 7.4) if (Math.abs(Math.abs(x) - ROAD - 4) > 9) { if (r() < 0.55 && (x < 12 || x > 60)) cars.push([x, ROAD + 7.6, r() < 0.5 ? 0 : Math.PI]); if (r() < 0.55) cars.push([x, -ROAD - 7.6, r() < 0.5 ? 0 : Math.PI]); }
  for (let z = -34; z <= 34; z += 7.4) { if (r() < 0.55) cars.push([-ROAD - 7.6, z, Math.PI / 2]); if (r() < 0.45 && z < 10) cars.push([ROAD + 7.6, z, -Math.PI / 2]); }
  yield;
  group.add(buildHorizon(r, [-215, -215, 215, 215]), buildSkyline(), mesh(parts), finalizeTownQuads(walls, roofs, { key: 'drum-town' }));
  const lamps = [[-36, ROAD - 1.4, 0, 1.4], [-12, ROAD - 1.4, 0, 1.4], [ROAD - 1.4, 6, 1.4, 0], [ROAD - 1.4, -20, 1.4, 0], [-ROAD + 1.4, 20, -1.4, 0], [-ROAD + 1.4, -12, -1.4, 0], [-20, -ROAD + 1.4, 0, -1.4], [16, -ROAD + 1.4, 0, -1.4]];
  yield;
  group.add(buildStreetProps(M, r, { detail, carSpots: cars, lampSpots: lamps, benchSpots: [[-26, 38, Math.PI], [38, 26, -Math.PI / 2]], binSpots: [[-22, 38.6], [38.6, 20], [-38.6, -20]], bikeSpots: [[-38, 26, Math.PI / 2]], shopSpots, aerials, acUnits, excludeBoxes: [...taken, ...byGoal.down] }));

  // ---------------- trees: on the corners of the block and in the square; the park has its own
  const sightlines = buildSightlines(building), zones = Object.values(building.zones).map(({ x0, x1, z0, z1 }) => ({ x0, x1, z0, z1 })), growing = [];
  const plant = function* (spots, shrubSpots, goals, buildings) {
    const t = yield* buildTrees(M, r, { detail: trees, spots, shrubSpots, obstacles: { buildings, roads, zones: goals ? [] : [{ x0: -21, x1: 21, z0: -21, z1: 21 }], sightlines } });
    growing.push(t); goals ? only(t.group, goals) : group.add(t.group);
  };
  const far = [...yard]; for (let k = 0; k < 60; k++) { const a = r(TAU), d = r(170, 100); far.push([Math.cos(a) * d, Math.sin(a) * d, r(1.5, 0.95)]); }
  const shrubs = []; for (let k = 0; k < 16; k++) shrubs.push([O - 30 + r(48), O + 1 + r(28), r(1.2, 0.7)]);
  yield* plant([[-30, 29, 1.1, 'broad'], [-35, 21, 0.95, 'young'], [-24, 35, 1, 'broad'], [-30, -29, 1.15, 'tall'], [-22, -36, 1, 'broad'], [30, -29, 1.05, 'broad'], [36, -36, 1, 'conifer'], [O + 14, O + 4, 1.1, 'broad'], [O - 28, O + 20, 1.2, 'broad'], [O - 12, O + 30, 1.15, 'tall'], [O + 16, O + 26, 1.2, 'broad'], ...far], shrubs, null, [...taken, ...byGoal.down, ...byGoal.vault]);
  yield* plant([[36, -28, 1.15, 'broad'], [31, -31, 0.95, 'young'], [37, -15, 1, 'conifer'], [36.8, 9, 1, 'broad'], [26, -32, 1.05, 'tall']], [[25, -24, 1], [30, -26, 1.1], [38, -4, 0.9]], ['vault'], byGoal.vault);
  yield;
  group.add(buildGroundDetails(M, r, { detail, roads, lawns: lawns.filter((l) => l.x0 > 21.5 || l.x1 > 50), treeBases: growing.flatMap((t) => t.placed), excludeBoxes: [...taken, ...roads, ...byGoal.down] }));

  yield;
  const damage = drumDamage(M, houses), knocks = createKnocks(building, things);
  group.add(damage.group);
  const dust = createDust();
  dust.cover(group);
  group.setDust = group.userData.setDust = dust.set;
  group.shock = group.userData.shock = (x = 0, z = 0, power = 1, time = null) => { for (const t of growing) t.shock(x, z, power, time); };
  group.userData.damage = { setWindows: (n) => damage.setWindows(n), setWallHits: (hits) => damage.setWallHits(hits), pose: (tick) => damage.pose(tick), reset() { damage.reset(); dust.set(0, 0, 1, 0); for (const t of growing) t.reset(); } };
  /** the fall that is shown, and how far: what stands in the way of a piece goes down */
  group.userData.building = building;
  group.userData.setRun = knocks.setRun;
  group.userData.pose = knocks.pose;
  group.userData.knocks = knocks;
  group.userData.setGoal = (g) => { damage.setGoal(g); for (const o of forGoals) o.visible = !o.userData.goals || o.userData.goals.includes(g); };
  group.userData.setGoal(goal);
  yield* damage.prepare();
  return group;
}
