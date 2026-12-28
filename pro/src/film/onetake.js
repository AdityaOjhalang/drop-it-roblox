// ONE TAKE: a drone, no cut. The city with its highest tower; down to the glass and up along a corner of it, floors rushing past; away from it,
// so that the whole tower is there when the charges run; back and down with the fall; low along the avenue with the dust behind; and up
// between the houses to the first view, in which the tower is missing.
// It stays on the sunny side, in front and to the right: over the square and the right avenue, where no house stands.
import { read, runClock, camera, reel, HZ, near, max, min } from './shots.js';

const LEAD = 4.5, MOST = 17.9, CHASE = 3.4, RISE = 3.2; // seconds before the clock of the fall starts, longest film, seconds before the dust, seconds up to the last view
export function plan(run, building, place, { short = false, cut = 'onetake' } = {}) {
  const f = read(run, building), H = f.high, tall = place.aspect < 1, held = f.stands, lead = short ? 0.5 : LEAD;

  // ---------------- the clock: as in life; only where a high rest hangs for seconds it may run faster
  const end = held ? f.end : min(f.end, f.crash.tick + Math.round((CHASE + RISE) * HZ)), quiet = (t) => t > f.b1 + 30 && t < f.crash.tick - 60 && f.roof(t)[1] - f.roof(min(f.end, t + 24))[1] < 3.2;
  // and if that is not enough, what slowly leans goes a little faster too
  const slowly = (t) => t > f.b1 + 20 && t < f.crash.tick - 50;
  let clock, fast = 1;
  do { clock = [...new Array(Math.round(lead * HZ) + 1).fill(0), ...runClock(0, end, (t) => (quiet(t) ? fast : slowly(t) ? 1 + max(0, fast - 1.5) * 0.17 : 1))]; fast += 0.1; } while (clock.length - 1 > MOST * HZ && fast < 7);
  clock.length = min(clock.length, MOST * HZ + 1);
  while (clock.length - 1 < max(short ? 8 : held ? 13.2 : 12.6, held ? lead + f.b1 / HZ + 3.6 + RISE : 0) * HZ) clock.push(min(f.end, clock.at(-1) + 1)); // nothing falls, or it is over soon: the picture stays with what stands there
  const T = (clock.length - 1) / HZ, at = (tick) => { let i = 0; while (i < clock.length - 1 && clock[i] < tick) i++; return i / HZ; }, tickOf = (t) => clock[max(0, min(clock.length - 1, Math.round(t * HZ)))];

  // ---------------- the way
  const C = tall ? [90, H * 0.74, 206] : [97.5, H * 0.7, 200], cityAt = tall ? [4, H * 0.4, 0] : [-6, H * 0.45, 0], wide = tall ? 72 : 64;
  // the whole tower, high enough above the charges to see where they sit: low charges are looked at from above
  const mid = f.waves.reduce((s, w) => s + w.y, 0) / f.waves.length, all = tall ? [52, 84 - mid * 0.12, 138] : [64, 82 - mid * 0.12, 136], allAt = [0, tall ? H * 0.5 : H * 0.53, 0], allFov = tall ? 68 : 67;
  const tHit = held ? at(f.b1) + 3.2 : at(f.crash.tick), tUp = (() => { let t = min(T - RISE, tHit + 4.6); while (!held && t > tHit + 1.2 && f.front('avenue', tickOf(t))[1] > 182) t -= 0.05; return t; })(), tGo = max(lead + 1.7, min(at(f.b1) + 0.2, tHit - 2.6)), tLow = max(tGo + 1.5, tHit - 0.9);
  const list = [];
  if (!short) list.push(
    { t: -1.6, pos: near(C, [30, 60, 40], -0.03), at: cityAt, fov: wide }, { t: -0.2, pos: near(C, [30, 60, 40], 0.03), at: cityAt, fov: wide },
    { t: lead - 2.05, pos: [20, 44, 24], at: [-3, 60, 6], fov: 74 },
    { t: lead - 1.1, pos: [15.5, 84, 21.5], at: [-7, 103, 6], fov: 76 },
  );
  list.push({ t: lead + (short ? -1 : 0.6), pos: near(all, [0, 70, 0], 0.05), at: allAt, fov: allFov }, { t: tGo, pos: all, at: allAt, fov: allFov });
  // down to the avenue with the fall. The eye follows what is left of the house, then the dust that comes; the camera flees before it
  const eye = (t) => { const r = f.roof(tickOf(t)); return [4 + r[0] * 0.4, max(19, r[1] * 0.46), max(-30, r[2] * 0.42)]; };
  const wave = (t) => (held ? 0 : f.front('avenue', tickOf(t))[1]), start = max(118, min(150, 118 + f.crash.z * 0.4));
  list.push({ t: (tGo + tLow) / 2, pos: [64, 38, 128], at: eye((tGo + tLow) / 2), fov: 67 });
  const n = max(2, Math.round((tUp - tLow) / 0.25));
  for (let i = 0; i <= n; i++) { const k = i / n, t = tLow + (tUp - tLow) * k; list.push({ t, pos: [70, 8.6 - 2.4 * k, max(start + 5 * k, min(204, wave(t) + 17))], at: near(eye(t), [60, 13, start - 45], 0.55 * k), fov: tall ? 74 : 70 }); }
  list.push(
    { t: tUp + min(1.5, (T - tUp) * 0.45), pos: [77, 52, 208], at: near(eye(tUp + 1.5), cityAt, 0.45), fov: near([68], [wide], 0.5)[0] },
    { t: T - 0.7, pos: near(C, [80, 90, 210], 0.05), at: near(cityAt, [0, 40, 0], 0.1), fov: wide }, { t: T, pos: C, at: cityAt, fov: wide }, { t: T + 1, pos: C, at: cityAt, fov: wide },
  );
  // on the way up the time runs faster, up to the end of the run: the dust thins and one sees what is left
  if (!held && !short) { const a = Math.round(tUp * HZ), n1 = clock.length - 1 - a, more = f.end - clock.at(-1); if (more > 0) for (let i = 1; i <= n1; i++) clock[a + i] = Math.round(clock[a + i] + more * (i / n1) ** 1.5); }
  const shots = [{ name: 'one take', from: 0, to: T, clear: held ? null : f.crash.tick / HZ + 3, keys: camera(0, T, list, 0.34), shake: 0.35, hear: { wind: 0.25, loud: [1, 0.16, tUp, T - 0.8] } }];
  return reel(f, place, clock, shots, { cut, short, settle: [T - 1.4, T], marks: { lead, go: tGo, low: tLow, hit: tHit, up: tUp } });
}
