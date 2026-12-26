// The Drum for the eye: an empty multi-storey car park of the 1960s. Round floors with low concrete walls, painted bays,
// the ramp that winds up in the middle, columns with yellow bands, lamps, rust, water marks and a few forgotten carts.
// Everything moves with the body it belongs to. The low walls are cut into short lengths, so that they come off one by one.
import * as THREE from 'three';
import { bar, box, raw, seeded } from './geo.js';
import { canvasTexture } from './materials.js';
import { bars, rock } from './pieces.js';

const TAU = Math.PI * 2, { cos, sin } = Math;

/** a piece of a ring between two radii and two angles; y0 and y1 are the undersides and tops at both ends, so it can climb */
export function sector(r0, r1, a0, a1, lo, hi, n = 8, sides = 'tbioes') {
  const p = [], nn = [], uv = [], at = (r, a, y) => [cos(a) * r, y, sin(a) * r], mix = (v, k) => v[0] + (v[1] - v[0]) * k;
  const quad = (q, normals, t) => { for (const k of [0, 1, 2, 0, 2, 3]) { p.push(...q[k]); nn.push(...normals[k]); uv.push(...t[k]); } };
  const slope = (hi[1] - hi[0]) / ((a1 - a0) * (r0 + r1) / 2), flat = [-sin((a0 + a1) / 2) * -slope, 1, cos((a0 + a1) / 2) * -slope], l = Math.hypot(...flat), up = flat.map((v) => v / l), down = up.map((v) => -v);
  for (let k = 0; k < n; k++) {
    const A = a0 + (a1 - a0) * k / n, B = a0 + (a1 - a0) * (k + 1) / n, ya = mix(lo, k / n), yb = mix(lo, (k + 1) / n), Ya = mix(hi, k / n), Yb = mix(hi, (k + 1) / n), plan = (q) => q.map((v) => [v[0], v[2]]);
    if (sides.includes('t')) { const q = [at(r0, A, Ya), at(r0, B, Yb), at(r1, B, Yb), at(r1, A, Ya)]; quad(q, [up, up, up, up], plan(q)); }
    if (sides.includes('b')) { const q = [at(r0, A, ya), at(r1, A, ya), at(r1, B, yb), at(r0, B, yb)]; quad(q, [down, down, down, down], plan(q)); }
    const na = [cos(A), 0, sin(A)], nb = [cos(B), 0, sin(B)], ia = na.map((v) => -v), ib = nb.map((v) => -v);
    if (sides.includes('o')) quad([at(r1, A, ya), at(r1, A, Ya), at(r1, B, Yb), at(r1, B, yb)], [na, na, nb, nb], [[A * r1, ya], [A * r1, Ya], [B * r1, Yb], [B * r1, yb]]);
    if (sides.includes('i')) quad([at(r0, A, ya), at(r0, B, yb), at(r0, B, Yb), at(r0, A, Ya)], [ia, ib, ib, ia], [[A * r0, ya], [B * r0, yb], [B * r0, Yb], [A * r0, Ya]]);
  }
  for (const [a, k, s, on] of [[a0, 0, -1, 's'], [a1, 1, 1, 'e']]) if (sides.includes(on)) {
    const m = [-sin(a) * s, 0, cos(a) * s], q = [at(r0, a, lo[k]), at(r1, a, lo[k]), at(r1, a, hi[k]), at(r0, a, hi[k])], t = [[r0, lo[k]], [r1, lo[k]], [r1, hi[k]], [r0, hi[k]]];
    if (s < 0) { q.reverse(); t.reverse(); }
    quad(q, [m, m, m, m], t);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nn, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

// ---------------- what is painted or has run down: one picture with 8 x 4 fields
const CELLS = { arrow: 10, park: 11, stain: 12, stain2: 13, tyre: 14, crack: 15, rust: 16, rust2: 17, water: 18, water2: 19, walk: 20, noway: 21, exit: 22, block: 23 };
function paintSheet() {
  const S = 256, t = canvasTexture(S * 8, S * 4, (g) => {
    const r = seeded(1964), cell = (n, draw) => { g.save(); g.beginPath(); g.rect((n % 8) * S, (n >> 3) * S, S, S); g.clip(); g.translate((n % 8) * S, (n >> 3) * S); draw(); g.restore(); };
    /** old paint: small bites out of it */
    const worn = (n) => { g.globalCompositeOperation = 'destination-out'; for (let k = 0; k < n; k++) { g.globalAlpha = r(0.9, 0.3); g.beginPath(); g.ellipse(r(S), r(S), r(7, 1), r(4, 1), r(3), 0, 7); g.fill(); } g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; };
    g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let k = 0; k < 10; k++) cell(k, () => { g.fillStyle = '#f2ecd8'; g.font = '700 250px "Arial Narrow", Arial, sans-serif'; g.fillText(k, S / 2, S * 0.54); worn(90); });
    cell(CELLS.arrow, () => { g.fillStyle = '#f2ecd8'; g.beginPath(); for (const [x, y] of [[128, 8], [196, 112], [148, 112], [148, 248], [108, 248], [108, 112], [60, 112]]) g.lineTo(x, y); g.fill(); worn(110); });
    cell(CELLS.park, () => { g.fillStyle = '#f2ecd8'; g.font = '800 250px Arial, sans-serif'; g.fillText('P', S / 2, S * 0.54); worn(60); });
    const blob = (n, rgb, a, many) => cell(n, () => { for (let k = 0; k < many; k++) { const x = 128 + r(70, -70), y = 128 + r(70, -70), R = r(56, 14), f = g.createRadialGradient(x, y, 0, x, y, R); f.addColorStop(0, `rgba(${rgb},${a})`); f.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = f; g.fillRect(0, 0, S, S); } });
    blob(CELLS.stain, '22,20,17', 0.3, 13); blob(CELLS.stain2, '30,28,24', 0.2, 18);
    cell(CELLS.tyre, () => { for (const x of [62, 194]) { const f = g.createLinearGradient(x - 26, 0, x + 26, 0); f.addColorStop(0, 'rgba(24,23,21,0)'); f.addColorStop(0.5, 'rgba(24,23,21,0.42)'); f.addColorStop(1, 'rgba(24,23,21,0)'); g.fillStyle = f; g.fillRect(x - 26, 0, 52, S); } });
    cell(CELLS.crack, () => { g.strokeStyle = 'rgba(26,24,21,0.85)'; for (let k = 0; k < 4; k++) { let x = 128, y = 128, a = k * 1.6 + r(0.8); g.lineWidth = 3; g.beginPath(); g.moveTo(x, y); for (let i = 0; i < 12; i++) { a += r(0.6, -0.6); x += cos(a) * 11; y += sin(a) * 11; g.lineTo(x, y); } g.stroke(); } });
    // runs that start at the top and fade on their way down
    const run = (n, rgb, a, many, wide) => cell(n, () => { for (let k = 0; k < many; k++) { const x = r(S - 20, 20), w = r(wide, 3), h = r(S, S * 0.3), f = g.createLinearGradient(0, 0, 0, h); f.addColorStop(0, `rgba(${rgb},${a})`); f.addColorStop(0.35, `rgba(${rgb},${a * 0.55})`); f.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = f; for (const s of [1, 0.6, 0.3]) g.fillRect(x - w * s / 2, 0, w * s, h * (0.8 + s * 0.2)); } });
    run(CELLS.rust, '132,62,22', 0.42, 7, 20); run(CELLS.rust2, '118,58,26', 0.36, 11, 13);
    run(CELLS.water, '32,33,28', 0.3, 13, 34); run(CELLS.water2, '46,52,38', 0.26, 17, 26);
    cell(CELLS.walk, () => { g.fillStyle = '#d9a527'; for (let k = -4; k < 8; k++) { g.beginPath(); for (const [x, y] of [[0, 0], [32, 0], [288, 256], [256, 256]]) g.lineTo(x + k * 64 - 64, y); g.fill(); } worn(120); });
    cell(CELLS.noway, () => { g.fillStyle = '#b3372b'; g.beginPath(); g.arc(128, 128, 120, 0, 7); g.fill(); g.fillStyle = '#f2ecd8'; g.fillRect(44, 104, 168, 48); worn(50); });
    cell(CELLS.exit, () => { g.fillStyle = '#1f5b46'; g.fillRect(0, 48, S, 160); g.fillStyle = '#f2ecd8'; g.font = '700 104px Arial, sans-serif'; g.fillText('EXIT', S / 2, 134); worn(50); });
    cell(CELLS.block, () => { g.fillStyle = '#fff'; g.fillRect(0, 0, S, S); worn(60); });
  }, { repeat: false });
  t.anisotropy = 8;
  return t;
}
/** the materials only this house needs. Call it before the materials are patched for moving bodies */
export function drumMaterials(M) {
  const paint = { map: paintSheet(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, roughness: 0.86, vertexColors: true, envMapIntensity: 0.6 };
  M.drumPaint = new THREE.MeshStandardMaterial(paint);
  const board = (w, h, draw) => new THREE.MeshStandardMaterial({ map: canvasTexture(w, h, (g) => { draw(g); const r = seeded(w); for (let i = 0; i < 700; i++) { g.fillStyle = `rgba(70,48,28,${r(0.2)})`; g.fillRect(r(w), r(h), r(6, 1), r(18, 1)); } }, { repeat: false }), roughness: 0.6, vertexColors: true });
  M.drumSign = board(1024, 160, (g) => { g.fillStyle = '#1d3f52'; g.fillRect(0, 0, 1024, 160); g.strokeStyle = '#efe5c6'; g.lineWidth = 6; g.strokeRect(12, 12, 1000, 136); g.fillStyle = '#efe5c6'; g.font = '700 92px "Arial Narrow", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('KETTLEDRUM CAR PARK', 512, 86, 940); });
  M.drumP = board(256, 256, (g) => { g.fillStyle = '#1f5f94'; g.fillRect(0, 0, 256, 256); g.strokeStyle = '#f4efe0'; g.lineWidth = 10; g.strokeRect(14, 14, 228, 228); g.fillStyle = '#f4efe0'; g.font = '800 210px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('P', 128, 140); });
  M.drumHut = board(512, 128, (g) => { g.fillStyle = '#d8a02a'; g.fillRect(0, 0, 512, 128); g.fillStyle = '#22201c'; g.font = '700 84px "Arial Narrow", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('TICKETS', 256, 70); });
  // light that the sunny edge of each floor throws back under the floor above: the round floors are 14 m deep and would be black from outside
  for (const [name, from, glow] of [['drumFloor', 'ceiling', 0.1], ['drumPost', 'column', 0.09]]) {
    const m = M[name] = M[from].clone();
    m.onBeforeCompile = M[from].onBeforeCompile; m.customProgramCacheKey = M[from].customProgramCacheKey;
    m.emissive = new THREE.Color('#fff1dc'); m.emissiveMap = m.map; m.emissiveIntensity = glow;
  }
  return M;
}
/** one field of the sheet on a rectangle. x, y: directions of its right and its upper edge */
function decal(cell, c, x, y, w, h) {
  const g = new THREE.PlaneGeometry(1, 1), X = new THREE.Vector3(...x), Y = new THREE.Vector3(...y), Z = new THREE.Vector3().crossVectors(X, Y), uv = g.attributes.uv, u0 = (cell % 8) / 8, v0 = 1 - ((cell >> 3) + 1) / 4;
  g.applyMatrix4(new THREE.Matrix4().makeBasis(X.clone().multiplyScalar(w), Y.clone().multiplyScalar(h), Z).setPosition(...c));
  g.attributes.normal.array.set([0, 1, 2, 3].flatMap(() => Z.toArray()));
  for (let i = 0; i < 4; i++) uv.setXY(i, u0 + (uv.getX(i) * 0.98 + 0.01) / 8, v0 + (uv.getY(i) * 0.98 + 0.01) / 4);
  return g;
}

export function drumHouse(building, fallsOf) {
  const { ring, spiral, bodies, grid: { levels, height: H, storeys: S, plate: P, letters } } = building, R = ring.radius, IN = ring.inside, EIGHTH = TAU / ring.axes, r = seeded(1964);
  const parts = [], labels = [], members = new Map(), byId = new Map(bodies.map((b, i) => [b.id, i]));
  const grey = (k = 0.1, base = 0xffffff) => new THREE.Color(base).multiplyScalar(1 - r(k)).getHex();
  let on = { f: 0, bd: -1, st: 'slab', id: null };
  const put = (p, more) => { parts.push({ skin: 0, ...p, ...on, ...more }); };
  const pt = (rad, a, y) => [cos(a) * rad, y, sin(a) * rad], out = (a) => [cos(a), 0, sin(a)], along = (a) => [-sin(a), 0, cos(a)], UP = [0, 1, 0], neg = (v) => v.map((x) => -x);
  /** a box that stands along the ring: long along it, thick across it */
  const arc = (rad, a, y0, y1, long, thick, m, extra) => ({ k: 'box', c: pt(rad, a, (y0 + y1) / 2), s: [long, y1 - y0, thick], ry: -(a + TAU / 4), m, ...extra });
  /** painted on a floor: `turn` 0 reads from the middle, 'way' points along the ring */
  const floorPaint = (cell, rad, a, y, w, h, way = false, t, more) => { const x = way ? neg(out(a)) : along(a), z = way ? along(a) : out(a); put(raw(decal(cell, pt(rad, a, y + 0.012), x, z, w, h), 'drumPaint', { t }), { d: 1, ...more }); };
  /** on a wall that looks outward (or inward) */
  const wallPaint = (cell, rad, a, y, w, h, inward = false, t, more) => put(raw(decal(cell, pt(rad, a, y), inward ? along(a) : neg(along(a)), UP, w, h), 'drumPaint', { t }), { d: 1, ...more });
  for (const m of building.members) members.set(m.id, { id: m.id, kind: m.kind, floor: m.storey, body: m.body });

  // ---------------- the ground floor lies on the ground and stays
  for (let a = 0; a < ring.axes; a++) { on = { f: 0, bd: -1, st: 'ground', id: null }; put(raw(sector(0.01, R + 0.4, a * EIGHTH, (a + 1) * EIGHTH, [-0.1, -0.1], [0.03, 0.03], 8, 't'), 'drumFloor', { t: grey(0.08, 0xbab8b0) })); deck(a, 0.03, 0); }

  /** what lies and stands on the floor `f` between axis a and the next, y is its top */
  function deck(a, y, f) {
    const from = a * EIGHTH, roof = f === S, paint = roof ? 0xc9c6bc : 0xffffff;
    // four bays, a line on each side of each, their numbers, a stop kerb
    for (let k = 0; k < 4; k++) {
      const b = from + (k + 0.02) * EIGHTH / 4, mid = from + (k + 0.5) * EIGHTH / 4, no = a * 4 + k + 1;
      put({ k: 'box', c: pt(11.75, b, y + 0.006), s: [4.5, 0.012, 0.11], ry: -b, m: 'line', skip: [3], t: grey(0.35, paint) }, { d: 1 });
      const digits = [...String(no)]; digits.forEach((n, i) => floorPaint(+n, 9.85, mid + (digits.length === 2 ? (i ? 0.027 : -0.027) : 0), y, 0.5, 0.62, false, grey(0.25, paint)));
      if (r() < 0.86) put(arc(13.7, mid, y, y + 0.12, 1.5, 0.16, 'column', { t: grey(0.2, 0xd8c57a) }), { d: 1, skin: r(0.9, 0.2) });
      if (r() < 0.6) floorPaint(r() < 0.5 ? CELLS.stain : CELLS.stain2, 11.6 + r(1, -1), mid, y, r(2.2, 1.2), r(2.4, 1.3));
    }
    // the lane round the ramp: the way to go, worn dark by the tyres
    for (const k of [0.25, 0.75]) floorPaint(CELLS.tyre, 7.5, from + k * EIGHTH, y, 2.4, 2.95, true, 0xffffff);
    if ((a + f) % 2 === 0) floorPaint(CELLS.arrow, 7.5, from + 0.5 * EIGHTH, y, 1.0, 2.3, true, grey(0.2, paint));
    if (r() < 0.45) floorPaint(CELLS.crack, r(12.5, 7), from + r(0.9, 0.1) * EIGHTH, y, 2.6, 2.6);
  }

  bodies.forEach((b, i) => {
    const f = b.storey, a = b.axis * EIGHTH;
    // ---------------- columns: square, turned to the middle, with a head under the floor and worn yellow bands
    if (b.kind === 'column') {
      on = { f, bd: i, st: 'column', id: b.member };
      const [w, h] = b.size, rad = Math.hypot(b.pos[0], b.pos[2]), y = f * H, t = grey(0.08);
      put(arc(rad, a, y, y + h, w, w, 'drumPost', { t }));
      put(arc(rad, a, y + h - 0.22, y + h + 0.01, w + 0.34, w + 0.34, 'drumPost', { t }));
      put(arc(rad, a, y + 0.45, y + 1.15, w + 0.02, w + 0.02, 'yellow', { t: grey(0.2) }));
      for (const dy of [0.62, 0.9]) put(arc(rad, a, y + dy, y + dy + 0.13, w + 0.03, w + 0.03, 'dark'));
      labels.push({ id: b.member, f, b: i, name: `${letters[b.axis]}${rad > 9 ? 2 : 1}`, w: 0.5, pos: pt(rad + w / 2 + 0.012, a, y + 1.72), ry: TAU / 4 - a });
      if (rad > 9 && r() < 0.7) wallPaint(r() < 0.5 ? CELLS.rust2 : CELLS.water, rad + w / 2 + 0.008, a, y + h - 0.95, w, 1.4);
      if (rad < 9 && b.axis % 2) wallPaint(f, rad + w / 2 + 0.01, a, y + 2.3, 0.5, 0.6, false, 0xe8b23a); // the number of the level
      return;
    }
    // ---------------- the ramp: each quarter in short lengths, so that a cut goes through it cleanly
    if (b.kind === 'ramp') {
      const { r0, r1, thick } = spiral, n = 6, from = b.quarter * TAU / 4, base = f * H + b.quarter * H / 4, up = (k) => base + (k / n) * H / 4 + (f ? 0 : thick * (1 - b.quarter / 4));
      on = { f, bd: i, st: 'core', id: b.member };
      for (let k = 0; k < n; k++) {
        const A = from + (k + (k ? 0 : 0.03)) / n * TAU / 4, B = from + (k + 1 - (k === n - 1 ? 0.03 : 0)) / n * TAU / 4, ya = up(k), yb = up(k + 1), mid = (A + B) / 2, y = (ya + yb) / 2, ends = `${k ? '' : 's'}${k === n - 1 ? 'e' : ''}`;
        put(raw(sector(r0, r1, A, B, [ya - thick, yb - thick], [ya, yb], 2, `tbio${ends}`), 'frame', { t: grey(0.05, 0xdedbd2) }));
        for (const [q0, q1, h, t] of [[r1 - 0.16, r1, 0.78, 0xffffff], [r0, r0 + 0.14, 0.6, 0xf4f0e4]]) {
          put(raw(sector(q0, q1, A, B, [ya, yb], [ya + h, yb + h], 2, `tio${ends}`), 'frame', { t: grey(0.05, t) }));
        }
        // a yellow edge along the outside: it draws the spiral from far away
        put(raw(sector(r1 - 0.02, r1 + 0.015, A, B, [ya + 0.5, yb + 0.5], [ya + 0.7, yb + 0.7], 2, 'o'), 'yellow', { t: grey(0.15) }), { d: 1 });
        if (k === 1) wallPaint(r() < 0.5 ? CELLS.water : CELLS.rust2, r1 + 0.02, mid, y + 0.1, 1.2, 1.1);
        if (k === 3 && b.quarter % 2 === 0) { const s = Math.atan2(H / 4, (TAU / 4) * 3.7), z = along(mid); put(raw(decal(CELLS.arrow, pt(3.7, mid, y + 0.014), neg(out(mid)), [z[0] * cos(s), sin(s), z[2] * cos(s)], 0.8, 1.6), 'drumPaint', { t: 0xffffff }), { d: 1 }); }
      }
      return;
    }
    // ---------------- a floor: one wedge of the ring
    const y = (f + 1) * H, A = a + 0.0015, B = a + EIGHTH - 0.0015, roof = f === S - 1;
    on = { f, bd: i, st: 'slab', id: null };
    const t = grey(0.06);
    put(raw(sector(IN, R, A, B, [y - P, y - P], [y, y], 8, 'bse'), 'drumFloor', { t }));
    put(raw(sector(IN, R, A, B, [y - P, y - P], [y, y], 8, 'io'), 'frame', { t: grey(0.05, 0xd2cec3) }));
    // what stands on the floor belongs to the storey above it, so that a look inside from above shows it
    on = { f: Math.min(S - 1, f + 1), bd: i, st: 'deck', id: null };
    if (roof) on.f = f;
    put(raw(sector(IN, R, A, B, [y - P, y - P], [y, y], 8, 't'), roof ? 'lot' : 'drumFloor', { t: grey(0.08, roof ? 0xd2cfc6 : 0xc4c2ba) }));
    deck(b.axis, y, f + 1);
    // the low wall round the edge: eight lengths, a shadow gap between them, a rail on top
    for (let k = 0; k < 8; k++) {
      const m = a + (k + 0.5) * EIGHTH / 8, skin = 0.3 + r(0.65), long = (EIGHTH / 8) * R - 0.025, c = grey(0.09, 0xe4dfd2), more = { skin };
      put(arc(R - 0.09, m, y - 0.02, y + 0.92, long, 0.17, 'frame', { t: c }), more);
      put(arc(R - 0.09, m, y + 0.92, y + 1.0, long + 0.02, 0.25, 'frame', { t: grey(0.1, 0xc9c4b7) }), more);
      if (r() < 0.62) wallPaint([CELLS.water, CELLS.water2, CELLS.rust, CELLS.rust2][r(4) | 0], R + 0.006, m, y + 0.38, 1.3, 1.04, false, 0xffffff, more);
      if (k % 2 === 0) { put(bar(pt(R - 0.09, m, y + 1), pt(R - 0.09, m, y + 1.24), 0.022, 'galv'), { d: 1, ...more }); }
      put(bar(pt(R - 0.09, m - EIGHTH / 16, y + 1.24), pt(R - 0.09, m + EIGHTH / 16, y + 1.24), 0.024, 'galv'), { d: 1, ...more });
    }
    // the inner edge: a wall of the same kind, open where the ramp comes in
    for (let k = 0; k < 4; k++) {
      if (b.axis === 0 && k < 3 && !roof) continue;
      const m = a + (k + 0.5) * EIGHTH / 4, more = { skin: 0.35 + r(0.6) };
      put(arc(IN + 0.08, m, y, y + 0.85, (EIGHTH / 4) * IN - 0.03, 0.15, 'frame', { t: grey(0.1, 0xd9d3c4) }), more);
      if (k === 1) wallPaint(CELLS.walk, IN + 0.163, m, y + 0.4, 0.95, 0.5, false, 0xffffff, more);
    }
    if (b.axis === 0 && !roof) put(raw(sector(IN - 0.34, IN + 0.05, a + 0.05, a + 0.55, [y - 0.05, y - 0.05], [y + 0.02, y + 0.02], 3), 'steel', { t: 0xffffff }));
    // under the floor: a lamp or two, some of them hanging by one end, and an old pipe
    on = { f, bd: i, st: 'fittings', id: null };
    for (const [rad, k] of [[7.4, 0.5], [11.4, 0.3], [11.4, 0.74]]) {
      const m = a + k * EIGHTH, broken = r() < 0.12, lit = r() < 0.7;
      put(arc(rad, m, y - P - 0.1, y - P - 0.02, 1.5, 0.2, 'enamel', { t: 0xd9d6cc }), { d: 1, skin: 0.8 });
      if (!broken) put(arc(rad, m, y - P - 0.15, y - P - 0.1, 1.36, 0.09, lit ? 'lamp' : 'enamel'), { d: 1, skin: 0.8 });
    }
    if (b.axis % 2) put(bar(pt(8.8, a + 0.02, y - P - 0.16), pt(8.8, a + EIGHTH - 0.02, y - P - 0.16), 0.055, 'rust'), { d: 1, skin: 0.7 });
  });

  // ---------------- rain pipes down the outside, storey by storey
  for (const a of [1, 3, 5, 7]) for (let f = 0; f < S; f++) {
    on = { f, bd: byId.get(`F${f + 1}-${letters[a]}`), st: 'fittings', id: null };
    put(bar(pt(R + 0.1, a * EIGHTH + 0.06, f * H + 0.02), pt(R + 0.1, a * EIGHTH + 0.06, (f + 1) * H), 0.06, 'galv', { t: 0xa9a79f }), { d: 1, skin: 0.5 });
  }

  // ---------------- the name over the way in (south-east, where two wedges meet), and the big P on the roof
  const wedge = (f, a) => byId.get(`F${f}-${letters[a]}`), door = EIGHTH, turned = (g) => g.rotateY(TAU / 4 - door);
  for (const [side, a] of [[-1, 1], [1, 0]]) {
    on = { f: 1, bd: wedge(1, a), st: 'sign', id: null };
    const x0 = side < 0 ? -4.6 : 0, x1 = side < 0 ? 0 : 4.6, slab = (w, h, d, x, y, z) => turned(new THREE.BoxGeometry(w, h, d).translate(x, y, z));
    put(raw(turned(boardOf(x0, x1, -4.6, 4.6, 3.95, 5.35, R + 0.42)), 'drumSign'));
    put(raw(slab(4.6, 1.54, 0.1, side * 2.3, 4.65, R + 0.35), 'dark'));
    for (const x of [1, 3.9]) { const back = Math.sqrt(R * R - x * x) - 0.12; put(raw(slab(0.1, 0.1, R + 0.32 - back, side * x, 4.05, (R + 0.32 + back) / 2), 'steel')); }
  }
  on = { f: S - 1, bd: wedge(S, 1), st: 'sign', id: null };
  { const y = S * H, geo = (g, dy, dz = 0, dx = 0) => turned(g.translate(-3.4 + dx, y + dy, 12.4 + dz)); for (const dx of [-0.8, 0.8]) put(raw(geo(new THREE.BoxGeometry(0.14, 5.6, 0.14), 2.8, 0, dx), 'steel')); put(raw(geo(new THREE.BoxGeometry(2.9, 2.9, 0.2), 4.15), 'dark')); for (const s of [1, -1]) put(raw(geo(new THREE.PlaneGeometry(2.8, 2.8).rotateY(s > 0 ? 0 : Math.PI), 4.15, s * 0.11), 'drumP')); }
  { const y = S * H; on = { f: S - 1, bd: wedge(S, 6), st: 'sign', id: null }; const p = pt(9.6, 6.5 * EIGHTH, 0); put(box(p[0] - 1.5, y, p[2] - 1.2, p[0] + 1.5, y + 2.5, p[2] + 1.2, 'render', { t: 0xd9d2c0 }), { skin: 0.9 }); put(box(p[0] - 1.7, y + 2.5, p[2] - 1.4, p[0] + 1.7, y + 2.68, p[2] + 1.4, 'frame'), { skin: 0.9 }); put(box(p[0] - 0.5, y + 0.02, p[2] + 1.2, p[0] + 0.45, y + 2.1, p[2] + 1.26, 'paint', { t: 0xb9c4bf }), { skin: 0.9 }); }

  // ---------------- forgotten shopping carts
  for (const [f, a, rad, turn] of [[0, 1.62, 11, 0.4], [1, 2.3, 12.6, 1.9], [1, 2.42, 12.3, 2.3], [3, 0.7, 12.5, 0.8], [5, 1.4, 10.5, 2.8], [8, 2.6, 12.6, 1.2], [10, 1.55, 8.4, 0.2]]) {
    const y = f ? f * H : 0.03, bd = f ? wedge(f, Math.floor(a)) : -1, [x, , z] = pt(rad, a * EIGHTH, 0), c = cos(turn), s = sin(turn), w = (u, h, v) => [x + u * c + v * s, y + h, z - u * s + v * c];
    on = { f: Math.min(f, S - 1), bd, st: 'cart', id: null };
    const rod = (p, q, m = 'galv', rad2 = 0.014) => put(bar(w(...p), w(...q), rad2, m, { t: 0xc9cbc8 }), { d: 1, skin: bd < 0 ? 0 : 0.35 });
    const lo = [[-0.36, 0.42, -0.2], [0.36, 0.5, -0.2], [0.36, 0.5, 0.2], [-0.36, 0.42, 0.2]], hi = [[-0.46, 0.92, -0.27], [0.44, 0.86, -0.24], [0.44, 0.86, 0.24], [-0.46, 0.92, 0.27]], mix = (p, q, k) => p.map((v, j) => v + (q[j] - v) * k);
    for (let k = 0; k < 4; k++) { const n = (k + 1) % 4; rod(lo[k], hi[k]); for (const h of [0, 0.35, 0.7, 1]) rod(mix(lo[k], hi[k], h), mix(lo[n], hi[n], h), 'galv', h === 1 ? 0.017 : 0.008); for (const u of [0.25, 0.5, 0.75]) rod(mix(lo[k], lo[n], u), mix(hi[k], hi[n], u), 'galv', 0.007); }
    for (const u of [0.2, 0.4, 0.6, 0.8]) rod(mix(lo[0], lo[1], u), mix(lo[3], lo[2], u), 'galv', 0.007);
    for (const v of [-0.2, 0.2]) { rod([-0.42, 0.14, v], [0.4, 0.14, v]); rod([-0.42, 0.14, v], [-0.36, 0.42, v]); rod([0.4, 0.14, v], [0.3, 0.5, v]); for (const u of [-0.4, 0.38]) put(bar(w(u, 0.065, v - 0.02), w(u, 0.065, v + 0.02), 0.065, 'rubber'), { d: 1 }); }
    rod([-0.55, 1.0, -0.27], [-0.55, 1.0, 0.27], 'rubber', 0.02); for (const v of [-0.27, 0.27]) rod([-0.46, 0.92, v], [-0.55, 1.0, v]);
  }

  // ---------------- the ramp when it breaks: teeth and bars at the ends of a quarter; blown up, four lengths that lie askew
  function shards(i, smashed) {
    const b = bodies[i], q = seeded(8800 + i * 7), { r0, r1, thick } = spiral, from = b.quarter * TAU / 4, base = b.storey * H + b.quarter * H / 4 + (b.storey ? 0 : thick * (1 - b.quarter / 4)), list = [];
    const high = (k) => base + k * H / 4 - thick / 2, m4 = new THREE.Matrix4(), turn = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1), at = new THREE.Vector3();
    const torn = (k, way, n) => {
      const a = from + k * TAU / 4, dir = along(a).map((v) => v * way);
      for (let j = 0; j < n; j++) list.push({ m: 'broken', geo: rock(q, q(0.62, 0.3), 0.7).applyMatrix4(m4.makeRotationY(-a).setPosition(...pt(r0 + (j + 0.5) / n * (r1 - r0), a, high(k) + q(0.06, -0.06)))) });
      for (let j = 0; j < 2; j++) list.push({ m: 'rust', geo: bars(q, 5, q(1.3, 0.7), [dir[0], -0.12, dir[2]], 0.6, 0.55).applyMatrix4(m4.makeTranslation(...pt(r0 + (j ? 0.72 : 0.28) * (r1 - r0), a, high(k)))) });
    };
    if (!smashed) { torn(0.03, -1, 5); torn(0.97, 1, 5); return list; }
    for (let k = 0; k < 4; k++) {
      const A = from + (k + 0.08) / 4 * TAU / 4, B = from + (k + 0.86) / 4 * TAU / 4, mid = pt((r0 + r1) / 2, (A + B) / 2, high((k + 0.5) / 4)), y0 = high(k / 4) - thick / 2, y1 = high((k + 1) / 4) - thick / 2, split = r0 + (r1 - r0) * q(0.62, 0.4);
      for (const [q0, q1] of [[r0, split - 0.06], [split + 0.06, r1]]) {
        const g = sector(q0, q1, A, B, [y0, y1], [y0 + thick, y1 + thick], 3), p = g.attributes.position;
        for (let j = 0; j < p.count; j++) { const n = Math.sin(p.getX(j) * 9.1 + p.getZ(j) * 7.3 + k) * 0.09; p.setXYZ(j, p.getX(j) + n, p.getY(j) + n * 0.5, p.getZ(j) - n); }
        g.computeVertexNormals();
        g.translate(-mid[0], -mid[1], -mid[2]).applyMatrix4(m4.compose(at.set(mid[0] + q(0.2, -0.2), mid[1] + q(0.12, -0.3), mid[2] + q(0.2, -0.2)), turn.setFromEuler(e.set(q(0.35, -0.35), q(0.2, -0.2), q(0.35, -0.35))), one));
        list.push({ m: 'broken', geo: g });
      }
      torn((k + 0.03) / 4, -1, 2);
    }
    torn(0.97, 1, 4);
    return list;
  }

  // where a charge or a tag sits on a quarter of the ramp: over its outer wall, not in the box round the whole curve
  const seats = bodies.map((b) => { if (b.kind !== 'ramp') return b; const a = (b.quarter + 0.5) * TAU / 4, y = b.storey * H + (b.quarter + 0.5) * H / 4; return { ...b, parts: [{ pos: pt(spiral.r1 - 0.1, a, y + 0.1).map((v, k) => v - b.pos[k]), size: [0.5, 1.4, 0.5] }] }; });
  const falls = fallsOf(parts);
  for (const list of falls.values()) for (const p of list) if (p.m === 'frame') p.m = 'render'; // fx.js throws them as pale plaster, not as its brownish concrete
  return { falls, parts, members, windows: [], labels, levels, storey: H, size: { w: 2 * R, d: 2 * R, h: S * H, roofTop: S * H + 5.6 }, xs: [-R, R], zs: [-R, R], bodies: seats, core: { x: [-spiral.r1, spiral.r1], z: [-spiral.r1, spiral.r1] }, belts: null, style: 'drum', shards };
}

/** a flat board that shows the part x0..x1 of a picture that is x from..to wide */
function boardOf(x0, x1, from, to, y0, y1, z) {
  const g = new THREE.PlaneGeometry(x1 - x0, y1 - y0).translate((x0 + x1) / 2, (y0 + y1) / 2, z), uv = g.attributes.uv, u = (x) => (x - from) / (to - from);
  for (let i = 0; i < 4; i++) uv.setX(i, uv.getX(i) ? u(x1) : u(x0));
  return g;
}
