// The two films of the Glass Tower, Pencil Office, Brick House and Harbour House, One Take and Blockbuster: every plan of both jobs, wide and tall. Nothing jerks, nothing stops suddenly.
// The limits were chosen after the films were looked at and felt good; they are a little above the largest value that was measured there.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import * as sim from '../src/sim/index.js';
import { JOBS } from '../tools/film-lib.mjs';
import { plan as direct, kit, poseAt, tickAt, project } from '../src/film/director.js';
import { dustAt, planDust } from '../src/look/dust/plan.js';
import { harbourHouse } from '../src/look/harbour.js';
import { TERRACE } from '../src/look/world/terrace.js';
import { sideOf } from '../src/film/pencil-onetake.js';

// metres a second; metres a second squared; degrees a second; degrees a second squared; change of the lens a second (1 = 100 percent); its change
const LIMIT = {
  onetake: { v: 110, a: 125, turn: 48, swing: 110, zoom: 0.2, zoomA: 0.4 }, // a drone that dives 200 m to the glass in two seconds
  blockbuster: { v: 40, a: 50, turn: 20, swing: 25, zoom: 0.05, zoomA: 0.1 }, // tripods and cranes; only the shot beside the facade falls with it
  'pencil onetake': { v: 28, a: 38, turn: 40, swing: 70, zoom: 0.25, zoomA: 0.4 }, // low through a street and up over a roof,
  'pencil blockbuster': { v: 8, a: 8, turn: 20, swing: 25, zoom: 0.1, zoomA: 0.1 },
  'brick onetake': { v: 28, a: 32, turn: 20, swing: 25, zoom: 0.15, zoomA: 0.2 }, // low past the shop, then up and back to the whole street
  'brick blockbuster': { v: 5, a: 5, turn: 8, swing: 10, zoom: 0.1, zoomA: 0.1 },
  'harbour onetake': { v: 14, a: 14, turn: 20, swing: 25, zoom: 0.1, zoomA: 0.1 }, // low over the car park
  'harbour blockbuster': { v: 5, a: 5, turn: 10, swing: 10, zoom: 0.1, zoomA: 0.1 },
};
const HZ = 60, sub = (a, b) => a.map((v, i) => v - b[i]), len = (v) => Math.hypot(...v);

await sim.loadSim();
const places = JSON.parse(gunzipSync(readFileSync(new URL('./film-places.json.gz', import.meta.url)))), houses = Object.fromEntries([['glass', 'glass-tower'], ['pencil', 'pencil-office'], ['brick', 'brick-house'], ['harbour', 'harbour-house']].map(([k, id]) => { const b = sim.getBuilding(id); return [k, [b, harbourHouse(b)]]; })), worst = {};
const note = (cut, key, v, what) => { const w = (worst[cut] ??= {}); if (!(w[key]?.[0] >= v)) w[key] = [v, what]; };

