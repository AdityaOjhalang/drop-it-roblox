// Works the built page like a player: buttons, mouse, keys, touch, pick, marks, a run. Fails on any page error.
//   node tools/turn.mjs node tools/look-test.mjs
import assert from 'node:assert/strict';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';

process.chdir(fileURLToPath(new URL('..', import.meta.url)));
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const errors = [];
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  page.on('pageerror', (e) => errors.push(e.stack));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(pathToFileURL('release/look.html').href);
  await page.waitForFunction(() => window.__look, null, { timeout: 90000 });
  const wait = (ms = 700) => page.waitForTimeout(ms);
  const at = () => page.evaluate(() => window.__look.view.camera.position.toArray());
  const moved = async (act, what) => { const a = await at(); await act(); await wait(300); assert.notDeepEqual(await at(), a, what); };

  await moved(async () => { await page.mouse.move(800, 300); await page.mouse.down(); await page.mouse.move(950, 330, { steps: 4 }); await page.mouse.up(); }, 'drag turns');
  await moved(() => page.mouse.wheel(0, 300), 'wheel zooms');
  await moved(async () => { await page.keyboard.down('KeyW'); await wait(300); await page.keyboard.up('KeyW'); }, 'W flies');
  await page.click('[data-a=home]'); await wait(1300);

  // the column nearest to the middle of the front row can be picked and marked
  const found = await page.evaluate(() => {
    const v = window.__look.view;
    v.setCut(0); for (let i = 0; i < 90; i++) v.render(1 / 30);
    v.setCamera([-3, 3, 24], [-3, 1, 6]); v.render();
    const box = v.renderer.domElement.getBoundingClientRect();
    const p = v.camera.position.clone().set(-3, 0.8, 6.3 + 0.26).project(v.camera);
    return v.pick((p.x + 1) / 2 * box.width, (1 - p.y) / 2 * box.height);
  });
  assert.equal(found, 'C4-0', 'pick');
  await page.evaluate(() => {
    const v = window.__look.view;
    for (const state of ['hover', 'chosen', 'charged', 'weakened', 'wrapped', 'removed', null]) { v.mark('C4-0', state, { delay: 0.5 }); v.render(); }
    v.mark('P1-0', 'removed'); v.mark('WA-0', 'weakened'); v.mark('S-0', 'removed'); v.render(); v.mark('P1-0', null); v.mark('S-0', null);
    v.setCut(null); v.setXray(true); v.setUse(window.__look.usePercent()); v.render(); v.setXray(false); v.setUse(null); v.photo(true); v.render(); v.photo(false);
    for (let f = 0; f < 6; f++) v.inside(f, 0.01), v.render(0.1);
    v.jump('home', 0.01); v.jump({ column: 'B2-0' }, 0.01); v.jump({ floor: 3 }, 0.01); v.render(0.1); v.jump('home', 0.01);
    for (const q of ['phone', 'middle', 'pc']) v.setQuality(q), v.render();
  });

  await page.click('[data-a=slow]'); await page.click('[data-a=slow]');
  await page.click('[data-a=fire]');
  await page.waitForFunction(() => window.__look.view.tick > 200, null, { timeout: 60000 });
  console.log('running', await page.evaluate(() => window.__look.view.stats));
  // back in time, to the end, and away again
  await page.evaluate(() => { const v = window.__look.view; v.play(false); v.setPose(100); v.render(); v.setPose(1e9); v.render(); v.setRun(null); v.render(); });
  await page.screenshot({ path: 'out/look/rebuilt.png' });

  const phone = await browser.newPage({ viewport: { width: 390, height: 796 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  phone.on('pageerror', (e) => errors.push(e.stack));
  await phone.goto(pathToFileURL('release/look.html').href);
  await phone.waitForFunction(() => window.__look, null, { timeout: 90000 });
  const cdp = await phone.context().newCDPSession(phone);
  const touch = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
  const where = () => phone.evaluate(() => window.__look.view.camera.position.length());
  const before = await where();
  await touch('touchStart', [[150, 350], [250, 450]]); await touch('touchMove', [[100, 300], [300, 500]]); await touch('touchEnd', []);
  await phone.waitForTimeout(300);
  assert.ok((await where()) < before, 'two fingers zoom');
  await phone.screenshot({ path: 'out/look/phone-page.png' });
  console.log('phone level', await phone.evaluate(() => window.__look.view.stats.level));
  await phone.close();

  // Roof & falling-piece integrity check across the good plans of all four houses:
  // at every tick of the fall, no drawn roof piece is > 1.5 m above the falling mass and no non-blast/landing piece rises > 1 m
  for (const [name, q, planExpr] of [
    ['harbour-house', '?q=phone', 'L.sim.examples.foldWell'],
    ['brick-house', '?q=phone&building=brick-house&goal=footprint', "L.sim.levelExamples['brick-house'].footprint.good"],
    ['pencil-office', '?q=phone&building=pencil-office&goal=strip', "L.sim.levelExamples['pencil-office'].strip.good"],
    ['glass-tower', '?q=phone&building=glass-tower&goal=sections-down', "L.sim.levelExamples['glass-tower']['sections-down'].good"],
  ]) {
    const p = await browser.newPage({ viewport: { width: 800, height: 450 } });
    p.on('pageerror', (e) => errors.push(e.stack));
    p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await p.goto(`${pathToFileURL('release/look.html').href}${q}`);
    await p.waitForFunction(() => window.__look, null, { timeout: 90000 });
    const res = await p.evaluate(async (expr) => {
      const L = window.__look, v = L.view, H = v.building, bodies = H.bodies;
      v.pause(true);
      const run = await L.run(eval(expr));
      v.setRun(run);
      const texData = v.scene.userData.bodyTex.image.data;
      const roofParts = H.parts.filter((pt) => pt.roof && pt.bd >= 0 && !pt.glass && pt.k !== 'raw').map((pt) => {
        const c = pt.k === 'box' ? pt.c : pt.a.map((x, k) => (x + pt.b[k]) / 2);
        return { bd: pt.bd, c, rest: bodies[pt.bd].pos, skin: pt.skin, minY: c[1], simMinY: c[1], maxRise: 0 };
      });
      const end = run.pose(run.ticks);
      const maxStorey = Math.max(...bodies.map((b) => b.storey));
      const roofBodies = bodies.map((b, i) => [b, i]).filter(([b]) => b.storey === maxStorey);
      const landTick = new Map();
      for (const [b, i] of roofBodies) {
        const ey = end[i * 7 + 1];
        let lt = run.ticks, fell = false, prevY = b.pos[1];
        for (let t = 2; t <= run.ticks; t += 2) {
          const py = run.pose(t)[i * 7 + 1], vy = (py - prevY) * 30;
          prevY = py;
          if (vy < -5 && b.pos[1] - py > 2) fell = true;
          if (py - ey < 1.8 || (fell && vy > -1.5 && py < Math.max(12, ey + 4))) { lt = t; break; }
        }
        landTick.set(i, lt);
      }
      const instMeshes = v.scene.children.filter((c) => c.isInstancedMesh);
      const boxInsts = instMeshes.filter((m) => m.geometry?.type === 'BoxGeometry' && !(m.geometry.parameters?.width < 0.1));
      const rockInsts = instMeshes.filter((m) => m.geometry?.type === 'IcosahedronGeometry' || m.geometry?.type === 'TubeGeometry');
      const mat4 = v.camera.matrixWorld.clone(), posV = v.camera.position.clone();
      const qrot = (qx, qy, qz, qw, dx, dy, dz) => {
        const tx = 2 * (qy * dz - qz * dy), ty = 2 * (qz * dx - qx * dz), tz = 2 * (qx * dy - qy * dx);
        return [dx + qw * tx + (qy * tz - qz * ty), dy + qw * ty + (qz * tx - qx * tz), dz + qw * tz + (qx * ty - qy * tx)];
      };
      // Track rise of detached box debris (scale change or single-step jump > 1.5 m = ring-buffer slot reuse)
      const boxMinY = boxInsts.map((m) => new Float32Array(m.instanceMatrix.count).fill(Infinity));
      const boxScale = boxInsts.map((m) => new Float32Array(m.instanceMatrix.count * 3).fill(NaN));
      const boxPrev = boxInsts.map((m) => new Float32Array(m.instanceMatrix.count * 3).fill(NaN));
      const boxPrevCount = boxInsts.map(() => 0);
      let maxDrift = 0, maxRoofRise = 0, maxExtraRise = 0, maxBoxGap = -999, maxRockGap = -999, maxBoxRise = 0;
      const blastWindow = run.events.filter((e) => e.type === 'blast').map((e) => e.tick);
      const lastBlast = Math.max(0, ...blastWindow);
      const fallEnd = Math.min(run.ticks, Math.max(...landTick.values()) + 60);
      for (let tick = run.fireTick; tick <= fallEnd; tick += 2) {
        v.setPose(tick);
        v.render(2 / 60);
        const pose = run.pose(tick);
        let maxBodyTop = 0;
        for (let i = 0; i < bodies.length; i++) {
          const b = bodies[i], o = i * 7;
          const qx = pose[o + 3], qy = pose[o + 4], qz = pose[o + 5], qw = pose[o + 6];
          const r10 = 2 * (qx * qy + qw * qz), r11 = 1 - 2 * (qx * qx + qz * qz), r12 = 2 * (qy * qz - qw * qx);
          const hy = (Math.abs(r10) * b.size[0] + Math.abs(r11) * b.size[1] + Math.abs(r12) * b.size[2]) * 0.5;
          if (pose[o + 1] + hy > maxBodyTop) maxBodyTop = pose[o + 1] + hy;
        }
        // Check attached roof pieces against their carrier body and pre-landing rise
        for (const r of roofParts) {
          const o = r.bd * 16;
          const vis = texData[o + 11], broke = texData[o + 12];
          if (vis > 0.5 && (!r.skin || broke <= r.skin + 0.001)) {
            const dx = r.c[0] - r.rest[0], dy = r.c[1] - r.rest[1], dz = r.c[2] - r.rest[2];
            const w = qrot(texData[o + 4], texData[o + 5], texData[o + 6], texData[o + 7], dx, dy, dz);
            const wy = texData[o + 1] + w[1];
            const s = qrot(pose[r.bd * 7 + 3], pose[r.bd * 7 + 4], pose[r.bd * 7 + 5], pose[r.bd * 7 + 6], dx, dy, dz);
            const sy = pose[r.bd * 7 + 1] + s[1];
            maxDrift = Math.max(maxDrift, Math.abs(wy - sy));
            if (tick < landTick.get(r.bd)) {
              if (wy < r.minY) r.minY = wy;
              if (sy < r.simMinY) r.simMinY = sy;
              maxRoofRise = Math.max(maxRoofRise, wy - r.minY);
              maxExtraRise = Math.max(maxExtraRise, (wy - r.minY) - (sy - r.simMinY));
            }
          }
        }
        // Detached box debris (never thrown by blasts)
        boxInsts.forEach((m, mi) => {
          const mins = boxMinY[mi], sc = boxScale[mi], prev = boxPrev[mi];
          for (let k = boxPrevCount[mi]; k < m.count; k++) { mins[k] = Infinity; sc[k * 3] = NaN; prev[k * 3] = NaN; }
          boxPrevCount[mi] = m.count;
          for (let k = 0; k < m.count; k++) {
            m.getMatrixAt(k, mat4); posV.setFromMatrixPosition(mat4);
            maxBoxGap = Math.max(maxBoxGap, posV.y - maxBodyTop);
            const e = mat4.elements;
            const sx = Math.hypot(e[0], e[1], e[2]), sy = Math.hypot(e[4], e[5], e[6]), sz = Math.hypot(e[8], e[9], e[10]);
            const scaleChanged = Number.isNaN(sc[k * 3]) || Math.abs(sx - sc[k * 3]) + Math.abs(sy - sc[k * 3 + 1]) + Math.abs(sz - sc[k * 3 + 2]) > 1e-3;
            const jumped = Number.isNaN(prev[k * 3]) || Math.hypot(posV.x - prev[k * 3], posV.y - prev[k * 3 + 1], posV.z - prev[k * 3 + 2]) > 1.5;
            if (scaleChanged || jumped) mins[k] = posV.y;
            else if (posV.y < mins[k]) mins[k] = posV.y;
            sc[k * 3] = sx; sc[k * 3 + 1] = sy; sc[k * 3 + 2] = sz;
            prev[k * 3] = posV.x; prev[k * 3 + 1] = posV.y; prev[k * 3 + 2] = posV.z;
            if (posV.y > 6) maxBoxRise = Math.max(maxBoxRise, posV.y - mins[k]);
          }
        });
        // Detached rocks (ignore low ground-landing / blast spray)
        if (tick > lastBlast + 45) {
          for (const m of rockInsts) {
            for (let k = 0; k < m.count; k++) {
              m.getMatrixAt(k, mat4); posV.setFromMatrixPosition(mat4);
              if (posV.y > 8) maxRockGap = Math.max(maxRockGap, posV.y - maxBodyTop);
            }
          }
        }
      }
      run.dispose();
      return { maxDrift: +maxDrift.toFixed(3), maxRoofRise: +maxRoofRise.toFixed(2), maxExtraRise: +maxExtraRise.toFixed(3), maxBoxGap: +maxBoxGap.toFixed(2), maxRockGap: +maxRockGap.toFixed(2), maxBoxRise: +maxBoxRise.toFixed(2), belted: !!H.belts };
    }, planExpr);
    console.log('roof check', name, res);
    assert.ok(res.maxDrift <= 0.05, `${name} roof drift ${res.maxDrift}`);
    assert.ok(res.maxExtraRise <= 0.05, `${name} visual roof rose ${res.maxExtraRise}m beyond sim`);
    assert.ok(res.maxRoofRise <= (res.belted ? 3.5 : 1.0), `${name} roof rose ${res.maxRoofRise}m before landing`);
    assert.ok(res.maxBoxGap <= 1.5, `${name} detached piece ${res.maxBoxGap}m above mass`);
    assert.ok(res.maxRockGap <= 1.5, `${name} mid-air rock ${res.maxRockGap}m above mass`);
    assert.ok(res.maxBoxRise <= 1.0, `${name} detached piece rose ${res.maxBoxRise}m`);
    await p.close();
  }

  // Big rolling cloud check: stays-up makes no cloud, landing makes thick cloud (~half height), water makes it smaller & shorter, phone uses fewer larger puffs, rewind/jump/end clear it
  {
    const p = await browser.newPage({ viewport: { width: 800, height: 450 } });
    p.on('pageerror', (e) => errors.push(e.stack));
    p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await p.goto(`${pathToFileURL('release/look.html').href}?q=pc`);
    await p.waitForFunction(() => window.__look, null, { timeout: 90000 });
    const cloud = await p.evaluate(async () => {
      const L = window.__look, v = L.view, dm = v.scene.userData.dustMesh;
      v.pause(true);
      v.setCamera([29, 12, 43], [0, 6, 1]);
      const measure = () => {
        const n = dm.geometry.instanceCount, pos = dm.geometry.attributes.iPos.array, dat = dm.geometry.attributes.iData.array;
        let maxY = 0, avgSize = 0, cloudN = 0;
        for (let i = 0; i < n; i++) {
          if (dat[i * 4 + 3] >= 3.5) {
            cloudN++;
            maxY = Math.max(maxY, pos[i * 3 + 1] + dat[i * 4] * 0.5);
            avgSize += dat[i * 4];
          }
        }
        return { n, cloudN, maxY: +maxY.toFixed(1), avgSize: +(avgSize / (cloudN || 1)).toFixed(2) };
      };
      const atTick = (tick, water, qual = 'pc') => {
        v.setQuality(qual);
        v.setBought({ water });
        v.setPose(tick);
        v.render(1 / 60);
        return measure();
      };
      const run = await L.run(L.sim.examples.foldWell);
      v.setRun(run);
      const before = atTick(run.fireTick + 10, false, 'pc');
      const peakPc = atTick(run.fireTick + 240, false, 'pc');
      const peakWater = atTick(run.fireTick + 240, true, 'pc');
      const lateNoWater = atTick(run.fireTick + 365, false, 'pc');
      const lateWater = atTick(run.fireTick + 365, true, 'pc');
      const peakPhone = atTick(run.fireTick + 240, false, 'phone');
      const rewound = atTick(run.fireTick + 10, false, 'pc');
      // 4+ s after landing (result page): completely cleared
      v.setBought({ water: false });
      v.setPose(run.ticks);
      for (let i = 0; i < 60; i++) v.render(1 / 30);
      const cleared = measure();
      run.dispose();

      // stay-up building makes no landing cloud
      const stay = await L.run({ building: 'harbour-house', goal: 'footprint', prep: [], charges: [{ id: 'A1-0', type: 'cut', delay: 0 }] });
      v.setRun(stay);
      v.setQuality('pc');
      v.setBought({ water: false });
      v.setPose(stay.ticks);
      v.render(1 / 60);
      const stayCloud = measure();
      stay.dispose();
      return { before, peakPc, peakWater, lateNoWater, lateWater, peakPhone, rewound, cleared, stayCloud };
    });
    console.log('cloud check', JSON.stringify(cloud));
    assert.equal(cloud.before.cloudN, 0, 'no landing cloud during blasts');
    assert.ok(cloud.peakPc.cloudN >= 180, `big cloud at landing (${cloud.peakPc.cloudN})`);
    assert.ok(cloud.peakPc.maxY >= 8 && cloud.peakPc.maxY <= 15, `harbour cloud climbs ~half height (${cloud.peakPc.maxY}m)`);
    assert.ok(cloud.peakWater.cloudN >= 80 && cloud.peakWater.maxY < cloud.peakPc.maxY, 'water makes cloud smaller but still there');
    assert.ok(cloud.lateWater.cloudN < cloud.lateNoWater.cloudN, 'water makes cloud shorter');
    assert.ok(cloud.peakPhone.cloudN < cloud.peakPc.cloudN && cloud.peakPhone.avgSize > cloud.peakPc.avgSize, 'phone uses fewer larger puffs');
    assert.equal(cloud.rewound.cloudN, 0, 'rewind clears landing cloud');
    assert.equal(cloud.cleared.cloudN, 0, 'cloud clears by result page');
    assert.equal(cloud.stayCloud.cloudN, 0, 'stay-up building makes no cloud');
    await p.close();
  }

  // Brick House 2.5 s check: no puff above the falling roof while the house goes down
  {
    const p = await browser.newPage({ viewport: { width: 800, height: 450 } });
    p.on('pageerror', (e) => errors.push(e.stack));
    p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await p.goto(`${pathToFileURL('release/look.html').href}?q=pc&building=brick-house&goal=footprint`);
    await p.waitForFunction(() => window.__look, null, { timeout: 90000 });
    const brickDust = await p.evaluate(async () => {
      const L = window.__look, v = L.view, dm = v.scene.userData.dustMesh;
      v.pause(true);
      const run = await L.run(L.sim.levelExamples['brick-house'].footprint.good);
      v.setRun(run);
      v.setCamera([27, 4, 46], [0, 18, 0]);
      let maxOverRoof = -999;
      for (let t = run.fireTick; t <= run.fireTick + 160; t += 2) {
        v.setPose(t);
        v.render(2 / 60);
        const pose = run.pose(t);
        let roofTop = 0;
        v.building.bodies.forEach((b, i) => { roofTop = Math.max(roofTop, pose[i * 7 + 1] + b.size[1] * 0.5); });
        const n = dm.geometry.instanceCount, pa = dm.geometry.attributes.iPos.array, da = dm.geometry.attributes.iData.array;
        for (let i = 0; i < n; i++) maxOverRoof = Math.max(maxOverRoof, pa[i * 3 + 1] + da[i * 4] * 0.5 - roofTop);
      }
      run.dispose();
      return { maxOverRoof: +maxOverRoof.toFixed(2) };
    });
    console.log('brick mid-fall dust', brickDust);
    assert.ok(brickDust.maxOverRoof <= 0, `brick dust puffed ${brickDust.maxOverRoof}m above roof during fall`);
    await p.close();
  }

  // Glass Tower multi-section cloud check: clear during initial blasts, climbs to ~quarter height (~24-52 m) at landing, shrinks with water, fewer larger puffs on phone, clears on rewind and 4 s after end
  {
    const p = await browser.newPage({ viewport: { width: 800, height: 450 } });
    p.on('pageerror', (e) => errors.push(e.stack));
    p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await p.goto(`${pathToFileURL('release/look.html').href}?q=pc&building=glass-tower&goal=sections-down`);
    await p.waitForFunction(() => window.__look, null, { timeout: 90000 });
    const skyCloud = await p.evaluate(async () => {
      const L = window.__look, v = L.view, dm = v.scene.userData.dustMesh;
      v.pause(true);
      v.setCamera([-48, 2.2, 106], [0, 72, 2]);
      const measure = () => {
        const n = dm.geometry.instanceCount, pos = dm.geometry.attributes.iPos.array, dat = dm.geometry.attributes.iData.array;
        let maxY = 0, avgSize = 0, cloudN = 0;
        for (let i = 0; i < n; i++) {
          if (dat[i * 4 + 3] >= 3.5) {
            cloudN++;
            maxY = Math.max(maxY, pos[i * 3 + 1] + dat[i * 4] * 0.5);
            avgSize += dat[i * 4];
          }
        }
        return { n, cloudN, maxY: +maxY.toFixed(1), avgSize: +(avgSize / (cloudN || 1)).toFixed(2) };
      };
      const atTick = (tick, water, qual = 'pc') => {
        v.setQuality(qual);
        v.setBought({ water });
        v.setPose(tick);
        v.render(1 / 60);
        return measure();
      };
      const run = await L.run(L.sim.levelExamples['glass-tower']['sections-down'].good);
      v.setRun(run);
      const before = atTick(run.fireTick + 30, false, 'pc');
      let peakTick = run.fireTick + 660, peakPc = { cloudN: 0, maxY: 0, avgSize: 0 };
      for (let t = run.fireTick + 360; t <= Math.min(run.ticks, run.fireTick + 900); t += 30) {
        const m = atTick(t, false, 'pc');
        if (m.maxY > peakPc.maxY || (m.maxY === peakPc.maxY && m.cloudN > peakPc.cloudN)) { peakPc = m; peakTick = t; }
      }
      const peakWater = atTick(peakTick, true, 'pc');
      const peakPhone = atTick(peakTick, false, 'phone');
      const rewound = atTick(run.fireTick + 30, false, 'pc');
      v.setBought({ water: false });
      v.setPose(run.ticks);
      for (let i = 0; i < 140; i++) v.render(1 / 30);
      const cleared = measure();
      run.dispose();
      return { before, peakTick, peakPc, peakWater, peakPhone, rewound, cleared };
    });
    console.log('glass-tower cloud check', JSON.stringify(skyCloud));
    assert.equal(skyCloud.before.cloudN, 0, 'glass-tower clear during initial blasts');
    assert.ok(skyCloud.peakPc.cloudN >= 140, `glass-tower landing cloud (${skyCloud.peakPc.cloudN})`);
    assert.ok(skyCloud.peakPc.maxY >= 24 && skyCloud.peakPc.maxY <= 54, `glass-tower cloud climbs ~quarter height (${skyCloud.peakPc.maxY}m)`);
    assert.ok(skyCloud.peakWater.maxY < skyCloud.peakPc.maxY, 'water shrinks glass-tower cloud');
    assert.ok(skyCloud.peakPhone.cloudN < skyCloud.peakPc.cloudN && skyCloud.peakPhone.avgSize > skyCloud.peakPc.avgSize, 'phone uses fewer larger puffs on glass-tower');
    assert.equal(skyCloud.rewound.cloudN, 0, 'rewind clears glass-tower cloud');
    assert.equal(skyCloud.cleared.cloudN, 0, 'glass-tower cloud clears after last landing');
    await p.close();
  }

  // Tree placement & camera sightline check across all four levels and all jobs (PC + phone):
  // no tree/shrub inside any building outline, road/street, landing zone, or camera-to-building sightline, and >=4 tree kinds exist.
  for (const [name, goals] of [
    ['harbour-house', ['footprint', 'carpark']],
    ['brick-house', ['footprint', 'away']],
    ['pencil-office', ['strip', 'sections']],
    ['glass-tower', ['sections-down', 'gap']],
  ]) {
    for (const goal of goals) {
      const p = await browser.newPage({ viewport: { width: 800, height: 450 } });
      p.on('pageerror', (e) => errors.push(e.stack));
      p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
      const q = `?q=pc${name !== 'harbour-house' ? `&building=${name}` : ''}&goal=${goal}`;
      await p.goto(`${pathToFileURL('release/look.html').href}${q}`);
      await p.waitForFunction(() => window.__look, null, { timeout: 90000 });
      const check = await p.evaluate((activeGoal) => {
        const v = window.__look.view;
        const site = v.scene.children.find((c) => c.userData?.treeMeta);
        if (!site) return { error: 'no site treeMeta' };
        // Verify blast shock API works cleanly
        if (typeof site.shock !== 'function') return { error: 'site.shock missing' };
        site.shock(0, 0, 1.4, 0.1);
        v.render(1 / 60);
        const meta = site.userData.treeMeta;
        const list = meta.getTrees(activeGoal);
        const kinds = [...new Set(list.map((t) => t.kind))];
        const bldgs = meta.buildings.filter((b) => !b.goals || b.goals.includes(activeGoal));
        const inBldg = [], inRoad = [], inZone = [], inSight = [];
        for (const t of list) {
          for (const b of bldgs) {
            if (t.x >= b.x0 && t.x <= b.x1 && t.z >= b.z0 && t.z <= b.z1) inBldg.push([t.x, t.z, t.kind]);
          }
          for (const rd of meta.roads) {
            if (t.x >= rd.x0 && t.x <= rd.x1 && t.z >= rd.z0 && t.z <= rd.z1) inRoad.push([t.x, t.z, t.kind]);
          }
          for (const zn of meta.zones) {
            if (t.x >= zn.x0 && t.x <= zn.x1 && t.z >= zn.z0 && t.z <= zn.z1) inZone.push([t.x, t.z, t.kind]);
          }
          if (t.kind !== 'shrub') {
            for (const sl of meta.sightlines) {
              const [cx, cy, cz] = sl.from, [tx, ty, tz] = sl.to;
              const dx = tx - cx, dy = ty - cy, dz = tz - cz, len2 = dx * dx + dz * dz;
              if (len2 < 1) continue;
              const u = ((t.x - cx) * dx + (t.z - cz) * dz) / len2;
              if (u < 0 || u > 1) continue;
              const px = cx + dx * u, pz = cz + dz * u, rayY = cy + dy * u;
              const halfW = (sl.halfW ?? 7.5) * (0.28 + 0.72 * u) + t.trunkR;
              if (Math.hypot(t.x - px, t.z - pz) < halfW && t.h > Math.max(0, rayY - (sl.lowPad ?? 12))) {
                inSight.push([t.x, t.z, t.kind]);
              }
            }
          }
        }
        return { count: list.length, kinds, inBldg: inBldg.length, inRoad: inRoad.length, inZone: inZone.length, inSight: inSight.length };
      }, goal);
      console.log('tree check', name, goal, JSON.stringify(check));
      assert.ok(!check.error, `${name}/${goal}: ${check.error}`);
      assert.ok(check.count >= 15, `${name}/${goal} has enough trees (${check.count})`);
      assert.ok(check.kinds.filter((k) => k !== 'shrub').length >= 4, `${name}/${goal} has >=4 tree kinds (${check.kinds})`);
      assert.equal(check.inBldg, 0, `${name}/${goal} tree inside building`);
      assert.equal(check.inRoad, 0, `${name}/${goal} tree inside road`);
      assert.equal(check.inZone, 0, `${name}/${goal} tree inside landing zone`);
      assert.equal(check.inSight, 0, `${name}/${goal} tree blocking sightline`);
      await p.close();
    }
  }
  assert.deepEqual(errors, []);
  console.log('ok');
} finally {
  await browser.close();
  if (errors.length) console.log(errors.slice(0, 5).join('\n'));
}
