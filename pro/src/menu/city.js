// The harbour city: the contract board as a place. All buildings stand here, in the sun of the morning.
// It has its own canvas and renderer, so closing the menu gives everything back to the graphics card.
import * as THREE from 'three';
import { loadMaterials, loadPictures } from '../look/materials.js';
import { lensOf } from '../look/cameras.js';
import { atOnce, breath, slowly } from '../look/breath.js';
import { quiet, warmUp } from '../look/warm.js';
import { harbourHouse } from '../look/harbour.js';
import { golfBall } from '../look/golf.js';
import { box, merge, merging } from '../look/geo.js';
import { createPost } from '../look/post.js';
import { HASH, LOW_SUN, dawnSky, skyLight } from './dawn.js';
import { HAZE } from '../look/sky.js';
import { blockAt, buildTown } from './town.js';
import { createBoat, createCrane, createDust, createGulls, createLamps, createScaffold, createTraffic, createWater } from './life.js';
import { calm as reduced } from '../film/motion.js';

const PLOTS = { harbour: [0, 0], brick: [1, 0], pencil: [0, 1], glass: [1, 1], street: [2, 0], theatre: [-1, 0], drum: [-1, 1],
  // the odd quarter, further along the quay: a board of its own
  mushroom: [4, 0], hourglass: [5, 0], stairs: [6, 0], pyramid: [7, 0], arch: [8, 0], dino: [9, 0],
  dominoes: [3, 0], chair: [3, 1], zigzag: [4, 1], donut: [5, 1], robot: [6, 1], bigt: [7, 1], twins: [8, 1], pins: [2, 1], random: [9, 1], cake: [10, 0], throne: [10, 1], golf: [11, 0], wobble: [11, 1] }; // random: the surprise building of the chaos mode, when there is one
const FOV = 36, TAN = Math.tan((FOV * Math.PI) / 360);
const LEAST = 0.55, ROOM = 16; // the smallest picture, share of its sides; ms for one picture
let kept = 0; // how far a slow screen went down: the next city begins there. 0: not measured yet
export const GRADES = { // most: pixels, for screens with very many
  high: { ratio: 2, most: 4.5e6, shadow: 4096, ao: 14, bloom: true, mirror: true, detail: 1 },
  middle: { ratio: 1.6, shadow: 2048, ao: 10, bloom: true, mirror: true, detail: 1 },
  light: { ratio: 1, shadow: 2048, ao: 0, bloom: false, mirror: false, detail: 0.5 },
};
/** The weathering of src/look compiles one program for every surface. Here one program does all of them, with its numbers
 *  as uniforms: the first picture comes seconds earlier. */
const PATINA = /* glsl */`
  { float wall = 1.0 - abs(vWN.y); vec2 q = wall > 0.5 ? vec2(vWP.x + vWP.z, vWP.y) : vWP.xz;
    float big = fbm(q * 0.23 + 3.1), small = vn(q * 1.7);
    diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722))), diffuseColor.rgb, uW.w);
    diffuseColor.rgb *= 1.0 + (big - 0.5) * uW.x * 2.0 + (small - 0.5) * uW.x;
    float st = vn(vec2(q.x * 5.0, q.y * 0.22)) * vn(vec2(q.x * 1.3 + 7.0, q.y * 0.6));
    diffuseColor.rgb *= 1.0 - wall * uW.y * smoothstep(0.18, 0.7, st);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.09, 0.075, 0.055), (1.0 - smoothstep(0.0, 1.6 + small * 1.4, vWP.y)) * wall * uW.z); }`;
