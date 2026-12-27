// The charges as they are seen. Worked out once per run (course.js), shown as a function of the moment: smoke.js (dust and smoke), bits.js (pieces and leaves),
// shock.js (bent air), and the light of the flashes. The older bursts of fire (fireball.js, debris.js) stay for the low houses,
// where the fire is part of the picture; on the Glass Tower there is none of them.
import { createBlastContext } from './power.js';
import { createFireballSystem } from './fireball.js';
import { createShock } from './shock.js';
import { createBlastDebris } from './debris.js';
import { createSmoke } from './smoke.js';
import { createBits } from './bits.js';
import { planCourse } from './course.js';
import { rhythm, shownAt } from './wave.js';
import { setMoment, setWaves } from '../shake.js';

export function createBlast({ overlay, scene, camera, H, depth, sunDir, sheets, puffLights, lump, puff, glass, stones, noise, pale }) {
  const ctx = { ...createBlastContext(H), lump };
  const fireball = createFireballSystem({ overlay, scene, camera, depth, sunDir, ctx, sheets, puffLights, noise, pale });
  const debris = createBlastDebris({ scene, ctx, glass, puff });
  const smoke = createSmoke({ overlay, camera, depth, sunDir, noise, grit: fireball.grit, puffLights, pale }), bits = createBits({ scene }), shock = createShock({ camera });
  let charges = [], waves = [], quality = 1, now = 0;

  function trigger(ev) {
    const b = ctx.describe(ev, camera.position);
    if (ctx.isSky) return b;
    fireball.spawn({ ...b, size: b.size * 0.55 }); // little fire, much dust
    debris.spawn(b);
    const op0 = b.openings[0];
    stones(op0.x + op0.nx * 0.45, Math.max(0.4, op0.y), op0.z + op0.nz * 0.45, Math.max(4, Math.round((10 + 9 * b.power) * b.budget)), 9 + 6 * b.power, ctx.isBrick, 0.3 + 0.1 * b.power, ctx.isBrick ? 0.88 : 0.72);
    return b;
  }

  return {
    setRun: (run, plan) => ctx.setRun(run, plan),
    /** once per run, before the plunger. high(x, z): does a house stand there */
    plan(run, high, trees) {
      const list = run.events.filter((e) => e.type === 'blast'), seen = ctx.isSky ? shownAt(list) : null;
      charges = list.map((e) => {
        const b = ctx.describe(e, camera.position), r = b.rand;
        return { e, x: e.x, y: e.y, z: e.z, t: (seen?.get(e) ?? e.tick) / 60, power: b.power, size: r(1.3, 0.72) * Math.min(1.15, 0.6 + 0.4 * b.power) * (ctx.isSky ? (e.y < 7 ? 1.75 : 1.4) : 0.8), openings: ctx.openings(e, b) };
      });
      const c = planCourse({ charges, H, sunAt: fireball.sunAt, trees, high, sky: ctx.isSky, brick: ctx.isBrick, beat: ctx.isSky ? rhythm(list, H.size.h) : [] });
      waves = c.waves; setWaves(ctx.isSky ? waves.map((w) => ({ ...w, power: w.power * (w.y < 7 ? 2.4 : 1.2) })) : waves); // the town feels it more than the camera
      smoke.load(c.puffs); bits.load(c.bits); shock.load(waves, ctx.isSky);
      this.waves = waves; this.counts = [c.puffs.length, c.bits.length];
      return c;
    },
    waves,
    glimmer: (y, k) => { if (!ctx.isSky) fireball.glimmer(y, k); },
    trigger,
    /** the moment of the run in seconds */
    show(t) {
      now = t; setMoment(t);
      smoke.show(t); bits.show(t); shock.show(t);
      if (ctx.isSky) fireball.shine(charges, t);
    },
    update(dt) { fireball.update(dt, ctx.isSky); if (!ctx.isSky) debris.update(dt); },
    setQuality(q) { quality = q; for (const s of [fireball, debris, smoke, bits, shock]) s.setQuality(q); },
    resize(v) { fireball.resize(v); smoke.resize(v); },
    warm() { fireball.warm(); debris.warm(); smoke.warm(); },
    reset() { fireball.reset(); debris.reset(); smoke.hide(); bits.hide(); shock.hide(); },
    exposureKick: () => fireball.exposureKick(),
    flash: () => fireball.flash(),
    rings: { at: shock.at, strength: shock.strength },
  };
}