for (const [name, level, , plans] of JOBS.filter((j) => houses[j[1]])) for (const kind of ['good', 'bad', 'few', 'wrong', 'all', 'all2', 'all3', 'front', 'right', 'left', 'back'].filter((k) => plans[k] && (level === 'pencil' || k !== 'back'))) test(`the two films of ${name}, plan ${kind}`, () => {
  const [house, H] = houses[level], pencil = level === 'pencil', low = level === 'brick' || level === 'harbour', front = Math.max(...house.grid.z) + 0.5, { ground } = places[name], g = { ...ground, data: Uint8Array.from(Buffer.from(ground.data, 'base64')) }, run = sim.createRun({ building: house.id, ...plans[kind] });
  while (!run.done) run.advance(999);
  const high = (x, z) => { const i = Math.floor(x - g.x0), j = Math.floor(z - g.z0); return i >= 0 && j >= 0 && i < g.w && j < g.h && !(Math.abs(x) < 18 && Math.abs(z) < 18) && g.data[j * g.w + i] * g.unit > 8; };
  const dust = planDust(run, H, high), q = {};
  for (const aspect of [16 / 9, 9 / 16]) for (const cut of ['onetake', 'blockbuster']) {
    const film = direct(run, house, { ground: g, aspect }, { cut }), what = `${name} ${kind} ${aspect > 1 ? '16:9' : '9:16'} ${cut}`, f = film.facts, own = pencil || low ? `${level} ${cut}` : cut;
    assert.equal(film.cut, cut);
    assert.ok(film.seconds >= 12 && film.seconds <= 18, `${what}: ${film.seconds} s`);
    film.shots.slice(1).forEach((s, i) => assert.equal(s.from, film.shots[i].to));
    if (cut === 'onetake') assert.equal(film.shots.length, 1);
    let full = 0, lastTick = -1;
    for (const s of film.shots) {
      let p0 = null, v0 = null, f0 = null, w0 = null, z0 = null, r0 = null;
      for (let i = 0; s.from + i / HZ < s.to - 1e-6; i++) {
        const t = s.from + i / HZ, c = poseAt(film, t), tick = tickAt(film, t), here = `${what}: ${s.name} at ${t.toFixed(2)}`, d = sub(c.at, c.pos), l = len(d), face = d.map((x) => x / l), lens = Math.log(Math.tan(c.fov * Math.PI / 360));
        assert.ok(tick >= lastTick - 1e-3, `${here}: the time runs back`); lastTick = tick;
        if (p0) {
          const v = sub(c.pos, p0).map((x) => x * HZ), w = sub(face, f0).map((x) => x * HZ * 180 / Math.PI), z = (lens - z0) * HZ;
          note(own, 'v', len(v), here); note(own, 'turn', len(w), here); note(own, 'zoom', Math.abs(z), here);
          if (v0) { note(own, 'a', len(sub(v, v0)) * HZ, here); note(own, 'swing', len(sub(w, w0)) * HZ, here); note(own, 'zoomA', Math.abs(z - r0) * HZ, here); }
          v0 = v; w0 = w; r0 = z;
        }
        p0 = c.pos; f0 = face; z0 = lens;
        // never in a house, never in the tower that falls. The shot inside stands in it, before anything falls
        const [x, y, zz] = c.pos;
        if (s.name !== 'inside' && s.look !== 'inside') {
          if (Math.abs(x) < 165 && zz > -125 && zz < 205) assert.ok(kit.roomy(g, [x, Math.max(1.5, y), zz]) || kit.clear(g, c.pos, [x + 0.01, y, zz]) && y > 1.3 && roof(g, x, zz) < y - 0.4, `${here}: too near to something, ${c.pos.map((q) => q.toFixed(1))}`);
          if (i % 6 === 0) { const o = kit.outline(run, f, Math.floor(tick / 2) * 2); for (let k = 0; k + 7 < o.length; k += 4) { const b = o.slice(k, k + 8), gap = Math.max(...[0, 1, 2].map((e) => Math.max(Math.min(...b.map((p) => p[e])) - c.pos[e], c.pos[e] - Math.max(...b.map((p) => p[e]))))); assert.ok(gap > 1.2, `${here}: ${gap.toFixed(1)} m from the tower`); } }
        }
        // the tower is in the picture from the first charge until it has come down, and one sees both that and where it breaks
        if (i % 6 === 0 && s.name !== 'inside' && s.look !== 'inside' && s.name !== 'dust' && s.name !== 'surf' && t >= film.t.b0 && t < film.t.land && (cut === 'blockbuster' || t < film.marks.hit)) {
          const top = kit.outline(run, f, Math.floor(tick / 2) * 2).slice(-4), r = [0, 1, 2].map((e) => top.reduce((a, p) => a + p[e], 0) / 4), seen = [0.25, 0.5, 0.75].filter((k) => { const p = project(c, r.map((v) => v * k), aspect); return Math.abs(p.x) < 1 && Math.abs(p.y) < 1; }).length;
          assert.ok(seen >= (s.name === 'falling' || s.name === 'break' || pencil || low ? 1 : 2), `${here}: the tower is not in the picture`);
          if (!pencil && cut === 'onetake' && t > film.t.b0 + 0.35 && t < film.marks.go) assert.ok(project(c, r, aspect).y < 1, `${here}: the top is cut off while the charges run`);
        }
        // the plan of the player is seen: every floor that is cut, while its charges fire
        if ((pencil || low) && s.look !== 'inside') for (const w of f.waves) if (tick >= w.tick && tick < w.outer + 12) { const z = pencil ? 8 : front, p = project(c, [0, w.y, z], aspect), open = [-7, 0, 7].filter((e) => kit.clear(g, c.pos, [e, w.y + 1, z + 0.5])).length; assert.ok(Math.abs(p.x) < 0.95 && Math.abs(p.y) < 0.95, `${here}: the cut on floor ${w.storey} is not in the picture`); assert.ok(open >= 1, `${here}: something stands before the cut on floor ${w.storey}`); }
        // dust all over the picture: as good as nothing is seen 15 m away, in the middle and in the four corners
        if (i % 6 === 0 && tick > f.tick && s.look !== 'far') {
          const tan = Math.tan(c.fov * Math.PI / 360), h = Math.hypot(face[0], face[2]), side = [-face[2] / h, 0, face[0] / h], up = [-face[1] * face[0] / h, h, -face[1] * face[2] / h], thick = [0, 0, 0, 0, 0], ray = [[0, 0], [-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]].map(([a, b]) => { const e = face.map((v, k) => v + side[k] * a * tan * aspect + up[k] * b * tan), n = len(e); return e.map((v) => v / n); });
          for (const o of dust?.list ?? []) if (o.layer !== 5 && dustAt(o, tick / 60, false, q, dust) && Math.hypot(q.x - x, q.y - y, q.z - zz) < q.r + 15) ray.forEach((e, k) => { for (let m = 0.75; m < 15; m += 1.5) { const u = 1 - ((x + e[0] * m - q.x) ** 2 + ((y + e[1] * m - q.y) / 0.8) ** 2 + (zz + e[2] * m - q.z) ** 2) / (q.r * q.r); if (u > 0) thick[k] += u * q.a * 1.5; } });
          note(own, 'thick', Math.min(...thick), here); full = Math.min(...thick) > 2.5 ? full + 0.1 : 0; note(own, 'full', full, here);
        }
        // the cuts stay on one side of the axis: the tower lies always ahead of a camera that stands on the side of the terrace
        if (pencil) assert.ok(c.pos[0] * sideOf(f) > 0, `${here}: over the axis`);
        else if (!low && cut === 'blockbuster' && s.name !== 'inside') assert.ok(-x * TERRACE.look[0] - zz * TERRACE.look[1] > 0, `${here}: over the axis`);
      }
    }
    // the one shot in slow motion comes and goes softly
    let speed = null;
    for (const s of film.shots) { speed = null; for (let t = s.from; t < s.to - 2 / HZ; t += 1 / HZ) { const v = tickAt(film, t + 1 / HZ) - tickAt(film, t); if (speed !== null && (s.name === (pencil || level === 'brick' ? 'gap' : level === 'harbour' ? 'fold' : 'break'))) note(own, 'clock', Math.abs(v - speed), `${what} ${s.name} at ${t.toFixed(2)}`); speed = v; } }
  }
});
const roof = (g, x, z) => { const i = Math.floor(x - g.x0), j = Math.floor(z - g.z0); return i < 0 || j < 0 || i >= g.w || j >= g.h ? 0 : g.data[j * g.w + i] * g.unit; };

test('the camera has weight: speed, turn and lens change without a jump', () => {
  for (const [cut, w] of Object.entries(worst)) {
    console.log(cut, Object.entries(w).map(([k, [v, what]]) => `${k} ${v.toFixed(2)} (${what})`).join('\n  '));
    for (const [k, v] of Object.entries(LIMIT[cut])) assert.ok(w[k][0] <= v, `${k} ${w[k][0].toFixed(2)} > ${v}: ${w[k][1]}`);
    assert.ok(w.full[0] <= 0.5, `dust everywhere for ${w.full[0].toFixed(1)} s: ${w.full[1]}`);
    if (w.clock) assert.ok(w.clock[0] < 0.09, `slow motion jumps: ${w.clock}`);
  }
});
