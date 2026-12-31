// The best moment: it lies in the fall, its camera stands free, and its word is true.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { best, named, shotOf, struck, word } from '../src/feel/moment.js';
import { TOYS, chaosJob } from '../src/game/chaos.js';
import { LEVELS } from '../src/game/levels.js';
import { measure } from '../src/game/report.js';
import * as sim from '../src/sim/index.js';

await sim.loadSim();
const flat = { x0: -170, z0: -130, w: 340, h: 340, unit: 0.25, data: new Uint8Array(340 * 340) }; // an empty field
/** is this point in the picture? */
const inside = ({ pos, at, fov }, p, aspect) => {
  const unit = (v) => v.map((c) => c / Math.hypot(...v)), f = unit(at.map((v, k) => v - pos[k])), r = unit([-f[2], 0, f[0]]), u = [-r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1]], d = p.map((v, k) => v - pos[k]), dot = (a) => a[0] * d[0] + a[1] * d[1] + a[2] * d[2], t = Math.tan(fov * Math.PI / 360) * dot(f);
  return dot(f) > 0 && Math.abs(dot(u)) < t && Math.abs(dot(r)) < t * aspect;
};
test('a word for every pair of toys', () => {
  const kinds = TOYS.map(([k]) => k), pairs = kinds.flatMap((a, i) => kinds.slice(i + 1).map((b) => [a, b])), all = [...kinds.filter((k) => k !== 'ball').map((k) => [k]), ...pairs, kinds.slice(0, 3), kinds.slice(0, 4), kinds].map(named);
  assert.equal(pairs.length, 21); assert.equal(new Set(all).size, all.length, 'each has its own');
  for (const w of all) assert.match(w, /^[A-Z' ]{3,16}$/);
  assert.equal(named(['foot', 'ball']), named(['ball', 'foot']));
});
test('the word is true', () => {
  const run = (kinds, more = {}) => ({ rocks: kinds.map((kind) => ({ kind, hit: 9, start: 0, land: 1, length: 30, wide: 12, track: new Float32Array(300).fill(5) })), ...more }), m = (fallenPct, hit = 0) => ({ fallenPct, neighbourHits: [{ hit }], heightLeftPct: 20 }), o = { kind: 'blast' };
  assert.equal(word(m(1), run(['foot']), o), 'STILL STANDING?');
  assert.equal(word(m(1, 1), run([]), o), 'OOPS');
  assert.equal(word(m(80, 1), run(['foot']), o), 'SQUISH');
  assert.equal(word(m(99), run(['ball']), o), 'STRIKE!'); assert.equal(word(m(40), run(['ball']), o), 'NOT A STRIKE');
  assert.equal(word(m(99), run(['ball', 'foot']), o), 'FOOTBALL'); assert.equal(word(m(99), run([], { moon: true }), o), 'BYE');
  assert.equal(word(m(99, 1), run([]), { kind: 'hit' }), 'OOPS'); assert.equal(word(m(99, 1), run([]), o), 'FLATTENED');
  let lies = [99, 0, 0, 0, 0, 0, 1]; const missed = run(['ball', 'foot', 'meteor'], { pose: () => lies }); missed.rocks[1].hit = 60; missed.rocks[2].track.fill(1); // the foot met only the ground, the meteor too
  assert.deepEqual(struck(missed).map((r) => r.kind), ['ball']); assert.equal(word(m(99), missed, o), 'STRIKE!');
  lies = [9, 0, 6, 0, 0, 0, 1]; assert.equal(word(m(99), missed, o), 'FOOTBALL'); // rubble under the sole
});
for (const level of LEVELS) test(`best moment: ${level.name}`, () => {
  const b = level.building(), goal = chaosJob(level).goal, low = b.members.filter((m) => m.storey === 0 && m.charges && m.kind !== 'ramp');
  const fall = (charges, rocks = []) => { const run = sim.createRun({ building: b.id, goal, prep: [], charges, chaos: { rocks } }); while (!run.done) run.advance(500); const m = measure(b, run, goal, level.floors); return { run, m, o: best(b, run, m.neighbourHits) }; };
  const mega = fall(low.filter((_, i) => i % 3 === 0).map((m) => ({ id: m.id, type: 'mega', delay: 0 }))), meteor = fall([], [{ kind: 'meteor' }]), one = fall([{ id: low[0].id, type: 'cut', delay: 0 }]);
  const toys = TOYS.filter(([k]) => k !== 'meteor').map(([kind]) => ({ kind, ...fall([], [{ kind }]) }));
  for (const { kind, run, m, o } of toys) if (struck(run).length && m.fallenPct >= 3) { // the toy itself is in the picture, at its work, and so is the house
    assert.equal(o.kind, kind); assert.ok(o.tick >= run.rocks[0].hit - 18, `${kind}: ${o.tick}, hit ${run.rocks[0].hit}`);
    if (kind !== 'ball') assert.equal(word(m, run, o), named([kind]));
    for (const aspect of [16 / 9, 390 / 796]) for (const p of [o.at, [0, Math.min(b.grid.levels.at(-1), o.at[1] + 8) - 4, 0]]) assert.ok(inside(shotOf(b, run, o, flat, aspect)(1), p, aspect), `${kind} ${aspect} ${p}`);
  }
  for (const { run, m, o } of [mega, meteor, one, ...toys]) {
    assert.ok(o.tick > run.fireTick && o.tick <= run.ticks, `tick ${o.tick} of ${run.ticks}`);
    const hurt = m.neighbourHits.some((n) => n.hit > 0.1), w = word(m, run, o);
    assert.equal(w === 'STILL STANDING?', m.fallenPct < 3 && !hurt);
    if (w === 'OOPS') assert.ok(hurt);
    if (w === 'STRIKE!') assert.equal(run.rocks[0].kind, 'ball');
    if (['FLATTENED', 'TIMBER!', 'DOWN!', 'STRIKE!'].includes(w)) assert.ok(m.fallenPct > 90);
    for (const aspect of [16 / 9, 390 / 844]) for (const k of [0, 1]) {
      const c = shotOf(b, run, o, flat, aspect)(k);
      assert.ok([...c.pos, ...c.at, c.fov].every(Number.isFinite) && c.pos[1] >= 2 && c.fov > 20 && c.fov < 90, JSON.stringify(c));
    }
  }
  assert.equal(meteor.o.kind, 'meteor');
});
