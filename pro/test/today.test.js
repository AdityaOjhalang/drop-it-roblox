// The building of the day: one number for every player, from the calendar day.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dayOf, dayText, numberOf } from '../src/game/today.js';
import { LAST } from '../src/sim/buildings/random.js';
import { createState } from '../src/game/state.js';
import * as sim from '../src/sim/index.js';

await sim.loadSim();
const store = () => { let kept = null; return { getItem: () => kept, setItem: (_, v) => { kept = v; }, kept: () => kept }; };

test('today: the hash is fixed', () => {
  assert.equal(numberOf('2026-12-30'), 57455);
  assert.equal(numberOf('2026-12-29'), 99130);
  assert.equal(numberOf('2027-01-01'), 3607);
  assert.equal(numberOf('2026-12-30'), numberOf('2026-12-30'));
});

test('today: 400 days in a row give numbers in range, mostly different', () => {
  const seen = new Set();
  for (let k = 0; k < 400; k++) {
    const no = numberOf(dayOf(new Date(2026, 0, 1 + k)));
    assert.ok(Number.isInteger(no) && no >= 1 && no <= LAST, `day ${k}: ${no}`);
    seen.add(no);
  }
  assert.ok(seen.size >= 390, `${seen.size} different numbers`);
});

test('today: dayOf uses the local date', () => {
  assert.equal(dayOf(new Date(2026, 11, 30, 23, 59)), '2026-12-30');
  assert.equal(dayOf(new Date(2026, 0, 5)), '2026-01-05');
  assert.equal(dayOf(new Date(2027, 0, 1)), '2027-01-01');
});

test('today: dayText', () => {
  assert.equal(dayText('2026-12-30'), '30 December');
  assert.equal(dayText('2027-01-01'), '1 January');
  assert.equal(dayText('2026-06-09'), '9 June');
});

test('today: today() rolls today, isToday tells', () => {
  const state = createState(store());
  assert.equal(state.isToday, false);
  const lv = state.today();
  assert.equal(state.isToday, true);
  assert.equal(state.guest.no, lv.no);
  assert.equal(state.today().no, lv.no, 'today is the same building again');
  state.roll(1);
  assert.notEqual(state.isToday, true);
});

test('today: the best of the day only grows', () => {
  const state = createState(store());
  state.today();
  assert.equal(state.bestToday, 0);
  state.hurt(500);
  assert.equal(state.bestToday, 500);
  state.hurt(400);
  assert.equal(state.bestToday, 500);
  state.hurt(700);
  assert.equal(state.bestToday, 700);
  state.hurt(600);
  assert.equal(state.bestToday, 700);
  assert.deepEqual(state.snapshot().today, { day: dayOf(), damage: 700 });
});

test('today: a new day starts at nothing', () => {
  const old = JSON.stringify({ level: 'harbour', job: 'footprint', plans: {}, protect: {}, stars: {}, today: { day: '2000-01-01', damage: 999999 } });
  const state = createState({ getItem: () => old, setItem() {} });
  assert.equal(state.bestToday, 0);
});

test('today: wipe clears the best of the day', () => {
  const s = store(), state = createState(s);
  state.today();
  state.hurt(500);
  assert.equal(state.bestToday, 500);
  state.wipe();
  assert.equal(state.bestToday, 0);
  assert.equal(JSON.parse(s.kept()).today, undefined);
});

test('today: an old save without the field loads', () => {
  const old = JSON.stringify({ level: 'harbour', job: 'footprint', plans: {}, protect: {}, stars: {} });
  const state = createState({ getItem: () => old, setItem() {} });
  assert.equal(state.bestToday, 0);
  assert.equal(state.isToday, false);
  state.today();
  state.hurt(123);
  assert.equal(state.bestToday, 123);
});

test('today: a day whose number does not stand is still today, and coming back keeps its damage', (c) => {
  c.mock.timers.enable({ apis: ['Date'], now: new Date(2026, 1, 10, 12) }); // 24704 gives 24705
  const state = createState(store());
  assert.notEqual(state.today().no, numberOf(dayOf())); assert.equal(state.isToday, true);
  state.hurt(900); state.roll(1); assert.equal(state.here, 0);
  state.today(); assert.equal(state.here, 900); assert.equal(state.bestToday, 900);
});
