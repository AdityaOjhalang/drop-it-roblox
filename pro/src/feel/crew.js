// The crew: four small workers on the open floor. A charge the player has placed is in the plan at once; the nearest
// worker runs there with it and tapes it on. Only a picture of the plan: nobody waits for them, and leaving the floor
// finishes all their work in one moment.
import * as THREE from 'three';

const TALL = 1.1, CELL = 0.5, RUN = 8, STAY = 0.24; // size, metres of the walking grid, m/s, seconds at the column
const LOOKS = [['#f4f4ee', '#c98a62'], ['#ffc81f', '#8a5636'], ['#ffc81f', '#e8b48e'], ['#2f7fe0', '#5d3a26']]; // helmet, skin

function paint(geo, hex) { const c = new THREE.Color(hex), n = geo.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(a, i * 3); geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); return geo.index ? geo.toNonIndexed() : geo; }
function join(list) { const g = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'color']) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(list.flatMap((o) => [...o.attributes[k].array])), 3)); return g; }
const box = (w, h, d, x, y, z, hex) => paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), hex);
const ball = (rx, ry, rz, x, y, z, hex) => paint(new THREE.SphereGeometry(1, 14, 10).scale(rx, ry, rz).translate(x, y, z), hex);
/** a turned shape from [y, radius] rings, bottom to top, flattened front to back; `fold` creases the cloth */
function turned(rings, hex, { flat = 1, fold = 0, x = 0, z = 0 } = {}) {
  const g = new THREE.LatheGeometry(rings.map(([y, r]) => new THREE.Vector2(r, y)), 16), p = g.attributes.position;
  if (fold) {
    for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), y = p.getY(i), k = 1 + fold * Math.sin(y * 47 + a * 2 + Math.sin(a * 3) * 2) * Math.sin(y * 19 - a); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); }
    g.computeVertexNormals();
  }
  return paint(g.scale(1, 1, flat).translate(x, 0, z), hex);
}
// the body, in metres for a man of 1.84: ankle 0.09, knee 0.51, hip 0.95, shoulder 1.47
const THIGH = 0.44, SHIN = 0.42, ANKLE = 0.09, HIP = 0.95, NECK = 1.55, SHOULDER = 1.47, UPPER = 0.3;

