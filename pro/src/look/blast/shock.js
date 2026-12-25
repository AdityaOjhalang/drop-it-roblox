// 0..180 ms shockwave system:
// 1. Thin screen-space spherical air-bend refraction (no flat white cartoon rings in the sky!).
// 2. Traveling radial wavefront that sweeps existing dust & drives ground/facade dust rings.
// 3. Loose dust jumping off nearby building ledges & balconies as the wave climbs the facade.
import * as THREE from 'three';

const MAX_WAVES = 6;

export function createShockSystem({ camera, ctx, dust, puff }) {
  const waves = Array.from({ length: MAX_WAVES }, () => ({ live: false }));
  const screenWaves = Array.from({ length: 4 }, () => new THREE.Vector4(0.5, 0.5, 0, 0)); // uv.x, uv.y, screenRadius, strength
  const tmp = new THREE.Vector3(), tmpR = new THREE.Vector3(), right = new THREE.Vector3();
  let wn = 0, quality = 1;

  function spawn(b) {
    const { x, y, z, power, budget, farBoost, rand, openings } = b;
    const op = openings[0];
    const w = waves[(wn = (wn + 1) % MAX_WAVES)];
    const speed = ctx.isSky ? 115 : ctx.isTower ? 86 : 62; // m/s apparent wave front
    const maxR = (ctx.isSky ? 34 : ctx.isTower ? 24 : 17) * (0.75 + 0.35 * power) * Math.min(1.8, farBoost * 0.72);
    const dur = Math.min(0.22, Math.max(0.13, maxR / speed));

    Object.assign(w, {
      live: true, age: 0, dur,
      x: op.x + op.nx * 0.5, y: op.y, z: op.z + op.nz * 0.5,
      ox: x, oy: y, oz: z,
      power, speed, maxR, prevR: 0,
      ledgeCursor: 0,
    });

    // Crisp low ground-skimming dust ring at ground-floor blasts (never giant rings floating in the sky)
    if (y < 6.5) {
      const nRing = Math.max(6, Math.round((ctx.isBrick ? 16 : 18) * quality * budget));
      const ringCol = ctx.isBrick ? '#857772' : '#aba69c';
      for (let i = 0; i < nRing; i++) {
        const a = (i / nRing) * Math.PI * 2 + rand(0.22, -0.22);
        const speedR = (15 + rand(11, 2)) * (0.75 + 0.35 * power);
        puff(
          x + Math.cos(a) * 1.4,
          Math.max(0.22, rand(0.55, 0.22)),
          z + Math.sin(a) * 1.4,
          Math.cos(a) * speedR,
          rand(0.45, -0.05),
          Math.sin(a) * speedR,
          rand(0.75, 0.42) * (0.8 + 0.3 * power),
          rand(1.3, 0.65),
          rand(0.46, 0.28),
          rand(1.35, 0.75),
          ringCol,
          3.8,
        );
      }
    }

    // Immediate ledge-dust shake on nearby sills & balconies (0..150 ms) — never above roof top
    const ledgeRange = (ctx.isSky ? 28 : 18) * (0.78 + 0.3 * power);
    const maxLedges = Math.max(4, Math.round(14 * quality * budget));
    let spawned = 0;
    const ledgeCol = ctx.isBrick ? '#897a74' : '#b2ada2';
    for (let i = 0; i < ctx.ledges.length && spawned < maxLedges; i++) {
      const L = ctx.ledges[(i * 7 + (b.seq * 13)) % ctx.ledges.length];
      const dy = L.y - y;
      if (dy < -2.5 || dy > ledgeRange || (ctx.isBrick && L.y > y + 12)) continue;
      const dist = Math.hypot(L.x - x, dy, L.z - z);
      if (dist > ledgeRange || dist < 1.2) continue;
      if (rand() > 0.48 * power) continue;
      spawned++;
      const kick = (1.6 + rand(2.2)) * (1 - dist / ledgeRange) * power;
      puff(
        L.x + rand(0.5, -0.5),
        L.y + 0.08,
        L.z + rand(0.5, -0.5),
        L.nx * kick * 1.8 + rand(0.8, -0.8),
        Math.min(1.6, kick * 0.85),
        L.nz * kick * 1.8 + rand(0.8, -0.8),
        rand(0.55, 0.28) * (ctx.isSky ? 1.5 : 1.0),
        rand(0.85, 0.42),
        rand(0.36, 0.20),
        rand(1.15, 0.60),
        ledgeCol,
        3.2,
      );
    }
  }

  function update(dt) {
    // 1. Advance traveling shockwaves and sweep existing dust particles smoothly as the shell passes
    for (const w of waves) {
      if (!w.live) continue;
      w.age += dt;
      if (w.age >= w.dur) { w.live = false; continue; }
      const u = w.age / w.dur;
      const curR = w.maxR * (1 - Math.pow(1 - u, 1.85));
      const bandLo = Math.max(0.4, w.prevR - 1.5);
      const bandHi = curR + 2.2;
      const pushStr = (1 - u) * 14.0 * w.power;
      if (pushStr > 0.5 && dt > 0) {
        for (let i = 0; i < dust.length; i++) {
          const o = dust[i];
          if (!o.live) continue;
          const dx = o.x - w.ox, dy = o.y - w.oy, dz = o.z - w.oz;
          const d = Math.hypot(dx, dy, dz);
          if (d >= bandLo && d <= bandHi && d > 0.2) {
            const k = pushStr * dt * 16.0 / d;
            o.vx += dx * k;
            o.vy += Math.min(2.5, dy * k * 0.45);
            o.vz += dz * k;
          }
        }
      }
      w.prevR = curR;
    }

    // 2. Project up to 4 active spherical air-bend fronts to screen space for post.js refraction
    for (let i = 0; i < 4; i++) screenWaves[i].set(0.5, 0.5, 0, 0);
    if (quality < 0.5) return; // keep light/phone mode zero-cost

    right.setFromMatrixColumn(camera.matrixWorld, 0).normalize();
    let slot = 0;
    for (const w of waves) {
      if (!w.live || slot >= 4) continue;
      const u = w.age / w.dur;
      tmp.set(w.x, w.y, w.z);
      const camDist = tmp.distanceTo(camera.position);
      const pNdc = tmp.clone().project(camera);
      if (pNdc.z < -1 || pNdc.z > 1) continue;
      const uvX = pNdc.x * 0.5 + 0.5;
      const uvY = pNdc.y * 0.5 + 0.5;
      if (uvX < -0.4 || uvX > 1.4 || uvY < -0.4 || uvY > 1.4) continue;

      const worldR = w.maxR * (1 - Math.pow(1 - u, 1.85));
      tmpR.set(w.x, w.y, w.z).addScaledVector(right, worldR).project(camera);
      const radUv = Math.max(0.012, Math.min(0.55, Math.hypot((tmpR.x - pNdc.x) * 0.5 * camera.aspect, (tmpR.y - pNdc.y) * 0.5)));
      // Smooth attack + clean fade (thin air bend, never cartoon rings!)
      const env = Math.min(1, u / 0.14) * Math.pow(1 - u, 1.65);
      const strength = Math.min(1.0, env * w.power * Math.min(1.25, 48 / Math.max(12, camDist)));
      screenWaves[slot++].set(uvX, uvY, radUv, strength);
    }
  }

  function reset() {
    for (const w of waves) w.live = false;
    for (let i = 0; i < 4; i++) screenWaves[i].set(0.5, 0.5, 0, 0);
  }

  return {
    spawn,
    update,
    reset,
    setQuality(q) { quality = q; },
    waves: screenWaves,
  };
}
