// Marks and load colours on members, and the cut faces. Only plain materials, so that all of it also works in Roblox.
import * as THREE from 'three';
import { lettering } from '../ui/type.js';
import { canvasTexture } from './materials.js';

export const BANDS = [
  // upTo (percent), colour, pattern: the pattern gets denser and the colour brighter with the load
  { upTo: 43, color: '#1f8f8a', pattern: 0 },
  { upTo: 50, color: '#f2cf3a', pattern: 1 },
  { upTo: 80, color: '#f5832a', pattern: 2 },
  { upTo: Infinity, color: '#ef2b2d', pattern: 3 },
];

function bandTexture({ color, pattern }) {
  return canvasTexture(64, 64, (g) => {
    g.fillStyle = color;
    g.fillRect(0, 0, 64, 64);
    g.strokeStyle = 'rgba(20,14,8,0.75)';
    const line = (a, b, c, d, w) => { g.lineWidth = w; g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); };
    if (pattern === 1) line(0, 32, 64, 32, 8);
    if (pattern >= 2) for (let k = -64; k <= 64; k += 32) line(k, 64, k + 64, 0, 8);
    if (pattern === 3) for (let k = -64; k <= 64; k += 32) line(k, 0, k + 64, 64, 8);
  });
}

export function textSprite(text, { bg = '#14181b', fg = '#ffffff', size = 0.6 } = {}) {
  const map = canvasTexture(256, 128, (g) => {
    g.fillStyle = bg;
    g.beginPath(); g.roundRect(8, 16, 240, 96, 22); g.fill();
    g.lineWidth = 6; g.strokeStyle = fg; g.stroke();
    g.fillStyle = fg; g.font = lettering('main', 68); g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, 128, 68, 220);
  }, { repeat: false });
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false, transparent: true, toneMapped: false }));
  sprite.scale.set(size * 2, size, 1);
  sprite.renderOrder = 20;
  return sprite;
}

/** the boxes of a member, from the load model's body */
export function boxesOf(H, id) {
  const m = H.members.get(id);
  if (!m) return [];
  const body = H.bodies[m.body];
  if (m.kind === 'stair') {
    const cx = (H.core.x[0] + H.core.x[1]) / 2, cz = (H.core.z[0] + H.core.z[1]) / 2;
    const y0 = H.levels[m.floor], h = H.levels[m.floor + 1] - y0;
    return [{ c: [cx - 0.4, y0 + h / 2, cz - 0.3], s: [Math.min(2.8, H.core.x[1] - H.core.x[0] - 0.8), h, Math.min(3.4, H.core.z[1] - H.core.z[0] - 0.6)] }];
  }
  if (m.kind === 'wall') {
    const alongZ = body.size[2] > body.size[0];
    const ox = alongZ && Math.abs(body.pos[0] - H.xs[0]) < 0.25 ? -0.07 : alongZ && Math.abs(body.pos[0] - H.xs.at(-1)) < 0.25 ? 0.07 : 0;
    return [{ c: [body.pos[0] + ox, body.pos[1], body.pos[2]], s: [alongZ ? Math.max(0.42, body.size[0] + 0.06) : body.size[0], body.size[1], alongZ ? body.size[2] : Math.max(0.42, body.size[2] + 0.06)] }];
  }
  return body.parts.map((p) => ({ c: [body.pos[0] + p.pos[0], body.pos[1] + p.pos[1], body.pos[2] + p.pos[2]], s: p.size }));
}

