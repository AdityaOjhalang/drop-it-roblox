// A wall that must stay: on the desk every strip of it from the side, with its ties and its prop, and two bars that say how near it is to
// tipping. In the picture the same ties and props, as things one can click and that move, tear and break with the fall.
import * as THREE from 'three';
import { frontView } from '../sim/index.js';
import { BAND } from './bands.js';

const TONE = [[0.6, BAND[0][1]], [0.85, BAND[1][1]], [1, BAND[2][1]], [Infinity, BAND[3][1]]]; // 1 = it falls
const tone = (u) => TONE.find(([t]) => u <= t)[1], pct = (u) => Math.round(u * 100);
const worst = (list) => list.indexOf(Math.max(...list));

/** Two bars, 100 % = the wall falls. The strip that is worst off gives the number. */
export function tipBars(building, plan) {
  const view = frontView(building, plan), L = building.grid.letters;
  const bar = (name, list) => { const i = worst(list), u = list[i]; return `<div class="tipbar"><span>${name}</span><i aria-hidden="true"><em style="width:${Math.min(100, u * 66.7).toFixed(1)}%;background:${tone(u)}"></em></i><b class="${u > 1 ? 'over' : ''}">${pct(u)} %</b><small>strip ${L[i]}</small></div>`; };
  return `<div class="tipbars"><p><b>How near is the front to falling?</b></p>${bar('Now', view.stand)}${bar('House gone', view.pull)}<div class="tipmark"><span>100 %: it falls</span></div></div>`;
}
/** What the bars mean for this plan, in one sentence */
export function tipWords(building, plan) {
  const { stand, pull, alone } = frontView(building, plan), L = building.grid.letters, i = worst(stand), k = worst(pull);
  if (stand[i] > 1) return `<b>Strip ${L[i]} falls into the street before you fire.</b> Its ties are cut, so it needs a prop.`;
  if (pull[k] > 1) return pull[k] > alone[k] ? `The front stands now. But when the house goes, <b>the ties pull strip ${L[k]} down</b>.` : `The front stands now. But when the house is gone, <b>nothing holds strip ${L[k]}</b>. It needs a prop.`;
  return 'The front stands now, and when the house is gone. Only rubble can still push it.';
}

/** The strips from the side: the house with the ties on the left, the street with the prop on the right. Every tie and prop is a button. */
export function strips(building, plan) {
  const { front, fittings, grid } = building, view = frontView(building, plan), done = new Set(plan.prep.map((p) => p.id)), all = [...fittings.values()], floors = [...Array(front.storeys).keys()].reverse();
  const button = (f, inside) => `<button data-act="fit ${f.id}" class="${f.kind} ${done.has(f.id) ? 'done' : ''}" aria-pressed="${done.has(f.id)}" aria-label="${f.kind === 'tie' ? `${f.name}: ${done.has(f.id) ? 'cut' : 'cut it'}` : `${f.name}: ${done.has(f.id) ? 'take it away' : 'set it'}`}">${inside}</button>`;
  const rows = floors.map((s) => { const cut = all.filter((f) => f.kind === 'tie' && f.storey === s).every((f) => done.has(f.id)); return `<button data-act="fitrow ${s}" class="btn steel ${cut ? 'on' : ''}" aria-label="${cut ? 'Put back' : 'Cut'} the whole row of ties, ${grid.names[s]}">${cut ? 'Undo' : 'Cut'}</button>`; }).join('');
  const strip = (l, i) => {
    const of = all.filter((f) => f.strip === i), prop = of.find((f) => f.kind === 'prop'), u = Math.max(view.stand[i], view.pull[i]);
    return `<div class="strip ${front.strips[i].extra > 100 ? 'heavy' : ''}" style="--c:${tone(u)}"><b>${l}</b><div>${floors.map((s) => button(of.find((f) => f.kind === 'tie' && f.storey === s), '<i></i>')).join('')}</div><u></u><div>${button(prop, '<i></i><span>prop</span>')}</div></div>`;
  };
  return `<div class="strips"><div class="rowcuts"><b>Row</b>${rows}</div>${grid.letters.map(strip).join('')}<p>Left of each wall: the house and its ties. Right: the street.</p></div>`;
}

