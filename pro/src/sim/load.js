// The load rules. Plain arithmetic: no physics engine, no time, no random numbers. This file goes to Roblox as it is.
// Storey by storey from the top: every crossing of two axes (a node) receives the weight from above and hands it down.
import { LOAD } from './tune.js';
const { abs, max, min } = Math;
export const G = 9.81;

/**
 * @param building  building data
 * state (change it from outside, then call flow()):
 *   gone[m]     1: the member no longer carries
 *   weak[m]     share of the strength that is left
 *   press[b]    how heavy body b presses now: 1 at rest, 0 in free fall, more than 1 while it is being stopped
 *   whole(s)    rule "spiral": do all quarters of the turn in storey s still stand? (not a state, call it)
 *   sink[l]     how far a node has come down, l = storey * nodes + node (top of that storey)
 */
export function createLoad(building) {
  const { members, bodies, grid, ring } = building;
  const M = members.length, S = grid.storeys, nz = grid.z.length, N = ring ? ring.nodes : grid.x.length * nz;
  const load = {
    gone: new Uint8Array(M), weak: new Float64Array(M).fill(1), harm: new Float64Array(M),
    press: new Float64Array(bodies.length).fill(1), sink: new Float64Array(S * N),
    carries: new Float64Array(M), use: new Float64Array(M),
    loose: new Uint8Array(S * N), // nothing safe holds this node
    given: new Map(), // node -> the supports that hold it although its own support is gone
    strength, flow, wear,
  };
  const index = new Map(members.map((m, i) => [m.id, i]));
  const stair = members.map((m) => (m.kind === 'core' ? index.get(m.stair) : -1));
  const own = Array.from({ length: S * N }, () => []), floor = Array.from({ length: S }, () => []);
  members.forEach((m, i) => { for (const n of m.nodes) own[m.storey * N + n].push(i); if (m.nodes.length) floor[m.storey].push(i); });
  const near = ring?.near ?? ((a, b) => { // squared distance in bays
    const dx = floorDiv(a) - floorDiv(b), dz = a % nz - b % nz;
    return dx * dx + dz * dz;
  });
  function floorDiv(n) { return (n - n % nz) / nz; }

  // rule "spiral": a turn of the ramp is a chain. It carries only while all its quarters are whole
  const turn = Array.from({ length: S }, (_, s) => members.map((m, i) => i).filter((i) => members[i].kind === 'ramp' && members[i].storey === s));
  load.whole = (s) => s >= 0 && s < S && turn[s].length > 0 && turn[s].every((i) => !load.gone[i]);
  const idle = (i) => load.gone[i] || members[i].kind === 'partition' || members[i].kind === 'ramp' && !load.whole(members[i].storey);

  function strength(i) {
    const m = members[i];
    if (load.gone[i]) return 0;
    const help = stair[i] >= 0 && !load.gone[stair[i]] ? 1 + LOAD.stairHelp : 1;
    return m.strength * load.weak[i] * help;
  }

  function flow() {
    const { gone, press, sink, carries, use, loose, given } = load;
    carries.fill(0); loose.fill(0); given.clear();
    let arrive = new Float64Array(N);
    for (let s = S - 1; s >= 0; s--) {
      for (const b of floorsOf[s]) for (const n of bodies[b].nodes) arrive[n] += bodies[b].mass * press[b] / bodies[b].nodes.length; // a balcony hangs on two crossings, not on four
      const lost = [];
      for (let n = 0; n < N; n++) {
        const l = s * N + n;
        if (building.bare?.[l] && !arrive[n]) continue; // a hall has crossings where nothing ever stood
        // 1. straight down, shared by strength
        let sum = 0;
        for (const m of own[l]) if (!idle(m)) sum += strength(m) / members[m].nodes.length;
        if (sum > 0) {
          for (const m of own[l]) if (!idle(m)) carries[m] += arrive[n] * strength(m) / members[m].nodes.length / sum;
          continue;
        }
        // 2. the support is gone: over to the neighbours, strong ones take more, far ones much less (two bays: a sixteenth)
        const help = [], belt = building.belts?.over[s] >= 0; // close under a belt every support of the storey helps, however far away
        for (const m of floor[s]) {
          if (idle(m)) continue;
          let d = 99, at = 0;
          for (const o of members[m].nodes) if (near(n, o) < d) { d = near(n, o); at = o; }
          if (d > LOAD.reach * LOAD.reach && !belt || abs(sink[l] - sink[s * N + at]) > LOAD.fallApart) continue;
          const w = belt ? strength(m) : strength(m) / (max(d, 0.5) * max(d, 0.5));
          help.push([m, w]); sum += w;
        }
        lost.push([l, help]);
        if (!help.length) { loose[l] = 1; continue; }
        for (const [m, w] of help) carries[m] += arrive[n] * w / sum;
        given.set(l, help.map((h) => h[0]));
      }
      // 3. what a member carries, and its own weight, goes on to the storey below
      arrive = new Float64Array(N);
      for (const m of floor[s]) {
        if (gone[m]) { use[m] = -1; continue; }
        const b = members[m].body;
        const all = carries[m] + bodies[b].mass * press[b];
        use[m] = members[m].kind === 'ramp' && idle(m) ? 0 : carries[m] / strength(m);
        for (const n of members[m].nodes) arrive[n] += all / members[m].nodes.length;
      }
      // the braces of a belt spread the load again: below a cut close under a belt every support gets its usual share
      if (s && lost.length && building.belts?.over[s] >= 0) {
        const share = new Float64Array(N);
        let all = 0, sum = 0;
        for (const m of floor[s - 1]) if (!gone[m] && members[m].kind !== 'partition') for (const n of members[m].nodes) { share[n] += strength(m) / members[m].nodes.length; sum += strength(m) / members[m].nodes.length; }
        for (const v of arrive) all += v;
        if (sum) arrive = share.map((v) => v / sum * all);
      }
      // a gap next to an overloaded support is not safe either
      for (const [l, help] of lost) if (help.some(([m]) => use[m] > 1)) loose[l] = 1;
    }
    for (let i = 0; i < M; i++) if (stair[i] >= 0) use[stair[i]] = gone[stair[i]] ? -1 : min(1, max(0, use[i]) * 0.5);
    return load;
  }
  const floorsOf = Array.from({ length: S }, () => []);
  bodies.forEach((b, i) => { if (b.kind === 'slab') floorsOf[b.storey].push(i); });

  /** Do all supports that are left in a storey stand in one row? Then the building turns on them like a door on its hinge. */
  function oneLine(s) {
    if (ring) { // around a ring: do they stand on one side, on three axes next to each other?
      const axes = [...new Set(floor[s].filter((m) => !idle(m)).flatMap((m) => members[m].nodes.map((n) => n >> 1)))];
      return axes.length > 0 && axes.length <= 3 && axes.some((from) => axes.every((v) => (v - from + ring.axes) % ring.axes < 3));
    }
    let x = -1, z = -1, sameX = true, sameZ = true, count = 0;
    for (const m of floor[s]) {
      if (load.gone[m] || members[m].kind === 'partition') continue;
      for (const n of members[m].nodes) {
        if (count++ === 0) { x = floorDiv(n); z = n % nz; }
        if (floorDiv(n) !== x) sameX = false;
        if (n % nz !== z) sameZ = false;
      }
    }
    return count > 1 && (sameX || sameZ);
  }

  /** Over 100 % a member wears out. Returns the ones that give way in this step. feel(m): share of the wear that reaches it */
  function wear(dt, feel = null) {
    const out = [], line = Array.from({ length: S }, (_, s) => oneLine(s));
    for (let i = 0; i < M; i++) {
      if (load.gone[i] || load.use[i] <= 1) continue;
      load.harm[i] += dt * min((load.use[i] - 1) / LOAD.crush, 1 / LOAD.quickest) / (line[members[i].storey] ? building.hinge ?? LOAD.hinge : 1) * (feel ? feel(i) : 1);
      if (load.harm[i] >= 1) out.push(i);
    }
    return out;
  }
  return load;
}
