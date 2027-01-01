// What moves by our own hand: a soft start, a soft end, and a new goal on the way without a jump. Exact for every dt, so it is the same at every picture rate.
/** s: { x, v }. w: how quick (about 5 / w seconds). z: 1 comes to rest without swinging, less swings */
export function spring(s, goal, w, dt, z = 1) {
  const d = s.x - goal, v = s.v;
  if (z < 1) {
    const q = w * Math.sqrt(1 - z * z), a = Math.exp(-z * w * dt), c = Math.cos(q * dt), n = Math.sin(q * dt), k = (v + z * w * d) / q;
    s.x = goal + a * (d * c + k * n); s.v = a * (v * c - (z * w * k + q * d) * n);
  } else {
    const k = v + w * d, a = Math.exp(-w * dt);
    s.x = goal + (d + k * dt) * a; s.v = (v - w * k * dt) * a;
  }
  return s.x;
}