/** Ties and props in the picture. */
export function createFittings(view, building) {
  const { front: f, fittings } = building, first = building.inner.bodies.length, K = f.storeys, group = new THREE.Group(), unit = new THREE.BoxGeometry(1, 1, 1);
  const lit = (color) => new THREE.MeshBasicMaterial({ color, depthTest: false, transparent: true, toneMapped: false, fog: false });
  const steel = new THREE.MeshStandardMaterial({ color: '#c8641e', roughness: 0.6, metalness: 0.2 }), stone = new THREE.MeshStandardMaterial({ color: '#a9a59c', roughness: 0.95 });
  const whole = lit('#ffb02e'), cut = lit('#8b949b'), ghost = lit('#ffffff'); ghost.opacity = 0.28;
  const bar = (thick, mat) => { const m = new THREE.Mesh(unit, mat); m.scale.set(thick, thick, 1); m.castShadow = m.receiveShadow = true; group.add(m); return m; };
  const a = new THREE.Vector3(), b = new THREE.Vector3(), q = new THREE.Quaternion(), z = new THREE.Vector3(0, 0, 1);
  const span = (m, from, to) => { b.subVectors(to, from); const long = b.length(); m.position.addVectors(from, to).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(z, b.divideScalar(long)); m.scale.z = long; };
  const from = new THREE.Vector3(), to = new THREE.Vector3(), back = f.z - f.thick / 2, face = f.z + f.thick / 2;
  /** a point of a body, given by its place in the standing building */
  const carry = (out, pose, body, x, y, zz) => {
    const p = building.bodies[body].pos, o = body * 7;
    out.set(x - p[0], y - p[1], zz - p[2]);
    return pose ? out.applyQuaternion(q.set(pose[o + 3], pose[o + 4], pose[o + 5], pose[o + 6])).add(a.set(pose[o], pose[o + 1], pose[o + 2])) : out.set(x, y, zz);
  };
  const list = [...fittings.values()].map((o) => {
    const line = o.kind === 'tie' ? [[o.pos[0], o.pos[1], back - 3], [o.pos[0], o.pos[1], back]] : [[o.pos[0], 0.35, face + f.prop.at * 0.75], [o.pos[0], f.prop.at, face]]; // where one presses
    const parts = o.kind === 'tie' ? [bar(0.26, whole), bar(0.26, cut)] : [bar(0.34, steel), bar(0.34, steel), bar(0.2, steel), bar(0.2, steel), bar(1, stone)];
    return { ...o, line, parts };
  });
  view.scene.add(group);

  /**
   * floor: the open one, nothing above it is drawn. prep: what the plan does. open: the step where they are cut and set, seen through the walls. fall: null or { run, tick }: as that run had them
   */
  function update(prep, open, fall, floor) {
    const done = new Set(prep.map((p) => p.id)), pose = fall?.run.pose(Math.floor(Math.min(fall.tick, fall.run.ticks))) ?? null, tick = fall?.tick ?? 0;
    for (const o of list) {
      const [x, y] = o.pos, has = !fall ? done.has(o.id) : o.kind === 'tie' ? !fall.run.front.ties.some((t) => t.id === o.id) : fall.run.front.props.some((p) => p.i === o.strip);
      if (o.kind === 'tie') {
        const live = fall?.run.front.ties.find((t) => t.id === o.id), torn = live?.torn && tick >= live.torn;
        o.parts[0].visible = !has && !torn && o.storey < floor; o.parts[1].visible = has && open;
        o.parts[0].material = open ? whole : steel;
        // from the floor behind the wall to the wall
        const slab = live?.body;
        span(o.parts[0], carry(from, slab === undefined ? null : pose, slab ?? 0, x, y, back - (open ? 3 : 0.8)), carry(to, pose, first + o.strip * K + o.storey, x, y, back));
        if (o.parts[1].visible) span(o.parts[1], from.set(x, y, back - 3), to.set(x, y, back - 1.9));
        continue;
      }
      const live = fall?.run.front.props.find((p) => p.i === o.strip), gone = live?.broken && tick > live.broken ? Math.min(1, ((tick - live.broken) / 50) ** 2) : 0, high = f.prop.at, foot = face + high * 0.75;
      for (const m of o.parts) { m.visible = has || open; m.material = has ? (m === o.parts[4] ? stone : steel) : ghost; }
      if (!o.parts[0].visible) continue;
      const k = Math.floor((high - 0.01) / f.height), ends = [];
      for (const [n, side] of [[0, -1], [1, 1]]) {
        carry(to, gone ? null : pose, first + o.strip * K + k, x + side * 1.1, high, face);
        if (gone) to.set(x + side * 1.1, high * (1 - gone) + 0.2, face + gone * (high * 0.75 + 9)); // broken: it falls into the street round its foot
        span(o.parts[n], from.set(x + side * 1.1, 0.35, foot), to);
        ends.push([from.clone(), to.clone()]);
      }
      [0.35, 0.72].forEach((s, n) => span(o.parts[2 + n], from.lerpVectors(...ends[0], s), to.lerpVectors(...ends[1], s)));
      o.parts[4].scale.set(3.2, 0.7, 1.3); o.parts[4].position.set(x, 0.35, foot + 0.2);
    }
  }
  /** the tie or prop that is nearest to a point of the page, null: none is near. toScreen: a place in the world -> the page */
  function pick(x, y, toScreen) {
    let best = null, near = 26;
    for (const o of list) {
      const [p, t] = o.line.map(toScreen);
      if (!p || !t) continue;
      const dx = t[0] - p[0], dy = t[1] - p[1], k = Math.max(0, Math.min(1, ((x - p[0]) * dx + (y - p[1]) * dy) / (dx * dx + dy * dy || 1))), d = Math.hypot(x - p[0] - dx * k, y - p[1] - dy * k);
      if (d < near) { near = d; best = o.id; }
    }
    return best;
  }
  return { update, pick };
}
