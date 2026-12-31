// Buildings with a face: Robot, Twins, Dinosaur and the surprise buildings, each of those with a character (characters.js). The eyes follow what comes, the mouth worries at the plunger, everything shuts at the bang, crossed out in
// the fall. For the eye only: small boxes on the pieces that carried the painted face (harbour.js, extras). In a run all of it follows from the tick alone.
import * as THREE from 'three';
import { createBoxes } from './boxes.js';
import { CHARACTERS } from './characters.js';

const { abs, atan2, cos, exp, floor, hypot, max, min, PI, sin, sqrt } = Math, INK = 0x15191c, WHITE = 0xf4f1e6;
// eyes: [x, y], hw x hh half the ball, rim round it. mouth: [x, y], w half as wide, h as high as it opens each way, jaw: opens more to the right. f, g: storeys they are bolted to
// of a surprise building (random.js) also: who: its character, z of the wall, k: how big against the Robot, full: lips, heavy: brows, most: half an eye, or it meets the next one, big: each eye, lash: it has some, tear: their colour
const twin = (x, hair) => ({ eyes: [[x - 2.1, 40.9], [x + 2.1, 40.9]], hw: 1.25, hh: 1.35, rim: 0, f: 12, mouth: [x, 37.3], w: 2.7, h: 1.35, g: 11, ball: WHITE, lid: 0xe0a878, brow: hair, lip: 0xc4262e, smile: 0.75, bare: 0 });
const FACES = {
  'the-robot': [{ eyes: [[-2.25, 38.6], [2.25, 38.6]], hw: 1.5, hh: 1.5, rim: 0.28, f: 11, mouth: [0, 34.3], w: 3, h: 1.5, g: 10, ball: 0xfff0c4, glow: 1.3, lid: 0x8b9ba7, brow: 0x20272c, lip: 0x20272c, smile: 0.12, bare: 0.4 }],
  'the-dino': [{ eyes: [[13.4, 36.5]], hw: 1.65, hh: 1.6, rim: 0, f: 11, mouth: [16, 30.9], w: 3.7, h: 1.5, g: 9, jaw: 1, ball: WHITE, lid: 0x427a28, brow: 0x17300d, lip: 0x2c541a, smile: 0.3, bare: 0.32 }],
  'the-twins': [twin(-13.5, 0x7a3320), twin(13.5, 0x4a2f22)],
};

// ---------------- what a face says
// lid: shut from above, low: from below, shut: > <, cross: X X, pupil, eye: sizes, brow: raised, tilt: worried, open, curve: smile, wave: trembling lips, teeth: how much of the mouth, tongue: out, wide
// wink: the last eye opens by that, glee: shut as ^ ^, tear: they run, bub: a sleeper's bubble, aim: looks there, -1: the other way, squint
const KEYS = ['lid', 'low', 'shut', 'cross', 'pupil', 'eye', 'brow', 'tilt', 'open', 'curve', 'wave', 'teeth', 'tongue', 'wide', 'spin', 'wink', 'glee', 'tear', 'bub', 'aim', 'squint'], N = KEYS.length, K = Object.fromEntries(KEYS.map((k, i) => [k, i]));
const say = (o) => Float32Array.from(KEYS, (k) => o[k] ?? { pupil: 1, eye: 1, wide: 1, aim: 1 }[k] ?? 0);
export const MOODS = {
  calm: say({ lid: 0.12, curve: 1 }),
  wary: say({ lid: 0.25, low: 0.18, tilt: -0.3, pupil: 0.85, curve: -0.6, wide: 0.75 }), // a charge on this floor?
  worry: say({ pupil: 0.8, eye: 1.05, brow: 0.35, tilt: 0.42, open: 0.42, curve: -0.7, wave: 0.7, teeth: 1 }),
  dread: say({ pupil: 0.5, eye: 1.2, brow: 0.8, tilt: 0.5, open: 0.85, curve: -0.3, teeth: 0.25, wide: 0.66 }),
  bang: say({ lid: 1, shut: 1, brow: -0.25, tilt: -0.45, open: 1.25, curve: -0.35, teeth: 0.3, tongue: 0.3 }),
  shock: say({ pupil: 0.36, eye: 1.28, brow: 1, tilt: 0.3, open: 0.7, curve: 0, teeth: 0, wide: 0.45 }),
  dizzy: say({ pupil: 0.55, eye: 1.2, brow: 0.6, tilt: 0.5, open: 0.8, curve: -0.5, wave: 0.8, teeth: 0.2, spin: 1 }),
  out: say({ cross: 1, eye: 1.1, brow: 0.3, tilt: 0.5, open: 0.5, curve: -0.6, teeth: 0.2, tongue: 1, wide: 0.85 }),
  smug: say({ lid: 0.45, low: 0.12, brow: 0.35, tilt: -0.2, open: 0.42, curve: 1.3, teeth: 1 }), // it still stands
};
const PLAIN = { early: 0.75, notice: 70, ...MOODS }, WHO = Object.fromEntries(Object.entries(CHARACTERS).map(([id, o]) => [id, { ...PLAIN, ...Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'number' ? v : say(v)])) }]));
export const characterOf = (id) => WHO[id] ?? PLAIN;
export const soft = (v) => { const k = max(0, min(1, v)); return k * k * (3 - 2 * k); };
const go = (out, mood, k) => { if (k > 0) for (let i = 0; i < N; i++) out[i] += (mood[i] - out[i]) * k; };

