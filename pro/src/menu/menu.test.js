// node --test src/menu/menu.test.js : what the start screen reads from the save, without a browser
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createState, KEY } from '../game/state.js';

const memory = (start = {}) => { const m = new Map(Object.entries(start)); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), m }; };

test('a new player sees Play, a started job shows Continue', () => {
  const store = memory();
  assert.equal(createState(store).fresh, true);
  createState(store).setJob('harbour', 'footprint');
  const next = createState(store);
  assert.equal(next.fresh, false);
  assert.equal(next.job.title, 'Fold it in');
});

test('misses count per job, go with the goal or a wipe, and stay after a restart of the job', () => {
  const store = memory(), s = createState(store), key = 'harbour:footprint';
  assert.equal(s.misses(key), 0);
  s.fell(key, false); s.fell(key, false); s.fell('harbour:carpark', false);
  s.setJob('harbour', 'footprint'); s.reset();
  assert.equal(createState(store).misses(key), 2);
  s.fell(key, true);
  assert.equal(s.misses(key), 0);
  assert.equal(s.misses('harbour:carpark'), 1);
  s.wipe();
  assert.equal(createState(store).misses('harbour:carpark'), 0);
});

test('a save from before the menu keeps its stars and gets settings', () => {
  const old = { level: 'brick', job: 'away', plans: {}, protect: {}, stars: { 'harbour:footprint': 2 } };
  const s = createState(memory({ [KEY]: JSON.stringify(old) }), { muted: true });
  assert.equal(s.stars('harbour:footprint'), 2);
  assert.equal(s.fresh, false);
  assert.equal(s.level.id, 'brick');
  assert.deepEqual(s.settings, { volume: 1, muted: true, graphics: 'auto', slow: true, help: 'easy' });
});

test('the best result: more stars first, then more pay', () => {
  const s = createState(memory());
  s.won('harbour:footprint', 2, { pay: 9000, charges: 14 });
  s.won('harbour:footprint', 1, { pay: 20000, charges: 6 });
  assert.deepEqual(s.best('harbour:footprint'), { stars: 2, pay: 9000, charges: 14 });
  s.won('harbour:footprint', 2, { pay: 11000, charges: 12 });
  assert.equal(s.best('harbour:footprint').pay, 11000);
  s.won('harbour:carpark', 0, { pay: -500, charges: 3 });
  assert.equal(s.best('harbour:carpark'), null);
});

test('reset takes the progress and leaves the settings', () => {
  const store = memory(), s = createState(store);
  s.setJob('harbour', 'carpark'); s.won('harbour:footprint', 3, { pay: 1, charges: 1 }); s.set('volume', 0.3);
  s.wipe();
  const next = createState(store);
  assert.equal(next.fresh, true);
  assert.equal(next.stars('harbour:footprint'), 0);
  assert.equal(next.settings.volume, 0.3);
});
