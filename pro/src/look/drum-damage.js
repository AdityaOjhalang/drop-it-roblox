// What the fall of the Drum does round it: broken windows, marks and cracks on the houses beside it, and the light things in the yard
// (ticket hut, barriers, fence) that are crushed or pushed over as soon as a piece of the house reaches them.
import * as THREE from 'three';
import { canvasTexture } from './materials.js';
import { bar, box, merge, raw, seeded } from './geo.js';
import { rock } from './pieces.js';
import { createBites } from './bite.js';
import { hurtMeshes, prepareHurt, wallAt } from './hurt.js';

const { abs, ceil, cos, hypot, max, min, round, sin, PI } = Math;

// ---------------- pictures: four broken panes; a hole in a wall, a dusty touch, cracks
function paneSheet() {
  return canvasTexture(512, 512, (g) => {
    const r = seeded(77);
    for (let k = 0; k < 4; k++) {
      const ox = (k % 2) * 256, oy = (k >> 1) * 256, cx = 128 + r(34, -34), cy = 128 + r(34, -34), n = 13 + ((r() * 5) | 0), pts = [];
      for (let i = 0; i < n; i++) { const a = (i + r(0.35, -0.35)) / n * PI * 2, d = (i % 2 ? r(68, 46) : r(118, 88)); pts.push([ox + min(252, max(4, cx + cos(a) * d)), oy + min(252, max(4, cy + sin(a) * d))]); }
      const f = g.createLinearGradient(0, oy, 0, oy + 256); f.addColorStop(0, '#10151a'); f.addColorStop(1, '#050607');
      g.fillStyle = f; g.beginPath(); for (const p of pts) g.lineTo(...p); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(205,224,230,0.95)'; g.lineWidth = 3.5; g.stroke();
      g.strokeStyle = 'rgba(214,230,235,0.8)'; g.lineWidth = 2;
      for (const p of pts) if (r() < 0.6) { const a = Math.atan2(p[1] - oy - cy, p[0] - ox - cx) + r(0.3, -0.3); g.beginPath(); g.moveTo(...p); g.lineTo(min(ox + 254, max(ox + 2, p[0] + cos(a) * r(60, 20))), min(oy + 254, max(oy + 2, p[1] + sin(a) * r(60, 20)))); g.stroke(); }
    }
  }, { repeat: false });
}
function wallSheet() {
  return canvasTexture(1536, 512, (g) => {
    const r = seeded(91), S = 512;
    const cloud = (x, y, R, rgb, a, many) => { for (let k = 0; k < many; k++) { const q = r(R * 0.55), t = r(7), px = x + cos(t) * q, py = y + sin(t) * q, w = r(R * 0.55, R * 0.2), f = g.createRadialGradient(px, py, 0, px, py, w); f.addColorStop(0, `rgba(${rgb},${a})`); f.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = f; g.fillRect(px - w, py - w, 2 * w, 2 * w); } };
    const blob = (x, y, R, rough, n) => { g.beginPath(); for (let i = 0; i < n; i++) { const a = i / n * PI * 2, d = R * (1 + r(rough, -rough)); g.lineTo(x + cos(a) * d, y + sin(a) * d * 0.85); } g.closePath(); };
    const crack = (x, y, a, steps, w) => { g.lineWidth = w; g.beginPath(); g.moveTo(x, y); for (let i = 0; i < steps; i++) { a += r(0.7, -0.7); x += cos(a) * r(26, 10); y += sin(a) * r(26, 10); g.lineTo(x, y); if (r() < 0.14 && w > 2) { g.stroke(); crack(x, y, a + r(1.2, -1.2), steps >> 1, w * 0.6); g.lineWidth = w; g.beginPath(); g.moveTo(x, y); } } g.stroke(); };
    // the hole: dust, torn plaster, bricks, the dark in the middle
    cloud(256, 256, 250, '196,188,172', 0.34, 34);
    g.strokeStyle = 'rgba(40,34,30,0.9)'; for (let k = 0; k < 9; k++) crack(256 + cos(k * 0.7) * 90, 256 + sin(k * 0.7) * 80, k * 0.7 + r(0.3), 9, r(5, 2));
    blob(256, 256, 148, 0.16, 26); g.fillStyle = '#cfc6b4'; g.fill();
    g.save(); blob(256, 256, 128, 0.17, 24); g.clip(); g.fillStyle = '#6f5546'; g.fillRect(0, 0, S, S);
    for (let y = 0, k = 0; y < S; y += 18, k++) for (let x = -(k % 2) * 24; x < S; x += 48) { g.fillStyle = `rgb(${r(158, 118) | 0},${r(84, 62) | 0},${r(66, 48) | 0})`; g.fillRect(x + 1.5, y + 1.5, 45, 15); }
    blob(252, 262, 62, 0.3, 17); g.fillStyle = '#1c1614'; g.fill(); g.restore();
    // a touch: dust and scratches
    cloud(768, 256, 210, '190,182,166', 0.3, 26); g.strokeStyle = 'rgba(92,84,74,0.55)'; for (let k = 0; k < 9; k++) crack(768 + r(90, -90), 256 + r(80, -80), r(1, -1), 3, r(4, 1.5));
    // cracks from top to bottom, plaster off beside them
    cloud(1280, 256, 230, '200,192,178', 0.16, 16); g.strokeStyle = 'rgba(30,25,22,0.95)';
    for (const [x, a] of [[1180, 1.2], [1290, 1.8], [1390, 1.5]]) { crack(x, 40, a, 26, 6); blob(x + r(30, -30), r(380, 130), r(40, 22), 0.3, 14); g.fillStyle = '#8b6350'; g.fill(); }
  }, { repeat: false });
}

