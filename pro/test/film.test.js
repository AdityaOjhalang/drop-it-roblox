// The director (src/film/director.js): every level, good and bad plans, wide and tall screens, all three versions and the short one.
// The places (heights of everything that stands around, the view of the result) come from the page: tools/film-ground.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import * as sim from '../src/sim/index.js';
import { JOBS } from '../tools/film-lib.mjs';
import { plan as direct, proof, poseAt, tickAt, clear, project } from '../src/film/director.js';
import { plan as directStreet } from '../src/film/street.js';

await sim.loadSim();
const places = JSON.parse(gunzipSync(readFileSync(new URL('./film-places.json.gz', import.meta.url))));
const HOUSE = { harbour: 'harbour-house', brick: 'brick-house', pencil: 'pencil-office', glass: 'glass-tower', street: 'old-street', theatre: 'old-theatre', drum: 'the-drum' };
const far = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));

function check(film, run, place, name) {
  const { shots, seconds, cut } = film, fall = run.ticks / 60;
  assert.ok(seconds <= fall + (film.facts.street ? 4.6 : cut ? 5 : 3.05), // a street: a breath before every hit
     `${name}: ${seconds.toFixed(1)} s for a fall of ${fall.toFixed(1)} s`);
  assert.ok(film.short ? shots.length <= (run.events.some((e) => e.type === 'release') && !film.facts.street ? 1 : 2) : shots.length >= 2 && shots.length <= (cut ? 6 : 5), `${name}: ${shots.length} shots`);
  assert.equal(shots[0].from, 0); assert.equal(shots.at(-1).to, seconds);
  shots.slice(1).forEach((s, i) => { assert.equal(s.from, shots[i].to); assert.ok(s.to - s.from > (cut ? 0.6 : 0.9), `${name}: ${s.name} is too short`); });

  // one sees why
  const p = proof(film, place);
  assert.ok(p.inside && p.open, `${name}: the moment that decides is not in the picture ${JSON.stringify(p)}`);
  assert.ok(p.share >= 0.11, `${name}: it is too small, ${p.share.toFixed(2)}`);
  assert.ok(p.gap >= (cut ? 0.4 : 0.7), `${name}: ${p.gap.toFixed(2)} s from a cut`);

  // the clock only runs forward, and changes its speed softly
  let speed = null;
  for (let t = 0; t < seconds; t += 1 / 60) {
    const v = tickAt(film, t + 1 / 60) - tickAt(film, t);
    assert.ok(v >= -1e-4 && v <= (film.facts.drum ? 8.01 : cut ? 9 : 1.01), `${name}: speed ${v}`); // a round house that creeps runs faster, and the time while the camera stands in the dust
    if (speed !== null && t > (cut ? 1.6 : 0.8) && t < seconds - (cut ? 3 : 1.6)) assert.ok(Math.abs(v - speed) < 0.12 * Math.max(1, speed), `${name}: the speed jumps at ${t.toFixed(2)}`);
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
  // the end is the view of the result, exactly. A wall that stays and a high house may choose their own
  place = film.place;
  const end = poseAt(film, seconds);
  assert.ok(far(end.pos, place.rest.pos) < 1e-6 && far(end.at, place.rest.at) < 1e-6 && Math.abs(end.fov - place.rest.fov) < 1e-6, `${name}: does not end at the result`);
}

test('the film of a street: every hit of the chain is in the picture and gets its breath, a row that stops ends on the house that stopped it', () => {
  const { ground, places: list } = places['street-row'], g = { ...ground, data: Uint8Array.from(Buffer.from(ground.data, 'base64')) }, house = sim.getBuilding('old-street'), plans = JOBS.find(([n]) => n === 'street-row')[3];
  for (const kind of ['roll', 'bad', 'bakery']) {
    const run = sim.createRun({ building: 'old-street', ...plans[kind] });
    while (!run.done) run.advance(999);
    const film = directStreet(run, house, { ...list[`pc ${kind}`], ground: g }), hits = film.facts.main;
    assert.equal(hits.length, { roll: 3, bad: 1, bakery: 4 }[kind]);
    for (const h of hits) {
      let t = 0; while (tickAt(film, t) < h.tick) t += 1 / 60;
      const p = project(poseAt(film, t), h.at, film.place.aspect);
      assert.ok(Math.abs(p.x) < 1 && Math.abs(p.y) < 1, `${kind}: the hit at ${t.toFixed(1)} s is outside`);
      assert.ok(tickAt(film, t) - tickAt(film, t - 1 / 60) < 0.7, `${kind}: no breath before the hit at ${t.toFixed(1)} s`);
    }
    if (kind === 'bad') assert.deepEqual([film.focus.kind, film.facts.house], ['held', run.result.stop.house]);
    if (kind === 'bakery') assert.equal(film.focus.tick, run.result.neighbours[0].first.tick);
  }
});

test('the film of a wall that must stay: no longer than ten seconds; it ends on the front from the street when that stands, and shows the strip that falls', () => {
  for (const [name, , , plans] of JOBS.filter((j) => j[1] === 'theatre')) for (const kind of ['good', 'bad']) {
    const { ground, places: list } = places[name], g = { ...ground, data: Uint8Array.from(Buffer.from(ground.data, 'base64')) }, run = sim.createRun({ building: 'old-theatre', ...plans[kind] });
    while (!run.done) run.advance(999);
    for (const size of ['pc', 'tall', 'wide']) {
      const film = direct(run, sim.getBuilding('old-theatre'), { ...list[`${size} ${kind}`], ground: g }), { front } = run.result, end = film.place.rest, f = sim.getBuilding('old-theatre').front;
      assert.ok(film.seconds <= 10, `${name} ${kind}: ${film.seconds} s`);
      if (front.kept) assert.ok(end.pos[2] > f.z + 20 && end.pos[1] < 12, `${name} ${kind} ${size}: ends at ${end.pos}`);
      else assert.ok(Math.abs(film.focus.tick - front.tips[0].tick) < 30);
      for (const x of front.kept ? [-14, 14] : []) for (const y of [0, 18]) { const p = project({ ...end }, [x, y, f.z], film.place.aspect); assert.ok(Math.abs(p.x) < 1 && Math.abs(p.y) < 1, `${name} ${size}: the front is cut off`); }
    }
  }
});

test('the film of the round house: first wide, then nearer; it ends when nothing large moves any more, after ten seconds, or twelve when it falls twice; the falling ring is slow and in the picture', () => {
  const house = sim.getBuilding('the-drum');
  for (const [name, , , plans] of JOBS.filter((j) => j[1] === 'drum')) for (const kind of ['good', 'bad']) {
    const { ground, places: list } = places[name], g = { ...ground, data: Uint8Array.from(Buffer.from(ground.data, 'base64')) }, run = sim.createRun({ building: 'the-drum', ...plans[kind] });
    while (!run.done) run.advance(999);
    for (const size of ['pc', 'tall', 'wide']) {
      const film = direct(run, house, { ...list[`${size} ${kind}`], ground: g }), { big } = film.t, wide = film.shots[0], c = poseAt(film, big);
      assert.ok(film.seconds <= (run.ticks > 1200 ? 12 : 10), `${name} ${kind}: ${film.seconds} s`);
      const slabs = house.bodies.map((b, i) => i).filter((i) => house.bodies[i].kind === 'slab');
      for (let t = Math.ceil(film.clock.at(-1)); t < run.ticks - 10; t += 10) { const a = run.pose(t).slice(), b = run.pose(t + 10); assert.ok(slabs.filter((i) => far([a[i * 7], a[i * 7 + 1], a[i * 7 + 2]], [b[i * 7], b[i * 7 + 1], b[i * 7 + 2]]) > 0.17).length <= slabs.length * 0.1, `${name} ${kind}: it still falls at tick ${t}, behind the result`); }
      assert.deepEqual(film.shots.map((s) => s.name), ['wide', 'near', 'after']);
      assert.ok(film.shots.every((s) => !s.safe), `${name} ${kind} ${size}: no place found`);
      assert.ok(tickAt(film, big) - tickAt(film, big - 1 / 60) < 0.45, `${name} ${kind}: not slow`);
      // one metre at the ring is larger in the near picture than at the end of the wide one
      const scale = (p) => 1 / (Math.hypot(...p.pos) * Math.tan(p.fov * Math.PI / 360));
      assert.ok(scale(c) > scale(poseAt(film, wide.to - 0.02)) * 1.05 && Math.hypot(...c.pos) < Math.hypot(...poseAt(film, wide.to - 0.02).pos) * 0.75, `${name} ${kind} ${size}: not nearer`);
    }
  }
});

test('the two cuts of a high house: the fall is one shot from before it moves until the dust is there, all of it in the picture until it lands, no shot stands still', () => {
  for (const [name, level, , plans] of JOBS.filter(([n]) => n === 'pencil-strip' || n === 'glass-square')) for (const cut of name === 'pencil-strip' ? ['A', 'B'] : ['A']) {
    const { ground, places: list } = places[name], g = { ...ground, data: Uint8Array.from(Buffer.from(ground.data, 'base64')) }, run = sim.createRun({ building: HOUSE[level], ...plans.good });
    while (!run.done) run.advance(999);
    for (const size of ['pc', 'tall', 'wide']) {
      const what = `${name} ${size} ${cut}`, place = { ...list[`${size} good`], ground: g }, film = direct(run, sim.getBuilding(HOUSE[level]), place, { cut });
      assert.equal(film.cut, cut, `${what}: no place for it`);
      check(film, run, place, what);
      assert.ok(film.seconds > 12 && film.seconds < 16, `${what}: ${film.seconds} s`);
      const main = film.shots.at(-2);
      // the landing of the Glass Tower is seen from above the dust: from the street it was four seconds of plain brown
      assert.ok(main.from < film.t.land - 3 && main.to > film.t.land + (level === 'glass' ? -2.5 : 1.2), `${what}: cuts into the fall`);
      if (cut === 'A') for (const s of film.shots) for (let t = s.from; t + 2 < s.to - 0.01; t += 0.5) { const a = poseAt(film, t), b = poseAt(film, t + 2); assert.ok(far(a.pos, b.pos) > 0.25 || far(a.at, b.at) > 0.5, `${what}: ${s.name} stands still at ${t}`); }
    }
  }
});

for (const [name, level, , plans] of JOBS) test(`film of ${name}: good, bad and too few`, () => {
  const { ground, places: list } = places[name], safe = [];
  const g = { ...ground, data: Uint8Array.from(Buffer.from(ground.data, 'base64')) };
  const plan = level === 'street' ? directStreet : direct;
  for (const kind of level === 'street' ? Object.keys(plans) : ['good', 'bad', 'few']) {
    const run = sim.createRun({ building: HOUSE[level], ...plans[kind] }), house = sim.getBuilding(HOUSE[level]);
    while (!run.done) run.advance(999);
    for (const size of ['pc', 'tall', 'wide']) for (const o of [{ take: 0 }, { take: 1 }, { take: 2 }, { short: true }]) {
      if (['glass', 'pencil', 'brick', 'harbour'].includes(level) && o.take !== 0) continue; // the game shows their own two films instead: film-smooth.test.js
      const opts = ['glass', 'pencil', 'brick', 'harbour'].includes(level) ? { ...o, cut: 'A' } : o;
      const place = { ...list[`${size} ${kind}`], ground: g }, film = plan(run, house, place, opts), what = `${name} ${kind} ${size} ${JSON.stringify(opts)}`;
      check(film, run, place, what);
      safe.push(...film.shots.filter((s) => s.safe).map((s) => `${what} ${s.name}`));
      if (size === 'pc') assert.deepEqual(plan(run, house, place, opts).shots, film.shots, `${what}: not the same twice`);
      if (opts.take === 0 && kind !== 'few') assert.ok(film.shots.length >= 3, `${what}: ${film.shots.length} shots`);
    }
  }
  assert.deepEqual(safe, [], 'no shot needs the view for emergencies');
});
