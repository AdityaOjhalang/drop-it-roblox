// The living faces of the surprise buildings and the small jokes of the odd ones (src/look/faces.js, characters.js, antics.js).
import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { createRun, getBuilding, loadSim } from '../src/sim/index.js';
import { invite } from '../src/game/surprise.js';
import { randomTable } from '../src/sim/buildings/random.js';
import { harbourHouse } from '../src/look/harbour.js';
import { NAMES } from '../src/look/characters.js';
import { ANTICS, createAntics, dropAt, fearAt, hideAntics, swayAt } from '../src/look/antics.js';
import { MOODS, characterOf, createFaces, hideFace, moodAt } from '../src/look/faces.js';
import { cutHouse } from '../src/look/wreck/concrete/pieces.js';
import { odd } from '../src/look/wreck/concrete/odd.js';

const N = MOODS.calm.length, facts = { bangs: [130, 154], fall: 200, toys: [], blast: [1, 2, 3], safe: 250, ticks: 400 }, mood = (who, t, f = facts) => [...moodAt(f, t, new Float32Array(N), 0, false, characterOf(who))], like = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < 1e-5);
await loadSim();

test('eight characters, each with its own face at the plunger, at the bang still a face, and the same tick gives the same one', () => {
  assert.equal(NAMES.length, 8); assert.equal(new Set(NAMES.map((n) => characterOf(n).worry.join())).size, 8); assert.equal(new Set(NAMES.map((n) => characterOf(n).calm.join())).size, 8);
  for (const n of NAMES) {
    const there = Array.from({ length: 400 }, (_, t) => mood(n, t)), out = new Float32Array(N); assert.ok(there.flat().every(Number.isFinite), n);
    for (let t = 399; t >= 0; t -= 7) assert.deepEqual([...moodAt(facts, t, out, 0, false, characterOf(n))], there[t]);
    assert.ok(like(there[133], characterOf(n).bang) && like(there[300], characterOf(n).out) && like(mood(n, 390, { ...facts, fall: Infinity }), characterOf(n).smug), n);
  }
  assert.ok(like(mood('clueless', 60), characterOf('clueless').worry), 'it has not seen anything'); assert.ok(!like(mood('clueless', 125), characterOf('clueless').worry), 'now it has');
});
test('the same number has the same character, and most houses have a face', () => {
  const seen = new Set(); let faces = 0;
  for (let no = 1; no < 40000; no += 397) { const a = randomTable(no), b = randomTable(no); assert.deepEqual(a.look, b.look); if (a.look.faces.length) faces++; for (const f of a.look.faces) { assert.ok(NAMES.includes(f.who)); seen.add(f.who); } }
  assert.equal(seen.size, 8); assert.ok(faces > 90, `${faces} of 101`);
});
const canvas = { addEventListener() {}, removeEventListener() {} }, camera = new THREE.PerspectiveCamera(), stage = (b, detail = 1) => { const H = harbourHouse(b); hideFace(b, H); hideAntics(b, H); const house = new THREE.Group(), floors = b.grid.levels.slice(1).map(() => { const g = new THREE.Group(); house.add(g); return g; }); return { H, house, floors, wreck: { recs: cutHouse(H, b, detail, odd(H).rules).recs, own: {}, on: false } }; };
for (const no of [48213, 48214, 48215, 48217, 48218, 48225, 48226, 48231, 48252]) for (const detail of [1, 0.35]) test(`surprise building ${no}: every box of its face rides on a piece that breaks off, detail ${detail}`, () => {
  const b = invite(no).building(), { H, floors, wreck } = stage(b, detail), faces = createFaces({ building: b, H, floors, wreck, uniforms: {}, camera, canvas });
  assert.ok(faces);
  const t0 = performance.now(); for (let i = 0; i < 2000; i++) { faces.mind(i % 300 < 150 ? 0.5 : null); faces.update(1 / 60, 0, false, null, false); } const ms = (performance.now() - t0) / 2000;
  let n = 0;
  for (const { geometry: g } of floors.flatMap((f) => f.children)) for (let i = 0; i < g.instanceCount; i++, n++) {
    const o = wreck.recs[g.attributes.aBody.getX(i)], at = g.attributes.fAt, size = g.attributes.fSize; assert.ok(o && o.body === g.attributes.fOf.getX(i));
    if (size.getX(i) && size.getY(i)) { assert.ok(Math.hypot(at.getX(i) - o.mid[0], at.getY(i) - o.mid[1]) < 9, 'far from its piece'); assert.ok(at.getZ(i) > at.getW(i) && at.getZ(i) - o.mid[2] < 1.2, 'before its wall'); }
  }
  console.log(`  ${n} boxes, ${ms.toFixed(4)} ms a picture`); assert.ok(ms < 0.3); faces.dispose();
});
test('the jokes: still before anything breaks, and back to where they were', () => {
  const out = [0, 0, 0, 0, 0]; for (const id of ANTICS) for (let f = 0; f < 13; f++) assert.ok(swayAt(id, f, 3.3, 0, out).every((v) => v === 0));
  assert.equal(fearAt(100, 0), 0); assert.equal(fearAt(100, 50), 1); assert.equal(fearAt(100, 94), 0); assert.equal(fearAt(100, 300), 0);
  const o = { x: 1, y: 20, z: 5, vx: 1, vz: 4, turns: 1, w: 0.5, h: 1.4 }; assert.equal(dropAt(o, 100, 99, []), null);
  let y = 20; for (let t = 100; t < 300; t++) { const p = dropAt(o, 100, t, []); assert.ok(p[1] >= 0.29 && p[1] <= 20 && p[2] >= 5); y = p[1]; } assert.ok(Math.abs(y - 0.3) < 1e-6);
});
const LEVELS = ['the-mushroom', 'the-chair', 'the-t', 'the-zigzag', 'the-pyramid', 'the-hourglass', 'the-donut', 'the-throne', 'the-cake'];
test('nine of the odd buildings have a joke', () => assert.deepEqual([...ANTICS].sort(), [...LEVELS].sort()));
for (const id of LEVELS) test(`${id}: the plunger, a run, and then it stands as it stood; the same tick gives the same picture`, () => {
  const b = getBuilding(id), { H, house, floors, wreck } = stage(b), antics = createAntics({ building: b, H, floors, wreck, uniforms: {}, sway: (at) => { poses = b.bodies.map((o) => [...at(o.storey)]); } });
  let poses = b.bodies.map(() => [0, 0, 0, 0, 0]);
  const now = () => JSON.stringify([poses, house.children.filter((m) => m.geometry).map(({ geometry: g }) => [...g.attributes.fAt.array, ...g.attributes.fSize.array])].flat(9).map((v) => Math.round(v * 100) || 0));
  antics.update(1 / 60, 0, false, true); const before = now(); let busy = 0;
  antics.mind(0.3); const t0 = performance.now(); for (let i = 0; i < 1500; i++) { antics.update(1 / 60, 0, false, true); if (i % 50 === 0 && now() !== before) busy++; } const ms = (performance.now() - t0) / 1500; console.log(`  ${ms.toFixed(4)} ms a picture with the check`);
  if (id !== 'the-donut') assert.ok(busy > 5); assert.ok(ms < 0.3);
  const run = createRun({ building: id, goal: Object.keys(b.goals)[0], prep: [], charges: [], chaos: { rocks: [{ kind: 'meteor', storey: 5 }] } }); while (!run.done) run.advance(50);
  antics.mind(null); antics.setRun(run); const at = (t) => { antics.update(1 / 60, t, false, true); return now(); }, ticks = [0, 20, 40, 70, 90, 110, 130, 170, run.ticks], first = ticks.map(at);
  assert.deepEqual([...ticks].reverse().map(at).reverse(), first);
  at(run.ticks); assert.ok(poses.every((o) => !o[0] && !o[3] && !o[4]), 'the storeys are where they were');
  if (id === 'the-hourglass' || id === 'the-pyramid') assert.ok(house.children.filter((m) => m.geometry).every(({ geometry: g }) => [...g.attributes.fSize.array].every((v, k) => k % 4 > 1 || v === 0)), 'no sand and no sweat is left in the rubble');
  antics.setRun(null); for (let i = 0; i < 300; i++) antics.update(1 / 60, 0, false, true); assert.equal(now(), before); antics.dispose();
});
