import assert from 'node:assert/strict';
import test from 'node:test';
import { createRun, examples, getBuilding, levelPlans, loadSim } from '../src/sim/index.js';
import { findNeighbourHits } from '../src/game/report.js';
import { centreOf, makeHurt } from '../src/look/hurt.js';

await loadSim();
const go = (plan) => { const run = createRun(plan); while (!run.done) run.advance(50); return run; };
const named = (id, goal, kind, name) => levelPlans[id][goal][kind].find(([n]) => n === name)[1];

// one plan for each level where a neighbour is hit (tools/hurt-hits.mjs lists them all)
const CASES = [
  ['harbour-house', examples.allAtOnce],
  ['brick-house', named('brick-house', 'footprint', 'extra', 'Ground floor only, core weakened on every floor')],
  ['pencil-office', named('pencil-office', 'sections', 'obvious', 'The good plan of the first job: one hinge on the ground floor')],
  ['glass-tower', named('glass-tower', 'gap', 'obvious', 'The good plan of Pencil Office: one notch on the ground floor')],
  ['glass-tower', named('glass-tower', 'sections-down', 'extra', 'Two cuts, 36th and ground floor')],
  ['old-street', named('old-street', 'row', 'obvious', 'Bookshop to the right, Old Bank weakened')],
  ['old-theatre', named('old-theatre', 'yard', 'older', 'The Pencil Office way: one side first, the other side is the hinge')],
  ['old-theatre', named('old-theatre', 'workshop', 'older', 'The Glass Tower way: a cut higher up first, then the ground floor')],
];

for (const [id, plan] of CASES) test(`${id}, ${plan.goal ?? ''}: the breach lies on the hit neighbour, on the side of the hit`, () => {
  const B = getBuilding(id), hits = findNeighbourHits(B, go(plan), null, plan.goal), centre = centreOf(B);
  assert.ok(hits.length, 'a neighbour is hit');
  for (const hit of hits) {
    const n = B.neighbours.find((x) => x.id === hit.id), g = makeHurt(n, hit, centre);
    const { face, x, y, z } = g.userData.breach;
    // on the outline of the box
    const dx = Math.max(n.x0 - x, 0, x - n.x1), dz = Math.max(n.z0 - z, 0, z - n.z1);
    const edge = Math.min(Math.abs(x - n.x0), Math.abs(x - n.x1), Math.abs(z - n.z0), Math.abs(z - n.z1));
    assert.ok(Math.hypot(dx, dz) < 0.5 && edge < 0.5, `${hit.id} breach ${x},${z} off the box`);
    assert.ok(y > 0 && y < n.height, `${hit.id} breach height ${y}`);
    // the side the piece came from: the face looks at the fallen building and is the one next to the hit
    const at = { x0: [n.x0, (n.z0 + n.z1) / 2, -1, 0], x1: [n.x1, (n.z0 + n.z1) / 2, 1, 0], z0: [(n.x0 + n.x1) / 2, n.z0, 0, -1], z1: [(n.x0 + n.x1) / 2, n.z1, 0, 1] }[face];
    assert.ok(at[2] * (centre[0] - at[0]) + at[3] * (centre[1] - at[1]) > 0, `${hit.id} ${face} looks away`);
    const looks = (f) => ({ x0: centre[0] < n.x0, x1: centre[0] > n.x1, z0: centre[1] < n.z0, z1: centre[1] > n.z1 })[f];
    const side = Object.fromEntries(Object.entries({ x0: hit.pos[0] - n.x0, x1: n.x1 - hit.pos[0], z0: hit.pos[2] - n.z0, z1: n.z1 - hit.pos[2] }).filter(([f]) => looks(f)));
    assert.ok(side[face] <= Math.min(...Object.values(side)) + 0.5, `${hit.id}: hit at ${hit.pos} is nearer another side than ${face}`);
    // along the wall: where the piece struck, not the middle of the row
    const along = face[0] === 'x' ? [z, hit.pos[2], n.z0, n.z1] : [x, hit.pos[0], n.x0, n.x1];
    assert.ok(Math.abs(along[0] - Math.max(along[2], Math.min(along[3], along[1]))) < 4.5, `${hit.id}: breach ${along[0]} far from the hit ${along[1]}`);
    // nothing on a box that was not hit, three meshes at most for one that was
    assert.ok(g.children.length >= 1 && g.children.length <= 3);
    // a real hit on a house under 15 m breaks its roof: a second hole (40 triangles each)
    if (hit.hit >= 0.35 && n.height < 15) assert.ok(g.userData.roof, `${hit.id} hit ${hit.hit} has no roof hole`);
  }
});

test('the same hit gives the same damage', () => {
  const B = getBuilding('pencil-office'), n = B.neighbours[0], hit = { id: n.id, hit: 0.6, tick: 300, pos: [-27.5, 4, 30] };
  const a = makeHurt(n, hit, centreOf(B)), b = makeHurt(n, hit, centreOf(B));
  assert.deepEqual([...a.children[1].geometry.attributes.position.array], [...b.children[1].geometry.attributes.position.array]);
});
