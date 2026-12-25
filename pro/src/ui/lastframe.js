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
  const wide = xs[xs.length - 1] - xs[0], tall = building.grid.storeys * building.grid.height;
  const size = Math.max(wide / 30, tall / 19.2);
  const target = [0, tall * 0.34, 2];
  const cam = [28 * size, tall * 0.72 + 12 * size, 48 * size];
  const fwd = norm(sub(target, cam));
  const right = norm(cross(fwd, [0, 1, 0]));
  const up = cross(right, fwd);
  const light = norm([0.45, 0.85, 0.55]);
  const parts = building.bodies.flatMap((b, i) => b.parts.map((p) => ({ i, p, kind: b.kind })));

  function draw(run, tick, zone) {
    const r = canvas.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
    const w = Math.max(1, r.width), h = Math.max(1, r.height);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    // calm sky-paper backdrop
    const bg = g.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#cfd9e2'); bg.addColorStop(0.55, '#e5eaef'); bg.addColorStop(0.55, '#c8c4ba'); bg.addColorStop(1, '#b6b1a6');
    g.fillStyle = bg; g.fillRect(0, 0, w, h);

    const scale = Math.min(w / 1.45, h) * 1.45;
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

    const pose = run.pose(Math.max(0, Math.min(tick, run.ticks)));
    const quads = [];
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
        quads.push({ p4, depth, shade });
      }
    }
    quads.sort((a, b) => b.depth - a.depth);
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
  }
  return { draw };
}
