// Blast-ejected debris (50..900 ms):
// - Tumbling dark metal window frames / mullions bursting outwards with glittering glass
// - Bouncing incandescent orange-gold sparks (with real street/pavement bounces!)
// - Hero concrete/brick flying pieces leaving thin tapering smoke trails behind them
import * as THREE from 'three';

const MAX_FRAMES = 420;
const MAX_EMBERS = 1400;
const MAX_TRAILERS = 96;

export function createBlastDebris({ scene, ctx, glass, puff }) {
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), eu = new THREE.Euler();
  const pos = new THREE.Vector3(), sc = new THREE.Vector3(), dir = new THREE.Vector3();
  const Z = new THREE.Vector3(0, 0, 1);
  const col = new THREE.Color();
  let quality = 1;

  // 1. Tumbling window frame / mullion bars (instanced dark steel/alu strips)
  const frameGeo = new THREE.BoxGeometry(0.08, 0.08, 1.0);
  const frameMat = new THREE.MeshStandardMaterial({ color: '#2b3238', roughness: 0.45, metalness: 0.55 });
  const frameMesh = new THREE.InstancedMesh(frameGeo, frameMat, MAX_FRAMES);
  frameMesh.frustumCulled = false;
  frameMesh.castShadow = true;
  frameMesh.receiveShadow = false;
  frameMesh.count = 0;
  scene.add(frameMesh);
  const frames = Array.from({ length: MAX_FRAMES }, () => ({ live: false }));
  let fn = 0;

  // 2. Bouncing incandescent sparks (cool from blazing white-yellow -> vivid orange -> red embers)
  const emberGeo = new THREE.BoxGeometry(0.042, 0.042, 1.0);
  const emberMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 1, 1) });
  const emberMesh = new THREE.InstancedMesh(emberGeo, emberMat, MAX_EMBERS);
  emberMesh.frustumCulled = false;
  emberMesh.count = 0;
  emberMesh.setColorAt(0, new THREE.Color(1, 1, 1));
  scene.add(emberMesh);
  const embers = Array.from({ length: MAX_EMBERS }, () => ({ live: false }));
  let en = 0;

  // 3. Hero flying chunks with smoke trails
  const chunkGeo = ctx.lump;
  const chunkMat = new THREE.MeshStandardMaterial({
    color: ctx.isBrick ? '#7a4435' : '#5f5b54',
    roughness: 0.92,
    metalness: 0.05,
  });
  const chunkMesh = new THREE.InstancedMesh(chunkGeo, chunkMat, MAX_TRAILERS);
  chunkMesh.frustumCulled = false;
  chunkMesh.castShadow = true;
  chunkMesh.count = 0;
  scene.add(chunkMesh);
  const trailers = Array.from({ length: MAX_TRAILERS }, () => ({ live: false }));
  let tn = 0;

  function spawn(b) {
    const { power, budget, farBoost, openings, rand } = b;
    const countMult = quality * budget;
    const nOps = Math.min(openings.length, quality < 0.6 ? 1 : 2);
    const vBoost = (0.78 + 0.34 * power) * (ctx.isSky ? Math.min(1.85, 0.9 + farBoost * 0.32) : ctx.isTower ? 1.25 : 1.0);

    for (let oi = 0; oi < nOps; oi++) {
      const op = openings[oi];
      const opW = oi === 0 ? 1.0 : 0.65;

      // A. Bursting glittering glass shards right out of the window bay (50..300 ms)
      const nGlass = Math.max(4, Math.round((ctx.isSky ? 16 : 22) * countMult * opW * (0.7 + 0.4 * power)));
      for (let i = 0; i < nGlass; i++) {
        const sp = rand(18, 5.5) * vBoost;
        const spread = rand(0.75, -0.75);
        const gx = op.nx * Math.cos(spread) - op.nz * Math.sin(spread);
        const gz = op.nx * Math.sin(spread) + op.nz * Math.cos(spread);
        const sz = rand(ctx.isSky ? 0.56 : 0.30, ctx.isSky ? 0.20 : 0.09);
        glass.take({
          x: op.x + rand(op.w * 0.42, -op.w * 0.42),
          y: Math.max(0.35, op.y + rand(op.h * 0.4, -op.h * 0.4)),
          z: op.z + rand(0.35, -0.35),
          vx: gx * sp + rand(2.4, -2.4),
          vy: rand(4.5, -1.2) * (0.7 + 0.3 * power),
          vz: gz * sp + rand(2.4, -2.4),
          g: ctx.isSky ? rand(7.8, 5.2) : 9.8,
          spin: rand(18, -18),
          sx: sz, sy: sz * rand(2.1, 0.6), sz,
          life: rand(4.5, 2.2),
        }, ctx.isSky ? '#a4eaf2' : '#dff4fa');
      }

      // B. Window frames / dark mullion bars spinning out with the glass
      const nFrames = Math.max(1, Math.round((1 + power * 2) * countMult * opW));
      const fCap = Math.max(30, Math.round(MAX_FRAMES * quality));
      for (let i = 0; i < nFrames; i++) {
        const f = frames[(fn = (fn + 1) % fCap)];
        const sp = rand(14, 4.5) * vBoost;
        const spread = rand(0.65, -0.65);
        const fx = op.nx * Math.cos(spread) - op.nz * Math.sin(spread);
        const fz = op.nx * Math.sin(spread) + op.nz * Math.cos(spread);
        Object.assign(f, {
          live: true, age: 0, life: rand(6.5, 3.5), rest: false,
          x: op.x + rand(op.w * 0.38, -op.w * 0.38),
          y: Math.max(0.45, op.y + rand(op.h * 0.35, -op.h * 0.35)),
          z: op.z + rand(0.3, -0.3),
          vx: fx * sp + rand(2.0, -2.0),
          vy: rand(4.8, 0.4),
          vz: fz * sp + rand(2.0, -2.0),
          rx: rand(6.28), ry: rand(6.28), rz: rand(6.28),
          vrx: rand(12, -12), vry: rand(10, -10), vrz: rand(12, -12),
          len: rand(1.15, 0.3) * (ctx.isSky ? 1.5 : 1.0),
          thick: rand(0.95, 0.45) * (ctx.isSky ? 1.6 : 1.0),
        });
      }

      // C. Incandescent sparks that arc outward and bounce sharply off the street/pavement
      const nEmbers = Math.max(10, Math.round((30 + Math.round(power * 24)) * countMult * opW));
      const eCap = Math.max(120, Math.round(MAX_EMBERS * quality));
      for (let i = 0; i < nEmbers; i++) {
        const em = embers[(en = (en + 1) % eCap)];
        const sp = rand(30, 8.5) * vBoost;
        const spread = rand(0.95, -0.95);
        const ex = op.nx * Math.cos(spread) - op.nz * Math.sin(spread);
        const ez = op.nx * Math.sin(spread) + op.nz * Math.cos(spread);
        Object.assign(em, {
          live: true, age: 0, life: rand(0.92, 0.36) * (ctx.isSky ? 1.25 : 1.0),
          x: op.x + op.nx * 0.45 + rand(0.6, -0.6),
          y: Math.max(0.35, op.y + rand(0.6, -0.45)),
          z: op.z + op.nz * 0.45 + rand(0.6, -0.6),
          vx: ex * sp + rand(4.5, -4.5),
          vy: rand(9.5, -2.0) * (0.75 + 0.3 * power),
          vz: ez * sp + rand(4.5, -4.5),
          drag: rand(1.25, 0.45),
          bounce: rand(0.64, 0.44),
          temp: rand(1.15, 0.82),
          width: (ctx.isSky ? 2.2 : ctx.isTower ? 1.3 : 0.5) * rand(1.25, 0.7),
        });
      }
    }

    // D. Hero concrete/brick projectiles leaving thin curling smoke trails (80..750 ms)
    const op0 = openings[0];
    const nTrail = quality < 0.5
      ? Math.max(1, Math.round(2 * budget))
      : Math.max(2, Math.round((3 + Math.round(power * 4)) * budget));
    const tCap = Math.max(16, Math.round(MAX_TRAILERS * quality));
    for (let i = 0; i < nTrail; i++) {
      const tr = trailers[(tn = (tn + 1) % tCap)];
      const sp = rand(21, 10) * vBoost;
      const spread = rand(0.72, -0.72);
      const tx = op0.nx * Math.cos(spread) - op0.nz * Math.sin(spread);
      const tz = op0.nx * Math.sin(spread) + op0.nz * Math.cos(spread);
      Object.assign(tr, {
        live: true, age: 0, life: rand(0.85, 0.48),
        x: op0.x + op0.nx * 0.6 + rand(0.6, -0.6),
        y: Math.max(0.5, op0.y + rand(0.5, -0.3)),
        z: op0.z + op0.nz * 0.6 + rand(0.6, -0.6),
        vx: tx * sp + rand(2.5, -2.5),
        vy: rand(6.8, 1.4) * (ctx.isSky ? 1.25 : 1.0),
        vz: tz * sp + rand(2.5, -2.5),
        rx: rand(6.28), ry: rand(6.28), rz: rand(6.28),
        spin: rand(14, -14),
        scale: rand(0.5, 0.2) * (ctx.isSky ? 1.7 : 1.0),
        emitAcc: 0,
        dark: rand() < 0.55,
      });
    }
  }

  function update(dt) {
    // 1. Window frames
    let fnCount = 0;
    for (const f of frames) {
      if (!f.live) continue;
      if ((f.age += dt) >= f.life) { f.live = false; continue; }
      if (!f.rest) {
        f.vy -= 9.8 * dt;
        f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt;
        f.rx += f.vrx * dt; f.ry += f.vry * dt; f.rz += f.vrz * dt;
        if (f.y < 0.07) {
          f.y = 0.07;
          if (Math.abs(f.vy) < 1.8) { f.rest = true; f.rx = 0; f.rz = 0; }
          else { f.vy = Math.abs(f.vy) * 0.28; f.vx *= 0.55; f.vz *= 0.55; f.vrx *= 0.45; f.vrz *= 0.45; }
        }
      }
      q.setFromEuler(eu.set(f.rx, f.ry, f.rz));
      frameMesh.setMatrixAt(fnCount++, m4.compose(pos.set(f.x, f.y, f.z), q, sc.set(f.thick, f.thick, f.len)));
    }
    frameMesh.count = fnCount;
    frameMesh.instanceMatrix.needsUpdate = true;

    // 2. Bouncing sparks (high-contrast glowing streaks that hop across the asphalt)
    let enCount = 0;
    for (const em of embers) {
      if (!em.live) continue;
      if ((em.age += dt) >= em.life) { em.live = false; continue; }
      const k = Math.exp(-em.drag * dt);
      em.vx *= k; em.vz *= k;
      em.vy -= 13.5 * dt;
      em.x += em.vx * dt; em.y += em.vy * dt; em.z += em.vz * dt;
      if (em.y < 0.05) {
        em.y = 0.05;
        em.vy = Math.max(0.8, Math.abs(em.vy) * em.bounce);
        em.vx = em.vx * 0.72 + (Math.sin(em.x * 17.3) * 1.4);
        em.vz = em.vz * 0.72 + (Math.cos(em.z * 19.1) * 1.4);
      }
      const speed = Math.hypot(em.vx, em.vy, em.vz);
      if (speed < 0.1) continue;
      dir.set(em.vx / speed, em.vy / speed, em.vz / speed);
      q.setFromUnitVectors(Z, dir);
      const u = em.age / em.life;
      const len = Math.max(0.14, speed * (ctx.isSky ? 0.04 : 0.03) * (1 - u * 0.35));
      emberMesh.setMatrixAt(enCount, m4.compose(pos.set(em.x, em.y, em.z), q, sc.set(em.width, em.width, len)));
      // Cool from incandescent white-gold -> blazing orange -> deep ember red
      const cool = Math.max(0, 1 - u * 1.05) * em.temp;
      col.setRGB(
        18.0 * Math.pow(cool, 0.7),
        10.5 * Math.pow(cool, 1.35),
        2.8 * Math.pow(cool, 2.5),
      );
      emberMesh.setColorAt(enCount, col);
      enCount++;
    }
    emberMesh.count = enCount;
    emberMesh.instanceMatrix.needsUpdate = true;
    if (emberMesh.instanceColor) emberMesh.instanceColor.needsUpdate = true;

    // 3. Smoke-trailed hero flying pieces
    let tnCount = 0;
    const emitStep = quality < 0.6 ? 0.036 : 0.018;
    for (const tr of trailers) {
      if (!tr.live) continue;
      if ((tr.age += dt) >= tr.life) { tr.live = false; continue; }
      tr.vy -= 11.5 * dt;
      tr.x += tr.vx * dt; tr.y += tr.vy * dt; tr.z += tr.vz * dt;
      tr.rx += tr.spin * dt; tr.rz += tr.spin * 0.7 * dt;
      if (tr.y < 0.12) { tr.live = false; continue; }
      tr.emitAcc += dt;
      const u = tr.age / tr.life;
      while (tr.emitAcc >= emitStep) {
        tr.emitAcc -= emitStep;
        const trailSize = (0.28 + u * 0.24) * (ctx.isSky ? 1.85 : 1.0);
        puff(
          tr.x, tr.y, tr.z,
          tr.vx * 0.06, 0.25, tr.vz * 0.06,
          trailSize,
          trailSize * 1.4,
          (1 - u) * 0.42,
          0.52 + (1 - u) * 0.35,
          tr.dark ? '#524f4c' : (ctx.isBrick ? '#80706b' : '#969188'),
          4.2,
        );
      }
      q.setFromEuler(eu.set(tr.rx, tr.ry, tr.rz));
      chunkMesh.setMatrixAt(tnCount++, m4.compose(pos.set(tr.x, tr.y, tr.z), q, sc.set(tr.scale * 1.2, tr.scale * 0.75, tr.scale)));
    }
    chunkMesh.count = tnCount;
    chunkMesh.instanceMatrix.needsUpdate = true;
  }

  function warm() {
    const m0 = new THREE.Matrix4().makeTranslation(0, -200, 0).scale(new THREE.Vector3(0.001, 0.001, 0.001));
    const c0 = new THREE.Color(1, 1, 1);
    for (const m of [frameMesh, emberMesh, chunkMesh]) {
      m.setMatrixAt(0, m0);
      if (m.instanceColor) m.setColorAt(0, c0);
      m.count = 1;
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  }

  function reset() {
    for (const f of frames) f.live = false;
    for (const em of embers) em.live = false;
    for (const tr of trailers) tr.live = false;
    frameMesh.count = emberMesh.count = chunkMesh.count = 0;
  }

  return {
    spawn,
    update,
    warm,
    reset,
    setQuality(q) { quality = q; },
  };
}
