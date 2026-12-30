// The odd buildings (mushroom, robot, arch, ...) on top of the concrete frame house (index.js, pieces.js, plan.js): every building whose storeys differ
// in width. Their coloured bands crack into short plates with grey broken edges and let go while their bay bends, the glass goes in a wave from the
// break upwards, the roofs sag in plates, and bits of the bands jump out where one lands. Rules and numbers only, the frame does the rest.
import * as THREE from 'three';
import { bars, rock } from '../../pieces.js';
import { HARBOUR, tinted } from './harbour.js';

const EDGE = { edge: new THREE.Color(0.96, 0.94, 0.9) };

/** p: a part of the house, o: its body, k: what cutHouse lends. true: it is cut here */
function rules(p, o, k) {
  const { c, s, thin, long } = k;
  if (p.k !== 'box') return false;
  if (o.kind === 'column') { k.lengths(p, 1, [k.r(-0.25, -0.6), k.r(0.6, 0.25)], 'column', 1.1, k.few ? 2 : 5); return true; } // three lengths, broken slantwise: no cubes
  if (o.kind !== 'slab') return false;
  if (p.m === 'panel' && k.edge && thin !== 1 && s[long] > 1) { k.face(k.plates(p, thin, k.few ? 2 : Math.max(2, Math.round(s[long] / 1.5)), 1, 'block', p.m, 0.5, EDGE)); return true; } // the bands and the edge of a roof
  if (p.roof && k.edge && p.m === 'alu' && s[long] > 1) { k.face(k.lengths(p, long, [k.r(0.4, -0.4)], 'band', 0.3, 0)); return true; } // the cap on it goes with it
  if (p.m === 'officeFloor') { k.plates({ ...p, t: 0xb9b4aa }, 1, 2, 2, 'cover', p.m, 0); return true; } // white as it was it shone out of the heap
  if (p.m === 'paintflat' && p.face) { k.loose('thing', c, { lie: [0, 1, 2].map((n) => +(n === thin)) }); return true; } // a mouth, an eye: it goes with its floor and lies on its back
  return false;
}

/** once per run, after the one of Harbour House: which floors sag, and when the glass of a bay goes */
function replan(plan, run, building) {
  HARBOUR.replan(plan, run, building);
  if (!plan.falls) return;
  const list = building.bodies;
  plan.sag = {}; plan.burst = new Float32Array(list.length).fill(Infinity);
  list.forEach((b, i) => {
    if (b.kind !== 'slab') return;
    if (b.storey > plan.base && (b.open || b.storey % 3 === 0)) plan.sag[b.storey] = 1;
    plan.burst[i] = Math.min(plan.hit[i] - 10, plan.move[i] + Math.max(0, b.storey - plan.base) * 6 + Math.abs(b.pos[0]) * 0.8); // floor after floor, from the middle to the ends
  });
}

/** a piece of the front: when it lets go. Under a roof it stays on until the roof breaks: alone in the sky it seemed to hover */
const shed = (id, o, b, shows, loose, ...more) => b.open ? loose : HARBOUR.shed(id, o, b, shows, loose, ...more);

/** H: the house (harbour.js), it knows its colours */
export const odd = (H) => {
  const tints = [...new Set(H.paints ?? [0xffffff])], paint = new THREE.Color();
  return {
    ...HARBOUR, rules, replan, shed, red: 0,
    coat: 0.32, // they keep their colours: only a thin coat of dust
    spill: 0.45, push: 0.7,
    kinds: (lr) => [
      { geo: bars(lr, 6, 1.7, [1, 0.1, 0], 0.5, 0.8), n: 1.6, size: [0.7, 1.5], out: [1, 4], steel: 1 },
      { geo: rock(lr, 0.9), n: 13, size: [0.3, 1.4], out: [1, 9] },
      { geo: tinted(new THREE.TetrahedronGeometry(0.6, 0), [0.85, 0.85, 0.85]), n: 22, size: [0.12, 0.45], out: [2, 13] },
      ...tints.map((t) => ({ geo: tinted(rock(lr, 0.9, 0.35), paint.set(t).toArray()), n: 7 / tints.length, size: [0.2, 0.8], out: [1.5, 7], m: 'panel', on: ['block'] })), // bits of the bands, where one lands
    ],
  };
};
