// The four faces of the old street: front, bare side walls, shop floor and roof of each house. harbour.js draws the frame, the floors and
// the rooms and calls these for what one sees from the street. Everything hangs on the body of its own bay and peels off like any other front.
import * as THREE from 'three';
import { bar, box, raw } from './geo.js';

const TRIM = 0xfbf5e6;
const old = (o, more) => ({
  sign: null, bands: null, frameMat: 'frame', bandMat: o.wall, wallMat: o.wall, wallTint: o.tint, mullionMat: 'enamel', glassMat: 'glass', windowStyle: 'old', bandHeight: 0.3, bandOut: 0.31,
  brokenPanes: 0.07, balconies: null, interior: { floorMat: 'parquet', tileMat: null, wallFinish: 'wallpaper', mode: 'flat', pipes: false, labels: true },
  roof: { parapetH: 0, copingMat: 'oldStone', parapetMat: o.wall, vents: 0 }, old: o, ...more,
});
/** next: how many floors the houses had that once stood against the left and the right wall */
export const OLD = {
  'old-bookshop': old({ kind: 'bookshop', wall: 'oldPlaster', tint: 0xf3d49a, trim: TRIM, side: 0xe6cfc4, next: [6, 5] }),
  'old-laundry': old({ kind: 'laundry', wall: 'brick', tint: 0xe9b7a4, trim: 0xf0e4c8, next: [5, 7] }, { sameWalls: true, bandMat: 'oldStone', bandOut: 0.36,
    interior: { floorMat: 'parquet', tileMat: 'tile', wallFinish: 'wallpaper', mode: 'flat', pipes: false, labels: false } }),
  'old-bank': old({ kind: 'bank', wall: 'oldStone', tint: 0xc9ccd0, trim: 0xe4e4e2, side: 0xcdc3bc, next: [4, 6] }, { frameMat: 'oldStone' }),
  'old-hats': old({ kind: 'hats', wall: 'oldPlaster', tint: 0xb6d6c9, trim: TRIM, side: 0xe8cdbf, next: [6, 5] }),
};
const PAPER = [0xe2b1a4, 0xa9c4a4, 0xa8c3da, 0xe6cf8c, 0xcdb2cf, 0xf0e6cf, 0xb9d0c8, 0xdba77c];

