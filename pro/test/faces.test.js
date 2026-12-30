import assert from 'node:assert/strict';
import test from 'node:test';
import { createRun, loadSim, getBuilding } from '../src/sim/index.js';
import { harbourHouse } from '../src/look/harbour.js';
import * as THREE from 'three';
import { cutHouse } from '../src/look/wreck/concrete/pieces.js';
import { odd } from '../src/look/wreck/concrete/odd.js';
import { MOODS, createFaces, factsOf, gazeAt, hideFace, moodAt } from '../src/look/faces.js';

const N = MOODS.calm.length, mood = (facts, t, ...more) => [...moodAt(facts, t, new Float32Array(N), ...more)], like = (a, b) => a.every((v, i) => Math.abs(v - MOODS[b][i]) < 1e-5);
const facts = { bangs: [130, 154], fall: 200, toys: [{ kind: 'ufo', from: 30, to: 170, up: 0, track: new Float32Array(3 * 400).map((_, i) => i) }], blast: [1, 2, 3], safe: 250, ticks: 400 };

test('shut at every bang, open between, crossed out in the end; standing it is pleased', () => {
  assert.ok(like(mood(facts, 130), 'bang') && like(mood(facts, 156), 'bang'));
  assert.ok(like(mood(facts, 190), 'shock'), 'after it: wide open');
  assert.ok(like(mood(facts, 224), 'dizzy') && like(mood(facts, 300), 'out'));
  assert.ok(like(mood(facts, 224, 0, true), 'out'), 'less motion: nothing turns');
  assert.ok(like(mood({ ...facts, fall: Infinity }, 390), 'smug'));
});
test('the same tick gives the same face, however one came to it', () => {
  const there = Array.from({ length: 400 }, (_, t) => mood(facts, t)), out = new Float32Array(N);
  for (let t = 399; t >= 0; t -= 7) assert.deepEqual([...moodAt(facts, t, out)], there[t]);
});
test('it looks at the toy, then at the place of the blast', () => {
  assert.deepEqual([...gazeAt(facts, 40.5, [])], [120, 121, 122]);
  assert.deepEqual([...gazeAt(facts, 171, [])], [1, 2, 11]);
});
await loadSim();
for (const [id, toy] of [['the-robot', 'meteor'], ['the-twins', 'ball'], ['the-dino', 'foot']]) test(`${id}: its painted face is found, and a run tells when it bangs and falls`, () => {
  const b = getBuilding(id), H = harbourHouse(b); hideFace(b, H);
  const live = H.parts.filter((p) => p.live); assert.ok(live.length >= 6 && live.every((p) => p.bd >= 0));
  const run = createRun({ building: id, goal: Object.keys(b.goals)[0], prep: [], charges: [], chaos: { rocks: [{ kind: toy, storey: 5 }] } }); while (!run.done) run.advance(50);
  const f = factsOf(run, [...new Set(live.map((p) => p.bd))]); assert.ok(f.bangs[0] > run.fireTick && f.bangs[0] < run.ticks, `bang ${f.bangs[0]}`); assert.ok(f.fall > 5);
});
for (const id of ['the-robot', 'the-twins', 'the-dino']) for (const detail of [1, 0.35]) test(`${id}: every box of the face sits on a piece that breaks off, detail ${detail}`, () => {
  const b = getBuilding(id), H = harbourHouse(b), floors = b.grid.levels.slice(1).map(() => new THREE.Group()), canvas = { addEventListener() {}, removeEventListener() {} }; hideFace(b, H);
  const { recs } = cutHouse(H, b, detail, odd(H).rules), faces = createFaces({ building: b, H, floors, wreck: { recs, own: {}, on: false }, uniforms: {}, camera: new THREE.PerspectiveCamera(), canvas });
  const t0 = performance.now(); for (let i = 0; i < 3000; i++) faces.update(1 / 60, 0, false, null, false);
  let n = 0;
  for (const { geometry: g } of floors.flatMap((f) => f.children)) for (let i = 0; i < g.instanceCount; i++, n++) {
    const o = recs[g.attributes.aBody.getX(i)], at = g.attributes.fAt, size = g.attributes.fSize; assert.ok(o && o.body === g.attributes.fOf.getX(i));
    if (size.getX(i) && size.getY(i)) assert.ok(Math.hypot(at.getX(i) - o.mid[0], at.getY(i) - o.mid[1]) < 3, 'far from its piece');
  }
  console.log(`  ${n} boxes, ${((performance.now() - t0) / 3000).toFixed(4)} ms a picture`); faces.dispose();
});
test('one bomb, and the robot still stands: it is pleased in the last picture', () => {
  const run = createRun({ building: 'the-robot', goal: 'front', prep: [], charges: [{ id: 'A2-8', type: 'cut', delay: 0 }] }); while (!run.done) run.advance(50);
  const f = factsOf(run, [0]); assert.equal(f.fall, Infinity); assert.ok(like(mood(f, run.ticks), 'smug') && like(mood(f, f.bangs[0] + 6), 'bang'));
});