export function createMarks({ scene, H, removed, onRemovedChange }) {
  const root = new THREE.Group(), useRoot = new THREE.Group(), caps = new THREE.Group();
  scene.add(root, useRoot, caps);
  const marks = new Map();
  const unit = new THREE.BoxGeometry(1, 1, 1), edges = new THREE.EdgesGeometry(unit);
  const bands = BANDS.map((b) => ({ ...b, map: bandTexture(b) }));
  let xray = false, cut = null, use = null, clock = 0;
  /** the cloth of a part being wrapped: the roll runs round it, then the straps close */
  function wrap(g) {
    const { from, sides, straps, roll } = g.userData.roll, k = ((clock - from) / 0.42) * sides.length;
    sides.forEach(({ m, x, z, ux, uz, len }, i) => {
      const t = Math.max(0, Math.min(1, k - i));
      m.visible = t > 0;
      if (ux) m.scale.x = len * t || 0.001; else m.scale.z = len * t || 0.001;
      m.position.x = x + (ux * len * t) / 2; m.position.z = z + (uz * len * t) / 2;
      if (k >= i && k < i + 1) { roll.position.x = x + ux * len * t; roll.position.z = z + uz * len * t; roll.scale.x = roll.scale.z = 1.15 - (0.75 * k) / sides.length; }
    });
    roll.visible = k >= 0 && k < sides.length;
    straps.forEach((s, i) => { s.visible = k > sides.length + i * 0.5; });
    if (k > sides.length + 2) g.userData.roll = null;
  }

  const boxes = (id) => boxesOf(H, id);
  const shell = (b, grow, mat, into) => {
    const mesh = new THREE.Mesh(unit, mat);
    mesh.position.set(...b.c);
    mesh.scale.set(b.s[0] + grow, b.s[1] + grow * 0.2, b.s[2] + grow);
    into.add(mesh);
    return mesh;
  };
  const outline = (b, grow, color, into, through = true) => {
    const line = new THREE.LineSegments(edges, new THREE.LineBasicMaterial({ color, depthTest: !through, transparent: true, toneMapped: false }));
    line.position.set(...b.c);
    line.scale.set(b.s[0] + grow, b.s[1], b.s[2] + grow);
    line.renderOrder = 15;
    into.add(line);
  };
  const flat = (color, opacity = 1, more) => new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity >= 1, ...more });
  const std = (color, rough = 0.6, more) => new THREE.MeshStandardMaterial({ color, roughness: rough, ...more });
  const drop = (group) => group.traverse((o) => { if (o.material) { if (o.isSprite) o.material.map.dispose(); o.material.dispose(); } if (o.geometry && o.geometry !== unit && o.geometry !== edges && !o.isSprite) o.geometry.dispose(); });

  const draw = {
    hover(g, list) { for (const b of list) { shell(b, 0.1, flat('#ffffff', 0.22), g); outline(b, 0.1, '#ffffff', g); } },
    chosen(g, list) { for (const b of list) { shell(b, 0.12, flat('#29d3ff', 0.25), g); outline(b, 0.14, '#29d3ff', g); outline(b, 0.2, '#29d3ff', g); } },
    charged(g, list, { delay = 0, type = 'cut' } = {}) {
      const b = list[0], y = b.c[1] - b.s[1] / 2 + (type === 'push' ? 2.1 : 1.0);
      const color = type === 'push' ? '#2f6fd6' : '#d8392b';
      // toy charges: a fat canister with a strap on the two faces one sees
      for (const [dx, dz] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
        const can = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.44, 14), std(color, 0.4));
        can.position.set(b.c[0] + dx * (b.s[0] / 2 + 0.11), y, b.c[2] + dz * (b.s[2] / 2 + 0.11));
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.08, 10), std('#e8b53a', 0.35, { metalness: 0.6 }));
        cap.position.copy(can.position).y += 0.26;
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), flat('#ffdd66', 1, { toneMapped: false }));
        lamp.position.copy(can.position).y += 0.33;
        lamp.userData.blink = delay;
        g.add(can, cap, lamp);
      }
      shell({ c: [b.c[0], y, b.c[2]], s: [b.s[0], 0.08, b.s[2]] }, 0.06, std('#1c1c1c', 0.7), g);
      const tag = textSprite(`${delay.toFixed(1)} s`, { bg: color, size: 0.55 });
      tag.position.set(b.c[0], y + 1.0, b.c[2]);
      g.add(tag);
    },
    /** fresh: seconds to wait; the cut is made now and still glows */
    weakened(g, list, { fresh } = {}) {
      if (fresh !== undefined) g.userData.hot = clock + fresh;
      for (const b of list) {
        const y = b.c[1] - b.s[1] / 2 + 1.0;
        // a broken-out groove all round, bars showing
        shell({ c: [b.c[0], y, b.c[2]], s: [b.s[0], 0.34, b.s[2]] }, 0.09, std('#2b2521', 0.95), g);
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * Math.PI * 2, rod = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.4, 6), std('#a5552f', 0.5, { metalness: 0.5 }));
          rod.position.set(b.c[0] + Math.sign(Math.round(Math.cos(a) * 2)) * (b.s[0] / 2 + 0.05) * (Math.abs(Math.cos(a)) > 0.3 ? 1 : 0), y, b.c[2] + Math.sign(Math.round(Math.sin(a) * 2)) * (b.s[2] / 2 + 0.05) * (Math.abs(Math.sin(a)) > 0.3 ? 1 : 0));
          g.add(rod);
        }
        for (const dy of [-0.21, 0.21]) shell({ c: [b.c[0], y + dy, b.c[2]], s: [b.s[0], 0.07, b.s[2]] }, 0.11, flat('#ff8c1a'), g).userData.edge = true;
      }
    },
    /** cloth on four sides, held by three straps. fresh: seconds to wait, then the roll goes round the part */
    wrapped(g, list, { fresh } = {}) {
      const cloth = std('#cdbd97', 0.95, { side: THREE.DoubleSide }), strap = std('#33302b', 0.6), sides = [], straps = [];
      for (const b of list) {
        const y = b.c[1] - b.s[1] / 2 + 1.15, w = b.s[0] / 2 + 0.17, d = b.s[2] / 2 + 0.17;
        // front, right, back, left: from where, which way, how long
        [[-w, d, 1, 0, 2 * w], [w, d, 0, -1, 2 * d], [w, -d, -1, 0, 2 * w], [-w, -d, 0, 1, 2 * d]].forEach(([x, z, ux, uz, len]) => {
          const m = new THREE.Mesh(unit, cloth);
          m.position.set(b.c[0] + x + (ux * len) / 2, y, b.c[2] + z + (uz * len) / 2);
          m.scale.set(ux ? len : 0.05, 1.5, uz ? len : 0.05);
          g.add(m);
          sides.push({ m, x: b.c[0] + x, z: b.c[2] + z, ux, uz, len });
        });
        for (const dy of [-0.55, 0, 0.55]) straps.push(shell({ c: [b.c[0], y + dy, b.c[2]], s: [b.s[0], 0.07, b.s[2]] }, 0.41, strap, g));
      }
      if (fresh === undefined) return;
      const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 1.52, 14), cloth);
      roll.position.y = sides[0].m.position.y;
      g.add(roll);
      g.userData.roll = { from: clock + fresh, sides, straps, roll };
    },
    removed(g, list) { for (const b of list) outline(b, 0, '#ff8c1a', g, false); },
  };

  function refreshUse() {
    useRoot.traverse((o) => { if (o.isSprite) { o.material.map.dispose(); o.material.dispose(); } else if (o.material) o.material.dispose(); });
    useRoot.clear();
    if (!use) return;
    for (const [id, percent] of Object.entries(use)) {
      const m = H.members.get(id);
      if (!m || m.kind === 'stair' || m.kind === 'partition' || percent < 0 || removed.has(id) || (cut !== null && m.floor > cut)) continue;
      const band = bands.find((b) => percent <= b.upTo);
      // lightly loaded storeys (e.g. close under a stiff belt) stay visibly pale in the load view
      const calmRich = band.pattern === 0 ? Math.min(1, Math.max(0, (percent - 11.5) / 10.5)) : 1;
      const calmCol = band.pattern === 0 ? new THREE.Color('#cadcdf').lerp(new THREE.Color('#166a65'), calmRich) : null;
      for (const b of boxes(id)) {
        const tall = cut === m.floor ? 1.55 : b.s[1];
        let mat;
        if (band.pattern === 0) {
          const alpha = xray ? 0.36 + 0.64 * calmRich : 0.32 + 0.50 * calmRich;
          mat = new THREE.MeshBasicMaterial({ color: calmCol, transparent: alpha < 0.99, opacity: alpha, depthWrite: alpha >= 0.99 });
        } else {
          const map = band.map.clone();
          map.repeat.set(1, Math.max(1, Math.round(tall / 0.5)));
          mat = new THREE.MeshBasicMaterial({ map, color: new THREE.Color().setScalar(0.9), transparent: !xray, opacity: xray ? 1 : 0.82 });
        }
        shell({ c: [b.c[0], b.c[1] - b.s[1] / 2 + tall / 2, b.c[2]], s: [b.s[0], tall, b.s[2]] }, 0.06, mat, useRoot);
      }
      // numbers only on the floor one is looking at, so they stay readable
      if (m.floor === (cut ?? 0)) {
        const p = H.bodies[m.body].pos;
        const tag = textSprite(`${Math.round(percent)}`, { bg: '#10171b', fg: band.pattern === 0 && calmRich < 0.35 ? '#b4d2d4' : band.color, size: 0.5 });
        tag.position.set(p[0], H.levels[m.floor] + (cut === m.floor ? 2.0 : 1.5), p[2]);
        useRoot.add(tag);
      }
    }
  }

  // clean cut faces: everything load bearing is painted where the plane goes through it
  const capMat = { column: flat('#b4472f'), core: flat('#b4472f'), wall: flat('#4a4440'), partition: flat('#6a625a') };
  function buildCaps() {
    caps.clear();
    if (cut === null) return;
    const y = H.levels[cut] + 1.55;
    for (const p of H.parts) {
      if (p.f !== cut || p.k !== 'box' || p.rx || p.rz || p.ry || removed.has(p.id)) continue;
      const lo = p.c[1] - p.s[1] / 2, hi = lo + p.s[1];
      if (lo >= y || hi <= y || Math.min(p.s[0], p.s[2]) < 0.03) continue;
      const mat = p.st === 'column' || p.st === 'core' ? capMat.column : p.m === 'brick' || p.m === 'oldBrick' ? capMat.wall : p.m === 'partition' ? capMat.partition : null;
      if (mat) shell({ c: [p.c[0], y + 0.006, p.c[2]], s: [p.s[0], 0.012, p.s[2]] }, 0, mat, caps);
    }
  }

  return {
    setCut(floor) {
      cut = floor;
      buildCaps();
      refreshUse();
      for (const m of marks.values()) m.group.visible = cut === null || m.floor <= cut;
    },
    setXray(on) { xray = on; refreshUse(); },
    setUse(next) { use = next; refreshUse(); },
    mark(id, state, extra) {
      const old = marks.get(id);
      if (old) { root.remove(old.group); drop(old.group); marks.delete(id); }
      const was = removed.has(id);
      if (state === 'removed') removed.add(id);
      else if (state !== 'hover' && state !== 'chosen') removed.delete(id);
      if (was !== removed.has(id)) { onRemovedChange(id); buildCaps(); refreshUse(); }
      const list = boxes(id);
      if (!state || !list.length) return;
      const group = new THREE.Group(), floor = H.members.get(id).floor;
      draw[state]?.(group, list, extra);
      group.visible = cut === null || floor <= cut;
      root.add(group);
      marks.set(id, { group, floor });
    },
    update(time) {
      clock = time;
      for (const { group } of marks.values()) {
        if (group.userData.roll) wrap(group);
        const hot = group.userData.hot === undefined ? 0 : Math.max(0, 1 - (clock - group.userData.hot) / 1.1);
        group.traverse((o) => {
          if (o.userData.blink !== undefined) o.visible = (clock * 1.4 - o.userData.blink) % 1 < 0.6;
          if (o.userData.edge && group.userData.hot !== undefined) o.material.color.set('#ff8c1a').multiplyScalar(1 + 5 * hot * hot);
        });
        if (!hot) delete group.userData.hot;
      }
    },
  };
}
