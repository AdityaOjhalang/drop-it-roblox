// The wave itself, for post.js: a thin shell of pressed air that runs out from each charge as in real.js (shockRadius) and bends what is seen through its rim.
// One wave for the charges of one floor: a great one from the foot, smaller ones above. The strongest six of a moment are shown. A function of the moment, like everything of the blast.
import * as THREE from 'three';
import { shockRadius } from '../real.js';

export const RINGS = 6;
const LASTS = 0.6; // s of the run, then nothing is left of it

export function createShock({ camera }) {
  const at = Array.from({ length: RINGS }, () => new THREE.Vector4(0, 0, -1, 0)), strength = new Float32Array(RINGS), v = new THREE.Vector3(), best = [];
  let list = [], quality = 1;
  return {
    at, strength, // at: middle in the eye's space and radius
    load(waves, tower) { list = waves.map((w) => ({ ...w, k: !tower ? 0.24 : w.y < 7 ? 1.05 : 0.32 })); }, // the low houses are seen from near by
    show(t) {
      strength.fill(0); best.length = 0;
      if (quality < 0.45) return;
      for (const c of list) {
        const a = t - c.t; if (a <= 0 || a > LASTS) continue;
        const r = shockRadius(a, c.power), fade = 1 - a / LASTS;
        best.push([c.k * Math.min(1.3, c.power) * fade * Math.min(1, a / 0.012) * (50 / (50 + r)), r, c]);
      }
      best.sort((a, b) => b[0] - a[0]);
      camera.updateMatrixWorld();
      for (let i = 0; i < Math.min(RINGS, best.length); i++) { const [k, r, c] = best[i]; v.set(c.x, c.y, c.z).applyMatrix4(camera.matrixWorldInverse); at[i].set(v.x, v.y, v.z, r); strength[i] = Math.min(2, k); }
    },
    hide() { strength.fill(0); },
    setQuality(q) { quality = q; },
  };
}
