// Ground micro-details: bevelled kerbstone joints, recessed street gutters, cast-iron storm drains, manholes, and instanced foreground grass blades.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { box, bar, merge, seeded } from '../geo.js';

/**
 * The history of one car park, painted once from above into a picture for the shader of the asphalt (materials.js, "lot"):
 * red = lighter or darker than plain asphalt (128 = plain), green = wet, blue = dust and gravel. Every mark lies where it belongs:
 * oil under the engines, tyres where one turns, broken asphalt where lorries come in, wet round the drain, dust along the edges.
 * lot: { x0, z0, x1, z1, gate: [x0, x1, z], rows: [[z0, z1, engine]], from, pitch, count, drains: [[x, z]] }
 */
function paintLot(lot, r, detail) {
  const w = lot.x1 - lot.x0, d = lot.z1 - lot.z0, px = Math.min(detail < 1 ? 20 : 44, 2048 / Math.max(w, d));
  const c = document.createElement('canvas');
  c.width = Math.round(w * px); c.height = Math.round(d * px);
  const g = c.getContext('2d');
  g.fillStyle = 'rgb(128,0,0)'; g.fillRect(0, 0, c.width, c.height);
  g.scale(px, px); g.translate(-lot.x0, -lot.z0); // from here on in metres of the site
  g.lineCap = 'round'; g.lineJoin = 'round';
  const dark = (k) => { g.globalCompositeOperation = 'multiply'; g.fillStyle = g.strokeStyle = `rgb(${(255 * k) | 0},255,255)`; };
  const plus = (red, green, blue, a = 1) => { g.globalCompositeOperation = 'lighter'; g.fillStyle = g.strokeStyle = `rgba(${red},${green},${blue},${a})`; };
  /** a soft spot; col: 'r,g,b' to add, or a darkness */
  const spot = (x, z, rad, col, a, flat = 1, turn = 0) => {
    g.save(); g.translate(x, z); g.rotate(turn); g.scale(1, flat);
    const q = g.createRadialGradient(0, 0, 0, 0, 0, rad);
    if (typeof col === 'number') { g.globalCompositeOperation = 'multiply'; q.addColorStop(0, `rgb(${(255 * col) | 0},255,255)`); q.addColorStop(0.5, `rgb(${(255 * (1 - (1 - col) * 0.7)) | 0},255,255)`); q.addColorStop(1, 'rgb(255,255,255)'); }
    else { g.globalCompositeOperation = 'lighter'; q.addColorStop(0, `rgba(${col},${a})`); q.addColorStop(0.55, `rgba(${col},${a * 0.6})`); q.addColorStop(1, `rgba(${col},0)`); }
    g.fillStyle = q; g.beginPath(); g.arc(0, 0, rad, 0, 7); g.fill(); g.restore();
  };
  const path = (pts, width) => { g.lineWidth = width; g.beginPath(); pts.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z))); g.stroke(); };
  const wander = (x, z, a, len, bend = 0.5) => { const pts = [[x, z]]; for (let s = 0; s < len; s += 0.28) { a += r(bend, -bend) * 0.8; x += Math.cos(a) * 0.28; z += Math.sin(a) * 0.28; pts.push([x, z]); } return pts; };
  const midX = (lot.x0 + lot.x1) / 2, midZ = (lot.z0 + lot.z1) / 2, [gx0, gx1, gz] = lot.gate, gx = (gx0 + gx1) / 2;

  // laid in lanes: the seams between them run the whole way
  dark(0.86); for (let z = lot.z0 + 3.9; z < lot.z1 - 1; z += 4.1) path([[lot.x0, z], [lot.x1, z + 0.04]], 0.035);

  // trenches and patches: newer, darker asphalt with straight edges and a black seam of tar
  const patch = (x, z, pw, pd, turn, tone) => {
    g.save(); g.translate(x, z); g.rotate(turn);
    if (tone < 1) { dark(tone); g.fillRect(-pw / 2, -pd / 2, pw, pd); } else { plus(((tone - 1) * 128) | 0, 0, 0); g.fillRect(-pw / 2, -pd / 2, pw, pd); }
    dark(0.5); g.lineWidth = 0.07; g.strokeRect(-pw / 2, -pd / 2, pw, pd);
    dark(0.8); g.lineWidth = 0.2; g.strokeRect(-pw / 2, -pd / 2, pw, pd);
    g.restore();
  };
  const tx = lot.x0 + w * 0.27;
  patch(tx, midZ, 1.15, d + 1, 0, 0.66);           // the pipe to the house
  patch(tx + 5.2, midZ + 0.8, 9.4, 0.9, 0, 0.74);  // and its branch
  patch(gx + 1.0, gz - 4.6, 5.2, 3.6, 0.03, 0.60); // under the lorries at the gate
  patch(midX + w * 0.3, midZ - 1.6, 3.2, 2.3, -0.04, 1.28);
  patch(lot.x0 + w * 0.12, lot.z0 + d * 0.72, 2.4, 1.7, 0.02, 0.72);
  for (let i = 0; i < 5; i++) patch(gx + r(5, -5), gz - r(9, 1.4), r(0.9, 0.4), r(0.8, 0.4), r(0.6, -0.6), r(0.72, 0.55));

  // cracks: from the corners of patches and from the edges, thin; the oldest were filled with tar
  const crack = (x, z, a, len) => {
    const pts = wander(x, z, a, len);
    dark(0.42); path(pts, 0.022);
    if (r() < 0.4) { dark(0.5); path(pts.slice(0, (pts.length * 0.8) | 0), 0.10); }
    for (let i = 6; i < pts.length; i += 7) if (r() < 0.55) { dark(0.55); path(wander(...pts[i], a + (r() < 0.5 ? 1 : -1) * r(1.4, 0.6), r(2.2, 0.6)), 0.016); }
  };
  crack(tx + 0.6, midZ + 1.3, 0.2, 8); crack(tx - 0.6, midZ - 3, Math.PI - 0.3, 6); crack(gx - 1.6, gz - 6.4, -2.0, 7);
  crack(lot.x1, lot.z0 + d * 0.3, Math.PI, 9); crack(midX + w * 0.28, midZ + 0.4, 1.2, 6); crack(lot.x0, lot.z0 + d * 0.55, 0.1, 5);
  // broken to small fields where the lorries turn in
  for (let i = 0; i < 26; i++) { dark(0.45); path(wander(gx + r(2.8, -2.8), gz - r(2.6, 0.2), r(6.3), r(1.4, 0.5), 0.9), 0.018); }

  // wheels: polished lighter lanes along the aisle and round to the gate, black arcs of rubber where someone was in a hurry
  const lane = (pts, a) => { plus(20, 0, 0, a); path(pts, 0.42); path(pts, 0.7); };
  const aisle = lot.rows?.length > 1 ? (lot.rows[0][1] + lot.rows[1][0]) / 2 : midZ;
  for (const off of [-0.8, 0.8]) {
    lane([[lot.x0 + 3, aisle + off], [gx - 5, aisle + off]], 0.55); lane([[gx + 5, aisle + off], [lot.x1 - 3, aisle + off]], 0.5);
    for (const s of [-1, 1]) lane(Array.from({ length: 13 }, (_, i) => { const a = (i / 12) * Math.PI / 2; return [gx + s * (5 + off * s) - s * Math.sin(a) * (5 + off * s) * 1 + off * 0, aisle + off + (gz - aisle) * (1 - Math.cos(a))]; }), 0.4);
  }
  const rubber = (x, z, rad, a0, a1, tone) => { for (const off of [0, 1.5]) for (let i = 0, n = 14; i < n; i++) { const k = Math.sin(((i + 0.5) / n) * Math.PI); dark(1 - (1 - tone) * k); g.lineWidth = 0.19; g.lineCap = 'butt'; g.beginPath(); g.arc(x, z, rad + off, a0 + ((a1 - a0) * i) / n, a0 + ((a1 - a0) * (i + 1.05)) / n); g.stroke(); } g.lineCap = 'round'; };
  rubber(gx - 6.4, gz - 1.2, 5.2, -1.45, -0.15, 0.5); rubber(gx + 7.6, aisle + 5.2, 4.1, 3.4, 4.9, 0.58); rubber(lot.x0 + w * 0.42, aisle - 5.6, 5.3, 0.5, 1.75, 0.66);
  dark(0.62); for (const off of [0, 1.48]) path([[lot.x1 - 8.5, aisle + 1.6 + off], [lot.x1 - 3.8, aisle + 1.3 + off]], 0.18);

  // oil: where the engine stands, in some places again and again, in others never
  for (const [za, zb, end] of lot.rows ?? []) for (let i = 0; i < lot.count; i++) {
    if (r() < 0.38) continue;
    const x = lot.from + (i + 0.5) * lot.pitch + r(0.2, -0.2), z = end > 0 ? zb - r(1.7, 1.1) : za + r(1.7, 1.1), much = r();
    spot(x, z, 0.35 + much * 0.5, 0.42 + 0.3 * (1 - much), 1, r(1, 0.6), r(3));
    for (let k = 0; k < 2 + much * 9; k++) spot(x + r(0.6, -0.6), z + r(0.8, -0.8), r(0.13, 0.04), 0.3, 1);
    if (much > 0.7) plus(0, 40, 0), g.beginPath(), g.ellipse(x, z, 0.24, 0.17, r(3), 0, 7), g.fill();
    for (const s of [-0.75, 0.75]) spot(x + s, (za + zb) / 2 + r(0.6, -0.6), 0.55, 0.84, 1, 2.6); // where tyres stand
  }

  // wet: round the drains, and the trail that runs to them
  for (const [x, z] of lot.drains ?? []) {
    spot(x, z, 2.1, '0,150,0', 0.75, 0.7, 0.2); spot(x + 0.9, z + 0.35, 1.0, '0,170,0', 0.9, 0.55, 0.4); spot(x - 1.5, z - 0.3, 1.5, '0,120,0', 0.6, 0.4, -0.2);
    let [px_, pz_] = [x + r(6, 4) * (x > midX ? -1 : 1), z + r(3, -3)];
    for (let i = 0; i < 24; i++) { const k = i / 23; spot(px_ + (x - px_) * k + Math.sin(k * 7) * 0.25, pz_ + (z - pz_) * k, 0.2 + 0.25 * k, '0,90,0', 0.55); }
    spot(x, z, 3.4, 0.8, 1, 0.8);
  }

  // dust, sand and gravel: carried over from the house's side, blown along the fences and into the corners, none in the lanes
  const edge = (x0, z0, x1, z1, deep, much) => { const len = Math.hypot(x1 - x0, z1 - z0); for (let s = 0; s < len; s += 0.45) { const k = s / len, heap = 0.45 + 0.55 * Math.sin(s * 0.33 + x0) * Math.sin(s * 0.13 + z0 + 1); spot(x0 + (x1 - x0) * k + r(0.3, -0.3), z0 + (z1 - z0) * k + r(0.3, -0.3), deep * (0.55 + 0.75 * heap) * r(1.2, 0.8), '0,0,150', much * (0.35 + 0.65 * heap)); } };
  edge(lot.x0, lot.z0, lot.x1, lot.z0, 1.25, 0.6);
  edge(lot.x0, lot.z0, lot.x0, lot.z1, 0.75, 0.55); edge(lot.x1, lot.z0, lot.x1, lot.z1, 0.75, 0.5);
  edge(lot.x0, lot.z1, gx0 - 0.3, lot.z1, 0.65, 0.55); edge(gx1 + 0.3, lot.z1, lot.x1, lot.z1, 0.65, 0.55);
  for (const [x, z] of [[lot.x0, lot.z0], [lot.x1, lot.z0], [lot.x0, lot.z1], [lot.x1, lot.z1]]) spot(x, z, 2.6, '0,0,150', 0.8);
  // two trails of earth that the lorries carry from the building site to the gate
  for (const off of [-0.95, 0.95]) for (let i = 0; i < 70; i++) { const k = i / 69, x = gx + off + Math.sin(k * 2.2) * 2.2 * (1 - k) * (1 - k); spot(x, lot.z0 + (gz - lot.z0) * k, 0.3, '0,0,130', (0.5 * (1 - k * 0.65)) * r(1, 0.3)); }

  const t = new THREE.CanvasTexture(c);
  t.flipY = false;
  t.anisotropy = 8;
  return t;
}