function onePatina(M) {
  for (const m of Object.values(M)) {
    if (!m?.isMeshStandardMaterial) continue;
    const key = /^w([\d.]+)-([\d.]+)-([\d.]+)-.*-([\d.]+)$/.exec(m.customProgramCacheKey());
    if (!key) continue;
    const uW = { value: new THREE.Vector4(...key.slice(1).map(Number)) };
    m.onBeforeCompile = (s) => {
      s.uniforms.uW = uW;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec3 vWN;')
        .replace('#include <fog_vertex>', '#include <fog_vertex>\n vWP = (modelMatrix * vec4(position, 1.0)).xyz; vWN = normalize(mat3(modelMatrix) * normal);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform vec4 uW; varying vec3 vWP; varying vec3 vWN; ${HASH}`).replace('#include <color_fragment>', `#include <color_fragment>${PATINA}`);
    };
    m.customProgramCacheKey = () => 'menu-patina';
  }
}

/** only what one sees from outside, and dark rooms with a few lamps behind the glass */
function* shell(building, M, H) {
  yield;
  H ??= harbourHouse(building);
  yield;
  if (building.houses) { // a street: every house has its own walls and rooms
    const group = new THREE.Group();
    for (const [k, h] of building.houses.entries()) group.add((yield* shell(h, M, H.houses[k])).group);
    return { group, size: H.size };
  }
  const { w, d, h } = H.size, cx = (H.xs[0] + H.xs.at(-1)) / 2, x = w / 2 - 0.55, z = d / 2 - 0.55, by = new Map();
  const reach = (p) => (p.k === 'box' ? [Math.abs(p.c[0] - cx) + p.s[0] / 2, p.c[1] + p.s[1] / 2, Math.abs(p.c[2]) + p.s[2] / 2]
    : p.k === 'cyl' ? [Math.max(Math.abs(p.a[0] - cx), Math.abs(p.b[0] - cx)), Math.max(p.a[1], p.b[1]), Math.max(Math.abs(p.a[2]), Math.abs(p.b[2]))] : null);
  // a house whose storeys differ in width: its fronts carry a mark
  for (const p of H.parts) {
    const o = p.k === 'raw' && p.roof ? [0, h, 0] : reach(p); // the gables of the old street
    if (building.ring ? p.d : !o || p.d || (!p.roof && (building.shape ? !p.face && !p.st : o[0] < x && o[2] < z && o[1] < h - 0.1))) continue;
    (by.get(p.m) ?? by.set(p.m, []).get(p.m)).push(p);
  }
  const g = new THREE.Group();
  for (const [name, list] of by) {
    const mesh = new THREE.Mesh(yield* merging(list, undefined, true), M[name]);
    mesh.castShadow = !/glass/i.test(name);
    mesh.receiveShadow = true;
    g.add(mesh);
    yield;
  }
  if (building.ring) return { group: g, size: H.size }; // no rooms: one looks through between its floors
  const rooms = [], ix = w / 2 - 1.5, iz = d / 2 - 1.5, storey = building.grid.height;
  const low = building.front ? building.front.storeys * storey : h; // the theatre: over the hall only the stage tower goes on
  for (let y = 0; y < h - 0.5; y += storey) {
    const s = Math.round(y / storey), part = building.shape?.findLast((o) => o.from <= s), gx = building.grid.x, gz = building.grid.z;
    for (const o of part ? part.parts ?? [part] : []) rooms.push(box(gx[o.x[0]] + 1.35, y + 0.05, gz[o.z[0]] + 1.35, gx[o.x[1]] - 1.35, y + storey - 0.3, gz[o.z[1]] - 1.35, 'x', { skip: [2, 3] }));
    if (!part) rooms.push(box(cx - ix, y + 0.05, -iz, cx + ix, y + storey - 0.3, y < low - 0.1 ? iz : building.grid.z[1], 'x', { skip: [2, 3] }));
  }
  const dark = new THREE.MeshStandardMaterial({ color: '#4b4640', roughness: 0.95, envMapIntensity: 0.25 });
  dark.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vO = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vO; float hh(vec3 p){ return fract(sin(dot(p, vec3(12.98, 78.23, 37.7))) * 43758.5); }')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n { float k = hh(floor(vO / vec3(3.1, 3.2, 3.1))); totalEmissiveRadiance += vec3(1.0, 0.60, 0.26) * step(0.9, k) * 0.55; diffuseColor.rgb *= 0.5 + k * 0.8; }');
  };
  dark.customProgramCacheKey = () => 'menu-rooms';
  g.add(new THREE.Mesh(merge(rooms), dark));
  return { group: g, size: H.size };
}

let kit = null; // the finished model stays in memory (not on the graphics card), so coming back to the city is quick

