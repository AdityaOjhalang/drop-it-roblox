// What the odd buildings without a face do when they see the plunger: one small joke each. The Mushroom lifts its cap, the Chair steps from foot to foot, the
// Giant T loses its balance, the Zigzag shivers, the Upside-down Pyramid sweats, the sand of the Hourglass runs out, and the Donut loses its sprinkles at the
// first bang. For the eye only, and quiet again before anything breaks. In a run all of it follows from the tick alone.
import { createBoxes } from './boxes.js';
import { factsOf, soft } from './faces.js';

const { abs, cos, floor, max, min, PI, sin } = Math, TAU = PI * 2, own = (n) => { const v = sin(n * 91.7 + 1.3) * 43758.5453; return v - floor(v); };
/** how a storey stands: into out [turn, round x, round y, shift x, shift y]. s: seconds, a: how much it minds (0 to 1) */
const SWAY = {
  'the-mushroom'(f, s, a, out) { if (f < 5) return; const u = s * 1.15, k = u % 1 / 0.55, hop = k < 1 ? 4 * k * (1 - k) : 0; out[0] = (floor(u) % 2 ? -1 : 1) * hop * 0.07 * a; out[2] = 16; out[4] = hop * 2.2 * a; },
  'the-chair'(f, s, a, out) { const u = s * 2.3, foot = floor(u) % 2 ? 1 : -1; out[0] = -foot * sin(u % 1 * PI) * 0.075 * a; out[1] = foot * 10; },
  'the-t'(f, s, a, out) { if (f < 9) return; out[0] = sin(s * 3.1) * 0.065 * a; out[2] = 28.8; },
  'the-zigzag'(f, s, a, out) { const b = floor(f / 2); if (b) out[3] = sin(s * 11 - b * 1.7) * 0.65 * a; },
  'the-throne'(f, s, a, out) { if (f < 4) return; const u = s * 1.4 % 2, k = u < 1 ? u : u - 1, hop = 4 * k * (1 - k); out[4] = hop * 1.6 * a; },
  'the-cake'(f, s, a, out) { const k = f / 10 + 0.3; out[3] = sin(s * 4 - f * 0.9) * 0.5 * k * a; out[4] = cos(s * 3.3 - f) * 0.3 * k * a; },
};
export function swayAt(id, f, s, a, out) { out.fill(0); if (a > 0) SWAY[id]?.(f, s, a, out); return out; }
/** how much it minds at a tick: the toy comes, and it holds still before anything breaks */
export const fearAt = (quiet, t) => soft(t / 14) * soft((quiet - 6 - t) / 16);
/** the sprinkle that lets go at tick `from`: into out [x, y, z, turn], null: still on its wall */
export function dropAt(o, from, t, out) {
  const T = (t - from) / 60; if (T < 0) return null;
  const land = Math.sqrt((o.y - 0.3) / 4.9), hop = 0.7, s = min(T, land + hop), down = s < land;
  out[0] = o.x + o.vx * s; out[2] = o.z + o.vz * s; out[1] = down ? o.y - 4.9 * s * s : 0.3 + 4.9 * (s - land) * (land + hop - s); out[3] = o.turns * PI * s / (land + hop) + (o.w < o.h ? PI / 2 * s / (land + hop) : 0); // it lies flat in the end
  return out;
}

