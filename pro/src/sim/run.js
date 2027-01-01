import RAPIER from '@dimforge/rapier3d-deterministic-compat';
import { POSE_STRIDE, TICK_HZ } from '../contract.js';
import { getBuilding } from './building.js';
import { explain } from './explain.js';
import { explainDrum } from './explain-drum.js';
import { explainStreet } from './explain-street.js';
import { explainTowers, towerLog } from './explain-towers.js';
import { explainTheatre } from './explain-theatre.js';
import { explainGolf, explainWobble } from './explain-task.js';
import { createFront } from './front.js';
import { createBall, golfGround } from './golf.js';
import { createRocks, waitOf } from './rocks.js';
import { tame } from './toys.js';
import { G } from './load.js';
import { checkPlan, prepared } from './plan.js';
import { KNOCK, LOAD, PHYS } from './tune.js';
import { createWobble } from './wobble.js';

// Everything stands still (fixed bodies) until the load rules say that something is loose. Then all pieces above that
// storey become moving bodies, tied together by joints that bend at a set force and tear at a set angle.
// The physics only tells the load rules three things back: how hard floors are being stopped, how far they sank,
// and which columns lean too much.
// createRun owns the world, the ground, the neighbours and the clock; createHouse is one building in it. In a street the
// houses know nothing of each other: they only meet as bodies, and the load rules feel that (rule "knock").
// A building with `front` has a wall that must stay (front.js): its own pieces, ties and props in the same world.

const DT = 1 / TICK_HZ, LEAD = 30; // half a second of standing before delay 0
const { abs, imul, max, min, sqrt, floor } = Math;
const ANG = [RAPIER.JointAxis.AngX, RAPIER.JointAxis.AngY, RAPIER.JointAxis.AngZ];
const halfCos = { 40: 0.93969262, 45: 0.92387953, 50: 0.90630779, 60: 0.8660254, 70: 0.81915204, 80: 0.76604444, 90: 0.70710678 };

let loading = null, ready = false;
export function loadSim() {
  loading ??= RAPIER.init().then(() => { ready = true; });
  return loading;
}

function turn(q, k, x, y, z, out) { // rotate a vector by the quaternion stored at q[k..k+3]
  const qx = q[k], qy = q[k + 1], qz = q[k + 2], qw = q[k + 3];
  const tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x);
  out.x = x + qw * tx + qy * tz - qz * ty;
  out.y = y + qw * ty + qz * tx - qx * tz;
  out.z = z + qw * tz + qx * ty - qy * tx;
  return out;
}

