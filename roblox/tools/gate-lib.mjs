// Shared by the gate tools: pose coding, measuring a fall, drawing it. Metres, seconds.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
export const ROBLOX = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const RESULTS = path.join(ROBLOX, 'studio', 'results'); // small, in Git: numbers and a few examples
export const RAW = path.join(ROBLOX, 'studio', 'raw'); // recordings and drawings, not in Git

// One piece = 17 characters: x y z in cm (3 each), quaternion x y z w (2 each)
const AZ = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', VAL = Object.fromEntries([...AZ].map((c, i) => [c, i]));
const put = (v, n) => { let s = ''; for (; n--; v = Math.floor(v / 64)) s = AZ[v % 64] + s; return s; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export function encode(pose) {
  let s = '';
  for (let i = 0; i < pose.length; i += 7) for (let k = 0; k < 7; k++) s += k < 3 ? put(clamp(Math.round(pose[i + k] * 100) + 131072, 0, 262143), 3) : put(clamp(Math.round((pose[i + k] + 1) * 2047), 0, 4095), 2);
  return s;
}
export function decode(s) {
  const out = [];
  for (let c = 0; c < s.length;) for (let k = 0; k < 7; k++) { let v = 0; for (let n = k < 3 ? 3 : 2; n--;) v = v * 64 + VAL[s[c++]]; out.push(k < 3 ? (v - 131072) / 100 : v / 2047 - 1); }
  return out;
}
const rot = (q, [x, y, z]) => { const [a, b, c, w] = q, tx = 2 * (b * z - c * y), ty = 2 * (c * x - a * z), tz = 2 * (a * y - b * x); return [x + w * tx + b * tz - c * ty, y + w * ty + c * tx - a * tz, z + w * tz + a * ty - b * tx]; };
/** The solid boxes of a piece as 8 corners each. */
export function corners(b, pose, i, parts) {
  const p = pose.slice(i * 7, i * 7 + 3), q = pose.slice(i * 7 + 3, i * 7 + 7);
  return parts.map((o) => [0, 1, 2, 3, 4, 5, 6, 7].map((c) => { const r = rot(q, [0, 1, 2].map((k) => o.pos[k] + o.size[k] * ((c >> k & 1) - 0.5))); return r.map((v, k) => v + p[k]); }));
}
export function hull(pts) {
  const s = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]), half = (l) => { const h = []; for (const p of l) { while (h.length > 1 && (h.at(-1)[0] - h.at(-2)[0]) * (p[1] - h.at(-2)[1]) - (h.at(-1)[1] - h.at(-2)[1]) * (p[0] - h.at(-2)[0]) <= 0) h.pop(); h.push(p); } h.pop(); return h; };
  return [...half(s), ...half(s.reverse())];
}
const within = (h, x, y) => h.every((p, i) => { const n = h[(i + 1) % h.length]; return (n[0] - p[0]) * (y - p[1]) - (n[1] - p[1]) * (x - p[0]) >= 0; });
export const partsOf = (b, i, smashed) => (smashed.has(i) ? b.lump : b.parts);

/** Same formulas as pro/src/sim/explain.js (share in the zone, kind of fall), from poses only.
 *  frames: [{t, pose}], smashed: Map(body -> t), absent: Set */
