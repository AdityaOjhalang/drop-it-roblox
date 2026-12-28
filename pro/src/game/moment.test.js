import test from 'node:test';
import assert from 'node:assert/strict';
import { createRun, loadSim } from '../sim/index.js';
import { LEVELS } from './levels.js';
import { moment } from './moment.js';
import { measure, report } from './report.js';
import { endingOf } from '../feel/ending.js';

await loadSim();
/** the ring plan of a job, changed: number(i) gives the place in the order, null leaves the charge out */
function fall(level, id, number) {
  const l = LEVELS.find((x) => x.id === level), job = l.jobs.find((j) => j.id === id), b = l.building(), rings = job.spots.map((g) => [g].flat());
  const charges = rings.flatMap((g, i) => g.flatMap((c) => { const n = number(i, rings.length, c); return n === null ? [] : Array(level === 'harbour' && c[0] === 'K' ? 2 : 1).fill({ id: c, type: 'cut', delay: n * 0.5 }); }));
  const fired = { building: b.id, goal: job.goal, prep: [], charges }, run = createRun(fired);
  while (!run.done) run.advance(400);
  const m = measure(b, run, job.goal, l.floors), rep = report(b, run, fired, m, l.floors), down = m.fallenPct >= 75;
  const r = { ...m, ...rep, down, goal: false, pileOk: true };
  return { b, run, r, o: moment(b, run, r, { fired: charges, empty: rings.flat().filter((c) => !charges.some((x) => x.id === c)), goal: job.goal }) };
}

test('the picture shows the supports without a charge when the house stays up', () => {
  const { o } = fall('harbour', 'carpark', (i) => (i < 8 ? i : null));
  assert.deepEqual([...o.ids].sort(), ['K1-0', 'K2-0']);
  assert.match(o.text, /2 supports had no charge/);
  assert.equal(o.zone, false);
  assert.equal(endingOf('up', { neighbourHits: [] }), 'up');
});
test('the picture shows number 1 when the order was wrong, at a moment when the house moves', () => {
  const { o, run } = fall('harbour', 'carpark', (i, n) => n - 1 - i);
  assert.equal(o.first, true);
  assert.ok(o.tick > run.fireTick && o.tick < run.ticks);
  assert.match(o.text, /yellow zone is at the front/);
});
test('a neighbour that is hit is in the picture and gets the end', () => {
  const { o, r, b } = fall('brick', 'footprint', (i, n, c) => (/^WB/.test(c) ? null : i));
  assert.ok(b.neighbours.some((n) => n.id === o.hit?.id));
  assert.equal(endingOf('hill', r), 'next');
});
test('a miss without damage next door has no end of its own', () => {
  assert.equal(endingOf('wish', { neighbourHits: [] }), null);
  assert.equal(endingOf(null, {}), null);
});
