// Marks and load colours of the Drum: a quarter of the ramp is marked along its curve, a column is turned to the middle as it stands.
// All else is done by marks.js; this one takes its place where a building has a ring.
import * as THREE from 'three';
import { BANDS, createMarks, textSprite } from './marks.js';
import { sector } from './drum.js';

const TAU = Math.PI * 2;
/** the angles and the undersides at both ends of a quarter of the ramp */
export function quarterOf({ grid: { height: H }, spiral: { thick } }, b) {
  const from = b.quarter * TAU / 4, base = b.storey * H + b.quarter * H / 4, up = b.storey ? 0 : thick * (1 - b.quarter / 4);
  return { a0: from + 0.02, a1: from + TAU / 4 - 0.02, lo: [base + up - thick, base + H / 4 + (b.storey ? 0 : up) - thick] };
}
/** what a quarter fills: the slab and its two low walls, `grow` wider on each side */
function hull(building, b, grow) {
  const { r0, r1, thick } = building.spiral, { a0, a1, lo } = quarterOf(building, b), at = (y) => lo.map((v) => v + y);
  return sector(r0 - grow, r1 + grow, a0, a1, at(-grow), at(thick + 0.8 + grow), 14);
}

export function drumMarks(building, options) {
  const { scene, H, removed, onRemovedChange } = options, first = scene.children.length, inner = createMarks(options), [root, uses] = scene.children.slice(first);
  const own = new THREE.Group(), load = new THREE.Group(), caps = new THREE.Group(), marks = new Map();
  scene.add(own, load, caps);
  const ramp = (id) => { const m = H.members.get(id); return m?.kind === 'ramp' ? building.bodies[m.body] : null; };
  let use = null, cut = null, xray = false;
  const turned = (x, z) => -Math.atan2(z, x);
  const flat = (color, opacity, more) => new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity >= 1, toneMapped: false, ...more });
  const clear = (g) => { g.traverse((o) => { if (o.isSprite) o.material.map.dispose(); else o.geometry?.dispose(); o.material?.dispose(); }); g.clear(); };
  const lines = (g, geo, color, through) => { const l = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 40), new THREE.LineBasicMaterial({ color, depthTest: !through, transparent: true, toneMapped: false })); l.renderOrder = 15; g.add(l); };
  const draw = {
    hover(g, b) { const geo = hull(building, b, 0.05); g.add(new THREE.Mesh(geo, flat('#ffffff', 0.22))); lines(g, geo, '#ffffff', true); },
    chosen(g, b) { const geo = hull(building, b, 0.06); g.add(new THREE.Mesh(geo, flat('#29d3ff', 0.28))); lines(g, geo, '#29d3ff', true); lines(g, hull(building, b, 0.1), '#29d3ff', true); },
    removed(g, b) { lines(g, hull(building, b, 0), '#ff8c1a', false); },
    wrapped(g, b) { const { r0, r1 } = building.spiral, { a0, a1, lo } = quarterOf(building, b), w = (a1 - a0) / 6; g.add(new THREE.Mesh(sector(r0 - 0.06, r1 + 0.06, (a0 + a1) / 2 - w, (a0 + a1) / 2 + w, lo.map((v, k) => v + (lo[1 - k] - v) / 3 - 0.06), lo.map((v, k) => v + (lo[1 - k] - v) / 3 + 1.3), 5), new THREE.MeshStandardMaterial({ color: '#cdbd97', roughness: 0.95 }))); },
    charged(g, b, { delay = 0, type = 'cut' } = {}) {
      const color = type === 'push' ? '#2f6fd6' : '#d8392b', { r0, r1, thick } = building.spiral, { a0, a1, lo } = quarterOf(building, b), a = (a0 + a1) / 2, y = (lo[0] + lo[1]) / 2 + thick;
      for (const r of [r0 - 0.12, r1 + 0.12]) { const can = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.44, 14), new THREE.MeshStandardMaterial({ color, roughness: 0.4 })); can.position.set(Math.cos(a) * r, y + 0.4, Math.sin(a) * r); g.add(can); }
      const tag = textSprite(`${delay.toFixed(1)} s`, { bg: color, size: 0.55 }); tag.position.set(Math.cos(a) * r1, y + 1.5, Math.sin(a) * r1); g.add(tag);
    },
  };
  /** marks.js puts a box where a column stands: here it is turned as the column is */
  const straighten = () => { for (const o of uses.children) if (!o.isSprite) o.rotation.y = turned(o.position.x, o.position.z); };
  function drawUse() {
    clear(load);
    if (use) for (const [id, percent] of Object.entries(use)) {
      const b = ramp(id);
      if (!b || percent < 0 || removed.has(id) || (cut !== null && b.storey > cut)) continue;
      const band = BANDS.find((o) => percent <= o.upTo);
      load.add(new THREE.Mesh(hull(building, b, 0.02), flat(band.color, xray ? 0.9 : 0.55, { toneMapped: true })));
    }
    straighten();
  }
  function drawCaps() {
    clear(caps);
    if (cut === null) return;
    for (const b of building.bodies) if (b.kind === 'column' && b.storey === cut && !removed.has(b.member)) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(b.size[0], 0.012, b.size[2]), flat('#b4472f', 1, { toneMapped: true }));
      m.position.set(b.pos[0], H.levels[cut] + 1.556, b.pos[2]); m.rotation.y = turned(b.pos[0], b.pos[2]); caps.add(m);
    }
  }
  return {
    setCut(floor) { cut = floor; inner.setCut(floor); drawUse(); drawCaps(); for (const m of marks.values()) m.group.visible = cut === null || m.floor <= cut; },
    setXray(on) { xray = on; inner.setXray(on); drawUse(); },
    setUse(next) { use = next; inner.setUse(next && Object.fromEntries(Object.entries(next).filter(([id]) => !ramp(id)))); drawUse(); },
    mark(id, state, extra) {
      const b = ramp(id);
      if (!b) {
        inner.mark(id, state, extra);
        const p = H.members.has(id) && building.bodies[H.members.get(id).body].pos, g = root.children.at(-1);
        if (state && p && g && !g.userData.turned) { const a = turned(p[0], p[2]); g.userData.turned = true; g.rotation.y = a; g.position.set(p[0] - (p[0] * Math.cos(a) + p[2] * Math.sin(a)), 0, p[2] - (p[2] * Math.cos(a) - p[0] * Math.sin(a))); }
        straighten();
        return;
      }
      const old = marks.get(id), was = removed.has(id);
      if (old) { clear(old.group); own.remove(old.group); marks.delete(id); }
      if (state === 'removed') removed.add(id); else if (state !== 'hover' && state !== 'chosen') removed.delete(id);
      if (was !== removed.has(id)) { onRemovedChange(id); drawUse(); }
      if (!state || !draw[state]) return;
      const group = new THREE.Group();
      draw[state](group, b, extra);
      group.visible = cut === null || b.storey <= cut;
      own.add(group); marks.set(id, { group, floor: b.storey });
    },
    update(...a) { inner.update(...a); },
  };
}