/** the glass of fronts.js as a list of panes that look at the middle of the block: { u, n: directions, c: middle, w, h } */
export function panesOf(fronts, into) {
  const [p, n] = ['p', 'n'].map((k) => [...fronts.glass[k].a.subarray(0, fronts.glass[k].length)]);
  for (let k = 0; k < p.length; k += 12) {
    const at = (i) => p.slice(k + i * 3, k + i * 3 + 3), [a, b, , d] = [0, 1, 2, 3].map(at), N = n.slice(k, k + 3), c = a.map((v, i) => (b[i] + d[i]) / 2), w = hypot(b[0] - a[0], b[2] - a[2]), h = d[1] - a[1], far = hypot(c[0], c[2]);
    if (-(N[0] * c[0] + N[2] * c[2]) / far > 0.45) into.push({ c, n: N, u: [(b[0] - a[0]) / w, 0, (b[2] - a[2]) / w], w, h, far: far + c[1] * 0.4 });
  }
  return into;
}

/** @param houses [{ id, x0, x1, z0, z1, height, goals, panes }] */
export function drumDamage(M, houses) {
  const root = new THREE.Group(), r = seeded(5);
  const paneMat = new THREE.MeshStandardMaterial({ map: paneSheet(), alphaTest: 0.4, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const wallMat = new THREE.MeshStandardMaterial({ map: wallSheet(), transparent: true, depthWrite: false, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  const quads = (list) => { // [points of a rectangle, uv of them]
    const g = new THREE.BufferGeometry(), idx = [];
    g.setAttribute('position', new THREE.Float32BufferAttribute(list.flatMap((q) => q.p.flat()), 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(list.flatMap((q) => [q.n, q.n, q.n, q.n].flat()), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(list.flatMap((q) => q.t.flat()), 2));
    list.forEach((_, k) => idx.push(k * 4, k * 4 + 1, k * 4 + 2, k * 4, k * 4 + 2, k * 4 + 3)); g.setIndex(idx);
    return g;
  };
  const spot = (o, x, y, out) => o.c.map((v, i) => v + o.u[i] * x + o.n[i] * out + (i === 1 ? y : 0));
  for (const h of houses) {
    h.panes.sort((a, b) => a.far - b.far);
    h.glass = new THREE.Mesh(quads(h.panes.map((o, k) => { const u = (k * 7 % 4 % 2) / 2, v = ((k * 7 % 4) >> 1) / 2, w = o.w / 2 - 0.05, t = o.h / 2 - 0.05, m = k % 3 === 1; return { n: o.n, p: [spot(o, -w, -t, 0.02), spot(o, w, -t, 0.02), spot(o, w, t, 0.02), spot(o, -w, t, 0.02)], t: [[u + (m ? 0.5 : 0), v], [u + (m ? 0 : 0.5), v], [u + (m ? 0 : 0.5), v + 0.5], [u + (m ? 0.5 : 0), v + 0.5]] }; })), paneMat);
    h.glass.receiveShadow = true; h.glass.frustumCulled = false; h.all = [...h.glass.geometry.index.array]; h.broken = new Set();
    root.add(h.glass);
    h.lost = () => h.panes.map((_, k) => k).filter((k) => h.broken.has(k) || h.near?.has(k));
  }
  const scars = new THREE.Group(), first = new THREE.Mesh(quads([{ n: [0, 1, 0], p: [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]], t: [[0, 0], [0, 0], [0, 0], [0, 0]] }]), wallMat);
  root.add(scars, first); // `first` has no size: it is there so that the material is ready before the fall
  const show = (h) => { const on = h.lost(); h.glass.geometry.setIndex(on.flatMap((k) => h.all.slice(k * 6, k * 6 + 6))); h.glass.visible = on.length > 0; };
  /** a rectangle of the wall sheet on a front, cut into cells: none lies over a window */
  function onWall(h, side, cell, x, y, wide, high) {
    const { u, n } = side, len = side.len, X0 = max(0, x - wide / 2), X1 = min(len, x + wide / 2), Y0 = max(0.05, y - high / 2), Y1 = min(h.height - 0.35, y + high / 2), xs = [X0, X1], ys = [Y0, Y1], holes = [];
    for (const o of h.panes) if (o.n[0] * n[0] + o.n[2] * n[2] > 0.9) { const m = (o.c[0] - side.a[0]) * u[0] + (o.c[2] - side.a[2]) * u[2], q = [m - o.w / 2 - 0.03, m + o.w / 2 + 0.03, o.c[1] - o.h / 2 - 0.12, o.c[1] + o.h / 2 + 0.03]; if (q[1] < X0 || q[0] > X1 || q[3] < Y0 || q[2] > Y1) continue; holes.push(q); xs.push(q[0], q[1]); ys.push(q[2], q[3]); }
    const line = (l, a, b) => [...new Set(l)].filter((v) => v >= a && v <= b).sort((p, q) => p - q), gx = line(xs, X0, X1), gy = line(ys, Y0, Y1), out = [];
    for (let i = 0; i + 1 < gx.length; i++) for (let j = 0; j + 1 < gy.length; j++) {
      const mx = (gx[i] + gx[i + 1]) / 2, my = (gy[j] + gy[j + 1]) / 2;
      if (holes.some((q) => mx > q[0] && mx < q[1] && my > q[2] && my < q[3])) continue;
      const P = (a, b) => [side.a[0] + u[0] * a + n[0] * 0.025, b, side.a[2] + u[2] * a + n[2] * 0.025], T = (a, b) => [(cell + (a - x + wide / 2) / wide) / 3, (b - y + high / 2) / high];
      out.push({ n, p: [P(gx[i], gy[j]), P(gx[i + 1], gy[j]), P(gx[i + 1], gy[j + 1]), P(gx[i], gy[j + 1])], t: [T(gx[i], gy[j]), T(gx[i + 1], gy[j]), T(gx[i + 1], gy[j + 1]), T(gx[i], gy[j + 1])] });
    }
    return out;
  }
  /** the front of a house that looks at the Drum */
  function facing(h) {
    const cx = (h.x0 + h.x1) / 2, cz = (h.z0 + h.z1) / 2;
    if (abs(cx) > abs(cz)) return cx > 0 ? { a: [h.x0, 0, h.z0], u: [0, 0, 1], n: [-1, 0, 0], len: h.z1 - h.z0 } : { a: [h.x1, 0, h.z1], u: [0, 0, -1], n: [1, 0, 0], len: h.z1 - h.z0 };
    return cz > 0 ? { a: [h.x1, 0, h.z0], u: [-1, 0, 0], n: [0, 0, -1], len: h.x1 - h.x0 } : { a: [h.x0, 0, h.z1], u: [1, 0, 0], n: [0, 0, 1], len: h.x1 - h.x0 };
  }
  function scar(h, hit) {
    const side = facing(h), g = new THREE.Group(), shaken = (hit.body ?? 0) < 0, hard = min(1, max(0.25, hit.hit * 1.6)), light = hit.hit <= 0.1;
    const x = shaken ? side.len / 2 : min(side.len - 0.8, max(0.8, (hit.pos[0] - side.a[0]) * side.u[0] + (hit.pos[2] - side.a[2]) * side.u[2])), y = shaken ? h.height / 2 : min(h.height - 1.4, max(1.1, hit.pos[1])), wide = light ? 2.6 : 3 + 3.4 * hard;
    const list = shaken ? [0.18, 0.5, 0.82].flatMap((k, i) => onWall(h, side, 2, side.len * k, h.height * 0.5, (i % 2 ? -1 : 1) * 0 + 6.4, h.height)) : [...onWall(h, side, light ? 1 : 0, x, y, wide, wide), ...(hard > 0.45 && !light ? onWall(h, side, 2, x + (x > side.len / 2 ? -2.6 : 2.6), h.height * 0.5, 5.4, h.height) : [])];
    if (list.length) { const m = new THREE.Mesh(quads(list), wallMat); m.receiveShadow = true; g.add(m); }
    // the windows round it, and what lies at the foot of the wall
    h.near = new Set(h.panes.map((_, k) => k).filter((k) => { const o = h.panes[k], d = hypot((o.c[0] - side.a[0]) * side.u[0] + (o.c[2] - side.a[2]) * side.u[2] - x, o.c[1] - y); return shaken ? (k * 7) % 10 < 4 : d < (light ? 1.7 : 1.6 + wide * 0.6) && (d < wide * 0.55 || k % 3); }));
    if (!light) {
      const parts = [], at = (a, out) => [side.a[0] + side.u[0] * a + side.n[0] * out, side.a[2] + side.u[2] * a + side.n[2] * out];
      for (let k = 0; k < (shaken ? 26 : 12 + 22 * hard); k++) {
        const [px, pz] = at(shaken ? r(side.len) : x + r(wide * 0.6, -wide * 0.6), r(1.7, 0.15) ** 1.4), s = r(0.34, 0.1);
        parts.push(k % 3 ? { k: 'box', c: [px, s * 0.3, pz], s: [0.24, 0.12, 0.13], ry: r(6), rx: r(0.6, -0.6), m: 'brick', t: 0xc08a74 } : raw(rock(r, s, 0.6).translate(px, s * 0.3, pz), 'broken'));
      }
      for (const name of ['brick', 'broken']) { const l = parts.filter((p) => p.m === name); if (l.length) { const m = new THREE.Mesh(merge(l), M[name]); m.castShadow = m.receiveShadow = true; g.add(m); } }
    }
    return g;
  }

  // a real hit tears the house open (bite.js); its meshes are made ready once, while the page still loads
  const seen = new Map(), bites = createBites(), warm = bites.warmer();
  root.add(warm);
  function* prepare() { yield* prepareHurt(root.parent, root, houses); bites.ready([...hurtMeshes(root.parent), ...houses.map((h) => h.glass)]); }
  const torn = (h, hit) => { const g = (hit.body ?? 0) >= 0 && hit.hit > 0.1 && bites.open(h, wallAt(h, hit, [0, 0], root.parent), hit.hit, hit.tick + h.id.length); if (g) g.userData.tick = hit.tick; return g; };
  for (const h of houses) show(h);
  return {
    group: root, prepare,
    /** n broken windows in all, the nearest ones first, shared among the houses of this job */
    setWindows(n) {
      const now = houses.filter((h) => h.on), fresh = [], order = now.flatMap((h) => h.panes.map((o, k) => ({ h, k, o }))).sort((a, b) => a.o.far + (a.k * 5 % 7) * 1.3 - b.o.far - (b.k * 5 % 7) * 1.3).slice(0, max(0, round(n || 0)));
      for (const h of now) {
        const want = new Set(order.filter((e) => e.h === h).map((e) => e.k));
        if (want.size === h.broken.size && [...want].every((k) => h.broken.has(k))) continue;
        for (const k of want) if (!h.broken.has(k)) fresh.push({ pos: h.panes[k].c, normal: h.panes[k].n });
        h.broken = want; show(h);
      }
      return fresh;
    },
    setWallHits(hits) {
      const want = new Set((hits ?? []).map((o) => o.id)), fresh = [];
      for (const [id, g] of seen) if (!want.has(id)) { scars.remove(g); g.userData.close?.(); g.traverse((o) => o.geometry?.dispose()); seen.delete(id); const h = houses.find((o) => o.id === id); h.near = null; show(h); }
      for (const hit of hits ?? []) { const h = houses.find((o) => o.id === hit.id); if (!h || seen.has(hit.id)) continue; const g = torn(h, hit) || scar(h, hit); warm.visible = false; scars.add(g); seen.set(hit.id, g); show(h); fresh.push(hit); }
      return fresh;
    },
    pose(tick) { for (const g of seen.values()) g.userData.pose?.(Math.max(0, (tick - g.userData.tick) / 60)); },
    reset() { this.setWindows(0); this.setWallHits([]); },
    setGoal(goal) { for (const h of houses) { h.on = h.goals.includes(goal); h.glass.visible = h.on && h.lost().length > 0; } },
  };
}

// ---------------- light things in the way
const HULL = new WeakMap();
/** points on a piece, in its own space: corners and the middles between them */
function pointsOf(b, i, list) {
  if (HULL.get(list)?.[i]) return HULL.get(list)[i];
  const c = [];
  for (const p of b.parts) { if (p.hull) for (let k = 0; k < p.hull.length; k += 3) c.push([0, 1, 2].map((n) => p.pos[n] + p.hull[k + n])); else for (let k = 0; k < 8; k++) c.push([0, 1, 2].map((n) => p.pos[n] + p.size[n] * ((k >> n & 1) - 0.5))); }
  const out = [...c]; for (let i2 = 0; i2 < c.length; i2++) for (let j = i2 + 1; j < c.length; j++) out.push(c[i2].map((v, n) => (v + c[j][n]) / 2));
  (HULL.get(list) ?? HULL.set(list, []).get(list))[i] = out;
  return out;
}
/**
 * things: [{ at: [x, z], reach, high, put(k, way) }]: put shows the thing k = 0 (whole) to 1 (crushed), pushed along `way` [x, z].
 * The bodies of a run are followed as far as it is shown; the first piece that comes into a thing's place crushes it.
 */
export function createKnocks(building, things) {
  const { bodies } = building, size = bodies.map((b) => hypot(...b.size) / 2);
  let run = null, upTo = 0, hit = things.map(() => null);
  for (const t of things) t.put(0, [0, 0]);
  function look(t) {
    const pose = run.pose(t), before = run.pose(max(0, t - 3)).slice();
    bodies.forEach((b, i) => {
      const o = i * 7, x = pose[o], y = pose[o + 1], z = pose[o + 2];
      if (y < -20 || x * x + z * z < (19.4 - size[i]) ** 2) return;
      things.forEach((th, k) => {
        if (hit[k] || hypot(x - th.at[0], z - th.at[1]) > size[i] + th.reach || y - size[i] > th.high) return;
        const [qx, qy, qz, qw] = pose.slice(o + 3, o + 7);
        if (!pointsOf(b, i, bodies).some(([px, py, pz]) => {
          const tx = 2 * (qy * pz - qz * py), ty = 2 * (qz * px - qx * pz), tz = 2 * (qx * py - qy * px);
          return y + py + qw * ty + qz * tx - qx * tz < th.high && hypot(x + px + qw * tx + qy * tz - qz * ty - th.at[0], z + pz + qw * tz + qx * ty - qy * tx - th.at[1]) < th.reach;
        })) return;
        const vx = x - before[o], vz = z - before[o + 2], out = hypot(...th.at), v = hypot(vx, vz), way = v > 0.02 ? [vx / v + th.at[0] / out, vz / v + th.at[1] / out] : th.at, l = hypot(...way) || 1;
        hit[k] = { tick: t, way: way.map((c) => c / l) };
      });
    });
  }
  return {
    setRun(next) { run = next; upTo = next ? next.fireTick ?? 0 : 0; hit = things.map(() => null); for (const t of things) t.put(0, [0, 0]); },
    pose(tick) {
      if (!run) return;
      for (; upTo + 3 <= min(tick, run.ticks); upTo += 3) look(upTo + 3);
      things.forEach((t, k) => { const h = hit[k], a = h ? min(1, max(0, (tick - h.tick) / 22)) : 0; if (a !== t.was) { t.was = a; t.put(a * (2 - a), h?.way ?? [0, 0]); } });
    },
    hits: () => hit,
  };
}
