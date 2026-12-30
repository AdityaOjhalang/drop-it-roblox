// The floor plan of one storey, drawn like a blueprint. The open side (+z) is at the bottom.
import { BAND } from './bands.js';
import { lettering } from './type.js';

export function createPlan(canvas, building, front) {
  const g = canvas.getContext('2d');
  let { x: xs, z: zs, letters, numbers } = building.grid;
  let left = xs[0], right = xs[xs.length - 1], back = zs[0], fore = zs[zs.length - 1];
  const bal = building.bodies.find((b) => b.balcony)?.balcony ?? null;
  const padX0 = bal?.side === 'x-' ? bal.depth + 0.8 : 1.6;
  const padX1 = bal?.side === 'x+' ? bal.depth + 0.8 : 1.6;
  const padZ0 = bal?.side === 'z-' ? bal.depth + 1.0 : 1.7;
  const wall = building.front; // a wall that must stay, before the first row
  const padZ1 = wall ? wall.z - fore + 3 : bal?.side === 'z+' ? bal.depth + 1.6 : 2.3;
  let X0, X1, Z0, Z1; // metres shown
  /** a house whose storeys differ in width: the paper shows this one only, as big as it fits */
  function storey(s) {
    if (building.shape && s !== undefined) {
      const o = building.shape.findLast((p) => p.from <= s), grid = building.grid;
      xs = grid.x.slice(o.x[0], o.x[1] + 1); letters = grid.letters.slice(o.x[0], o.x[1] + 1);
      zs = grid.z.slice(o.z[0], o.z[1] + 1); numbers = grid.numbers.slice(o.z[0], o.z[1] + 1);
      [left, right, back, fore] = [xs[0], xs.at(-1), zs[0], zs.at(-1)];
    }
    X0 = left - padX0; X1 = right + padX1; Z0 = back - padZ0; Z1 = fore + padZ1;
  }
  storey();
  // the stair lies between the core walls
  const cores = building.members.filter((m) => m.kind === 'core' && m.storey === 0);
  const stairAt = (m) => (cores.length ? [cores[0].pos[0], cores.reduce((s, c) => s + c.pos[2], 0) / cores.length] : [m.pos[0], m.pos[2]]);
  const sizeOf = (m) => building.bodies[m.body].size;
  let w = 1, h = 1, scale = 1, ox = 0, oz = 0;
  const px = (x) => ox + x * scale, pz = (z) => oz + z * scale;

  function fit() {
    const r = canvas.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
    w = Math.max(1, r.width); h = Math.max(1, r.height);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    scale = Math.min(w / (X1 - X0), h / (Z1 - Z0));
    ox = w / 2 - ((X0 + X1) / 2) * scale; oz = h / 2 - ((Z0 + Z1) / 2) * scale;
  }
  /** pointer (page pixels) to metres */
  const toPlan = (cx, cy) => { const r = canvas.getBoundingClientRect(); return [(cx - r.left - ox) / scale, (cy - r.top - oz) / scale]; };
  /** where a member sits on the page */
  const toPage = (id) => { const m = building.members.find((o) => o.id === id), r = canvas.getBoundingClientRect(), [x, z] = spot(m); return [r.left + px(x), r.top + pz(z)]; };
  // the stair and lift are drawn and clicked in the middle of the core
  const spot = (m) => (m.kind === 'stair' ? stairAt(m) : [m.pos[0], m.pos[2]]);

  function memberAt(cx, cy, floor) {
    const [x, z] = toPlan(cx, cy), reach = Math.max(24 / scale, 1.1);
    let best = null, d = reach;
    for (const m of building.members) {
      if (m.storey !== floor) continue;
      const [mx, mz] = spot(m);
      let k = Math.hypot(x - mx, z - mz);
      if (m.kind === 'core') k = Math.hypot(Math.max(0, Math.abs(x - mx) - sizeOf(m)[0] / 2), z - mz); // a long wall
      if (m.kind === 'wall' || m.kind === 'partition') {
        const [sx, , sz] = sizeOf(m);
        k = sx > sz
          ? Math.hypot(Math.max(0, Math.abs(x - mx) - sx / 2), z - mz)
          : Math.hypot(x - mx, Math.max(0, Math.abs(z - mz) - sz / 2));
      }
      if (k < d) { d = k; best = m.id; }
    }
    return best;
  }

  /**
   * @param s {floor, removed:Set, weakened:Set, wrapped:Set, charges: Map id -> {delay,type,n, no (its number, instead of the seconds)}, use (id->0..1) | null,
   *           selected, box, flash:Set, tight:string[], hint:string[]}
   */
  function draw(s) {
    storey(s.floor);
    fit();
    g.clearRect(0, 0, w, h);
    g.lineCap = 'round'; g.lineJoin = 'round';
    // paper grid, one square per two metres
    g.strokeStyle = 'rgba(190,220,255,0.11)'; g.lineWidth = 1;
    for (let x = Math.ceil(X0 / 2) * 2; x <= X1; x += 2) line(px(x), pz(Z0), px(x), pz(Z1));
    for (let z = Math.ceil(Z0 / 2) * 2; z <= Z1; z += 2) line(px(X0), pz(z), px(X1), pz(z));
    const small = Math.max(14, Math.round(scale * 0.75)), size = Math.max(24, Math.min(34, scale * 2.1)); // size: of a charge box
    g.fillStyle = '#dcecff'; g.font = lettering('label', small);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.setLineDash([4, 5]); g.strokeStyle = 'rgba(210,232,255,0.3)';
    xs.forEach((x, i) => { line(px(x), pz(back - 0.7), px(x), pz(fore + 0.6)); g.fillText(letters[i], px(x), Math.max(8, Math.min(pz(back - 1.2), pz(back) - size / 2.6 - 9))); });
    zs.forEach((z, j) => { line(px(left - 0.8), pz(z), px(right + 0.8), pz(z)); });
    g.setLineDash([]);
    g.fillText(`▼  ${front.toUpperCase()}  ▼`, px((left + right) / 2), pz(fore + (wall ? wall.z - fore + 1.9 : bal?.side === 'z+' ? bal.depth + 1.0 : 1.6)));
    g.strokeStyle = 'rgba(235,245,255,0.85)'; g.lineWidth = 2;
    const { x: gx, z: gz } = building.grid, parts = building.shape?.findLast((p) => p.from <= s.floor)?.parts; // legs: an outline for each
    for (const [a, b, c, d] of parts?.map((p) => [gx[p.x[0]], gz[p.z[0]], gx[p.x[1]], gz[p.z[1]]]) ?? [[left, back, right, fore]]) g.strokeRect(px(a - 0.4), pz(b - 0.4), (c - a + 0.8) * scale, (d - b + 0.8) * scale);

    if (wall) { const wide = wall.width * wall.strips.length; g.fillStyle = '#f1e4c8'; g.fillRect(px(-wide / 2), pz(wall.z - wall.thick / 2), wide * scale, wall.thick * scale); }

    // balconies and heavy floor bays (water tanks, laundry) for the current floor
    for (const b of building.bodies) {
      if (b.kind !== 'slab' || b.storey !== s.floor) continue;
      if (b.balcony && b.parts?.length > 1) {
        const bp = b.parts[1], bx = b.pos[0] + bp.pos[0], bz = b.pos[2] + bp.pos[2];
        g.fillStyle = 'rgba(180,215,245,0.16)';
        g.strokeStyle = 'rgba(205,230,255,0.55)';
        g.lineWidth = 1;
        g.fillRect(px(bx - bp.size[0] / 2), pz(bz - bp.size[2] / 2), bp.size[0] * scale, bp.size[2] * scale);
        g.strokeRect(px(bx - bp.size[0] / 2), pz(bz - bp.size[2] / 2), bp.size[0] * scale, bp.size[2] * scale);
      }
      if (b.heavy) {
        const [hx, , hz] = b.pos, [hsx, , hsz] = b.size;
        g.fillStyle = 'rgba(255,210,120,0.18)';
        g.strokeStyle = 'rgba(255,210,120,0.65)';
        g.lineWidth = 1;
        g.setLineDash([3, 3]);
        g.fillRect(px(hx - hsx / 2), pz(hz - hsz / 2), hsx * scale, hsz * scale);
        g.strokeRect(px(hx - hsx / 2), pz(hz - hsz / 2), hsx * scale, hsz * scale);
        g.setLineDash([]);
        g.fillStyle = 'rgba(255,224,150,0.85)';
        g.font = lettering('label', 14);
        g.fillText('heavy', px(hx), pz(hz));
        g.font = lettering('label', small);
      }
    }

    const wallThick = Math.max(6, 0.34 * scale);
    const hasCols = building.members.some((m) => m.kind === 'column');
    for (const m of building.members) {
      if (m.storey !== s.floor) continue;
      const gone = s.removed.has(m.id), weak = s.weakened.has(m.id), [mx, mz] = spot(m);
      const u = s.use ? s.use[m.id] : undefined;
      const tone = u !== undefined && u >= 0 ? BAND.find((b) => u * 100 <= b[0])[1] : null;
      let rect = null;
      if (m.kind === 'column') { const a = Math.max(9, 0.8 * scale); rect = [px(mx) - a / 2, pz(mz) - a / 2, a, a]; }
      if (m.kind === 'core') {
        const half = sizeOf(m)[0] / 2, open = stairAt(m)[1] > mz ? 1 : -1;
        rect = [px(mx - half), pz(mz) - Math.max(4, 0.25 * scale), 2 * half * scale, Math.max(8, 0.5 * scale)];
        const leg = open * 0.9;
        g.strokeStyle = tone ?? '#e8f1ff'; g.lineWidth = Math.max(3, 0.3 * scale);
        for (const x of [mx - half + 0.15, mx + half - 0.15]) line(px(x), pz(mz), px(x), pz(mz + leg));
      }
      if (m.kind === 'wall' || m.kind === 'partition') {
        const [sx, , sz] = sizeOf(m), alongX = sx > sz;
        // On wall-bearing buildings, cross walls and long dividing walls look the same until the load view shows it.
        const t = hasCols ? (m.kind === 'wall' ? 8 : 4) : wallThick;
        rect = alongX
          ? [px(mx - sx / 2), pz(mz) - t / 2, sx * scale, t]
          : [px(mx) - t / 2, pz(mz - sz / 2), t, sz * scale];
      }
      if (m.kind === 'stair') {
        const box = [px(mx - 2), pz(mz - 0.75), 4 * scale, 1.5 * scale];
        if (gone) { g.strokeStyle = '#ff9a3c'; g.setLineDash([3, 3]); g.strokeRect(...box); g.setLineDash([]); }
        else { g.strokeStyle = '#e8f1ff'; g.lineWidth = 1.5; g.strokeRect(...box); for (let x = mx - 1.5; x < mx + 2; x += 0.5) line(px(x), pz(mz - 0.75), px(x), pz(mz + 0.75)); }
        g.fillStyle = gone ? '#ff9a3c' : '#e8f1ff'; g.fillText(gone ? 'cut' : 'stairs', px(mx), pz(mz + 1.75));
      }
      if (rect) {
        g.lineWidth = 1.5;
        if (gone) { g.strokeStyle = '#ff9a3c'; g.setLineDash([3, 3]); g.strokeRect(...rect); g.setLineDash([]); }
        else {
          const faintPart = hasCols && m.kind === 'partition';
          g.fillStyle = tone ?? (faintPart ? 'rgba(232,241,255,0.45)' : '#e8f1ff');
          g.fillRect(...rect);
          if (weak) { g.strokeStyle = '#ff9a3c'; g.lineWidth = 3; g.strokeRect(rect[0] - 2, rect[1] - 2, rect[2] + 4, rect[3] + 4); }
        }
      }
      if (u > 0.7 && m.kind === 'column') { g.fillStyle = tone; g.fillText(`${Math.round(u * 100)}`, px(mx), pz(mz) + Math.max(14, scale * 1.2)); }
      if (s.wrapped.has(m.id)) { g.strokeStyle = '#d9c393'; g.lineWidth = 3; g.beginPath(); g.arc(px(mx), pz(mz), Math.max(10, 0.85 * scale), 0, 7); g.stroke(); }
      if (s.selected === m.id) { g.strokeStyle = '#4fe3ff'; g.lineWidth = 3; g.beginPath(); g.arc(px(mx), pz(mz), Math.max(13, 1.15 * scale), 0, 7); g.stroke(); }
      if (s.hint?.includes(m.id)) { g.strokeStyle = '#ffd23f'; g.lineWidth = 3; g.setLineDash([5, 4]); g.beginPath(); g.arc(px(mx), pz(mz), Math.max(13, 1.1 * scale) + Math.sin(performance.now() / 160) * 3, 0, 7); g.stroke(); g.setLineDash([]); }
    }

    // charges: painted boxes with their second
    g.font = lettering('button', Math.max(14, Math.round(size * 0.56)));
    for (const [id, c] of s.charges) {
      const m = building.members.find((o) => o.id === id);
      if (!m || m.storey !== s.floor) continue;
      const [mx, mz] = spot(m), cx = px(mx), cy = pz(mz), flash = s.flash?.has(id);
      // a core wall that wants two charges shows one box with a small 2
      const k = flash ? 1.35 : 1;
      g.fillStyle = flash ? '#fff3b0' : c.no === '?' ? '#7d8a99' : c.type === 'push' ? '#2f6fd6' : c.type === 'mega' ? '#8a22c9' : '#d8392b';
      g.strokeStyle = '#1b130f'; g.lineWidth = 1.5;
      g.beginPath(); g.roundRect(cx - (size * k) / 2, cy - (size * k) / 2.6, size * k, (size * k) / 1.3, 3); g.fill(); g.stroke();
      g.fillStyle = flash ? '#1b130f' : '#fff';
      g.fillText(c.no ?? c.delay.toFixed(1), cx, cy + 0.5);
      if (c.n > 1 && c.no === undefined) { g.fillStyle = '#ffd23f'; g.beginPath(); g.arc(cx + size / 2, cy - size / 3, size * 0.27, 0, 7); g.fill(); g.fillStyle = '#1b130f'; g.fillText(String(c.n), cx + size / 2, cy - size / 3 + 0.5); }
    }

    // the numbers of the rows last, on top: on a narrow plan the outer boxes reach them
    g.font = lettering('label', Math.max(14, Math.round(scale * 0.75))); g.lineWidth = 3; g.strokeStyle = '#173a5e'; g.fillStyle = '#dcecff';
    zs.forEach((z, j) => { const x = Math.max(6, Math.min(px(left - 1.2), px(left) - size / 2 - 7)); g.strokeText(numbers[j], x, pz(z)); g.fillText(numbers[j], x, pz(z)); });

    if (s.box) {
      const [[ax, az], [bx, bz]] = s.box;
      g.strokeStyle = '#ffd23f'; g.fillStyle = 'rgba(255,210,63,0.15)'; g.lineWidth = 2;
      g.fillRect(px(ax), pz(az), (bx - ax) * scale, (bz - az) * scale); g.strokeRect(px(ax), pz(az), (bx - ax) * scale, (bz - az) * scale);
    }
  }
  function line(a, b, c, d) { g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); }

  return { draw, toPlan, toPage, memberAt };
}
