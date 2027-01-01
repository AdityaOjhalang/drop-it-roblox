// A calm small 2D picture frame showing the last fall in one slate-stone colour with crisp edges,
// without overlapping the excavator, houses, or needing a second WebGL context.

const CORNERS = [
  [-0.5, -0.5, -0.5], [0.5, -0.5, -0.5], [0.5, 0.5, -0.5], [-0.5, 0.5, -0.5],
  [-0.5, -0.5, 0.5], [0.5, -0.5, 0.5], [0.5, 0.5, 0.5], [-0.5, 0.5, 0.5],
];
const FACES = [
  { idx: [4, 5, 6, 7], n: [0, 0, 1] },
  { idx: [1, 0, 3, 2], n: [0, 0, -1] },
  { idx: [5, 1, 2, 6], n: [1, 0, 0] },
  { idx: [0, 4, 7, 3], n: [-1, 0, 0] },
  { idx: [7, 6, 2, 3], n: [0, 1, 0] },
  { idx: [0, 1, 5, 4], n: [0, -1, 0] },
];
const SHADES = ['#d3dce5', '#b9c6d2', '#9aaab8', '#7d8f9f'];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const qrot = (q, v) => {
  const [qx, qy, qz, qw] = q, [vx, vy, vz] = v;
  const tx = 2 * (qy * vz - qz * vy), ty = 2 * (qz * vx - qx * vz), tz = 2 * (qx * vy - qy * vx);
  return [vx + qw * tx + qy * tz - qz * ty, vy + qw * ty + qz * tx - qx * tz, vz + qw * tz + qx * ty - qy * tx];
};