const WET = 0x6cc4ff, SAND = 0xc98a24, DUNE = 0xd2952c, JOKES = {
  // ---------------- drops run down the brow of the Pyramid, let go at its edge and fall on the ground
  'the-pyramid'({ make }) {
    const drops = Array.from({ length: 16 }, (_, i) => ({ x: -16.6 + (i * 7 % 16 + own(i) * 0.5) * 2.15, at: own(i + 40), big: 1.1 + own(i + 9) * 0.6, a: make(WET, 0.35), b: make(WET, 0.35) }));
    return ({ s, a, calm }, box) => drops.forEach((o, i) => {
      const u = (s * 0.42 + o.at) % 1, on = !calm && a * 1.15 > i / 16, slow = u < 0.72, y = slow ? 19 - soft(u / 0.72) * 5.6 : 13.4 - 13.4 * ((u - 0.72) / 0.28) ** 2, w = on ? o.big * min(1, u * 8) : 0;
      box(o.a, o.x, y, 14.3, w, w * 1.1, 0, 1); box(o.b, o.x, y + w * 0.75, 14.2, w * 0.5, w * 0.7, 0, 1);
    });
  },
  // ---------------- time is running: sand all round, from the upper glass through the waist. It comes with the plunger, so nobody has to look for his columns behind it
  'the-hourglass'({ make }) {
    const N = 12, top = Array.from({ length: N }, (_, i) => make(i % 2 ? SAND : DUNE)), heap = Array.from({ length: N }, (_, i) => make(i % 2 ? DUNE : SAND)), stream = make(SAND), grains = Array.from({ length: 5 }, () => make(0xf6dc90));
    return ({ s, a, gone, spill, fill, calm }, box) => {
      for (let i = 0; i < N; i++) {
        const u = (i + 0.5) / N * 2 - 1, x = u * 9.4, w = 18.8 / N + 0.01, level = max(0, 7.6 * fill * (1 - gone) - (gone > 0 ? 2.4 * (1 - abs(u)) * soft(gone * 5) : 0)), h = max(0, 5.6 * gone * 1.3 - abs(u) * 4.6 * soft(gone * 3)) * (1 - spill);
        box(top[i], x, 19.5 + level / 2, 9.45, level > 0.05 ? w : 0, level, 0, 18.9); box(heap[i], x, h / 2, 9.45, h > 0.05 ? w : 0, h, 0, 18.9);
      }
      const runs = fill > 0 && a > 0.03 && gone < 0.995 && spill === 0; box(stream, 0, 12.6, 9.4, runs ? 1.1 : 0, 13.8, 0, 1);
      grains.forEach((o, i) => box(o, (own(i) - 0.5) * 0.6, 19.2 - ((calm ? 0 : s * 1.6) + i / 5) % 1 * 13, 9.5, runs ? 0.45 : 0, 0.8, 0, 1));
    };
  },
  // ---------------- the sprinkles of the Donut: they tremble, and the bang shakes them off
  'the-donut'({ make, live }) {
    const list = live.map((p, i) => ({ x: p.c[0], y: p.c[1], z: p.c[2], w: p.s[0], h: p.s[1], vx: (own(i) - 0.5) * 5, vz: 3 + own(i + 70) * 7, turns: Math.round(own(i + 30) * 4 - 2), wait: own(i + 11) * 34, slot: make(p.t, 0, p) })), P = [0, 0, 0, 0];
    return ({ s, a, t, bang, calm }, box) => list.forEach((o, i) => {
      const free = !calm && t !== null && dropAt(o, bang + 2 + o.wait, t, P);
      if (free) box(o.slot, P[0], P[1], P[2] + 0.25, o.w, o.h, P[3], 1); else box(o.slot, o.x, o.y, o.z + 0.28, o.w, o.h, calm ? 0 : sin(s * 24 + i * 2.1) * 0.3 * a);
    });
  },
};
/** before the house is built: the pieces that get a life of their own */
export function hideAntics(building, H) { if (building.id === 'the-donut') for (const p of H.parts) if (p.face && p.m === 'paintflat' && p.s && p.c[2] > 4.5) p.live = 1; }

/** null for a house without a joke */
export function createAntics({ building, H, floors, wreck, uniforms, sway }) {
  const { id } = building, sways = SWAY[id];
  if (!sways && !JOKES[id]) return null;
  const boxes = JOKES[id] && createBoxes({ floors: [floors[0].parent], wreck, uniforms }), live = H.parts.filter((p) => p.live);
  const make = (color, glow = 0, p = null) => boxes.slot(0, p ? wreck.recs.findIndex((o) => o.type === 'thing' && o.body === p.bd && Math.hypot(...o.mid.map((v, k) => v - p.c[k])) < 0.01) : 0, p?.bd ?? 0, color, glow, p ? p.c[2] - p.s[2] / 2 : 0);
  const joke = JOKES[id]?.({ make, live }), out = [0, 0, 0, 0, 0], now = { s: 0, a: 0, t: null, gone: 0, spill: 0, fill: 0, bang: 0, calm: false };
  boxes?.build();
  let clock = 0, dread = null, mind = 0, run = null, facts = null, quiet = 0, moved = false;
  return {
    setRun(value) { run = value?.done ? value : null; facts = run && factsOf(run, building.bodies.map((_, i) => i)); quiet = facts ? min(facts.bangs[0] ?? Infinity, facts.fall, run.ticks) : 0; },
    /** how far the plunger is down (0 to 1), null: it is not there */
    mind(at) { dread = at; },
    /** whole: nothing of it is cut open or seen through. true: the storeys moved */
    update(dt, tick, calm, whole) {
      clock += dt;
      const plays = run && dread === null; now.s = plays ? tick / 60 : clock; now.calm = calm; now.t = plays ? tick : null; now.bang = facts?.bangs[0] ?? Infinity;
      mind += ((dread === null ? 0 : 1) - mind) * (1 - Math.exp(-dt * 6));
      now.a = plays ? fearAt(quiet, tick) : dread === null ? (mind < 0.01 ? 0 : mind) : mind * (0.7 + 0.3 * dread);
      if (joke) {
        now.fill = calm ? 0 : plays ? 1 : soft(mind * 1.2); now.gone = calm ? 0 : plays ? 0.55 + 0.45 * soft(tick / max(20, quiet)) : (0.12 + 0.43 * (dread ?? 0)) * soft(mind); // the sand
        now.spill = plays ? soft((tick - quiet - 6) / 45) : 0;
        boxes.show(() => !whole); joke(now, boxes.set); boxes.send();
      }
      if (!sways) return false;
      const a = calm || !whole ? 0 : plays ? now.a : now.a * (1 - soft(((dread ?? 0) - 0.8) / 0.18)); // it holds its breath when the plunger is down
      if (a < 0.004 && !moved) return false;
      moved = a >= 0.004;
      if (moved || !plays || tick < quiet) sway((f) => swayAt(id, f, now.s, moved ? a : 0, out)); // later the run says where they are
      return true;
    },
    dispose() { boxes?.dispose(); },
  };
}
export const ANTICS = [...Object.keys(SWAY), ...Object.keys(JOKES)];
