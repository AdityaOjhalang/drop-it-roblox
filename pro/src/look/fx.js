// Effects, for the eye only: dust that is lit by the sun and settles, sunlight shafts through the windows, rubble with
// broken faces, glass, sparks, paper, blast flash and pressure ring. Everything is pooled and instanced.
import * as THREE from 'three';
import { canvasTexture } from './materials.js';
import { seeded } from './geo.js';
import { createBlast } from './blast/index.js';
import { isConcrete } from './wreck/concrete/plan.js';
import { isBrick } from './wreck/brick/index.js';
import { createDustVolume } from './dust/volume.js';
import { planDust, dustAt } from './dust/plan.js';
import { planStreetDust } from './dust/street.js';
import { houseMap } from './dust/ground.js';
import { tornBox } from './pieces.js';

const MAX_DUST = 2600, MAX_GLASS = 4200, MAX_PAPER = 720;

/** one soft, torn wisp for the small puffs (crumbs, trickles, water): alpha only */
function wispTile() {
  const S = 96;
  return canvasTexture(S, S, (g) => {
    const r = seeded(61), lattice = Array.from({ length: 256 }, () => r());
    const noise = (x, y) => {
      const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, at = (a, b) => lattice[(a & 15) + (b & 15) * 16];
      return (at(ix, iy) * (1 - fx) + at(ix + 1, iy) * fx) * (1 - fy) + (at(ix, iy + 1) * (1 - fx) + at(ix + 1, iy + 1) * fx) * fy;
    };
    const img = g.createImageData(S, S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const u = (x / (S - 1)) * 2 - 1, v = (y / (S - 1)) * 2 - 1, n = noise(x / 14, y / 14) * 0.65 + noise(x / 6 + 5, y / 6 + 9) * 0.35;
      const a = Math.max(0, Math.min(1, (1 - Math.hypot(u, v)) * 1.5 + (n - 0.55) * 0.9)) * Math.max(0, 1 - (u * u + v * v));
      img.data.set([255, 255, 255, a * 255], (y * S + x) * 4);
    }
    g.putImageData(img, 0, 0);
  }, { srgb: false, repeat: false });
}

