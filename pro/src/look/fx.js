// Effects, for the eye only: dust that is lit by the sun and settles, sunlight shafts through the windows, rubble with
// broken faces, glass, sparks, paper, blast flash and pressure ring. Everything is pooled and instanced.
import * as THREE from 'three';
import { canvasTexture } from './materials.js';
import { seeded } from './geo.js';

const MAX_DUST = 2600, MAX_GLASS = 3200, MAX_ROCK = 1400, MAX_SPARK = 1800, MAX_PAPER = 720, MAX_FLASH = 48, LAMPS = 8;

/** four different soft puffs in one picture: rg = surface normal, a = density */
function puffAtlas() {
  const S = 256;
  return canvasTexture(S * 2, S * 2, (g) => {
    const r = seeded(31);
    const lattice = Array.from({ length: 64 * 64 }, () => r());
    const noise = (x, y) => {
      const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, at = (a, b) => lattice[((a & 63) + (b & 63) * 64)];
      const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
      return (at(ix, iy) * (1 - sx) + at(ix + 1, iy) * sx) * (1 - sy) + (at(ix, iy + 1) * (1 - sx) + at(ix + 1, iy + 1) * sx) * sy;
    };
    for (let k = 0; k < 4; k++) {
      const h = new Float32Array(S * S);
      for (let y = 0; y < S; y++) {
        for (let x = 0; x < S; x++) {
          const u = (x / S) * 2 - 1, v = (y / S) * 2 - 1;
          const n = noise(u * 3 + k * 9, v * 3) * 0.55 + noise(u * 7, v * 7 + k * 5) * 0.3 + noise(u * 15 + k, v * 15) * 0.15;
          const d = Math.hypot(u, v) + (0.5 - n) * 0.85;
          h[y * S + x] = Math.max(0, Math.min(1, (0.92 - d) / 0.55)) * (0.45 + n * 0.75);
        }
      }
      const img = g.createImageData(S, S);
      for (let y = 0; y < S; y++) {
        for (let x = 0; x < S; x++) {
          const i = y * S + x, at = (a, b) => h[Math.max(0, Math.min(S - 1, b)) * S + Math.max(0, Math.min(S - 1, a))];
          const u = (x / S) * 2 - 1, v = (y / S) * 2 - 1;
          const nx = (at(x - 5, y) - at(x + 5, y)) * 1.6 + u * 0.55, ny = (at(x, y + 5) - at(x, y - 5)) * 1.6 - v * 0.55;
          const o = i * 4;
          img.data[o] = 128 + Math.max(-1, Math.min(1, nx)) * 127;
          img.data[o + 1] = 128 + Math.max(-1, Math.min(1, ny)) * 127;
          img.data[o + 2] = 255;
          img.data[o + 3] = Math.min(1, h[i]) * 255;
        }
      }
      g.putImageData(img, (k % 2) * S, Math.floor(k / 2) * S);
    }
  }, { srgb: false, repeat: false });
}

