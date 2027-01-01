// A giant golf ball on a roof, and a green with a hole. The ball is one round body of the physics: the house tips it off, then it flies, bounces and rolls.
// building.golf = { radius, mass, greens: { goal: { x, z, r, close, hole, wall } } }. The green is a shallow bowl, the hole is a real pit in the ground.
import { TICK_HZ } from '../contract.js';
import { G } from './load.js';
const { cos, max, min, PI, sqrt } = Math;

export const GOLF = {
  bounce: 0.38, deep: 7, // m: the pit
  grass: 0.16, // rolling on grass slows it down: share of its weight
  green: 0.25, bowl: 0.2, lip: 0.24, near: 1.35, // the slope of the green towards the hole, and close around it (near: in radii of the hole)
  rest: 0.25, // m/s: slower than this it lies still
};
const SIDES = 12, spot = (k, r) => [r * cos(k * 2 * PI / SIDES), r * cos(k * 2 * PI / SIDES - PI / 2)];

/** the ground of the site, with the hole of this job in it */
export function golfGround(RAPIER, world, fixed, { x, z, hole, wall }) {
  const put = (desc) => world.createCollider(desc.setFriction(0.8), fixed);
  for (let k = 0; k < SIDES; k++) {
    const pts = [spot(k, hole), spot(k + 1, hole), spot(k, 260), spot(k + 1, 260)];
    put(RAPIER.ColliderDesc.convexHull(new Float32Array(pts.flatMap(([a, b]) => [x + a, 0, z + b, x + a, -10, z + b]))));
  }
  put(RAPIER.ColliderDesc.cuboid(hole + 2, 1, hole + 2).setTranslation(x, -GOLF.deep - 1, z));
  if (wall) put(RAPIER.ColliderDesc.cuboid((wall.x1 - wall.x0) / 2, wall.height / 2, (wall.z1 - wall.z0) / 2).setTranslation((wall.x0 + wall.x1) / 2, wall.height / 2, (wall.z0 + wall.z1) / 2));
}

/** where the ball lies now: 'hole', 'close', 'green' or null */
export const lieOf = ({ x, z, r, close, hole }, [bx, by, bz], radius) => {
  const d = sqrt((bx - x) ** 2 + (bz - z) ** 2);
  return by < radius - 1 && d < hole ? 'hole' : d < close ? 'close' : d < r ? 'green' : null;
};

export function createBall({ golf, grid }, { RAPIER, world, goal, ticks, events }) {
  const { radius: R, mass } = golf, green = golf.greens[goal], home = [golf.x ?? 0, grid.levels.at(-1) + R, golf.z ?? 0];
  const body = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(...home).setCcdEnabled(true));
  world.createCollider(RAPIER.ColliderDesc.ball(R).setMass(mass).setFriction(0.7).setRestitution(GOLF.bounce).setRestitutionCombineRule(RAPIER.CoefficientCombineRule.Max), body);
  const track = new Float32Array((ticks + 1) * 7), bits = new Uint32Array(track.buffer), start = [...home, 0, 0, 0, 1];
  track.set(start);
  let hash = 0x811c9dc5 | 0, fall = 0, still = 0;
  const say = (tick, what, p, strength) => events.push({ tick, type: 'ball', what, x: p.x, y: p.y, z: p.z, strength, body: -1, member: null, storey: 0 });
  const ball = {
    radius: R, green, home, track, loose: 0, landed: 0, off: 0, holed: 0, bounces: 0, drive, kick,
    get done() { return !ball.loose || still > 40; },
    get hash() { return hash; },
    /** the roof under it moves: now it is free */
    before(tick, moving) {
      if (!ball.loose && moving) { ball.loose = tick; body.setBodyType(RAPIER.RigidBodyType.Dynamic, true); }
      if (!ball.loose || still > 40) return;
      const p = body.translation(), v = body.linvel();
      fall = v.y;
      const dx = green.x - p.x, dz = green.z - p.z, d = sqrt(dx * dx + dz * dz), over = d < green.hole;
      if (p.y > R + 0.12 || p.y < R - 0.6 || over) return;
      const slope = d < green.r ? (d < green.hole * GOLF.near ? GOLF.lip : GOLF.bowl) : 0, a = slope * G / TICK_HZ, speed = sqrt(v.x * v.x + v.z * v.z);
      let vx = v.x + dx / d * a, vz = v.z + dz / d * a;
      const now = sqrt(vx * vx + vz * vz), k = max(0, 1 - (d < green.r ? GOLF.green : GOLF.grass) * G / TICK_HZ / max(1e-6, now)), w = body.angvel(), roll = speed > 0.01 ? k * now / speed : 0;
      vx *= k; vz *= k;
      body.setLinvel({ x: vx, y: v.y, z: vz }, true);
      body.setAngvel({ x: w.x * min(1, roll), y: w.y * 0.96, z: w.z * min(1, roll) }, true);
    },
    after(tick) {
      const o = tick * 7;
      if (!ball.loose) { track.set(start, o); return; }
      const p = body.translation(), q = body.rotation(), v = body.linvel();
      track.set([p.x, p.y, p.z, q.x, q.y, q.z, q.w], o);
      for (let k = 0; k < 7; k++) hash = Math.imul(hash ^ bits[o + k], 16777619);
      if (!ball.off && p.y < home[1] - R) ball.off = tick;
      if (v.y - fall > 2) { if (p.y < R + 0.6 && p.y > 0) { ball.landed ||= tick; ball.bounces++; } say(tick, 'bump', p, min(1, (v.y - fall) / 18)); }
      if (!ball.holed && p.y < R - 2 && lieOf(green, [p.x, p.y, p.z], R) === 'hole') { ball.holed = tick; body.setLinearDamping(1.2); body.setAngularDamping(2); say(tick, 'plop', p, 1); }
      still = v.x * v.x + v.y * v.y + v.z * v.z < GOLF.rest ** 2 ? still + 1 : 0;
      ball.at = [p.x, p.y, p.z];
    },
    at: home,
  };
  /** chaos mode: the big toys take the ball along like any piece */
  function drive(fn) { if (!ball.loose) return; const p = body.translation(), v = fn([p.x, p.y, p.z], body.linvel(), { size: [R, R, R], mass, kind: 'ball' }, 9999); if (v) { body.setLinvel({ x: v[0], y: v[1], z: v[2] }, true); still = 0; } }
  function kick([x, y, z], reach, speed) {
    if (!ball.loose || !speed) return;
    const p = body.translation(), dx = p.x - x, dy = p.y - y, dz = p.z - z, d = max(0.5, sqrt(dx * dx + dy * dy + dz * dz)), k = max(0, 1 - max(0, d - R) / reach) * speed * mass * 0.6 / d;
    if (k) { body.applyImpulse({ x: dx * k, y: dy * k, z: dz * k }, true); still = 0; }
  }
  return ball;
}
