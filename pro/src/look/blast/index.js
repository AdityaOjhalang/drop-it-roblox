// Orchestrates the complete staged demolition blast (0..900 ms) per charge:
// 0 ms: flash, street/facade/dust-underside light, exposure jump & recovery
// 0..180 ms: thin air-bend shockwave, dust-ring sweep, ledge-dust jump
// 50..300 ms: bursting glittering glass, window frames, brick/concrete bits
// 40..900 ms: white->orange fireball into dark rolling smoke, directional opening jets, bouncing sparks, smoke-trailed chunks
import { createBlastContext } from './power.js';
import { createFireballSystem } from './fireball.js';
import { createShockSystem } from './shock.js';
import { createBlastDebris } from './debris.js';

export function createBlast({ overlay, scene, camera, H, depth, sunDir, sheets, puffLights, lump, dust, puff, glass, stones, noise, pale }) {
  const ctx = { ...createBlastContext(H), lump };
  const fireball = createFireballSystem({ overlay, scene, camera, depth, sunDir, ctx, sheets, puffLights, noise, pale });
  const shock = createShockSystem({ camera, ctx, dust, puff });
  const debris = createBlastDebris({ scene, ctx, glass, puff });

  function trigger(ev) {
    const b = ctx.describe(ev, camera.position);
    fireball.spawn(b);
    shock.spawn(b);
    debris.spawn(b);

    // Concrete crumbs & brick bits bursting out of primary opening (scaled by power & salvo budget)
    const op0 = b.openings[0];
    const nRocks = Math.max(6, Math.round((20 + 18 * b.power) * b.budget));
    stones(
      op0.x + op0.nx * 0.45,
      Math.max(0.4, op0.y),
      op0.z + op0.nz * 0.45,
      nRocks,
      (9 + 6 * b.power) * (ctx.isSky ? 1.35 : 1.0),
      ctx.isBrick,
      0.34 + 0.14 * b.power,
      ctx.isBrick ? 0.88 : 0.72,
    );
    return b;
  }

  return {
    setRun: (run, plan) => ctx.setRun(run, plan),
    trigger,
    glimmer: (y, k) => fireball.glimmer(y, k),
    update(dt) {
      fireball.update(dt);
      shock.update(dt);
      debris.update(dt);
    },
    setQuality(q) {
      fireball.setQuality(q);
      shock.setQuality(q);
      debris.setQuality(q);
    },
    resize(v) { fireball.resize(v); },
    warm() {
      fireball.warm();
      debris.warm();
    },
    reset() {
      fireball.reset();
      shock.reset();
      debris.reset();
    },
    exposureKick: () => fireball.exposureKick(),
    flash: () => fireball.flash(),
    shockWaves: shock.waves,
  };
}