/**
 * Builds crisp urban street-level ground detail across any level:
 * - Raised kerbs with stone joints & concrete gutters along road borders
 * - Cast-iron storm drain grates in gutters + circular manhole covers in lanes
 * - Instanced grass blades/tufts near camera, lawn edges & tree bases (1 draw call, gentle wind sway)
 */
export function buildGroundDetails(M, r, {
  detail = 1,
  roads = [],       // [{ x0, x1, z0, z1, axis: 'x'|'z', y: 0.02, curbY: 0.16 }]
  lawns = [],       // [{ x0, x1, z0, z1, y: 0.0 }]
  treeBases = [],   // [{ x, z, r }]
  lot = null,       // the car park of the site, see paintLot
  excludeBoxes = [], // buildings / roads / paved paths where grass blades must not sprout
} = {}) {
  const out = new THREE.Group();
  const parts = [];
  const add = (p) => parts.push(p);

  const gutterStone = 0x8f8c85;
  const kerbLight = 0xb9b4aa;
  const kerbDark = 0x9c9890;

  // 0. The car park: its history on the asphalt, a kerb round it, two gullies, stones and weeds along the fence
  const edges = [];
  if (lot) {
    const own = seeded(62), { rect, map } = M.lot.userData.lot, [gx0, gx1] = lot.gate;
    rect.value.set(lot.x0, lot.z0, lot.x1 - lot.x0, lot.z1 - lot.z0);
    map.value = paintLot(lot, own, detail);
    edges.push([lot.x0 + 0.3, lot.z1 - 0.2, gx0 - 0.4, lot.z1 - 0.2], [gx1 + 0.4, lot.z1 - 0.2, lot.x1, lot.z1 - 0.2], [lot.x0 + 0.2, lot.z0, lot.x0 + 0.2, lot.z1], [lot.x1 - 0.2, lot.z0, lot.x1 - 0.2, lot.z1]);
    const stone = (x0, z0, x1, z1) => add(box(x0, 0, z0, x1, 0.1 + own(0.025), z1, 'paving', { t: own() < 0.12 ? 0x8b877e : own() < 0.5 ? kerbLight : kerbDark, skip: [3] }));
    for (let x = lot.x0; x < lot.x1 - 0.5; x += 1) if ((x + 1 < gx0 || x > gx1) && own() > 0.05) stone(x + 0.01, lot.z1 - 0.06, x + 0.98, lot.z1 + 0.12);
    for (const x of [lot.x0 - 0.12, lot.x1 - 0.06]) for (let z = lot.z0 + 0.5; z < lot.z1 - 0.5; z += 1) if (own() > 0.05) stone(x, z + 0.01, x + 0.18, z + 0.98);
    for (const [x, z] of lot.drains ?? []) {
      add(box(x - 0.3, 0, z - 0.3, x + 0.3, 0.019, z + 0.3, 'dark', { t: 0x141517, skip: [3] }));
      for (let k = 0; k < 6; k++) add(box(x - 0.27 + k * 0.098, 0.018, z - 0.27, x - 0.22 + k * 0.098, 0.028, z + 0.27, 'steel', { t: 0x5a5d5e, skip: [3] }));
    }
    // small stones, many at the edges, hardly any where cars drive
    const n = detail < 1 ? 160 : 900, geo = new THREE.OctahedronGeometry(0.05, 0), mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ roughness: 0.95 }), n);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(), col = new THREE.Color();
    for (let i = 0; i < n; i++) {
      const k = own(), off = Math.pow(own(), 2.4), along = own();
      const x = k < 0.5 ? lot.x0 + along * (lot.x1 - lot.x0) : k < 0.62 ? lot.x0 + 0.2 + off * 2 : k < 0.74 ? lot.x1 - 0.2 - off * 2 : lot.x0 + along * (lot.x1 - lot.x0);
      const z = k < 0.5 ? lot.z0 + off * 5 : k < 0.74 ? lot.z0 + along * (lot.z1 - lot.z0) : lot.z1 - 0.2 - off * 2.2, size = own(1.1, 0.3);
      mesh.setMatrixAt(i, m.compose(p.set(x, 0.02, z), q.setFromEuler(e.set(own(6), own(6), own(6))), s.set(size * own(1.5, 0.8), size * 0.7, size)));
      mesh.setColorAt(i, col.setScalar(own(0.42, 0.2)).multiply(new THREE.Color(1.04, 1, 0.93)));
    }
    mesh.receiveShadow = true; mesh.matrixAutoUpdate = false;
    out.add(mesh);
  }

  // 1. Gutters, kerbstone joints, storm drain grates & circular manhole covers along every street
  for (const rd of roads) {
    const y = rd.y ?? 0.02;
    const cy = rd.curbY ?? (y + 0.14);
    const axis = rd.axis ?? ((rd.x1 - rd.x0) >= (rd.z1 - rd.z0) ? 'x' : 'z');
    const len = axis === 'x' ? rd.x1 - rd.x0 : rd.z1 - rd.z0;
    if (len < 12) continue;

    if (axis === 'x') {
      const xa = Math.max(-160, rd.x0), xb = Math.min(160, rd.x1);
      const zm = (rd.z0 + rd.z1) / 2;
      // Stone gutter channels recessed flush along both edges of the road
      for (const [gz, side] of [[rd.z0, 1], [rd.z1, -1]]) {
        add(box(xa, y - 0.04, gz + (side > 0 ? 0 : -0.42), xb, y + 0.008, gz + (side > 0 ? 0.42 : 0), 'paving', { t: gutterStone, skip: [3] }));
        // Raised granite kerb with alternating slight stone tonal blocks every 4 m near the playable area
        const k0 = Math.max(-90, xa), k1 = Math.min(90, xb);
        for (let x = k0; x < k1; x += 4.0) {
          const x2 = Math.min(k1, x + 3.92);
          const kz0 = side > 0 ? gz - 0.24 : gz;
          const kz1 = side > 0 ? gz : gz + 0.24;
          add(box(x, y, kz0, x2, cy + 0.015, kz1, 'paving', { t: ((Math.round(x) & 4) ? kerbLight : kerbDark), skip: [3] }));
        }
        // Storm drain grates recessed in gutter every ~18 m
        for (let x = Math.max(-84, xa + 6); x < Math.min(84, xb - 6); x += 18) {
          const dz0 = side > 0 ? gz + 0.05 : gz - 0.40;
          const dz1 = dz0 + 0.35;
          add(box(x - 0.36, y + 0.004, dz0, x + 0.36, y + 0.022, dz1, 'dark', { t: 0x181a1c, skip: [3] }));
          // Slatted iron grate bars
          const bars = detail < 1 ? 3 : 5;
          for (let k = 0; k < bars; k++) {
            const bx = x - 0.28 + (k / (bars - 1)) * 0.56;
            add(box(bx - 0.024, y + 0.020, dz0 + 0.03, bx + 0.024, y + 0.030, dz1 - 0.03, 'steel', { t: 0x454a4f, skip: [3] }));
          }
        }
      }
      // Circular cast-iron manhole covers in road lane every ~24 m
      for (let x = Math.max(-72, xa + 10); x < Math.min(72, xb - 10); x += 24) {
        const mz = zm + ((((Math.abs(Math.round(x)) / 24) | 0) % 2) ? 1.6 : -1.6);
        add({ ...bar([x, y, mz], [x, y + 0.020, mz], 0.38, 'steel', { t: 0x3b4046 }), seg: 12 });
        add({ ...bar([x, y + 0.008, mz], [x, y + 0.026, mz], 0.31, 'dark', { t: 0x26292d }), seg: 12 });
      }
    } else {
      const za = Math.max(-160, rd.z0), zb = Math.min(180, rd.z1);
      const xm = (rd.x0 + rd.x1) / 2;
      for (const [gx, side] of [[rd.x0, 1], [rd.x1, -1]]) {
        add(box(gx + (side > 0 ? 0 : -0.42), y - 0.04, za, gx + (side > 0 ? 0.42 : 0), y + 0.008, zb, 'paving', { t: gutterStone, skip: [3] }));
        const k0 = Math.max(-90, za), k1 = Math.min(140, zb);
        for (let z = k0; z < k1; z += 4.0) {
          const z2 = Math.min(k1, z + 3.92);
          const kx0 = side > 0 ? gx - 0.24 : gx;
          const kx1 = side > 0 ? gx : gx + 0.24;
          add(box(kx0, y, z, kx1, cy + 0.015, z2, 'paving', { t: ((Math.round(z) & 4) ? kerbLight : kerbDark), skip: [3] }));
        }
        for (let z = Math.max(-80, za + 8); z < Math.min(130, zb - 8); z += 20) {
          const dx0 = side > 0 ? gx + 0.05 : gx - 0.40;
          const dx1 = dx0 + 0.35;
          add(box(dx0, y + 0.004, z - 0.36, dx1, y + 0.022, z + 0.36, 'dark', { t: 0x181a1c, skip: [3] }));
          const bars = detail < 1 ? 3 : 5;
          for (let k = 0; k < bars; k++) {
            const bz = z - 0.28 + (k / (bars - 1)) * 0.56;
            add(box(dx0 + 0.03, y + 0.020, bz - 0.024, dx1 - 0.03, y + 0.030, bz + 0.024, 'steel', { t: 0x454a4f, skip: [3] }));
          }
        }
      }
      for (let z = Math.max(-72, za + 12); z < Math.min(125, zb - 12); z += 26) {
        const mx = xm + ((((Math.abs(Math.round(z)) / 26) | 0) % 2) ? 1.5 : -1.5);
        add({ ...bar([mx, y, z], [mx, y + 0.020, z], 0.38, 'steel', { t: 0x3b4046 }), seg: 12 });
        add({ ...bar([mx, y + 0.008, z], [mx, y + 0.026, z], 0.31, 'dark', { t: 0x26292d }), seg: 12 });
      }
    }
  }

  if (parts.length) {
    const byMat = new Map();
    for (const p of parts) (byMat.get(p.m) ?? byMat.set(p.m, []).get(p.m)).push(p);
    for (const [name, arr] of byMat) {
      const geo = merge(arr, undefined, detail < 1);
      const mesh = new THREE.Mesh(geo, M[name]);
      mesh.castShadow = false;
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      out.add(mesh);
    }
  }

  // 2. Instanced foreground grass blades / tufts along mown lawn edges, verges & tree bases (1 draw call)
  if (M.grassTuftTex && (lawns.length || treeBases.length || roads.length || edges.length)) {
    const blocked = (x, z) => {
      for (const b of excludeBoxes) {
        if (x >= b.x0 - 0.4 && x <= b.x1 + 0.4 && z >= b.z0 - 0.4 && z <= b.z1 + 0.4) return true;
      }
      return false;
    };
    const tufts = [];
    const maxTufts = detail < 1 ? 450 : 1650;
    const addTuft = (x, y, z, s = 1) => {
      if (tufts.length >= maxTufts || Math.hypot(x, z) > 135 || blocked(x, z)) return;
      tufts.push([x, y, z, s * r(1.35, 0.65), r(6.283)]);
    };

    // Border blades along mown edges of every lawn patch + scattered interior clumps
    for (const lw of lawns) {
      const ly = lw.y ?? 0;
      const x0 = Math.max(-95, lw.x0), x1 = Math.min(95, lw.x1);
      const z0 = Math.max(-75, lw.z0), z1 = Math.min(125, lw.z1);
      if (x1 <= x0 + 0.8 || z1 <= z0 + 0.8) continue;
      // Mown edges (slightly denser right along kerbs & paths)
      const step = detail < 1 ? 2.8 : 1.45;
      for (let x = x0 + 0.4; x < x1 - 0.4; x += step) {
        if (r() < 0.72) addTuft(x + r(0.4, -0.4), ly, z0 + r(0.7, 0.15), 0.95);
        if (r() < 0.72) addTuft(x + r(0.4, -0.4), ly, z1 - r(0.7, 0.15), 0.95);
      }
      for (let z = z0 + 0.4; z < z1 - 0.4; z += step) {
        if (r() < 0.72) addTuft(x0 + r(0.7, 0.15), ly, z + r(0.4, -0.4), 0.95);
        if (r() < 0.72) addTuft(x1 - r(0.7, 0.15), ly, z + r(0.4, -0.4), 0.95);
      }
      // Natural interior tufts
      const area = (x1 - x0) * (z1 - z0);
      const interior = Math.min(180, Math.round(area * (detail < 1 ? 0.012 : 0.045)));
      for (let i = 0; i < interior; i++) {
        addTuft(r(x1 - 0.5, x0 + 0.5), ly, r(z1 - 0.5, z0 + 0.5), 0.85);
      }
    }
    // weeds along the fence of the car park: in groups, tall in the corners, bare stretches between
    const wild = seeded(17);
    for (const [ax, az, bx, bz] of edges) {
      const len = Math.hypot(bx - ax, bz - az);
      for (let t = 0; t < len; t += wild(0.5, 0.12)) {
        const thick = Math.sin(t * 0.7 + ax) + Math.sin(t * 0.23 + az * 2) * 0.8 + (Math.min(t, len - t) < 2 ? 0.9 : 0);
        if (thick < 0.35 || (detail < 1 && wild() < 0.6)) continue;
        const k = t / len;
        tufts.push([ax + (bx - ax) * k + wild(0.16, -0.16), 0.01, az + (bz - az) * k + wild(0.16, -0.16), wild(0.55, 0.3) * (0.7 + thick * 0.4), wild(6.283)]);
      }
    }
    // weeds in the gutters and at the foot of kerbs
    for (const rd of roads) {
      const along = (rd.axis ?? (rd.x1 - rd.x0 >= rd.z1 - rd.z0 ? 'x' : 'z')) === 'x';
      const from = Math.max(-70, along ? rd.x0 : rd.z0), to = Math.min(90, along ? rd.x1 : rd.z1);
      for (let t = from; t < to; t += r(5.5, 0.8)) {
        const edge = r() < 0.5 ? (along ? rd.z0 : rd.x0) + r(0.14, 0.02) : (along ? rd.z1 : rd.x1) - r(0.14, 0.02);
        for (let k = 0, n = 1 + ((r() * 3) | 0); k < n; k++) {
          const x = along ? t + k * 0.13 : edge, z = along ? edge : t + k * 0.13;
          if (tufts.length < maxTufts && Math.hypot(x, z) < 100) tufts.push([x, rd.y ?? 0.02, z, r(0.42, 0.18), r(6.283)]);
        }
      }
    }
    // Small tufts around tree bases on grass
    for (const tb of treeBases) {
      if (Math.hypot(tb.x, tb.z) > 105) continue;
      const onLawn = lawns.some((lw) => tb.x > lw.x0 && tb.x < lw.x1 && tb.z > lw.z0 && tb.z < lw.z1);
      if (!onLawn) continue;
      const ly = lawns.find((lw) => tb.x > lw.x0 && tb.x < lw.x1 && tb.z > lw.z0 && tb.z < lw.z1)?.y ?? 0;
      for (let k = 0; k < (detail < 1 ? 2 : 5); k++) {
        const a = r(6.283), d = r(1.1, 0.35);
        addTuft(tb.x + Math.cos(a) * d, ly, tb.z + Math.sin(a) * d, 1.15);
      }
    }

    if (tufts.length) {
      // Crossed tuft geometry (3 angled planes = lush blades from every camera angle)
      const p1 = new THREE.PlaneGeometry(0.68, 0.34); p1.translate(0, 0.16, 0);
      const p2 = p1.clone(); p2.rotateY(Math.PI / 3);
      const p3 = p1.clone(); p3.rotateY((Math.PI * 2) / 3);
      const geo = mergeGeometries([p1.toNonIndexed(), p2.toNonIndexed(), p3.toNonIndexed()]);
      p1.dispose(); p2.dispose(); p3.dispose();

      const uTime = { value: 0 };
      const mat = new THREE.MeshStandardMaterial({
        map: M.grassTuftTex,
        alphaTest: 0.38,
        side: THREE.DoubleSide,
        roughness: 0.85,
        metalness: 0,
        envMapIntensity: 0.65,
      });
      mat.onBeforeCompile = (sh) => {
        sh.uniforms.uTime = uTime;
        sh.vertexShader = sh.vertexShader
          .replace('#include <common>', '#include <common>\nuniform float uTime;')
          .replace('#include <defaultnormal_vertex>', 'vec3 transformedNormal = normalize(normalMatrix * vec3(0.0, 1.0, 0.0));')
          .replace('#include <begin_vertex>', /* glsl */`#include <begin_vertex>
  float tip = clamp(position.y * 3.0, 0.0, 1.0);
  vec4 wT = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  float sw = sin(uTime * 2.1 + wT.x * 0.45 + wT.z * 0.35) * 0.055 * tip;
  transformed.x += sw;
  transformed.z += sw * 0.6;`);
      };
      mat.customProgramCacheKey = () => 'grass-tuft-v1';

      const mesh = new THREE.InstancedMesh(geo, mat, tufts.length);
      const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), pos = new THREE.Vector3(), sc = new THREE.Vector3(), col = new THREE.Color();
      for (let i = 0; i < tufts.length; i++) {
        const [x, y, z, s, ry] = tufts[i];
        mesh.setMatrixAt(i, m4.compose(pos.set(x, y, z), q.setFromAxisAngle(up, ry), sc.set(s, s * r(1.25, 0.78), s)));
        mesh.setColorAt(i, col.setHSL(r(0.26, 0.17), r(0.45, 0.25), r(0.82, 0.55)));
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.castShadow = false;
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      const t0 = performance.now();
      mesh.onBeforeRender = () => { uTime.value = (performance.now() - t0) * 0.001; };
      out.add(mesh);
    }
  }

  return out;
}
