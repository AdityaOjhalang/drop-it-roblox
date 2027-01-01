import test from 'node:test';
import assert from 'node:assert/strict';
import { createAuto } from '../src/look/quality.js';

// another game eats a strong card for ten seconds: the picture never goes to the blurred step, and the next visit is sharp again
test('a strong card that was busy is sharp again at the next visit', async () => {
  const kept = new Map(), storage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) };
  const device = { card: 'NVIDIA GeForce RTX 3060', pixels: 2e6, phone: false };
  const auto = createAuto(storage, device); auto.first();
  for (let t = 0; t < 10000; t += 30) auto.frame(30, true);
  assert.equal(auto.step, 'middle');
  assert.equal(createAuto(storage, device).step, 'high');
});
