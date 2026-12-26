// A row of houses on the paper and on the ground: which house is open, how hard each one works, and where each push goes.
import * as THREE from 'three';
import { BAND } from './bands.js';
import { delayOf } from '../game/wave.js';
import { activeNeighbours } from '../game/rules.js';

/** Where the charges send each house: the side that loses its supports first. → per house null, or { n, start, to: -1 left, 1 right, 0 straight down } */
export function pushes(building, plan) {
  return building.houses.map((h, k) => {
    const list = plan.charges.filter((c) => building.members[building.index.get(c.id)].house === k).map((c) => ({ x: building.members[building.index.get(c.id)].pos[0], t: delayOf(c, plan.floorExtra, k) }));
    if (!list.length) return null;
    const mid = (h.grid.x[0] + h.grid.x.at(-1)) / 2, start = Math.min(...list.map((c) => c.t)), mean = (l) => l.reduce((s, c) => s + c.x, 0) / l.length - mid;
    const lean = [mean(list.filter((c) => c.t < start + 0.1)), mean(list)].find((v) => Math.abs(v) > 0.9) ?? 0; // all at once: towards the rows that go
    return { n: list.length, rows: new Set(list.map((c) => c.x)).size, start, end: Math.max(...list.map((c) => c.t)), to: Math.sign(lean) };
  });
}

/** Has the player done what the tip says? Then it goes away. */
export function tipDone(building, { kind, meta = {} }, plan, protect) {
  const push = building.houses ? pushes(building, plan) : [], member = (id) => building.members[building.index.get(id)], of = (k) => plan.charges.filter((c) => member(c.id).house === k);
  switch (kind) {
    case 'windows_wrap': return protect.wrap;
    case 'windows_screen': return protect.screen;
    case 'windows_both': return protect.wrap && protect.screen;
    case 'wish_drop_screen': return !protect.screen;
    case 'wish_drop_water': return !protect.water;
    case 'street_weaken': return meta.ids.every((id) => plan.prep.some((p) => p.id === id));
    case 'street_spare': return !plan.prep.some((p) => meta.spare.includes(member(p.id).house));
    case 'street_idle': return meta.clear.every((k) => !push[k]);
    case 'street_hinge': return (push[meta.house]?.rows ?? 0) < 4;
    case 'street_push': case 'street_turn': case 'street_order': case 'street_low': {
      const p = push[meta.house];
      return !!p && p.to === (meta.to === 'left' ? -1 : 1) && (kind === 'street_order' || p.rows === 3) && (meta.clear ?? []).every((k) => k === meta.house || !push[k]) && (kind !== 'street_low' || of(meta.house).every((c) => member(c.id).storey === 0));
    }
  }
  return false;
}

/** The houses side by side as buttons. The colour fills a house as far as its ground floor works: a firm house is nearly empty. */
export function strip(building, { goal, house, use, plan }) {
  const push = pushes(building, plan), low = building.grid.levels.at(-1), next = activeNeighbours(building, goal)[0];
  const tab = (h, k) => {
    const ground = h.members.filter((m) => m.storey === 0 && m.strength), u = Math.round(ground.reduce((s, m) => s + Math.max(0, use[m.id] ?? 0), 0) / ground.length * 100);
    const weak = ground.filter((m) => plan.prep.some((p) => p.id === m.id)).length, p = push[k];
    return `<button data-act="house ${k}" class="${k === house ? 'now' : ''}" aria-label="${h.name}, works at ${u} %">
      <em>${p ? (p.to < 0 ? '◀' : p.to > 0 ? '▶' : '▼') : ''}</em><i style="height:${Math.round((h.grid.levels.at(-1) / low) * 44)}px;--u:${Math.min(100, u)}%;--c:${BAND.find(([t]) => u <= t)[1]}"><b>${u} %</b></i>
      <span>${h.name}</span><small>${p ? `${p.n}${p.end > p.start ? `, ${p.start.toFixed(1)} to ${p.end.toFixed(1)} s` : ` at ${p.start.toFixed(1)} s`}` : weak ? 'weakened' : '&nbsp;'}</small></button>`;
  };
  const bakery = `<div class="stays"><em></em><i></i><span>${next.name}</span><small>stays</small></div>`;
  return `<p>How hard each ground floor works:</p><div class="street">${next.x0 < 0 ? bakery : ''}${building.houses.map(tab).join('')}${next.x0 > 0 ? bakery : ''}</div>`;
}

/** Red arrows at every house that is charged: there it goes. */
export function createPushMarks(view, building) {
  const shape = new THREE.Shape([[-4, -0.55], [1.6, -0.55], [1.6, -1.5], [4.4, 0], [1.6, 1.5], [1.6, 0.55], [-4, 0.55]].map((p) => new THREE.Vector2(...p)));
  const geo = new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2), mat = new THREE.MeshBasicMaterial({ color: '#ff4a2e', transparent: true, opacity: 0.92, depthWrite: false, toneMapped: false, fog: false, side: THREE.DoubleSide });
  const marks = building.houses.map((h) => { const m = new THREE.Mesh(geo, mat); m.position.set((h.grid.x[0] + h.grid.x.at(-1)) / 2, 0.14, h.grid.z.at(-1) + 4); m.renderOrder = 6; m.visible = false; view.scene.add(m); return m; });
  /** high: over the roofs, for the view of the whole street */
  return (list, high) => marks.forEach((m, k) => {
    m.visible = !!list?.[k]?.to;
    m.rotation.set(high ? Math.PI / 2 : 0, list?.[k]?.to < 0 ? Math.PI : 0, 0);
    m.position.y = high ? building.houses[k].grid.levels.at(-1) + 7 : 0.14; m.position.z = high ? 0 : building.houses[k].grid.z.at(-1) + 4;
  });
}
