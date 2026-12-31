// Chaos mode, the big toys: wrecking ball, UFO, tornado, giant foot. Each is a path over time and what it does to the pieces on its way.
// All of it depends only on the tick, the building and the place of the pieces: the same plan falls the same way. They are no charges: no fire.
import { TICK_HZ } from '../contract.js';

const { abs, min, max, sin, cos, sqrt, PI, exp, round, hypot, floor } = Math;
export const TOYS = ['wrecker', 'cat', 'ufo', 'tornado', 'foot', 'duck'];
const GAP = { meteor: 1.4, wrecker: 3.4, cat: 3.8, ufo: 4.2, tornado: 3.6, foot: 5.8 }; // s until the next toy comes: the foot is gone by then
const soft = (t) => { const k = max(0, min(1, t)); return k * k * (3 - 2 * k); };
const towards = (now, want, most) => now + max(-most, min(most, want - now));

/** when each one begins, in seconds after delay 0: one after the other, so that each has its own scene */
export function starts(rocks = []) {
  const kinds = new Set(rocks.map((r) => r.kind)), at = {};
  let wait = kinds.has('wrecker') ? 0 : kinds.has('meteor') || kinds.has('ball') ? GAP.meteor : 0; // the wrecking ball is first: later there is nothing left at its height
  for (const kind of TOYS) if (kinds.has(kind)) { at[kind] = wait; wait += GAP[kind] ?? 0; }
  return at;
}