export function createLastFrame(canvas, building) {
  const g = canvas.getContext('2d');
  const xs = building.grid.x, zs = building.grid.z;
  const levels = building.grid.levels;
  const tall = levels ? levels[building.grid.storeys] : building.grid.storeys * building.grid.height;
  const light = norm([0.45, 0.85, 0.55]);
  const parts = building.bodies.flatMap((b, i) => b.parts.map((p) => ({ i, p, kind: b.kind })));

  // Fit the camera cleanly to the 3D bounds of both the house and the active landing zone
  let cachedKey = '', view = null;
  function fitCamera(zone, w, h, near) {
    const key = `${near?.id ?? ''}${Math.round(w)}x${Math.round(h)}:${zone ? `${zone.x0},${zone.x1},${zone.z0},${zone.z1}` : ''}`;
    if (key === cachedKey && view) return view;
    cachedKey = key;
    const all = [{ x0: xs[0], x1: xs[xs.length - 1], z0: zs[0], z1: zs[zs.length - 1] }, zone, near].filter(Boolean);
    const x0 = Math.min(...all.map((o) => o.x0)), x1 = Math.max(...all.map((o) => o.x1)), z0 = Math.min(...all.map((o) => o.z0)), z1 = Math.max(...all.map((o) => o.z1));
    const longZ = (z1 - z0) > (x1 - x0) * 1.45;
    // View a long strip from a clear 3/4 side-elevated angle so the whole length fills the inset horizontally
    const yaw = longZ ? 1.12 : 0.54;
    const pitch = longZ ? 0.54 : 0.44;
    const back = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)];
    const fwd = [-back[0], -back[1], -back[2]];
    const right = norm(cross(fwd, [0, 1, 0]));
    const up = cross(right, fwd);
    // Include ground zone corners and the house's realistic settled/standing vertical envelope
    const envH = building.golf ? tall * 1.4 : longZ ? Math.min(tall * 0.52, 38) : tall * (building.wobble ? 1.1 : 0.92);
    const pts = [];
    for (const x of [x0, x1]) for (const z of [z0, z1]) pts.push([x, 0, z]);
    for (const x of [xs[0], xs[xs.length - 1]]) for (const z of [zs[0], zs[zs.length - 1]]) pts.push([x, envH, z]);
    const scale = Math.min(w / 1.45, h) * 1.45;
    const halfX = (w * 0.44) / scale, halfY = (h * 0.44) / scale;
    const target = [(x0 + x1) / 2, envH * 0.28, (z0 + z1) / 2];
    let dist = 80;
    for (let round = 0; round < 6; round++) {
      const rel = pts.map((p) => sub(p, target));
      dist = Math.max(12, ...rel.map((p) => dot(p, back) + Math.max(Math.abs(dot(p, right)) / halfX, Math.abs(dot(p, up)) / halfY)));
      for (const [axis, lim] of [[right, halfX], [up, halfY]]) {
        const seen = rel.map((p) => dot(p, axis) / Math.max(1, dist - dot(p, back)));
        const shift = ((Math.max(...seen) + Math.min(...seen)) / 2) * dist;
        target[0] += axis[0] * shift; target[1] += axis[1] * shift; target[2] += axis[2] * shift;
      }
    }
    const cam = [target[0] + back[0] * dist, target[1] + back[1] * dist, target[2] + back[2] * dist];
    view = { cam, fwd, right, up, scale };
    return view;
  }

  /** show: a still for the result instead of the frame: { w, h, ids: supports in red, seen through everything, marks: supports with a number, label: id => text, body: the piece in red, near: the neighbour it struck } */
  function draw(run, tick, zone, show) {
    const r = show ? { width: show.w, height: show.h } : canvas.getBoundingClientRect(), dpr = show ? 2 : Math.min(2, devicePixelRatio || 1);
    const w = Math.max(1, r.width), h = Math.max(1, r.height);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    // calm sky-paper backdrop
    const bg = g.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#cfd9e2'); bg.addColorStop(0.55, '#e5eaef'); bg.addColorStop(0.55, '#c8c4ba'); bg.addColorStop(1, '#b6b1a6');
    g.fillStyle = bg; g.fillRect(0, 0, w, h);

    const c = run.ball?.green, green = c && { x0: c.x - c.r, x1: c.x + c.r, z0: c.z - c.r, z1: c.z + c.r }; // Hole in One: the green, the hole and the ball
    const { cam, fwd, right, up, scale } = fitCamera(zone ?? green, w, h, show?.near);
    const proj = (pt) => {
      const d = sub(pt, cam), z = dot(d, fwd);
      if (z < 0.5) return null;
      return [w / 2 + (dot(d, right) / z) * scale, h / 2 - (dot(d, up) / z) * scale, z];
    };

    // flat zone outline on the ground
    if (zone) {
      const pts = [[zone.x0, 0, zone.z0], [zone.x1, 0, zone.z0], [zone.x1, 0, zone.z1], [zone.x0, 0, zone.z1]].map(proj);
      if (pts.every(Boolean)) {
        g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath();
        g.fillStyle = 'rgba(210,165,45,0.22)'; g.fill();
        g.strokeStyle = 'rgba(170,125,20,0.85)'; g.lineWidth = 1.5; g.setLineDash([5, 4]); g.stroke(); g.setLineDash([]);
      }
    }

    const round = (x, y, z, r, color) => { const p = Array.from({ length: 28 }, (_, k) => proj([x + Math.cos(k / 14 * Math.PI) * r, y, z + Math.sin(k / 14 * Math.PI) * r])); if (!p.every(Boolean)) return; g.beginPath(); p.forEach(([a, b], i) => (i ? g.lineTo(a, b) : g.moveTo(a, b))); g.fillStyle = color; g.fill(); };
    if (c) { round(c.x, 0, c.z, c.r, '#8fc46a'); round(c.x, 0, c.z, c.hole, '#22301c'); }
    const pose = run.pose(Math.max(0, Math.min(tick, run.ticks)));
    const quads = [], red = new Set(show?.ids.map((id) => building.members[building.index.get(id)]?.body)), over = [];
    if (show?.near) { // the neighbour, as a plain box
      const { x0, x1, z0, z1, height } = show.near, verts = CORNERS.map(([u, v, t]) => proj([(x0 + x1) / 2 + u * (x1 - x0), (v + 0.5) * height, (z0 + z1) / 2 + t * (z1 - z0)]));
      if (verts.every(Boolean)) for (const f of FACES) if (dot(f.n, fwd) < 0.05) { const p4 = f.idx.map((i) => verts[i]); quads.push({ p4, depth: p4.reduce((a, p) => a + p[2], 0) / 4, shade: f.n[1] ? '#d9a27c' : f.n[2] ? '#c98a62' : '#a96f4d' }); }
    }
    for (const o of parts) {
      const a = o.i * 7, py = pose[a + 1];
      if (py < -20) continue;
      const q = [pose[a + 3], pose[a + 4], pose[a + 5], pose[a + 6]];
      const off = qrot(q, o.p.pos);
      const cx = pose[a] + off[0], cy = py + off[1], cz = pose[a + 2] + off[2];
      const [sx, sy, sz] = o.p.size;
      const verts = CORNERS.map(([u, v, t]) => {
        const wv = qrot(q, [u * sx, v * sy, t * sz]);
        return proj([cx + wv[0], cy + wv[1], cz + wv[2]]);
      });
      if (verts.some((v) => !v)) continue;
      for (const f of FACES) {
        const wn = qrot(q, f.n);
        if (dot(wn, fwd) >= 0.05) continue;
        const p4 = f.idx.map((idx) => verts[idx]);
        const depth = (p4[0][2] + p4[1][2] + p4[2][2] + p4[3][2]) / 4;
        const lit = dot(wn, light);
        const shade = lit > 0.65 ? SHADES[0] : lit > 0.25 ? SHADES[1] : lit > -0.15 ? SHADES[2] : SHADES[3];
        const mine = show && (red.has(o.i) || o.i === show.body);
        (mine ? over : quads).push({ p4, depth, shade: mine ? (lit > 0.25 ? '#e8432a' : '#b92c17') : shade });
      }
    }
    quads.sort((a, b) => b.depth - a.depth);
    quads.push(...over.sort((a, b) => b.depth - a.depth));
    g.lineWidth = 0.7;
    g.strokeStyle = '#33414e';
    g.lineJoin = 'round';
    for (const q of quads) {
      g.beginPath();
      q.p4.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.closePath();
      g.fillStyle = q.shade;
      g.fill();
      g.stroke();
    }
    if (c) {
      const o = Math.floor(Math.max(0, Math.min(tick, run.ticks))) * 7, [x, y, z] = run.ball.track.subarray(o, o + 3), p = proj([x, y, z]), foot = proj([c.x, 0, c.z - c.hole - 1]), tip = proj([c.x, 15, c.z - c.hole - 1]);
      if (foot && tip) { g.strokeStyle = '#33414e'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(foot[0], foot[1]); g.lineTo(tip[0], tip[1]); g.stroke(); g.fillStyle = '#d8282c'; g.beginPath(); g.moveTo(tip[0], tip[1]); g.lineTo(tip[0] + 13, tip[1] + 4); g.lineTo(tip[0], tip[1] + 8); g.fill(); }
      if (p) { g.beginPath(); g.arc(p[0], p[1], run.ball.radius / p[2] * scale, 0, 7); g.fillStyle = '#fff'; g.fill(); g.strokeStyle = '#33414e'; g.lineWidth = 1.4; g.stroke(); }
    }
    if (!show) return;
    g.strokeStyle = '#c9260f'; g.lineWidth = 2.6;
    for (const { p4 } of over) { g.beginPath(); p4.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.stroke(); } // thin columns are seen too
    // red pencil: a ring round the piece that struck, a number at every support that fired first
    g.strokeStyle = '#c9260f'; g.lineWidth = 3.5;
    if (show.body >= 0) { const p = proj([pose[show.body * 7], Math.max(0.5, pose[show.body * 7 + 1]), pose[show.body * 7 + 2]]); if (p) { g.beginPath(); g.ellipse(p[0], p[1], 30, 24, -0.2, 0, 7); g.stroke(); } }
    const put = [];
    for (const id of show.marks) {
      const text = show.label(id), m = building.members[building.index.get(id)], p = text && proj([m.pos[0], m.pos[1], m.pos[2]]);
      if (!p || put.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 17)) continue;
      put.push(p);
      g.beginPath(); g.arc(p[0], p[1], 10, 0, 7); g.fillStyle = '#c9260f'; g.fill(); g.lineWidth = 1.5; g.strokeStyle = '#fff'; g.stroke();
      g.fillStyle = '#fff'; g.font = '700 13px Rubik, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, p[0], p[1] + 0.5);
    }
  }
  return { draw };
}