/** One building in the world of createRun: its pieces, joints and load. All its numbers start at 0; bodies0 and members0 say where they stand in the lists of the street. */
function createHouse(BUILDING, { plan, world, hits, poses, uses, stride, many, events, changes, owner, lastCharge, chain, wall, ghost, bang }) {
  const { members, bodies, grid, ring, spiral, number = 0, members0 = 0, bodies0 = 0 } = BUILDING, memberIndex = (id) => BUILDING.index.get(id);
  const ties = { bend: PHYS.bend, bendColumn: PHYS.bendColumn, bendCore: PHYS.bendCore, barTime: PHYS.barTime, rubble: 1, thud: 0, calm: 90, drag: 0, most: Infinity, shakeHigh: chain ? Infinity : LOAD.shakeHigh, ...BUILDING.ties }; // the light houses of a street do not shake the ground
  if (chain && plan.chaos) ties.most = Infinity; // in chaos mode the pieces of a row fly as far as those of any house
  const B = bodies.length, M = members.length, S = grid.storeys, levels = grid.levels, first = bodies0 * POSE_STRIDE;
  const NZ = grid.z.length, NODES = ring ? ring.nodes : grid.x.length * NZ;
  const wide = [grid.x.at(-1) - grid.x[0], grid.z.at(-1) - grid.z[0]], bay = ring?.bay ?? [wide[0] / (grid.x.length - 1), wide[1] / (NZ - 1)];
  const centre = [(grid.x[0] + grid.x.at(-1)) / 2, (grid.z[0] + grid.z.at(-1)) / 2], load = prepared(plan, BUILDING), wobble = BUILDING.wobble && createWobble(BUILDING, load);

  // the order of the entries in the plan must not matter
  const charges = (plan.charges ?? []).filter((c) => BUILDING.index.has(c.id)).map((c) => ({ m: memberIndex(c.id), type: c.type, tick: LEAD + Math.round(c.delay * 10) * 6 }))
    .sort((a, b) => a.tick - b.tick || a.m - b.m || (a.type < b.type ? -1 : 1));

  const bits = new Uint32Array(poses.buffer), log = []; // log: raw facts for the explanation
  let tick = 0, hash = 0x811c9dc5 | 0;

  // --- pieces -------------------------------------------------------------------------------
  const moving = new Uint8Array(B), absent = new Uint8Array(B);
  const vel = new Float64Array(B * 3), old = new Float64Array(B * 3), spin = new Float64Array(B);
  const rigid = [], shells = [];
  // a part with a hull is any convex shape: its corners, x y z, from its middle
  const box = (p, size, hull) => (hull ? RAPIER.ColliderDesc.convexHull(new Float32Array(hull)) : RAPIER.ColliderDesc.cuboid(size[0] / 2, size[1] / 2, size[2] / 2)).setTranslation(p[0], p[1], p[2]).setFriction(PHYS.friction).setRestitution(0);
  function shell(p, size, density, i) {
    const desc = box(p, size).setDensity(density);
    if (!chain && !wall) return world.createCollider(desc, rigid[i]);
    const c = world.createCollider(desc.setActiveEvents(RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS).setContactForceEventThreshold(KNOCK.least), rigid[i]);
    owner.set(c.handle, [number, i]);
    if (ghost) c.setCollisionGroups((1 << number) << 16 | 1 << number);
    return c;
  }
  bodies.forEach((b, i) => {
    const m = b.member === null ? -1 : memberIndex(b.member);
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(b.pos[0], b.pos[1], b.pos[2]).setAngularDamping(0.15));
    rigid.push(body);
    if (m >= 0 && b.kind !== 'core' && load.gone[m]) { absent[i] = 1; shells.push([]); body.setTranslation({ x: b.pos[0], y: -50, z: b.pos[2] }, false); changes.push({ tick: 0, body: bodies0 + i, parts: [], brokenFaces: [] }); return; }
    const volume = b.parts.reduce((v, p) => v + p.size[0] * p.size[1] * p.size[2], 0);
    if (ring) { shells.push(b.parts.map((p) => world.createCollider(box(p.pos, b.kind === 'column' ? [p.size[0], p.size[1] - 0.1, p.size[2]] : p.size, p.hull).setMass(b.mass / b.parts.length), body))); return; }
    shells.push(b.parts.map((p) => shell(p.pos, b.kind === 'column' ? [p.size[0], p.size[1] - 0.1, p.size[2]] : p.size, b.mass / volume, i)));
  });

  // --- joints -------------------------------------------------------------------------------
  const joints = []; // {a, b, at, joint, alive, node, storey}
  const jointsOf = Array.from({ length: B }, () => []);
  const local = (i, at) => ({ x: at[0] - bodies[i].pos[0], y: at[1] - bodies[i].pos[1], z: at[2] - bodies[i].pos[2] });
  function tie(a, b, at, limit, storey, node) {
    const joint = world.createImpulseJoint(RAPIER.JointData.spherical(local(a, at), local(b, at)), rigid[a], rigid[b], false);
    joint.setContactsEnabled(false);
    for (const axis of ANG) {
      joint.rawSet.jointConfigureMotorVelocity(joint.handle, axis, 0, PHYS.stiff); // Rapier 0.21 returns a joint class without motors
      joint.rawSet.jointSetMotorMaxForce(joint.handle, axis, limit);
    }
    const j = { a, b, at, joint, limit, alive: true, storey, node, la: local(a, at), lb: local(b, at), cos: halfCos[bodies[a].kind === 'slab' || bodies[b].kind === 'slab' ? PHYS.tearAngle : PHYS.tearColumn], bent: false };
    joints.push(j); jointsOf[a].push(j); jointsOf[b].push(j);
    return j;
  }
  /** Rule "spiral": a joint that does not bend. It goes with its turn (see smash) or tears. */
  function stiff(a, b, at, storey) {
    const none = { x: 0, y: 0, z: 0, w: 1 }, joint = world.createImpulseJoint(RAPIER.JointData.fixed(local(a, at), none, local(b, at), none), rigid[a], rigid[b], false);
    joint.setContactsEnabled(false);
    const j = { a, b, at, joint, limit: 0, alive: true, storey, node: -1, la: local(a, at), lb: local(b, at), cos: halfCos[PHYS.tearColumn], bent: 1 };
    joints.push(j); jointsOf[a].push(j); jointsOf[b].push(j);
  }
  const nodeAt = (l) => { const n = l % NODES, s = (l - n) / NODES; if (ring) { const p = ring.nodeAt(n); return [p[0], levels[s + 1], p[2]]; } return [grid.x[(n - n % NZ) / NZ], levels[s + 1], grid.z[n % NZ]]; };
  const nodeBodies = Array.from({ length: S * NODES }, () => []); // pieces that meet at the top of a storey
  bodies.forEach((b, i) => {
    if (absent[i]) return;
    if (b.holds) for (const n of b.nodes) {
      nodeBodies[b.storey * NODES + n].push(i);
      if (b.storey) nodeBodies[(b.storey - 1) * NODES + n].push(i);
    }
    if (b.kind === 'slab') for (const n of b.nodes) nodeBodies[b.storey * NODES + n].push(i);
  });
  const rank = (i) => ({ core: 0, column: 1, wall: 1, ramp: 2, slab: 2 })[bodies[i].kind];
  /** Tie all pieces at a node to one of them. Called again when that one is smashed: floors and the columns above hold on to each other. */
  function tieNode(l, without = -1) {
    const s = (l - l % NODES) / NODES, list = nodeBodies[l].filter((i) => i !== without && !smashed[i] && (without < 0 || !cutOff.has(i * 1000 + l)));
    if (list.length < 2) return;
    list.sort((a, b) => rank(a) - rank(b) || bodies[a].storey - bodies[b].storey || a - b);
    const [master] = list;
    for (const i of list.slice(1)) {
      const both = bodies[i].kind === 'core' && bodies[master].kind === 'core';
      tie(master, i, nodeAt(l), both ? ties.bendCore : bodies[i].kind === 'column' ? ties.bendColumn : ties.bend, s, l);
    }
  }
  const smashed = new Uint8Array(B), cutOff = new Set();
  for (let l = 0; l < S * NODES; l++) tieNode(l);
  bodies.forEach((b, i) => { // feet, walls and the two halves of the core
    if (absent[i]) return;
    if (b.kind === 'ramp') { // quarter to quarter all the way up, and with a bridge to the floor above. Stiff as long as the turn is whole
      if (!load.whole(b.storey)) return;
      const next = bodies.findIndex((o) => o.kind === 'ramp' && o.storey * 4 + o.quarter === b.storey * 4 + b.quarter + 1), up = b.storey + (b.quarter === 3 ? 1 : 0);
      if (next >= 0 && load.whole(bodies[next].storey)) stiff(i, next, spiral.joint((b.quarter + 1) % 4, up), b.storey);
      stiff(i, bodies.findIndex((o) => o.kind === 'slab' && o.storey === b.storey && o.axis === b.axis), spiral.bridge(b.quarter, b.storey + 1), b.storey);
      return;
    }
    if (!b.holds && b.kind !== 'slab') {
      const under = bodies.findIndex((o) => o.kind === 'slab' && o.storey === b.storey - 1 && o.nodes.includes(b.nodes[0]) && o.nodes.includes(b.nodes[1]));
      if (under >= 0) tie(under, i, [b.pos[0], levels[b.storey], b.pos[2]], 150, b.storey - 1, -1);
    }
    if (b.mate !== undefined) for (const n of b.nodes) tie(b.mate, i, [nodeAt(n)[0], levels[b.storey + 1], (b.pos[2] + bodies[b.mate].pos[2]) / 2], ties.bendCore, b.storey, -1);
  });

  const at = { x: 0, y: 0, z: 0 }, at2 = { x: 0, y: 0, z: 0 };
  const P = (i) => tick * stride + first + i * POSE_STRIDE;
  const emit = (type, i, strength, member = null, storey = i >= 0 ? bodies[i].storey : 0, pos = null) => {
    const p = pos ?? (i >= 0 ? [poses[P(i)], poses[P(i) + 1], poses[P(i) + 2]] : [0, 0, 0]);
    events.push({ tick, type, x: p[0], y: p[1], z: p[2], strength: max(0, min(1, strength)), body: i < 0 ? i : bodies0 + i, member, storey });
  };

  // --- things that happen -------------------------------------------------------------------
  const wake = (i) => { if (!moving[i] && !absent[i]) { moving[i] = 1; if (wobble) lend(i); rigid[i].setBodyType(RAPIER.RigidBodyType.Dynamic, true); } };
  /** a piece of the wobbly tower leaves its storey where it is now, as fast as that swings */
  function lend(i) {
    const p = P(i), o = p - stride, v = (k) => (tick ? (poses[p + k] - poses[o + k]) * TICK_HZ : 0);
    rigid[i].setTranslation({ x: poses[p], y: poses[p + 1], z: poses[p + 2] }, false); rigid[i].setRotation({ x: poses[p + 3], y: poses[p + 4], z: poses[p + 5], w: poses[p + 6] }, false);
    if (!wobble.held) thrown.push([i, v(0), v(2)]);
  }
  let released = S; // everything above this storey moves
  const cut = new Uint8Array(S); // storeys that let go before a lower one did
  function release(s) {
    if (s >= released) return;
    bodies.forEach((b, i) => { if (b.storey > s || (b.storey === s && b.kind === 'slab')) wake(i); });
    released = s; cut[s] = 1;
    if (wobble && !wobble.held) { bodies.forEach((b, i) => { if (!moving[i] && !absent[i]) lend(i); }); wobble.hold(); }
    emit('release', -1, 1, null, s, [centre[0], levels[s + 1], centre[1]]);
    log.push({ type: 'release', tick, storey: s });
    if (chain) give(s);
  }

  function drop(j) {
    if (!j.alive) return;
    j.alive = false;
    world.removeImpulseJoint(j.joint, true);
  }

  /** A member is out: only a lump is left, and what met at its ends holds on to each other. */
  function smash(m, how) {
    if (smashed[members[m].body]) return;
    load.gone[m] = 1;
    if (how !== 'crushed') count(m, how === 'blast');
    const i = members[m].body, b = bodies[i];
    log.push({ type: how, tick, member: m, use: load.use[m], drop: load.sink[b.storey * NODES + b.nodes[0]] });
    wake(i);
    smashed[i] = 1;
    for (const j of jointsOf[i]) drop(j);
    if (b.kind === 'ramp') bodies.forEach((o, k) => { if (o.kind === 'ramp' && o.storey === b.storey) for (const j of jointsOf[k]) drop(j); }); // rule "spiral": one quarter gone, the whole turn lets go
    if (b.holds) for (const n of b.nodes) {
      tieNode(b.storey * NODES + n, i);
      if (b.storey) tieNode((b.storey - 1) * NODES + n, i);
    }
    const parts = b.parts.map((p) => ({ pos: [p.pos[0], p.pos[1] - p.size[1] * (1 - PHYS.lump) * 0.3, p.pos[2]], size: [p.size[0] * 0.95, p.size[1] * PHYS.lump, p.size[2] * 0.95] }));
    for (const c of shells[i]) { owner.delete(c.handle); world.removeCollider(c, true); }
    const volume = parts.reduce((v, p) => v + p.size[0] * p.size[1] * p.size[2], 0);
    shells[i] = parts.map((p) => shell(p.pos, p.size, b.mass / volume, i));
    brace(m);
    changes.push({ tick, body: bodies0 + i, parts, brokenFaces: b.kind === 'column' ? ['y+', 'y-'] : ['y+', 'y-', 'x-', 'x+'] });
  }

  /** Rule "belt", braces: close under a belt big braces run beside the columns. They keep the floors in place as long as one support of the storey is left. */
  const braces = Array.from({ length: S }, () => []);
  function brace(m) {
    const { storey: s, nodes } = members[m];
    if (!s || !(BUILDING.belts?.over[s] >= 0)) return;
    if (members.every((o, i) => o.storey !== s || !o.nodes.length || load.gone[i])) { for (const j of braces[s]) drop(j); return; }
    for (const n of nodes) for (const a of nodeBodies[s * NODES + n]) for (const b of nodeBodies[(s - 1) * NODES + n]) {
      if (bodies[a].kind !== 'slab' || bodies[b].kind !== 'slab' || bodies[a].pos[0] !== bodies[b].pos[0] || bodies[a].pos[2] !== bodies[b].pos[2]) continue;
      braces[s].push(tie(a, b, [nodeAt(s * NODES + n)[0], (levels[s] + levels[s + 1]) / 2, nodeAt(s * NODES + n)[2]], ties.bendCore, s, -1));
    }
  }

  /** Rule "brittle": a partition carries nothing and holds nothing up. It breaks as soon as the supports at one of its ends are gone, or its room is skewed or squeezed. */
  const brittle = members.map((m, i) => i).filter((i) => members[i].kind === 'partition');
  const ends = brittle.map((m) => members[m].nodes.map((n) => members.map((o, i) => i).filter((i) => members[i].storey === members[m].storey && members[i].kind !== 'partition' && members[i].nodes.includes(n))));
  function crumble() {
    for (const [k, m] of brittle.entries()) {
      if (load.gone[m]) continue;
      const s = members[m].storey, [a, b] = members[m].nodes.map((n) => s * NODES + n), { sink } = load, under = (l) => (s ? sink[l - NODES] : 0);
      if (ends[k].some((list) => list.length && list.every((i) => load.gone[i])) || abs(sink[a] - sink[b]) > LOAD.brittle || max(sink[a] - under(a), sink[b] - under(b)) > 2 * LOAD.brittle) smash(m, 'crushed');
    }
  }

  /** Rule "brick": a carrying brick wall is only laid stones. It falls apart when it leans too much, or when the floor over or under it turns away from it. */
  const laid = members.map((m, i) => i).filter((i) => members[i].kind === 'wall' && bodies[members[i].body].holds);
  const plates = laid.map((m) => bodies.map((b, i) => i).filter((i) => bodies[i].kind === 'slab' && (bodies[i].storey === members[m].storey || bodies[i].storey === members[m].storey - 1) && members[m].nodes.every((n) => bodies[i].nodes.includes(n))));
  const upright = (i) => { const p = P(i); return [2 * (poses[p + 3] * poses[p + 4] - poses[p + 6] * poses[p + 5]), 1 - 2 * (poses[p + 3] * poses[p + 3] + poses[p + 5] * poses[p + 5]), 2 * (poses[p + 4] * poses[p + 5] + poses[p + 6] * poses[p + 3])]; };
  function unlay() {
    for (const [k, m] of laid.entries()) {
      const i = members[m].body;
      if (smashed[i] || !moving[i]) continue;
      const a = upright(i);
      if (a[1] < LOAD.brickLean || plates[k].some((o) => { const b = upright(o); return a[0] * b[0] + a[1] * b[1] + a[2] * b[2] < LOAD.brickSkew; })) smash(m, 'crushed');
    }
  }

  const hurt = new Float64Array(M);
  /** Chaos mode: everything within `reach` metres breaks or flies. Returns false when nothing of this house is there.
   *  where: a point, or a function (place, size, body) that says how far away a piece is; then nothing flies */
  function burstAt(where, reach, speed, how = 'blast') {
    const zone = typeof where === 'function', [x, y, z] = zone ? [0, 0, 0] : where;
    const d = zone ? bodies.map((b, i) => (absent[i] ? Infinity : where(placeOf(i), b.size, b))) : bodies.map((b, i) => { const p = P(i), [sx, sy, sz] = b.size, away = (v, half) => max(0, abs(v) - half); return absent[i] ? Infinity : sqrt(away(poses[p] - x, sx / 2) ** 2 + away(poses[p + 1] - y, sy / 2) ** 2 + away(poses[p + 2] - z, sz / 2) ** 2); });
    const near = members.map((m, i) => i).filter((i) => !smashed[members[i].body] && d[members[i].body] < reach * 0.45);
    for (const m of near) smash(m, how);
    let low = S;
    bodies.forEach((b, i) => { if (b.kind === 'slab' && d[i] < reach * 0.3 && !moving[i]) low = min(low, b.storey); });
    if (low < S) release(low);
    let any = near.length > 0 || low < S;
    if (zone) return any;
    bodies.forEach((b, i) => {
      if (!moving[i] || d[i] >= reach) return;
      any = true;
      const p = P(i), dx = poses[p] - x, dy = poses[p + 1] - y + 1.5, dz = poses[p + 2] - z, far = max(0.5, sqrt(dx * dx + dy * dy + dz * dz)), v = speed * (1 - d[i] / reach) * b.mass / far;
      rigid[i].applyImpulse({ x: dx * v, y: dy * v, z: dz * v }, true);
      const l = rigid[i].linvel(), all = sqrt(l.x * l.x + l.y * l.y + l.z * l.z);
      if (all > 30) rigid[i].setLinvel({ x: l.x / all * 30, y: l.y / all * 30, z: l.z / all * 30 }, true); // many bangs at once: it still lands in this town
    });
    return any;
  }

  const placeOf = (i) => { const p = P(i); return [poses[p], poses[p + 1], poses[p + 2]]; };
  /** Chaos mode: fn (place, speed, body, number) gives a loose piece a new speed [x, y, z], or null */
  function drive(fn) {
    for (let i = 0; i < B; i++) {
      if (!moving[i] || absent[i]) continue;
      const v = fn(placeOf(i), rigid[i].linvel(), bodies[i], bodies0 + i);
      if (!v) continue;
      rigid[i].setLinvel({ x: v[0], y: v[1], z: v[2] }, true);
    }
  }

  function fire(c) {
    const m = members[c.m], i = m.body;
    emit('blast', i, 1, m.id);
    wobble?.bang(m.storey, tick);
    if (c.type === 'mega') { events.at(-1).boost = 2.4; log.push({ type: 'boom', tick, member: c.m }); hurt[c.m] = 9; bang(m.pos, 15, 16); return; }
    log.push({ type: 'boom', tick, member: c.m });
    if (load.gone[c.m]) { log.push({ type: 'wasted', tick, member: c.m }); return; }
    hurt[c.m] += 1;
    const need = load.weak[c.m] < 1 && m.kind !== 'ramp' ? 1 : m.charges;
    if (hurt[c.m] >= need) smash(c.m, 'blast');
    else { load.weak[c.m] *= 0.75; log.push({ type: 'held', tick, member: c.m }); }
    if (c.type !== 'push') return;
    // the push shakes the neighbours and shoves the floors above away from itself
    const x = m.pos[0], z = m.pos[2];
    members.forEach((o, k) => {
      const dx = (o.pos[0] - x) / bay[0], dz = (o.pos[2] - z) / bay[1], d = dx * dx + dz * dz; // in bays
      if (o.storey === m.storey && k !== c.m && d < 2.2) load.weak[k] *= 1 - LOAD.shake;
    });
    pushes.push({ x, z, storey: m.storey, until: tick + 60, done: new Uint8Array(B) });
  }
  const pushes = [];
  function shove() {
    for (const p of pushes) if (tick <= p.until) bodies.forEach((b, i) => {
      if (!moving[i] || p.done[i] || b.kind !== 'slab' || b.storey < p.storey || b.storey > p.storey + 1) return;
      const dx = b.pos[0] - p.x, dz = b.pos[2] - p.z, d = sqrt(dx * dx + dz * dz);
      if (d > 0.9 * (bay[0] + bay[1]) || d < 0.1) return;
      p.done[i] = 1;
      const v = PHYS.push * b.mass / d;
      rigid[i].applyImpulse({ x: dx * v, y: 0, z: dz * v }, true);
    });
  }

  // --- one tick -----------------------------------------------------------------------------
  /** Rule "all at once": a storey whose supports go in the same moment lands flat. Nothing pulls the ends in, so close over it they tear off and fall outwards.
   *  Higher up the floors still tie the block together: it comes down in one piece. A high block that lands like this shakes the ground: the houses next door crack. */
  function burst(s) {
    let k = -1;
    for (let l = 0; l < S; l++) if (together[l] > LOAD.together && !flat[l] && s > l) k = l;
    if (k < 0) return;
    flat[k] = 1;
    const speed = PHYS.burst * (together[k] - LOAD.together) / (1 - LOAD.together);
    log.push({ type: 'burst', tick, storey: k, share: together[k] });
    emit('burst', -1, 1, null, k, [centre[0], levels[k + 1], centre[1]]);
    let to = max(s, k + 1); // the highest storey that tears
    while (to + 1 < S && levels[to + 2] - levels[s + 1] <= LOAD.burstFloors * grid.height + 0.01) to++;
    if (ring) { // a ring bursts between its axes, outwards all around
      for (const j of joints) if (j.alive && j.node >= 0 && j.storey <= to && bodies[j.a].axis !== bodies[j.b].axis) { drop(j); cutOff.add(j.a * 1000 + j.node); cutOff.add(j.b * 1000 + j.node); }
      bodies.forEach((b, i) => { if (moving[i] && !smashed[i] && b.storey > k && b.storey <= to && b.kind !== 'ramp') { const f = speed * (0.4 + (b.storey - k) / 6), d = sqrt(b.pos[0] * b.pos[0] + b.pos[2] * b.pos[2]); thrown.push([i, b.pos[0] / d * f, b.pos[2] / d * f]); } });
      quake(k);
      return;
    }
    const long = wide[0] >= wide[1] ? 0 : 1;
    const end = (i) => bodies[i].kind !== 'core' && bodies[i].storey > k && abs(bodies[i].pos[long * 2] - centre[long]) > wide[long] / 2 - bay[long] * 0.7;
    for (const j of joints) if (j.alive && j.node >= 0 && j.storey <= to && end(j.a) !== end(j.b)) { drop(j); cutOff.add(j.a * 1000 + j.node); cutOff.add(j.b * 1000 + j.node); }
    bodies.forEach((b, i) => { if (moving[i] && !smashed[i] && b.storey > k && b.storey <= to) { const f = speed * (0.4 + (b.storey - k) / 6); const along = (end(i) ? 1 : 0.2) * (b.pos[long * 2] < centre[long] ? -f : f), across = (b.pos[2 - long * 2] - centre[1 - long]) / wide[1 - long] * f * 0.8; thrown.push(long ? [i, across, along] : [i, along, across]); } });
    quake(k);
  }
  function quake(k) {
    if (levels[S] - levels[k + 1] < ties.shakeHigh) return;
    if (!BUILDING.golf) for (const n of hits) if (n.hit < 0.2 && max(n.x0 - grid.x.at(-1), grid.x[0] - n.x1, n.z0 - grid.z.at(-1), grid.z[0] - n.z1) < LOAD.shakeFar) { n.hit = 0.2; if (!n.tick) { n.tick = tick; n.first = -1; n.shaken = k; } }
  }
  const together = new Float64Array(S), flat = new Uint8Array(S), thrown = [];
  const supports = members.filter((m) => m.storey === 0 && m.kind !== 'partition' && m.kind !== 'stair' && m.kind !== 'ramp').length; // a turn is no support of its own in these counts
  const small = chain || wall ? max(1, KNOCK.usual / supports) : 1; // a slim house has few supports, each one counts more
  const lost = Array.from({ length: S }, () => []);
  /** Rule "pull": every support that goes lets the floors above swing towards the side that went before it. High floors swing more. */
  function pull(d) {
    // what went in the last fifth of a second is still in the way: it pulls nothing
    const c = { n: 0, x: 0, z: 0 };
    for (const g of gap[d.storey]) if (g.tick <= tick - 12) { c.n++; c.x += g.x; c.z += g.z; }
    if (c.n && released <= d.storey) {
      const x = (c.x / c.n - d.pos[0]) / wide[0], z = (c.z / c.n - d.pos[2]) / wide[1];
      bodies.forEach((b, i) => { if (moving[i] && b.storey > d.storey) { const f = small * PHYS.pull * (b.storey - d.storey) / S; thrown.push([i, x * f, z * f]); } });
      swing.x += small * x; swing.z += small * z;
    }
    gap[d.storey].push({ tick, x: d.pos[0], z: d.pos[2] });
  }
  const swing = { x: 0, z: 0 }; // how one-sided the order was, in building widths
  const gap = Array.from({ length: S }, () => []);
  /** Which share of the supports of a storey went within a quarter second? Only what the plan and the load rules did counts. */
  function count(m, fired) {
    const d = members[m], s = d.storey;
    if (d.kind === 'ramp' && s < released) together[s] = max(together[s], lost[s].length / supports); // the turn held the storey up until now, so all its columns that are gone let go in this moment
    if (d.kind === 'partition' || d.kind === 'stair' || d.kind === 'ramp' || moving[d.body] && s > released && !(BUILDING.belts && fired && cut[s])) return; // with belts: the charges of a storey that let go by itself stay the cut of its section, also when a lower one follows
    lost[s].push(tick);
    pull(d);
    together[s] = max(together[s], lost[s].filter((t) => t > tick - 15).length / supports);
  }
  /** Rule "belt": a collapse eats its way only through a section that lost a storey of its own, more than a few floors under the belt. Elsewhere the belt holds the section together and takes the knock. */
  const { belts } = BUILDING, open = new Uint8Array(S);
  const feels = (s) => {
    // rule "spiral": two or more turns in a row lock their floors and take the knock. One turn alone, loose at both ends, takes little
    if (spiral && load.whole(s)) return load.whole(s - 1) || load.whole(s + 1) ? spiral.feel.chain : spiral.feel.single;
    if (!belts) return BUILDING.sturdy ?? 1; // sturdy: made of thick pieces, a landing breaks less of it
    const k = belts.section[s];
    if (!open[k] && belts.section.some((o, l) => o === k && belts.over[l] < 0 && lost[l].length > supports * belts.share)) { open[k] = 1; log.push({ type: 'open', tick, section: k }); }
    return open[k] ? 1 : belts.feel;
  };
  // in a high hall a column carries the next column, not a floor
  const plated = (d) => d.nodes.some((l) => nodeBodies[d.storey * NODES + l].some((i) => bodies[i].kind === 'slab'));
  const rides = BUILDING.bare ? (d, i) => bodies[i].kind === 'slab' || bodies[i].storey > d.storey && !smashed[i] && !plated(d) : (d, i) => bodies[i].kind === 'slab';
  const was = new Float64Array(B);
  /** A floor was stopped hard: that wears the columns below it, the more they carry the more. */
  function land() {
    const broken = [];
    // a building that lost one side first and leans rolls over that edge instead of being squeezed: at 11 degrees only a small part of the hit counts
    const oneSided = min(1, max(0, sqrt(swing.x * swing.x + swing.z * swing.z) - 1) / LOAD.oneSided);
    for (let m = 0; m < M; m++) {
      const d = members[m];
      if (load.gone[m] || d.kind === 'stair' || d.kind === 'partition' || d.kind === 'ramp' && !load.whole(d.storey)) continue;
      let stop = 0, n = 0;
      for (const l of d.nodes) for (const i of nodeBodies[d.storey * NODES + l]) if (rides(d, i) && moving[i]) { stop += max(0, vel[i * 3 + 1] - old[i * 3 + 1] - 0.4); n++; }
      if (!n) continue;
      // an untouched core that carries little (high up) stays whole, unless its storey landed flat, or its section between two belts breaks up
      if (d.kind === 'core' && load.weak[m] === 1 && rest[m] < LOAD.coreWhole && !flat.some(Boolean) && !(belts && feels(d.storey) === 1)) continue;
      const p = P(d.body), lying = 2 * (poses[p + 3] * poses[p + 3] + poses[p + 5] * poses[p + 5]); // 1 - cosine of the lean
      load.harm[m] += stop / n * max(LOAD.least, rest[m]) / LOAD.landing * max(LOAD.rolling, 1 - oneSided * lying / 0.02) * feels(d.storey);
      if (load.harm[m] >= 1) broken.push(m);
    }
    const again = new Set();
    for (const m of broken) {
      emit('fail', members[m].body, 0.8, members[m].id);
      smash(m, 'crushed');
      for (const n of members[m].nodes) for (let s = members[m].storey; s < S; s++) for (const i of nodeBodies[s * NODES + n]) if (moving[i] && !smashed[i]) again.add(i);
    }
    if (broken.length) burst(max(...broken.map((m) => members[m].storey)));
    // the breaking column takes away only a part of the speed
    for (const i of [...again].sort((a, b) => a - b)) {
      const v = vel[i * 3 + 1] + (was[i] - vel[i * 3 + 1]) * LOAD.keep;
      if (v < vel[i * 3 + 1]) rigid[i].setLinvel({ x: vel[i * 3], y: v, z: vel[i * 3 + 2] }, true);
    }
    for (const [i, x, z] of thrown.splice(0)) rigid[i].applyImpulse({ x: x * bodies[i].mass, y: 0, z: z * bodies[i].mass }, true);
  }
  function read() {
    let energy = 0, downward = 0;
    for (let i = 0; i < B; i++) {
      const p = P(i), body = rigid[i];
      if (!moving[i]) { if (wobble && !wobble.held && !absent[i]) { wobble.place(bodies[i], poses, p); if (tick % 6 === 0) rigid[i].setTranslation({ x: poses[p], y: poses[p + 1], z: poses[p + 2] }, false); } else if (tick) for (let k = 0; k < POSE_STRIDE; k++) poses[p + k] = poses[p + k - stride]; else { poses.set(bodies[i].pos, p); if (absent[i]) poses[p + 1] = -50; poses[p + 6] = 1; } continue; }
      const t = body.translation(at), q = body.rotation(), v = body.linvel(at2), k = i * 3;
      poses[p] = t.x; poses[p + 1] = t.y; poses[p + 2] = t.z; poses[p + 3] = q.x; poses[p + 4] = q.y; poses[p + 5] = q.z; poses[p + 6] = q.w;
      old[k] = vel[k]; old[k + 1] = vel[k + 1]; old[k + 2] = vel[k + 2];
      vel[k] = v.x; vel[k + 1] = v.y; vel[k + 2] = v.z;
      const speed = v.x * v.x + v.y * v.y + v.z * v.z;
      energy += bodies[i].mass * speed;
      touch(i, p, speed);
      const stop = vel[k + 1] - old[k + 1];
      downward += bodies[i].mass * (stop + G * DT);
      load.press[i] += ((G + stop / DT) / G - load.press[i]) * 0.25; // a mean over about 4 ticks
      load.press[i] = max(0, min(LOAD.most, load.press[i]));
      was[i] = min(vel[k + 1], was[i] + 0.5); // the fastest fall of the last moments
      // rule "thud": a hard hit takes the bounce away for a third of a second, near the ground for good
      if (ties.thud && stop > 2.5) { if (!slow[i]) { body.setLinearDamping(ties.thud); body.setAngularDamping(ties.thud); } slow[i] = tick + 20; }
      else if (slow[i] && tick > slow[i] && t.y > 6) { slow[i] = 0; body.setLinearDamping(0); body.setAngularDamping(0.15); }
      // rule "drag": rubble low above the ground slides to a stop, and no piece that was squeezed out flies faster than `most` sideways
      if (ties.drag && !slow[i] && t.y < 3) body.setLinearDamping(ties.drag);
      const aside = sqrt(v.x * v.x + v.z * v.z);
      if (aside > ties.most) body.setLinvel({ x: v.x / aside * ties.most, y: v.y, z: v.z / aside * ties.most }, true);
      if (stop > 2.5 && tick - (hitAt[i] ?? -99) > 12) { hitAt[i] = tick; emit('impact', i, stop / 12 * sqrt(bodies[i].mass / 27)); }
    }
    knocks.push(downward);
    for (let k = 0; k < B * POSE_STRIDE; k++) hash = imul(hash ^ bits[tick * stride + first + k], 16777619);
    return energy < ties.calm; // tonnes x (m/s)^2
  }
  const slow = new Uint32Array(B), hitAt = {}, knocks = [];
  function touch(i, p, speed) {
    const [sx, sy, sz] = bodies[i].size;
    for (const n of hits) {
      if (poses[p] < n.x0 - 4 || poses[p] > n.x1 + 4 || poses[p + 2] < n.z0 - 4 || poses[p + 2] > n.z1 + 4 || speed < 0.5) continue;
      for (let c = 0; c < 8; c++) {
        turn(poses, p + 3, sx * ((c & 1) - 0.5), sy * ((c >> 1 & 1) - 0.5), sz * ((c >> 2) - 0.5), at2);
        const x = poses[p] + at2.x, y = poses[p + 1] + at2.y, z = poses[p + 2] + at2.z;
        if (x < n.x0 - 0.2 || x > n.x1 + 0.2 || z < n.z0 - 0.2 || z > n.z1 + 0.2 || y > n.height + 0.2) continue;
        if (n.by.has(bodies0 + i)) break;
        n.by.add(bodies0 + i);
        if (!n.tick) { n.tick = tick; n.first = bodies0 + i; }
        // rule "blow": a thick wall that must stay takes slow rubble at its foot, not fast pieces. The energy counts (speed twice), not the momentum
        if (n.blow) { const add = bodies[i].mass * (smashed[i] ? ties.rubble : 1) * speed / 2 / n.blow; n.hit += add; n.list.push({ tick, body: i, y: poses[p + 1], speed: sqrt(speed), add }); }
        else n.hit = min(1, n.hit + bodies[i].mass * (smashed[i] ? ties.rubble : 1) * sqrt(speed) / 1000 / (n.tough ?? 1));
        break;
      }
    }
  }

  function lean() {
    // what the load rules must know: how far every node sank, and which columns lean too much
    for (let l = 0; l < S * NODES; l++) {
      let y = null;
      for (const i of nodeBodies[l]) if (!smashed[i] && bodies[i].kind === 'slab') {
        const p = P(i), a = nodeAt(l);
        if (moving[i]) { turn(poses, p + 3, a[0] - bodies[i].pos[0], a[1] - bodies[i].pos[1], a[2] - bodies[i].pos[2], at); y = max(y ?? -99, poses[p + 1] + at.y); } else y = a[1];
      }
      if (y !== null) load.sink[l] = nodeAt(l)[1] - y;
    }
    for (let m = 0; m < M; m++) {
      const i = members[m].body, p = P(i);
      if (load.gone[m] || members[m].kind === 'stair' || !moving[i]) continue;
      const up = 1 - 2 * (poses[p + 3] * poses[p + 3] + poses[p + 5] * poses[p + 5]);
      if (up < 0.766) { load.gone[m] = 1; log.push({ type: 'toppled', tick, member: m }); }
    }
  }

  const stands = (i) => { const p = P(i); return bodies[i].kind !== 'slab' && !smashed[i] && 2 * (poses[p + 3] * poses[p + 3] + poses[p + 5] * poses[p + 5]) < 0.06; }; // 20 degrees
  function tear() {
    for (const j of joints) {
      if (!j.alive || (!moving[j.a] && !moving[j.b])) continue;
      const a = P(j.a), b = P(j.b);
      const w = abs(poses[a + 3] * poses[b + 3] + poses[a + 4] * poses[b + 4] + poses[a + 5] * poses[b + 5] + poses[a + 6] * poses[b + 6]);
      if (!j.bent && w < 0.9962) {
        j.bent = tick; // from 10 degrees on the concrete is broken and only the bars still hold
        for (const axis of ANG) j.joint.rawSet.jointSetMotorMaxForce(j.joint.handle, axis, j.limit * PHYS.bars);
        log.push({ type: 'hinge', tick, joint: j }); }
      turn(poses, a + 3, j.la.x, j.la.y, j.la.z, at); turn(poses, b + 3, j.lb.x, j.lb.y, j.lb.z, at2);
      const dx = poses[a] + at.x - poses[b] - at2.x, dy = poses[a + 1] + at.y - poses[b + 1] - at2.y, dz = poses[a + 2] + at.z - poses[b + 2] - at2.z;
      const tired = j.bent && j.node >= 0 && tick - j.bent > ties.barTime * TICK_HZ && (bodies[j.a].kind === 'slab' || bodies[j.b].kind === 'slab') && !stands(j.a) && !stands(j.b); // a floor does not hang on bent bars for ever, unless a support that stands upright holds them
      const slabs = j.node >= 0 && bodies[j.a].kind === 'slab' && bodies[j.b].kind === 'slab', stop = slabs ? max(vel[j.a * 3 + 1] - old[j.a * 3 + 1], vel[j.b * 3 + 1] - old[j.b * 3 + 1]) : 0;
      if (tired || stop > PHYS.tearHit || w < j.cos || dx * dx + dy * dy + dz * dz > PHYS.tearGap * PHYS.tearGap) {
        drop(j);
        if (j.node >= 0) { cutOff.add(j.a * 1000 + j.node); cutOff.add(j.b * 1000 + j.node); }
        log.push({ type: 'tear', tick, joint: j });
        emit('tear', j.b, 0.4, null, j.storey, [poses[b] + at2.x, poses[b + 1] + at2.y, poses[b + 2] + at2.z]);
        for (const i of [j.a, j.b]) if (bodies[i].kind === 'slab') changes.push({ tick, body: bodies0 + i, parts: null, brokenFaces: [j.at[0] < bodies[i].pos[0] ? 'x-' : 'x+', j.at[2] < bodies[i].pos[2] ? 'z-' : 'z+'] });
      }
    }
  }

  /** Rule "air": when all is quiet, and every second from ten seconds after the last charge on, a floor that touches nothing and is tied to no whole support comes off. */
  function dangle() {
    const touches = (i) => { let hit = false; for (const c of shells[i]) world.contactPairsWith(c, (o) => { if (!hit) world.contactPair(c, o, (m) => { if (m.numContacts() > 0) hit = true; }); }); return hit; };
    const whole = (i) => bodies[i].kind !== 'slab' && !smashed[i], list = [];
    for (let i = 0; i < B; i++) {
      if (!moving[i] || bodies[i].kind !== 'slab') continue;
      const ties = jointsOf[i].filter((j) => j.alive);
      if (ties.length && !ties.some((j) => whole(j.a) || whole(j.b)) && !touches(i)) list.push([i, ties]);
    }
    for (const [i, ties] of list) for (const j of ties) if (j.alive) { drop(j); cutOff.add(j.a * 1000 + j.node); cutOff.add(j.b * 1000 + j.node); rigid[i].wakeUp(); log.push({ type: 'tear', tick, joint: j }); }
    return list.length;
  }


  // --- rule "knock", only in a street ---------------------------------------------------------
  // A standing house is hit by pieces of another one. The contact forces of the physics go into the load rules:
  // a push at some height tips the house. The supports on the far side press harder, the near ones less, and all bend a little.
  const now = new Float64Array(S * 4), mean = new Float64Array(S * 4), took = new Float64Array(S * 4); // per storey: force x, force z, both times height
  const push = BUILDING.push ?? 1; // a tower of a row may give in to a push more easily (building.js, expandTowers)
  const knock = { tick: 0, by: -1, y: 0, most: 0, impulse: 0 }; // the first one, and how hard it got
  function feel(i, x, z, by) {
    const y = max(0, poses[P(i) + 1]), s = bodies[i].storey * 4;
    x *= KNOCK.gain / G; z *= KNOCK.gain / G; // the load rules count in tonnes
    now[s] += x; now[s + 1] += z; now[s + 2] += x * y; now[s + 3] += z * y;
    if (!knock.tick) { knock.tick = tick; knock.by = by; knock.y = y; log.push({ type: 'knock', tick, by, body: i }); emit('knock', i, 1); }
  }
  const supportsOf = Array.from({ length: S }, (_, s) => members.map((m, i) => i).filter((i) => members[i].storey === s && members[i].nodes.length && members[i].kind !== 'partition'));
  let opened = -1;
  function lever() {
    let all = 0;
    for (let k = 0; k < S * 4; k++) { mean[k] += (now[k] * push - mean[k]) * KNOCK.mean; took[k] = took[k] * (1 - DT / KNOCK.keep) + now[k] * DT; if (k % 4 < 2) all += abs(mean[k]); knock.impulse += k % 4 === 0 ? now[k] * DT : 0; now[k] = 0; }
    knock.most = max(knock.most, all);
    if (all < 1) return;
    // rule "one storey opens": the lowest one that the push overloads. From then on everything above turns there as one block.
    let fx = 0, fz = 0, mx = 0, mz = 0, turnAt = -1, more = null;
    for (let s = S - 1; s >= 0; s--) {
      fx += mean[s * 4]; fz += mean[s * 4 + 1]; mx += mean[s * 4 + 2]; mz += mean[s * 4 + 3];
      const list = supportsOf[s].filter((m) => !load.gone[m]);
      if (!list.length) continue;
      let A = 0, cx = 0, cz = 0, ix = 0, iz = 0;
      for (const m of list) { const a = load.strength(m); A += a; cx += a * members[m].pos[0]; cz += a * members[m].pos[2]; }
      cx /= A; cz /= A;
      for (const m of list) { const a = load.strength(m), x = members[m].pos[0] - cx, z = members[m].pos[2] - cz; ix += a * x * x; iz += a * z * z; }
      const tipX = max(-1e9, mx - fx * levels[s]) / max(ix, A), tipZ = (mz - fz * levels[s]) / max(iz, A), sway = KNOCK.sway * sqrt(fx * fx + fz * fz) / A;
      const use = list.map((m) => max(0, load.use[m] + tipX * (members[m].pos[0] - cx) + tipZ * (members[m].pos[2] - cz) + sway));
      if (opened === s || (opened < 0 && (turnAt < 0 || max(...use) > 1))) { turnAt = s; more = [list, use]; }
    }
    if (!more) return;
    more[0].forEach((m, k) => { load.use[m] = more[1][k]; });
    if (opened < 0 && more[0].some((m) => load.use[m] > 1 && load.harm[m] > 0.7)) opened = turnAt;
  }
  /** What the standing house took in during the last moments is not lost: the part that comes loose turns with it. */
  function give(s) {
    for (const k of [0, 1]) {
      let L = 0, J = 0;
      for (let t = s; t < S; t++) L += G * (took[t * 4 + 2 + k] - took[t * 4 + k] * levels[s]);
      bodies.forEach((b, i) => { if (moving[i]) { const r = b.pos[1] - levels[s]; J += b.mass * r * r; } });
      if (J && L) bodies.forEach((b, i) => { if (moving[i]) thrown.push(k ? [i, 0, L / J * (b.pos[1] - levels[s])] : [i, L / J * (b.pos[1] - levels[s]), 0]); });
    }
    took.fill(0);
  }

  const told = new Uint8Array(M);
  function loads() {
    load.flow();
    if (chain) lever();
    wobble?.press();
    for (let m = 0; m < M; m++) {
      const u = load.use[m];
      if (u > 0.7 && told[m] < 1) { told[m] = 1; emit('creak', members[m].body, u - 0.4, members[m].id); }
      if (u > 1 && told[m] < 2) { told[m] = 2; emit('crack', members[m].body, u - 0.6, members[m].id); log.push({ type: 'over', tick, member: m, use: u }); }
    }
    for (const m of load.wear(DT, (belts || spiral) && ((m) => (moving[members[m].body] ? feels(members[m].storey) : 1)))) { emit('fail', members[m].body, 0.6, members[m].id); smash(m, 'fail'); }
    for (let s = 0; s < released; s++) for (let n = 0; n < NODES; n++) if (load.loose[s * NODES + n]) { release(s); break; }
  }

  read();
  loads();
  // over 100 % already after the preparation: it had days to crack, so it gives way at once
  const early = members.some((_, m) => load.use[m] > 1);
  for (let m = 0; m < M; m++) if (load.use[m] > 1) load.harm[m] = 1;
  const rest = Float64Array.from(load.use); // what every member carried before the first charge
  uses.set(load.use, members0);
  let calm = 0, next = 0;

  /** the two halves of a tick, before and after the common step of the world */
  function before() {
    while (next < charges.length && charges[next].tick <= tick) fire(charges[next++]);
    loads();
    shove();
  }
  function after() {
    tick++;
    wobble?.step();
    const quiet = read() && (!wobble || wobble.still);
    lean();
    crumble();
    unlay();
    land();
    tear();
    uses.set(load.use, tick * many + members0);
    const over = members.some((_, m) => load.use[m] > 1);
    calm = quiet && !over && tick > lastCharge + 1 ? calm + 1 : 0;
    if ((calm === 15 || tick > lastCharge + 600 && tick % 60 === 0) && dangle()) calm = 0;
  }
  return {
    before, after, feel, burstAt, drive, log, knocks, swing, knock, wobble, load, absent, smashed, joints, early, rest, moving, rigid, nodeBodies,
    get calm() { return calm; },
    get hash() { return hash; },
    mass: bodies.reduce((s, b, i) => s + (absent[i] ? 0 : b.mass), 0),
  };
}

