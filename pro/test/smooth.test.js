// What moves by our own hand: the same at every picture rate, and no jump of place or speed when it is broken off.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { spring } from '../src/look/spring.js';

globalThis.window ??= new EventTarget();
const { createCameras } = await import('../src/look/cameras.js');
const near = (a, b, e, what) => assert.ok(Math.abs(a - b) <= e, `${what}: ${a} and ${b}`);
const H = { size: { w: 30, h: 19, d: 15 }, levels: [0, 3, 6], xs: [-15, 15] };
const send = (to, type, o) => { const e = new Event(type); Object.defineProperties(e, Object.fromEntries(Object.entries({ timeStamp: 0, button: 0, pointerId: 1, ...o }).map(([k, value]) => [k, { value }]))); to.dispatchEvent(e); };
function make() {
  const camera = new THREE.PerspectiveCamera(38, 16 / 9), canvas = Object.assign(new EventTarget(), { style: {} }), c = createCameras(camera, canvas, true);
  c.fit(H.size); c.setAspect(16 / 9); c.update(0);
  return { camera, canvas, c, pos: () => camera.position.toArray(), run(seconds, dt) { for (let i = Math.round(seconds / dt); i > 0; i--) c.update(dt); } };
}
const gap = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));

test('a spring ends at the same place at 30 and 240 pictures a second, also with a new goal on the way', () => {
  for (const z of [1, 0.84, 0.4]) {
    const end = [30, 240].map((hz) => { const s = { x: 0, v: 0 }; for (let i = 0; i < hz / 5; i++) spring(s, 26, 12, 1 / hz, z); for (let i = 0; i < hz / 5; i++) spring(s, 0, 15, 1 / hz, z); return s; });
    near(end[0].x, end[1].x, 1e-9, 'place'); near(end[0].v, end[1].v, 1e-7, 'speed');
  }
  const s = { x: 0, v: 0 }; spring(s, 26, 12, 3); near(s.x, 26, 1e-6, 'it arrives');
});

test('a camera move that is broken off goes on with its speed', () => {
  const o = make(), dt = 1 / 240;
  o.c.jump({ floor: 1 }, H, 0.7); o.run(0.3, dt);
  const a = o.pos(); o.c.update(dt); const b = o.pos(); o.c.jump('home', H, 0.7); o.c.update(dt); const d = o.pos();
  const before = gap(a, b), after = gap(b, d);
  assert.ok(before > 0.1, `it was moving: ${before}`);
  near(after / before, 1, 0.1, 'speed before and after');
  o.run(1, dt); const home = make(); near(gap(o.pos(), home.pos()), 0, 1e-6, 'and it comes home');
});

test('an undisturbed move is the one it was, at every rate', () => {
  const ends = [30, 120].map((hz) => { const o = make(); o.c.jump({ floor: 1 }, H, 0.9); o.run(0.3, 1 / hz); return o.pos(); });
  near(gap(...ends), 0, 1e-6, 'place after 0.3 s');
});

test('wheel, keys and a thrown drag: soft, and the same at 30 and 120', () => {
  const wheel = [30, 120].map((hz) => { const o = make(), was = o.c.distance(); send(o.canvas, 'wheel', { deltaY: 500 }); o.c.update(1 / hz); assert.ok(o.c.distance() < was * 1.62, 'not in one step'); o.run(0.6, 1 / hz); near(o.c.distance() / was, Math.exp(0.5), 0.001, 'the whole way'); return o.c.distance(); });
  near(wheel[0], wheel[1], 0.05, 'wheel');
  const walk = [30, 120].map((hz) => { const o = make(), fov = o.camera.fov; const was = o.pos(); send(window, 'keydown', { code: 'KeyW', target: { tagName: 'BODY' } }); o.c.update(1 / hz); assert.ok(Math.abs(o.camera.fov - fov) < 1, 'the lens does not jump'); assert.ok(gap(was, o.pos()) < 0.1, 'soft start'); o.run(0.5, 1 / hz); send(window, 'keyup', { code: 'KeyW' }); o.run(0.5, 1 / hz); const p = o.pos(); o.run(0.2, 1 / hz); near(gap(p, o.pos()), 0, 1e-3, 'it stands again'); o.c.dispose(); return gap(was, p); });
  near(walk[0], walk[1], 0.25, 'walk');
  const o = make();
  send(o.canvas, 'pointerdown', { clientX: 0, clientY: 0 });
  for (let i = 1; i <= 10; i++) { send(o.canvas, 'pointermove', { clientX: i * 8, clientY: 0, timeStamp: i * 8 + 1000 }); o.c.update(0.008); }
  const a = o.pos(); send(o.canvas, 'pointerup', { timeStamp: 1082 }); o.c.update(0.008); const b = o.pos();
  assert.ok(gap(a, b) > 0.05, 'it runs out after the hand'); o.run(0.5, 0.008); const c = o.pos(); o.run(0.1, 0.008); near(gap(c, o.pos()), 0, 0.005, 'and stops');
});