/** @param k  what harbour.js lends: fbox, fpoint, window_, add, r, shade, mulTint */
export function oldHouse(k, style) {
  const { fbox, fpoint, window_, add, r, shade, mulTint } = k, { kind, trim, tint, wall: WALL } = style.old, FACE = -0.03;

  /** a piece of wall in tiles that can fall one by one, papered inside */
  function wall(side, u0, u1, y0, y1, d0 = FACE, m = WALL, t = tint, w = 1.3, h = 0.8) {
    if (u1 - u0 < 0.03 || y1 - y0 < 0.03) return;
    const nu = Math.ceil((u1 - u0) / w), nv = Math.ceil((y1 - y0) / h), du = (u1 - u0) / nu, dv = (y1 - y0) / nv;
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const a = u0 + i * du, b = y0 + j * dv;
      fbox(side, a, a + du, b, b + dv, d0, 0.24, m, { t: mulTint(t, 0.05), seam: 1 });
      fbox(side, a, a + du, b, b + dv, 0.24, 0.27, 'wallpaper', { t: shade(0.08) });
    }
  }
  /** a wall with openings side by side: [from, to, sill, lintel] */
  function pierced(side, a, c, y0, y1, holes, ...more) {
    let u = a;
    for (const [u0, u1, v0, v1] of holes) { wall(side, u, u0, y0, y1, ...more); wall(side, u0, u1, y0, v0, ...more); wall(side, u0, u1, v1, y1, ...more); u = u1; }
    wall(side, u, c, y0, y1, ...more);
  }
  const trimBox = (side, u0, u1, y0, y1, d0, d1 = FACE, m = 'oldStone', t = trim) => fbox(side, u0, u1, y0, y1, d0, d1, m, { t: mulTint(t, 0.05) });
  function boards(side, u0, u1, y0, y1, d = 0.02) {
    for (let v = y0 + 0.05; v < y1 - 0.12; v += 0.27) fbox(side, u0 + r(0.05), u1 - r(0.05), v, v + 0.22, d - r(0.03), d + 0.04, 'wood', { t: mulTint(0xb89f80, 0.3) });
  }
  function opening(side, [u0, u1, v0, v1], cols = 2, more) {
    if (r() < 0.06) boards(side, u0, u1, v0, v1); else window_(side, u0, u1, v0, v1, cols, { sill: false, d0: 0.08, d1: 0.15, ...more });
  }

  // ---------------- one bay of one floor, front or back
  function front(side, a, c, A, C, y, h, f, F, bay, bays) {
    const top = y + h - style.bandHeight + 0.03, m = (A + C) / 2, street = side === 'z+', first = bay === 0, last = bay === bays - 1;
    if (!f && street) ground(side, a, c, A, C, y, top, m, first, last);
    else if (!f) { // the yard: a door and small windows
      const o = bay === 1 ? [m - 0.6, m + 0.6, y, y + 2.2] : [m - 0.5, m + 0.5, y + 1.3, y + 2.4];
      pierced(side, a, c, y, top, [o]);
      if (bay === 1) fbox(side, o[0], o[1], y, y + 2.2, 0.08, 0.14, 'wood', { t: 0x7a6552 }); else opening(side, o);
    } else FLOOR[kind](side, a, c, A, C, y, top, m, f, F, first, last, street);
    if (f === F - 1) cornice(side, a, c, y + h, first, last, street);
    if (first || last) { // a rain pipe down the corner
      const u = first ? a + 0.12 : c - 0.12, p = fpoint(side, u, y, -0.12);
      if (kind !== 'bank' && (first || !street)) add(bar(p.toArray(), [p.x, y + h, p.z], 0.055, 'galv', { t: 0x8f9a94 }));
    }
  }
  const FLOOR = {
    /** tall white windows with a hood, richer on the first floors */
    bookshop(side, a, c, A, C, y, top, m, f, F, first, last, street) {
      const o = [m - 0.62, m + 0.62, y + 0.55, y + 2.6];
      pierced(side, a, c, y, top, [o]); opening(side, o);
      if (!street) { trimBox(side, o[0] - 0.08, o[1] + 0.08, o[2] - 0.1, o[2], -0.1, 0.1); return; }
      for (const u of [o[0] - 0.17, o[1]]) trimBox(side, u, u + 0.17, o[2], o[3], -0.08);
      trimBox(side, o[0] - 0.17, o[1] + 0.17, o[3], o[3] + 0.17, -0.09);
      trimBox(side, o[0] - 0.25, o[1] + 0.25, o[2] - 0.13, o[2], -0.16, 0.1);
      if (f % 2) trimBox(side, o[0] - 0.3, o[1] + 0.3, o[3] + 0.17, o[3] + 0.27, -0.24);
      if (f === 1 || f === 5) { // a small iron balcony
        fbox(side, m - 0.95, m + 0.95, y + 0.36, y + 0.46, -0.6, FACE, 'oldStone', { t: trim });
        fbox(side, m - 0.95, m + 0.95, y + 1.25, y + 1.3, -0.58, -0.53, 'steel');
        for (let u = m - 0.9; u < m + 0.93; u += 0.2) fbox(side, u, u + 0.03, y + 0.46, y + 1.25, -0.57, -0.54, 'steel');
      }
    },
    /** small windows in pairs, pale stone round them, stone corners */
    laundry(side, a, c, A, C, y, top, m, f, F, first, last, street) {
      const at = (u) => [u - 0.42, u + 0.42, y + 0.95, y + 2.25], o = [at(A + 0.88), at(C - 0.88)];
      pierced(side, a, c, y, top, o);
      for (const w of o) {
        opening(side, w);
        trimBox(side, w[0] - 0.12, w[1] + 0.12, w[2] - 0.12, w[2], -0.1, 0.1);
        trimBox(side, w[0] - 0.14, w[1] + 0.14, w[3], w[3] + 0.2, -0.06, 0.1);
        if (street) trimBox(side, (w[0] + w[1]) / 2 - 0.1, (w[0] + w[1]) / 2 + 0.1, w[3] - 0.03, w[3] + 0.28, -0.1);
      }
      if (street) for (const [on, s] of [[first, 1], [last, -1]]) if (on) for (let i = 0; i < 6; i++) { const u = s > 0 ? a : c, len = s * (i % 2 ? 0.34 : 0.55), v = y + 0.02 + i * 0.45; trimBox(side, Math.min(u, u + len), Math.max(u, u + len), v, v + 0.42, -0.08); }
    },
    /** heavy blocks below, thick piers from the second floor to the roof, windows deep between them */
    bank(side, a, c, A, C, y, top, m, f, F, first, last, street) {
      const o = f === 1 ? [m - 0.55, m + 0.55, y + 0.7, y + 2.35] : [m - 0.62, m + 0.62, y + 0.6, y + 2.5];
      pierced(side, a, c, y, top, [o]); opening(side, o, 2, { d0: 0.16, d1: 0.22 });
      if (!street) return;
      trimBox(side, o[0] - 0.14, o[1] + 0.14, o[2] - 0.16, o[2], -0.16, 0.15);
      if (f === 1) { blocks(side, a, c, y, top + 0.28, [o]); return; }
      pier(side, a, A, C, c, y, f === F - 1 ? top : top + 0.27, first, last);
      trimBox(side, o[0] - 0.1, o[1] + 0.1, o[3], o[3] + 0.24, -0.1);
      if (f === 2) { trimBox(side, a, c, y - 0.05, y + 0.3, -0.42); trimBox(side, m - 0.8, m + 0.8, o[3] + 0.24, o[3] + 0.38, -0.26); }
    },
    /** white windows with green shutters */
    hats(side, a, c, A, C, y, top, m, f, F, first, last, street) {
      const o = [m - 0.48, m + 0.48, y + 0.8, y + 2.45];
      pierced(side, a, c, y, top, [o]); opening(side, o);
      trimBox(side, o[0] - 0.12, o[1] + 0.12, o[2] - 0.11, o[2], -0.12, 0.1);
      if (!street) return;
      trimBox(side, o[0] - 0.12, o[1] + 0.12, o[3], o[3] + 0.13, -0.09);
      for (const s of [-1, 1]) {
        if (r() < 0.09) continue; // one has fallen off here and there
        const u = s < 0 ? o[0] - 0.55 : o[1] + 0.07;
        fbox(side, u, u + 0.48, o[2], o[3], -0.09, FACE, 'paintflat', { t: mulTint(0x2f5a4a, 0.15) });
        for (let v = o[2] + 0.12; v < o[3] - 0.1; v += 0.2) fbox(side, u + 0.07, u + 0.41, v, v + 0.05, -0.115, -0.09, 'paintflat', { t: 0x24483b, d: 1 });
      }
    },
  };
  /** rough blocks with open joints */
  function blocks(side, a, c, y0, y1, holes) {
    const rows = Math.round((y1 - y0) / 0.53), h = (y1 - y0) / rows;
    for (let j = 0; j < rows; j++) {
      const v0 = y0 + j * h, v1 = v0 + h - 0.06, cut = holes.filter((o) => o[3] > v0 + 0.05 && o[2] < v1 - 0.05);
      let u = a;
      for (const [from, to] of [...cut, [c, c]]) {
        const n = Math.max(1, Math.round((from - u) / 0.95)), w = (from - u) / n;
        if (from - u > 0.1) for (let i = 0; i < n; i++) fbox(side, u + i * w + 0.03, u + (i + 1) * w - 0.03, v0, v1, -0.17, FACE, 'oldStone', { t: mulTint(tint, 0.14) });
        u = to;
      }
    }
  }
  function pier(side, a, A, C, c, y0, y1, first, last) {
    for (const [u0, u1] of [[first ? a : A, A + 0.52], [C - 0.52, last ? c : C]]) fbox(side, u0, u1, y0, y1, -0.24, FACE, 'oldStone', { t: mulTint(trim, 0.05) });
  }
  function cornice(side, a, c, y, first, last, street) {
    const over = kind === 'bank' ? 0.7 : 0.4, d = kind === 'bank' ? 0.6 : 0.32;
    trimBox(side, a - (first ? 0.1 : 0), c + (last ? 0.1 : 0), y - d, y - d / 2, -over * 0.55);
    trimBox(side, a - (first ? 0.2 : 0), c + (last ? 0.2 : 0), y - d / 2, y + 0.06, -over);
    if (kind === 'bank' && street) for (let u = a + 0.15; u < c - 0.2; u += 0.5) trimBox(side, u, u + 0.24, y - d - 0.2, y - d, -0.32);
  }

  // ---------------- the ground floor to the street: closed for good
  function ground(side, a, c, A, C, y, top, m, first, last) {
    const mid = !first && !last, plate = (name, w, v0, h, d = -0.3) => mid && fbox(side, m - w, m + w, v0, v0 + h, d, d + 0.05, name, { fit: 1 });
    if (kind === 'bookshop') { // a green shop front of wood, papered windows
      const G = 0x3f6b52, w = (u0, u1, v0, v1, d0 = -0.12, d1 = 0.1) => fbox(side, u0, u1, v0, v1, d0, d1, 'paintflat', { t: mulTint(G, 0.12) });
      w(a, a + 0.22, y, top); w(c - 0.22, c, y, top); w(a + 0.22, c - 0.22, 2.55, top, -0.1); trimBox(side, a, c, top, top + 0.2, -0.34);
      fbox(side, a + 0.1, c - 0.1, 2.52, 2.6, -0.2, 0, 'paintflat', { t: 0x2c4d3b });
      if (mid) { w(m - 0.62, m + 0.62, y, 2.2, 0.06, 0.13); wall(side, a + 0.22, m - 0.62, y, 2.55); wall(side, m + 0.62, c - 0.22, y, 2.55); w(m - 0.62, m + 0.62, 2.2, 2.55, 0.02); boards(side, m - 0.75, m + 0.75, 0.7, 1.9, -0.02); }
      else { w(a + 0.22, c - 0.22, y, 0.65); window_(side, a + 0.22, c - 0.22, 0.65, 2.55, 3, { sill: false, d0: 0, d1: 0.08 }); fbox(side, a + 0.3, c - 0.3, 0.7, 2.1, 0.1, 0.105, 'cloth', { t: 0xcfc4a2 }); }
      plate('bookSign', 1.45, 2.5, 0.44, -0.22);
    } else if (kind === 'laundry') { // a wide gate for the carts, small barred windows beside it
      if (mid) {
        wall(side, a, m - 1.3, y, top); wall(side, m + 1.3, c, y, top); wall(side, m - 1.3, m + 1.3, 2.4, top);
        for (const s of [-1, 1]) for (let i = 0; i < 5; i++) fbox(side, Math.min(m + s * i * 0.25, m + s * (i + 1) * 0.25) + 0.01, Math.max(m + s * i * 0.25, m + s * (i + 1) * 0.25), y, 2.35, 0, 0.07, 'wood', { t: mulTint(0x6f8ea0, 0.2) });
        for (const v of [0.4, 1.8]) fbox(side, m - 1.24, m + 1.24, v, v + 0.14, -0.05, 0, 'steel');
        trimBox(side, m - 1.5, m + 1.5, 2.36, 2.56, -0.12, 0.1);
        for (const u of [m - 1.48, m + 1.28]) trimBox(side, u, u + 0.2, y, 2.36, -0.12, 0.1);
      } else {
        const o = [m - 0.7, m + 0.7, y + 1.1, y + 2.3]; pierced(side, a, c, y, top, [o]); opening(side, o, 3);
        trimBox(side, o[0] - 0.14, o[1] + 0.14, o[3], o[3] + 0.2, -0.08, 0.1); trimBox(side, o[0] - 0.12, o[1] + 0.12, o[2] - 0.12, o[2], -0.12, 0.1);
        for (let u = o[0] + 0.12; u < o[1]; u += 0.2) fbox(side, u, u + 0.03, o[2], o[3], 0, 0.03, 'steel');
      }
      trimBox(side, a, c, y, y + 0.35, -0.12);
      plate('laundrySign', 1.45, 2.6, 0.55, -0.16);
    } else if (kind === 'bank') { // blocks, bars, one heavy door between two columns
      const o = mid ? [m - 0.7, m + 0.7, y, y + 2.45] : [m - 0.5, m + 0.5, y + 1.05, y + 2.5];
      pierced(side, a, c, y, top, [o]); blocks(side, a, c, y + (mid ? 0 : 0.5), top + 0.28, [o]);
      if (!mid) trimBox(side, a, c, y, y + 0.5, -0.3);
      if (mid) {
        fbox(side, o[0], m - 0.01, y, o[3], 0.06, 0.14, 'wood', { t: 0x4c3a2c }); fbox(side, m + 0.01, o[1], y, o[3], 0.06, 0.14, 'wood', { t: 0x4c3a2c });
        for (const u of [m - 1.05, m + 1.05]) { const p = fpoint(side, u, y, -0.55); add(bar([p.x, y, p.z], [p.x, y + 2.7, p.z], 0.21, 'oldStone', { t: trim })); trimBox(side, u - 0.3, u + 0.3, y, y + 0.25, -0.85); }
        trimBox(side, m - 1.45, m + 1.45, y + 2.7, y + 3.3, -0.85); trimBox(side, m - 1.6, m + 1.6, y + 3.3, y + 3.45, -1);
        fbox(side, m - 1.4, m + 1.4, y + 2.73, y + 3.27, -0.9, -0.85, 'bankSign', { fit: 1 });
      } else { window_(side, ...o, 2, { sill: false, d0: 0.16, d1: 0.22 }); for (let u = o[0] + 0.12; u < o[1]; u += 0.19) fbox(side, u, u + 0.045, o[2], o[3], 0, 0.045, 'steel'); }
    } else { // hats: wide panes under a striped awning, a big hat over the door
      const w = (u0, u1, v0, v1, d0 = -0.08, d1 = 0.1) => fbox(side, u0, u1, v0, v1, d0, d1, 'paintflat', { t: mulTint(0x7a2f33, 0.12) });
      w(a, a + 0.2, y, 2.65); w(c - 0.2, c, y, 2.65); wall(side, a, c, 2.65, top);
      if (mid) { w(m - 0.6, m + 0.6, y, 2.2, 0.06, 0.12); w(m - 0.6, m + 0.6, 2.2, 2.65); w(a + 0.2, m - 0.6, y, 2.65); w(m + 0.6, c - 0.2, y, 2.65); }
      else { w(a + 0.2, c - 0.2, y, 0.6); window_(side, a + 0.2, c - 0.2, 0.6, 2.65, 2, { sill: false, d0: 0, d1: 0.08 }); boards(side, a + 0.25, c - 0.25, 0.7, 1.6, 0.12); }
      const n = 6, s = (c - a) / n;
      if (!mid) for (let i = 0; i < n; i++) { // the awning leans out from the wall
        const p = fpoint(side, a + (i + 0.5) * s, 2.5, -0.62);
        add({ k: 'box', c: p.toArray(), s: [s, 0.04, 1.35], rx: 0.42, m: 'cloth', t: i % 2 ? 0xe9e0cc : 0xa8393c });
      }
      plate('hatSign', 1.45, 2.62, 0.52, -0.16);
      if (mid) {
        const p = fpoint(side, m, 4.15, -1.05), at = (v) => [p.x, v, p.z];
        add(bar(fpoint(side, m, 4.95, -0.03).toArray(), at(4.95), 0.035, 'steel')); add(bar(at(4.95), at(4.6), 0.02, 'steel'));
        add(bar(at(3.98), at(4.04), 0.62, 'dark')); add(bar(at(4.04), at(4.6), 0.36, 'dark', { r1: 0.32 })); add(bar(at(4.05), at(4.17), 0.375, 'paintflat', { t: 0xa8393c }));
      }
    }
  }

  // ---------------- the side walls: houses once stood against them. Their rooms, chimneys and roofs can still be read
  function end(side, y, h, f, zh, base) {
    if (base) wall(side, -zh - 0.24, zh + 0.24, y, y + h - style.bandHeight + 0.03, 0.04, ...(f > style.old.next[side === 'x-' ? 0 : 1] && kind !== 'bank' ? ['oldPlaster', 0xcdc4b4] : ['brick', style.old.side]), 1.5, 0.8); // above the lost neighbour a coat against the rain
    const N = style.old.next[side === 'x-' ? 0 : 1], n = (side === 'x-' ? 0 : 5) + kind.length, z = zh - 0.35;
    if (f < N) {
      [[-z, -0.62], [0.62, z]].forEach(([u0, u1], room) => {
        const c = PAPER[(f * 3 + room * 5 + n) % PAPER.length], bare = r() < 0.12, w = (u1 - u0) / 3, tiled = (f + room + n) % 5 === 0;
        if (!bare) for (let i = 0; i < 3; i++) fbox(side, u0 + i * w, u0 + (i + 1) * w, y + 0.2, y + h - 0.42 - (r() < 0.3 ? r(0.9, 0.2) : 0), 0.012, 0.04, tiled ? 'tile' : 'wallpaper', { t: mulTint(c, 0.06) });
        if (!bare && (f + room) % 3 === 1) fbox(side, u0, u1, y + 0.2, y + 1.15, 0.005, 0.03, 'oldPlaster', { t: PAPER[(f + room * 3 + n + 2) % PAPER.length] });
        for (let u = u0 + 0.15; u < u1; u += 0.62) fbox(side, u, u + 0.16, y - 0.12, y + 0.08, -0.02, 0.05, 'wood', { t: mulTint(0x6a5038, 0.3) }); // stumps of the floor beams
      });
      fbox(side, -0.42, 0.42, y, y + h, 0, 0.04, 'brick', { t: 0x59483f, seam: 1 }); // the flue, black with soot
      if ((f + n) % 2) { fbox(side, -0.36, 0.36, y + 0.12, y + 0.95, -0.012, 0.03, 'dark'); fbox(side, -0.55, 0.55, y + 0.95, y + 1.08, -0.06, 0.03, 'oldStone', { t: trim }); }
    } else if (f === N) { // the line of its roof
      for (const s of [-1, 1]) add(bar(fpoint(side, s * z, y + 0.25, 0.03).toArray(), fpoint(side, 0, y + h - 0.35, 0.03).toArray(), 0.09, 'dark'));
      fbox(side, -0.3, 0.3, y, y + h, 0, 0.04, 'brick', { t: 0x59483f, seam: 1 });
    }
  }

  // ---------------- roofs, bay by bay
  /** a roof plane between two edges that run along x (or along z): [across, height] of the lower and the upper edge */
  function plane(along, u0, u1, [e, ye], [g, yg], m, t = 0xffffff) {
    const L = Math.hypot(g - e, yg - ye) + 0.08, a = Math.atan2(yg - ye, g - e), c = [(e + g) / 2, (ye + yg) / 2], u = (u0 + u1) / 2;
    add(along === 'x' ? { k: 'box', c: [u, c[1], c[0]], s: [u1 - u0, 0.14, L], rx: g < e ? Math.PI - a : -a, m, t: mulTint(t, 0.1) }
      : { k: 'box', c: [c[0], c[1], u], s: [L, 0.14, u1 - u0], rz: g < e ? a - Math.PI : a, m, t: mulTint(t, 0.1), swapUV: true });
  }
  /** a wall with the outline of the roof, at one end of the house */
  function gable(x, points, m, t) {
    const geo = new THREE.ExtrudeGeometry(new THREE.Shape(points.map(([z, y]) => new THREE.Vector2(z, y))), { depth: 0.3, bevelEnabled: false });
    geo.rotateY(-Math.PI / 2); geo.translate(x + 0.15, 0, 0);
    add(raw(geo, m, { t }));
  }
  function chimney(x, z, y0, y1, w = 0.55) {
    add(box(x - w, y0, z - 0.4, x + w, y1, z + 0.4, 'brick', { t: 0xc7a090 })); add(box(x - w - 0.08, y1, z - 0.48, x + w + 0.08, y1 + 0.13, z + 0.48, 'oldStone', { t: trim }));
    for (const s of [-0.28, 0.28]) add(bar([x + s, y1 + 0.13, z], [x + s, y1 + 0.5, z], 0.11, 'clay'));
  }
  function roof(i, n, ax, bx, zh, top) {
    const first = i === 0, last = i === n - 1, x = (ax + bx) / 2, u0 = ax - (first ? 0.2 : 0), u1 = bx + (last ? 0.2 : 0), side = style.old.side ?? tint, E = zh + 0.42;
    if (kind === 'bookshop') { // a steep slate roof with a window in it over every bay, flat on top
      const g = zh - 1.05, y = top + 2.7;
      for (const s of [1, -1]) { plane('x', u0, u1, [s * E, top + 0.06], [s * g, y], 'slate'); fbox(s > 0 ? 'z+' : 'z-', u0, u1, y - 0.06, y + 0.12, 1.2, 1.45, 'galv', { t: 0x9fb0a8 }); }
      add(box(u0, y - 0.02, -g, u1, y + 0.08, g, 'roof'));
      const z0 = zh - 0.7, z1 = zh + 0.08;
      add(box(x - 0.68, top + 0.35, z0 - 0.4, x + 0.68, top + 2.1, z1, 'oldStone', { t: trim })); add(box(x - 0.45, top + 0.6, z1, x + 0.45, top + 1.85, z1 + 0.03, 'dark'));
      window_('z+', x - 0.45, x + 0.45, top + 0.6, top + 1.85, 2, { sill: false, d0: 0.12, d1: 0.18 });
      add(box(x - 0.85, top + 2.1, z0 - 0.6, x + 0.85, top + 2.24, z1 + 0.2, 'slate'));
      if (first || last) { gable(first ? ax - 0.1 : bx + 0.1, [[-E + 0.1, top], [E - 0.1, top], [g + 0.1, y + 0.25], [-g - 0.1, y + 0.25]], 'brick', side); chimney(first ? ax + 0.75 : bx - 0.75, -1.2, y, y + 1.15); }
    } else if (kind === 'laundry') { // red tiles, the ridge along the street
      const y = top + 3;
      for (const s of [1, -1]) plane('x', u0, u1, [s * (E + 0.15), top + 0.02], [0, y], 'clay', 0xffd9c8);
      add(bar([u0, y + 0.08, 0], [u1, y + 0.08, 0], 0.13, 'clay'));
      if (first || last) { gable(first ? ax - 0.1 : bx + 0.1, [[-zh - 0.3, top], [zh + 0.3, top], [0, y + 0.1]], 'brick', tint); chimney(first ? ax + 0.7 : bx - 0.7, 1.6, top + 1.4, top + 3.5); }
    } else if (kind === 'bank') { // flat behind a stone rail, a raised piece in the middle
      const mid = !first && !last;
      for (const s of ['z+', 'z-']) {
        const a = ax - (first ? 0.3 : 0), c = bx + (last ? 0.3 : 0), front = s === 'z+';
        trimBox(s, a, c, top + 0.05, top + 0.3, -0.12, 0.3); trimBox(s, a, c, top + 1.1, top + 1.3, -0.14, 0.32);
        if (front && !mid) for (let u = a + 0.55; u < c - 0.4; u += 0.36) trimBox(s, u, u + 0.17, top + 0.3, top + 1.1, 0, 0.18); else trimBox(s, a, c, top + 0.3, top + 1.1, 0, 0.2);
        for (const u of [a, c - 0.45]) trimBox(s, u, u + 0.45, top + 0.05, top + 1.42, -0.16, 0.34);
        if (front && mid) { trimBox(s, a - 0.1, c + 0.1, top + 1.3, top + 2.2, -0.05, 0.4); trimBox(s, a - 0.25, c + 0.25, top + 2.2, top + 2.42, -0.25, 0.5); trimBox(s, x - 0.9, x + 0.9, top + 2.42, top + 2.85, -0.1, 0.4); }
      }
      if (first || last) { fbox(first ? 'x-' : 'x+', -zh, zh, top, top + 1.2, 0, 0.3, 'brick', { t: side }); fbox(first ? 'x-' : 'x+', -zh, zh, top + 1.2, top + 1.32, -0.06, 0.36, 'oldStone', { t: trim }); }
      if (mid) { add(box(x - 1.1, top, -2.9, x + 1.1, top + 2, -0.9, 'oldStone', { t: tint })); add(box(x - 1.2, top + 2, -3, x + 1.2, top + 2.15, -0.8, 'galv', { t: 0x8fa69b })); }
    } else { // hats: the gable looks to the street and goes up in steps
      const mx = i === 1 ? x : first ? bx + 1.5 : ax - 1.5, W = 4.75, Y = top + 3.3, at = (d) => top + 0.05 + (Y - top) * (1 - d / W);
      if (i === 1) for (const s of [1, -1]) plane('z', -zh - 0.2, zh, [mx + s * 1.5, at(1.5)], [mx, Y], 'clay', 0xf2c0a2);
      else { const s = first ? -1 : 1; plane('z', -zh - 0.2, zh, [mx + s * W, at(W)], [mx + s * 1.5, at(1.5)], 'clay', 0xf2c0a2); if (last) chimney(mx + 3.1, -1.8, at(3.6), top + 3); }
      const step = (d0, d1, y) => { for (const s of d0 ? [first ? -1 : 1] : [0]) { const a = d0 ? Math.min(mx + s * d0, mx + s * d1) : mx - d1, c = d0 ? Math.max(mx + s * d0, mx + s * d1) : mx + d1;
        for (const z of ['z+', 'z-']) { fbox(z, a, c, top, y, -0.03, 0.3, WALL, { t: mulTint(tint, 0.05) }); trimBox(z, a - 0.05, c + 0.05, y, y + 0.14, -0.12, 0.38); } } };
      if (i === 1) { step(0, 0.75, Y + 0.65); for (const s of [-1, 1]) for (const z of ['z+', 'z-']) { const a = Math.min(mx + s * 0.75, mx + s * 1.5), c = a + 0.75; fbox(z, a, c, top, at(0.75) + 0.3, -0.03, 0.3, WALL, { t: tint }); trimBox(z, a - 0.05, c + 0.05, at(0.75) + 0.3, at(0.75) + 0.44, -0.12, 0.38); } }
      else { step(1.5, 2.6, at(1.5) + 0.3); step(2.6, 3.7, at(2.6) + 0.3); step(3.7, 4.8, at(3.7) + 0.3); }
      if (i === 1) { fbox('z+', mx - 0.5, mx + 0.5, top + 0.75, top + 2.05, -0.05, -0.02, 'dark'); window_('z+', mx - 0.45, mx + 0.45, top + 0.8, top + 2, 2, { sill: false, d0: -0.1, d1: -0.05 }); trimBox('z+', mx - 0.62, mx + 0.62, top + 0.62, top + 0.76, -0.16); }
    }
  }
  return { front, end, roof };
}