/** size and path of one toy at this building. at(t): where it is t seconds after its start, before and after too */
export function plot(kind, building) {
  const { grid, members } = building, x0 = grid.x[0], x1 = grid.x.at(-1), z0 = grid.z[0], z1 = grid.z.at(-1), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, H = grid.levels.at(-1), w = x1 - x0, d = z1 - z0, long = max(w, d), short = min(w, d);
  if (kind === 'wrecker') {
    const y = max(4.5, min(H * 0.42, max(26, H * 0.25))), s = max(0, grid.levels.findLastIndex((l) => l < y)), list = members.filter((m) => m.storey === min(s, grid.storeys - 1) && m.charges).map((m) => m.pos[0]).sort((a, b) => a - b);
    const radius = max(2.6, min(4.2, H / 9), H / 22), lanes = [0.5, 0.16, 0.84].map((q) => list[round((list.length - 1) * q)] ?? cx), T = 2.5, home = z1 + radius + 5, big = [radius + 6 + d * 0.3, radius + 6 + d * 0.5, radius + 6 + d * 0.8];
    const rope = max(24, big[2] * 1.3), pivot = y + rope, beats = 3, stand = H > 100 ? x1 + 9 : x0 - 9; // at the high tower the player looks from the other side
    const at = (t) => {
      const n = max(0, min(beats, t / T)), k = min(beats - 1, Math.floor(n)), u = n - k, last = t > T * beats, turn = soft((u - 0.62) / 0.38), next = min(beats - 1, k + 1);
      const x = lanes[k] + (lanes[next] - lanes[k]) * turn + (stand - lanes[2]) * soft((t - T * beats - 0.3) / 2.4), wide = last ? big[2] * exp(-(t - T * beats) * 1.1) : big[k] + (big[next] - big[k]) * turn;
      const out = wide * cos(2 * PI * t / T) * (t < 0 ? 0 : 1) + (t < 0 ? big[0] : 0);
      return [x, pivot - sqrt(rope * rope - out * out), home + out];
    };
    return { kind, radius, at, end: T * beats + 2.8, pivot: (t) => [at(t)[0], pivot, home], base: [stand, 0, home + 17], beat: T };
  }
  if (kind === 'ufo') {
    const radius = max(11, min(24, sqrt(w * w + d * d) / 2 + 2)), high = min(34, max(H * 0.42, 7)), storey = max(0, min(grid.storeys - 1, grid.levels.findIndex((l) => l >= H - high - 0.1) - 1)), lift = 14, y = H + lift + 13;
    const at = (t) => {
      const come = 1 - soft(t / 1.15), go = max(0, t - 5.6), shy = t > 1.15 && t < 5.6 ? sin(t * 5.5) * 0.45 : 0, dip = t > 1 && t < 1.6 ? -sin((t - 1) / 0.6 * PI) * 1.6 : 0;
      return [cx - come * 130 + go * go * 170, y + come * 34 + dip + shy + go * go * 60, cz - come * 90 - go * go * 60];
    };
    return { kind, radius, at, end: 6.7, storey, lift, beam: [1.5, 4.7] }; // the beam: on, off
  }
  if (kind === 'tornado') {
    const radius = max(11, min(26, max(long * 0.5, H * 0.17))), far = w / 2 + 62, over = 3.4, cross = 1.9, end = cross * 2 + over; // s: over the house, and each way
    const at = (t) => { // in from the left behind the house, slowly over it, out to the right in front
      const u = t < cross ? -1 + 0.8 * (t / cross) : t < cross + over ? -0.2 + 0.4 * (t - cross) / over : 0.2 + 0.8 * (t - cross - over) / cross;
      const k = abs(u) < 0.2 ? u / 0.2 * w * 0.42 : (u < 0 ? -1 : 1) * (w * 0.42 + (abs(u) - 0.2) / 0.8 * (far - w * 0.42));
      return [cx + k, 0, cz - k * 0.3 + sin(t * 2.1) * d * 0.16];
    };
    return { kind, radius, at, end, over: [cross * 0.8, cross + over], high: max(34, H * 1.12) };
  }
  if (kind === 'cat') { // it sits behind the house and looks over the roof; the paw comes round the right corner
    const radius = max(3.5, min(9, H * 0.15)), big = max(9, min(34, H * 0.36)), y = min(max(radius + 0.5, H * 0.45), H - radius * 0.5), xRight = x1 + radius * 1.3, xLeft = max(x0 - radius * 1.3, xRight - 66), zc = cz - d * 0.18, back = z0 - big * 1.25, wall = min(...(building.neighbours ?? []).filter((n) => n.x0 > cx && n.z0 < zc + radius && n.z1 > zc - radius).map((n) => n.x0)), near = max(0, xRight + radius - wall); // near: so much closer it lies in the end, not in the house next door. The swipe: at most 66 m in the swipe: 2 m a tick at the most
    const flat = (u) => { const k = max(0, min(1, u)), s = 0.04, F = (x) => x + 0.6 * s * exp(-x / s) - 0.6 * s * exp(-(1 - x) / s); return (F(k) - F(0)) / (F(1) - F(0)); }; // slow at the ends, even in the middle
    const at = (t) => {
      const come = soft(t / 0.9), home = soft((t - 4) / 1.4);
      if (t < 2.8) return [xRight - radius * 2.6 * (1 - come) - radius * 1.1 * flat((t - 1.5) / 0.2) * (1 - flat((t - 1.7) / 0.2)), y, zc + (z0 - radius * 1.3 - zc) * (1 - come)];
      return [xRight + (xLeft - xRight) * flat((t - 2.8) / 0.6) * (1 - home) - near * home, y + sin(home * PI) * radius * 1.5 - (y - radius * 0.8) * home, zc]; // and in the end it lies beside the house
    };
    const head = (t) => [x1 * 0.42, H + big * (0.62 - 1.75 * (1 - soft(t / 0.95))), back];
    return { kind, radius, big, y, depth: d, at, head, shoulder: [x1 * 0.42 + big * 0.85, 0, back + big * 0.35], tall: H + big * 0.2, pat: [1.5, 1.9], swipe: [2.8, 3.4], end: 5.4 };
  }
  if (kind === 'duck') { // as big as a house: down from the sky, three bounces, then it sits beside the rubble
    const radius = max(7, min(15, max(H * 0.26, short * 0.42))), y0 = H + 60, y1 = max(radius, H * 0.55, min(H * 0.72, H - radius * 0.6)), y2 = max(radius, H * 0.2);
    const P1 = [x0 + w * 0.35, y1, cz], P2 = [x0 + w * 0.7, y2, cz], P3 = [cx, radius, cz], P4 = [x0 - radius * 1.5, radius, z0 - radius * 0.3];
    for (const n of building.neighbours ?? []) if (n.x0 < P4[0] + radius && n.x1 > P4[0] - radius && n.z0 < P4[2] + radius * 1.3) P4[2] = min(P4[2], n.z0 - radius * 1.3 - 0.5); // not into the house next door: behind it
    const from = [P1[0] - 14, y0, P1[2] - 14];
    const dist = (a, b) => hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    const t1 = 0.3 + (y0 - y1) / 34, t2 = t1 + max(1.1, dist(P1, P2) / 30), t3 = t2 + max(0.9, dist(P2, P3) / 30), t4 = t3 + max(0.8, dist(P3, P4) / 30), end = t4 + 0.9;
    const mix = (a, b, u) => a.map((v, i) => v + (b[i] - v) * u);
    const bez = (a, c, b, u) => a * (1 - u) * (1 - u) + 2 * u * (1 - u) * c + u * u * b;
    const bezY = (a, b, dur) => min(max(a, b) + max(radius * 0.6, (max(a, b) - min(a, b)) * 0.5), min(a, b) + 27 * dur); // a bounce, but never faster than 54 m/s
    const at = (t) => {
      t = max(0, t);
      if (t < 0.3) { const m = mix(from, P1, soft(t / t1)); return [m[0], y0, m[2]]; }
      if (t <= t1) { const s = (t - 0.3) / (t1 - 0.3), m = mix(from, P1, soft(t / t1)); return [m[0], y0 + (y1 - y0) * (28 * s + 6 * s * s) / 34, m[2]]; }
      if (t <= t2) { const u = (t - t1) / (t2 - t1), k = soft(u); return [mix(P1, P2, k)[0], bez(y1, bezY(y1, y2, t2 - t1), y2, u), mix(P1, P2, k)[2]]; }
      if (t <= t3) { const u = (t - t2) / (t3 - t2), k = soft(u); return [mix(P2, P3, k)[0], bez(y2, bezY(y2, radius, t3 - t2), radius, u), mix(P2, P3, k)[2]]; }
      if (t <= t4) { const u = (t - t3) / (t4 - t3), k = soft(u); return [mix(P3, P4, k)[0], radius + 4 * u * (1 - u) * min(radius * 0.9, 9 * (t4 - t3)), mix(P3, P4, k)[2]]; }
      if (t < end) { const ph = (t - t4) / 0.45; return [P4[0], radius + radius * 0.35 * sin(PI * (ph - floor(ph))), P4[2]]; }
      return P4;
    };
    const lands = [t1, t2, t3, t4];
    const squash = (t) => lands.reduce((k, l) => { const dt = t - l; return dt >= 0 && dt < 0.35 ? max(k, 0.35 * sin(PI * dt / 0.35)) : k; }, 0);
    const turn = (t) => 0.35 - 2 * PI + 2 * PI * soft((t - t1) / (t4 - t1));
    return { kind, radius, at, lands, squash, turn, end, tall: H + 20 };
  }
  // foot: as long as the house, its side to the player where the house is wide
  const length = max(26, min(54, max(long * 1.1, short * 2))), wide = length * 0.42, along = w >= d ? 0 : 1, top = H + 15, fast = 28, a = 62, t1 = fast / a, s1 = fast * t1 / 2, down = top - s1 > 0 ? t1 + (top - s1) / fast : sqrt(2 * top / a), hang = 1.15, land = hang + down, off = land + 1.25;
  const at = (t) => {
    const u = t - hang, fall = u <= 0 ? 0 : u < t1 ? a * u * u / 2 : s1 + fast * (u - t1), up = max(0, t - off);
    return [cx, max(0.35, top + (1 - soft(t / 0.75)) * 70 + (u < 0 && t > 0.75 ? sin((t - 0.75) / 0.4 * PI) * 2.4 : 0) - fall) + up * up * 55, cz];
  };
  return { kind, radius: length / 2, length, wide, along, at, end: off + 1.5, fast, hang, land, off };
}

