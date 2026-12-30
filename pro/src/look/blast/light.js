// The light of the fireballs on everything round them: front, street, near houses, dust and the floor behind the glass. A function of the moment.
import * as THREE from 'three';
import { seeded } from '../geo.js';
import { once } from '../breath.js';

const LAMPS = 8;

/** 64 x 64 x 64, repeating: grit, noise of five sizes laid over each other, no round lumps in it */
export const grit = once(function* () {
  const S = 64, r = seeded(91), sum = new Float32Array(S * S * S);
  let weight = 0.42;
  for (const cells of [4, 8, 16, 32]) {
    const grid = Float32Array.from({ length: cells ** 3 }, () => r()), w = S / cells, m = cells - 1;
    const at = (x, y, z) => grid[(x & m) + ((y & m) + (z & m) * cells) * cells];
    for (let z = 0, o = 0; z < S; z++) { yield; for (let y = 0; y < S; y++) for (let x = 0; x < S; x++, o++) {
      const ix = (x / w) | 0, iy = (y / w) | 0, iz = (z / w) | 0;
      let a = x / w - ix, b = y / w - iy, c = z / w - iz;
      a *= a * (3 - 2 * a); b *= b * (3 - 2 * b); c *= c * (3 - 2 * c);
      const low = (at(ix, iy, iz) * (1 - a) + at(ix + 1, iy, iz) * a) * (1 - b) + (at(ix, iy + 1, iz) * (1 - a) + at(ix + 1, iy + 1, iz) * a) * b;
      const high = (at(ix, iy, iz + 1) * (1 - a) + at(ix + 1, iy, iz + 1) * a) * (1 - b) + (at(ix, iy + 1, iz + 1) * (1 - a) + at(ix + 1, iy + 1, iz + 1) * a) * b;
      sum[o] += (low * (1 - c) + high * c) * weight;
    } }
    weight *= 0.68;
  }
  const mean = sum.reduce((a, b) => a + b, 0) / sum.length;
  return Uint8Array.from(sum, (v) => Math.max(0, Math.min(255, 127 + (v - mean) * 420)));
});
function gritBlock() {
  const S = 64, t = new THREE.Data3DTexture(grit(), S, S, S);
  t.format = THREE.RedFormat;
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  return t;
}

export function createFireLight({ scene, camera, sunDir, ctx, puffLights }) {
  const sun = sunDir, { uBlastPos, uBlastCol } = puffLights, look = new THREE.Vector3();
  const lamps = Array.from({ length: LAMPS }, () => { const light = new THREE.PointLight('#ffb765', 0, 56, 1.5); scene.add(light); return light; });
  const mild = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0.3 : 1; // the whole picture jumps less for those who ask for it
  let jump = 0, veil = 0, share = 1, groups = [];

  /** is this place in the shadow of the standing house? */
  function sunAt(x, y, z) {
    let t0 = 0, t1 = 1e9;
    for (const [p, d, lo, hi] of [[x, sun.x, -ctx.halfW, ctx.halfW], [y, sun.y, 0, ctx.height], [z, sun.z, -ctx.halfD, ctx.halfD]]) {
      if (Math.abs(d) < 1e-4) { if (p < lo || p > hi) return 1; continue; }
      const a = (lo - p) / d, b = (hi - p) / d;
      t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b));
    }
    return t1 - t0 > 1.5 ? 0.22 : 1;
  }

  /** how bright a fire is at its age: a hard flash, then the glow of the ball */
  const bright = (a, burn) => a < 0 || a > burn * 2.2 ? 0 : Math.min(1, a / 0.012) * (0.75 * Math.exp(-a / 0.045) + 0.55 * Math.exp(-((a / burn) ** 1.6) * 1.3));
  const lit = [];
  return {
    sunAt, grit: gritBlock(),
    /** how much of the light reaches things: a lens inside the burning floor takes less */
    share(k) { share = k; },
    /** fires that burn on one side of one floor share a lamp: many small lights would be cut off one by one */
    load(fires) {
      groups = [];
      for (const f of fires) {
        if (f.small) continue;
        const key = [Math.round(f.y / 9), Math.sign(f.dx) * (Math.abs(f.dx) > Math.abs(f.dz)), Math.sign(f.dz) * (Math.abs(f.dz) >= Math.abs(f.dx)), ctx.isTower ? 0 : Math.round(f.x / 16)].join();
        const g = groups.find((o) => o.key === key && f.t0 - o.last < 0.7) ?? (groups.push({ key, list: [], last: 0 }), groups.at(-1));
        g.list.push(f); g.last = Math.max(g.last, f.t0);
      }
    },
    show(t) {
      lit.length = 0;
      for (const g of groups) {
        let k = 0, x = 0, y = 0, z = 0, r = 0;
        for (const f of g.list) { const b = bright(t - f.t0, f.burn) * f.r * f.r; k += b; x += f.x * b + f.dx * b * 1.1; y += f.y * b; z += f.z * b + f.dz * b * 1.1; r = Math.max(r, f.r); }
        if (k > 0.05) lit.push({ k: k / (1 + k / 160), x: x / k, y: y / k, z: z / k, r, nx: g.list[0].dx, nz: g.list[0].dz });
      }
      lit.sort((a, b) => b.k - a.k);
      for (let i = 0; i < LAMPS; i++) {
        const l = lamps[i], on = lit[i >> 1], out = i & 1;
        if (!on) { l.intensity = 0; continue; }
        const far = Math.hypot(on.nx, on.nz) || 1, way = out ? on.r * 0.9 : -on.r * 0.8 - far;
        l.position.set(on.x + on.nx / far * way, Math.max(1.6, on.y + (out ? on.r * 0.25 : 0)), on.z + on.nz / far * way);
        l.distance = out ? on.r * 13 : on.r * 5; l.intensity = on.k * (out ? 17 : 12) * share;
        l.color.setRGB(1, 0.50, 0.13);
      }
      for (let i = 0; i < 4; i++) {
        const on = lit[i];
        if (!on) { uBlastPos[i].set(0, -500, 0, 1); uBlastCol[i].set(0, 0, 0); continue; }
        const k = Math.min(1.7, on.k * 0.025) * share;
        uBlastPos[i].set(on.x, on.y, on.z, on.r * 6); uBlastCol[i].set(1.5 * k, 0.66 * k, 0.16 * k);
      }
      const near = lit[0] ? Math.min(1, lit[0].k / 60) * Math.min(1, 70 / Math.max(30, camera.position.distanceTo(look.set(lit[0].x, lit[0].y, lit[0].z)))) : 0;
      jump = 0.10 * near * share; veil = 0.012 * near * share;
    },
    hide() { for (const l of lamps) l.intensity = 0; for (let i = 0; i < 4; i++) { uBlastPos[i].set(0, -500, 0, 1); uBlastCol[i].set(0, 0, 0); } jump = veil = 0; },
    exposureKick: () => jump * mild,
    flash: () => veil * mild,
  };
}