export function createFx({ overlay, scene, camera, H, depth, sunDir, materials: M }) {
  const halfW = H.size.w / 2, halfD = H.size.d / 2;
  const isBrickBuilding = H.bodies.filter((b) => b.kind === 'wall' && b.material === 'brick').length >= 12;
  const isSky = H.size.h >= 110 || !!H.belts;
  const isTower = H.size.h >= 50;
  const isTall = H.size.h >= 28;
  // a street: every effect belongs to the nearest house, and that is of brick or not
  const homes = H.houses?.map((h) => ({ at: (h.xs[0] + h.xs.at(-1)) / 2, w: (h.xs.at(-1) - h.xs[0]) / 2, x0: h.xs[0], x1: h.xs.at(-1), red: h.bodies.some((b) => b.material === 'brick') }));
  const home = (x) => homes.reduce((a, b) => (Math.abs(b.at - x) < Math.abs(a.at - x) ? b : a)), rel = (x) => (homes ? (x - home(x).at) / home(x).w : x / halfW);
  const ofBrick = (x) => (homes ? home(x - (plan?.drift?.(runTime) ?? 0)).red : isBrickBuilding), hue = (x, brick, grey) => (ofBrick(x) ? (homes ? '#84746a' : brick) : grey), redHome = homes?.find((h) => h.red);
  const rnd = seeded(5), rand = (a = 1, b = 0) => rnd(a, b);
  const size = { value: new THREE.Vector2(1, 1) }, depthU = { value: depth };
  const near = { value: camera.near }, far = { value: camera.far };
  const LINEAR = /* glsl */`
    uniform sampler2D tDepth; uniform vec2 res; uniform float near, far;
    float sceneZ(){ float z = texture2D(tDepth, gl_FragCoord.xy / res).x * 2.0 - 1.0; return 2.0 * near * far / (far + near - z * (far - near)); }`;

  // ---------------- dust & big rolling landing cloud
  const quad = new THREE.InstancedBufferGeometry();
  quad.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  quad.setIndex([0, 1, 2, 0, 2, 3]);
  const attr = (name, n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MAX_DUST * n), n); a.setUsage(THREE.DynamicDrawUsage); quad.setAttribute(name, a); return a; };
  const iPos = attr('iPos', 3), iData = attr('iData', 4), iColor = attr('iColor', 3);
  quad.instanceCount = 0;
  const blastPosU = { value: Array.from({ length: 4 }, () => new THREE.Vector4(0, -500, 0, 1)) };
  const blastColU = { value: Array.from({ length: 4 }, () => new THREE.Vector3(0, 0, 0)) };
  // The sprites draw only small stuff. The instances with tex >= 4 are the landing cloud's particles: they are not drawn
  // here (the volume in dust/ draws them), they stay listed for the trees and the checks.
  const dustMesh = new THREE.Mesh(quad, new THREE.ShaderMaterial({
    uniforms: { map: { value: wispTile() }, tDepth: depthU, res: size, near, far },
    transparent: true, depthTest: false, depthWrite: false,
    vertexShader: /* glsl */`
      attribute vec3 iPos, iColor; attribute vec4 iData; // size, alpha, rotation, tex (4 and more: landing cloud)
      varying vec2 vUv; varying float vAlpha, vY, vZ, vSize; varying vec3 vColor;
      void main() {
        float c = cos(iData.z), s = sin(iData.z);
        vec2 p = mat2(c, s, -s, c) * position.xy;
        vec4 mv = viewMatrix * vec4(iPos, 1.0);
        mv.xy += p * iData.x;
        vZ = -mv.z; vSize = iData.x;
        gl_Position = iData.w > 3.5 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * mv;
        vUv = position.xy * 0.5 + 0.5;
        vY = iPos.y + p.y * iData.x;
        vAlpha = iData.y; vColor = iColor;
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D map; varying vec2 vUv; varying float vAlpha, vY, vZ, vSize; varying vec3 vColor;
      ${LINEAR}
      void main() {
        float soft = clamp((sceneZ() - vZ) / (vSize * 0.5) + 0.16, 0.0, 1.0) * smoothstep(2.0, 8.0, vZ) * smoothstep(-0.4, 0.45, vY);
        float a = texture2D(map, vUv).a * vAlpha * soft;
        if (a < 0.008) discard;
        gl_FragColor = vec4(vColor * 1.15, a);
      }`,
  }));
  dustMesh.frustumCulled = false;
  dustMesh.renderOrder = 6;
  overlay.add(dustMesh);
  scene.userData.dustMesh = dustMesh;
  const dust = Array.from({ length: MAX_DUST }, () => ({ live: false }));
  let dn = 0, amount = 1, shards = 1, water = false;
  let grounded = false, plan = null, clearFrom = 0, kept = null, planned = false, runTime = 0, activeRun = null;
  const pale = isBrickBuilding && !homes ? '#8f8378' : isSky ? '#a39b90' : '#94897a', shade = '#716960'; // warm grey-brown dust of concrete; shade: where it is dense and mixed with coarse grit, never black
  const volume = createDustVolume({ overlay, camera, depth, sunDir, blastPos: blastPosU.value, blastCol: blastColU.value,
    pale, smoke: shade, brick: redHome && { color: '#866c5b', x0: redHome.x0, x1: redHome.x1 }, roll: H.size.h * 0.25 });
  // the jets and curtains of a tall house: a narrow, high grid of their own, so the street cloud keeps its fine cells
  const jetVolume = createDustVolume({ overlay, camera, depth, sunDir, blastPos: blastPosU.value, blastCol: blastColU.value, pale, smoke: shade, dims: [40, 96], order: 4.9, roll: 0 });
  const jets = Array.from({ length: 800 }, () => ({ x: 0, y: 0, z: 0, r: 0, a: 0, tone: 0 }));
  // what goes into the volume this frame
  const poured = Array.from({ length: MAX_DUST + 900 }, () => ({ x: 0, y: 0, z: 0, r: 0, a: 0, tone: 0 }));
  const cloudItems = Array.from({ length: 700 }, () => ({ x: 0, y: 0, z: 0, size: 0, curAlpha: 0, rot: 0, tex: 4, depth: 0, r: 0.8, g: 0.7, b: 0.6 }));
  const tint = new THREE.Color();
  function puff(x, y, z, vx, vy, vz, sizeNow, grow, alpha, life, color = '#c4c1ba', drag = 1.6, spray = false) {
    const o = dust[(dn = (dn + 1) % Math.max(200, Math.round(MAX_DUST * amount)))];
    tint.set(color);
    const k = 0.85 + rand(0.3);
    Object.assign(o, { live: true, age: 0, x, y, z, vx, vy, vz, size: sizeNow, grow, alpha, life, drag, spray, rot: rand(7), spin: rand(0.3, -0.3), r: tint.r * k, g: tint.g * k, b: tint.b * k, tex: 0 });
  }

  // ---------------- rubble with broken faces, glass, sparks, paper
  function pool(geo, mat, n, shadow, share = () => amount) {
    const mesh = new THREE.InstancedMesh(geo, mat, n);
    mesh.frustumCulled = false;
    mesh.castShadow = shadow;
    mesh.receiveShadow = shadow;
    mesh.count = 0;
    mesh.setColorAt(0, new THREE.Color(1, 1, 1));
    scene.add(mesh);
    let next = 0;
    const items = Array.from({ length: n }, () => ({ live: false, color: new THREE.Color() }));
    return {
      mesh, items,
      take(o, color) {
        const it = items[(next = (next + 1) % Math.max(20, Math.round(n * share())))];
        Object.assign(it, { live: true, age: 0, q0: null, vx: 0, vy: 0, vz: 0, rx: rand(7), ry: rand(7), rz: rand(7), spin: rand(9, -9), life: 1e9, g: 9.8, rest: false, floor: 0.02, sx: 1, sy: 1, sz: 1 }, o);
        it.color.set(color ?? '#ffffff');
        return it;
      },
    };
  }
  /** a jagged lump of broken concrete/masonry (angular fractured facets) */
  function lump(seed) {
    const g = new THREE.IcosahedronGeometry(0.62, 0), p = g.attributes.position, r = seeded(seed), moved = new Map();
    for (let i = 0; i < p.count; i++) {
      const key = `${p.getX(i).toFixed(2)},${p.getY(i).toFixed(2)},${p.getZ(i).toFixed(2)}`;
      if (!moved.has(key)) moved.set(key, new THREE.Vector3(p.getX(i), p.getY(i), p.getZ(i)).multiplyScalar(r(1.38, 0.62)).clampScalar(-0.52, 0.52));
      p.setXYZ(i, ...moved.get(key).toArray());
    }
    g.computeVertexNormals();
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(p.count * 3).fill(1), 3));
    return g;
  }
  const rocks = [
    pool(lump(1), isBrickBuilding && !homes ? M.brickRubble : M.broken, 2000, true),
    pool(lump(2), isBrickBuilding ? M.brickHeap : M.pileBrick, 1600, true),
    pool(lump(3), M.broken, 1000, true),
  ];
  const bentBarGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(-0.6, 0, 0), new THREE.Vector3(-0.1, 0.08, 0.05), new THREE.Vector3(0.35, -0.04, -0.06), new THREE.Vector3(0.75, 0.18, 0.08)]), 5, 0.024, 4);
  bentBarGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(bentBarGeo.attributes.position.count * 3).fill(1), 3));
  const looseBars = pool(bentBarGeo, M.rust, 240, true);
  const glass = pool(new THREE.CircleGeometry(0.42, 3), new THREE.MeshStandardMaterial({ color: isSky ? '#a8e4ea' : '#a5b5b8', roughness: isSky ? 0.03 : 0.14, metalness: isSky ? 0.94 : 0.45, side: THREE.DoubleSide, envMapIntensity: isSky ? 3.0 : 0.9 }), MAX_GLASS, false, () => shards);
  const paper = pool(new THREE.PlaneGeometry(0.21, 0.3), new THREE.MeshStandardMaterial({ color: '#efe9da', roughness: 0.9, side: THREE.DoubleSide }), MAX_PAPER, false);
  if (isConcrete(H)) { const take = paper.take; let n = 0; paper.take = (o) => (n++ % 6 ? null : take(o)); } // slabs and dust, few flakes
  if (isBrick(H)) { for (const set of [paper, glass]) { const take = set.take, every = set === paper ? 10 : 4; let n = 0; set.take = (o, c) => (n++ % every ? null : take(o, c)); } } // bricks, boards and dust, few flakes
  // what cracks off the building keeps its own size and stuff, dusted by the collapse
  const tex = (name, rx, ry, color, more) => {
    const set = M.textures[name], maps = {};
    for (const [k, t] of Object.entries(set)) { maps[k] = t.clone(); maps[k].repeat.set(rx, ry); }
    return new THREE.MeshStandardMaterial({ ...maps, color, roughness: 0.95, envMapIntensity: 0.4, ...more });
  };
  const unitBox = tornBox(5);
  const rubbleSets = {
    brick: pool(unitBox, tex('brick', 1, 0.5, isBrickBuilding ? '#cf8568' : '#b8a89d'), isBrickBuilding ? 2600 : 1400, true),
    plaster: pool(unitBox, tex('plaster', 0.5, 0.3, '#bfb9ae'), 700, true),
    concrete: pool(unitBox, tex('concrete', 0.4, 0.4, '#b0aba0'), 500, true),
    wood: pool(unitBox, tex('wood', 1, 1, '#9c9284'), 400, true),
    metal: pool(unitBox, new THREE.MeshStandardMaterial({ color: '#8d918f', roughness: 0.72, metalness: 0.2, envMapIntensity: 0.45 }), 900, true),
  };
  const KIND = { brick: 'brick', partition: 'plaster', enamel: 'plaster', render: 'plaster', panel: 'concrete', frame: 'concrete', column: 'concrete', wood: 'wood', floor: 'wood', roof: 'concrete', ceiling: 'concrete', cloth: 'wood', oldBrick: 'brick', warmStone: 'concrete', ...(homes && { oldPlaster: 'plaster', wallpaper: 'plaster', oldStone: 'concrete', slate: 'concrete', clay: 'brick' }) };
  const loose = [...Object.values(rubbleSets), looseBars];
  let calm = -1, spraying = 0;

  // ---------------- sunlight shafts through the windows
  const shafts = new THREE.Group();
  {
    const material = new THREE.ShaderMaterial({
      uniforms: { tDepth: depthU, res: size, near, far, time: { value: 0 }, strength: { value: 0 } },
      transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: 'attribute float along; varying float vA, vZ; varying vec3 vW, vN; void main(){ vA = along; vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; vN = normal; vec4 mv = viewMatrix * w; vZ = -mv.z; gl_Position = projectionMatrix * mv; }',
      fragmentShader: /* glsl */`
        uniform float time, strength; varying float vA, vZ; varying vec3 vW, vN;
        ${LINEAR}
        float h(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
        float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
          return mix(mix(mix(h(i), h(i+vec3(1,0,0)), f.x), mix(h(i+vec3(0,1,0)), h(i+vec3(1,1,0)), f.x), f.y),
                     mix(mix(h(i+vec3(0,0,1)), h(i+vec3(1,0,1)), f.x), mix(h(i+vec3(0,1,1)), h(i+vec3(1,1,1)), f.x), f.y), f.z); }
        void main(){
          float z = sceneZ();
          float soft = clamp((z - vZ) / 1.2, 0.0, 1.0) * smoothstep(0.3, 2.5, vZ);
          float motes = 0.55 + 0.9 * n3(vW * 1.6 + vec3(0.0, -time * 0.12, time * 0.07)) * n3(vW * 0.5);
          float speck = step(0.93, n3(vW * 22.0 + vec3(time * 0.6, -time * 0.4, 0.0))) * 1.6;
          float a = strength * soft * (motes + speck) * (1.0 - vA) * smoothstep(0.0, 0.12, vA + 0.03);
          gl_FragColor = vec4(vec3(1.0, 0.9, 0.72) * a * 0.05, 1.0);
        }`,
    });
    shafts.userData.material = material;
    const dir = sunDir.clone().negate();
    for (const w of H.windows) {
      const normal = w.side === 'z+' ? [0, 0, 1] : w.side === 'x+' ? [1, 0, 0] : null;
      if (!normal || (w.u1 - w.u0) < 0.8 || H.levels[w.f] > 28) continue;
      // the window pushed along the sun until it meets the floor or the far side of the storey
      const floorY = H.levels[w.f] + 0.05;
      const corner = (u, y) => (w.side === 'z+' ? new THREE.Vector3(u, y, w.at.z) : new THREE.Vector3(w.at.x, y, u));
      const near4 = [corner(w.u0 + 0.05, w.y0), corner(w.u1 - 0.05, w.y0), corner(w.u1 - 0.05, w.y1), corner(w.u0 + 0.05, w.y1)];
      const far4 = near4.map((p) => p.clone().addScaledVector(dir, Math.min(9, (p.y - floorY) / -dir.y)));
      const pos = [], along = [];
      for (let k = 0; k < 4; k++) {
        const a = near4[k], b = near4[(k + 1) % 4], c = far4[(k + 1) % 4], d = far4[k];
        for (const [p, t] of [[a, 0], [b, 0], [c, 1], [a, 0], [c, 1], [d, 1]]) { pos.push(p.x, p.y, p.z); along.push(t); }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('along', new THREE.Float32BufferAttribute(along, 1));
      g.computeVertexNormals();
      const mesh = new THREE.Mesh(g, material);
      mesh.userData.floor = w.f;
      shafts.add(mesh);
    }
    overlay.add(shafts);
  }

  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(), dirv = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1);
  const order = [], byDepth = (a, b) => b.depth - a.depth;

  function burst(x, y, z, n, speed, color, sizeNow, spread = 1) {
    for (let i = 0; i < n; i++) {
      const a = rand(7), v = rand(speed, speed * 0.28);
      puff(x + rand(spread, -spread), Math.max(0.25, Math.min(y + rand(spread * 0.35, -spread * 0.45), y + 1.4)), z + rand(spread, -spread), Math.cos(a) * v, rand(speed * 0.12, -speed * 0.10), Math.sin(a) * v, rand(sizeNow, sizeNow * 0.55), rand(sizeNow * 0.62, sizeNow * 0.25), rand(0.44, 0.25), rand(5.0, 2.8), color, 1.5);
    }
  }
  /** where rubble comes to rest: a broad talus mound over and around the footprint, flat ground outside */
  const heap = (x, z) => {
    // only on the footprint: outside it there may be nothing under a lump, and it would hang in the air
    const d = homes ? Math.max(Math.abs(x - home(x).at) / (home(x).w + 0.6), Math.abs(z) / (halfD + 0.6)) : Math.max(Math.abs(x) / (halfW + 0.6), Math.abs(z) / (halfD + 0.6));
    if (d >= 1) return 0.02;
    const slope = (1 - d) * (1 - d * 0.45);
    return Math.max(0.02, slope * rand(2.3, 0.25));
  };
  function stones(x, y, z, n, speed, brick, scale = 1, dark = 1, baseVy = null) {
    const useBrick = brick || isBrickBuilding, redHere = ofBrick(x);
    for (let i = 0; i < n * amount; i++) {
      const a = rand(7), v = rand(speed, speed * 0.2), sizeNow = (Math.pow(rand(), 2.1) * 1.15 + 0.11) * scale;
      const k = homes ? (rand() < (redHere ? 0.72 : brick ? 0.2 : 0.06) ? 1 : rand() < 0.6 ? 0 : 2) : useBrick && rand() < (isBrickBuilding ? 0.72 : 0.65) ? 1 : rand() < (isBrickBuilding ? 0.72 : 0.5) ? 0 : 2;
      const sx = x + rand(1.4, -1.4), sz = z + rand(1.4, -1.4);
      const vx = Math.cos(a) * v, vz = Math.sin(a) * v;
      // mid-air tears/impacts inherit the body's downward speed and never launch rocks up above the falling building
      const vy = baseVy !== null ? Math.min(0, baseVy) - rand(speed * 0.35, 0) : rand(speed * 0.75, -speed * 0.2);
      rocks[k].take({ x: sx, y, z: sz, vx, vz, vy, floor: heap(sx + vx * 0.5, sz + vz * 0.5), sx: sizeNow * rand(1.75, 0.8), sy: sizeNow * rand(0.95, 0.4), sz: sizeNow * rand(1.3, 0.75) }, new THREE.Color().setScalar(rand(0.98, 0.68) * dark));
    }
  }
  function footRubble(x, y, z, strength) {
    const redHere = ofBrick(x), out = Math.hypot(rel(x), z / halfD) || 1, ox = rel(x) / out, oz = z / halfD / out;
    // bigger dusty concrete blocks & brick heaps spilled around the foot of the pile
    const n = Math.round((8 + (redHere ? 24 : 18) * strength) * amount);
    for (let i = 0; i < n; i++) {
      const spread = rand(4.8, 0.4), lat = rand(3.2, -3.2);
      const rx = x + ox * spread - oz * lat, rz = z + oz * spread + ox * lat;
      const sizeNow = rand(1.05, 0.22), k = rand() < (redHere ? 0.72 : homes ? 0.1 : 0.42) ? 1 : rand() < (redHere ? 0.7 : 0.5) ? 0 : 2;
      rocks[k].take({
        x: x + rand(1.5, -1.5), y: Math.max(0.4, y + rand(0.8)), z: z + rand(1.5, -1.5),
        vx: ox * rand(7.5, 2.0) + rand(2.5, -2.5), vy: rand(3.5, 0.4), vz: oz * rand(7.5, 2.0) + rand(2.5, -2.5),
        floor: heap(rx, rz), sx: sizeNow * rand(1.8, 0.9), sy: sizeNow * rand(0.75, 0.35), sz: sizeNow * rand(1.4, 0.7),
      }, new THREE.Color().setScalar(rand(0.98, 0.7)));
    }
    // bent rebar rods poking out around the foot
    const nb = Math.round((2 + 4 * strength) * amount);
    for (let i = 0; i < nb; i++) {
      const rx = x + ox * rand(4.5, 0.5) + rand(2.5, -2.5), rz = z + oz * rand(4.5, 0.5) + rand(2.5, -2.5);
      const sc = rand(1.6, 0.8);
      looseBars.take({
        x: x + rand(1.5, -1.5), y: Math.max(0.5, y), z: z + rand(1.5, -1.5),
        vx: ox * rand(6, 1.5) + rand(2, -2), vy: rand(3.5, 0.5), vz: oz * rand(6, 1.5) + rand(2, -2),
        floor: heap(rx, rz) + rand(0.35, 0.05), sx: sc, sy: sc, sz: sc,
      }, new THREE.Color().setScalar(rand(0.95, 0.65)));
    }
  }

  const blastSys = createBlast({ overlay, scene, camera, H, depth, sunDir, puffLights: { uBlastPos: blastPosU.value, uBlastCol: blastColU.value }, lump: lump(9), puff, glass, stones, noise: volume.noise, pale });

  /** one loose piece, dt seconds further; false when its time is over */
  function fly(o, dt, set) {
    if ((o.age += dt) > o.life) return o.live = false;
    if (o.rest) return true;
    const isPaper = set === paper, isGlass = set === glass;
    o.vy -= o.g * dt;
    if (isPaper) { o.vx *= 1 - dt; o.vz *= 1 - dt; o.vy = Math.max(o.vy, -1.1); o.x += Math.sin(o.age * 4 + o.rx) * dt * 0.6; }
    if (isGlass && isSky) { o.vx *= 1 - dt * 0.25; o.vz *= 1 - dt * 0.25; o.vy = Math.max(o.vy, -16); }
    o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt;
    o.rx += o.spin * dt; o.rz += o.spin * 0.6 * dt;
    const floor = Math.max(o.floor, o.q0 ? 0.08 : o.sy * 0.3);
    if (o.y < floor) {
      o.y = floor;
      if (Math.abs(o.vy) < 2 || isPaper || isGlass) {
        // a panel comes to rest on its broad side
        if (o.q0) { const thin = o.sx < o.sz ? (o.sx < o.sy ? 0 : 1) : o.sz < o.sy ? 2 : 1; o.q0.setFromEuler(e.set(thin === 2 ? -1.45 : 0, o.ry + o.x, thin === 0 ? 1.45 : 0)); o.ry = 0; o.rx = 0; o.rz = 0; } o.rest = true; o.rx = isPaper || isGlass ? -Math.PI / 2 : o.rx * 0.2; o.rz = isPaper || isGlass ? o.rz : 0; }
      o.vy = Math.min(3.2, Math.abs(o.vy) * 0.22); o.vx *= 0.5; o.vz *= 0.5; o.spin *= 0.4;
    }
    return true;
  }
  /** the same for a small puff */
  function drift(o, dt, wind) {
    if ((o.age += dt) >= o.life) return o.live = false;
    const k = Math.exp(-o.drag * dt);
    o.vx = o.vx * k - wind * 4.2 * dt; o.vz = o.vz * k + wind * 1.4 * dt; o.vy = o.vy * k - (o.y > 2.2 ? 0.42 : 0.14) * dt;
    o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt;
    const rest = Math.min(1.6, o.size * 0.24);
    if (o.y < rest) { o.y += (rest - o.y) * Math.min(1, dt * 1.6); o.vy = Math.max(0, o.vy); }
    o.size += o.grow * dt * Math.exp(-o.age * 0.95);
    o.rot += o.spin * dt * Math.exp(-o.age * 0.3);
    return true;
  }

  /** once per run, when it has been computed: the course of its dust (not inside a frame of the fall, if it can be) */
  function makePlan() {
    if (planned || !activeRun?.done) return;
    planned = true;
    const high = houseMap(scene, halfW, halfD, H.size.h > 100);
    plan = (H.houses ? planStreetDust : planDust)(activeRun, H, high); clearFrom = plan?.clearFrom; // no plan: it stands
    let trees = []; scene.traverse((o) => { if (o.userData.treeMeta) trees = o.userData.treeMeta.getTrees(api.goal); });
    blastSys.plan(activeRun, high, trees.map((t) => ({ x: t.x, z: t.z, h: t.h ?? 6 })));
  }

  const api = {
    far: false, // far: the film sees the cloud from half a kilometre away
    clear: null, // from this second on the thick dust thins, when a film says so; null: at the end of the run
    setQuality(k, glassShare = k) { amount = k; shards = glassShare; blastSys.setQuality(k); volume.setQuality(k); jetVolume.setQuality(k); },
    /** a thick test cloud round the foot of the house, for the measure behind the loading picture */
    cloud(on) {
      if (!on) { volume.hide(); jetVolume.hide(); return; }
      const R = Math.max(halfW, halfD), n = 90;
      for (let i = 0; i < n; i++) {
        const a = i * 2.4, d = R * (0.4 + 1.6 * ((i * 0.618) % 1));
        Object.assign(poured[i], { x: Math.cos(a) * d, y: 1 + (i % 5) * R * 0.22, z: Math.sin(a) * d + halfD, r: R * 0.45, a: 0.7, tone: 0.3 });
      }
      volume.build(poured, n);
    },
    setWater(on) { water = !!on; },
    resize(v) { size.value.copy(v); blastSys.resize(v); volume.resize(v); jetVolume.resize(v); },
    flash: () => blastSys.flash(),
    exposureKick: () => blastSys.exposureKick(),
    blastShare: blastSys.share,
    rings: blastSys.rings, shocks: () => blastSys.waves,
    /** how far the dust has come on the ground, for the ear */
    front: () => { const g = plan?.ground(runTime); return g ? { ...g, radius: g.radius * 1.7 } : { x: 0, z: 0, radius: 0, amount: 0 }; },
    puff, burst, stones, volumes: [volume, jetVolume],
    /** the windows of a body burst (uses live body pose when leaning/falling so tower glass waves shatter in place) */
    shatter(body, quiet, pos = null, quat = null, rest = null, share = 1) {
      const nShard = (quiet ? 2 : isSky ? 10 : isTower ? 7 : 18) * share;
      for (const w of H.windows) {
        if (w.b !== body) continue;
        const out = w.side === 'z+' ? [0, 1] : w.side === 'z-' ? [0, -1] : w.side === 'x+' ? [1, 0] : [-1, 0];
        const oDir = quat ? dirv.set(out[0], 0, out[1]).applyQuaternion(quat) : dirv.set(out[0], 0, out[1]);
        for (let i = 0; i < nShard * amount; i++) {
          const u = rand(w.u1, w.u0), wy = rand(w.y1, w.y0), v = rand(isSky ? 13.5 : isTower ? 9.5 : 7, isSky ? 2.8 : 1.5), k = rand(isSky ? 0.68 : isTower ? 0.44 : 0.34, isSky ? 0.22 : 0.08);
          let gx = out[0] ? w.at.x : u, gy = wy, gz = out[1] ? w.at.z : u;
          if (pos && quat && rest) {
            p.set(gx - rest[0], gy - rest[1], gz - rest[2]).applyQuaternion(quat);
            gx = pos[0] + p.x; gy = Math.max(0.2, pos[1] + p.y); gz = pos[2] + p.z;
          }
          glass.take({
            x: gx, y: gy, z: gz,
            vx: oDir.x * v + rand(isSky ? 2.8 : 1.4, isSky ? -2.8 : -1.4),
            vz: oDir.z * v + rand(isSky ? 2.8 : 1.4, isSky ? -2.8 : -1.4),
            vy: oDir.y * v + rand(isSky ? 3.2 : 2.5, -1.5),
            g: isSky ? rand(6.4, 3.8) : 9.8,
            spin: rand(isSky ? 14 : 9, isSky ? -14 : -9),
            sx: k, sy: k * rand(2.2, 0.55), sz: k,
          }, isSky ? '#92dce4' : '#ffffff');
        }
        if (isTower && !quiet && rand() < (isSky ? 0.28 : 0.45)) {
          let px = w.at.x, py = w.at.y, pz = w.at.z;
          if (pos && quat && rest) {
            p.set(px - rest[0], py - rest[1], pz - rest[2]).applyQuaternion(quat);
            px = pos[0] + p.x; py = Math.max(0.5, pos[1] + p.y); pz = pos[2] + p.z;
          }
          for (let i = 0; i < 3 * amount; i++) {
            paper.take({ x: px + rand(1, -1), y: py, z: pz + rand(1, -1), vx: oDir.x * rand(5, 1) + rand(2, -2), vy: rand(3.5, -0.5), vz: oDir.z * rand(5, 1) + rand(2, -2), g: 0.9, life: rand(7.5, 4.0) });
          }
        }
      }
    },
    /** shards burst out from a single neighbour pane at (x, y, z) along outward normal (nx, nz) */
    shatterPoint(x, y, z, nx, nz) {
      for (let i = 0; i < Math.max(6, Math.round(14 * amount)); i++) {
        const v = rand(6.5, 1.4), k = rand(0.28, 0.07);
        glass.take({
          x: x + rand(0.3, -0.3), y: y + rand(0.3, -0.3), z: z + rand(0.3, -0.3),
          vx: nx * v + rand(1.6, -1.6), vy: rand(2.2, -0.6), vz: nz * v + rand(1.6, -1.6),
          floor: 0.08, sx: k, sy: k * rand(1.8, 0.6), sz: k,
        });
      }
    },
    /** one piece that has cracked off a moving body */
    debris(piece, pos, quat, rest, v) {
      // nothing comes off in one big sheet: long and wide pieces break up on the way
      const n = piece.size.map((d) => Math.min(4, Math.max(1, Math.round(d / 0.9))));
      const thin = [...piece.size].sort((a, b) => a - b)[1] < 0.09;
      const hollow = Math.min(...piece.size) > 0.9;
      for (let i = 0; i < n[0]; i++) for (let j = 0; j < n[1]; j++) for (let k = 0; k < n[2]; k++) {
        // of the thin rods of the window frames only some are worth seeing
        if (thin && rand() < 0.65) continue;
        const size = piece.size.map((d, a) => (d / n[a]) * (n[a] > 1 || hollow ? rand(1.05, 0.55) : 1));
        // a plant room or a machine is a hollow box: it comes apart into ragged bent plates, not a tidy grid of cubes
        if (hollow) { if (rand() < 0.5) continue; size[(rand(3)) | 0] = rand(0.22, 0.08); }
        const off = [i, j, k].map((m, a) => ((m + 0.5) / n[a] - 0.5) * piece.size[a] + (hollow ? rand(0.35, -0.35) : 0));
        this.chunk(piece, pos, quat, rest, v, size, p.set(...off).applyQuaternion(piece.quat).toArray(), hollow);
      }
    },
    chunk(piece, pos, quat, rest, v, size, off, ragged = false) {
      const at = p.set(piece.c[0] + off[0] - rest[0], piece.c[1] + off[1] - rest[1], piece.c[2] + off[2] - rest[2]).applyQuaternion(quat);
      const x = pos[0] + at.x, y = pos[1] + at.y, z = pos[2] + at.z;
      const out = Math.hypot(rel(x), z / halfD) || 1, push = rand(2.6, 0.3);
      let kind = KIND[piece.m] ?? 'metal';
      if (isBrick(H)) { // of the Brick House only brick and timber fly, and nothing flat as paper
        if (Math.min(...size) < 0.1 && rand() < 0.85) return;
        if (kind !== 'brick' && kind !== 'wood') { if (rand() < 0.7) return; kind = rand() < 0.6 ? 'brick' : 'wood'; }
        size = size.map((d) => Math.max(d, 0.12));
      }
      const shrink = kind === 'brick' ? rand(0.76, 0.48) : 1;
      // keep the body's full downward velocity (never damped to 0.7 or kicked upward)
      const vy = Math.min(0.2, v[1]) - rand(0.9, 0);
      rubbleSets[kind].take({ x, y, z, vx: v[0] + (rel(x) / out) * push + rand(0.6, -0.6), vy, vz: v[2] + (z / halfD / out) * push + rand(0.6, -0.6),
        rx: ragged ? rand(0.8, -0.8) : 0, ry: ragged ? rand(0.8, -0.8) : 0, rz: ragged ? rand(0.8, -0.8) : 0, spin: rand(3.5, -3.5), q0: quat.clone().multiply(piece.quat), floor: heap(x, z), sx: size[0] * shrink, sy: size[1] * shrink, sz: size[2] * shrink }, new THREE.Color().setScalar(rand(0.95, 0.7)));
      if (kind === 'brick' && rand() < 0.35) {
        const rs = rand(0.42, 0.16);
        rocks[rand() < 0.5 ? 1 : 0].take({ x, y, z, vx: v[0] + (rel(x) / out) * push * 1.2 + rand(1, -1), vy: Math.min(0.2, v[1]) - rand(0.8, 0), vz: v[2] + (z / halfD / out) * push * 1.2 + rand(1, -1), floor: heap(x, z), sx: rs * 1.5, sy: rs * 0.75, sz: rs }, new THREE.Color().setScalar(rand(0.95, 0.7)));
      }
      if (y < 14 && rand() < 0.07) puff(x, y, z, rand(2, -2), rand(0.6, -0.8), rand(2, -2), rand(0.75, 0.35), rand(1.3, 0.6), 0.45, rand(2.6, 1.6), '#b8ada0');
    },
    /** a storey of the toppled core breaks where it hits */
    coreBreak(x, y, z) {
      stones(x, Math.max(0.6, y - 2), z, 26, 6.5, false, 1.1, 0.85);
      burst(x, Math.max(0.8, y - 2), z, Math.round(12 * amount), 7, '#9a958b', 1.6, 2.2);
    },
    /** brick wall smashes into loose brick chunks and earthy brown dust (low crush zone only so nothing puffs above a falling roof) */
    brickSmash(x, y, z, vy = 0) {
      stones(x, Math.max(0.4, y), z, 10, 4.8, true, 0.65, 0.95, y >= 5 ? vy : null);
      if (y < 14) {
        for (let i = 0; i < 6 * amount; i++) {
          puff(x + rand(1.1, -1.1), Math.max(0.35, y + rand(0.5, -0.5)), z + rand(1.1, -1.1), rand(3.5, -3.5), Math.min(0.2, vy * 0.4) - rand(0.6, 0), rand(3.5, -3.5), rand(1.0, 0.55), rand(1.4, 0.7), rand(0.52, 0.30), rand(2.6, 1.6), '#7e706c', 2.0);
        }
      }
    },
    /** one charge: staged flash, air-bend shock, glass/frames, fire-to-dark-smoke roll, bouncing sparks & smoke-trailed chunks */
    blast(evOrX, y, z) {
      calm = -1;
      if (water) spraying = 7;
      const ev = typeof evOrX === 'object' ? evOrX : { x: evOrX, y, z, strength: 1 };
      const b = blastSys.trigger(ev);
      if (!isSky) for (let i = 0; i < (isTower ? 10 : 5) * amount * b.budget; i++) {
        paper.take({ x: ev.x, y: ev.y + 0.5, z: ev.z, vx: rand(8, -8), vy: rand(6, 0), vz: rand(8, -8), g: 1.1, life: rand(6.0, 3.5) });
      }
      return b;
    },
    /** an event of the run */
    ownWreck: false, // true: the building makes its own stones, bars and glass in the fall (src/look/wreck, set in bodies.attach)
    event(ev, bodyVy = 0) {
      const { type, x, y, z, strength = 1 } = ev;
      if (type === 'blast') {
        return this.blast(ev);
      }
      if (type === 'impact') {
        const impCol = y < 4 ? hue(x, '#726c66', '#8d8981') : hue(x, '#7c7670', '#9a968e');
        // keep early-fall impact puffs compact & short-lived (on skyscrapers, skip high-altitude puffs so structure stays clear)
        if (!isSky || y < 12) {
          burst(x, Math.max(0.5, Math.min(y, 4.0)), z, Math.round((2 + (isSky ? 3 : 6) * strength) * amount), 3 + 5 * strength, impCol, 0.7 + 0.9 * strength, 1.4);
        }
        if (!api.ownWreck) stones(x, Math.max(0.3, y), z, 18 + 54 * strength, 2.5 + 6.5 * strength, ofBrick(x) || rand() < 0.45, 1, 1, y >= 6 ? bodyVy : null);
        if (!api.ownWreck && y < 6 && strength > 0.25) footRubble(x, Math.max(0.5, y), z, strength);
        if (strength > 0.45) calm = 0;
        if (strength > 0.45 && y < 6) {
          // small foot kick during the fall; the big cohesive rolling cloud is planned in planCloud(run) from the main landing energy
          const nRoll = plan ? (isSky ? 5 : isTower ? 10 : 8) : (isTower ? 36 : 28);
          const rollCol = hue(x, '#767069', '#8b877f');
          for (let i = 0; i < nRoll * amount; i++) {
            const a = Math.atan2(z / halfD, rel(x)) + rand(1.3, -1.3), v = rand(isTower ? 22 : 16, 6) * strength;
            puff(x + Math.cos(a) * 2.0, rand(1.0, 0.35), z + Math.sin(a) * 2.0, Math.cos(a) * v, rand(0.3, -0.05), Math.sin(a) * v, rand(1.6, 0.9), rand(1.6, 0.8), rand(0.38, 0.22), rand(2.2, 1.2), rollCol, 1.1);
          }
          if (isTower) {
            for (let i = 0; i < 32 * amount; i++) {
              paper.take({ x: x + rand(7, -7), y: Math.max(1.2, y + rand(3.5, 0)), z: z + rand(7, -7), vx: rand(10, -10), vy: rand(7, 1), vz: rand(16, 2), g: 0.9, life: rand(8.0, 4.5) });
            }
          }
        }
      } else if (type === 'crack' || type === 'fail' || type === 'tear') {
        if (y < (isSky ? 6 : 14)) burst(x, y, z, Math.round(5 * amount), 2, hue(x, '#7e7872', '#9c9890'), 0.42, 0.3);
        if (!api.ownWreck) stones(x, y, z, 6, 2, ofBrick(x), 1, 1, y >= 6 ? bodyVy : null);
        if (isTower && type === 'tear') {
          for (let i = 0; i < 12 * amount; i++) paper.take({ x: x + rand(4, -4), y: y + rand(2, -1), z: z + rand(4, -4), vx: rand(5, -5), vy: rand(4, 0), vz: rand(8, -2), g: 0.9, life: rand(7.0, 4.0) });
        }
      } else if (type === 'knock') { // one house hits the next: bricks and plaster fly out of the gap
        for (let i = 0; i < 4; i++) stones(x, y + rand(2, -4), z + rand(4, -4), 26, 6, i % 2 > 0, 0.8, 1, bodyVy);
        burst(x, y, 3, Math.round(16 * amount), 7, hue(x, '#7e7872', '#9c9890'), 1.1, 1.6);
      } else if (type === 'creak') {
        if (y < (isSky ? 6 : 14)) for (let i = 0; i < 5; i++) puff(x + rand(0.3, -0.3), y + 1.2, z + rand(0.3, -0.3), 0, -rand(1.2, 0.5), 0, 0.12, 0.22, 0.42, 2.0, hue(x, '#7f7973', '#a8a296'), 0.2);
      } else if (type === 'release') {
        if (!isSky) burst(x, Math.min(y, 5), z, Math.round(14 * amount), 6, hue(x, '#767069', '#96928a'), 1.1, 3.5);
        for (let i = 0; i < (isTower ? 110 : isTall ? 45 : 70) * amount; i++) paper.take({ x: x + rand(10, -10), y: y + rand(4, -2), z: z + rand(8, -8), vx: rand(4, -4), vy: rand(4, 0), vz: rand(6, -3), g: 0.9, life: rand(7.0, 3.8) });
      }
    },
    async compile(renderer) { await Promise.all([volume, jetVolume].map((v) => v.compile(renderer))); },
    /** force WebGL to compile shaders and upload all particle/flash/dust GPU buffers before the first blast */
    warm(renderOnce) {
      const m0 = new THREE.Matrix4().makeTranslation(0, -200, 0).scale(new THREE.Vector3(0.001, 0.001, 0.001));
      const c0 = new THREE.Color(1, 1, 1);
      for (const set of [...rocks, ...loose, glass, paper]) {
        set.mesh.setMatrixAt(0, m0);
        set.mesh.setColorAt(0, c0);
        set.mesh.count = 1;
        set.mesh.instanceMatrix.needsUpdate = true;
        set.mesh.instanceColor.needsUpdate = true;
      }
      iPos.setXYZ(0, 0, -200, 0);
      iData.setXYZW(0, 0.01, 0.0, 0, 0);
      iColor.setXYZ(0, 1, 1, 1);
      quad.instanceCount = 1;
      for (const a of [iPos, iData, iColor]) a.needsUpdate = true;
      blastSys.warm();
      Object.assign(poured[0], { x: 0, y: 2, z: 0, r: 2, a: 0.01, tone: 0 });
      volume.build(poured, 1);
      jetVolume.build(poured, 1);
      renderOnce();
      this.reset();
    },
    /** the run whose landing dust is shown; the plan is made at the first frame, when the town stands */
    setRun(run, blasts = null) {
      api.clear = null; runTime = 0;
      if (plan) kept = { run: activeRun, plan, clearFrom };
      activeRun = run;
      blastSys.setRun(run, blasts);
      planned = !!run && kept?.run === run; // "Watch again": the plan stands, to make it anew stops the picture
      plan = planned ? kept.plan : null;
      if (planned) plan.clearFrom = kept.clearFrom;
      makePlan();
    },
    /** sync deterministic cloud clock with run playback / rewind / time-jump */
    setRunTime(tSec, rewound = false) {
      runTime = tSec;
      if (rewound) {
        for (const o of dust) o.live = false;
        blastSys.reset();
      }
    },
    reset() {
      for (const o of dust) o.live = false;
      for (const set of [...rocks, ...loose, glass, paper]) { for (const o of set.items) o.live = false; set.mesh.count = 0; }
      blastSys.reset();
      runTime = 0;
      volume.hide();
      jetVolume.hide();
      spraying = 0;
      calm = -1;
    },
    /** light: only what flies goes on, nothing is prepared for a picture (view.catchUp) */
    update(dt, clock, { inside, cut, atEnd = false, light = false }) {
      if (activeRun && atEnd && dt > 0) runTime += dt;
      if (activeRun) blastSys.show(runTime);
      blastSys.update(dt);
      if (light) { for (const set of [...rocks, ...loose, glass, paper]) for (const o of set.items) if (o.live && !o.rest) fly(o, dt, set); for (const o of dust) if (o.live) drift(o, dt, 0); return; }
      // shafts show where one can see into the building
      const mat = shafts.userData.material;
      mat.uniforms.time.value = clock;
      mat.uniforms.strength.value = inside ? 1 : 0;
      shafts.visible = inside;
      for (const mesh of shafts.children) mesh.visible = cut === null || mesh.userData.floor <= cut;

      camera.getWorldDirection(dirv);
      order.length = 0;
      let n = 0;
      if (calm >= 0) calm += dt;
      const wind = calm > 1.8 ? 1 : 0, clear = calm > 1.8 ? Math.max(0, 1 - (calm - 1.8) / 2.2) : 1;
      // the planned dust at this moment (play, slow motion, going back and jumping all read the same plan)
      // it is poured first: the volume takes only so many, and the loose puffs of a landing must not push the cloud out
      makePlan();
      let jetCount = 0;
      if (plan) {
        if (api.clear !== null) plan.clearFrom = api.clear; plan.slow = api.far ? 4 : 1; // from far away it is to be seen how it goes
        const share = amount < 0.99 ? Math.max(0.42, amount) : 1, grow = Math.pow(1 / share, 0.3);
        let shown = 0, m = 0;
        for (const p of plan.list) {
          if (p.rank >= share || n >= poured.length) continue;
          const q = p.layer === 5 ? jets[m] : poured[n];
          if (!q || !dustAt(p, runTime, water, q, plan)) continue;
          q.r *= grow;
          if (p.layer === 5) { jetCount = ++m; continue; }
          n++;
          if (p.layer < 3 && runTime - p.t0 < p.count * (water ? 0.72 : 1) && shown < cloudItems.length) {
            const c = cloudItems[shown++];
            c.x = q.x; c.y = q.y; c.z = q.z; c.size = q.r; c.curAlpha = q.a; c.depth = 0;
            order.push(c);
          }
        }
      }
      // from far away: how high the cloud stands over the roofs, as much of it as has come down
      if (api.far && plan?.crash) {
        const age = runTime - plan.crash.t, k = plan.strength ** 1.6, up = 1 - Math.exp(-Math.max(0, age) / 1.5), open = Math.max(0, runTime - (api.clear ?? Infinity)), sink = Math.exp(-open / 14); // it sinks and opens over the place
        if (age > 0) for (let i = 0; i < 300 && n < poured.length; i++) {
          const a = i * 2.39996, u = (i * 0.754877666) % 1, v = (i * 0.569840291) % 1, d = Math.sqrt(u), q = poured[n++];
          const wide = (62 + 74 * k) * up * (0.86 + 0.14 * Math.sin(i * 1.7)), dome = Math.pow(1 - u, 0.62) * (0.72 + 0.28 * Math.sin(a * 3 + 1.3));
          q.x = plan.crash.x + Math.cos(a) * d * wide - age * 0.8; q.z = plan.crash.z + Math.sin(a) * d * wide; q.y = 5 + (0.15 + 0.85 * v) * dome * 98 * k * up * sink + Math.min(age, 6) * 0.7 * v * sink;
          q.r = (9 + 10 * ((i * 0.381966) % 1)) * (0.6 + 0.4 * up); q.a = 0.55 * (1 - 0.35 * v) * Math.exp(-open / (9 + 6 * d)); q.tone = 0.05;
        }
      }
      const thin = isBrickBuilding && api.ownWreck; // Brick House: dense and pale they hung on the red wall like cotton
      for (const o of dust) {
        if (!o.live) continue;
        if (!drift(o, dt, wind)) continue;
        const t = o.age / o.life;
        o.curAlpha = o.alpha * (water ? 0.85 : 1.1) * clear * Math.min(1, o.age / 0.08) * Math.pow(1 - t, 1.65);
        if (o.curAlpha <= 0.006) continue;
        // small things are sprites, everything else joins the one body of dust
        if (o.spray || o.size < 0.5) {
          o.depth = (o.x - camera.position.x) * dirv.x + (o.y - camera.position.y) * dirv.y + (o.z - camera.position.z) * dirv.z;
          if (o.depth > -o.size) order.push(o);
        } else {
          if (n >= poured.length) continue; // the volume is full: the plan of this fall has taken all of it
          const q = poured[n++];
          q.x = o.x; q.y = o.y; q.z = o.z; q.r = o.size * 1.25; q.a = o.curAlpha * (thin ? 0.4 : 1.1); q.tone = thin ? 0.6 : 0.3;
        }
      }

      // dust settles on the street, cars and roofs as far as the cloud has come (site.js, if it can)
      const settled = plan?.ground(runTime) ?? (grounded ? { x: 0, z: 0, radius: 0, amount: 0 } : null);
      if (settled) {
        const site = scene.children.find((o) => o.userData.setDust || o.setDust);
        (site?.userData.setDust ?? site?.setDust)?.call(site, settled.x, settled.z, settled.radius * (water ? 0.68 : 1), settled.amount * (water ? 0.6 : 1));
        grounded = settled.amount > 0;
      }
      volume.time(runTime);
      if (homes) volume.drift(plan?.drift?.(runTime) ?? 0);
      volume.build(poured, n);
      jetVolume.time(runTime);
      jetVolume.build(jets, plan ? jetCount : 0);

      order.sort(byDepth);
      if (order.length > MAX_DUST) order.length = MAX_DUST;
      order.forEach((o, i) => {
        iPos.setXYZ(i, o.x, o.y, o.z);
        iData.setXYZW(i, o.size, o.curAlpha, o.rot, o.tex);
        iColor.setXYZ(i, o.r, o.g, o.b);
      });
      quad.instanceCount = order.length;
      for (const a of [iPos, iData, iColor]) { a.clearUpdateRanges(); a.addUpdateRange(0, order.length * a.itemSize); a.needsUpdate = true; }

      const glintColor = new THREE.Color();
      for (const set of [...rocks, ...loose, glass, paper]) {
        let n = 0;
        const isPaper = set === paper, isGlass = set === glass;
        for (const o of set.items) {
          if (!o.live) continue;
          if (!fly(o, dt, set)) continue;
          q.setFromEuler(e.set(o.rx, o.ry, o.rz)); if (o.q0) q.multiply(o.q0); s.set(o.sx, o.sy, o.sz);
          set.mesh.setMatrixAt(n, m.compose(p.set(o.x, o.y, o.z), q, s));
          if (isGlass && !o.rest) {
            // sun-catching specular glints as tumbling glass rains down
            const gHit = Math.pow(Math.max(0, Math.sin(o.rx * 2.2 + o.ry * 1.7 + o.rz)), 10);
            glintColor.copy(o.color);
            if (gHit > 0.04) glintColor.setRGB(glintColor.r + gHit * 4.2, glintColor.g + gHit * 5.2, glintColor.b + gHit * 5.6);
            set.mesh.setColorAt(n, glintColor);
          } else if (isGlass && isSky) {
            // settled glass shards on paving/grass soften into silvery crushed glass instead of bright confetti
            glintColor.setRGB(0.62, 0.72, 0.76);
            set.mesh.setColorAt(n, glintColor);
          } else {
            set.mesh.setColorAt(n, o.color);
          }
          n++;
        }
        set.mesh.count = n;
        set.mesh.instanceMatrix.needsUpdate = true;
        set.mesh.instanceColor.needsUpdate = true;
      }

      // the water cannon works against the dust
      if (spraying > 0 && dt > 0) {
        spraying -= dt;
        // from the mouth of the cannon on the site (see site.js) towards the foot of the house
        const [wx, wz, dx, dz] = isSky ? [19.0, 21.8, -0.64, -0.77] : isTower ? [11.3, 21.8, -0.55, -0.84] : isBrickBuilding ? [15.9, 18.3, -0.74, -0.67] : [-18, 13.6, 0.87, -0.5];
        for (let i = 0; i < 4 * amount; i++) {
          const v = rand(17, 12);
          puff(wx, 2.15, wz, dx * v + rand(1.1, -1.1), rand(6.2, 4.2), dz * v + rand(1.1, -1.1), rand(0.3, 0.18), rand(1.2, 0.6), rand(0.6, 0.36), rand(2.4, 1.6), '#dfe8ee', 0.5, true);
        }
      }
    },
  };
  return api;
}
