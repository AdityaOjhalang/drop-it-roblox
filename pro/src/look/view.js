// The view the game uses: createView(canvas, building, options).
import * as THREE from 'three';
import { merge, partAt } from './geo.js';
import { loadMaterials } from './materials.js';
import { harbourHouse } from './harbour.js';
import { buildScreens, buildSite, fitUVs } from './site.js';
import { createSky, LIGHT, setLight, SUN_DIR } from './sky.js';
import { createPost } from './post.js';
import { createCameras } from './cameras.js';
import { createMarks } from './marks.js';
import { drumMarks } from './drum-marks.js';
import { createFx } from './fx.js';
import { pushOf } from './shake.js';
import { spring } from './spring.js';
import { createBodies } from './bodies.js';
import { burns } from './blast/burns.js';
import { createSound } from './sound.js';
import { createFilmSet } from './film-set.js';
import { shownAt } from './blast/wave.js';
import { createRocks } from './rocks.js';
import { createGolf } from './golf.js';
import { SHAPES } from './toys.js';
import { breath, built as way, slowly } from './breath.js';
import { compileScene, quiet, warmUp } from './warm.js';
import { dustNoise } from './dust/volume.js';
import { grit } from './blast/light.js';
import { sprayTexture } from './world/trees.js';
import { createAntics, hideAntics } from './antics.js';
import { createFaces, hideFace } from './faces.js';
import { calm } from '../film/motion.js';
import { lettering } from '../ui/type.js';
import { QUALITY, STEPS, createAuto, isPhone, stepName } from './quality.js';
import { release } from './shared.js';

export { QUALITY };