/** what a face has to know of a finished run. bodies: those under its parts */
export function factsOf(run, bodies) {
  const bangs = [...run.events.filter((e) => e.type === 'blast').map((e) => e.tick), ...run.rocks.map((r) => r.hit).filter(Boolean)].sort((a, b) => a - b), p0 = run.pose(0).slice(), blast = run.events.find((e) => e.type === 'blast');
  const moved = (t) => { const p = run.pose(t); return bodies.some((b) => hypot(p[b * 7] - p0[b * 7], p[b * 7 + 1] - p0[b * 7 + 1], p[b * 7 + 2] - p0[b * 7 + 2]) > 0.5); };
  let fall = Infinity;
  for (let t = 0; t <= run.ticks; t += 3) if (moved(t)) { fall = t; break; }
  const toys = run.rocks.map((r) => ({ kind: r.kind, track: r.track, from: r.start ?? run.fireTick, to: r.gone || (r.start !== undefined ? r.start + r.end * 60 : run.fireTick + 360), up: { tornado: 18, foot: 5, cat: 6, duck: 6 }[r.kind] ?? 0 })).sort((a, b) => a.from - b.from);
  return { bangs, fall, toys, blast: blast ? [blast.x, blast.y, blast.z] : null, safe: min(run.ticks - 14, max(0, ...bangs, ...toys.map((o) => o.to)) + 50), /* a house that stands is soon at its end */ ticks: run.ticks };
}
/** the face at a tick, written into out. late: ticks this head is slower than the other, still: less motion, who: characterOf */
export function moodAt(facts, t, out, late = 0, still = false, who = PLAIN) {
  const { bangs, fall, safe } = facts, first = bangs[0] ?? Infinity, f = t - fall - late;
  out.set(who.worry); go(out, who.dread, who.early + (1 - who.early) * soft(1 - (min(first, fall) - t) / who.notice));
  if (t >= first - 3) {
    let n = 0; while (n + 1 < bangs.length && bangs[n + 1] <= t + 3) n++;
    const since = t - bangs[n], hold = n ? 16 : 34; // it shuts its eyes at every bang, longest at the first
    go(out, who.shock, soft((t - first) / 8)); go(out, who.bang, soft((since + 3) / 3) * (1 - soft((since - hold) / 7)));
  }
  if (fall === Infinity) { go(out, who.smug, soft((t - safe) / 12)); return out; }
  if (f < 0) return out;
  if (t > first + 34 || first > fall) go(out, who.shock, soft(f / 5));
  if (!still) go(out, who.dizzy, soft((f - 12) / 6));
  go(out, who.out, soft((f - (still ? 12 : 36)) / 3));
  return out;
}
/** where it looks at a tick: the toy that is on its way, else the place of the first blast. Into out [x, y, z] */
export function gazeAt({ toys, blast }, t, out) {
  let best = null;
  for (const o of toys) if (t < o.to && (!best || o.from <= t)) best = o;
  if (best) { const i = floor(max(0, t)) * 3; out[0] = best.track[i]; out[1] = best.track[i + 1] + best.up; out[2] = best.track[i + 2]; } else if (blast) { out[0] = blast[0]; out[1] = blast[1]; out[2] = blast[2] + 8; } else { out[0] = out[1] = 0; out[2] = 30; }
  return out;
}

