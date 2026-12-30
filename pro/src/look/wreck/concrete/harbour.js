// Harbour House on top of the concrete frame house (index.js, pieces.js, plan.js): a low concrete frame with red brick panels between the floors.
// The panels are cut into plates along the joints, per bay and floor; they tear out of the frame as soon as their bay starts to bend, most where it
// bends most, and burst where they land into lumps and single bricks. The window bands go with their bay. Pure rules and numbers, the frame does the rest.
import * as THREE from 'three';
import { bars, rock } from '../../pieces.js';

const BRICK = { step: 0.3, edge: new THREE.Color(1.0, 0.62, 0.5) };
const h = (n) => { const x = Math.sin(n * 12.9898 + 78.233) * 43758.5453; return x - Math.floor(x); };
export const tinted = (g, c) => { const n = g.attributes.position.count, col = g.attributes.color?.array ?? new Float32Array(n * 3).fill(1); for (let i = 0; i < n * 3; i++) col[i] *= c[i % 3]; g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g; };

/** p: a part of the house, o: its body, k: what cutHouse lends. true: it is cut here */
function rules(p, o, k) {
  const { c, s, thin, long } = k;
  if (o.kind === 'column' && p.k === 'box') { // slim columns: four bars at a break, and a thin skin of paint is no column of its own
    if (Math.min(s[0], s[2]) < 0.12) return true;
    if (s[1] < 0.5) { k.lengths(p, 1, [], 'column', 0, 0); return true; } // a painted ring: one piece, no bars
    k.lengths(p, 1, [k.r(-0.42, -0.62), k.r(0.12, -0.12), k.r(0.62, 0.42)], 'column', 0.5, k.few ? 2 : 4); return true;
  }
  if (!p.glass && !p.d && !(k.few && !p.roof) && o.kind === 'slab' && !['brick', 'frame', 'paint'].includes(p.m) && (p.k === 'cyl' || (p.k === 'box' && s[1] > 0.9 && s[1] > 2 * Math.min(s[0], s[2])))) { // pipes, bottles, lamps and tall things: they come to lie on their side
    const up = p.k === 'cyl' ? Math.abs(p.b[1] - p.a[1]) > 0.5 * Math.hypot(p.b[0] - p.a[0], p.b[1] - p.a[1], p.b[2] - p.a[2]) : true;
    k.loose(p.roof ? 'top' : 'thing', c, up ? { lie: s[0] < s[2] ? [1, 0, 0] : [0, 0, 1] } : {}); return true;
  }
  if (p.k !== 'box' || o.kind !== 'slab' || !k.edge) return false;
  if (p.m === 'brick' && p.skin) { // a panel of the front: plates of a metre or two, along the joints
    if (s[long] < 0.25) return true; // a sliver: it goes with the dust
    k.face(k.plates(p, thin, Math.max(1, Math.round(s[long] / 2.6)), s[1] > 2 ? 2 : 1, 'block', p.m, 0, BRICK)); return true;
  }
  if (p.m === 'frame' && p.skin && s[long] > 1.2) { const cuts = []; for (let x = -1 + k.r(1.1, 0.5); x < 0.75; x += k.r(1.1, 0.5)) cuts.push(x); k.face(k.lengths(p, long, cuts, 'band', 0.3, 1)); return true; } // lintels and sills of concrete
  if ((p.m === 'paint' || p.m === 'frame') && p.skin && Math.abs(c[0]) > k.W - 1.2 || (p.m === 'paint' || p.m === 'frame') && p.skin && Math.abs(c[2]) > k.D - 1.2) { k.face(k.loose('frame', c)); return true; } // window frames: with their bay
  return false;
}

/** once per run: when each floor plate starts to move. From then on its panels can go: they are shown as pieces, and swap0 keeps when it breaks */
function replan(plan, run, building) {
  const list = building.bodies; plan.swap0 = plan.swap.slice(); plan.move = new Float32Array(list.length).fill(Infinity);
  if (!plan.falls) return;
  plan.sag = { [plan.S - 1]: 1 }; // the roof sags in plates as soon as it moves
  const slabs = list.map((b, i) => i).filter((i) => list[i].kind === 'slab' && plan.hit[i] < Infinity && list[i].storey >= plan.base);
  for (let t = run.fireTick ?? 0; t < plan.lands; t += 2) {
    const p = run.pose(t);
    for (const i of slabs) if (plan.move[i] === Infinity && (list[i].pos[1] - p[i * 7 + 1] > 0.45 || Math.hypot(p[i * 7 + 3], p[i * 7 + 5]) > 0.03)) plan.move[i] = t;
  }
  for (const i of slabs) if (plan.move[i] < plan.swap[i] - 10) plan.swap[i] = Math.max(plan.move[i] + 4, Math.min(plan.swap[i], plan.move[i] + 6 + h(i) * 20));
}

/** a piece of the front: the tick it lets go. Brick plates tear out while their bay bends, more at the corners and where it sinks first */
function shed(id, o, b, shows, loose, plan, bend) {
  const m = plan.move?.[o.body] ?? Infinity; if (!(m < loose - 12) || o.type === 'pane') return loose;
  const g = o.group >= 0 ? o.group : id, c = o.gmid ?? o.mid, corner = Math.abs(c[0]) > 11 ? 0.2 : 0, brick = o.type === 'block';
  if (h(g + 0.5) > (brick ? 0.3 : 0.2) + corner) return loose;
  o.early = true; if (bend) bend.a *= 1.4;
  return Math.min(loose, Math.max(shows + 4, m + 10 + h(g + 0.7) * (loose - m - 10) * 0.75));
}

export const HARBOUR = {
  rules, replan, shed,
  red: 0.28, // its dust: light grey-beige with some brick red
  aim: 90, // its fall is short: a piece is aimed into the zone even when it comes loose late
  spill: 0.3, // a low house: its heap spreads a little, it does not throw slabs onto the street
  inside: true, // desks, boards and paper stay in their floor until it lands: no flakes in the air
  own: true, // a piece blown out of a column starts where its column is, not where the floor over it is
  low: 1, // the front and the roof edge are not thrown up: they tip and drop
  crack: true, // what comes down as one piece breaks apart where it lands
  push: 0.4, // a brick panel is heavy: it tips out and drops near its wall
  /** the loose stuff: where a floor is crushed concrete lumps, crumbs and steel; where a brick panel lands red lumps and single bricks */
  kinds: (lr) => [
    { geo: bars(lr, 6, 1.7, [1, 0.1, 0], 0.5, 0.8), n: 1, size: [0.7, 1.4], out: [1, 3.5], steel: 1 },
    { geo: rock(lr, 0.9), n: 13, size: [0.3, 1.3], out: [1, 8] },
    { geo: tinted(new THREE.TetrahedronGeometry(0.6, 0), [0.85, 0.85, 0.85]), n: 18, size: [0.12, 0.45], out: [2, 12] },
    { geo: tinted(rock(lr, 0.8), [1, 0.95, 0.9]), n: 6, size: [0.25, 0.8], out: [1, 5], m: 'brickHeap', on: ['block'] },
    { geo: tinted(new THREE.BoxGeometry(1, 0.3, 0.48).toNonIndexed(), [1, 1, 1]), n: 16, size: [0.2, 0.26], out: [1.5, 6], m: 'brick', on: ['block'] },
  ],
};

/** Pencil Office: cut by the rules of the frame alone; a part of its front lets go early too, and what lands breaks apart */
export const PENCIL = { replan, shed, crack: true };