export function createFx({ overlay, scene, camera, H, depth, sunDir, materials: M }) {
  const halfW = H.size.w / 2, halfD = H.size.d / 2;
  const isBrickBuilding = H.bodies.filter((b) => b.kind === 'wall' && b.material === 'brick').length >= 12;
  const isTower = H.size.h >= 50;
  const isTall = H.size.h >= 28;
  const rnd = seeded(5), rand = (a = 1, b = 0) => rnd(a, b);
  const dustSun = new THREE.Vector3(0.78, 0.6, 0.18).normalize();
  const size = { value: new THREE.Vector2(1, 1) }, sunView = { value: new THREE.Vector3() }, depthU = { value: depth };
  const near = { value: camera.near }, far = { value: camera.far };
  const LINEAR = /* glsl */`
    uniform sampler2D tDepth; uniform vec2 res; uniform float near, far;
    float sceneZ(){ float z = texture2D(tDepth, gl_FragCoord.xy / res).x * 2.0 - 1.0; return 2.0 * near * far / (far + near - z * (far - near)); }`;

  // ---------------- dust
  const quad = new THREE.InstancedBufferGeometry();
  quad.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  quad.setIndex([0, 1, 2, 0, 2, 3]);
  const attr = (name, n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MAX_DUST * n), n); a.setUsage(THREE.DynamicDrawUsage); quad.setAttribute(name, a); return a; };
  const iPos = attr('iPos', 3), iData = attr('iData', 4), iColor = attr('iColor', 3);
  quad.instanceCount = 0;
  const dustMesh = new THREE.Mesh(quad, new THREE.ShaderMaterial({
    uniforms: { map: { value: puffAtlas() }, sunView, tDepth: depthU, res: size, near, far },
    transparent: true, depthTest: false, depthWrite: false,
    vertexShader: /* glsl */`
      attribute vec3 iPos, iColor; attribute vec4 iData; // size, alpha, rotation, which puff
      varying vec2 vUv, vP; varying float vAlpha, vY, vZ, vSize; varying vec3 vColor; varying mat2 vRot;
      void main() {
        float c = cos(iData.z), s = sin(iData.z);
        vRot = mat2(c, s, -s, c);
        vec2 p = vRot * position.xy;
        vec4 mv = viewMatrix * vec4(iPos, 1.0);
        mv.xy += p * iData.x;
        vZ = -mv.z; vSize = iData.x;
        gl_Position = projectionMatrix * mv;
        vUv = (position.xy * 0.5 + 0.5) * 0.5 + vec2(mod(iData.w, 2.0), floor(iData.w / 2.0)) * 0.5;
        vP = p;
        vY = iPos.y + (transpose(mat3(viewMatrix)) * vec3(p * iData.x, 0.0)).y;
        vAlpha = iData.y; vColor = iColor;
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D map; uniform vec3 sunView;
      varying vec2 vUv, vP; varying float vAlpha, vY, vZ, vSize; varying vec3 vColor; varying mat2 vRot;
      ${LINEAR}
      void main() {
        vec4 t = texture2D(map, vUv);
        // soft where it meets walls and ground, fades near the lens, and stays thinner higher up so the fall stays readable
        float soft = clamp((sceneZ() - vZ) / (vSize * 0.52) + 0.25, 0.0, 1.0) * smoothstep(1.6, 7.5, vZ);
        float heightThin = mix(1.0, 0.25, smoothstep(2.2, 10.5, vY));
        float a = min(0.76, t.a * vAlpha * soft * smoothstep(-0.1, 0.45, vY) * heightThin);
        if (a < 0.005) discard;
        vec2 n = vRot * (t.rg * 2.0 - 1.0);
        vec3 normal = vec3(n, sqrt(max(0.0, 1.0 - dot(n, n))));
        // wrapped sculptural light: sunward edges catch warm daylight, undersides stay deep warm-grey (never a flat white wall)
        float lit = clamp(dot(normal, sunView) * 0.85 + 0.28, 0.0, 1.0);
        float low = smoothstep(0.0, 8.0, vY);
        vec3 shade = vec3(0.28, 0.26, 0.24) * (0.8 + 0.35 * low);
        vec3 light = vec3(1.16, 1.11, 1.03);
        vec3 col = vColor * mix(shade, light, lit * lit * (0.65 + 0.35 * low));
        col += vec3(0.95, 0.86, 0.7) * pow(max(0.0, -sunView.z), 3.0) * (1.0 - t.a) * 0.32;
        gl_FragColor = vec4(col, a);
      }`,
  }));
  dustMesh.frustumCulled = false;
  dustMesh.renderOrder = 6;
  overlay.add(dustMesh);
  const dust = Array.from({ length: MAX_DUST }, () => ({ live: false }));
  let dn = 0, amount = 1, water = false;
  const tint = new THREE.Color();
  function puff(x, y, z, vx, vy, vz, sizeNow, grow, alpha, life, color = '#c4c1ba', drag = 1.6) {
    const o = dust[(dn = (dn + 1) % Math.max(200, Math.round(MAX_DUST * amount)))];
    tint.set(color);
    const k = 0.85 + rand(0.3);
    Object.assign(o, { live: true, age: 0, x, y, z, vx, vy, vz, size: sizeNow, grow, alpha, life, drag, rot: rand(7), spin: rand(0.3, -0.3), r: tint.r * k, g: tint.g * k, b: tint.b * k, tex: (rand(4)) | 0 });
  }

  // ---------------- rubble with broken faces, glass, sparks, paper
  function pool(geo, mat, n, shadow) {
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
        const it = items[(next = (next + 1) % Math.max(20, Math.round(n * amount)))];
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
    pool(lump(1), isBrickBuilding ? M.brickRubble : M.broken, 2000, true),
    pool(lump(2), isBrickBuilding ? M.brickHeap : M.pileBrick, 1600, true),
    pool(lump(3), M.broken, 1000, true),
  ];
  const bentBarGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(-0.6, 0, 0), new THREE.Vector3(-0.1, 0.08, 0.05), new THREE.Vector3(0.35, -0.04, -0.06), new THREE.Vector3(0.75, 0.18, 0.08)]), 5, 0.024, 4);
  bentBarGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(bentBarGeo.attributes.position.count * 3).fill(1), 3));
  const looseBars = pool(bentBarGeo, M.rust, 240, true);
  const glass = pool(new THREE.CircleGeometry(0.42, 3), new THREE.MeshStandardMaterial({ color: '#a5b5b8', roughness: 0.14, metalness: 0.45, side: THREE.DoubleSide, envMapIntensity: 0.9 }), MAX_GLASS, false);
  const paper = pool(new THREE.PlaneGeometry(0.21, 0.3), new THREE.MeshStandardMaterial({ color: '#efe9da', roughness: 0.9, side: THREE.DoubleSide }), MAX_PAPER, false);
  // what cracks off the building keeps its own size and stuff, dusted by the collapse
  const tex = (name, rx, ry, color, more) => {
    const set = M.textures[name], maps = {};
    for (const [k, t] of Object.entries(set)) { maps[k] = t.clone(); maps[k].repeat.set(rx, ry); }
    return new THREE.MeshStandardMaterial({ ...maps, color, roughness: 0.95, envMapIntensity: 0.4, ...more });
  };
  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const rubbleSets = {
    brick: pool(unitBox, tex('brick', 1, 0.5, isBrickBuilding ? '#cf8568' : '#b8a89d'), isBrickBuilding ? 2600 : 1400, true),
    plaster: pool(unitBox, tex('plaster', 0.5, 0.3, '#bfb9ae'), 700, true),
    concrete: pool(unitBox, tex('concrete', 0.4, 0.4, '#b0aba0'), 500, true),
    wood: pool(unitBox, tex('wood', 1, 1, '#9c9284'), 400, true),
    metal: pool(unitBox, new THREE.MeshStandardMaterial({ color: '#8d918f', roughness: 0.72, metalness: 0.2, envMapIntensity: 0.45 }), 900, true),
  };
  const KIND = { brick: 'brick', partition: 'plaster', enamel: 'plaster', render: 'plaster', panel: 'concrete', frame: 'concrete', column: 'concrete', wood: 'wood', floor: 'wood', roof: 'concrete', ceiling: 'concrete', cloth: 'wood' };
  const loose = [...Object.values(rubbleSets), looseBars];
  const sparks = pool(new THREE.BoxGeometry(0.036, 0.036, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(18, 9.5, 2.8) }), MAX_SPARK, false);

  // hard bright flash core, turbulent orange fireball, and pressure ring (readable order, striking without blinding full-screen white)
  const glow = canvasTexture(128, 128, (g) => {
    const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, 'rgba(255,255,245,1)'); r.addColorStop(0.24, 'rgba(255,220,130,0.95)'); r.addColorStop(0.55, 'rgba(255,130,30,0.34)'); r.addColorStop(1, 'rgba(255,90,10,0)');
    g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  }, { repeat: false });
  const fireTex = canvasTexture(128, 128, (g) => {
    const rr = seeded(77), S = 128;
    const img = g.createImageData(S, S);
    const lat = Array.from({ length: 32 * 32 }, () => rr());
    const n2 = (x, y) => {
      const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
      const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
      const at = (a, b) => lat[(a & 31) + (b & 31) * 32];
      return (at(ix, iy) * (1 - sx) + at(ix + 1, iy) * sx) * (1 - sy) + (at(ix, iy + 1) * (1 - sx) + at(ix + 1, iy + 1) * sx) * sy;
    };
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const u = (x / S) * 2 - 1, v = (y / S) * 2 - 1;
        const turb = n2(u * 2.8 + 4, v * 2.8 + 4) * 0.55 + n2(u * 6.5 + 9, v * 6.5 + 2) * 0.3 + n2(u * 13, v * 13) * 0.15;
        const d = Math.hypot(u, v) + (0.48 - turb) * 0.58;
        const a = Math.max(0, Math.min(1, (0.94 - d) / 0.42));
        const heat = Math.max(0, Math.min(1, (0.78 - d) / 0.55 + (turb - 0.45) * 0.35));
        const o = (y * S + x) * 4;
        // white-yellow hot center -> vivid orange -> dark smoky red-orange rim
        img.data[o] = Math.round(Math.min(255, 160 + heat * 120));
        img.data[o + 1] = Math.round(Math.min(255, 42 + heat * heat * 205));
        img.data[o + 2] = Math.round(Math.min(255, 8 + Math.pow(heat, 3.2) * 190));
        img.data[o + 3] = Math.round(Math.pow(a, 0.85) * 255);
      }
    }
    g.putImageData(img, 0, 0);
  }, { repeat: false });
  const ringGeo = new THREE.RingGeometry(0.92, 1, 64);
  const flashes = Array.from({ length: MAX_FLASH }, () => {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, color: new THREE.Color(8.2, 5.1, 2.0) }));
    const fire = new THREE.Sprite(new THREE.SpriteMaterial({ map: fireTex, depthWrite: false, transparent: true, color: new THREE.Color(3.2, 1.45, 0.35) }));
    const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: '#f7ebd6', transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    const vRing = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: '#ffe4b5', transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2;
    sprite.visible = fire.visible = ring.visible = vRing.visible = false;
    sprite.renderOrder = 8;
    fire.renderOrder = 7;
    ring.renderOrder = 7;
    vRing.renderOrder = 7;
    scene.add(sprite, fire, ring, vRing);
    return { sprite, fire, ring, vRing, age: 9, scale: 1, spin: 0 };
  });
  // every charge really lights the walls round it. A fixed number of lamps, so that no shader is made again
  const lamps = Array.from({ length: LAMPS }, () => new THREE.PointLight('#ffbd72', 0, 44, 1.5));
  scene.add(...lamps);
  let calm = -1;
  let ln = 0, fn = 0, flashAll = 0, lastFullFlash = -9, simTime = 0, spraying = 0;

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
      if (!normal || (w.u1 - w.u0) < 0.8) continue;
      // the window pushed along the sun until it meets the floor or the far side of the storey
      const floorY = w.f * H.storey + 0.05;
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
  const middle = new THREE.Vector3();
  const order = [], byDepth = (a, b) => b.depth - a.depth;

  function burst(x, y, z, n, speed, color, sizeNow, spread = 1) {
    for (let i = 0; i < n; i++) {
      const a = rand(7), v = rand(speed, speed * 0.28);
      puff(x + rand(spread, -spread), Math.max(0.25, Math.min(y + rand(spread * 0.35, -spread * 0.45), y + 1.4)), z + rand(spread, -spread), Math.cos(a) * v, rand(speed * 0.12, -speed * 0.10), Math.sin(a) * v, rand(sizeNow, sizeNow * 0.55), rand(sizeNow * 0.62, sizeNow * 0.25), rand(0.44, 0.25), rand(5.0, 2.8), color, 1.5);
    }
  }
  /** where rubble comes to rest: a broad talus mound over and around the footprint, flat ground outside */
  const heap = (x, z) => {
    const d = Math.max(Math.abs(x) / (halfW + 5.8), Math.abs(z) / (halfD + 5.8));
    if (d >= 1) return 0.02;
    const slope = (1 - d) * (1 - d * 0.45);
    return Math.max(0.02, slope * rand(2.3, 0.25));
  };
  function stones(x, y, z, n, speed, brick, scale = 1, dark = 1, baseVy = null) {
    const useBrick = brick || isBrickBuilding;
    for (let i = 0; i < n * amount; i++) {
      const a = rand(7), v = rand(speed, speed * 0.2), sizeNow = (Math.pow(rand(), 2.1) * 1.15 + 0.11) * scale;
      const k = useBrick && rand() < (isBrickBuilding ? 0.72 : 0.65) ? 1 : rand() < (isBrickBuilding ? 0.72 : 0.5) ? 0 : 2;
      const sx = x + rand(1.4, -1.4), sz = z + rand(1.4, -1.4);
      const vx = Math.cos(a) * v, vz = Math.sin(a) * v;
      // mid-air tears/impacts inherit the body's downward speed and never launch rocks up above the falling building
      const vy = baseVy !== null ? Math.min(0, baseVy) - rand(speed * 0.35, 0) : rand(speed * 0.75, -speed * 0.2);
      rocks[k].take({ x: sx, y, z: sz, vx, vz, vy, floor: heap(sx + vx * 0.5, sz + vz * 0.5), sx: sizeNow * rand(1.75, 0.8), sy: sizeNow * rand(0.95, 0.4), sz: sizeNow * rand(1.3, 0.75) }, new THREE.Color().setScalar(rand(0.98, 0.68) * dark));
    }
  }
  function footRubble(x, y, z, strength) {
    const out = Math.hypot(x / halfW, z / halfD) || 1, ox = x / halfW / out, oz = z / halfD / out;
    // bigger dusty concrete blocks & brick heaps spilled around the foot of the pile
    const n = Math.round((8 + (isBrickBuilding ? 24 : 18) * strength) * amount);
    for (let i = 0; i < n; i++) {
      const spread = rand(4.8, 0.4), lat = rand(3.2, -3.2);
      const rx = x + ox * spread - oz * lat, rz = z + oz * spread + ox * lat;
      const sizeNow = rand(1.05, 0.22), k = rand() < (isBrickBuilding ? 0.72 : 0.42) ? 1 : rand() < (isBrickBuilding ? 0.7 : 0.5) ? 0 : 2;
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

  const api = {
    setQuality(k) { amount = k; },
    setWater(on) { water = !!on; },
    resize(v) { size.value.copy(v); },
    flash: () => flashAll,
    puff, burst, stones,
    /** the windows of a body burst (uses live body pose when leaning/falling so tower glass waves shatter in place) */
    shatter(body, quiet, pos = null, quat = null, rest = null) {
      const nShard = quiet ? 2 : isTower ? 7 : 18;
      for (const w of H.windows) {
        if (w.b !== body) continue;
        const out = w.side === 'z+' ? [0, 1] : w.side === 'z-' ? [0, -1] : w.side === 'x+' ? [1, 0] : [-1, 0];
        const oDir = quat ? dirv.set(out[0], 0, out[1]).applyQuaternion(quat) : dirv.set(out[0], 0, out[1]);
        for (let i = 0; i < nShard * amount; i++) {
          const u = rand(w.u1, w.u0), wy = rand(w.y1, w.y0), v = rand(isTower ? 9.5 : 7, 1.5), k = rand(isTower ? 0.44 : 0.34, 0.08);
          let gx = out[0] ? w.at.x : u, gy = wy, gz = out[1] ? w.at.z : u;
          if (pos && quat && rest) {
            p.set(gx - rest[0], gy - rest[1], gz - rest[2]).applyQuaternion(quat);
            gx = pos[0] + p.x; gy = Math.max(0.2, pos[1] + p.y); gz = pos[2] + p.z;
          }
          glass.take({ x: gx, y: gy, z: gz, vx: oDir.x * v + rand(1.4, -1.4), vz: oDir.z * v + rand(1.4, -1.4), vy: oDir.y * v + rand(2.5, -1.2), sx: k, sy: k * rand(2.2, 0.55), sz: k });
        }
        if (isTower && !quiet && rand() < 0.45) {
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
      const out = Math.hypot(x / halfW, z / halfD) || 1, push = rand(2.6, 0.3);
      const kind = KIND[piece.m] ?? 'metal';
      const shrink = kind === 'brick' ? rand(0.76, 0.48) : 1;
      // keep the body's full downward velocity (never damped to 0.7 or kicked upward)
      const vy = Math.min(0.2, v[1]) - rand(0.9, 0);
      rubbleSets[kind].take({ x, y, z, vx: v[0] + (x / halfW / out) * push + rand(0.6, -0.6), vy, vz: v[2] + (z / halfD / out) * push + rand(0.6, -0.6),
        rx: ragged ? rand(0.8, -0.8) : 0, ry: ragged ? rand(0.8, -0.8) : 0, rz: ragged ? rand(0.8, -0.8) : 0, spin: rand(3.5, -3.5), q0: quat.clone().multiply(piece.quat), floor: heap(x, z), sx: size[0] * shrink, sy: size[1] * shrink, sz: size[2] * shrink }, new THREE.Color().setScalar(rand(0.95, 0.7)));
      if (kind === 'brick' && rand() < 0.35) {
        const rs = rand(0.42, 0.16);
        rocks[rand() < 0.5 ? 1 : 0].take({ x, y, z, vx: v[0] + (x / halfW / out) * push * 1.2 + rand(1, -1), vy: Math.min(0.2, v[1]) - rand(0.8, 0), vz: v[2] + (z / halfD / out) * push * 1.2 + rand(1, -1), floor: heap(x, z), sx: rs * 1.5, sy: rs * 0.75, sz: rs }, new THREE.Color().setScalar(rand(0.95, 0.7)));
      }
      if (rand() < 0.07) puff(x, y, z, rand(2, -2), rand(1, -0.5), rand(2, -2), rand(0.8, 0.4), rand(1.6, 0.8), 0.55, rand(5, 3), '#b8ada0');
    },
    /** brick wall smashes into loose brick chunks and warm terracotta dust */
    brickSmash(x, y, z, vy = 0) {
      stones(x, Math.max(0.4, y), z, 10, 4.8, true, 0.65, 0.95, y >= 5 ? vy : null);
      for (let i = 0; i < 6 * amount; i++) {
        puff(x + rand(1.1, -1.1), Math.max(0.35, y + rand(0.7, -0.5)), z + rand(1.1, -1.1), rand(3.5, -3.5), rand(1.4, -0.6), rand(3.5, -3.5), rand(1.1, 0.6), rand(1.8, 0.9), rand(0.55, 0.32), rand(6, 3.5), '#c7a492', 1.8);
      }
    },
    /** one charge: hard bright flash, short orange fire ball, sparks, pressure ring in the dust, wall light, then a ~0.4 s puff */
    blast(x, y, z) {
      calm = -1;
      if (water) spraying = 7;
      const out = Math.hypot(x / halfW, z / halfD) || 1, ox = x / halfW / out, oz = z / halfD / out;
      // a tall house is seen from far away: the fire grows with the distance, so that it stays as big in the picture
      const far = isTower ? Math.max(1, Math.min(2.3, Math.hypot(camera.position.x - x, camera.position.y - y, camera.position.z - z) / 52)) : 1;
      const blastScale = isTower ? 1.48 * far : isBrickBuilding ? 1.18 : 1.06;
      const spawnVisual = (bx, by, bz, nx, nz, sc) => {
        const f = flashes[(fn = (fn + 1) % MAX_FLASH)];
        f.age = 0;
        f.scale = sc;
        f.spin = rand(6.28);
        f.sprite.position.set(bx, by + 0.12, bz);
        const ahead = isTower ? 2.2 : 0.25; // the bigger ball stands before the wall, not half in it
        f.fire.position.set(bx + nx * ahead, by + (isTower ? 1.1 : 0.15), bz + nz * ahead);
        f.fire.material.rotation = f.spin;
        f.ring.position.set(bx, Math.max(0.25, by - 0.5), bz);
        f.vRing.position.set(bx + nx * 0.45, by + 0.1, bz + nz * 0.45);
        f.vRing.rotation.set(0, Math.atan2(nx, nz), 0);
        const lamp = lamps[(ln = (ln + 1) % LAMPS)];
        // further out and stronger at a tower, so that the light climbs the facade over several floors
        const reach = isTower ? 2.4 : 0.9;
        lamp.position.set(bx + nx * reach, by + (isTower ? 1.6 : 0.3), bz + nz * reach);
        lamp.distance = isTower ? 30 : 44;
        lamp.intensity = 520 * (isTower ? 1.1 : sc);
        // tight ~0.45 s smoke puff right at the charge point so rings & rows read cleanly
        const puffCol = isBrickBuilding ? '#e2c5b4' : '#e0dbd2';
        for (let i = 0; i < Math.max(4, Math.round(7 * amount)); i++) {
          const pv = rand(8.5, 2.5) * sc;
          puff(bx + rand(0.35, -0.35), Math.max(0.35, by + rand(0.45, -0.35)), bz + rand(0.35, -0.35), nx * pv + rand(2.2, -2.2), rand(2.2, -0.4), nz * pv + rand(2.2, -2.2), rand(0.85, 0.45) * sc, rand(1.9, 1.0) * sc, rand(0.76, 0.56), rand(0.78, 0.48), puffCol, 3.8);
        }
      };

      spawnVisual(x + ox * 0.85, y, z + oz * 0.85, ox, oz, blastScale);
      // photosensitive-safe subtle full-frame warmth: strictly <= 2.5 pulses per second, never blinding white
      if (simTime - lastFullFlash >= 0.4) {
        flashAll = Math.min(0.014, flashAll + 0.011);
        lastFullFlash = simTime;
      }

      // interior charges (core walls, inner columns, inner brick walls) visibly vent out the nearest facade bay so rings vs rows read from the street
      const distX = halfW - Math.abs(x), distZ = halfD - Math.abs(z);
      const inside = distX > 0.45 && distZ > 0.45;
      if (inside) {
        const useZ = isBrickBuilding || distZ <= distX * 1.15;
        const vDirZ = z >= -0.3 ? 1 : -1;
        const vDirX = x >= -0.3 ? 1 : -1;
        const vx = useZ ? x : vDirX * (halfW + 0.55);
        const vz = useZ ? vDirZ * (halfD + 0.55) : z;
        const nx = useZ ? 0 : vDirX, nz = useZ ? vDirZ : 0;
        spawnVisual(vx, y + 0.15, vz, nx, nz, blastScale * 0.94);
        for (let i = 0; i < 12 * amount; i++) {
          const v = rand(18, 6);
          puff(vx + rand(0.7, -0.7), Math.max(0.4, y + rand(0.5, -0.4)), vz + rand(0.7, -0.7), nx * v + rand(2.8, -2.8), rand(1.8, -0.6), nz * v + rand(2.8, -2.8), rand(0.95, 0.5), rand(1.6, 0.8), rand(0.55, 0.34), rand(2.4, 1.2), isBrickBuilding ? '#d4b8a6' : '#d2cec6', 2.4);
        }
        for (let i = 0; i < 32 * amount; i++) {
          const a = rand(1.1, -1.1), v = rand(26, 9);
          sparks.take({ x: vx + rand(0.5, -0.5), y: y + rand(0.4, -0.3), z: vz + rand(0.5, -0.5), vx: (useZ ? Math.sin(a) * 0.55 : nx * Math.cos(a)) * v, vy: rand(6.0, -2), vz: (useZ ? nz * Math.cos(a) : Math.sin(a) * 0.55) * v, life: rand(0.52, 0.16) });
        }
        stones(vx, y, vz, 18, 10, isBrickBuilding, 0.42, 0.88);
      }

      // the shock wave throws existing dust aside (pressure ring in the dust)
      for (const o of dust) {
        if (!o.live) continue;
        const dx = o.x - x, dz = o.z - z, d = Math.hypot(dx, dz);
        if (d < 14 && d > 0.1) { o.vx += (dx / d) * (14 - d) * 1.1; o.vz += (dz / d) * (14 - d) * 1.1; }
      }
      // crisp outward pressure ring of dust around the blast
      const bCol = isBrickBuilding ? '#d8bfb0' : '#d8d5ce';
      for (let i = 0; i < 20 * amount; i++) {
        const a = (i / 20) * Math.PI * 2 + rand(0.18), v = rand(22, 14) * (isTower ? 1.7 : 1);
        puff(x + Math.cos(a) * 1.1, Math.max(0.3, y - 0.6), z + Math.sin(a) * 1.1, Math.cos(a) * v, rand(0.3, -0.1), Math.sin(a) * v, rand(0.7, 0.4) * blastScale, rand(1.3, 0.7), rand(0.5, 0.3), rand(2.2, 1.2), bCol, 3.4);
      }
      // short-lived directional ejection plume (clears fast so later fall stays crisp)
      for (let i = 0; i < 14 * amount; i++) {
        const v = rand(16, 4);
        puff(x + ox * 0.5 + rand(0.4, -0.4), Math.max(0.3, y + rand(0.6, -0.5)), z + oz * 0.5 + rand(0.4, -0.4), ox * v + rand(3, -3), rand(2.2, -1.0), oz * v + rand(3, -3), rand(0.85, 0.45) * blastScale, rand(1.6, 0.8), rand(0.55, 0.36), rand(3.4, 1.8), isBrickBuilding ? '#cfb4a4' : '#cfccc5', 2.2);
      }
      stones(x + ox * 0.6, y, z + oz * 0.6, 40, 13, isBrickBuilding, 0.42, isBrickBuilding ? 0.9 : 0.7);
      for (let i = 0; i < 48 * amount; i++) {
        const a = rand(7), u = rand(0.95, -0.35), v = rand(28, 8) * (isTower ? 1.7 : 1), k = Math.sqrt(1 - u * u);
        sparks.take({ x: x + ox * 0.6, y, z: z + oz * 0.6, vx: Math.cos(a) * k * v + ox * 9, vy: u * v, vz: Math.sin(a) * k * v + oz * 9, life: rand(0.62, 0.16) });
      }
      for (let i = 0; i < (isTower ? 14 : 6) * amount; i++) paper.take({ x, y: y + 0.5, z, vx: rand(8, -8), vy: rand(6, 0), vz: rand(8, -8), g: 1.1, life: rand(6.0, 3.5) });
    },
    /** an event of the run */
    event({ type, x, y, z, strength = 1 }, bodyVy = 0) {
      if (type === 'blast') {
        this.blast(x, y, z);
        return;
      }
      if (type === 'impact') {
        const impCol = isBrickBuilding ? (y < 4 ? '#bfa08e' : '#cbb0a0') : (y < 4 ? '#b7b4ae' : '#c3c0ba');
        burst(x, Math.max(0.5, Math.min(y, 4.5)), z, Math.round((4 + 14 * strength) * amount), 4 + 8 * strength, impCol, 0.85 + 1.35 * strength, 1.8);
        stones(x, Math.max(0.3, y), z, 18 + 54 * strength, 2.5 + 6.5 * strength, isBrickBuilding || rand() < 0.45, 1, 1, y >= 6 ? bodyVy : null);
        if (y < 6 && strength > 0.25) footRubble(x, Math.max(0.5, y), z, strength);
        if (strength > 0.45) calm = 0;
        if (strength > 0.45 && y < 6) {
          // low ground-hugging dust cloud rolling outwards away from the pile (never an opaque white wall over the rubble)
          const nRoll = isTower ? 54 : isTall ? 48 : 42;
          const rollDrag = isTower ? 0.32 : isTall ? 0.40 : 0.46;
          const rollCol = isBrickBuilding ? '#c2a696' : '#b2afa9';
          for (let i = 0; i < nRoll * amount; i++) {
            const a = Math.atan2(z / halfD, x / halfW) + rand(1.4, -1.4), v = rand(isTower ? 44 : isTall ? 38 : 32, 11) * strength;
            puff(x + Math.cos(a) * 2.4, rand(1.2, 0.3), z + Math.sin(a) * 2.4, Math.cos(a) * v, rand(0.28, -0.06), Math.sin(a) * v, rand(2.3, 1.25), rand(2.5, 1.2), rand(0.46, 0.26), rand(6.4, 3.8), rollCol, rollDrag);
          }
          if (isTower) {
            // long low dust front running forward along the strip (+z) and curling around the left & right rows of houses
            for (let i = 0; i < 34 * amount; i++) {
              const curl = i % 3 === 0 ? (i % 2 ? 1 : -1) : 0;
              const vx = curl ? curl * rand(28, 12) : rand(12, -12);
              const vz = curl ? rand(26, 8) * strength : rand(46, 20) * strength;
              const sx = curl ? (curl * rand(16, 10)) : (x + rand(7, -7));
              puff(sx, rand(1.4, 0.35), Math.max(4, z) + rand(6, -1), vx, rand(0.26, -0.06), vz, rand(2.7, 1.45), rand(2.9, 1.3), rand(0.44, 0.24), rand(6.8, 4.0), rollCol, 0.28);
            }
            for (let i = 0; i < 32 * amount; i++) {
              paper.take({ x: x + rand(7, -7), y: Math.max(1.2, y + rand(3.5, 0)), z: z + rand(7, -7), vx: rand(10, -10), vy: rand(7, 1), vz: rand(16, 2), g: 0.9, life: rand(8.0, 4.5) });
            }
          } else if (isTall) {
            // dedicated street-rolling surge pushing low forward into the car park & along the front curb
            for (let i = 0; i < 18 * amount; i++) {
              const vx = rand(18, -18), vz = rand(26, 12) * strength;
              puff(x + rand(5, -5), rand(1.05, 0.3), Math.max(halfD, z) + rand(3, 0), vx, rand(0.22, -0.05), vz, rand(2.0, 1.1), rand(2.2, 1.1), rand(0.38, 0.2), rand(5.4, 3.2), rollCol, 0.4);
            }
          }
        }
      } else if (type === 'crack' || type === 'fail' || type === 'tear') {
        burst(x, y, z, Math.round(5 * amount), 2, isBrickBuilding ? '#cbb2a4' : '#ccc9c2', 0.42, 0.3);
        stones(x, y, z, 6, 2, isBrickBuilding, 1, 1, y >= 6 ? bodyVy : null);
        if (isTower && type === 'tear') {
          for (let i = 0; i < 12 * amount; i++) paper.take({ x: x + rand(4, -4), y: y + rand(2, -1), z: z + rand(4, -4), vx: rand(5, -5), vy: rand(4, 0), vz: rand(8, -2), g: 0.9, life: rand(7.0, 4.0) });
        }
      } else if (type === 'creak') {
        for (let i = 0; i < 5; i++) puff(x + rand(0.3, -0.3), y + 1.2, z + rand(0.3, -0.3), 0, -rand(1.2, 0.5), 0, 0.12, 0.22, 0.42, 2.0, '#cfc6b6', 0.2);
      } else if (type === 'release') {
        burst(x, y, z, Math.round(18 * amount), 7, isBrickBuilding ? '#c4a999' : '#c0bdb6', 1.2, 4);
        for (let i = 0; i < (isTower ? 110 : isTall ? 45 : 70) * amount; i++) paper.take({ x: x + rand(10, -10), y: y + rand(4, -2), z: z + rand(8, -8), vx: rand(4, -4), vy: rand(4, 0), vz: rand(6, -3), g: 0.9, life: rand(7.0, 3.8) });
      }
    },
    /** force WebGL to compile shaders and upload all particle/flash/dust GPU buffers before the first blast */
    warm(renderOnce) {
      const m0 = new THREE.Matrix4().makeTranslation(0, -200, 0).scale(new THREE.Vector3(0.001, 0.001, 0.001));
      const c0 = new THREE.Color(1, 1, 1);
      for (const set of [...rocks, ...loose, glass, paper, sparks]) {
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
      flashes[0].sprite.position.set(0, -200, 0);
      flashes[0].sprite.scale.setScalar(0.001);
      flashes[0].sprite.visible = true;
      flashes[0].fire.position.set(0, -200, 0);
      flashes[0].fire.scale.setScalar(0.001);
      flashes[0].fire.visible = true;
      flashes[0].ring.position.set(0, -200, 0);
      flashes[0].ring.scale.setScalar(0.001);
      flashes[0].ring.visible = true;
      flashes[0].vRing.position.set(0, -200, 0);
      flashes[0].vRing.scale.setScalar(0.001);
      flashes[0].vRing.visible = true;
      lamps[0].position.set(0, -200, 0);
      lamps[0].intensity = 0.001;
      renderOnce();
      this.reset();
    },
    reset() {
      for (const o of dust) o.live = false;
      for (const set of [...rocks, ...loose, glass, paper, sparks]) { for (const o of set.items) o.live = false; set.mesh.count = 0; }
      for (const f of flashes) { f.age = 9; f.sprite.visible = f.fire.visible = f.ring.visible = f.vRing.visible = false; }
      for (const lamp of lamps) lamp.intensity = 0;
      flashAll = 0;
      lastFullFlash = -9;
      simTime = 0;
      spraying = 0;
      calm = -1;
    },
    update(dt, clock, { inside, cut }) {
      simTime += dt;
      // shafts show where one can see into the building
      const mat = shafts.userData.material;
      mat.uniforms.time.value = clock;
      mat.uniforms.strength.value = inside ? 1 : 0;
      shafts.visible = inside;
      for (const mesh of shafts.children) mesh.visible = cut === null || mesh.userData.floor <= cut;

      camera.getWorldDirection(dirv);
      sunView.value.copy(dustSun).transformDirection(camera.matrixWorldInverse);
      order.length = 0;
      if (calm >= 0) calm += dt;
      const wind = calm > 2.2 ? 1 : 0, clear = calm > 2.2 ? Math.max(0, 1 - (calm - 2.2) / 3.8) : 1;
      for (const o of dust) {
        if (!o.live) continue;
        if ((o.age += dt) >= o.life) { o.live = false; continue; }
        const k = Math.exp(-o.drag * dt);
        o.vx = o.vx * k - wind * 4.2 * dt; o.vz = o.vz * k + wind * 1.4 * dt; o.vy = o.vy * k - (o.y > 2.2 ? 0.42 : 0.14) * dt; // settles low
        o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt;
        const rest = Math.min(1.6, o.size * 0.24);
        if (o.y < rest) { o.y += (rest - o.y) * Math.min(1, dt * 1.6); o.vy = Math.max(0, o.vy); }
        o.size += o.grow * dt * Math.exp(-o.age * 0.95);
        o.rot += o.spin * dt * Math.exp(-o.age * 0.3);
        o.depth = (o.x - camera.position.x) * dirv.x + (o.y - camera.position.y) * dirv.y + (o.z - camera.position.z) * dirv.z;
        if (o.depth > -o.size) order.push(o);
      }
      order.sort(byDepth);
      middle.set(0, 0, 0);
      for (const o of order) middle.x += o.x, middle.y += o.y, middle.z += o.z;
      middle.divideScalar(order.length || 1);
      order.forEach((o, i) => {
        const t = o.age / o.life;
        iPos.setXYZ(i, o.x, o.y, o.z);
        iData.setXYZW(i, o.size, o.alpha * (water ? 1 : 1.35) * clear * Math.min(1, o.age / 0.08) * Math.pow(1 - t, 1.65), o.rot, o.tex);
        const side = Math.max(-1, Math.min(1, ((o.x - middle.x) * dustSun.x + (o.y - middle.y) * dustSun.y + (o.z - middle.z) * dustSun.z) / 8));
        iColor.setXYZ(i, o.r * (1 + side * (side > 0 ? 0.24 : 0.44)), o.g * (1 + side * (side > 0 ? 0.22 : 0.38)), o.b * (1 + side * (side > 0 ? 0.16 : 0.28)));
      });
      quad.instanceCount = order.length;
      for (const a of [iPos, iData, iColor]) { a.clearUpdateRanges(); a.addUpdateRange(0, order.length * a.itemSize); a.needsUpdate = true; }

      const sparkW = isTower ? 1.8 : 0.72;
      for (const set of [...rocks, ...loose, glass, paper, sparks]) {
        let n = 0;
        const isSpark = set === sparks, isPaper = set === paper;
        for (const o of set.items) {
          if (!o.live) continue;
          if ((o.age += dt) > o.life) { o.live = false; continue; }
          if (!o.rest) {
            o.vy -= o.g * dt;
            if (isPaper) { o.vx *= 1 - dt; o.vz *= 1 - dt; o.vy = Math.max(o.vy, -1.1); o.x += Math.sin(o.age * 4 + o.rx) * dt * 0.6; }
            o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt;
            o.rx += o.spin * dt; o.rz += o.spin * 0.6 * dt;
            const floor = Math.max(o.floor, o.q0 ? 0.08 : o.sy * 0.3);
            if (o.y < floor) {
              o.y = floor;
              if (Math.abs(o.vy) < 2 || isPaper || set === glass) {
                // a panel comes to rest on its broad side
                if (o.q0) { const thin = o.sx < o.sz ? (o.sx < o.sy ? 0 : 1) : o.sz < o.sy ? 2 : 1; o.q0.setFromEuler(e.set(thin === 2 ? -1.45 : 0, o.ry + o.x, thin === 0 ? 1.45 : 0)); o.ry = 0; o.rx = 0; o.rz = 0; } o.rest = true; o.rx = isPaper || set === glass ? -Math.PI / 2 : o.rx * 0.2; o.rz = isPaper || set === glass ? o.rz : 0; }
              o.vy *= -0.25; o.vx *= 0.5; o.vz *= 0.5; o.spin *= 0.4;
            }
          }
          if (isSpark) { q.setFromUnitVectors(Z, dirv.set(o.vx, o.vy, o.vz).normalize()); s.set(sparkW, sparkW, Math.hypot(o.vx, o.vy, o.vz) * 0.016); }
          else { q.setFromEuler(e.set(o.rx, o.ry, o.rz)); if (o.q0) q.multiply(o.q0); s.set(o.sx, o.sy, o.sz); }
          set.mesh.setMatrixAt(n, m.compose(p.set(o.x, o.y, o.z), q, s));
          set.mesh.setColorAt(n, o.color);
          n++;
        }
        set.mesh.count = n;
        set.mesh.instanceMatrix.needsUpdate = true;
        set.mesh.instanceColor.needsUpdate = true;
      }

      for (const f of flashes) {
        if (f.age > 1) continue;
        f.age += dt;
        const sc = f.scale;
        // 1. hard bright white-yellow flash (~0.095 s)
        const k = f.age / (isTower ? 0.13 : 0.095);
        f.sprite.visible = k < 1;
        f.sprite.scale.setScalar((2.3 + k * 2.6) * sc);
        f.sprite.material.opacity = Math.max(0, 1 - k * k);
        // 2. short vivid orange fire ball (~0.28 s), cooling from bright orange-gold to smoky ember
        const fk = f.age / (isTower ? 0.42 : 0.28);
        f.fire.visible = fk < 1;
        if (fk < 1) {
          const swell = Math.pow(fk, 0.4);
          f.fire.scale.setScalar((1.5 + swell * 3.4) * sc);
          f.fire.material.rotation = f.spin + fk * 0.65;
          f.fire.material.color.setRGB(3.2 - fk * 1.6, 1.55 - fk * 0.92, 0.38 - fk * 0.32);
          f.fire.material.opacity = Math.min(1, fk * 10) * Math.pow(1 - fk, 1.3);
        }
        // 3. pressure ring in the dust (ground shock ring + tight, brief blast-wave ripple — never giant cartoon rings)
        const g = f.age / 0.32;
        f.ring.visible = g < 1;
        f.vRing.visible = g < 0.55;
        if (g < 1) {
          const grow = 1 + 12 * sc * (1 - (1 - g) ** 2);
          f.ring.scale.setScalar(grow);
          f.ring.material.opacity = 0.32 * (1 - g) ** 2;
          const vg = g / 0.55;
          f.vRing.scale.setScalar(0.9 + 3.6 * sc * (1 - (1 - vg) ** 2));
          f.vRing.material.opacity = 0.22 * (1 - vg) ** 2;
        }
      }
      // the water cannon works against the dust
      if (spraying > 0 && dt > 0) {
        spraying -= dt;
        // from the mouth of the cannon on the site (see site.js) towards the foot of the house
        const [wx, wz, dx, dz] = isTower ? [11.3, 21.8, -0.55, -0.84] : isBrickBuilding ? [15.9, 18.3, -0.74, -0.67] : [-18, 13.6, 0.87, -0.5];
        for (let i = 0; i < 4 * amount; i++) {
          const v = rand(17, 12);
          puff(wx, 2.15, wz, dx * v + rand(1.1, -1.1), rand(6.2, 4.2), dz * v + rand(1.1, -1.1), rand(0.3, 0.18), rand(1.2, 0.6), rand(0.6, 0.36), rand(2.4, 1.6), '#dfe8ee', 0.5);
        }
      }
      for (const lamp of lamps) lamp.intensity *= Math.exp(-dt * (isTower ? 11 : 18));
      flashAll *= Math.exp(-dt * 42);
    },
  };
  return api;
}
