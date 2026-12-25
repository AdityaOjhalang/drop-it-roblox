import test from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../src/look/real.js';

const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what ?? ''} ${a} is not ${b} +- ${tol}`);
const rises = (f, from, to, n = 400) => { for (let i = 1, last = f(from); i <= n; i++) { const v = f(from + ((to - from) * i) / n); assert.ok(v >= last - 1e-9, `falls at ${i}`); last = v; } };

test('shock front: fast at first, then sound, no jump, and shockTime is its inverse', () => {
  for (const p of [0.45, 1, 1.65]) {
    rises((t) => R.shockRadius(t, p), 0, 0.5);
    const r = R.shockSize(p), t = R.shockTime(r, p), e = 1e-7;
    near((R.shockRadius(t + e, p) - R.shockRadius(t, p)) / e, (R.shockRadius(t, p) - R.shockRadius(t - e, p)) / e, 1, 'speed on both sides');
    for (const d of [0.2, 1, 5, 40, 300]) near(R.shockRadius(R.shockTime(d, p), p), d, 1e-6);
    assert.ok(R.shockTime(60, p) < R.soundDelay(60));
  }
  // R ~ t^(2/5) close by
  near(R.shockRadius(2e-4) / R.shockRadius(1e-4), 2 ** 0.4, 1e-9);
});

test('sound: 343 m take one second', () => { near(R.soundDelay(343), 1, 1e-12); near(R.soundDelay(303), 0.88, 0.01); });

test('windows: near ones first, far and tough ones stay', () => {
  assert.ok(R.windowBreaks(5) < R.windowBreaks(9));
  assert.equal(R.windowBreaks(200), null);
  assert.ok(R.windowBreaks(20, 1, 0) !== null && R.windowBreaks(20, 1, 1) === null);
  assert.ok(R.windowBreaks(8) >= R.shockTime(8));
});

test('fire: greatest at 0.08 s, half at about a quarter second, gone at 0.75 s; film is longer, real hardly there', () => {
  const video = { ...R.MIX.film, fireTime: 1 };
  near(R.fireShare(0.083, video), 1, 0.01); near(R.fireShare(0.25, video), 0.5, 0.08);
  assert.equal(R.fireShare(0.75, video), 0); assert.equal(R.fireShare(-1), 0);
  assert.ok(R.fireShare(0.7) > 0 && R.fireShare(1.1) === 0);
  assert.ok(R.fireAt(0.01, R.MIX.real).share < 0.07 && R.fireShare(0.1, R.MIX.real) === 0);
  assert.ok(R.fireKelvin(0) > 2600 && R.fireKelvin(2) < 1010);
  const hot = R.glow(2700), cold = R.glow(1100);
  assert.ok(hot[1] > cold[1] && hot[2] > cold[2] && hot[0] === 1 && cold[0] === 1);
  assert.ok(R.fireAt(0.08).light > R.fireAt(0.4).light);
});

test('smoke: out in half a second, then almost still; dark to pale', () => {
  rises((t) => R.burstReach(t), 0, 5);
  near(R.burstReach(0.2), 7.2, 0.6); assert.ok(R.burstReach(1.5) - R.burstReach(0.8) < 1);
  assert.ok(R.smokeDark(0.3) === 1 && R.smokeDark(5) < 0.1);
});

test('fall: the core of the tower needs the time of the video', () => { near(R.fallTime(59), 4.0, 0.4); near(R.fallSpeed(59, 0.64), 27.9, 1); });

test('air out of the windows', () => {
  assert.equal(R.jetSpeed(0, 400, 100), 0);
  near(R.jetSpeed(10, 400, 120), 16.7, 0.1);
  assert.equal(R.jetSpeed(30, 1000, 20), 45);
  near(R.jetReach(1.14, 14), 11, 1.5); // 2 m + 10 m in the video
});

test('dust front: fits the video within a tenth, slows down, goes with the size', () => {
  for (const [t, m] of [[0, 27], [4, 58], [8, 71], [15, 89]]) near(R.dustFront(t, 73).r, m, m * 0.1, `after ${t} s`);
  rises((t) => R.dustFront(t, 73).r, 0, 60);
  rises((t) => -R.dustFront(t, 73).v, 0, 60);
  near(R.dustFront(3.001, 73).r - R.dustFront(3, 73).r, 0.001 * R.dustFront(3, 73).v, 1e-5, 'v is the slope of r');
  near(R.dustFront(0, 61).v, 14, 3, 'landing');
  assert.ok(R.dustFront(5, 19).r < R.dustFront(5, 73).r && R.dustFront(5, 73, { energy: 0 }).r === 0);
  near(R.dustFront(5, 73, { reach: 0.5 }).r, R.dustFront(5, 73).r / 2, 1e-9);
});

test('heavy air: about 10 m/s for a thick front 25 m deep; k near 1', () => near(R.frontSpeed(25, 0.4), 9, 1.5));

test('cloud: climbs to the height of the house, thins, room fits its mass', () => {
  rises((t) => R.cloudHeight(t, 116), 0, 60);
  assert.ok(R.cloudHeight(20, 116) > 100 && R.cloudHeight(60, 20, { most: 0.5 }) === 10);
  assert.ok(R.dustLeft(900) < 0.02 && R.dustLeft(8, 12) < 0.35 && R.dustLeft(0) === 1);
  near(R.dustVolume(1000), 96000, 1);
  near(R.settleSpeed(1e-5), 0.007, 0.001); near(R.settleSpeed(66e-6), 0.29, 0.06); near(R.settleSpeed(1e-3), 7, 1.5);
  near(R.lightThrough(50, 50), 0.02, 0.001);
  assert.ok(R.windAt(80) > R.windAt(2));
});