/** ghost: the houses of a street fall through each other. Only for the proof that nothing but contact pushes. */
export function createRun(plan, { ghost = false } = {}) {
  if (!ready) throw new Error('call loadSim() first');
  const check = checkPlan(plan);
  if (!check.ok) throw new Error(check.errors.join(' '));
  const BUILDING = getBuilding(plan.building), parts = BUILDING.houses ?? BUILDING.towers, chain = !!parts, wall = BUILDING.front ?? null, stride = BUILDING.bodies.length * POSE_STRIDE, M = BUILDING.members.length;
  const lastCharge = LEAD + max(0, ...(plan.charges ?? []).map((c) => Math.round(c.delay * 10) * 6));
  const chaos = plan.chaos ?? null, gravity = chaos?.moon ? G * 0.22 : G;
  const golf = BUILDING.golf, goal = plan.goal ?? Object.keys(BUILDING.goals)[0];
  const MAX_TICKS = chaos ? lastCharge + Math.round(((chaos.moon ? 34 : 24) + waitOf(chaos.rocks)) * TICK_HZ) : chain || wall ? lastCharge + (chain ? 22 : 20) * TICK_HZ : (18 + floor(BUILDING.grid.levels.at(-1) / 6) + (golf ? 12 : 0)) * TICK_HZ;
  const poses = new Float32Array((MAX_TICKS + 1) * stride), uses = new Float32Array((MAX_TICKS + 1) * M), events = [], changes = [];
  const hits = BUILDING.neighbours.filter((n) => !n.goals || n.goals.includes(goal)).map((n) => ({ ...n, hit: 0, tick: 0, by: new Set() }));

  const world = new RAPIER.World({ x: 0, y: -gravity, z: 0 });
  world.timestep = DT;
  world.numSolverIterations = BUILDING.ties.iterations ?? PHYS.iterations;
  const fixed = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  if (golf) golfGround(RAPIER, world, fixed, golf.greens[goal]); else world.createCollider(RAPIER.ColliderDesc.cuboid(chain ? 300 : 200, 5, 200).setTranslation(0, -5, 0).setFriction(0.8), fixed);
  for (const n of hits) world.createCollider(RAPIER.ColliderDesc.cuboid((n.x1 - n.x0) / 2, n.height / 2, (n.z1 - n.z0) / 2).setTranslation((n.x0 + n.x1) / 2, n.height / 2, (n.z0 + n.z1) / 2), fixed);
  const owner = new Map(), queue = chain || wall ? new RAPIER.EventQueue(true) : null; // owner: collider -> [house, body], or ['front', piece]
  // the rule for neighbours also counts what rubble does to the wall that must stay. It has its own bodies
  if (wall) { const wide = wall.width * wall.strips.length / 2; hits.push({ id: 'front', name: wall.name, x0: -wide, x1: wide, z0: wall.z - wall.thick / 2, z1: wall.z + wall.thick / 2, height: wall.storeys * wall.height, blow: wall.blow, hit: 0, tick: 0, by: new Set(), list: [] }); }
  const houses = (parts ?? [BUILDING.inner ?? BUILDING]).map((h) => createHouse(h, { plan, world, hits, poses, uses, stride, many: M, events, changes, owner, lastCharge, chain, wall, ghost, bang }));
  const ball = golf && createBall(BUILDING, { RAPIER, world, goal, ticks: MAX_TICKS, events });
  function bang(...a) { if (ball && typeof a[0] !== 'function') ball.kick(...a); return [...houses.map((h) => h.burstAt(...a)), front && typeof a[0] === 'function' && front.strike(a[0])].some(Boolean); }
  const rocks = createRocks(chaos?.rocks, { RAPIER, world, bang, drive: (fn) => { for (const h of houses) h.drive(fn); front?.drive(fn); ball?.drive(fn); }, events, BUILDING, goal: plan.goal, ticks: MAX_TICKS, lead: LEAD });
  const front = wall && createFront(BUILDING, { plan, world, owner, poses, stride, events, changes });
  let tick = 0, done = false, result = null;

  const force = { x: 0, y: 0, z: 0 };
  /** pieces of two houses touched: each of them feels it */
  function meet(e) {
    const a = owner.get(e.collider1()), b = owner.get(e.collider2());
    if (!a || !b || a[0] === b[0]) return;
    e.totalForce(force); // on the second one
    if (front) { if (a[0] === 'front') front.feel(a[1], -force.z); else front.feel(b[1], force.z); return; }
    houses[a[0]].feel(a[1], -force.x, -force.z, b[0]);
    houses[b[0]].feel(b[1], force.x, force.z, a[0]);
  }
  function step() {
    for (const h of houses) h.before();
    front?.before(houses[0]);
    ball?.before(tick, houses[0].moving.some(Boolean));
    rocks?.before(tick);
    if (queue) { world.step(queue); queue.drainContactForceEvents(meet); } else world.step();
    tick++;
    for (const h of houses) h.after();
    front?.after();
    ball?.after(tick);
    rocks?.after(tick);
    if (chaos) tame(world);
    if ((!rocks || rocks.done) && (houses.every((h) => h.calm > 50) || (ball?.loose && tick > lastCharge + 10 * TICK_HZ)) && (!front || front.calm > 50) && (!ball || ball.done) || tick === MAX_TICKS) finish();
  }

  function finish() {
    events.push({ tick, type: 'settled', x: 0, y: 0, z: 0, strength: 0, body: -1, member: null, storey: 0 });
    const facts = { plan, check, BUILDING, poses, tick, stride, hits, LEAD };
    result = BUILDING.towers ? explainTowers({ ...facts, houses, log: towerLog(BUILDING, houses) }) : chain ? explainStreet({ ...facts, houses }) : golf ? explainGolf({ ...facts, ...houses[0], ball }) : houses[0].wobble ? explainWobble({ ...facts, ...houses[0] }) : front ? explainTheatre({ ...facts, front, house: houses[0], events }) : BUILDING.spiral ? explainDrum({ ...facts, ...houses[0] }) : explain({ ...facts, ...houses[0] });
    done = true;
    dispose();
  }
  let freed = false;
  function dispose() { if (!freed) { freed = true; done = true; queue?.free(); world.free(); } }

  return {
    advance(maxMs) { const end = performance.now() + maxMs; while (!done && performance.now() < end) step(); },
    get done() { return done; },
    get progress() { return done ? 1 : min(0.99, tick / max(lastCharge + 420, tick + 30)); },
    get ticks() { return tick; },
    fireTick: LEAD, goal,
    pose: (t) => poses.subarray(max(0, min(tick, floor(t))) * stride, (max(0, min(tick, floor(t))) + 1) * stride),
    use: (t) => uses.subarray(max(0, min(tick, floor(t))) * M, (max(0, min(tick, floor(t))) + 1) * M),
    events, changes, houses, front, ball, rocks: rocks?.list ?? [], moon: !!chaos?.moon,
    get log() { return BUILDING.towers ? towerLog(BUILDING, houses) : houses[0].log; }, // in a street every house has its own: houses[k].log
    knocks: houses[0].knocks, swing: houses[0].swing,
    get result() { return result; },
    get hash() { let x = houses[0].hash; if (chain) { x = 0x811c9dc5; for (const h of houses) x = imul(x ^ h.hash, 16777619); } if (front) x = imul(imul(0x811c9dc5 ^ houses[0].hash, 16777619) ^ front.hash, 16777619); if (ball) x = imul(x ^ ball.hash, 16777619); return (x >>> 0).toString(16).padStart(8, '0'); },
    dispose,
  };
}