// ---------------- the boxes
/** the painted face stays the thing that breaks off; it is only not drawn any more (random.js marks its own). Before the house is built */
export function hideFace(building, H) {
  for (const o of FACES[building.id] ?? []) for (const p of H.parts) {
    if (!p.face || !p.s || p.c[2] < 4.5 || (p.m !== 'paintflat' && p.m !== 'lobbyGlow')) continue;
    const near = ([x, y], w, h) => abs(p.c[0] - x) < w && abs(p.c[1] - y) < h;
    if (o.eyes.some((e) => near(e, o.hw, o.hh)) || near(o.mouth, o.w + 0.1, 1)) p.live = 1;
  }
}
const COLS = 14, TEAR = 0x6cc4ff, noise = (n) => { const v = sin(n * 127.1 + 3.7) * 43758.5453; return v - floor(v); };

/** null for a house without a face. wreck: the pieces of the fall (wreck/concrete), uniforms: of bodies.js */
export function createFaces({ building, H, floors, wreck, uniforms, camera, canvas }) {
  const heads = building.look?.faces ?? FACES[building.id];
  if (!heads?.length) return null;
  const live = H.parts.filter((p) => p.live), pieceOf = new Map(live.map((p) => [p, wreck.recs.findIndex((o) => o.type === 'thing' && o.body === p.bd && hypot(...o.mid.map((v, k) => v - p.c[k])) < 0.01)]));
  const boxes = createBoxes({ floors, wreck, uniforms }), box = boxes.set, xs = building.grid.x;
  /** a box on the piece that is nearest to x, y on this storey */
  function slot(o, f, x, y, color, glow) {
    let best = null, far = Infinity;
    const bay = (v) => (o.who ? 0 : xs.findIndex((a) => a > v)); // the mouth of a surprise building stays in one piece
    for (const p of live) if (p.f === f && bay(p.c[0]) === bay(x)) { const d = hypot(p.c[0] - x, p.c[1] - y); if (d < far) { far = d; best = p; } }
    return boxes.slot(f, pieceOf.get(best), best.bd, color, glow, (o.z ?? 5) + 0.2);
  }
  const faces = heads.map((o, n) => {
    const eye = ([x, y]) => Object.fromEntries([['rim', 0x20272c], ['ball', o.ball, o.glow], ['pupil', INK], ['glint', 0xffffff, 0.5], ['lid', o.lid], ['low', o.lid], ['a', INK], ['b', INK], ['brow', o.brow], ['t1', o.tear ?? TEAR, 0.25], ['t2', o.tear ?? TEAR, 0.25], ...(o.lash ? [['l0', INK], ['l1', INK], ['l2', INK]] : [])].map(([k, c, glow]) => [k, slot(o, o.f, x, y, c, glow)]));
    const cols = Array.from({ length: COLS }, (_, i) => { const x = o.mouth[0] + ((i + 0.5) / COLS * 2 - 1) * o.w; return Object.fromEntries([['lip', o.lip], ['hole', 0x3a0b10], ['tongue', 0xf0788c], ['up', WHITE], ['down', WHITE]].map(([k, c]) => [k, slot(o, o.g, x, o.mouth[1], c)])); });
    const eyes = o.eyes.map(eye), mid = o.eyes.reduce((s, e) => s + e[0], 0) / o.eyes.length, sides = o.eyes.map((e) => (o.eyes.length > 1 ? Math.sign(Math.round(e[0] - mid)) : -1)), extra = o.who ? Object.fromEntries([['bub', 0xbfe9ff, 0.35], ['shine', 0xffffff, 0.6], ['mole', INK]].map(([k, c, glow]) => [k, slot(o, o.g, ...o.mouth, c, glow)])) : null;
    return { o, n, eyes, cols, sides, extra, who: characterOf(o.who), now: characterOf(o.who).calm.slice(), want: new Float32Array(N), look: new Float32Array(o.eyes.length * 2), bodies: [...new Set([...eyes.map((e) => e.ball.body), ...cols.map((c) => c.lip.body)])], facts: null };
  });

  boxes.build();

  // ---------------- drawing one face. s: seconds, for what runs down
  function drawEye(e, o, m, [x, y], n, side, gx, gy, blink, s) {
    const big = m[K.eye] * (o.big?.[n] ?? 1), z = (o.z ?? 5) - 5, k = o.k ?? 1, wink = n === o.eyes.length - 1 ? m[K.wink] : 0, hw = min(o.hw * big, o.most ?? 9), hh = o.hh * big, shut = m[K.shut] - wink > 0.5, cross = m[K.cross] > 0.5, lid = max(0, min(1, max(m[K.lid] - wink, blink))), pw = o.hw * 0.52 * m[K.pupil], ph = o.hh * 0.56 * m[K.pupil], bare = cross || shut ? 0 : 1;
    const px = x + max(-1, min(1, gx - side * m[K.squint])) * (hw - pw - 0.05), py = y + gy * (hh - ph - 0.05);
    box(e.rim, x, y, z + 5.62, o.rim ? (hw + o.rim) * 2 : 0, (hh + o.rim) * 2); box(e.ball, x, y, z + 5.74, hw * 2, hh * 2);
    box(e.pupil, px, py, z + 5.86, pw * 2 * bare, ph * 2); box(e.glint, px + pw * 0.4, py + ph * 0.45, z + 5.92, pw * 0.6 * bare, ph * 0.5);
    box(e.lid, x, y + hh * (1 - lid) + 0.02, z + 5.98, lid > 0.02 ? hw * 2 + 0.06 : 0, hh * 2 * lid); box(e.low, x, y - hh * (1 - m[K.low]) - 0.02, z + 5.98, m[K.low] > 0.02 ? hw * 2 + 0.06 : 0, hh * 2 * m[K.low]);
    const thick = o.hw * 0.34, a = atan2(hh * 0.62, hw * 1.6), l = hypot(hh * 0.62, hw * 1.6) + thick * 0.5;
    if (cross) { const q = min(hw, hh) * 2.3; box(e.a, x, y, z + 6.06, q, thick, PI / 4); box(e.b, x, y, z + 6.07, q, thick, -PI / 4); } else if (shut && m[K.glee] > 0.5) { const q = hypot(hw * 0.85, hh * 0.9) + thick * 0.4; box(e.a, x - hw * 0.4, y, z + 6.06, q, thick, atan2(hh * 0.9, hw * 0.85)); box(e.b, x + hw * 0.4, y, z + 6.07, q, thick, -atan2(hh * 0.9, hw * 0.85)); } else if (shut) { box(e.a, x, y + hh * 0.3, z + 6.06, l, thick, a * (side || 1)); box(e.b, x, y - hh * 0.3, z + 6.07, l, thick, -a * (side || 1)); } else { box(e.a, x, lid > 0.9 ? y - hh * 0.3 : y, z + 6.02, blink > 0.9 || lid > 0.9 ? hw * 1.7 : 0, thick * 0.6); box(e.b, x, y, 6, 0, 0); }
    box(e.brow, x, y + hh + (0.42 + m[K.brow] * 0.55) * k, z + 6.12, o.hw * 1.9, 0.42 * k * (o.heavy ?? 1), -side * m[K.tilt]);
    const tear = m[K.tear], w = o.hw * 0.42, long = hh * (0.5 + tear * 1.1), drop = (s * 1.1 + n * 0.43) % 1; // it runs down, and drops come off it
    box(e.t1, x + side * hw * 0.35, y - hh * 0.75 - long / 2, z + 6.14, tear > 0.1 ? w : 0, long); box(e.t2, x + side * hw * 0.35, y - hh * 0.75 - long - drop * drop * hh * 2.4, z + 6.14, tear > 0.1 ? w * 1.5 * (1 - drop * 0.5) : 0, w * 1.7);
    if (o.lash) for (let i = 0; i < 3; i++) { const u = (i - 1) * 0.75, b = PI / 2 - (u + side * 0.35) * 0.75; box(e[`l${i}`], x + u * hw + Math.cos(b) * o.hh * 0.3, y + hh + sin(b) * o.hh * 0.3, z + 6.04, o.hh * 0.75, o.hw * 0.16, b); }
  }
  function drawMouth({ cols: c, o, extra }, m, shake, s) {
    const [x, y] = o.mouth, z = (o.z ?? 5) - 5, k = o.k ?? 1, w = o.w * m[K.wide], step = w * 2 / COLS, teeth = max(m[K.teeth], o.bare), open = max(m[K.open], o.bare ? 0.42 : 0);
    for (let i = 0; i < COLS; i++) {
      const u = (i + 0.5) / COLS * 2 - 1, X = x + u * w, h = open * o.h * sqrt(1 - u ** 4 * 0.85) * (o.jaw ? 0.6 + 0.5 * u : 1), wave = (m[K.wave] * 0.2 * (floor(i / 2) % 2 ? 1 : -1) + shake * sin(i * 2.3)) * k;
      const mid = y + m[K.curve] * (m[K.curve] > 0 ? o.smile : 0.7 * k) * (u * u - 0.4) + wave - max(0, open - 0.5) * o.h * 0.7, t = h * 2 * teeth * 0.46, thick = (h < 0.1 ? 0.62 : 0.44) * k * (o.full ?? 1); // it opens downwards
      box(c[i].lip, X, mid, z + 5.6, step + 0.01, h * 2 + thick); box(c[i].hole, X, mid, z + 5.68, h > 0.1 ? step + 0.01 : 0, h * 2);
      box(c[i].up, X, mid + h - t / 2, z + 5.78, h > 0.1 && t > 0.05 ? step * 0.86 : 0, t); box(c[i].down, X, mid - h + t / 2, z + 5.78, h > 0.1 && t > 0.05 ? step * 0.86 : 0, t);
      const out = m[K.tongue], lick = abs(u - 0.15) < 0.42 && out > 0.05, long = h * 0.7 + max(0, out - 0.4) * o.h * 1.3; // it hangs out of it
      box(c[i].tongue, X, mid - h * 0.35 - long / 2, z + 5.86, lick ? step + 0.01 : 0, long);
    }
    if (!extra) return;
    const b = m[K.bub] > 0.3 ? m[K.bub] * k * (1.1 + 0.9 * sin(s * 2.1)) : 0, bx = x + o.w * 0.3 + b * 0.4, by = y + o.h * 0.5 + b * 0.35; // it breathes
    box(extra.bub, bx, by, z + 6.2, b, b); box(extra.shine, bx + b * 0.2, by + b * 0.22, z + 6.28, b * 0.26, b * 0.26); box(extra.mole, x + o.w * 0.72, y + o.h * 0.75, z + 5.7, o.lash ? 0.5 * k : 0, 0.5 * k);
  }

  // ---------------- whom it watches while nothing falls
  const ray = new THREE.Vector3(), target = new Float32Array(3), pointer = { x: 0, y: 0, at: -99 }, charge = { id: undefined, at: -99, pos: null }, posOf = new Map(building.members.map((o) => [o.id, o.pos]));
  let clock = 0, run = null, dread = null;
  const seen = (e) => { pointer.x = e.offsetX / canvas.clientWidth * 2 - 1; pointer.y = 1 - e.offsetY / canvas.clientHeight * 2; pointer.at = clock; };
  for (const t of ['pointermove', 'pointerdown']) canvas.addEventListener(t, seen, { passive: true });
  /** true: there is something to look at, in target */
  function watch(calm) {
    if (clock - charge.at < 2.6) { target[0] = charge.pos[0]; target[1] = charge.pos[1]; target[2] = charge.pos[2] + 4; return true; }
    if (calm || clock - pointer.at > 4) return false;
    ray.set(pointer.x, pointer.y, 0.5).unproject(camera).sub(camera.position); const k = (20 - camera.position.z) / ray.z; // where it is before the wall
    if (!(k > 0)) return false;
    target[0] = camera.position.x + ray.x * k; target[1] = camera.position.y + ray.y * k; target[2] = 20; return true;
  }

  return {
    setRun(value) { run = value?.done ? value : null; for (const f of faces) f.facts = run ? factsOf(run, f.bodies) : null; },
    /** at: how far the plunger is down (0..1), null: it is not on the desk. id: the newest charge */
    mind(at, id = null) {
      dread = at;
      if (id === charge.id) return;
      charge.pos = posOf.get(id); charge.at = charge.id !== undefined && charge.pos ? clock : -99; charge.id = id; // not at one that was there from the start
    },
    /** calm: less motion. hidden(storey): cut open or seen through */
    update(dt, tick, calm, cut, through) {
      clock += dt; boxes.show((f) => through || f === cut);
      const plays = run && dread === null, worried = dread !== null, sees = plays || (run && worried) ? true : watch(calm), ease = 1 - exp(-dt * 9);
      if (run) gazeAt(faces[0].facts, plays ? tick : 0, target);
      for (const f of faces) {
        const { o, n, want, now, look, who, sides } = f, s = calm ? 0.4 : plays ? tick / 60 : clock;
        if (plays) moodAt(f.facts, tick, now, n * 14, calm, who);
        else {
          want.set(who.calm);
          if (worried) { want.set(who.worry); go(want, who.dread, dread * who.early); } else if (clock - charge.at < 2.6) want.set(who.wary);
          go(now, want, ease);
        }
        const turn = floor(clock / 2.3), idle = !sees && !calm && noise(turn) > 0.35, away = faces.length > 1 && noise(turn + 50) > 0.55; // without anything to see it looks round, the twins at each other
        const gx = idle ? (away ? (n ? -0.95 : 0.95) : noise(turn + 7 + n * 31) * 1.6 - 0.8) : 0, gy = idle && !away ? noise(turn + 19 + n * 31) * 0.8 - 0.4 : 0;
        const beat = (clock + n * 1.37) % 3.4, blink = plays || calm || now[K.shut] > 0.5 || now[K.lid] > 0.8 ? 0 : max(0, 1 - abs(beat - 0.1) / 0.1 * 0.8) > 0.4 || (noise(floor((clock + n * 1.37) / 3.4)) > 0.7 && abs(beat - 0.42) < 0.07) ? 1 : 0;
        const spin = now[K.spin], aim = now[K.aim], a = tick * 0.16 + n * 2;
        for (let k = 0; k < o.eyes.length; k++) {
          const e = o.eyes[k];
          let wx = gx, wy = gy;
          if (sees) { const dx = target[0] - e[0], dy = target[1] - e[1], l = hypot(dx, dy) || 1, far = l / (l + max(5, target[2] - 5.7) * 0.3); wx = dx / l * far * aim; wy = dy / l * far * (aim < 0 ? -0.3 * aim : aim); }
          if (plays) { look[k * 2] = wx + (cos(a) * 0.9 - wx) * spin; look[k * 2 + 1] = wy + (sin(k ? -a : a) * 0.9 - wy) * spin; } else { look[k * 2] += (wx - look[k * 2]) * ease; look[k * 2 + 1] += (wy - look[k * 2 + 1]) * ease; }
          drawEye(f.eyes[k], o, now, e, k, sides[k], look[k * 2], look[k * 2 + 1], blink, s);
        }
        drawMouth(f, now, calm ? 0 : worried ? sin(clock * 38) * 0.07 * (0.3 + dread) : plays && now[K.shut] > 0.5 ? sin(tick * 1.9) * 0.08 : 0, s);
      }
      boxes.send();
    },
    dispose() { boxes.dispose(); for (const t of ['pointermove', 'pointerdown']) canvas.removeEventListener(t, seen); },
  };
}