export function measure(house, frames, smashed, absent, goal) {
  const { bodies, zones } = house, zone = zones[goal], end = frames.at(-1).pose, H = house.height, last = Math.max(...bodies.map((b) => b.storey));
  let all = 0, fallen = 0, inside = 0, dx = 0, dz = 0, top = 0, below = 0, lost = 0, coreUp = false, reach = 0;
  const cells = new Set();
  bodies.forEach((b, i) => {
    if (absent.has(i)) return;
    const p = end.slice(i * 7, i * 7 + 7), up = 1 - 2 * (p[3] ** 2 + p[5] ** 2), sm = smashed.has(i);
    all += b.mass; dx += b.mass * (p[0] - b.pos[0]); dz += b.mass * (p[2] - b.pos[2]);
    if (p[1] < -1) below++;
    if (Math.abs(p[0]) > 60 || Math.abs(p[2]) > 60) lost++;
    if (!sm) top = Math.max(top, p[1] + b.size[1] / 2 * Math.max(0, up));
    if (!sm && b.pos[1] - p[1] < 1 && up > 0.94) { if (b.kind === 'core' && b.storey > 0) coreUp = true; return; }
    fallen += b.mass;
    const pts = b.kind === 'slab' ? [[-1, -1], [1, -1], [-1, 1], [1, 1]] : [[0, 0]];
    for (const [u, w] of pts) { const r = rot(p.slice(3), [u * b.size[0] / 4, 0, w * b.size[2] / 4]), x = p[0] + r[0], z = p[2] + r[2]; if (x > zone.x0 && x < zone.x1 && z > zone.z0 && z < zone.z1) inside += b.mass / pts.length; }
    if (b.kind === 'slab') for (const c of corners(b, end, i, b.parts)) {
      const h = hull(c.map((v) => [v[0], v[2]])), xs = h.map((v) => v[0]), zs = h.map((v) => v[1]);
      for (const v of h) reach = Math.max(reach, Math.abs(v[0]) - 15, Math.abs(v[1]) - 6.3);
      for (let x = Math.floor(Math.min(...xs)); x < Math.max(...xs); x++) for (let z = Math.floor(Math.min(...zs)); z < Math.max(...zs); z++) if (within(h, x + 0.5, z + 0.5)) cells.add(`${x},${z}`);
    }
  });
  dx /= all; dz /= all;
  const far = Math.hypot(dx, dz), fallenPct = fallen / all * 100;
  const roof = bodies.map((b, i) => i).filter((i) => bodies[i].kind === 'slab' && bodies[i].storey === last), outer = (i) => Math.abs(bodies[i].pos[0]) > 11;
  const when = (l) => l.reduce((s, i) => s + (frames.find((f) => bodies[i].pos[1] - f.pose[i * 7 + 1] >= 1) ?? frames.at(-1)).t, 0) / l.length;
  const lead = when(roof.filter(outer)) - when(roof.filter((i) => !outer(i)));
  const how = fallenPct < 10 ? 'stands' : fallenPct < 80 ? (coreUp ? 'turned' : 'partly') : far > 3.2 ? 'laid' : lead > 0.2 ? 'folded' : 'dropped';
  return { how, inZonePct: inside / all * 100, fallenPct, move: [dx, dz], topPct: top / H * 100, middleLead: lead, areaM2: cells.size, reachM: reach, belowGround: below, farAway: lost, cells: [...cells] };
}
/** 1: same outline. 0: nothing in common. */
export const overlap = (a, b) => { const A = new Set(a), n = b.filter((c) => A.has(c)).length; return n / (A.size + b.length - n || 1); };

