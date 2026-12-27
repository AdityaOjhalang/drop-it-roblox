// What the two new films of the Glass Tower share (onetake.js, blockbuster.js): moments of the fall, each with one place of the camera.
// First step: every moment is one shot in which the camera stands. The path between them comes when the pictures are chosen.
// Pure data, no three.js: same plan, same film.
import { facts, kit } from './director.js';

const { log, max, min, PI, tan } = Math;
const HZ = 60, LEAD = 1, HOLD = 0.4, RAD = PI / 180;

/** moments(f, helpers) -> [{ name, line, tick, pos, at, fov }], in the order of the ticks. opts.looks: other moments, for trying places */
export const stillsOf = (moments) => (run, building, place, opts = {}) => {
  const f = facts(run, building);
  const roof = (tick) => { const p = kit.outline(run, f, min(tick, f.end)).slice(-4); return [0, 1, 2].map((k) => p.reduce((s, v) => s + v[k], 0) / 4); };
  const list = opts.looks ?? moments(f, { run, building, roof, ...kit }), clock = [];
  for (let i = 0; i <= LEAD * HZ; i++) clock.push(0);
  for (let t = 1; t <= f.end; t++) clock.push(t);
  let from = 0;
  const shots = list.map((m) => {
    const t = max(from + HOLD / 2, LEAD + m.tick / HZ), to = t + HOLD / 2, key = [...m.pos, ...m.at, log(tan(m.fov * RAD / 2))], shot = { ...m, from, to, t, keys: [key, key, key] };
    from = to;
    return shot;
  });
  const seconds = max((clock.length - 1) / HZ, from), t = { b0: 0, b1: 0, big: LEAD + f.tick / HZ, land: LEAD + f.land / HZ };
  return { place, clock: Float32Array.from(clock), seconds, shots, rest: [seconds + 1, seconds + 2], facts: f, t, take: 0, short: false, cut: opts.cut, focus: { t: t.big, tick: f.tick, kind: f.kind, storey: f.storey, member: null, at: f.at, size: f.floor * 7 } };
};
