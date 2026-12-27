// The charges as they are seen. Worked out once per run (course.js), shown as a function of the moment: fire.js (fireballs that cool to dust), smoke.js
// (jets of dust), bits.js (pieces, glowing bits, leaves), shock.js (bent air) and light.js. debris.js: window frames and stones of the low houses.
import { createBlastContext } from './power.js';
import { createFire } from './fire.js';
import { createFireLight } from './light.js';
import { createShock } from './shock.js';
import { createBlastDebris } from './debris.js';
import { createSmoke } from './smoke.js';
import { createBits } from './bits.js';
import { planCourse } from './course.js';
import { rhythm, shownAt } from './wave.js';
import { setMoment, setWaves } from '../shake.js';

export function createBlast({ overlay, scene, camera, H, depth, sunDir, puffLights, lump, puff, glass, stones, noise, pale }) {
  const ctx = { ...createBlastContext(H), lump };
  const light = createFireLight({ scene, camera, sunDir, ctx, puffLights }), fire = createFire({ overlay, camera, depth, sunDir, noise, grit: light.grit, puffLights });
  const debris = createBlastDebris({ scene, ctx, glass, puff });
  const smoke = createSmoke({ overlay, camera, depth, sunDir, noise, grit: light.grit, puffLights, pale }), bits = createBits({ scene }), shock = createShock({ camera });
  let charges = [], waves = [];

  function trigger(ev) {
    const b = ctx.describe(ev, camera.position);
    if (ctx.isSky) return b;
    debris.spawn(b);
    const op0 = b.openings[0];
    stones(op0.x + op0.nx * 0.45, Math.max(0.4, op0.y), op0.z + op0.nz * 0.45, Math.max(4, Math.round((10 + 9 * b.power) * b.budget)), 9 + 6 * b.power, ctx.isBrick, 0.3 + 0.1 * b.power, ctx.isBrick ? 0.88 : 0.72);
    return b;
  }

  return {
    setRun: (run, plan) => ctx.setRun(run, plan),
    /** once per run, before the plunger. high(x, z): does a house stand there; between: the wave through the floors that have no charge [{ tick, y, strength }] */
    plan(run, high, trees, between = []) {
      const list = run.events.filter((e) => e.type === 'blast'), seen = shownAt(list);
      charges = list.map((e) => {
        const b = ctx.describe(e, camera.position), r = b.rand;
        return { e, x: e.x, y: e.y, z: e.z, t: (seen.get(e) ?? e.tick) / 60, power: b.power, size: r(1.3, 0.72) * Math.min(1.15, 0.6 + 0.4 * b.power) * (ctx.isSky ? (e.y < 7 ? 1.75 : 1.4) : 0.8), openings: ctx.openings(e, b) };
      });
      const c = planCourse({ charges, H, sunAt: light.sunAt, trees, high, sky: ctx.isSky, tower: ctx.isTower, brick: ctx.isBrick, beat: ctx.isSky ? rhythm(list, H.size.h) : between });
      waves = c.waves; setWaves(ctx.isSky ? waves.map((w) => ({ ...w, power: w.power * (w.y < 7 ? 2.4 : 1.2) })) : waves); // the town feels it more than the camera
      fire.load(c.fires); light.load(c.fires); smoke.load(c.puffs); bits.load(c.bits); shock.load(waves, ctx.isSky);
      this.waves = waves; this.counts = [c.puffs.length, c.bits.length, c.fires.length];
      return c;
    },
    waves,
    trigger,
    /** the moment of the run in seconds */
    show(t) { setMoment(t); for (const s of [fire, light, smoke, bits, shock]) s.show(t); },
    update(dt) { if (!ctx.isSky) debris.update(dt); },
    setQuality(q) { for (const s of [fire, debris, smoke, bits, shock]) s.setQuality(q); },
    resize(v) { fire.resize(v); smoke.resize(v); },
    warm() { fire.warm(); debris.warm(); smoke.warm(); },
    reset() { debris.reset(); for (const s of [fire, light, smoke, bits, shock]) s.hide(); },
    exposureKick: light.exposureKick,
    flash: light.flash,
    rings: { at: shock.at, strength: shock.strength },
  };
}