/** Rows of side (x), front (z) and top views at some times. */
export function draw(house, run, times, title) {
  const up = Math.ceil(house.height * 1.25), side = Math.max(40, house.height * 0.7);
  const COL = { slab: '#8fa3b0', column: '#d9803a', core: '#7a5bb0', wall: '#b5483a', partition: '#d8b46a' };
  const views = [['long side (x, y)', 0, 1, 2, -side, side, 0, up], ['short side (z, y)', 2, 1, 0, -side * 0.55, side * 0.95, 0, up], ['top (x, z), car park below', 0, 2, 1, -side, side, -side * 0.55, side * 0.95]];
  const k = 200 / side; let y = 26, out = '', W = 0;
  for (const t of times) {
    const f = run.frames.reduce((a, b) => (Math.abs(b.t - t) < Math.abs(a.t - t) ? b : a));
    let x0 = 8, h = 0;
    for (const [name, u, v, d, ulo, uhi, vlo, vhi] of views) {
      const w = (uhi - ulo) * k, hh = (vhi - vlo) * k, X = (a) => (x0 + (a - ulo) * k).toFixed(1), Y = (b) => (v === 1 ? y + hh - (b - vlo) * k : y + (b - vlo) * k).toFixed(1);
      out += `<rect x="${x0}" y="${y}" width="${w}" height="${hh}" fill="#f4f1ea"/><text x="${x0 + 3}" y="${y + 11}">${f.t.toFixed(1)} s, ${name}</text>`;
      if (v === 2) { const z = house.zones[run.goal]; out += `<rect x="${X(z.x0)}" y="${Y(z.z0)}" width="${(z.x1 - z.x0) * k}" height="${(z.z1 - z.z0) * k}" fill="none" stroke="#2a7" stroke-dasharray="4"/><rect x="${X(-15)}" y="${Y(-6.3)}" width="${30 * k}" height="${12.6 * k}" fill="none" stroke="#999"/>`; }
      const polys = [];
      house.bodies.forEach((b, i) => {
        if (run.absent.has(i)) return;
        const sm = run.smashed.has(i) && run.smashed.get(i) <= f.t;
        for (const c of corners(b, f.pose, i, sm ? b.lump : b.parts)) polys.push([c.reduce((s, q) => s + q[d], 0) * (d === 0 ? 1 : 1), hull(c.map((q) => [q[u], q[v]])).map((q) => `${X(q[0])},${Y(q[1])}`).join(' '), COL[b.kind]]);
      });
      polys.sort((a, b) => a[0] - b[0]);
      out += `<svg>` + polys.map((p) => `<polygon points="${p[1]}" fill="${p[2]}" stroke="#333" stroke-width=".4"/>`).join('') + '</svg>';
      x0 += w + 8; h = Math.max(h, hh); W = Math.max(W, x0);
    }
    y += h + 8;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${y}" font-family="sans-serif" font-size="10"><rect width="100%" height="100%" fill="#fff"/><text x="8" y="17" font-size="14">${title}</text>${out}</svg>`;
}
/** A plain frame on the same grid as Harbour House with any number of storeys. Two plans: middle first, front first.
 *  On the ground floor and on every 'cutEvery'th floor. What breaks after that is decided by the rule "land" in Studio. */
export function tallHouse(storeys, cutEvery = 8) {
  const { zones, neighbours, gridX, gridZ, bodies: six } = loadHouse(), bodies = [];
  const floor = six.filter((b) => b.storey === 1 && ['column', 'core', 'slab'].includes(b.kind));
  for (let s = 0; s < storeys; s++) for (const b of floor) {
    const wide = b.kind === 'column' ? 1 + 0.5 * (storeys - s) / storeys : 1, grow = (o) => o.map((p) => ({ pos: p.pos, size: [p.size[0] * wide, p.size[1], p.size[2] * wide] }));
    bodies.push({ ...b, id: b.kind === 'slab' ? `F${s}-${b.id.split('-')[1]}` : `${b.id.split('-')[0]}-${s}`, storey: s, pos: [b.pos[0], b.pos[1] + (s - 1) * 3.2, b.pos[2]], size: grow([b])[0].size, mass: b.mass * wide * wide, parts: grow(b.parts), lump: grow(b.lump), rest: 0.5, tough: 1 });
  }
  const plan = (goal, when) => {
    const events = [];
    bodies.forEach((b, i) => { if (b.kind !== 'slab' && b.storey % cutEvery === 0) { const t = when(b); if (t !== null) events.push([0.5 + t + b.storey / cutEvery * 0.3, 'smash', i + 1, 'blast']); } });
    events.sort((a, b) => a[0] - b[0]);
    events.splice(1, 0, [events[0][0], 'release', 0]);
    return { goal, absent: [], events: events.map(([t, ...r]) => [Math.round(t * 1000) / 1000, ...r]) };
  };
  return { height: storeys * 3.2, storeys, zones, neighbours, gridX, gridZ, bodies, plans: {
    middle: plan('footprint', (b) => (b.kind === 'core' ? 0 : (Math.abs(b.pos[0]) / 6 - 0.5) * 0.5 + (Math.abs(b.pos[2]) > 4 ? 0.3 : 0))),
    side: plan('carpark', (b) => (b.kind === 'core' ? (b.pos[2] > 0 ? 0.6 : 1.2) : b.pos[2] < -4 ? null : (6.3 - b.pos[2]) / 4.2 * 0.6)) } };
}
export const lua = (v) => Array.isArray(v) ? `{${v.map(lua).join(',')}}` : v && typeof v === 'object' ? `{${Object.entries(v).map(([k, w]) => `${k}=${lua(w)}`).join(',')}}` : JSON.stringify(v);
export const loadHouse = () => JSON.parse(fs.readFileSync(path.join(RAW, 'web.json'), 'utf8'));
export function toRun(raw, web) { return { ...raw, absent: new Set(web.absent), smashed: raw.smashed ? new Map(raw.smashed.map(([i, t]) => [i - 1, t])) : new Map(web.events.filter((e) => e[1] === 'smash').map((e) => [e[2] - 1, e[0]])), frames: raw.frames.map((f) => ({ t: f.t, pose: decode(f.p) })) }; }