function* stand(k, lv) {
  const { group, size } = yield* shell(lv.building(), k.M), [x, z] = blockAt(...PLOTS[lv.id]), place = new THREE.Group();
  place.position.set(x, 0.16, z);
  place.add(group);
  const { golf } = lv.building();
  if (golf) { const ball = golfBall(golf.radius); ball.position.set(0, size.h + golf.radius, 0); place.add(ball); size.h += golf.radius * 2; size.roofTop = size.h; }
  k.scene.add(place);
  const hit = new THREE.Box3(new THREE.Vector3(x - size.w / 2 - 2.4, 0, z - size.d / 2 - 2.4), new THREE.Vector3(x + size.w / 2 + 2.4, size.roofTop, z + size.d / 2 + 2.4));
  k.houses[lv.id] = { id: lv.id, level: lv, place, size, x, z, hit, lift: 0, scaffold: null, closed: false };
}
/** the surprise building: a new one takes the place of the old one */
function receive(k, lv) {
  const old = k.houses.random;
  if ((old?.level ?? null) === lv) return;
  delete k.houses.random;
  if (lv) atOnce(stand(k, lv));
  if (!old) return;
  const shared = new Set(Object.values(k.M));
  k.scene.remove(old.place);
  old.place.traverse((o) => { o.geometry?.dispose(); if (o.material && !shared.has(o.material)) o.material.dispose(); });
}
/** builds in parts, with a pause between them, and stops when `alive` says no: Play never waits for the city */
async function build(levels, locked, guest, grade, renderer, alive) {
  const q = GRADES[grade];
  if (kit?.grade !== grade) kit = null;
  if (!kit) {
    const M = await loadMaterials(renderer);
    if (!alive()) return null;
    onePatina(M);
    M.lamp.emissiveIntensity = 0.7;
    M.lot.color.set('#e9e2d6');
    const scene = new THREE.Scene(), sky = dawnSky(), k = { grade, M, scene, sky, houses: {}, tick: [] };
    scene.add(sky);
    scene.fog = new THREE.FogExp2(HAZE, 0.00034);
    scene.add(await slowly(buildTown(M, new Set(Object.values(PLOTS).map(([i, j]) => `${i},${j}`)), q.detail)));
    await breath();
    for (const lv of levels) {
      if (!alive()) return null;
      if (PLOTS[lv.id]) await slowly(stand(k, lv));
      await breath();
    }
    if (!alive()) return null;
    const [cx, cz] = blockAt(0, 1), { glass, pencil } = k.houses;
    const crane = createCrane(M, cx - 19, cz - 6, 58, 46);
    const lamps = [{ at: crane.userData.lamp, follow: crane.userData.turn }];
    for (const h of [glass, pencil]) if (h) lamps.push({ at: [h.x, h.size.roofTop + 0.6, h.z] });
    const water = createWater(q.mirror), few = q.detail < 1;
    for (const o of [water, crane, createGulls(few ? 7 : 15), createTraffic(few ? 8 : 18), createBoat(M), createLamps(lamps), createDust(few ? 160 : 420)]) { scene.add(o); k.tick.push(o); }
    const sun = new THREE.DirectionalLight('#ffe8c6', 8.6), key = new THREE.SpotLight('#ffdcae', 0, 0, 0.35, 0.8, 0);
    sun.castShadow = true;
    sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.14; sun.shadow.radius = 1.8;
    scene.add(sun, sun.target, new THREE.HemisphereLight('#a9cbff', '#a39684', 0.34), key, key.target);
    // the picture of the shadows covers the plots, their long shadows and the streets round them; it goes along to the odd quarter
        Object.assign(sun.shadow.camera, { left: -215, right: 215, bottom: -110, top: 150, near: 60, far: 900 });
    sun.shadow.camera.updateProjectionMatrix();
    kit = Object.assign(k, { sun, key, water });
  } else await loadPictures(kit.M, renderer);
  kit.far = null;
  receive(kit, guest());
  await scaffolds(kit, locked);
  return kit;
}
/** scaffolding comes and goes with the stars */
async function scaffolds(k, locked) {
  for (const h of Object.values(k.houses)) {
    h.closed = locked(h.level);
    await breath();
    if (h.closed && !h.scaffold) h.place.add((h.scaffold = createScaffold(k.M, h.size)));
    if (h.scaffold) h.scaffold.visible = h.closed;
  }
}

