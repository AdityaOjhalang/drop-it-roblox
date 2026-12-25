// The director (src/film/director.js): every level, good and bad plans, wide and tall screens, all three versions and the short one.
// The places (heights of everything that stands around, the view of the result) come from the page: tools/film-ground.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import * as sim from '../src/sim/index.js';
import { JOBS } from '../tools/film-lib.mjs';
import { plan, proof, poseAt, tickAt, clear } from '../src/film/director.js';

await sim.loadSim();
const places = JSON.parse(gunzipSync(readFileSync(new URL('./film-places.json.gz', import.meta.url))));
const HOUSE = { harbour: 'harbour-house', brick: 'brick-house', pencil: 'pencil-office', glass: 'glass-tower' };
const far = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));

function check(film, run, place, name) {
  const { shots, seconds } = film, fall = run.ticks / 60;
  assert.ok(seconds <= fall + 3.05, `${name}: ${seconds.toFixed(1)} s for a fall of ${fall.toFixed(1)} s`);
  assert.ok(film.short ? shots.length <= (run.events.some((e) => e.type === 'release') ? 1 : 2) : shots.length >= 2 && shots.length <= 5, `${name}: ${shots.length} shots`);
  assert.equal(shots[0].from, 0); assert.equal(shots.at(-1).to, seconds);
  shots.slice(1).forEach((s, i) => { assert.equal(s.from, shots[i].to); assert.ok(s.to - s.from > 0.9, `${name}: ${s.name} is too short`); });

  // one sees why
  const p = proof(film, place);
  assert.ok(p.inside && p.open, `${name}: the moment that decides is not in the picture ${JSON.stringify(p)}`);
  assert.ok(p.share >= 0.11, `${name}: it is too small, ${p.share.toFixed(2)}`);
  assert.ok(p.gap >= 0.7, `${name}: ${p.gap.toFixed(2)} s from a cut`);

  // the clock only runs forward, and changes its speed softly
  let speed = null;
  for (let t = 0; t < seconds; t += 1 / 60) {
    const v = tickAt(film, t + 1 / 60) - tickAt(film, t);
    assert.ok(v >= -1e-4 && v <= 1.01, `${name}: speed ${v}`);
    if (speed !== null && t > 0.8 && t < seconds - 1.6) assert.ok(Math.abs(v - speed) < 0.12, `${name}: the speed jumps at ${t.toFixed(2)}`);
    speed = v;
  }
  // a real camera: no jump of place, speed or lens inside a shot, never faster than a drone, never in something
  for (const s of shots) {
    let last = null, move = null;
    for (let t = s.from; t < s.to - 1e-6; t += 1 / 60) {
      const c = poseAt(film, t);
      if (last) {
        const v = c.pos.map((x, i) => (x - last.pos[i]) * 60), q = Math.hypot(...v);
        assert.ok(q < 8.6, `${name}: ${s.name} moves ${q.toFixed(1)} m/s`);
        if (move) assert.ok(far(v, move) < 0.9, `${name}: ${s.name} jerks at ${t.toFixed(2)}`);
        assert.ok(Math.abs(Math.log(c.fov / last.fov)) < 0.045, `${name}: the lens of ${s.name} jumps at ${t.toFixed(2)}`);
        assert.ok(clear(place.ground, last.pos, c.pos), `${name}: ${s.name} goes through something at ${t.toFixed(2)}`);
        move = v;
      }
      last = c;
    }
  }
  // the end is the view of the result, exactly
  const end = poseAt(film, seconds);
  assert.ok(far(end.pos, place.rest.pos) < 1e-6 && far(end.at, place.rest.at) < 1e-6 && Math.abs(end.fov - place.rest.fov) < 1e-6, `${name}: does not end at the result`);
}

for (const [name, level, , plans] of JOBS) test(`film of ${name}: good, bad and too few`, () => {
  const { ground, places: list } = places[name], safe = [];
  const g = { ...ground, data: Uint8Array.from(Buffer.from(ground.data, 'base64')) };
  for (const kind of ['good', 'bad', 'few']) {
    const run = sim.createRun({ building: HOUSE[level], ...plans[kind] }), house = sim.getBuilding(HOUSE[level]);
    while (!run.done) run.advance(999);
    for (const size of ['pc', 'tall', 'wide']) for (const opts of [{ take: 0 }, { take: 1 }, { take: 2 }, { short: true }]) {
      const place = { ...list[`${size} ${kind}`], ground: g }, film = plan(run, house, place, opts), what = `${name} ${kind} ${size} ${JSON.stringify(opts)}`;
      check(film, run, place, what);
      safe.push(...film.shots.filter((s) => s.safe).map((s) => `${what} ${s.name}`));
      if (size === 'pc') assert.deepEqual(plan(run, house, place, opts).shots, film.shots, `${what}: not the same twice`);
      if (opts.take === 0 && kind !== 'few') assert.ok(film.shots.length >= 3, `${what}: ${film.shots.length} shots`);
    }
  }
  assert.deepEqual(safe, [], 'no shot needs the view for emergencies');
});
