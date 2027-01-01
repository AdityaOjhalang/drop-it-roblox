// The way from the city into a house: the building work waits for the flight, and a click does not stop the camera half way.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';

globalThis.matchMedia ??= () => ({ matches: false, addEventListener() {} }); globalThis.localStorage ??= { getItem: () => null, setItem() {} };
globalThis.MessageChannel = undefined; // a timer does for the turn of the page, and the test can end
globalThis.window ??= new EventTarget();
const { createCameras } = await import('../src/look/cameras.js'), { pauseWork, slowly } = await import('../src/look/breath.js');
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));

test('the work stands still during the flight and ends after it', async () => {
  let n = 0;
  const job = slowly((function* () { for (; n < 600; n++) { const t = performance.now(); while (performance.now() - t < 1); yield; } return 'done'; })());
  await wait(60); pauseWork(wait(300)); await wait(60);
  const a = n; await wait(150);
  assert.ok(a > 0 && a < 600); assert.equal(n, a);
  assert.equal(await job, 'done'); assert.equal(n, 600);
});

test('on the way in a click changes nothing, a drag and the wheel change where it ends', () => {
  const end = (type, more) => {
    const canvas = Object.assign(new EventTarget(), { style: {} }), c = createCameras(new THREE.PerspectiveCamera(36, 1.78), canvas, true);
    const send = (name, o) => canvas.dispatchEvent(Object.assign(new Event(name, { cancelable: true }), { pointerId: 1, button: 0, clientX: 0, clientY: 0, deltaY: 0, ...o }));
    c.setAspect(1.78); c.fit({ w: 30, h: 19.2, d: 15 }); c.set([30, 20, 97], [0, 12, 0]); c.jump('home', null, 1.3); c.firm();
    for (let i = 0; i < 100; i++) { if (i === 20 && type) { send('pointerdown'); send(type, more); send('pointerup'); } c.update(1 / 60); }
    c.dispose();
    return c.distance();
  };
  assert.equal(end(), 60); assert.equal(end('pointermove', { clientX: 30 }), 60); assert.equal(end('pointerup'), 60);
  assert.ok(Math.abs(end('wheel', { deltaY: -200 }) - 60 * Math.exp(-0.2)) < 1e-9);
});