/** town: neighbours in light aprons instead of the crew, bare-headed or, for a baker, in a tall hat */
export function createCrew(view, rigs, { sounds, gone, town = null }) {
  const H = view.building, root = new THREE.Group();
  view.scene.add(root);
  root.visible = false;
  const cloth = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 }), shell = new THREE.MeshStandardMaterial({ roughness: 0.28 }), skin = new THREE.MeshStandardMaterial({ roughness: 0.62 });
  const inst = (geo, mat, n = 4) => { const m = new THREE.InstancedMesh(geo, mat, n); m.frustumCulled = false; m.receiveShadow = true; root.add(m); return m; };
  const vest = town ? '#f1ead9' : '#e2631b', band = town ? '#efe6d2' : '#d9dcc9', shirt = town ? '#8a3b34' : '#3d4b5c', jeans = '#2b3748', boot = '#4a3521', sole = '#1c1915', glove = '#b9a166';
  const ringAt = (y, r, hex, flat) => turned([[y - 0.028, r], [y + 0.028, r]], hex, { flat });
  // vest over a shirt, two reflective bands and braces, zip, pockets, belt with a pouch
  const body = inst(join([
    turned([[0.9, 0.06], [0.93, 0.15], [1.02, 0.158], [1.06, 0.142]], jeans, { flat: 0.72, fold: 0.04 }),
    turned([[1.04, 0.143], [1.16, 0.15], [1.3, 0.182], [1.4, 0.195], [1.47, 0.172], [1.52, 0.09], [1.55, 0.058]], shirt, { flat: 0.64, fold: 0.025 }),
    turned([[1.03, 0.163], [1.16, 0.166], [1.3, 0.195], [1.4, 0.207], [1.47, 0.18], [1.505, 0.12]], vest, { flat: 0.66, fold: 0.022 }),
    ringAt(1.12, 0.172, band, 0.665), ringAt(1.24, 0.19, band, 0.665),
    box(0.045, 0.24, 0.012, -0.09, 1.38, 0.133, band), box(0.045, 0.24, 0.012, 0.09, 1.38, 0.133, band),
    box(0.012, 0.44, 0.014, 0, 1.25, 0.128, '#2a2a28'), box(0.08, 0.07, 0.015, -0.085, 1.33, 0.131, '#b94e13'),
    turned([[0.99, 0.162], [1.045, 0.165]], '#231f1a', { flat: 0.73 }), box(0.09, 0.12, 0.07, 0.15, 0.95, 0.04, '#5b4326'), box(0.05, 0.08, 0.05, -0.16, 0.96, 0, '#33363a'),
  ]), cloth);
  const head = inst(join([
    ball(0.098, 0.122, 0.108, 0, 1.685, 0.004, '#ffffff'), turned([[1.52, 0.055], [1.63, 0.05]], '#e9e9e9'),
    ball(0.019, 0.028, 0.022, 0, 1.672, 0.108, '#f4e6e0'), ball(0.014, 0.03, 0.02, -0.099, 1.68, 0, '#eadbd4'), ball(0.014, 0.03, 0.02, 0.099, 1.68, 0, '#eadbd4'),
  ]), skin);
  const face = inst(join([
    ball(0.012, 0.008, 0.006, -0.035, 1.695, 0.104, '#1b1410'), ball(0.012, 0.008, 0.006, 0.035, 1.695, 0.104, '#1b1410'),
    box(0.038, 0.009, 0.012, -0.036, 1.714, 0.104, '#33231a'), box(0.038, 0.009, 0.012, 0.036, 1.714, 0.104, '#33231a'), box(0.042, 0.009, 0.01, 0, 1.63, 0.099, '#6d3a32'),
    ball(0.104, 0.09, 0.09, 0, 1.69, -0.028, '#2c1f15'),
  ]), cloth);
  const helmet = inst(town ? join(town === 'baker'
    ? [turned([[1.74, 0.112], [1.86, 0.112]], '#fff'), turned([[1.85, 0.112], [1.9, 0.165], [1.97, 0.17], [2.02, 0.12], [2.035, 0.01]], '#fff', { fold: 0.05 })]
    : [ball(0.112, 0.09, 0.115, 0, 1.735, -0.02, '#8a6a4a')]) : join([
    paint(new THREE.SphereGeometry(0.128, 22, 9, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.92, 1.08).translate(0, 1.737, -0.002), '#fff'),
    turned([[1.727, 0.144], [1.742, 0.138], [1.748, 0.12]], '#fff', { flat: 1.1 }), ball(0.09, 0.009, 0.06, 0, 1.732, 0.13, '#fff'),
    box(0.035, 0.014, 0.17, 0, 1.854, 0, '#fff'), box(0.014, 0.1, 0.02, -0.112, 1.69, 0.02, '#2a2a2a'), box(0.014, 0.1, 0.02, 0.112, 1.69, 0.02, '#2a2a2a'),
  ]), shell);
  // limbs hang from their joint: upper arm and thigh from 0 down, forearm and shin from the elbow and knee
  const upper = inst(join([turned([[-UPPER - 0.02, 0.03], [-UPPER, 0.047], [-0.2, 0.05], [-0.05, 0.063], [0.02, 0.055], [0.04, 0.02]], shirt, { fold: 0.07 })]), cloth, 8);
  const fore = inst(join([
    turned([[-0.25, 0.028], [-0.23, 0.035], [-0.1, 0.048], [0, 0.047], [0.025, 0.02]], shirt, { fold: 0.08 }), turned([[-0.27, 0.036], [-0.225, 0.038]], '#2a333f'),
    ball(0.032, 0.062, 0.043, 0, -0.33, 0, glove), ball(0.016, 0.034, 0.017, 0, -0.305, 0.043, glove),
  ]), cloth, 8);
  const thigh = inst(join([turned([[-THIGH - 0.02, 0.04], [-THIGH, 0.066], [-0.3, 0.07], [-0.08, 0.093], [0.02, 0.082], [0.05, 0.03]], jeans, { fold: 0.065 }), box(0.012, 0.13, 0.085, 0.083, -0.2, 0.004, '#232e3d')]), cloth, 8);
  const shin = inst(join([turned([[-0.36, 0.058], [-0.33, 0.071], [-0.29, 0.056], [-0.18, 0.064], [0, 0.064], [0.03, 0.03]], jeans, { fold: 0.085 }), box(0.085, 0.11, 0.02, 0, -0.02, 0.058, '#1e2734')]), cloth, 8);
  const feet = inst(join([
    turned([[-0.04, 0.062], [0.05, 0.058], [0.09, 0.064]], boot, { flat: 1.15 }), ball(0.064, 0.048, 0.092, 0, -0.035, 0.07, boot),
    ball(0.07, 0.018, 0.135, 0, -0.072, 0.045, sole),
  ]), cloth, 8);
  const blob = document.createElement('canvas'); blob.width = blob.height = 64;
  { const g = blob.getContext('2d'), r = g.createRadialGradient(32, 32, 4, 32, 32, 31); r.addColorStop(0, 'rgba(0,0,0,.6)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); }
  const shade = inst(new THREE.PlaneGeometry(0.85, 0.85).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(blob), transparent: true, depthWrite: false }));
  LOOKS.forEach(([hat, tone], i) => { helmet.setColorAt(i, new THREE.Color(town === 'baker' ? '#ffffff' : town ? ['#4a3020', '#b9b2a6', '#c99a4a', '#2a1c14'][i] : hat)); head.setColorAt(i, new THREE.Color(tone)); });
  const meshes = [body, head, face, helmet, upper, fore, thigh, shin, feet, shade];

  // ---------------- where one can walk: a grid of the open floor, blocked by everything that stands knee-high
  const x0 = H.xs[0], z0 = H.zs[0], W = Math.round((H.xs.at(-1) - x0) / CELL) + 1, D = Math.round((H.zs.at(-1) - z0) / CELL) + 1;
  let grid = null, floor = null, key = '';
  const cx = (i) => x0 + (i % W) * CELL, cz = (i) => z0 + Math.floor(i / W) * CELL;
  const cell = (x, z) => Math.max(0, Math.min(W - 1, Math.round((x - x0) / CELL))) + W * Math.max(0, Math.min(D - 1, Math.round((z - z0) / CELL)));
  function survey() {
    grid = new Uint8Array(W * D);
    const y = H.levels[floor];
    for (const p of H.parts) {
      if (p.f !== floor || p.k !== 'box' || gone(p.id)) continue;
      const lo = p.c[1] - p.s[1] / 2, hi = p.c[1] + p.s[1] / 2;
      if (hi < y + 0.45 || lo > y + 1.5 || Math.max(p.s[0], p.s[2]) < 0.12) continue;
      const c = Math.abs(Math.cos(p.ry ?? 0)), s = Math.abs(Math.sin(p.ry ?? 0)), w = (p.s[0] * c + p.s[2] * s) / 2 + 0.24, d = (p.s[0] * s + p.s[2] * c) / 2 + 0.24;
      for (let j = Math.max(0, Math.ceil((p.c[2] - d - z0) / CELL)); j <= Math.min(D - 1, (p.c[2] + d - z0) / CELL); j++) for (let i = Math.max(0, Math.ceil((p.c[0] - w - x0) / CELL)); i <= Math.min(W - 1, (p.c[0] + w - x0) / CELL); i++) grid[i + j * W] = 1;
    }
  }
  /** the nearest free cell */
  function free(x, z) { let best = 0, d = Infinity; for (let i = 0; i < grid.length; i++) if (!grid[i]) { const k = Math.hypot(cx(i) - x, cz(i) - z); if (k < d) { d = k; best = i; } } return best; }
  /** the way from a place to the first free cell beside a box, corners cut; null when walls close it off */
  function way(x, z, { c, s }) {
    const from = grid[cell(x, z)] ? free(x, z) : cell(x, z), came = new Int32Array(W * D).fill(-1), list = [from];
    came[from] = from;
    let goal = -1;
    for (let q = 0; q < list.length && goal < 0; q++) {
      const i = list[q], gap = Math.hypot(Math.max(0, Math.abs(cx(i) - c[0]) - s[0] / 2), Math.max(0, Math.abs(cz(i) - c[2]) - s[2] / 2));
      if (gap < 0.95) { goal = i; break; }
      const a = i % W;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const n = i + dx + dz * W;
        if (a + dx < 0 || a + dx >= W || n < 0 || n >= W * D || came[n] >= 0 || grid[n] || (dx && dz && (grid[i + dx] || grid[i + dz * W]))) continue;
        came[n] = i; list.push(n);
      }
    }
    if (goal < 0) return null;
    const back = [goal];
    while (back.at(-1) !== from) back.push(came[back.at(-1)]);
    const cells = back.reverse(), clear = (a, b) => { const n = Math.ceil(Math.hypot(cx(a) - cx(b), cz(a) - cz(b)) / 0.2); for (let k = 1; k < n; k++) if (grid[cell(cx(a) + ((cx(b) - cx(a)) * k) / n, cz(a) + ((cz(b) - cz(a)) * k) / n)]) return false; return true; };
    const out = [];
    for (let a = 0; a < cells.length - 1;) { let b = cells.length - 1; while (b > a + 1 && !clear(cells[a], cells[b])) b--; out.push([cx(cells[b]), cz(cells[b])]); a = b; }
    return out;
  }

  // ---------------- the four of them
  const crew = LOOKS.map((_, i) => ({ i, x: 0, z: 0, yaw: 0, step: i * 2, path: [], job: null, fix: 0, rest: 0, joy: -1, leap: null, home: [0, 0], point: 0 }));
  function arrive(f) {
    floor = f; survey();
    const wide = (H.xs.at(-1) - x0) / 2, deep = (H.zs.at(-1) - z0) / 2;
    crew.forEach((w) => { const c = free((x0 + H.xs.at(-1)) / 2 + (w.i % 2 ? 1 : -1) * wide * 0.62, (z0 + H.zs.at(-1)) / 2 + (w.i > 1 ? 1 : -1) * deep * 0.38); w.home = [cx(c), cz(c)]; [w.x, w.z] = w.home; Object.assign(w, { path: [], job: null, rest: 0, joy: -1, leap: null, yaw: w.i * 1.4 }); });
    born = 0;
  }
  const towards = (w, x, z, k) => { const d = Math.atan2(x - w.x, z - w.z) - w.yaw; w.yaw += Math.atan2(Math.sin(d), Math.cos(d)) * k; };
  let born = 0;
  const M = new THREE.Matrix4(), L = new THREE.Matrix4(), A = new THREE.Matrix4(), B = new THREE.Matrix4(), T = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), P = new THREE.Vector3(), S = new THREE.Vector3();

  function send(w, id, waiting) {
    const b = rigs.boxes(id)[0];
    w.job = id; w.fix = 0; w.joy = -1;
    w.path = way(w.x, w.z, b) ?? [];
    let long = 0, at = [w.x, w.z];
    for (const p of w.path) { long += Math.hypot(p[0] - at[0], p[1] - at[1]); at = p; }
    // walled off: a leap over the wall, straight to a free place at the part
    w.leap = w.path.length || Math.hypot(Math.max(0, Math.abs(w.x - b.c[0]) - b.s[0] / 2), Math.max(0, Math.abs(w.z - b.c[2]) - b.s[2] / 2)) < 1 ? null : { from: [w.x, w.z], to: (() => { const c = free(b.c[0] + Math.sign(w.x - b.c[0]) * (b.s[0] / 2 + 0.7), b.c[2] + Math.sign(w.z - b.c[2]) * (b.s[2] / 2 + 0.7)); return [cx(c), cz(c)]; })(), t: 0 };
    w.speed = Math.min(26, Math.max(RUN, long / 0.9) * (1 + waiting * 0.09));
    w.quick = 1 + waiting * 0.12;
  }

  /** one of them as he stands or runs. run: 0 to 1; y: height above the ground `base`; squat: 0 to 1; guide: he points */
  function draw(w, { run, y, squat, clock, dt, base, size, guide = false }) {
    w.point += ((guide && !run && w.joy < 0 ? 1 : 0) - w.point) * (1 - Math.exp(-dt * 12));
    const joy = w.joy >= 0 ? Math.sin(w.joy * Math.PI) : 0, load = w.job && !w.fix, breath = Math.sin(clock * 2.2 + w.i) * 0.012;
    // the pose: walking or running, kneeling to a low part, or, left alone, each one's own habit
    const still = run || w.leap || w.job || guide || w.joy >= 0 ? 0 : 1;
    w.calm = (w.calm ?? 0) + (Math.min(still, w.rest > 1 ? 1 : 0) - (w.calm ?? 0)) * (1 - Math.exp(-dt * (still ? 3 : 20)));
    const calm = w.calm, low = squat * (w.job && rigs.boxes(w.job)[0].c[1] - base < 1.2 ? 1 : 0), kneel = Math.min(1, low + (w.i === 1 ? calm * (Math.sin(clock * 0.5) > -0.3 ? 1 : 0) : 0));
    const gait = run > 0.6 ? 1 : run > 0 ? 0.6 : 0;
    const leg = (side) => {
      const p = w.step * 0.9 + side * Math.PI;
      let h = -Math.sin(p) * 0.42 * gait, k = gait ? 0.1 + Math.max(0, Math.cos(p)) * 0.9 * gait : 0.04;
      h = h * (1 - kneel) + kneel * (side ? -1.4 : -1.15) - (w.i === 2 ? calm * (side ? 0.1 : -0.05) : 0);
      k = k * (1 - kneel) + kneel * (side ? 2.2 : 2.1);
      if (w.leap) { h = side ? -0.75 : -0.45; k = side ? 1.25 : 1.0; }
      return { h, k };
    };
    const legs = [leg(0), leg(1)], reach = ({ h, k }) => THIGH * Math.cos(h) + SHIN * Math.cos(h + k);
    const hip = Math.max(reach(legs[0]), reach(legs[1])) + ANKLE - 0.005;
    y += base + 0.02 + Math.abs(Math.sin(w.step * 0.9)) * 0.05 * gait + joy * 0.3;
    const lean = 0.2 * gait + kneel * 0.35 + squat * 0.14, twist = Math.sin(w.step * 0.9) * 0.12 * gait;
    const look = w.i === 3 ? Math.sin(clock * 0.7) * 0.8 * calm : 0;
    M.compose(P.set(w.x, y, w.z), Q.setFromEuler(E.set(0, w.yaw, 0)), S.setScalar(size));
    // B: hips down and the upper body leaning about them
    B.copy(M).multiply(T.makeTranslation(0, hip, 0)).multiply(T.makeRotationFromEuler(E.set(lean, twist, 0))).multiply(T.makeTranslation(0, -HIP, 0));
    body.setMatrixAt(w.i, B);
    A.copy(B).multiply(T.makeTranslation(0, NECK, 0)).multiply(T.makeRotationFromEuler(E.set((w.i === 0 ? calm * 0.3 : 0) - lean * 0.5, look - twist, 0))).multiply(T.makeTranslation(0, -NECK, 0));
    for (const m of [head, face, helmet]) m.setMatrixAt(w.i, A);
    const joint = (mesh, n, from, x, h, angle, out = 0) => { L.makeRotationFromEuler(E.set(angle, 0, out)); L.setPosition(x, h, 0); A.multiplyMatrices(from, L); mesh.setMatrixAt(n, A); return A; };
    legs.forEach(({ h, k }, side) => {
      const n = w.i * 2 + side, x = side ? 0.092 : -0.092;
      joint(thigh, n, M, x, hip, h, side ? 0.03 : -0.03);
      T.copy(A); joint(shin, n, T, 0, -THIGH, k);
      T.copy(A); joint(feet, n, T, 0, -SHIN, -h - k);
    });
    // arms: [shoulder forward, out, elbow]
    const sway = Math.sin(w.step * 0.9) * gait;
    for (const side of [0, 1]) {
      const way = side ? 1 : -1, n = w.i * 2 + side;
      let a = way * sway * 0.85 + breath * way, out = 0.1 * way, e = -0.15 - 1.1 * (gait > 0.6 ? 1 : 0.2 * gait);
      if (w.i === 0) { a += calm * -0.25; e += calm * -1.25; out -= calm * way * 0.1; } // reads the plan
      if (w.i === 2) { a += calm * 0.25; out += calm * way * 0.55; e += calm * -1.35; } // hands on hips
      if (w.i === 1) { a += calm * (side ? -0.9 : -0.3) * kneel; e += calm * -0.7 * kneel; }
      if (load) { a = -0.55; e = -1.15; out = -0.06 * way; }
      if (w.fix) { a = -1.15 + Math.sin(w.fix * 60 + side * 2) * 0.22 - kneel * 0.1; e = -0.45; out = -0.08 * way; }
      a -= joy * 2.7; out += joy * 0.25 * way; e *= 1 - joy * 0.6;
      if (side) { a -= w.point * 1.45; e *= 1 - w.point * 0.95; }
      joint(upper, n, B, way * 0.222, SHOULDER, a, out);
      T.copy(A); joint(fore, n, T, 0, -UPPER, e);
    }
    M.compose(P.set(w.x, base + 0.09, w.z), Q.identity(), S.setScalar(size * (1 - Math.min(0.5, (y - base) * 0.2)))); shade.setMatrixAt(w.i, M);
    return y;
  }

  return {
    get busy() { return crew.some((w) => w.job); },
    get crew() { return crew; },
    /** f: the open floor, or null when nobody is on the site; aim: the part under the pointer; prep: changes when parts were taken out */
    update(dt, clock, f, aim, prep) {
      root.visible = f !== null;
      if (f === null) { if (floor !== null) { floor = null; rigs.settle(); } return; }
      if (f !== floor) { rigs.settle(); arrive(f); key = prep; } else if (prep !== key) { key = prep; survey(); }
      born += dt;
      const waiting = rigs.waiting(), taken = new Set();
      for (const w of crew) if (w.job) { if (waiting.includes(w.job)) taken.add(w.job); else if (!w.fix) { w.job = null; w.path = []; w.leap = null; } }
      const open = waiting.filter((id) => !taken.has(id));
      const far = (w, id) => { const { c } = rigs.boxes(id)[0]; return Math.hypot(w.x - c[0], w.z - c[2]); };
      for (const n of [...open]) { // the oldest call first, and the nearest one goes
        const idle = crew.filter((w) => !w.job);
        if (!idle.length) break;
        const w = idle.reduce((a, b) => (far(b, n) < far(a, n) ? b : a)), id = open.length > 4 ? open.reduce((a, b) => (far(w, b) < far(w, a) ? b : a)) : n;
        send(w, id, open.length);
        open.splice(open.indexOf(id), 1);
      }
      const at = aim && rigs.boxes(aim)[0]?.c, guide = at && crew.filter((w) => !w.job).sort((a, b) => far(a, aim) - far(b, aim))[0];
      const carried = [];
      for (const w of crew) {
        let run = 0, y = 0, squat = 0;
        if (w.leap) {
          w.leap.t = Math.min(1, w.leap.t + dt / 0.55);
          const k = w.leap.t, { from: a, to: b } = w.leap;
          towards(w, b[0], b[1], 1); w.x = a[0] + (b[0] - a[0]) * k; w.z = a[1] + (b[1] - a[1]) * k; y = Math.sin(k * Math.PI) * 2.6; run = 0.4;
          if (k === 1) w.leap = null;
        } else if (w.path.length) {
          let left = (w.job ? w.speed : 2.4) * dt;
          run = w.job ? 1 : 0.45;
          while (left > 0 && w.path.length) { const [px, pz] = w.path[0], d = Math.hypot(px - w.x, pz - w.z); if (d > 0.01) towards(w, px, pz, 1 - Math.exp(-dt * 18)); if (d <= left) { [w.x, w.z] = w.path.shift(); left -= d; } else { w.x += ((px - w.x) / d) * left; w.z += ((pz - w.z) / d) * left; left = 0; } }
          w.step += dt * (w.job ? Math.min(26, w.speed * 2.1) : 7);
          w.rest = 0;
        } else if (w.job) {
          const { c, s } = rigs.boxes(w.job)[0], near = [Math.max(c[0] - s[0] / 2, Math.min(c[0] + s[0] / 2, w.x)), Math.max(c[2] - s[2] / 2, Math.min(c[2] + s[2] / 2, w.z))];
          towards(w, near[0], near[1], 1 - Math.exp(-dt * 30));
          if (!w.fix) { rigs.land(w.job); sounds.work('clack', { pitch: 0.75, gain: 0.45 }); sounds.work('tape', { at: 0.05, gain: 0.7 }); sounds.work('lamp', { at: 0.3 }); }
          w.fix += dt * w.quick; squat = Math.sin(Math.min(1, w.fix / STAY) * Math.PI);
          if (w.fix > STAY) { w.job = null; w.fix = 0; w.rest = 0; if (!open.length) w.joy = 0; }
        } else {
          w.rest += dt;
          if (w.joy >= 0) { w.joy += dt / 0.5; if (w.joy > 1) w.joy = -1; }
          else if (w === guide) towards(w, at[0], at[2], 1 - Math.exp(-dt * 9));
          if (w.rest > 3.5 && Math.hypot(w.x - w.home[0], w.z - w.home[1]) > 1) w.path = way(w.x, w.z, { c: [w.home[0], 0, w.home[1]], s: [0, 0, 0] }) ?? [];
        }
        y = draw(w, { run, y, squat, clock, dt, base: H.levels[floor], size: TALL * (0.4 + 0.6 * Math.min(1, born / 0.16)), guide: w === guide });
        const load = w.job && !w.fix;
        if (load) carried.push({ x: w.x + Math.sin(w.yaw) * 0.62, y: y + 1.12, z: w.z + Math.cos(w.yaw) * 0.62, yaw: w.yaw, type: rigs.typeOf(w.job) });
      }
      rigs.carry(carried);
      for (const m of meshes) m.instanceMatrix.needsUpdate = true;
    },
    /** people outside, away from the work: [{ x, y (the ground), z, yaw, run, joy (0 to 1, a hop with both arms up; -1 none), point, size }] */
    act(dt, clock, list) {
      root.visible = list.length > 0;
      if (!root.visible) return;
      crew.forEach((w, i) => {
        const o = list[i];
        if (!o) { M.makeScale(0, 0, 0); for (const m of meshes) for (let k = 0; k < m.count / 4; k++) m.setMatrixAt(i * (m.count / 4) + k, M); return; }
        Object.assign(w, { x: o.x, z: o.z, yaw: o.yaw, joy: o.joy ?? -1, job: null, fix: 0, leap: null, rest: o.run ? 0 : w.rest + dt, step: w.step + dt * 15 * (o.run ?? 0) });
        draw(w, { run: o.run ?? 0, y: 0, squat: 0, clock, dt, base: o.y, size: TALL * o.size, guide: o.point });
      });
      for (const m of meshes) m.instanceMatrix.needsUpdate = true;
    },
    dispose() { view.scene.remove(root); },
  };
}
