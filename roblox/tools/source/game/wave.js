// Painting the wave: a brush stroke over the floor plan becomes delays. Plain arithmetic, no DOM.
import { DELAY_STEP, MAX_DELAY } from '../contract.js';

export const snapDelay = (s) => Math.round(Math.min(MAX_DELAY, Math.max(0, s)) / DELAY_STEP) / Math.round(1 / DELAY_STEP);

/** Distance along the polyline to the point of it that is closest to p. */
function along(stroke, p) {
  let best = Infinity, at = 0, run = 0;
  for (let i = 0; i + 1 < stroke.length; i++) {
    const [ax, az] = stroke[i], [bx, bz] = stroke[i + 1];
    const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
    if (!len) continue;
    const t = Math.min(1, Math.max(0, ((p[0] - ax) * dx + (p[1] - az) * dz) / (len * len)));
    const d = Math.hypot(p[0] - ax - dx * t, p[1] - az - dz * t);
    if (d < best - 1e-9) { best = d; at = run + t * len; }
    run += len;
  }
  return at;
}

/**
 * @param stroke  [[x,z], ...] in metres, first point first
 * @param mode    'start': the wave runs in circles from the first point. 'along': it follows the stroke
 * @param perMetre seconds for one metre
 * @returns (x, z) -> seconds, before rounding
 */
export function wave(stroke, mode = 'start', perMetre = 0.1) {
  const [sx, sz] = stroke[0];
  if (mode === 'start' || stroke.length < 2) return (x, z) => Math.hypot(x - sx, z - sz) * perMetre;
  return (x, z) => along(stroke, [x, z]) * perMetre;
}

/** Sets the base time of every charge from the stroke. The first charge the wave reaches is 0. */
export function paint(charges, posOf, stroke, mode, perMetre) {
  const f = wave(stroke, mode, perMetre);
  const times = charges.map((c) => { const p = posOf(c.id); return f(p[0], p[2]); });
  const first = times.length ? Math.min(...times) : 0;
  return charges.map((c, i) => ({ ...c, base: snapDelay(times[i] - first) }));
}

/** The delay that is fired: base time plus the extra time of the floor. */
export const delayOf = (charge, floorExtra, storey) => snapDelay(charge.base + (floorExtra[storey] ?? 0));
