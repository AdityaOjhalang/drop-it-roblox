// The Wobbly Tower: a tower that must not fall. While it stands it is no stiff block: every storey leans to the side where columns are missing, the lean
// puts weight on the columns over there, and a blast shakes all that stands below it. Plain arithmetic on top of the load rules, no physics engine.
import { TICK_HZ } from '../contract.js';
import { G } from './load.js';
const { abs, max, min, PI, sqrt } = Math;

export const WOBBLE = {
  soft: 10, // how far a storey leans under a one-sided load
  beat: 2.3, damp: 0.16, // s for one swing, and how soon it calms down
  tip: 1, // how much of the lean the columns feel
  jolt: 0.02, calm: 0.45, // a charge: so much more weight for a moment on all columns under it, and how many seconds that takes to fade. The second one in the same moment counts twice, the third three times
  crook: [0.5, 0.3], // m: it was never quite straight: its weight stands so far to the right and to the front
  most: 0.06, // a storey never leans more than this on its feet
};

/** building: as in load.js. shape(s) of the sway: lean[s * 2] to x and z, offset[s * 2]: how far the foot of the storey has moved */
export function createWobble(building, load) {
  const { members, bodies, grid } = building, S = grid.storeys, { levels } = grid, W = 2 * PI / WOBBLE.beat, DT = 1 / TICK_HZ;
  const centre = [(grid.x[0] + grid.x.at(-1)) / 2, (grid.z[0] + grid.z.at(-1)) / 2];
  const on = Array.from({ length: S }, (_, s) => members.map((m, i) => i).filter((i) => members[i].storey === s && members[i].nodes.length));
  const mass = Float64Array.from({ length: S }, (_, s) => bodies.reduce((a, b) => a + (b.storey === s ? b.mass : 0), 0));
  const angle = new Float64Array(S * 2), speed = new Float64Array(S * 2), jolt = new Float64Array(S), lean = new Float64Array((S + 1) * 2), offset = new Float64Array((S + 1) * 2), frame = [];
  const peak = new Float64Array(members.length); // the most every column ever carried
  let most = 0, now = 0, together = 0, last = -99, held = false;
  /** weight above, its middle and the middle of the columns that are left, for every storey */
  function measure() {
    let w = 0, mx = 0, mz = 0;
    for (let s = S - 1; s >= 0; s--) {
      w += mass[s]; mx += mass[s] * (offset[s * 2 + 2] + offset[s * 2]) / 2; mz += mass[s] * (offset[s * 2 + 3] + offset[s * 2 + 1]) / 2;
      let A = 0, x = 0, z = 0, ix = 0, iz = 0;
      for (const m of on[s]) { const a = load.strength(m); A += a; x += a * (members[m].pos[0] - centre[0]); z += a * (members[m].pos[2] - centre[1]); }
      if (!A) { frame[s] = null; continue; }
      x /= A; z /= A;
      for (const m of on[s]) { const a = load.strength(m); ix += a * (members[m].pos[0] - centre[0] - x) ** 2; iz += a * (members[m].pos[2] - centre[1] - z) ** 2; }
      frame[s] = { w, x, z, ix: max(ix, A), iz: max(iz, A), dx: mx / w - offset[s * 2] + WOBBLE.crook[0], dz: mz / w - offset[s * 2 + 1] + WOBBLE.crook[1] }; // dx: how far the weight above stands out over the foot of this storey
    }
  }
  const own = { lean: lean.slice(), offset: offset.slice() }; // how it stands at rest. The house is drawn like that already, so only the rest shows
  const wobble = {
    peak,
    get most() { return most; }, // m: how far the roof stood out at most
    get now() { return now; },
    get held() { return held; },
    get still() { return held || speed.every((v) => abs(v) < 2e-4); },
    /** after load.flow(): what the lean and the last bangs add */
    press() {
      if (held) return;
      for (let s = 0; s < S; s++) {
        const o = frame[s];
        if (o) for (const m of on[s]) if (!load.gone[m]) load.use[m] = max(0, load.use[m] * (1 + jolt[s]) + WOBBLE.tip * o.w * (o.dx * (members[m].pos[0] - centre[0] - o.x) / o.ix + o.dz * (members[m].pos[2] - centre[1] - o.z) / o.iz));
      }
      for (let m = 0; m < peak.length; m++) peak[m] = max(peak[m], load.use[m]);
    },
    bang(storey, tick) { together = tick - last < 12 ? together + 1 : 1; last = tick; for (let s = 0; s <= storey; s++) jolt[s] += WOBBLE.jolt * together; },
    step(calm = false) {
      if (held) return;
      measure();
      for (let s = 0; s < S; s++) {
        jolt[s] *= 1 - DT / WOBBLE.calm;
        const o = frame[s];
        for (const k of [0, 1]) {
          const want = o ? max(-WOBBLE.most, min(WOBBLE.most, WOBBLE.soft * G / 1000 * o.w * (k ? o.dz - o.z : o.dx - o.x) / (k ? o.iz : o.ix))) : 0, i = s * 2 + k;
          speed[i] += ((want - angle[i]) * W * W - 2 * WOBBLE.damp * W * speed[i]) * DT;
          angle[i] += speed[i] * DT;
          lean[i] = angle[i] + (s ? lean[i - 2] : 0);
          offset[i + 2] = offset[i] + lean[i] * (levels[s + 1] - levels[s]);
        }
      }
      if (calm) return;
      now = sqrt((offset[S * 2] - own.offset[S * 2]) ** 2 + (offset[S * 2 + 1] - own.offset[S * 2 + 1]) ** 2); most = max(most, now);
    },
    /** from here on the physics has it */
    hold() { held = true; },
    /** where a piece that still stands is now: out[o] to out[o + 6] */
    place(b, out, o) {
      const s = b.storey, a = lean[s * 2] - own.lean[s * 2], c = lean[s * 2 + 1] - own.lean[s * 2 + 1], up = b.pos[1] - levels[s], n = 1 / sqrt(1 + (a * a + c * c) / 4);
      out[o] = b.pos[0] + offset[s * 2] - own.offset[s * 2] + a * up; out[o + 1] = b.pos[1] - a * (b.pos[0] - centre[0]) - c * (b.pos[2] - centre[1]); out[o + 2] = b.pos[2] + offset[s * 2 + 1] - own.offset[s * 2 + 1] + c * up;
      out[o + 3] = c / 2 * n; out[o + 4] = 0; out[o + 5] = -a / 2 * n; out[o + 6] = n;
    },
  };
  for (let t = 0; t < 1200; t++) wobble.step(true);
  speed.fill(0); own.lean.set(lean); own.offset.set(offset);
  return wobble;
}
