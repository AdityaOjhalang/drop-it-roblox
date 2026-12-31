// The stamp book: every word word() can give, a short hint for each, and the save that keeps them.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { STAMPS, named } from '../src/feel/moment.js';
import { TOYS } from '../src/game/chaos.js';
import { createState, KEY } from '../src/game/state.js';

const memory = (start = {}) => { const m = new Map(Object.entries(start)); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), m }; };

test('49 different words, each with a hint of at most 34 characters', () => {
  assert.equal(STAMPS.length, 49);
  assert.equal(new Set(STAMPS.map((s) => s.word)).size, 49);
  for (const s of STAMPS) {
    assert.equal(typeof s.word, 'string');
    assert.ok(s.word.length > 0, s);
    assert.ok(s.hint.length > 0 && s.hint.length <= 34, `${s.word}: ${s.hint}`);
  }
});

test('every word named() can return is in the book', () => {
  const kinds = TOYS.map(([k]) => k), pairs = kinds.flatMap((a, i) => kinds.slice(i + 1).map((b) => [a, b]));
  const all = [...kinds.filter((k) => k !== 'ball').map((k) => [k]), ...pairs, kinds.slice(0, 3), kinds.slice(0, 4), kinds].map(named);
  assert.equal(pairs.length, 28);
  const book = new Set(STAMPS.map((s) => s.word));
  for (const w of all) assert.ok(book.has(w), w);
});

test('word() gives no quoted word that is missing in the book', () => {
  const src = readFileSync(new URL('../src/feel/moment.js', import.meta.url), 'utf8');
  const body = src.slice(src.indexOf('export function word'), src.indexOf('\n/**', src.indexOf('export function word')));
  const book = new Set(STAMPS.map((s) => s.word));
  for (const m of body.matchAll(/'([^']+)'|"([^"]+)"/g)) {
    const w = m[1] ?? m[2];
    if (/^[A-Z]/.test(w)) assert.ok(book.has(w), w);
  }
});

test('stamps: first time true, second time false, and they survive a reload', () => {
  const store = memory(), s = createState(store);
  assert.equal(s.stampCount, 0);
  assert.equal(s.stamped('DIRECT HIT'), false);
  assert.equal(s.stamp('DIRECT HIT'), true);
  assert.equal(s.stamp('DIRECT HIT'), false);
  assert.equal(s.stamped('DIRECT HIT'), true);
  assert.equal(s.stampCount, 1);
  const again = createState(store);
  assert.equal(again.stamped('DIRECT HIT'), true);
  assert.equal(again.stampCount, 1);
});

test('stamps: an old save without them works, and wipe clears them', () => {
  const old = { level: 'harbour', job: 'chaos', plans: {}, protect: {}, stars: { 'harbour:footprint': 2 } };
  const store = memory({ [KEY]: JSON.stringify(old) }), s = createState(store);
  assert.equal(s.stampCount, 0);
  assert.equal(s.stamp('BYE'), true);
  assert.equal(s.stampCount, 1);
  s.wipe();
  const next = createState(store);
  assert.equal(next.stampCount, 0);
  assert.equal(next.stamped('BYE'), false);
  assert.equal(next.stars('harbour:footprint'), 0);
});