/** options: { quality: 'high'|'middle'|'low'|'auto', storage (Auto remembers there), px (tests: so many times the size), controls: true, onPick(id, event), onHover(id, event), onEvent(event) } */
export function createView(canvas, building, options = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.info.autoReset = false;
  quiet(renderer);

  const scene = new THREE.Scene(), overlay = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 16 / 9, 0.25, 1400);
  const sun = new THREE.DirectionalLight('#fff3e2', 6.2);
  if (building.id === 'brick-house') sun.color.set('#ffe9c9'); // red brick glows in a warmer sun
  setLight(building);
  if (LIGHT.low) { sun.color.set(LIGHT.sun[0]); sun.intensity = LIGHT.sun[1]; sun.shadow.normalBias = 0.3; sun.shadow.bias = -0.0007; }
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.032;
  sun.shadow.radius = 2.4;
  sun.castShadow = true;
  const fill = new THREE.HemisphereLight();
  scene.add(sun, sun.target, fill);

  const auto = !options.quality || options.quality === 'auto';
  const card = renderer.getContext().getExtension('WEBGL_debug_renderer_info');
  const chooser = auto ? createAuto(options.storage ?? null, {
    card: card ? renderer.getContext().getParameter(card.UNMASKED_RENDERER_WEBGL) : '', phone: isPhone(),
    pixels: screen.width * screen.height * Math.min(devicePixelRatio || 1, 2) ** 2,
  }) : null;
  let level = chooser ? chooser.step : stepName(options.quality);
  if (!QUALITY[level]) level = 'high';
  // what is built into the house and its town stays as it was built, also when Auto steps down later
  const newPhone = isPhone() && !!chooser?.first(); // its first house is built simple: it is there sooner
  const built = QUALITY[newPhone ? 'low' : level], px = options.px || 1;
  const rocks = createRocks(scene, renderer);
  let set = null, seen = new Map(), shots = [], shot = 0, goalTick = null, warmed = null, later = [], laterAt = 0, ratio = 0, wanted = 0, ratioWait = 0, late = false, watching = false, rushing = false, heard = 0;

  const post = createPost(renderer, SUN_DIR, LIGHT.low);
  const cameras = createCameras(camera, canvas, options.controls !== false);
  const bodies = createBodies(building, built.rubble);
  const house = new THREE.Group();
  scene.add(house);

  let M = null, H = null, site = null, floors = [], chunks = [], marks = null, fx = null, faces = null, antics = null;
  let cut = null, xray = false, betGhost = false, width = 0, height = 0, dirtyShadow = true, lost = false, used = [];
  let goal = options.goal ?? Object.keys(building.goals ?? {})[0] ?? 'footprint';
  const golf = building.golf ? createGolf(scene, building, goal, built.detail ? 1 : 0.35) : null;
  let siteDamage = null, screens = null, bought = { screen: false, water: false };
  let timeScale = 1, playing = false, run = null, tick = 0, clock = 0, last = 0, exposure = 0.96, photo = false, shown = 0, leapt = false, air = 0;
  const sound = createSound(options.sound !== false);
  const removed = new Set();
  const frames = [];
  const stats = { frameMs: 0, calls: 0, triangles: 0, level };

  const ghost = {};
  const casts = new Set(['glass', 'mesh']);

  /** the sun's shadow picture just covers the ground round the site, the building and the building's shadow */
  function fitSun(h) {
    if (LIGHT.low) { fitLowSun(h); return; }
    const centre = new THREE.Vector3(0, h / 3, 0);
    sun.target.position.copy(centre);
    sun.position.copy(SUN_DIR).multiplyScalar(h * 2 + 80).add(centre);
    const view = new THREE.Matrix4().lookAt(sun.position, centre, new THREE.Object3D.DEFAULT_UP.constructor(0, 1, 0)).setPosition(sun.position).invert();
    const box = new THREE.Box3(), v = new THREE.Vector3(), shift = [-h * SUN_DIR.x / SUN_DIR.y, -h * SUN_DIR.z / SUN_DIR.y];
    const corners = [];
    const zMax = h > 100 ? 124 : h > 50 ? 92 : 36, zMin = h > 100 ? -48 : h > 50 ? -36 : -24, xSpan = h > 100 ? 68 : h > 50 ? 60 : h > 24 ? 48 : 42;
    for (const x of [-xSpan, xSpan]) for (const z of [zMin, zMax]) corners.push([x, 0, z]);
    for (const x of [-18, 18]) for (const z of [-12, h > 100 ? 114 : h > 50 ? 78 : 10]) corners.push([x, h + 5, z], [x + shift[0], 0, z + shift[1]]);
    for (const c of corners) box.expandByPoint(v.set(...c).applyMatrix4(view));
    Object.assign(sun.shadow.camera, { left: box.min.x, right: box.max.x, bottom: box.min.y, top: box.max.y, near: Math.max(1, -box.max.z - 5), far: -box.min.z + 5 });
    sun.shadow.camera.updateProjectionMatrix();
  }

  /** a low sun: the streets round the tower, and all that throws a shadow into them */
  function fitLowSun(h, dir = SUN_DIR) {
    const { middle, x: across, z: along } = LIGHT.ground, centre = new THREE.Vector3(middle[0], 0, middle[1]);
    sun.target.position.copy(centre);
    sun.position.copy(dir).multiplyScalar(520).add(centre);
    const view = new THREE.Matrix4().lookAt(sun.position, centre, new THREE.Vector3(0, 1, 0)).setPosition(sun.position).invert();
    const box = new THREE.Box3(), v = new THREE.Vector3();
    for (const x of across) for (const z of along) box.expandByPoint(v.set(x, 0, z).applyMatrix4(view));
    for (const x of [-18, 18]) for (const z of [-18, 18]) box.expandByPoint(v.set(x, h + 5, z).applyMatrix4(view));
    Object.assign(sun.shadow.camera, { left: box.min.x, right: box.max.x, bottom: box.min.y, top: box.max.y, near: 1, far: 1000 });
    sun.shadow.camera.updateProjectionMatrix();
  }

  const isCarrier = (st) => st === 'column' || st === 'core' || st === 'wall';
  function chunkMaterial(c) {
    if (betGhost) return ghost.skin;
    if (!xray) return M[c.mat];
    if (isCarrier(c.st) || c.st === 'brace') return M[c.mat];
    return ghost[c.st === 'slab' ? 'slab' : c.st === 'beam' ? 'beam' : 'skin'];
  }

  function rebuild(c) {
    const yMax = cut !== null && c.floor === cut ? H.levels[cut] + 1.55 : undefined;
    const list = c.parts.filter((p) => !p.live && !removed.has(p.id) && !(p.d && !built.detail));
    if (c.mesh) { c.mesh.geometry.dispose(); floors[c.floor].remove(c.mesh); c.mesh = null; }
    if (!list.length) return;
    const geo = merge(list, yMax, !built.detail);
    if (!geo.index.count) { geo.dispose(); return; }
    if (list[0].fit) fitUVs(geo, list);
    const mesh = new THREE.Mesh(geo, chunkMaterial(c));
    mesh.castShadow = !casts.has(c.mat) && !(xray && !isCarrier(c.st));
    mesh.receiveShadow = true;
    mesh.customDepthMaterial = bodies.depth;
    mesh.frustumCulled = !run;
    mesh.userData.chunk = c;
    floors[c.floor].add(mesh);
    c.mesh = mesh;
  }
  const rebuildAll = (test = () => true) => { for (const c of chunks) if (test(c)) rebuild(c); dirtyShadow = true; };

  function labelMesh(f) {
    const list = H.labels.filter((l) => l.f === f);
    if (!list.length) return null;
    // every grid mark is painted once into one picture
    const names = [...new Set(H.labels.map((l) => l.name))];
    const c = document.createElement('canvas');
    c.width = 1024; c.height = 128 * Math.ceil(names.length / 8);
    const g = c.getContext('2d');
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = lettering('main', 74);
    names.forEach((n, i) => {
      const x = (i % 8) * 128 + 64, y = Math.floor(i / 8) * 128 + 64;
      g.strokeStyle = g.fillStyle = 'rgba(226,92,28,0.92)';
      g.lineWidth = 7;
      g.beginPath(); g.ellipse(x, y, 56, 48, -0.12, 0.2, 6.1); g.stroke();
      g.fillText(n, x, y + 4);
      g.fillRect(x + 8, y + 34, 5, 26);
    });
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    const mat = bodies.patch(new THREE.MeshStandardMaterial({ map, transparent: true, alphaTest: 0.2, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -3 }));
    const geo = new THREE.BufferGeometry(), pos = [], nor = [], uv = [], body = [], idx = [];
    const rows = c.height / 128;
    list.forEach((l, i) => {
      const n = names.indexOf(l.name), u = (n % 8) / 8, v = 1 - (Math.floor(n / 8) + 1) / rows, s = l.w * 0.95;
      const q = new THREE.PlaneGeometry(s, s);
      q.rotateY(l.ry);
      q.translate(...l.pos);
      const p = q.attributes.position, nn = q.attributes.normal, t = q.attributes.uv;
      for (let k = 0; k < 4; k++) {
        pos.push(p.getX(k), p.getY(k), p.getZ(k));
        nor.push(nn.getX(k), nn.getY(k), nn.getZ(k));
        uv.push(u + t.getX(k) / 8, v + t.getY(k) / rows);
        body.push(l.b);
      }
      idx.push(...[0, 2, 1, 2, 3, 1].map((k) => k + i * 4));
      q.dispose();
    });
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setAttribute('aBody', new THREE.Float32BufferAttribute(body, 1));
    geo.setIndex(idx);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    return mesh;
  }

  const ready = (async () => {
    way.part = 0.02;
    M = await loadMaterials(renderer);
    way.part = 0.12;
    await breath();
    for (const m of Object.values(M)) if (m?.isMaterial) bodies.patch(burns(m));
    for (const [k, color, opacity] of [['skin', '#8fb6cc', 0.045], ['slab', '#c4d6de', 0.11], ['beam', '#d8d2c4', 0.32]]) {
      ghost[k] = bodies.patch(new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false }));
    }
    const sky = await createSky(renderer, scene);
    await breath();
    H = harbourHouse(building);
    hideFace(building, H); hideAntics(building, H);
    await breath();
    H.ring = building.ring; // a round house: burns.js unrolls it
    if (H.own) for (const p of H.parts) if (p.own !== undefined) p.bd = bodies.ownRow + p.own;
    const ghostBox = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(H.size.w + 0.6, H.size.h, H.size.d + 0.6)),
      new THREE.LineBasicMaterial({ color: '#d8f0ff', transparent: true, opacity: 0.7, depthWrite: false }),
    );
    ghostBox.position.set(0, H.size.h / 2, 0);
    ghostBox.visible = false;
    ghost.outline = ghostBox;
    house.add(ghostBox);
    fitSun(H.size.h);
    cameras.fit(H.size);
    // the air stays crisp over the longer distances of a tall tower or skyscraper
    scene.fog.density *= H.size.h > 100 ? 0.22 : Math.sqrt(Math.min(1, 20 / H.size.h));
    air = scene.fog.density;
    floors = H.levels.slice(0, -1).map(() => { const g = new THREE.Group(); house.add(g); return g; });
    const map = new Map();
    for (const p of H.parts) {
      const key = `${p.f}|${p.m}|${p.st ?? ''}`;
      let c = map.get(key);
      if (!c) map.set(key, (c = { floor: p.f, mat: p.m, st: p.st, parts: [], mesh: null }));
      c.parts.push(p);
    }
    chunks = [...map.values()];
    for (let i = 0; i < chunks.length; i++) {
      rebuild(chunks[i]);
      way.part = 0.18 + 0.07 * i / chunks.length;
      await breath();
    }
    dirtyShadow = true;
    floors.forEach((g, f) => { const lm = labelMesh(f); if (lm) g.add((g.userData.labels = lm)); });
    await breath();
    await sprayTexture.slowly();
    site = await slowly(buildSite(M, { detail: built.detail ? 1 : 0.35, trees: built.trees, building, goal }));
    scene.add(site);
    way.part = 0.36;
    await breath();
    scene.add((screens = buildScreens(M, building)));
    marks = (building.ring ? (o) => drumMarks(building, o) : createMarks)({ scene, camera, H, removed, onRemovedChange: (id) => rebuildAll((c) => c.parts.some((p) => p.id === id)) });
    await dustNoise.slowly();
    await grit.slowly();
    await breath();
    fx = createFx({ overlay, scene, camera, H, depth: post.depth, sunDir: SUN_DIR, materials: M });
    if (LIGHT.low || ['pencil-office', 'brick-house', 'harbour-house'].includes(building.id)) set = createFilmSet({ sound, scene, camera, H, M, sky, site, post, cameras, fx, far: building.id === 'glass-tower', fitSun: (dir) => { fitLowSun(H.size.h, dir); dirtyShadow = true; } });
    listen();
    await breath();
    await slowly(bodies.attach({ scene, H, materials: M, fx, floors }));
    faces = createFaces({ building, H, floors, wreck: bodies.wreck, uniforms: bodies.uniforms, camera, canvas });
    antics = createAntics({ building, H, floors, wreck: bodies.wreck, uniforms: bodies.uniforms, sway: bodies.sway });
    showBought();
    applyQuality();
    fit();
    await breath();
    // every shader and GPU buffer (including broken slabs, dust, flashes, rubble pools) is warmed up before the first collapse
    await Promise.all([post.compile(), fx.compile(renderer)]);
    used = materials();
    await warmUp(renderer, scene, camera, undefined, (k) => { way.part = 0.42 + 0.45 * k; });
    way.part = 0.92;
    await warmUp(renderer, overlay, camera);
    fx.warm(() => { renderer.shadowMap.needsUpdate = true; post.render(scene, camera, overlay); });
    await breath();
    drawAll();
    await breath();
    if (chooser && !newPhone) await measure(); // the first visit on a phone: no second set of shaders, it is slow enough
    else post.render(scene, camera, overlay);
    renderer.setAnimationLoop(loop);
    return api;
  })();

  const eye = new THREE.Vector3();
  /** a blast screen between the camera and the fall goes away softly, at a cut at once: nobody bought it to hide the blast */
  function clearScreens(dt) {
    const cut = eye.distanceTo(camera.position) > 6; eye.copy(camera.position);
    for (const g of screens.children) {
      if (!g.visible) continue;
      const { x, side, high } = g.userData.plane, d = (eye.x - x) * side, k = d / Math.max(0.01, Math.abs(eye.x)); // d: metres behind it. k: where the look to the middle of the house meets it
      const goal = run && d > -2.5 && eye.y + (4 - eye.y) * k < high + 3 ? 0 : 1, was = g.userData.seen ?? 1, seen = cut ? goal : was + Math.sign(goal - was) * Math.min(Math.abs(goal - was), dt / 0.3);
      if (seen === was) continue;
      g.userData.seen = seen; for (const m of g.children) m.material.opacity = seen;
    }
  }
  function showBought() {
    if (!fx) return;
    for (const g of screens.children) g.visible = bought.screen && (!g.userData.goals || g.userData.goals.includes(goal));
    fx.setWater(bought.water);
    dirtyShadow = true;
  }

  /** screen pixels per CSS pixel at this step, for a canvas of w x h */
  const ratioOf = (q, w, h) => Math.min(window.devicePixelRatio || 1, q.ratio, Math.sqrt(q.most / Math.max(1, w * h))) * px;

  /** the step's parts that may change in a standing town. soft: the size of the picture follows in small steps */
  const materials = () => { const all = new Set(); for (const s of [scene, overlay]) s.traverse((o) => { for (const m of [].concat(o.material ?? [], o.customDepthMaterial ?? [])) all.add(m); }); return all; };
  function applyQuality(soft = false) {
    const q = QUALITY[level];
    stats.level = level;
    if (soft) { wanted = ratioOf(q, width, height); late = true; return; }
    applyRest(q);
    applyDust(q);
    late = false; width = 0;
  }
  function applyRest(q) {
    if (sun.shadow.mapSize.x !== q.shadow) {
      sun.shadow.mapSize.setScalar(q.shadow);
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
      dirtyShadow = true;
    }
    post.setQuality({ aoOn: q.ao > 0, samples: q.ao || 16, contact: q.contact, bloomOn: q.bloom });
  }
  const applyDust = (q) => fx?.setQuality(q.dust, q.glass);

  function setSize() {
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    post.resize();
    fx?.resize(renderer.getDrawingBufferSize(new THREE.Vector2()));
  }
  function fit() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h || (w === width && h === height)) return;
    width = w; height = h;
    ratio = wanted = ratioOf(QUALITY[level], w, h);
    camera.aspect = w / h;
    // a narrow screen still sees the whole building
    cameras.setAspect(w / h);
    setSize();
  }
  /** after a step down: the size of the picture first, a little at a time; then the rest. All of it waits for the fall to end */
  function settleQuality(dt) {
    if (!late || falling() || (ratioWait -= dt) > 0) return;
    if (ratio !== wanted) {
      ratio = Math.abs(wanted - ratio) <= 0.1 ? wanted : ratio + Math.sign(wanted - ratio) * 0.08;
      ratioWait = 0.2;
      setSize();
      return;
    }
    applyRest(QUALITY[level]);
    applyDust(QUALITY[level]); late = false;
  }

  function show(next) {
    const rewound = next < tick;
    const jumped = next - tick > 30 || rewound;
    if (next !== tick) leapt = jumped;
    if (jumped) { sound.toysOff(); shot = 0; while (shot < shots.length && shots[shot][1] <= next) shot++; }
    rocks.pose(next); if (golf?.pose(next)) dirtyShadow = true;
    if (!jumped && next > tick) hearRocks(tick, next);
    if (next !== tick || next < run.ticks) fx.setRunTime(next / 60, rewound);
    site?.userData.pose?.(next); // what falls against the houses next door
    const happen = (e, vy) => {
      const blast = jumped ? null : fx.event(e, vy);
      if (!jumped) feel(e, blast?.power);
      else if (e.type === 'impact' && e.y < 6 && e.strength > 0.35) fx.event(e, vy); // keep rubble on forward jump
      if (!jumped) {
        if (e.type === 'impact' && (e.strength ?? 0) > 0.35) site?.shock?.(e.x ?? 0, e.z ?? 0, e.strength ?? 0.8, clock); // what a charge does to the trees: shake.js
      }
      options.onEvent?.(e);
    };
    // the charges, each at its own tick (blast/wave.js)
    while (!jumped && shot < shots.length && shots[shot][1] <= next) happen(shots[shot++][0], 0);
    bodies.pose(next, tick, (e, vy) => { if (!seen.has(e)) happen(e, vy); });
    if (!jumped && H.own) for (const [of, n] of Object.entries(H.own.touched(tick, next))) sound.hall({ of, n, dist: camera.position.distanceTo(at.set(0, 3, 0)) });
    if (siteDamage && site?.userData?.damage) {
      const dmg = site.userData.damage;
      const wantWin = next >= (siteDamage.blastTick ?? 0) ? (siteDamage.windows ?? 0) : 0;
      const newlyBroken = dmg.setWindows(wantWin);
      if (!jumped && newlyBroken.length) {
        for (const p of newlyBroken) fx.shatterPoint(p.pos[0], p.pos[1], p.pos[2], p.normal[0], p.normal[2]);
      }
      const activeHits = (siteDamage.hits ?? []).filter((h) => next >= h.tick);
      const newHits = dmg.setWallHits(activeHits);
      dmg.pose?.(next);
      if (!jumped && newHits.length) {
        for (const h of newHits) {
          fx.burst(h.pos[0], h.pos[1], h.pos[2], 14, 5, '#b89684', 1.1, 1.0);
          fx.stones(h.pos[0], h.pos[1], h.pos[2], 18, 4, true, 0.5);
        }
      }
    }
    tick = next;
  }
  /** a long way forward, some of it in each picture: no effects on the way, as for any jump */
  const LEAP = 120, STRIDE = 32; // over 30: a jump. A tower takes 2 ms for each tick
  function leap() {
    if (goalTick === null) return;
    for (const t0 = performance.now(); goalTick !== null && performance.now() - t0 < 12;) {
      const left = goalTick - tick;
      show(left > STRIDE + 31 ? tick + STRIDE : goalTick);
      if (left <= STRIDE + 31) goalTick = null;
    }
  }

  /** never while a house falls: new buffers for the picture stop it. And only in a game that is being played */
  const falling = () => !!run && tick > 0 && tick < run.ticks, calmEnough = () => watching && !falling();

  function loop(now) {
    const ms = last ? now - last : 0, dt = ms ? Math.min(0.05, ms / 1000) : 0.016;
    if (ms) frames.push(ms);
    last = now;
    if (frames.length >= 90) {
      stats.frameMs = frames.reduce((a, c) => a + c, 0) / frames.length;
      frames.length = 0;
    }
    if (ms && chooser?.frame(ms, calmEnough() && !late)) { level = chooser.step; applyQuality(true); }
    settleQuality(dt);
    leap();
    frame(dt);
  }

  /**
   * Everything is drawn once, also what is hidden or has nothing to draw yet. A shader is only really ready, and a shape or a
   * picture only on the card, after its first draw; without this that happens at its first appearance, in the middle of the fall.
   */
  function drawAll() {
    const undo = [];
    for (const root of [scene, overlay]) root.traverse((o) => {
      const g = o.geometry, was = { visible: o.visible, culled: o.frustumCulled, count: o.count, instances: g?.instanceCount };
      o.visible = true;
      o.frustumCulled = false;
      if (o.isInstancedMesh && !o.count) o.count = 1;
      if (g?.isInstancedBufferGeometry && !g.instanceCount) g.instanceCount = 1;
      undo.push(() => {
        o.visible = was.visible; o.frustumCulled = was.culled;
        if (o.isInstancedMesh) o.count = was.count;
        if (g?.isInstancedBufferGeometry) g.instanceCount = was.instances;
      });
    });
    renderer.shadowMap.needsUpdate = true;
    post.render(scene, camera, overlay);
    for (const back of undo) back();
    dirtyShadow = true;
  }

  /**
   * Behind the loading picture: the real scene with a test cloud, each picture waited for on the card. It also makes the
   * shaders of the lower steps, so that a step down in the game costs no stop.
   */
  const kept = new WeakSet();
  async function measure() {
    const gl = renderer.getContext(), one = new Uint8Array(4);
    const draw = () => { renderer.shadowMap.needsUpdate = true; post.render(scene, camera, overlay); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, one); };
    const use = (step) => { level = step; applyQuality(); width = 0; fit(); fx.cloud(true); };
    const time = async (step) => {
      use(step);
      for (let i = 0; i < 3; i++) { await breath(true); draw(); }
      keep();
      const times = [];
      for (let start = performance.now(); times.length < 12 && (times.length < 5 || performance.now() - start < 250);) {
        await breath(true);
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, one); // what the city behind it draws is not counted
        const t0 = performance.now();
        draw();
        times.push(performance.now() - t0);
      }
      return times.sort((a, b) => a - b)[times.length >> 1];
    };
    // kept: three throws away what nobody uses, and a step after a fall would build it again, a third of a second
    const keep = () => { for (const p of renderer.info.programs) if (p.type === 'ShaderMaterial' && !kept.has(p)) { kept.add(p); p.usedTimes++; } };
    cameras.update(0);
    const first = STEPS.indexOf(level); // use() changes the level
    for (const step of STEPS) if (STEPS.indexOf(step) < first) {
      use(step);
      await Promise.all([post.compile(), fx.compile(renderer), compileScene(renderer, overlay, camera)]);
      await breath(true);
      draw();
      keep();
    }
    stats.measured = await chooser.measured(time);
    level = chooser.step;
    applyQuality();
    width = 0; fit();
    fx.cloud(false);
    draw();
  }

  const HIGH = () => Math.min(60, Math.max(30, H.size.h * 0.9)); // so far up the lifted floors are out of the picture
  const SOFT = () => { const l = Math.log(HIGH() / 0.25); return l / Math.hypot(Math.PI, l); }; // the spring that bounces a quarter of a metre from there
  /** what is still to be made for this run, a moment after setRun, while the siren sounds; all of it at once when the fall begins sooner */
  function finish() { while (later.length) later.shift()(); }

  function frame(dt) {
    if (later.length && performance.now() > laterAt) later.shift()();
    fit();
    clock += dt;
    const sdt = dt * timeScale;
    if (run && playing) api.setPose(tick + sdt * 60);
    cameras.push(run ? pushOf(fx.shocks(), tick / 60, camera.position, jolt) : 0, jolt);
    cameras.update(dt);
    // floors above the cut lift away
    for (let f = 0, below = 0; f < floors.length; f++) {
      const g = floors[f], away = cut !== null && f > cut, lift = g.userData.lift ??= { x: 0, v: 0 }, goal = away ? HIGH() : 0, k = f / floors.length;
      if (calm) { lift.x = goal; lift.v = 0; } else if (lift.x !== goal || lift.v) {
        spring(lift, goal, (away ? 10 + 4 * k : 15 - 3 * k) * 30 / HIGH(), dt, away ? 1 : SOFT()); // the roof goes first and comes last; a high house is no faster, it takes longer
        if (Math.abs(lift.x - goal) < 0.01 && Math.abs(lift.v) < 0.2) { lift.x = goal; lift.v = 0; }
      }
      const y = below = Math.max(below, Math.abs(lift.x)); // it sets down with a small bounce, and never goes through the floor below
      if (y !== g.position.y) dirtyShadow = true;
      g.position.y = y;
      g.visible = !(away && y > goal * 0.94);
    }
    if (antics?.update(dt, tick, calm, cut === null && !xray && !betGhost)) dirtyShadow = true; // it hops, sweats, shivers
    clearScreens(dt);
    if (golf && !calm) golf.wave(clock);
    marks.update(clock, floors);
    faces?.update(dt, tick, calm, cut, xray || betGhost);
    // fire, smoke and pieces live in the time of the fall: slow motion slows them too, a pause holds them
    const edt = run && tick < run.ticks && !leapt ? Math.min(sdt, Math.max(0, tick - shown) / 60) : sdt;
    shown = tick;
    set?.update(cameras.filmed(), tick, QUALITY[level].lens);
    fx.update(edt, clock, { inside: cameras.inside() || cut !== null, cut, atEnd: !!run && tick >= run.ticks });
    const inside = cameras.inside();
    const film = cameras.filmed();
    if (film?.movie) exposure = (film.shot.light ?? 0.96) * (tick >= film.shot.charge?.go ? 0.32 : 1); // the charge at the lens fires: the lens closes, so one sees fire and no white picture. A film keeps its light, also over a cut
    else exposure += ((inside ? 1.75 : 0.96) - exposure) * (1 - Math.exp(-dt * 3));
    post.final.exposure.value = exposure * (1 + fx.exposureKick());
    post.final.uWaves.value = fx.rings.at; post.final.uWaveK.value = fx.rings.strength; post.final.uToWorld.value = camera.matrixWorld;
    post.final.time.value = clock % 10;
    post.final.flash.value = fx.flash();
    post.final.dof.value = photo && QUALITY[level].lens ? 1 : 0;
    post.final.focus.value = cameras.distance();
    // indoors the bounced light from floor and windows carries the ceiling; a plan with the lid off must stay readable
    const open = cut !== null || xray;
    fill.intensity = inside ? 1.7 : open ? 0.7 : 0.5;
    fill.groundColor.set(inside ? '#d6cab8' : '#b2a692');
    fill.color.set(inside ? '#fff6e8' : '#cce4ff');
    scene.environmentIntensity = inside ? 0.45 : open ? 0.8 : 0.55;
    if (dirtyShadow || bodies.moving()) { renderer.shadowMap.needsUpdate = true; dirtyShadow = false; }
    renderer.info.reset();
    post.render(scene, camera, overlay);
    stats.calls = renderer.info.render.calls;
    stats.triangles = renderer.info.render.triangles;
  }

  /** the windows of a falling piece are heard too, not only those of a blast */
  function listen() {
    const { shatter } = fx;
    fx.shatter = (body, quiet, pos, ...rest) => {
      shatter.call(fx, body, quiet, pos, ...rest);
      const w = pos ?? H.bodies[body].pos;
      if (!quiet && H.windows.some((o) => o.b === body)) sound.glassRain({ dist: camera.position.distanceTo(at.set(...w)), amount: 1.6 });
    };
  }
  /** chaos: the meteor whistles down, the ball rumbles nearer, the toys hum, howl and moo. Said in every picture in which they move (look/sound.js) */
  function hearRocks(from, to) {
    for (const r of (run.rocks ?? []).filter((o) => o.kind === 'meteor' || o.kind === 'ball')) { // the toys tell by events
      const i = Math.floor(to), T = r.track, p = [0, 1, 2].map((k) => T[i * 3 + k] ?? 0);
      if (r.hit && from < r.hit && to >= r.hit) sound[r.kind === 'ball' ? 'pins' : 'meteorHit']({ dist: camera.position.distanceTo(at.set(...p)) });
      const speed = i ? Math.hypot(...p.map((v, k) => v - T[(i - 1) * 3 + k])) : 0; // m a tick
      if (!(speed > 0.02) || (r.gone && to >= r.gone)) continue;
      const near = Math.max(0, 1 - Math.hypot(...p.map((v, k) => v - r.goal[k])) / Math.hypot(...r.from.map((v, k) => v - r.goal[k])));
      if (r.kind === 'meteor') sound.whistle({ k: near });
      else sound.roll({ amount: Math.min(1, speed / 0.3) * (0.2 + 0.8 * near * near) });
    }
    if (golf) { const v = golf.rolling(to); if (v > 0.4) sound.roll({ amount: Math.min(1, v / 16) * 0.9 }); }
    if (run.wobble && Math.floor(to / 66) > Math.floor(from / 66)) { // it leans: the wood groans, louder the faster it goes
      const i = building.bodies.length - 1, a = run.pose(to), b = run.pose(Math.max(0, to - 30)), v = Math.hypot(a[i * 7] - b[i * 7], a[i * 7 + 2] - b[i * 7 + 2]) * 2;
      if (v > 0.06) sound.groan({ dist: camera.position.distanceTo(at.set(0, H.size.h / 2, 0)), strength: Math.min(1, 0.35 + v) });
    }
    for (const r of run.rocks ?? []) if (!r.goal) hearToy(r, from, to, camera.position.distanceTo(at.set(0, H.size.h / 2, 0))); // their loops
  }
  /** what of a big toy has no event of its own: its loops, the cow, the squeak of the twisting foot */
  function hearToy({ kind, start, end, hang, land, off }, from, to, dist) {
    const t = (to - start) / 60, passed = (s) => from < start + s * 60 && to >= start + s * 60;
    if (t <= 0) return;
    if (t > end) { if (passed(end)) sound.toy({ kind, over: true }); return; }
    sound.toy({ kind, t, dist, hang, land });
    if (kind === 'tornado' && passed(2.35)) sound.toyCue({ toy: kind, what: 'moo', dist }); // the cow comes round to the front (look/toys.js)
    if (kind === 'foot' && passed(land + 0.2)) sound.toyCue({ toy: kind, what: 'twist', dist, seconds: off - land - 0.2 });
  }
  /** the kick and the boom of an event; the sound travels slower than the light */
  const at = new THREE.Vector3(), side = new THREE.Vector3(), jolt = new THREE.Vector3();
  function feel({ type, x, y, z, strength = 1, body = -1, boost = 0, toy, what }, power = 1) {
    if (type === 'settled') return;
    if (rushing && type !== 'blast') { if (clock - heard < 0.3) return; heard = clock; } // the time runs faster: the small sounds stay as far apart as ever
    const d = camera.position.distanceTo(at.set(x, y, z)), reach = Math.max(30, H.size.h * 0.95), isTower = H.size.h > 50;
    const pan = Math.max(-0.7, Math.min(0.7, at.sub(camera.position).normalize().dot(side.setFromMatrixColumn(camera.matrixWorld, 0)) * 0.9));
    at.set(x, y, z);
    if (type === 'blast') { sound.blast({ dist: d, power, pan, isSky: H.size.h >= 110, mega: boost > 0 && body >= 0 }); } // a meteor has a boost and no body
    else if (type === 'impact') { if (strength > 0.3) { cameras.kickTremble(strength * (isTower ? 1.3 : 0.8), d, reach); sound.impact({ dist: d, strength, pan, isTower, floor: H.bodies[body]?.kind === 'slab' }); } }
    else if (type === 'knock') { cameras.kickTremble(0.9, d, reach); sound.impact({ dist: d, strength: 1.3, pan }); sound.crack({ dist: d, strength: 1, pan }); }
    else if (type === 'crack' || type === 'fail' || type === 'tear') sound.crack({ dist: d, strength, pan });
    else if (type === 'creak') sound.groan({ dist: d, pan });
    else if (type === 'ball') { if (what === 'plop') sound.plop({ dist: d, pan }); else if (strength > 0.12) { sound.impact({ dist: d, strength: 0.5 + strength, pan }); cameras.kickTremble(strength * 0.9, d, reach); if (y < 9) fx.burst(x, 0.4, z, 10 + strength * 16, 5, '#8f9a63', 1.2, 1.1); } }
    else if (type === 'toy') sound.toyCue({ toy, what, dist: d });
    else if (type === 'release') { sound.groan({ dist: d, strength: 1, pan }); sound.fallRoar({ dist: d, isTower }); }
  }

  /** the middles of all pieces, now and a moment ahead, for the camera that goes with the fall */
  function mass() {
    const ahead = run ? [run.pose(tick), run.pose(Math.min(run.ticks, tick + 26))] : [], out = [];
    building.bodies.forEach((b, i) => {
      if (!ahead.length) out.push(...b.pos);
      for (const pose of ahead) out.push(pose[i * 7], pose[i * 7 + 1], pose[i * 7 + 2]);
    });
    return out;
  }

  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; });

  const api = {
    ready, camera, scene, renderer, stats,
    get building() { return H; },
    get lost() { return lost; },

    /** floors above `floor` are lifted away, the walls of that floor are cut open. null: whole building */
    setCut(floor) {
      const next = floor === null || floor === undefined ? null : Math.max(0, Math.min(H.levels.length - 2, floor));
      if (next === cut) return;
      const before = cut;
      cut = next;
      rebuildAll((c) => c.floor === before || c.floor === cut);
      marks.setCut(cut, H);
    },
    setXray(on) {
      if (xray === !!on) return;
      xray = !!on;
      for (const c of chunks) if (c.mesh) { c.mesh.material = chunkMaterial(c); c.mesh.castShadow = !casts.has(c.mat) && !betGhost && !(xray && !isCarrier(c.st)); }
      for (const g of floors) if (g.userData.labels) g.userData.labels.visible = !xray && !betGhost;
      marks.setXray(xray);
      dirtyShadow = true;
    },
    /** switch active job goal so goal-gated neighbours (e.g. corner shop vs empty lot) update */
    setGoal(next) {
      if (!next || next === goal) return;
      goal = next;
      site?.userData?.setGoal?.(goal); golf?.setGoal(goal);
      showBought();
      dirtyShadow = true;
    },
    /** what the player has bought: { screen: blast screens beside the house, water: the cannon sprays and holds the dust down } */
    setBought({ screen = false, water = false }) {
      if (screen === bought.screen && water === bought.water) return;
      bought = { screen, water };
      showBought();
    },
    /** thin glass outline of the whole house (used while drawing the bet from above) */
    setGhost(on) {
      if (betGhost === !!on) return;
      betGhost = !!on;
      for (const c of chunks) if (c.mesh) { c.mesh.material = chunkMaterial(c); c.mesh.castShadow = !casts.has(c.mat) && !betGhost && !(xray && !isCarrier(c.st)); }
      for (const g of floors) if (g.userData.labels) g.userData.labels.visible = !xray && !betGhost;
      if (ghost.outline) ghost.outline.visible = betGhost;
      scene.fog.density = betGhost ? air * 0.2 : air; // the bet is drawn from high above: no haze between
      dirtyShadow = true;
    },
    /** schedule visible neighbour window breakage and wall impact scars for the active run */
    setSiteDamage(info) {
      siteDamage = info ?? null;
      site?.userData?.damage?.reset();
    },
    /** {id: percent}. null hides the colours */
    setUse(use) { marks.setUse(use); },
    /** state: 'hover'|'chosen'|'charged'|'weakened'|'wrapped'|'removed'|null. extra: {delay, type} for charged */
    mark(id, state, extra) { marks.mark(id, state, extra); dirtyShadow = true; },

    /** pointer position in CSS pixels, relative to the page */
    pick(x, y) {
      const box = canvas.getBoundingClientRect();
      ndc.set(((x - box.left) / box.width) * 2 - 1, -((y - box.top) / box.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      let best = null, dist = Infinity;
      for (const c of chunks) {
        if (!c.mesh || !floors[c.floor].visible || (cut !== null && c.floor > cut)) continue;
        // with x-ray on, one looks through everything that is not load bearing
        if (xray && !isCarrier(c.st)) continue;
        const hit = ray.intersectObject(c.mesh, false)[0];
        if (!hit || hit.distance >= dist) continue;
        const part = partAt(c.mesh.geometry, hit.faceIndex);
        if (part?.glass) continue;
        dist = hit.distance;
        best = part?.id ?? null;
      }
      return best && H.members.has(best) ? best : null;
    },

    /** cameras: 'home', {floor}, {column: id}, or {position, target}. With follow: {fx, fy, end: {yaw, pitch}}
     *  the picture goes with the falling house from there: whole and in the free part (fx, fy: half sizes, 1 = all) */
    jump(to, seconds = 0.9) { cameras.jump(to.follow ? { ...to, follow: { ...to.follow, mass } } : to, H, seconds); },
    /** see cameras.firm */
    firm() { cameras.firm(); },
    get moving() { return cameras.moving; },
    inside(floor, seconds = 0.9) { cameras.jump({ inside: floor }, H, seconds); },
    setCamera(position, target) { cameras.set(position, target); },

    /** a run from src/sim (createRun), already computed or computing. null: back to the untouched building */
    /** the long part of setRun for a finished run, in pieces, while the siren sounds */
    async prepare(next) {
      await slowly(bodies.prepare(next));
      for (const { kind } of next.rocks ?? []) await SHAPES[kind]?.slowly();
      if (set) await slowly(set.prepare(next, shownAt(next.events)));
      await breath(true);
    },
    setRun(next) {
      sound.toysOff();
      run = next;
      goalTick = null;
      tick = 0;
      playing = false;
      bodies.setRun(next);
      faces?.setRun(next); antics?.setRun(next);
      shot = 0;
      if (set) { seen = next ? shownAt(next.events) : new Map(); shots = [...seen].sort((a, b) => a[1] - b[1]); }
      site?.userData.setRun?.(next);
      rocks.setRun(next, building.grid.levels.at(-1)); golf?.setRun(next);
      fx.reset();
      fx.setRun(next, next?.plan);
      site?.userData?.damage?.reset();
      if (!next) siteDamage = null;
      for (const c of chunks) if (c.mesh) c.mesh.frustumCulled = !run;
      dirtyShadow = true;
      if (!next && later.length) { later = []; warmed = null; }
      if (next) {
        sound.warm();
        fit();
        // the broken meshes of this fall are uploaded over the next pictures, while the siren sounds
        if (next !== warmed) { warmed = next; set?.ready(next, seen); later = [drawAll]; laterAt = performance.now() + 220; } // first the page draws the sheet of the result once (main.js), which it cannot while this goes on
        renderer.shadowMap.needsUpdate = true;
        post.render(scene, camera, overlay);
      }
    },
    /**
     * Show the run at this tick (may be fractional). Events passed on the way fire their effects. A long way forward in a
     * running game is walked over the next few pictures, so that no single picture stands still for it.
     */
    setPose(t) {
      if (!run) return;
      finish();
      const end = Math.max(0, Math.min(t, run.ticks));
      if (watching && end - tick > LEAP) { goalTick = end; return; }
      goalTick = null;
      show(end);
    },
    /**
     * A cut in the film, and the time goes on elsewhere: what lies between is caught up without a picture and without a sound. The pieces that
     * fly, the fire and the panes of the last moments are there; what is older lies still.
     */
    cutTo(t) {
      if (!run) return;
      finish();
      const end = Math.min(t, run.ticks), from = Math.max(tick, end - 90), steps = Math.ceil((end - from) / 9);
      cameras.still(); sound.hold(true);
      if (from - tick > 0) show(from);
      for (let i = 1; i <= steps; i++) { const next = from + (end - from) * i / steps, dt = (next - tick) / 60; show(next); fx.update(dt, clock, { light: true }); }
      cameras.still(); sound.hold(false);
      shown = tick; leapt = false; goalTick = null; dirtyShadow = true;
    },
    get tick() { return tick; },
    /** the time of the fall runs faster than life (film/wait.js) */
    rush(on) { rushing = on; },
    /** a house with a face: how far the plunger is down (null: it is not there), the newest charge (faces.js) */
    mind(at, id) { faces?.mind(at, id); antics?.mind(at); },
    play(on = true) { playing = on; },
    /** 0.25 for slow motion */
    setTime(scale) { timeScale = scale; },
    /** an audio track of the effects, for a recording; null without sound */
    soundTrack: () => sound.track(),
    mute(on) { sound.mute(on); },
    /** depth of field, for photo moments only */
    photo(on) { photo = !!on; },
    setQuality(q) {
      q = stepName(q);
      if (!QUALITY[q] || q === level) return;
      level = q;
      applyQuality();
    },
    /** Auto watches the pictures only while this is on: not while the town is built or the city lies over the game */
    watch(on) { watching = !!on; },
    /** the fall is being calculated in this picture: Auto must not take that for a slow card */
    busy() { chooser?.forget(); },
    /** for stills: draw now, without the animation loop */
    render(dt = 1 / 60) { frame(dt); },
    /** one large picture from there, as a canvas of its own; the view on the screen stays what it was */
    still({ pos, at: to, fov }, w, h) {
      const offset = camera.view && { ...camera.view }, out = document.createElement('canvas');
      width = w; height = h; ratio = 1; setSize();
      camera.clearViewOffset(); camera.aspect = w / h; camera.fov = fov; camera.position.set(...pos); camera.lookAt(...to); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
      fx.update(0, clock, { inside: false, cut: null, atEnd: false }); antics?.update(0, tick, calm, true); faces?.update(0, tick, calm, null, false);
      post.final.exposure.value = 0.96; post.final.flash.value = post.final.dof.value = 0;
      renderer.shadowMap.needsUpdate = true;
      post.render(scene, camera, overlay);
      out.width = w; out.height = h; out.getContext('2d').drawImage(canvas, 0, 0, w, h);
      width = 0; fit();
      if (offset) camera.setViewOffset(offset.fullWidth, offset.fullHeight, offset.offsetX, offset.offsetY, offset.width, offset.height);
      return out;
    },
    get preparing() { return later.length > 0; }, // not everything of this run has been drawn once: the first picture of it would stand still
    pause(on) { renderer.setAnimationLoop(on ? null : loop); last = 0; if (on) watching = false; },
    fx: { puff: (...a) => fx.event(...a) },
    dispose() {
      faces?.dispose(); antics?.dispose(); golf?.dispose(); sound.dispose(); renderer.setAnimationLoop(null); cameras.dispose();
      // some materials and pictures are shared by all houses: what is not given back here keeps this whole house in memory
      const seen = new Set(), drop = (o) => { if (o?.dispose && !seen.has(o)) { seen.add(o); o.dispose(); } };
      for (const s of [scene, overlay]) s.traverse((o) => drop(o.geometry));
      for (const m of [...used, ...materials()]) { for (const v of [...Object.values(m), ...Object.values(m.uniforms ?? {}).map((u) => u.value)]) if (v?.isTexture) drop(v); drop(m); }
      release();
      renderer.dispose();
    },
  };

  if (options.controls !== false) {
    let downAt = null;
    canvas.addEventListener('pointerdown', (e) => { downAt = [e.clientX, e.clientY]; });
    canvas.addEventListener('pointerup', (e) => { if (downAt && Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) < 6 && H) options.onPick?.(api.pick(e.clientX, e.clientY), e); downAt = null; });
    canvas.addEventListener('pointermove', (e) => { if (!e.buttons && H && options.onHover) options.onHover(api.pick(e.clientX, e.clientY), e); });
  }
  return api;
}
