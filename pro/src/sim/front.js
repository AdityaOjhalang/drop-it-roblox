// The wall that must stay, in the world: the ties that hang it on the house, the props that hold it. Switched on by `front` in the building table.
// Same idea as the rest of the engine: it stands fixed until plain arithmetic (front-view.js) says that it tips, then the physics has it.
import RAPIER from '@dimforge/rapier3d-deterministic-compat';
import { POSE_STRIDE, TICK_HZ } from '../contract.js';
import { frontView, holding, propId, share, strips, tieId } from './front-view.js';
import { G } from './load.js';
import { FRONT, KNOCK, LOAD, PHYS } from './tune.js';
const { abs, floor, imul, max, min, sqrt, sign } = Math, DT = 1 / TICK_HZ;

/** poses, stride: those of the whole building. The pieces of the wall stand at the end of its list, from `first` on. */
export function createFront(building, { plan, world, owner, poses, stride, events, changes }) {
  const { front: f, grid } = building, first = building.inner.bodies.length, bodies = building.bodies.slice(first), L = grid.letters, X = grid.x;
  const N = f.strips.length, K = f.storeys, B = bodies.length, list = strips(f), bits = new Uint32Array(poses.buffer), log = [];
  const rigid = [], loose = new Uint8Array(N), harm = new Float64Array(N), took = new Float64Array(N), use = new Float64Array(N), most = new Float64Array(N), trace = [], hung = new Uint8Array(N);
  let tick = 0, hash = 0x811c9dc5 | 0, calm = 0;
  const at = (b, t = tick) => t * stride + (first + b) * POSE_STRIDE;
  const emit = (type, b, strength, member = null) => { const o = at(b); events.push({ tick, type, x: poses[o], y: poses[o + 1], z: poses[o + 2], strength: max(0, min(1, strength)), body: first + b, member, storey: bodies[b].storey }); };
  bodies.forEach((b, i) => {
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(...b.pos).setAngularDamping(0.15));
    for (const p of b.parts) {
      const c = world.createCollider(RAPIER.ColliderDesc.cuboid(p.size[0] / 2, p.size[1] / 2, p.size[2] / 2).setTranslation(...p.pos).setFriction(PHYS.friction).setRestitution(0).setMass(p.mass)
        .setActiveEvents(RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS).setContactForceEventThreshold(KNOCK.least), body);
      owner.set(c.handle, ['front', i]);
    }
    rigid.push(body);
  });
  const none = { x: 0, y: 0, z: 0, w: 1 }, joints = [];
  for (let i = 0; i < N; i++) for (let k = 0; k < K; k++) {
    if (k < K - 1) joints.push({ a: i * K + k, b: i * K + k + 1, up: true, joint: world.createImpulseJoint(RAPIER.JointData.fixed({ x: 0, y: f.height / 2, z: 0 }, none, { x: 0, y: -f.height / 2, z: 0 }, none), rigid[i * K + k], rigid[i * K + k + 1], false) });
    if (i < N - 1) {
      const joint = world.createImpulseJoint(RAPIER.JointData.spherical({ x: f.width / 2, y: 0, z: 0 }, { x: -f.width / 2, y: 0, z: 0 }), rigid[i * K + k], rigid[(i + 1) * K + k], false);
      for (const axis of [RAPIER.JointAxis.AngX, RAPIER.JointAxis.AngY, RAPIER.JointAxis.AngZ]) { joint.rawSet.jointConfigureMotorVelocity(joint.handle, axis, 0, PHYS.stiff); joint.rawSet.jointSetMotorMaxForce(joint.handle, axis, f.bond * G / K); }
      joints.push({ a: i * K + k, b: (i + 1) * K + k, up: false, i, joint });
    }
  }
  for (const j of joints) { j.joint.setContactsEnabled(false); j.alive = true; }
  function crack(j) {
    if (!j.alive) return;
    j.alive = false;
    world.removeImpulseJoint(j.joint, true);
    for (const [b, face] of j.up ? [[j.a, 'y+'], [j.b, 'y-']] : [[j.a, 'x+'], [j.b, 'x-']]) changes.push({ tick, body: first + b, parts: null, brokenFaces: [face] });
  }

  const held = holding(building, plan), cut = new Set(held.cut), ties = [];
  for (let i = 0; i < N; i++) for (let k = 1; k <= K; k++) if (!cut.has(tieId(L[i], k))) ties.push({ i, k, id: tieId(L[i], k), y: k * f.height - 0.3, alive: true, most: 0, torn: 0 });
  const props = held.props.map((l) => ({ i: L.indexOf(l), alive: true, broken: 0 }));

  const rot = (q, v) => { const tx = 2 * (q.y * v.z - q.z * v.y), ty = 2 * (q.z * v.x - q.x * v.z), tz = 2 * (q.x * v.y - q.y * v.x); return { x: v.x + q.w * tx + q.y * tz - q.z * ty, y: v.y + q.w * ty + q.z * tx - q.x * tz, z: v.z + q.w * tz + q.x * ty - q.y * tx }; };
  const point = (b, v) => { const p = b.translation(), r = rot(b.rotation(), v); return { x: p.x + r.x, y: p.y + r.y, z: p.z + r.z }; };
  const push = (b, F, p) => b.applyImpulseAtPoint({ x: F.x * G * DT, y: F.y * G * DT, z: F.z * G * DT }, p, true); // tonnes
  const now = new Float64Array(N), hit = new Float64Array(N); // moment of the rubble that leans on a strip: this tick, running mean
  let rubble = 0;
  /** a piece of the house pushes piece b of the wall with z kN towards the street */
  function feel(b, z) { now[(b - b % K) / K] += z / G * max(0, poses[at(b) + 1]); }

  const early = frontView(building, plan).stand.map((u, i) => { if (u > 1) harm[i] = 1; return u > 1; }).some(Boolean); // it had days to tip
  function before(house) {
    const NZ = grid.z.length, inner = building.inner.bodies, pull = new Float64Array(N), hold = new Float64Array(N), high = new Float64Array(N), top = Array(N).fill(null);
    for (const j of ties) {
      if (!j.alive) continue;
      const n = (j.k - 1) * X.length * NZ + j.i * NZ + NZ - 1; // the crossing right behind the wall
      if (j.body === undefined) { j.body = house.nodeBodies[n].find((b) => inner[b].kind === 'slab'); const p = inner[j.body].pos; j.local = { x: X[j.i] - p[0], y: j.y - p[1], z: grid.z.at(-1) - p[2] }; }
      const b = house.rigid[j.body], piece = rigid[j.i * K + j.k - 1], a = point(b, j.local), w = point(piece, { x: 0, y: j.y - bodies[j.i * K + j.k - 1].pos[1], z: -f.thick / 2 });
      const d = { x: w.x - a.x, y: w.y - a.y, z: w.z - a.z }, long = sqrt(d.x * d.x + d.y * d.y + d.z * d.z); // from the floor to the wall
      j.rest ??= long;
      const stretch = long - j.rest;
      if (stretch > f.tie.tear) { j.alive = false; j.torn = tick; log.push({ type: 'tieTorn', tick, tie: j.id }); emit('tear', j.i * K + j.k - 1, 0.6, j.id); continue; }
      if (!house.moving[j.body]) { hold[j.i] += f.tie.force * j.y; if (!loose[j.i]) continue; }
      const F = f.tie.force * min(1, max(0, stretch) / 0.05) / long;
      if (F <= 0) continue;
      if (house.moving[j.body]) push(b, { x: d.x * F, y: d.y * F, z: d.z * F }, a);
      if (loose[j.i]) push(piece, { x: -d.x * F, y: -d.y * F, z: -d.z * F }, w);
      else { const M = d.z * F * j.y; pull[j.i] -= M; if (M > high[j.i]) { high[j.i] = M; top[j.i] = j.id; } }
    }
    const prop = new Float64Array(N);
    for (const p of props) {
      if (!p.alive) continue;
      prop[p.i] = f.prop.force * f.prop.at;
      if (!loose[p.i]) continue;
      const k = floor((f.prop.at - 0.01) / f.height), piece = rigid[p.i * K + k], a = point(piece, { x: 0, y: f.prop.at - bodies[p.i * K + k].pos[1], z: f.thick / 2 }), off = a.z - f.z - f.thick / 2, v = piece.linvel();
      if (abs(off) > f.prop.give) { p.alive = false; p.broken = tick; log.push({ type: 'propBroken', tick, prop: L[p.i] }); emit('fail', p.i * K + k, 0.6, propId(L[p.i])); continue; }
      push(piece, { x: 0, y: 0, z: max(-f.prop.force, min(f.prop.force, -off / 0.1 * f.prop.force - v.z * 20)) }, a);
    }
    // arithmetic for the strips that still stand fixed
    const net = [], cap = [];
    for (let i = 0; i < N; i++) {
      hit[i] += (now[i] - hit[i]) * KNOCK.mean; now[i] = 0;
      rubble = max(rubble, hit[i]);
      net[i] = list[i].lean + hit[i] + pull[i]; cap[i] = loose[i] ? 0 : list[i].own + prop[i] + (net[i] > 0 ? hold[i] : 0);
    }
    const u = share(net, cap, f.bond);
    trace.push(...u);
    for (let i = 0; i < N; i++) if (!loose[i]) {
      use[i] = u[i]; most[i] = max(most[i], u[i]);
      if (u[i] <= 1) { took[i] *= 1 - DT / KNOCK.keep; continue; }
      harm[i] += DT * min((u[i] - 1) / LOAD.crush, 1 / LOAD.quickest); took[i] += sign(net[i]) * (abs(net[i]) - cap[i]) * G * DT;
      if (harm[i] >= 1) go(i, net[i], pull[i], hit[i], top[i]);
    }
  }
  function go(i, net, pull, rubble, tie) {
    loose[i] = 1;
    for (const j of joints) if (!j.up && (j.i === i && !loose[i + 1] || j.i === i - 1 && !loose[i - 1])) crack(j); // the neighbours gave what they could (bond): the wall cracks from top to bottom
    log.push({ type: 'tips', tick, strip: L[i], i, net, pull, rubble, lean: list[i].lean, tie });
    emit('crack', i * K + K - 1, 1);
    const J = list[i].weight * list[i].H * list[i].H / 3, w = took[i] / J;
    for (let k = 0; k < K; k++) { const b = rigid[i * K + k]; b.setBodyType(RAPIER.RigidBodyType.Dynamic, true); b.setLinvel({ x: 0, y: 0, z: w * bodies[i * K + k].pos[1] }, true); b.setAngvel({ x: w, y: 0, z: 0 }, true); }
  }
  const vy = new Float64Array(B);
  function after() {
    tick++;
    let energy = 0;
    for (let b = 0; b < B; b++) {
      const p = rigid[b].translation(), q = rigid[b].rotation(), v = rigid[b].linvel(), o = at(b);
      poses.set([p.x, p.y, p.z, q.x, q.y, q.z, q.w], o);
      energy += bodies[b].mass * (v.x * v.x + v.y * v.y + v.z * v.z);
      if (v.y - vy[b] > 2) { emit('impact', b, (v.y - vy[b]) / 12 * sqrt(bodies[b].mass / 27)); for (const j of joints) if (j.a === b || j.b === b) crack(j); } // it hit something: the masonry breaks
      vy[b] = v.y;
    }
    // a strip that has let go and leans does not stay like that on a last tie or a heap: what still holds it gives, and it breaks at its floors
    for (let i = 0; i < N; i++) {
      const v = rigid[i * K + K - 1].linvel();
      if (!loose[i] || hung[i] >= FRONT.hang || abs(poses[at(i * K + K - 1) + 2] - poses[at(i * K) + 2]) < FRONT.lean || poses[at(i * K + K - 1) + 1] < f.height * 2) continue;
      hung[i] = v.x * v.x + v.y * v.y + v.z * v.z < FRONT.slow ? hung[i] + 1 : 0;
      if (hung[i] < FRONT.hang) continue;
      for (const t of [...ties, ...props]) if (t.i === i) t.alive = false;
      for (const j of joints) if (j.up && floor(j.a / K) === i) crack(j);
    }
    for (const j of joints) if (j.alive && !j.up) { const a = at(j.a), b = at(j.b); if (abs(poses[a + 2] - poses[b + 2]) > 1.2 || abs(poses[a + 1] - poses[b + 1]) > 0.8) crack(j); }
    for (let k = at(0); k < at(B); k++) hash = imul(hash ^ bits[k], 16777619);
    calm = energy < FRONT.calm && !use.some((u, i) => u > 1 && !loose[i]) ? calm + 1 : 0;
  }
  /** Chaos mode, as in the house (run.js): a strip that a toy touches lets go. where (place, size, body): 0 is touched */
  const placeOf = (b) => { const o = at(b); return [poses[o], poses[o + 1], poses[o + 2]]; };
  function strike(where) {
    let any = false;
    for (let b = 0; b < B; b++) {
      const i = floor(b / K);
      if (where(placeOf(b), bodies[b].size, bodies[b]) !== 0) continue;
      any = true;
      if (!loose[i]) go(i, 0, 0, 0, null);
      for (const j of joints) if (j.a === b || j.b === b) crack(j);
      for (const t of [...ties, ...props]) if (t.i === i) t.alive = false;
    }
    return any;
  }
  function drive(fn) { for (let b = 0; b < B; b++) if (loose[floor(b / K)]) { const v = fn(placeOf(b), rigid[b].linvel(), bodies[b], first + b); if (v) rigid[b].setLinvel({ x: v[0], y: v[1], z: v[2] }, true); } }
  bodies.forEach((b, i) => poses.set([...b.pos, 0, 0, 0, 1], at(i, 0)));
  /** How far the top of each strip stands out of line, in metres (plus: street), and whether it still stands. */
  const state = (t = tick) => f.strips.map((_, i) => { const o = at(i * K + K - 1, t), off = poses[o + 2] - f.z; return { id: L[i], off, stands: abs(off) < FRONT.off && poses[o + 1] > bodies[i * K + K - 1].pos[1] - 0.4 }; });
  return {
    log, early, before, after, feel, strike, drive, state, most, loose, ties, props, held, trace,
    get rubble() { return rubble; }, get calm() { return calm; }, get hash() { return hash >>> 0; },
  };
}