/** options: { levels, locked(level), guest(): the surprise building or null, quality: 'auto'|'high'|'middle'|'low', step: what Auto chose in a house } */
export function createCity(canvas, { levels, locked, guest, quality = 'auto', step }) {
  const coarse = matchMedia('(pointer: coarse)').matches || innerWidth < 700;
  // on Auto a step between high and middle never builds the whole town again
  const gradeOf = (q, now = step) => { const s = q === 'auto' ? now ?? (coarse ? 'low' : 'high') : q, g = s === 'low' ? 'light' : s; return q === 'auto' && kit && g !== 'light' && kit.grade !== 'light' ? kit.grade : g; }, grade = gradeOf(quality);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.info.autoReset = false;
  quiet(renderer);
  const camera = new THREE.PerspectiveCamera(FOV, 16 / 9, 0.5, 2600), post = createPost(renderer, LOW_SUN), stats = { frameMs: 0, calls: 0, triangles: 0, grade, scale: kept || 1 };
  let k = null, env = null, over = false, width = 0, height = 0, clock = 20, pace = 1, last = 0, slow = [], shadow = true, hover = null, lastLit = null, still = false;
  let under = 0, free = { x: 0, y: 0 }, offset = { x: 0, y: 0 }, haste = 4.5;

  // ---------------- where the camera stands: a point it looks at, two angles, a distance
  const shape = () => (width || innerWidth) / Math.max(1, height || innerHeight);
  const fit = (w, h, fx, fy) => Math.max(h / (TAN * fy), w / (TAN * shape() * fx));
  function pose(to) {
    const tall = shape() < 1;
    if (to === 'odd') { const low = innerHeight <= 520, more = tall ? 3 : 1, rows = Math.max(0, (under - 112) / 56); // room for the last column and the surprise building, and on a phone for more rows of buttons
      return low ? { target: [424, 20, -90], yaw: -0.2, pitch: 0.6 + 0.2 * more, dist: fit(334, 66, 0.9, 0.9) } : tall ? { target: [426 + 20 * more + 40 * rows, 20, -60], yaw: -1.5, pitch: Math.min(1.25, 0.9 + 0.1 * more + 0.25 * rows), dist: fit(126 + 14.5 * more + 20.5 * rows, 40, 0.92, 0.9) } : { target: [402, 20, -14], yaw: -0.3, pitch: 0.42 + 0.08 * more, dist: fit(250, 74, 0.9, 0.84) }; }
    if (to === 'start') return tall ? { target: [44, 40, -30], yaw: -0.30, pitch: 0.055, dist: 330 } : { target: [18, 31, -20], yaw: -0.36, pitch: 0.075, dist: 205 };
    const h = to.house && k?.houses[to.house], low = innerHeight <= 520;
    if (!h && low) return { target: [46, 54, -30], yaw: -0.36, pitch: 0.15, dist: fit(70, 74, 0.9, 0.9) };
    if (!h) return tall ? { target: [33, 64, -30], yaw: -0.30, pitch: 0.20, dist: fit(102, 95, 0.9, 0.9) } : { target: [46, 71, -30], yaw: -0.36, pitch: 0.17, dist: fit(95, 94, 0.9, 0.8) };
    const top = h.size.roofTop > h.size.h + 20 ? h.size.roofTop - 8 : h.size.h + 5, small = innerWidth <= 820 || innerHeight <= 520;
    const fx = low ? 0.4 : small ? 0.86 : 0.52, fy = small && tall ? 0.40 : 0.82;
    return { target: [h.x, top * 0.49, h.z], yaw: h.id === 'drum' || (h.level.odd && PLOTS[h.id][1]) ? -0.03 : -0.52, pitch: h.id === 'pyramid' ? 0.36 : h.size.h > 60 ? 0.10 : 0.17, dist: fit(h.size.w * 0.78 + h.size.d * 0.25, top * 0.54, fx, fy) + h.size.d * 0.4 };
  }
  let from = null, now = null, goal = 'start', move = 1, seconds = 1, turn = 0, turnTo = 0, lookX = 0, lookY = 0, wantX = 0, wantY = 0;
  /** a hand-held camera: a pose with the slow drift, the turn and the look to the mouse */
  function live(p) {
    const drift = reduced ? 0 : 1;
    return [p.yaw + turn + drift * (Math.sin(clock * 0.07) * 0.045 + lookX * 0.03), p.pitch + drift * (Math.sin(clock * 0.05 + 1) * 0.008 - lookY * 0.012)];
  }
  const mix = (a, b, t) => a + (b - a) * t;
  function place(dt) {
    const to = pose(goal);
    if (move < 1) move = Math.min(1, move + dt / seconds);
    const e = move < 0.5 ? 4 * move ** 3 : 1 - (-2 * move + 2) ** 3 / 2;
    turn += (turnTo - turn) * Math.min(1, dt * 5);
    now = !from || move >= 1 ? to : { target: to.target.map((v, i) => mix(from.target[i], v, e)), yaw: mix(from.yaw, to.yaw, e), pitch: mix(from.pitch, to.pitch, e), dist: Math.exp(mix(Math.log(from.dist), Math.log(to.dist), e)) };
    const far = now.target[0] > 240;
    if (far !== k.far) { // the shadows belong to the part of the town one looks at
      k.far = far; shadow = true;
      k.sun.target.position.set(far ? 402 : 58, 30, -40);
      k.sun.position.copy(LOW_SUN).multiplyScalar(420).add(k.sun.target.position);
    }
    lookX += (wantX - lookX) * Math.min(1, dt * 6); lookY += (wantY - lookY) * Math.min(1, dt * 6);
    const [yaw, pitch] = live(now);
    camera.position.set(now.target[0] + Math.sin(yaw) * Math.cos(pitch) * now.dist, Math.max(2.2, now.target[1] + Math.sin(pitch) * now.dist), now.target[2] + Math.cos(yaw) * Math.cos(pitch) * now.dist);
    camera.lookAt(...now.target);
  }

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h || (w === width && h === height)) return;
    width = w; height = h;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, GRADES[grade].ratio, Math.sqrt((GRADES[grade].most ?? 9e9) / (w * h))) * stats.scale);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    post.resize();
    k.water.getRenderTarget?.().setSize(Math.round(w * 0.6), Math.round(h * 0.6)); k.water.userData.empty = true;
    offset = { ...free };
  }

  /** behind the photo, before anybody sees it: how large the picture may be. To find that out in the open makes the first seconds choppy */
  async function measure() {
    const gl = renderer.getContext(), one = new Uint8Array(4), wait = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, one);
    for (let tries = 0; tries < 3 && !over; tries++) {
      let ms = Infinity, card = 0;
      for (let i = 0; i < 4 && !over; i++) { // two pictures each: one with the mirror, one without
        await breath(true); wait();
        const t = performance.now(); draw(0.016); draw(0.016);
        const sent = performance.now(); wait();
        const all = (performance.now() - t) / 2;
        if (i && all < ms) { ms = all; card = performance.now() - sent; }
      }
      if (ms <= ROOM || card < 3 || stats.scale <= LEAST) break;
      stats.scale = Math.max(LEAST, stats.scale * Math.min(0.95, Math.sqrt(ROOM / ms))); width = 0;
    }
    kept = stats.scale;
  }

  let stirred = 0; // when something last moved the picture
  const stir = () => { stirred = performance.now(); };
  function frame(time) {
    if (still && move >= 1 && !shadow && performance.now() - stirred > 1500) { last = 0; return; } // it stands still: the work behind it gets all the time
    const dt = Math.min(0.05, last ? (time - last) / 1000 : 0.016);
    if (still) slow = []; // a house is built behind it: that says nothing about the card
    else if (last && time - last < 250) slow.push(time - last);
    last = time;
    if (slow.length >= 24) {
      stats.frameMs = slow.reduce((a, b) => a + b, 0) / slow.length;
      slow = [];
      if (quality === 'auto' && stats.frameMs > 19 && stats.scale > LEAST) { kept = stats.scale = Math.max(LEAST, stats.scale - 0.15); width = last = 0; } // too slow: fewer pixels. The change itself takes long and does not count
    }
    draw(dt);
  }
  function draw(dt) {
    resize();
    pace += ((still ? 0 : 1) - pace) * Math.min(1, dt * 3);
    clock += dt * pace;
    for (const h of Object.values(k.houses)) {
      const lift = h.lift + ((hover === h.id ? 1 : 0) - h.lift) * Math.min(1, dt * 11);
      if (Math.abs(lift - h.lift) > 0.002) { h.lift = lift; h.place.position.y = 0.16 + lift * Math.min(2.4, 1 + h.size.h * 0.012); shadow = true; }
      h.scaffold?.userData.tick(clock);
    }
    if (hover) lastLit = hover;
    const lit = k.houses[lastLit];
    if (lit) {
      const a = lit.size.h * 0.8 + 40, b = lit.size.h * 1.3 + 60;
      k.key.intensity = Math.min(1, lit.lift) * 2.6;
      k.key.position.set(lit.x - a, lit.size.h * 0.75 + 12, lit.z + b);
      k.key.target.position.set(lit.x, lit.size.h * 0.5, lit.z);
      k.key.angle = Math.atan((lit.size.h * 0.62 + 8) / Math.hypot(a, b));
    }
    place(dt);
    offset.x += (free.x - offset.x) * Math.min(1, dt * haste);
    offset.y += (free.y - offset.y) * Math.min(1, dt * haste);
    camera.setViewOffset(width, height, -offset.x, offset.y, width, height);
    camera.updateMatrixWorld();
    k.sky.material.uniforms.time.value = clock;
    for (const o of k.tick) o.userData.tick(clock, camera);
    if (shadow) { renderer.shadowMap.needsUpdate = true; shadow = false; }
    post.final.exposure.value = 0.90;
    post.final.time.value = clock % 10;
    renderer.info.reset();
    post.render(k.scene, camera, null);
    stats.calls = renderer.info.render.calls;
    stats.triangles = renderer.info.render.triangles;
  }

  const ready = (async () => {
    k = await build(levels, locked, guest, grade, renderer, () => !over);
    if (!k || over) return false;
    const q = GRADES[grade];
    env = await skyLight(renderer, k.sky);
    k.scene.environment = env.texture;
    k.scene.environmentIntensity = 0.62;
    k.sun.shadow.mapSize.setScalar(q.shadow);
    post.setQuality({ aoOn: q.ao > 0, samples: q.ao || 14, bloomOn: q.bloom });
    post.final.bloom.value = 0.05;
    resize();
    place(0);
    await post.compile();
    if (!over) await warmUp(renderer, k.scene, camera, () => !over);
    if (quality === 'auto' && !kept) await measure();
    if (over) return false;
    draw(0.016);
    renderer.setAnimationLoop(frame);
    return true;
  })();

  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), hitAt = new THREE.Vector3();
  return {
    ready, stats, renderer, camera,
    get houses() { return k?.houses ?? {}; },
    /** 'start', 'board', 'odd' (the board of the odd quarter) or { house: id } */
    fly(to, time = 1.5) { from = now; goal = to; turnTo = 0; move = from && !reduced ? 0 : 1; seconds = time; stir(); },
    get flying() { return move < 1; },
    /** lift and light one building; null: none */
    hover(id) { if (id !== hover) stir(); hover = id; },
    /** what is closed has changed */
    relock() { if (k) scaffolds(k, locked).then(() => { shadow = true; }); },
    /** the new surprise building comes down on its plot */
    receive() { if (!k) return; receive(k, guest()); const h = k.houses.random; if (h && !reduced) h.lift = 14; shadow = true; },
    pick(x, y) {
      if (!k) return null;
      const r = canvas.getBoundingClientRect();
      ndc.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      let best = null, near = Infinity;
      for (const h of Object.values(k.houses)) {
        const p = ray.ray.intersectBox(h.hit, hitAt), d = p ? p.distanceTo(camera.position) : Infinity;
        if (d < near) { near = d; best = h.id; }
      }
      return best;
    },
    /** the point where the name tag of a building hangs, in CSS pixels */
    above(id) {
      const h = k?.houses[id];
      if (!h) return null;
      const v = hitAt.set(h.x, h.size.h + (h.size.h > 100 ? 18 : 4) + h.lift, h.z).project(camera);
      return [((v.x + 1) / 2) * width, ((1 - v.y) / 2) * height];
    },
    look(x, y) { wantX = x; wantY = y; stir(); },
    turn(by) { stir(); turnTo = Math.max(-0.5, Math.min(0.5, turnTo + by)); },
    /** the picture's middle moves by this much, away from the paper that covers a part of it */
    setFree(x, y, quick = false) { free = { x, y }; haste = quick ? 9 : 4.5; stir(); },
    /** the flight is over and the picture stands in its place */
    get landed() { return move >= 1 && Math.hypot(free.x - offset.x, free.y - offset.y) < 1.5; },
    /** at the end of the flight at once */
    land() { move = 1; offset = { ...free }; stir(); },
    /** the buttons cover the picture down to here */
    setTop(y) { under = y; },
    /** where the camera stands in front of a building, as the building sees it: the game takes over at exactly this place */
    local(id) {
      const p = pose({ house: id }), [yaw, pitch] = live(p), cp = Math.cos(pitch), y = p.target[1] - 0.16; // the plots lie a little higher here
      const dist = p.dist * TAN / Math.tan(lensOf(pitch, shape(), 0) * Math.PI / 360); // on a tall screen the lens of the game is wider
      return { target: [0, y, 0], position: [Math.sin(yaw) * cp * dist, Math.max(2.04, y + Math.sin(pitch) * dist), Math.cos(yaw) * cp * dist] };
    },
    /** time runs out softly and comes back softly: while something else is built, nobody sees that the picture stands still */
    hold(on) { still = on; stir(); },
    /** false: this needs another city (other textures and shadows) */
    setQuality(q) {
      if (gradeOf(q) !== grade) return false;
      quality = q; kept = 0; stats.scale = 1; width = 0; slow = [];
      return true;
    },
    /** while one plays it waits here, with its shapes and programs but without its large pictures (about 220 MB) */
    sleep() {
      renderer.setAnimationLoop(null);
      renderer.setPixelRatio(1); renderer.setSize(4, 4, false); post.resize(); k.water.getRenderTarget?.().setSize(4, 4); k.sun.shadow.map?.dispose(); k.sun.shadow.map = null;
      width = 0; hover = lastLit = null; k.key.intensity = 0;
      for (const h of Object.values(k.houses)) { h.lift = 0; h.place.position.y = 0.16; }
    },
    /** it can be used again with these settings */
    suits: (q, now) => !!k && !over && q === quality && gradeOf(q, now) === grade && !renderer.getContext().isContextLost(),
    async wake(to) {
      receive(k, guest()); await scaffolds(k, locked);
      from = now = null; goal = to; move = 1; turn = turnTo = lookX = lookY = wantX = wantY = 0; free = { x: 0, y: 0 }; offset = { x: 0, y: 0 };
      still = false; pace = 1; last = 0; slow = []; shadow = true;
      draw(0.016);
    },
    pause(on) { renderer.setAnimationLoop(on || !k || over ? null : frame); last = 0; slow = []; },
    /** everything back to the graphics card */
    dispose() {
      over = true;
      renderer.setAnimationLoop(null);
      const seen = new Set(), drop = (o) => { if (o?.dispose && !seen.has(o)) { seen.add(o); o.dispose(); } };
      k?.scene.traverse((o) => {
        drop(o.geometry);
        for (const m of [].concat(o.material ?? [])) { for (const v of Object.values(m)) if (v?.isTexture) drop(v); drop(m); }
        if (o.isInstancedMesh) o.dispose();
        o.getRenderTarget?.().dispose();
      });
      if (k) {
        k.sun.shadow.map?.dispose();
        k.sun.shadow.map = null;
        k.scene.environment = null;
        for (const h of Object.values(k.houses)) { h.lift = 0; h.place.position.y = 0.16; }
      }
      env?.dispose();
      stats.left = { ...renderer.info.memory };
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
