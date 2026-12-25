// The look of Harbour House, made from the load model's building (contract.js): frame, slabs, facade, core, stairs and
// what the soft strip left behind. Every part says which body it moves with (b), which member or slab it is (id), its
// storey (f) and, for structure, its role (st).
import * as THREE from 'three';
import { box, bar, raw, seeded } from './geo.js';

const PLATE = 0.42, SLAB = 0.18, OUT = 0.28;

/** what differs from building to building besides its data: facade colours and the sign over the door */
export const STYLES = {
  'harbour-house': { sign: 'houseSign', bands: 0xd9661f },
  default: { sign: null, bands: 0xd9661f },
};

export function harbourHouse(building) {
  const { x: xs, z: zs, storeys: F, height: H, letters, numbers } = building.grid;
  const r = seeded(1964);
  const style = STYLES[building.id] ?? STYLES.default;
  const HB = (zs[1] - zs[0]) / 2; // half a bay in z
  const NX = xs.length - 1, NZ = zs.length - 1, x0 = xs[0], x1 = xs[NX], z0 = zs[0], z1 = zs[NZ], top = F * H;
  const parts = [], windows = [], labels = [], members = new Map();
  let id = null, f = 0, b = -1, skin = 0, loose = 0;
  const add = (p) => { parts.push({ ...p, id: p.id !== undefined ? p.id : id, f: p.f ?? f, bd: p.bd ?? b, skin: p.skin ?? (skin ? loose || r(0.99, skin) : 0) }); return p; };
  const shade = (k = 0.08) => { const c = 1 - r(k); return new THREE.Color(c, c, c).getHex(); };
  const bodyOf = new Map(building.bodies.map((o, i) => [o.id, i]));
  const use = (bid) => { id = bid; b = bodyOf.get(bid) ?? -1; return building.bodies[b]; };
  const slabs = building.bodies.filter((o) => o.kind === 'slab');
  const slabId = (i, j, s) => `F${s + 1}-${letters[i]}${numbers[j]}`;
  const slabAt = (x, z, s) => {
    const i = Math.max(0, Math.min(NX - 1, xs.findIndex((v) => v > x) - 1)), j = Math.max(0, Math.min(NZ - 1, zs.findIndex((v) => v > z) - 1));
    let k = slabId(i, j, s);
    if (!bodyOf.has(k)) k = slabId(i + 1, j, s);
    return bodyOf.get(k) ?? -1;
  };
  const core = building.members.filter((m) => m.kind === 'core' && m.storey === 0);
  // the core stands in the bay that has no slab
  const coreAt = (core[0]?.pos[0] ?? 6) - 3, coreX = [coreAt, coreAt + 6], coreZ = [zs[1], zs[2]], mid = coreZ[1] - 1.1;
  const inCore = (i, j) => !bodyOf.has(slabId(i, j, 0));

  // facade coordinates: u along the wall, d inwards from the outer face
  const SIDES = { 'z+': { axis: 'x', at: z1 + OUT, s: -1 }, 'z-': { axis: 'x', at: z0 - OUT, s: 1 }, 'x+': { axis: 'z', at: x1 + OUT, s: -1 }, 'x-': { axis: 'z', at: x0 - OUT, s: 1 } };
  const fbox = (side, u0, u1, y0, y1, d0, d1, m, extra) => {
    const S = SIDES[side], a = S.at + S.s * d0, c = S.at + S.s * d1;
    return add(S.axis === 'x' ? box(u0, y0, a, u1, y1, c, m, extra) : box(a, y0, u0, c, y1, u1, m, extra));
  };
  const fpoint = (side, u, y, d) => { const S = SIDES[side], a = S.at + S.s * d; return S.axis === 'x' ? new THREE.Vector3(u, y, a) : new THREE.Vector3(a, y, u); };

  /** what is left of a broken pane: jagged triangles along its edges */
  function shards(side, u0, u1, y0, y1) {
    const pts = [];
    const w = u1 - u0, h = y1 - y0;
    for (let k = 0; k < 6; k++) {
      const edge = (r() * 4) | 0, a = r(0.9, 0.05), len = r(0.4, 0.1), deep = r(0.35, 0.05);
      const tri = edge < 2
        ? [[a * w, edge ? h : 0], [Math.min(w, a * w + len * w), edge ? h : 0], [Math.min(w, a * w + len * w * r()), edge ? h - deep * h : deep * h]]
        : [[edge === 3 ? w : 0, a * h], [edge === 3 ? w : 0, Math.min(h, a * h + len * h)], [edge === 3 ? w - deep * w : deep * w, Math.min(h, a * h + len * h * r())]];
      for (const [du, dv] of tri) pts.push(fpoint(side, u0 + du, y0 + dv, 0.2));
    }
    const nin = fpoint(side, 0, 0, 1).sub(fpoint(side, 0, 0, 0));
    for (const flip of [false, true]) {
      const list = flip ? pts.map((_, i) => pts[i - (i % 3) + [0, 2, 1][i % 3]]) : pts;
      const geo = new THREE.BufferGeometry().setFromPoints(list);
      geo.computeVertexNormals();
      const nn = geo.attributes.normal.array;
      for (let i = 0; i < nn.length; i += 3) { nn[i] = -nin.x; nn[i + 1] = 0; nn[i + 2] = -nin.z; }
      add(raw(geo, 'glass', { glass: 1 }));
    }
  }

  /** a steel window filling u0..u1, y0..y1, with cols x 2 panes */
  function window_(side, u0, u1, y0, y1, cols) {
    const t = 0.055, d0 = 0.15, d1 = 0.22;
    windows.push({ side, u0, u1, y0, y1, f, b, at: fpoint(side, (u0 + u1) / 2, (y0 + y1) / 2, 0.2) });
    fbox(side, u0 - 0.06, u1 + 0.06, y0 - 0.09, y0, -0.05, 0.3, 'frame', { t: shade(0.1) });
    fbox(side, u0, u1, y0, y0 + t, d0, d1, 'paint'); fbox(side, u0, u1, y1 - t, y1, d0, d1, 'paint');
    const cw = (u1 - u0) / cols, ty = y1 - (y1 - y0) * 0.3;
    fbox(side, u0, u1, ty, ty + t * 0.8, d0, d1, 'paint', { d: 1 });
    for (let k = 0; k <= cols; k++) {
      const u = u0 + k * cw;
      fbox(side, Math.max(u0, u - t / 2), Math.min(u1, u + t / 2), y0, y1, d0 - 0.01, d1 - 0.01, 'paint');
    }
    for (let k = 0; k < cols; k++) {
      for (const [a, c] of [[y0 + t, ty], [ty + t * 0.8, y1 - t]]) {
        const u = u0 + k * cw + t / 2, v = u0 + (k + 1) * cw - t / 2, roll = r();
        if (roll < 0.09) { shards(side, u, v, a, c); continue; }
        fbox(side, u, v, a, c, 0.185, 0.195, 'glass', { t: shade(0.35), glass: 1 });
      }
    }
  }

  for (const m of building.members) members.set(m.id, { id: m.id, kind: m.kind, floor: m.storey, body: m.body });

  // ---------------- columns
  for (const m of building.members.filter((o) => o.kind === 'column')) {
    const o = use(m.id); f = m.storey;
    const [x, , z] = o.pos, w = o.size[0], y = f * H, edge = Math.abs(x) === x1 || Math.abs(z) === z1;
    add(box(x - w / 2, y, z - w / 2, x + w / 2, y + H - PLATE, z + w / 2, edge ? 'frame' : 'column', { t: shade(0.1), st: 'column' }));
    for (const [a, c] of [[0.02, 0.2], [H - PLATE - 0.22, H - PLATE - 0.08]]) add(box(x - w / 2 - 0.008, y + a, z - w / 2 - 0.008, x + w / 2 + 0.008, y + c, z + w / 2 + 0.008, 'paintflat', { t: style.bands, skip: [2, 3] }));
    // the survey's grid mark, sprayed on
    const name = m.id.split('-')[0];
    for (const [dx, dz, ry] of [[0, 1, 0], [1, 0, Math.PI / 2], [0, -1, Math.PI], [-1, 0, -Math.PI / 2]]) {
      if ((dx === 1 && x === x1) || (dx === -1 && x === x0) || (dz === 1 && z === z1) || (dz === -1 && z === z0)) continue;
      labels.push({ id, f, b, name, w: Math.min(w, 0.5), pos: [x + dx * (w / 2 + 0.006), y + 1.2, z + dz * (w / 2 + 0.006)], ry });
    }
  }

  // ---------------- slabs with their beams
  for (const o of slabs) {
    use(o.id); f = o.storey;
    const [cx, , cz] = o.pos, ax = cx - 3, bx = cx + 3, az = cz - HB, bz = cz + HB, yt = f * H + H, under = yt - SLAB, low = yt - PLATE;
    const tint = shade(0.1);
    const eX0 = ax === x0, eX1 = bx === x1, eZ0 = az === z0, eZ1 = bz === z1;
    add(box(ax - (eX0 ? 0.2 : 0), under, az - (eZ0 ? 0.2 : 0), bx + (eX1 ? 0.2 : 0), yt, bz + (eZ1 ? 0.2 : 0), 'ceiling', { t: tint, st: 'slab' }));
    // each bay draws its lower and left beam, the edge bays also the far one
    const beamX = (z, edge) => add(box(ax + 0.22, low, z - 0.17, bx - 0.22, under, z + 0.17, edge ? 'frame' : 'ceiling', { t: shade(0.08), st: 'beam' }));
    const beamZ = (x, edge) => add(box(x - 0.17, low, az + 0.22, x + 0.17, under, bz - 0.22, edge ? 'frame' : 'ceiling', { t: shade(0.08), st: 'beam' }));
    beamX(az + (eZ0 ? 0 : 0.01), eZ0); beamZ(ax + (eX0 ? 0 : 0.01), eX0);
    if (eZ1) beamX(bz, true);
    if (eX1) beamZ(bx, true);
    // the outer edge shows as a painted concrete band
    const band = (a, c, d, e) => add(box(a, low + 0.02, d, c, yt + 0.02, e, 'frame', { t: shade(0.08), st: 'slab' }));
    if (eZ1) band(ax - (eX0 ? 0.3 : 0), bx + (eX1 ? 0.3 : 0), bz + 0.17, bz + 0.34);
    if (eZ0) band(ax - (eX0 ? 0.3 : 0), bx + (eX1 ? 0.3 : 0), az - 0.34, az - 0.17);
    if (eX1) band(bx + 0.17, bx + 0.34, az - (eZ0 ? 0.17 : 0), bz + (eZ1 ? 0.17 : 0));
    if (eX0) band(ax - 0.34, ax - 0.17, az - (eZ0 ? 0.17 : 0), bz + (eZ1 ? 0.17 : 0));
    // piers of the frame's face, where a column is set back from the band
    skin = 0.3;
    for (const sk of o.facade) facade(o, sk, ax, bx, az, bz);
    skin = 0;
  }

  function facade(o, sk, ax, bx, az, bz) {
    const side = sk.side, along = SIDES[side].axis === 'x', y = f * H, head = y + H - PLATE;
    const a = (along ? ax : az) + 0.24, c = (along ? bx : bz) - 0.24, mid = (a + c) / 2;
    const i = xs.findIndex((v) => Math.abs(v - ax) < 0.1), bayNo = along ? i : zs.findIndex((v) => Math.abs(v - az) < 0.1);
    if (side === 'x-' && bayNo === 1) return; // the gable wall member stands there
    // brick work is made of panels, so that it can crack apart and fall piece by piece
    const both = (u0, u1, v0, v1) => {
      const nu = Math.max(1, Math.ceil((u1 - u0) / 1.1)), nv = Math.max(1, Math.ceil((v1 - v0) / 0.55));
      for (let i = 0; i < nu; i++) {
        for (let j = 0; j < nv; j++) {
          const a = u0 + ((u1 - u0) / nu) * i, c = u0 + ((u1 - u0) / nu) * (i + 1), d = v0 + ((v1 - v0) / nv) * j, e = v0 + ((v1 - v0) / nv) * (j + 1);
          loose = r(0.95, 0.12);
          fbox(side, a, c, d, e, 0.04, 0.24, 'brick', { t: shade(0.2) });
          fbox(side, a, c, d, e, 0.24, 0.28, 'partition');
          loose = 0;
        }
      }
    };
    if (sk.material === 'glass') {
      // ground floor to the car park: tall windows and the entrance
      if (bayNo === Math.floor((along ? NX : NZ) / 2)) {
        both(a, a + 0.8, y, head); both(c - 0.8, c, y, head);
        window_(side, a + 0.8, mid, y + 0.04, head - 0.04, 2); window_(side, mid, c - 0.8, y + 0.04, head - 0.04, 2);
        fbox(side, a + 0.2, c - 0.2, head - 0.02, head + 0.1, -1.4, 0.1, 'frame');
        if (style.sign) fbox(side, mid - 1.7, mid + 1.7, head + 0.11, head + 0.53, -0.14, -0.08, style.sign, { fit: 1 });
        for (const u of [a + 0.4, c - 0.4]) add(bar(fpoint(side, u, head + 0.05, -1.25).toArray(), fpoint(side, u, head + 0.75, -0.05).toArray(), 0.022, 'steel'));
      } else { both(a, c, y, y + 0.45); window_(side, a, c, y + 0.54, head, 4); }
    } else if (!along) {
      // gable ends: mostly brick with two small windows
      const sill = y + 1.05, lintel = y + 2.4;
      both(a, c, y, sill - 0.09); both(a, c, lintel + 0.14, head);
      const w1 = a + 0.6, w2 = c - 0.6, ww = 1.05;
      both(a, w1, sill - 0.09, lintel + 0.14); both(w1 + ww, w2 - ww, sill - 0.09, lintel + 0.14); both(w2, c, sill - 0.09, lintel + 0.14);
      for (const u of [w1, w2 - ww]) { fbox(side, u - 0.1, u + ww + 0.1, lintel, lintel + 0.14, -0.03, 0.26, 'frame'); window_(side, u, u + ww, sill, lintel, 2); }
    } else {
      const sill = y + (f ? 0.98 : 1.3);
      both(a, c, y, sill - 0.09);
      window_(side, a, c, sill, head, f ? 4 : 3);
    }
  }

  /** a patch of old plaster on a wall across x, with a torn outline: the free edges are jagged */
  function ragged(x, y0, y1, z0, z1, fromTop) {
    const pts = [];
    const jag = () => r(0.09, -0.09);
    const n = 7;
    for (let k = 0; k <= n; k++) pts.push([z0 + ((z1 - z0) * k) / n + jag(), (fromTop ? y0 : y1) + jag() * 2.2]);
    for (let k = 1; k <= n; k++) pts.push([z1 + jag(), (fromTop ? y0 + ((y1 - y0) * k) / n : y1 - ((y1 - y0) * k) / n)]);
    pts.push([z0, fromTop ? y1 : y0]);
    const shape = new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y)));
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.025, bevelEnabled: false });
    // drawn in (z, y), then stood up across x
    geo.applyMatrix4(new THREE.Matrix4().set(0, 0, 1, x - 0.0125, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1));
    const flat = geo.index ? geo.toNonIndexed() : geo;
    const index = flat.attributes.position.count;
    // the matrix mirrors: turn every triangle round again
    for (const name of ['position', 'uv']) {
      const a = flat.attributes[name];
      for (let i = 0; i < index; i += 3) for (let k = 0; k < a.itemSize; k++) { const t = a.array[(i + 1) * a.itemSize + k]; a.array[(i + 1) * a.itemSize + k] = a.array[(i + 2) * a.itemSize + k]; a.array[(i + 2) * a.itemSize + k] = t; }
    }
    flat.computeVertexNormals();
    add(raw(flat, 'partition', { t: shade(0.15) }));
  }

  // ---------------- gable wall and partitions (members that the preparation can take out)
  for (const m of building.members.filter((o) => o.kind === 'wall' || o.kind === 'partition')) {
    const o = use(m.id); f = m.storey;
    const y = f * H, head = y + H - PLATE - 0.03, [x, , z] = o.pos, len = o.size[2];
    if (m.kind === 'wall') {
      add(box(x0 - 0.24, y, z - len / 2 - 0.12, x0 + 0.1, head, z + len / 2 + 0.12, 'brick', { t: shade(0.1) }));
      add(box(x0 + 0.1, y, z - len / 2, x0 + 0.14, head, z + len / 2, 'partition'));
      // a painted-over old window
      add(box(x0 - 0.27, y + 0.9, z - 0.8, x0 - 0.24, y + 2.3, z + 0.8, 'render', { t: 0xd6cbb4 }));
      add(box(x0 - 0.32, y + 0.8, z - 0.9, x0 - 0.2, y + 0.9, z + 0.9, 'frame'));
    } else {
      add(box(x - 0.07, y, z - len / 2, x + 0.07, head, z - 0.55, 'brick', { t: 0xd8b0a0 }));
      add(box(x - 0.07, y, z + 0.55, x + 0.07, head, z + len / 2, 'brick', { t: 0xd8b0a0 }));
      add(box(x - 0.07, y + 2.15, z - 0.55, x + 0.07, head, z + 0.55, 'brick', { t: 0xd8b0a0 }));
      add(box(x - 0.09, y + 2.1, z - 0.62, x + 0.09, y + 2.17, z + 0.62, 'wood'));
      // old plaster still clings to parts of it
      for (const dx of [-0.085, 0.085]) {
        ragged(x + dx, y, y + r(2.4, 1.2), z - len / 2, z - r(1.2, 0.7), false);
        ragged(x + dx, y + r(1.5, 0.3), head, z + 0.58, z + r(1.8, 1.1), true);
      }
    }
  }

  // ---------------- core walls, stairs, lift
  const stairs = new Map();
  for (const m of building.members.filter((o) => o.kind === 'core')) {
    const o = use(m.id); f = m.storey;
    const y = f * H, [cx, , cz] = o.pos, front = cz > 0, t = 0.3;
    o.parts.forEach((p, k) => {
      const px = cx + p.pos[0], pz = cz + p.pos[2], [sx, , sz] = p.size;
      if (k === 0 && front) {
        // the stair door and the lift doors are in the front half
        const za = pz - sz / 2, zb = pz + sz / 2;
        for (const [a, c] of [[0, 0.7], [1.8, 3.3], [4.8, 6]].map((v) => v.map((x) => coreAt + x))) add(box(a, y, za, c, y + H, zb, 'column', { t: shade(0.08), st: 'core' }));
        add(box(coreAt + 0.7, y + 2.15, za, coreAt + 1.8, y + H, zb, 'column', { st: 'core' }));
        add(box(coreAt + 3.3, y + 2.2, za, coreAt + 4.8, y + H, zb, 'column', { st: 'core' }));
        skin = 0.28;
        add(box(coreAt + 3.36, y, zb - 0.12, coreAt + 4.03, y + 2.18, zb - 0.08, 'galv', { t: 0x9a9c99 }));
        add(box(coreAt + 4.07, y, zb - 0.12, coreAt + 4.74, y + 2.18, zb - 0.08, 'galv', { t: 0x9a9c99 }));
        add(box(coreAt + 0.72, y, zb, coreAt + 0.77, y + 2.1, zb + 0.9, 'wood', { t: 0x8d6a50, d: 1 }));
        skin = 0;
      } else add(box(px - sx / 2, y, pz - sz / 2, px + sx / 2, y + H, pz + sz / 2, 'column', { t: shade(0.08), st: 'core' }));
    });
    // spray mark on the core
    labels.push({ id, f, b, name: front ? 'K2' : 'K1', w: 0.6, pos: [cx - 2.3, y + 1.6, cz + (front ? 1 : -1) * (o.size[2] / 2 + 0.006)], ry: front ? 0 : Math.PI });
    if (!front) stairs.set(f, b);
  }
  for (const m of building.members.filter((o) => o.kind === 'stair')) {
    f = m.storey; id = m.id; b = stairs.get(f) ?? -1;
    if (f >= F - 1) continue;
    const y = f * H, n = 9, rise = H / 2 / n, run = 0.26, zf = mid;
    for (let k = 0; k < n; k++) {
      add(box(coreAt + 0.45, y + k * rise, zf - (k + 1) * run, coreAt + 1.65, y + (k + 1) * rise, zf - k * run, 'screed'));
      add(box(coreAt + 1.8, y + H / 2 + k * rise, zf - n * run + k * run, coreAt + 3, y + H / 2 + (k + 1) * rise, zf - n * run + (k + 1) * run, 'screed'));
    }
    add(box(coreAt + 0.4, y + H / 2 - 0.18, coreZ[0] + 0.3, coreAt + 3.1, y + H / 2, zf - n * run, 'screed'));
    for (const x of [coreAt + 1.68, coreAt + 1.77]) add(bar([x, y + 0.95, zf], [x, y + H / 2 + 0.95, zf - n * run], 0.025, 'paint'));
  }
  // the lift shaft's side towards the stair
  for (f = 0; f < F; f++) { id = null; b = stairs.get(f) ?? -1; add(box(coreAt + 3.15, f * H, coreZ[0] + 0.3, coreAt + 3.3, f * H + H, mid, 'column', { t: 0xcccccc })); }

  interior();
  roof();

  // ---------------- inside: what is left after the soft strip
  function interior() {
    const desk = (x, y, z, ry, tipped) => {
      const t = shade(0.25), c = Math.cos(ry), s = Math.sin(ry);
      const at = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c];
      const put = (lx, ly, lz, sx, sy, sz, m) => { const [px, pz] = at(lx, lz); add({ k: 'box', c: [px, y + ly, pz], s: [sx, sy, sz], ry, m, t }); };
      if (tipped) { put(0, 0.4, 0, 1.4, 0.8, 0.05, 'wood'); put(-0.65, 0.4, 0.38, 0.05, 0.05, 0.7, 'steel'); put(0.65, 0.4, 0.38, 0.05, 0.05, 0.7, 'steel'); return; }
      put(0, 0.75, 0, 1.4, 0.045, 0.72, 'wood');
      for (const lx of [-0.65, 0.65]) for (const lz of [-0.31, 0.31]) put(lx, 0.37, lz, 0.045, 0.73, 0.045, 'steel');
      put(0.42, 0.48, 0, 0.42, 0.46, 0.64, 'wood');
      put(0.42, 0.55, 0.33, 0.2, 0.025, 0.025, 'galv');
    };
    const cabinet = (x, y, z, ry) => {
      add({ k: 'box', c: [x, y + 0.65, z], s: [0.46, 1.3, 0.62], ry, m: 'paintflat', t: 0x55604f });
      const c = Math.cos(ry), s = Math.sin(ry);
      for (let k = 0; k < 4; k++) {
        add({ k: 'box', c: [x + s * 0.315, y + 0.17 + k * 0.32, z + c * 0.315], s: [0.42, 0.29, 0.012], ry, m: 'paintflat', t: 0x6f7a69 });
        add({ k: 'box', c: [x + s * 0.33, y + 0.25 + k * 0.32, z + c * 0.33], s: [0.14, 0.025, 0.02], ry, m: 'galv', d: 1 });
      }
    };
    const chair = (x, y, z, ry, tipped) => {
      const m = 'cloth', t = r() < 0.5 ? 0x4d5a63 : 0x6b4a3a, c = Math.cos(ry), s = Math.sin(ry);
      if (tipped) { add({ k: 'box', c: [x, y + 0.24, z], s: [0.45, 0.45, 0.07], ry, rz: 0.2, m, t }); add({ k: 'box', c: [x + s * 0.25, y + 0.05, z + c * 0.25], s: [0.45, 0.07, 0.45], ry, m, t }); return; }
      add({ k: 'box', c: [x, y + 0.46, z], s: [0.45, 0.07, 0.45], ry, m, t });
      add({ k: 'box', c: [x - s * 0.21, y + 0.76, z - c * 0.21], s: [0.42, 0.34, 0.05], ry, m, t });
      add(bar([x, y + 0.05, z], [x, y + 0.45, z], 0.03, 'galv'));
      add(box(x - 0.24, y + 0.02, z - 0.025, x + 0.24, y + 0.06, z + 0.025, 'dark')); add(box(x - 0.025, y + 0.02, z - 0.24, x + 0.025, y + 0.06, z + 0.24, 'dark'));
    };
    const rubble = (x, y, z, rad, n, m) => {
      for (let k = 0; k < n; k++) {
        const a = r(7), d = Math.sqrt(r()) * rad, s = r(0.24, 0.04) * (1.3 - (d / rad) * 0.7);
        add({ k: 'box', c: [x + Math.cos(a) * d, y + s * 0.3 + (1 - d / rad) * r(0.16), z + Math.sin(a) * d], s: [s * r(2, 0.8), s * r(0.8, 0.4), s], ry: r(7), rx: r(0.6, -0.6), rz: r(0.6, -0.6), m, t: shade(0.3), d: k % 2 });
      }
    };

    for (f = 0; f < F; f++) {
      const y = f * H, yt = y + H - PLATE, fy = f ? 0.04 : 0.06;
      for (let i = 0; i < NX; i++) {
        for (let j = 0; j < NZ; j++) {
          if (inCore(i, j)) continue;
          id = f ? slabId(i, j, f - 1) : null; b = f ? bodyOf.get(id) : -1;
          const cx = (xs[i] + xs[i + 1]) / 2, cz = (zs[j] + zs[j + 1]) / 2;
          // floor finish: boards and bare screed where they were lifted (ground floor screed stays on earth)
          add(box(xs[i], y, zs[j], xs[i + 1], y + fy, zs[j + 1], f ? 'floor' : 'screed', { t: shade(0.08), skip: [3] }));
          // on ground floor, loose interior items ride the ceiling slab above with early skin tear-off so nothing stands alone on an empty pad
          if (!f) { id = slabId(i, j, 0); b = bodyOf.get(id) ?? -1; }
          skin = f ? 0.25 : 0.15;
          // furniture left behind
          const px = cx + r(1.6, -1.6), pz = cz + r(1.0, -1.0), roll = r();
          if (roll < 0.5) { const ry = r(7), tip = r() < 0.2; desk(px, y + fy, pz, ry, tip); if (r() < 0.6) chair(px + Math.sin(ry) * 0.9, y + fy, pz + Math.cos(ry) * 0.9, ry + 3.14 + r(1, -0.5), r() < 0.25); }
          else if (roll < 0.62) cabinet(px, y + fy, pz, r(7));
          else if (roll < 0.72) chair(px, y + fy, pz, r(7), true);
          if (r() < 0.5) rubble(cx + r(2, -2), y + fy, cz + r(1.4, -1.4), r(0.9, 0.4), 16, r() < 0.6 ? 'brick' : 'screed');
          const sheets = r() < 0.55 ? 15 : 4, ax = cx + r(1.5, -1.5), az = cz + r(1, -1);
          for (let k = 0; k < sheets; k++) add({ k: 'box', c: [ax + r(1.3, -1.3), y + fy + 0.004 + k * 0.0004, az + r(1.1, -1.1)], s: [0.21, 0.003, 0.3], ry: r(7), m: 'cloth', t: r() < 0.8 ? 0xe9e4d4 : 0xc9b98e, d: k % 3 ? 1 : 0 });
          // half stripped stud partitions on the column lines (they ride and break with their bay's slab)
          if (r() < 0.3 && i > 0) {
            const x = xs[i] + 0.02, a = zs[j] + 0.3, c = zs[j + 1] - 0.3, wall = r(2.6, 0.8);
            for (let z = a; z <= c; z += 0.6) add(box(x - 0.035, y, z, x + 0.035, yt, z + 0.05, 'wood', { t: shade(0.2) }));
            add(box(x - 0.035, y + 1.25, a, x + 0.035, y + 1.3, c, 'wood'));
            if (r() < 0.7) add(box(x - 0.05, y, a, x + 0.05, y + r(1.3, 0.5), a + wall, 'partition', { t: shade(0.12) }));
          }
          // radiators under the long windows
          if (f && (j === 0 || j === NZ - 1)) {
            id = slabId(i, j, f - 1); b = bodyOf.get(id);
            const z = j ? z1 - 0.12 : z0 + 0.12, a = xs[i] + 1.6 + r(0.8);
            for (let k = 0; k < 14; k++) add(box(a + k * 0.11, y + 0.2, z - 0.06, a + k * 0.11 + 0.08, y + 0.8, z + 0.06, 'enamel', { d: k % 3 ? 1 : 0 }));
            add(bar([a - 0.3, y + 0.25, z], [a, y + 0.25, z], 0.02, 'rust'));
            add(bar([a - 0.3, y, z], [a - 0.3, y + 0.25, z], 0.02, 'rust'));
          }
          skin = 0;
        }
      }
      skin = 0.3;
      // pipes and cable trays under the ceiling beside the middle aisle, lights hanging
      const py = yt - 0.16;
      for (let i = 0; i < NX; i++) {
        const a = xs[i], c = xs[i + 1];
        id = slabId(i, 2, f); b = bodyOf.get(id);
        const z = zs[2] + 0.6;
        add(bar([a, py, z], [c, py, z], 0.07, i % 2 ? 'rust' : 'galv'));
        add(bar([a, py, z + 0.25], [c, py, z + 0.25], 0.045, 'rust'));
        for (const x of [a + 1.5, a + 4.5]) { add(bar([x, py, z], [x, yt, z], 0.012, 'steel')); add(box(x - 0.03, py - 0.09, z - 0.09, x + 0.03, py + 0.09, z + 0.09, 'steel')); }
        for (const dz of [0.55, 0.93]) add(box(a, py + 0.02, z + dz - 0.015, c, py + 0.09, z + dz + 0.015, 'galv'));
        for (let x = a + 0.15; x < c; x += 0.3) add(box(x, py + 0.02, z + 0.55, x + 0.04, py + 0.04, z + 0.93, 'galv', { d: 1 }));
        add(bar([a, py + 0.07, z + 0.65], [c, py + 0.07, z + 0.65], 0.022, 'dark'));
        add(bar([a, py + 0.06, z + 0.8], [c, py + 0.06, z + 0.8], 0.018, 'dark'));
        for (const zl of [zs[0] + HB, zs[2] + HB]) {
          if (r() < 0.45) continue;
          id = slabId(i, zl < 0 ? 0 : 2, f); b = bodyOf.get(id);
          const x = a + 3 + r(1, -1), drop = r() < 0.3;
          add({ k: 'box', c: [x, drop ? yt - 0.55 : yt - 0.05, zl], s: [1.25, 0.09, 0.22], rz: drop ? 0.7 : 0, m: 'enamel', t: 0xcfccbf });
          if (drop) add(bar([x + 0.45, yt - 0.16, zl], [x + 0.45, yt + PLATE - SLAB, zl], 0.008, 'dark'));
        }
      }
      skin = 0;
      // riser pipes by two columns (each anchored to its own bay's slab, tear loose when the floor drops)
      skin = 0.22;
      id = null; b = slabAt(xs[2] + 0.45, coreZ[0] + 0.3, f);
      add(bar([xs[2] + 0.45, y, coreZ[0] + 0.3], [xs[2] + 0.45, y + H, coreZ[0] + 0.3], 0.08, 'rust'));
      b = slabAt(xs[4] - 0.45, coreZ[0] - 0.25, f);
      add(bar([xs[4] - 0.45, y, coreZ[0] - 0.25], [xs[4] - 0.45, y + H, coreZ[0] - 0.25], 0.06, 'galv'));
      skin = 0;
    }
  }

  // ---------------- roof
  function roof() {
    f = F - 1;
    skin = 0.35;
    for (const o of slabs.filter((s) => s.storey === f)) {
      use(o.id);
      const [cx, , cz] = o.pos, ax = cx - 3, bx = cx + 3, az = cz - HB, bz = cz + HB;
      add(box(ax - (ax === x0 ? 0.25 : 0), top, az - (az === z0 ? 0.25 : 0), bx + (bx === x1 ? 0.25 : 0), top + 0.05, bz + (bz === z1 ? 0.25 : 0), 'roof', { skip: [3], skin: 0 }));
      for (const { side } of o.facade) {
        const along = SIDES[side].axis === 'x';
        const a = along ? ax - (ax === x0 ? OUT : 0) : az - (az === z0 ? OUT : 0), c = along ? bx + (bx === x1 ? OUT : 0) : bz + (bz === z1 ? OUT : 0), t = shade(0.1);
        fbox(side, a, c, top, top + 0.8, 0.02, 0.3, 'render', { t });
        fbox(side, a, c, top + 0.8, top + 0.92, -0.06, 0.38, 'frame');
      }
    }
    skin = 0;
    // the core bay has no slab of its own: split roof cap and lift house across back (K1) and front (K2) halves
    const front = core.find((m) => m.pos[2] > 0), back = core.find((m) => m.pos[2] <= 0);
    const czMid = (coreZ[0] + coreZ[1]) / 2;
    id = `K1-${f}`; b = bodyOf.get(id) ?? back?.body ?? -1;
    skin = 0.3;
    add(box(coreAt, top - PLATE, coreZ[0], coreAt + 6, top + 0.05, czMid, 'ceiling', { st: 'slab' }));
    add(box(coreAt + 0.2, top, coreZ[0] + 0.2, coreAt + 5.8, top + 2.5, czMid, 'render'));
    add(box(coreAt, top + 2.5, coreZ[0], coreAt + 6, top + 2.7, czMid, 'frame'));
    id = `K2-${f}`; b = bodyOf.get(id) ?? front?.body ?? -1;
    add(box(coreAt, top - PLATE, czMid, coreAt + 6, top + 0.05, coreZ[1], 'ceiling', { st: 'slab' }));
    add(box(coreAt + 0.2, top, czMid, coreAt + 5.8, top + 2.5, coreZ[1] - 0.1, 'render'));
    add(box(coreAt, top + 2.5, czMid, coreAt + 6, top + 2.7, coreZ[1] + 0.1, 'frame'));
    add(box(coreAt + 1, top, coreZ[1] - 0.12, coreAt + 2, top + 2.0, coreZ[1] - 0.06, 'paint'));
    // water tank centred squarely on bay F6-B1 (breaks off its legs when the roof moves)
    const tx = (xs[1] + xs[2]) / 2, tz = zs[0] + HB;
    use(slabId(1, 0, f));
    skin = 0.16;
    for (const [dx, dz] of [[-1.3, -1.1], [1.3, -1.1], [-1.3, 1.1], [1.3, 1.1]]) add(box(tx + dx - 0.07, top, tz + dz - 0.07, tx + dx + 0.07, top + 1.2, tz + dz + 0.07, 'rust'));
    add(box(tx - 1.6, top + 1.2, tz - 1.35, tx + 1.6, top + 2.7, tz + 1.35, 'galv', { t: 0x9ea29e }));
    for (const hy of [1.6, 2.3]) add(box(tx - 1.63, top + hy, tz - 1.38, tx + 1.63, top + hy + 0.07, tz + 1.38, 'rust'));
    for (let k = 0; k < 9; k++) {
      const vx = x0 + 2 + r(x1 - x0 - 4), vz = zs[2] + 0.8 + r(2.6);
      id = null; b = slabAt(vx, vz, f);
      skin = 0.18;
      add(bar([vx, top, vz], [vx, top + r(0.8, 0.4), vz], 0.14, 'galv'));
      add(bar([vx, top + 0.8, vz], [vx, top + 0.92, vz], 0.24, 'galv'));
    }
    id = null; b = slabAt(-11, -2, f);
    skin = 0.15;
    add(bar([-11, top, -2], [-11, top + 3.6, -2], 0.03, 'steel'));
    add(box(-11.6, top + 3.0, -2.02, -10.4, top + 3.03, -1.98, 'steel'));
    // drain pipes down the front (break off as the facade tears apart)
    for (const x of [xs[1] + 0.4, xs[4] - 0.4]) {
      skin = 0.22;
      for (f = 0; f < F; f++) { b = slabAt(x, z1 - 1, f); add(bar([x, f * H, z1 + 0.4], [x, f * H + H, z1 + 0.4], 0.065, 'dark')); }
    }
    skin = 0;
  }

  const falls = new Map();
  for (const p of parts) {
    if (!p.skin || p.bd < 0 || p.glass || p.k === 'raw') continue;
    let c, size, quat;
    if (p.k === 'box') {
      c = p.c; size = p.s;
      quat = new THREE.Quaternion().setFromEuler(new THREE.Euler(p.rx || 0, p.ry || 0, p.rz || 0, 'YXZ'));
    } else {
      const d = new THREE.Vector3(...p.b).sub(new THREE.Vector3(...p.a));
      c = p.a.map((v, k) => (v + p.b[k]) / 2); size = [p.r * 2, d.length(), p.r * 2];
      quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    }
    // crumbs and sheets of paper just vanish into the dust
    if (size[0] * size[1] * size[2] < 0.0012) continue;
    (falls.get(p.bd) ?? falls.set(p.bd, []).get(p.bd)).push({ u: p.skin, c, size, quat, m: p.m });
  }
  for (const list of falls.values()) list.sort((a, c) => a.u - c.u);

  const levels = Array.from({ length: F + 1 }, (_, i) => i * H);
  return { falls, parts, members, windows, labels, levels, storey: H, size: { w: x1 - x0, d: z1 - z0, h: top }, xs, zs, bodies: building.bodies, core: { x: coreX, z: coreZ } };
}
