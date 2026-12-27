// How the Brick House is cut, asked before the rules of the concrete house (wreck/concrete/pieces.js): the front of brick blocks in plates per floor
// and side, the gables in bands, inner walls in pieces along stepped joints, timber floors into boards with splinters, beams into lengths. No steel.
import * as THREE from 'three';

const DUSTY = 0x8c7062, FRONT = 0xc49a8e, JOINT = 0.3, BRICK = { step: JOINT, edge: new THREE.Color(1.02, 0.6, 0.46) }, GREY = { edge: new THREE.Color(0.95, 0.93, 0.9) };

/** p: a part of the house, o: its body, h: what cutHouse lends. true: it is cut here */
export function brickRules(p, o, h) {
  const { c, s, thin, long } = h, wood = { edge: new THREE.Color(1.15, 0.9, 0.6), rod: (id, at, dir, len) => h.rod(id, at, dir, len * 0.55, 'wood', 0.035) };
  if (p.m === 'wallpaper') return true; // the paper on the walls goes with the walls
  if (p.k !== 'box') return false;
  if (p.m === 'brick' && p.skin && o.kind === 'slab' && h.edge) { // the front: piers, lintels and sills, each on its own, so that no piece keeps the outline of a window
    const u = h.edge[0] ? c[2] : c[0]; h.face(h.plates({ ...p, t: FRONT }, thin, s[long] > 1 ? 2 : 1, 1, 'block', p.m, 0, BRICK), h.edge, `${Math.round(c[1] * 1.2)} ${Math.floor(u / 1.3)}`); return true;
  } // the front: blocks between the windows
  if (p.m === 'brick' && p.skin && o.kind === 'wall') { // the gables: bands of blocks that come off together
    const side = Math.abs(c[0]) > h.W - 0.4 ? [Math.sign(c[0]), 0] : Math.abs(c[2]) > h.D - 0.4 ? [0, Math.sign(c[2])] : null;
    h.face(h.plates({ ...p, t: FRONT }, thin, s[long] > 0.6 ? 2 : 1, 1, 'block', p.m, 0, BRICK), side, `${Math.floor((c[1] - h.levels[o.storey]) / 0.9)} ${Math.floor((side?.[0] ? c[2] : c[0]) / 1.6)}`); return true;
  }
  if (p.m === 'brick' && (o.kind === 'wall' || o.kind === 'partition') && s[1] > 2) { h.plates(p, thin, 3, 2, 'wall', p.m, 0, BRICK); return true; } // inner walls, thick
  if ((p.m === 'steel' || p.m === 'enamel') && Math.min(...s) < 0.1) return true; // thin railings and window frames: in the dust they are not seen, in the pile they stood like white sticks
  if (p.m === 'frame' && p.skin && s[long] > 0.6) { h.lengths({ ...p, t: 0xd2bfb0 }, long, [], 'beam', 0, 0); return true; } // sills and balcony edges: a little dusty, near their old colour, or the front turns dark at once
  if (p.st === 'core') { h.plates({ ...p, t: DUSTY }, thin, s[2 - thin] > 3 ? 2 : 1, 2, 'core', p.m, 0, GREY); return true; }
  if (p.st === 'slab' && p.m === 'ceiling') { h.plates({ ...p, t: 0xd8c4b0 }, 1, 3, 4, p.roof ? 'roof' : 'slab', 'wood', 1, wood); return true; } // a timber floor: boards
  if (p.st === 'slab' && s[long] > 2.2) { h.lengths({ ...p, t: DUSTY }, long, [-0.3, 0.35].map((x) => x + h.r(0.2, -0.2)), 'beam', 0.35, 0); return true; } // its beams
  if ((p.m === 'tile' || p.m === 'parquet') && s[0] > 4) return true; // the floor covering stays on its boards: no light plates of its own in the pile
  return false;
}
/** how a bay's front comes off: never whole with its windows (that looks like a flat frame), in halves and blocks */
brickRules.group = (x) => 0.35 + x * 0.65;