/** No piece is faster than 30 m/s, and far out they are held back: all of it lands in this town */
export function tame(world) {
  world.forEachRigidBody((b) => {
    if (!b.isDynamic()) return;
    const v = b.linvel(), p = b.translation(), k = min(1, 30 / max(1, sqrt(v.x * v.x + v.y * v.y + v.z * v.z))), far = p.x * p.x + p.z * p.z > 8100 ? 0.94 : 1;
    if (k < 1 || (far < 1 && v.x * v.x + v.z * v.z > 1)) b.setLinvel({ x: v.x * k * far, y: v.y * k, z: v.z * k * far }, true);
  });
}

/** act: { bang(where, reach, speed), drive(fn) } of the whole site */
export function createToys(plans, { RAPIER, world, act, events, BUILDING, ticks, lead }) {
  const from = starts(plans), H = BUILDING.grid.levels.at(-1);
  return TOYS.filter((kind) => kind in from).map((kind) => {
    const o = plot(kind, BUILDING), start = lead + round(from[kind] * TICK_HZ), r = { ...o, start, track: new Float32Array((ticks + 1) * 3), hit: 0, gone: 0 };
    const { at, radius } = o, time = (tick) => (tick - start) / TICK_HZ, end = start + round(o.end * TICK_HZ);
    const say = (tick, type, p, strength, extra) => events.push({ tick, type, x: p[0], y: p[1], z: p[2], strength, body: -1, member: null, storey: 0, ...extra });
    const cue = (tick, what, p) => say(tick, 'toy', p, 1, { toy: kind, what }); // for the sounds: the look needs none of them
    const once = (tick, t) => tick === start + round(t * TICK_HZ);
    const first = (tick) => { r.hit ||= tick; };
    let body = null, last = -99, held = null;
    r.track.set(at(0));
    if (kind === 'wrecker') {
      body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(...at(0)));
      world.createCollider(RAPIER.ColliderDesc.ball(radius).setFriction(0.6), body);
    }
    const doing = {
      wrecker(tick, t, p) {
        const v = abs(p[2] - at(t - 1 / TICK_HZ)[2]) * TICK_HZ;
        for (let k = 0; k < 3; k++) if (once(tick, k * o.beat + 0.08)) cue(tick, 'swing', p);
        const ball = (c, s) => (max(0, abs(c[0] - p[0]) - s[0] / 2) ** 2 + max(0, abs(c[1] - p[1]) - s[1] / 2) ** 2 + max(0, abs(c[2] - p[2]) - s[2] / 2) ** 2 < radius * radius ? 0 : Infinity);
        if (v < 4 || tick - last < 3 || ![act.bang(p, radius + 4.6, 9), act.bang(ball, 1, 0)].some(Boolean)) return;
        if (tick - last > 20) { say(tick, 'impact', p, 1); cue(tick, 'hit', p); }
        last = tick; first(tick);
      },
      ufo(tick, t, p) {
        const [on, off] = o.beam, floor = BUILDING.grid.levels[o.storey];
        if (once(tick, 0.05)) cue(tick, 'come', p);
        if (once(tick, on)) cue(tick, 'beam', p);
        if (once(tick, off)) { cue(tick, 'drop', p); act.drive((c, v, b, key) => (held?.has(key) ? [v.x, -14, v.z] : null)); held = null; } // it does not put it down, it throws it down
        if (once(tick, 5.6)) cue(tick, 'leave', p);
        const under = (x, z, more = 0) => (x - p[0]) ** 2 + (z - p[2]) ** 2 < (radius * 0.92 + more) ** 2;
        if (once(tick, on + 0.25)) {
          // what stands on this floor lets go, all that is above it comes along. Is there no house left, the rubble comes
          const cut = (c, s, b) => (b.storey === o.storey && under(c[0], c[2], b.kind === 'slab' ? 3 : 0) ? 0 : Infinity);
          act.bang(cut, 1, 0);
          held = new Map();
          act.drive((c, v, b, key) => { if (under(c[0], c[2], 4) && c[1] > floor) held.set(key, c[1]); });
          if (held.size < 12) act.drive((c, v, b, key) => { if (under(c[0], c[2])) held.set(key, c[1]); });
          if (held.size) { first(tick); say(tick, 'impact', [p[0], floor + 2, p[2]], 0.6); }
        }
        if (!held || t > off) return;
        const shake = t > off - 0.7 ? sin(t * 60) * 1.6 : 0;
        act.drive((c, v, b, key) => {
          const y = held.get(key);
          if (y === undefined) return null;
          const up = max(-3, min(9, (y + o.lift * (y < floor ? 1.6 : 1) - c[1]) * 1.6)), dx = c[0] - p[0], dz = c[2] - p[2];
          return [towards(v.x, -dz * 0.09 - dx * 0.05 + shake, 0.35), towards(v.y, up, 0.36), towards(v.z, dx * 0.09 - dz * 0.05, 0.35)];
        });
      },
      tornado(tick, t, p) {
        if (once(tick, 0.05)) cue(tick, 'come', p);
        const [a, b] = o.over;
        if (t > a && t < b && tick % 6 === 0) { // it eats the house from the roof down
          const low = H * (1 - soft((t - a) / (b - a) * 1.25)), core = radius * 0.62;
          const near = (c, s) => (c[1] + s[1] / 2 > low && max(0, abs(c[0] - p[0]) - s[0] / 2) ** 2 + max(0, abs(c[2] - p[2]) - s[2] / 2) ** 2 < core * core ? 0 : Infinity);
          if (act.bang(near, 1, 0)) { if (last < 0) cue(tick, 'hit', p); first(tick); if (tick - last > 24) { last = tick; say(tick, 'impact', [p[0], max(1, low), p[2]], 0.5); } }
        }
        act.drive((c, v, piece, key) => {
          const dx = c[0] - p[0], dz = c[2] - p[2], far = sqrt(dx * dx + dz * dz), wide = radius * (0.75 + 0.6 * min(1, c[1] / o.high));
          if (far > wide * 1.25 || far < 0.01) return null;
          const strong = 0.25 + 0.75 * ((key * 7919) % 97) / 97, heavy = piece.mass > 12 ? 0.8 : 1, spin = 17 * strong, inward = (far - wide * 0.55) * 1.3, up = c[1] < o.high * (0.45 + 0.5 * strong) ? 12 * strong * heavy : -2;
          first(tick);
          return [towards(v.x, (-dz * spin - dx * inward) / far, 0.5), towards(v.y, up, 0.42), towards(v.z, (dx * spin - dz * inward) / far, 0.5)];
        });
        if (once(tick, o.end - 0.1)) cue(tick, 'leave', p);
      },
      cat(tick, t, p) {
        if (once(tick, 0.05)) cue(tick, 'come', p);
        if (once(tick, 1.7)) { cue(tick, 'pat', p); if (act.bang(p, radius * 0.7, 1.5)) { first(tick); say(tick, 'impact', p, 0.4); } }
        if (once(tick, 2.8)) cue(tick, 'swipe', p);
        if (once(tick, 4.2)) cue(tick, 'leave', p);
        const [a, b] = o.swipe;
        if (t >= a && t <= b) {
          const zHalf = max(radius, o.depth / 2);
          const inside = (c, s) => (max(0, abs(c[0] - p[0]) - s[0] / 2) ** 2 + max(0, abs(c[1] - p[1]) - s[1] / 2) ** 2 < radius * radius && abs(c[2] - p[2]) - s[2] / 2 < zHalf ? 0 : Infinity);
          first(tick); // the drive works on pieces the wrecking ball has already loosened, even when the bang finds nothing new
          if (act.bang(inside, 1, 0) && tick - last > 20) { last = tick; say(tick, 'impact', p, 0.9); }
          act.drive((c, v, piece) => inside(c, piece.size) ? [towards(v.x, -20, 3), towards(v.y, 2.5, 1), towards(v.z, 0, 0.6)] : null);
        }
      },
      duck(tick, t, p) {
        const [l1, l2, l3, l4] = o.lands;
        if (once(tick, 0.05)) cue(tick, 'come', p);
        for (const l of o.lands) if (once(tick, l)) {
          cue(tick, 'squeak', p); first(tick);
          for (let k = 0; k < 8; k++) say(tick, 'impact', [p[0] + cos(k * PI / 4) * radius, 0.6, p[2] + sin(k * PI / 4) * radius], k % 4 ? 0.6 : 1);
          if (l === l3 || l === l4) act.drive((c, u) => { const dx = c[0] - p[0], dz = c[2] - p[2], far = max(1, sqrt(dx * dx + dz * dz)), k = max(0, 1 - far / (radius * 2.4)); return k ? [u.x + dx / far * 5 * k, u.y + 5 * k, u.z + dz / far * 5 * k] : null; });
        }
        const down = (t >= 0.3 && t < l1) || (t >= (l1 + l2) / 2 && t < l2) || (t >= (l2 + l3) / 2 && t < l3) || (t >= l3 && t < l4);
        if (!down) return;
        const ball = (c, s, reach = radius) => (max(0, abs(c[0] - p[0]) - s[0] / 2) ** 2 + max(0, abs(c[1] - p[1]) - s[1] / 2) ** 2 + max(0, abs(c[2] - p[2]) - s[2] / 2) ** 2 < reach * reach ? 0 : Infinity);
        if (act.bang((c, s) => ball(c, s, radius * 0.8), 1, 0)) first(tick);
        const near = o.lands.some((l) => t < l && l - t < 0.5); // the drive only at the end of the way down
        if (!near) return;
        act.drive((c, v, piece) => {
          if (ball(c, piece.size) !== 0) return null;
          const dx = c[0] - p[0], dz = c[2] - p[2], far = max(1, sqrt(dx * dx + dz * dz));
          return [towards(v.x, dx / far * 9, 3), towards(v.y, -12, 3), towards(v.z, dz / far * 9, 3)];
        });
      },
      foot(tick, t, p) {
        const half = o.along ? [o.wide / 2, o.length / 2] : [o.length / 2, o.wide / 2], v = o.fast;
        if (once(tick, 0.05)) cue(tick, 'come', p);
        if (once(tick, o.hang)) cue(tick, 'stomp', p);
        if (once(tick, o.off)) cue(tick, 'leave', p);
        const under = (c, s) => abs(c[0] - p[0]) - s[0] * 0.3 < half[0] && abs(c[2] - p[2]) - s[2] * 0.3 < half[1] && c[1] + s[1] / 2 > p[1] ? 0 : Infinity;
        if (t > o.hang && t < o.land + 0.1) {
          if (act.bang(under, 1, 0)) { if (!r.hit) say(tick, 'impact', p, 0.9); first(tick); }
          act.drive((c, u, piece) => {
            if (under(c, piece.size) || c[1] < 0.9) return null;
            const dx = c[0] - p[0], dz = c[2] - p[2], far = max(1, sqrt(dx * dx + dz * dz)), out = p[1] < 5 ? 9 : 2;
            return [u.x + dx / far * out * 0.2, min(u.y, -v), u.z + dz / far * out * 0.2];
          });
        }
        if (!once(tick, o.land)) return;
        first(tick); cue(tick, 'land', p);
        for (let k = 0; k < 8; k++) say(tick, 'impact', [p[0] + cos(k * PI / 4) * half[0], 0.6, p[2] + sin(k * PI / 4) * half[1]], k % 4 ? 0.6 : 1);
        act.drive((c, u) => { // the ground jumps, and so does all that lies on it
          const dx = c[0] - p[0], dz = c[2] - p[2], far = max(1, sqrt(dx * dx + dz * dz)), k = max(0, 1 - far / (radius * 2.4));
          return k && under(c, [0, 0, 0]) ? [u.x + dx / far * 5 * k, u.y + 5 * k, u.z + dz / far * 5 * k] : null;
        });
      },
    }[kind];
    r.before = (tick) => { if (body) { const p = at(max(0, time(tick + 1))); body.setNextKinematicTranslation({ x: p[0], y: p[1], z: p[2] }); } };
    r.after = (tick) => {
      const p = at(max(0, time(tick)));
      r.track.set(p, tick * 3);
      if (tick > start && tick <= end) doing(tick, time(tick), p);
      r.over = tick >= end;
    };
    return r;
  });
}
