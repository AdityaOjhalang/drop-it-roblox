// Effects, for the eye only: dust that is lit by the sun and settles, sunlight shafts through the windows, rubble with
// broken faces, glass, sparks, paper, blast flash and pressure ring. Everything is pooled and instanced.
import * as THREE from 'three';
import { canvasTexture } from './materials.js';
import { seeded } from './geo.js';

const MAX_DUST = 2600, MAX_GLASS = 2400, MAX_ROCK = 1400, MAX_SPARK = 1400, MAX_PAPER = 260, MAX_FLASH = 24, LAMPS = 5;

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
        // soft where it meets walls and ground, and when the camera is inside it
        float soft = clamp((sceneZ() - vZ) / (vSize * 0.55) + 0.25, 0.0, 1.0) * smoothstep(0.4, 4.0, vZ);
        float a = t.a * vAlpha * soft * smoothstep(-0.1, 0.5, vY);
        if (a < 0.004) discard;
        vec2 n = vRot * (t.rg * 2.0 - 1.0);
        vec3 normal = vec3(n, sqrt(max(0.0, 1.0 - dot(n, n))));
        // wrapped light: the sunward side glows warm, the far side and the underside stay cool and dark
        float lit = clamp(dot(normal, sunView) * 0.85 + 0.3, 0.0, 1.0);
        float low = smoothstep(0.0, 9.0, vY);
        vec3 shade = vec3(0.25, 0.24, 0.22) * (0.75 + 0.45 * low);
        vec3 light = vec3(1.32, 1.28, 1.20);
        vec3 col = vColor * mix(shade, light, lit * lit * (0.6 + 0.4 * low));
        // thin edges against the sun shine
        col += vec3(1.0, 0.9, 0.72) * pow(max(0.0, -sunView.z), 3.0) * (1.0 - t.a) * 0.5;
        gl_FragColor = vec4(col, a);
      }`,
  }));
  dustMesh.frustumCulled = false;
  dustMesh.renderOrder = 6;
  overlay.add(dustMesh);
  const dust = Array.from({ length: MAX_DUST }, () => ({ live: false }));
  let dn = 0, amount = 1;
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
    brick: pool(unitBox, tex('brick', 1, 0.5, isBrickBuilding ? '#cf8568' : '#b8a89d'), 1400, true),
    plaster: pool(unitBox, tex('plaster', 0.5, 0.3, '#bfb9ae'), 700, true),
    concrete: pool(unitBox, tex('concrete', 0.4, 0.4, '#b0aba0'), 500, true),
    wood: pool(unitBox, tex('wood', 1, 1, '#9c9284'), 400, true),
    metal: pool(unitBox, new THREE.MeshStandardMaterial({ color: '#6b6d6a', roughness: 0.72, metalness: 0.35, envMapIntensity: 0.45 }), 900, true),
  };
  const KIND = { brick: 'brick', partition: 'plaster', enamel: 'plaster', render: 'plaster', frame: 'concrete', column: 'concrete', wood: 'wood', floor: 'wood', roof: 'concrete', ceiling: 'concrete' };
  const loose = [...Object.values(rubbleSets), looseBars];
  const sparks = pool(new THREE.BoxGeometry(0.035, 0.035, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(14, 8, 2.5) }), MAX_SPARK, false);

  // flashes and pressure rings (tight, punchy, 2-4 frames so the building stays readable)
  const glow = canvasTexture(128, 128, (g) => {
    const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, 'rgba(255,250,235,1)'); r.addColorStop(0.22, 'rgba(255,205,120,0.85)'); r.addColorStop(0.55, 'rgba(255,125,30,0.22)'); r.addColorStop(1, 'rgba(255,100,15,0)');
    g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  }, { repeat: false });
  const flashes = Array.from({ length: MAX_FLASH }, () => {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, color: new THREE.Color(6.4, 4.0, 1.8) }));
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 96), new THREE.MeshBasicMaterial({ color: '#fffaf0', transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2;
    sprite.visible = ring.visible = false;
    scene.add(sprite, ring);
    return { sprite, ring, age: 9 };
  });
  // every charge really lights the walls round it. A fixed number of lamps, so that no shader is made again
  const lamps = Array.from({ length: LAMPS }, () => new THREE.PointLight('#ffd7a0', 0, 36, 1.7));
  scene.add(...lamps);
  let calm = -1;
  let ln = 0, fn = 0, flashAll = 0, spraying = 0;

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
      const a = rand(7), v = rand(speed, speed * 0.2);
      puff(x + rand(spread, -spread), Math.max(0.3, y + rand(spread, -spread) * 0.5), z + rand(spread, -spread), Math.cos(a) * v, rand(speed * 0.25, -speed * 0.08), Math.sin(a) * v, rand(sizeNow, sizeNow * 0.55), rand(sizeNow * 1.1, sizeNow * 0.4), rand(0.75, 0.45), rand(9, 5), color);
    }
  }
  /** where rubble comes to rest: a broad talus mound over and around the footprint, flat ground outside */
  const heap = (x, z) => {
    const d = Math.max(Math.abs(x) / (halfW + 5.8), Math.abs(z) / (halfD + 5.8));
    if (d >= 1) return 0.02;
    const slope = (1 - d) * (1 - d * 0.45);
    return Math.max(0.02, slope * rand(2.3, 0.25));
  };
  function stones(x, y, z, n, speed, brick, scale = 1, dark = 1) {
    const useBrick = brick || isBrickBuilding;
    for (let i = 0; i < n * amount; i++) {
      const a = rand(7), v = rand(speed, speed * 0.2), sizeNow = (Math.pow(rand(), 2.1) * 1.15 + 0.11) * scale;
      const k = useBrick && rand() < (isBrickBuilding ? 0.72 : 0.65) ? 1 : rand() < (isBrickBuilding ? 0.72 : 0.5) ? 0 : 2;
      const sx = x + rand(1.4, -1.4), sz = z + rand(1.4, -1.4);
      const vx = Math.cos(a) * v, vz = Math.sin(a) * v;
      rocks[k].take({ x: sx, y, z: sz, vx, vz, vy: rand(speed * 0.75, -speed * 0.2), floor: heap(sx + vx * 0.5, sz + vz * 0.5), sx: sizeNow * rand(1.75, 0.8), sy: sizeNow * rand(0.95, 0.4), sz: sizeNow * rand(1.3, 0.75) }, new THREE.Color().setScalar(rand(0.98, 0.68) * dark));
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
    resize(v) { size.value.copy(v); },
    flash: () => flashAll,
    puff, burst, stones,
    /** the windows of a body burst */
    shatter(body, quiet) {
      for (const w of H.windows) {
        if (w.b !== body) continue;
        const out = w.side === 'z+' ? [0, 1] : w.side === 'z-' ? [0, -1] : w.side === 'x+' ? [1, 0] : [-1, 0];
        for (let i = 0; i < (quiet ? 3 : 18) * amount; i++) {
          const u = rand(w.u1, w.u0), y = rand(w.y1, w.y0), v = rand(7, 1), k = rand(0.34, 0.06);
          glass.take({ x: out[0] ? w.at.x : u, y, z: out[1] ? w.at.z : u, vx: out[0] * v + rand(1, -1), vz: out[1] * v + rand(1, -1), vy: rand(2, -1), sx: k, sy: k * rand(2, 0.5), sz: k });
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
      for (let i = 0; i < n[0]; i++) for (let j = 0; j < n[1]; j++) for (let k = 0; k < n[2]; k++) {
        // of the thin rods of the window frames only some are worth seeing
        if (thin && rand() < 0.65) continue;
        const size = piece.size.map((d, a) => (d / n[a]) * (n[a] > 1 ? rand(1, 0.7) : 1));
        const off = [i, j, k].map((m, a) => ((m + 0.5) / n[a] - 0.5) * piece.size[a]);
        this.chunk(piece, pos, quat, rest, v, size, p.set(...off).applyQuaternion(piece.quat).toArray());
      }
    },
    chunk(piece, pos, quat, rest, v, size, off) {
      const at = p.set(piece.c[0] + off[0] - rest[0], piece.c[1] + off[1] - rest[1], piece.c[2] + off[2] - rest[2]).applyQuaternion(quat);
      const x = pos[0] + at.x, y = pos[1] + at.y, z = pos[2] + at.z;
      const out = Math.hypot(x / halfW, z / halfD) || 1, push = rand(2.6, 0.3);
      const kind = KIND[piece.m] ?? 'metal';
      const shrink = kind === 'brick' ? rand(0.76, 0.48) : 1;
      rubbleSets[kind].take({ x, y, z, vx: v[0] + (x / halfW / out) * push + rand(0.6, -0.6), vy: v[1] * 0.7 + rand(1, -0.6), vz: v[2] + (z / halfD / out) * push + rand(0.6, -0.6),
        rx: 0, ry: 0, rz: 0, spin: rand(3.5, -3.5), q0: quat.clone().multiply(piece.quat), floor: heap(x, z), sx: size[0] * shrink, sy: size[1] * shrink, sz: size[2] * shrink }, new THREE.Color().setScalar(rand(0.95, 0.7)));
      if (kind === 'brick' && rand() < 0.35) {
        const rs = rand(0.42, 0.16);
        rocks[rand() < 0.5 ? 1 : 0].take({ x, y, z, vx: v[0] + (x / halfW / out) * push * 1.2 + rand(1, -1), vy: v[1] * 0.6 + rand(1.2, -0.4), vz: v[2] + (z / halfD / out) * push * 1.2 + rand(1, -1), floor: heap(x, z), sx: rs * 1.5, sy: rs * 0.75, sz: rs }, new THREE.Color().setScalar(rand(0.95, 0.7)));
      }
      if (rand() < 0.07) puff(x, y, z, rand(2, -2), rand(1, -0.5), rand(2, -2), rand(0.8, 0.4), rand(1.6, 0.8), 0.55, rand(5, 3), '#b8ada0');
    },
    /** brick wall smashes into loose brick chunks and warm terracotta dust */
    brickSmash(x, y, z) {
      stones(x, Math.max(0.4, y), z, 10, 4.8, true, 0.65, 0.95);
      for (let i = 0; i < 6 * amount; i++) {
        puff(x + rand(1.1, -1.1), Math.max(0.35, y + rand(0.7, -0.5)), z + rand(1.1, -1.1), rand(3.5, -3.5), rand(1.4, -0.6), rand(3.5, -3.5), rand(1.1, 0.6), rand(1.8, 0.9), rand(0.55, 0.32), rand(6, 3.5), '#c7a492', 1.8);
      }
    },
    /** one charge: flash, shock ring, a jet of dust and chips out of the face, sparks, paper */
    blast(x, y, z) {
      calm = -1;
      spraying = 7;
      const out = Math.hypot(x / halfW, z / halfD) || 1, ox = x / halfW / out, oz = z / halfD / out;
      const f = flashes[(fn = (fn + 1) % MAX_FLASH)];
      f.age = 0;
      f.sprite.position.set(x + ox * 0.9, y, z + oz * 0.9);
      f.ring.position.set(x, y - 0.6, z);
      const lamp = lamps[(ln = (ln + 1) % LAMPS)];
      lamp.position.set(x + ox * 1.1, y + 0.2, z + oz * 1.1);
      lamp.intensity = 340;
      flashAll = Math.min(0.024, flashAll + 0.014);
      // interior wall charges (e.g. Brick House middle cross walls behind the brick facade) visibly vent a fiery flash, sparks & brick-dust jet out the front/back windows
      const insideBrick = isBrickBuilding && Math.abs(x) < halfW - 0.3 && Math.abs(z) < halfD - 0.3;
      const ventZ = z >= -0.2 ? halfD + 0.65 : -halfD - 0.65;
      const vDir = z >= -0.2 ? 1 : -1;
      if (insideBrick) {
        const f2 = flashes[(fn = (fn + 1) % MAX_FLASH)];
        f2.age = 0;
        f2.sprite.position.set(x, y + 0.15, ventZ);
        f2.ring.position.set(x, y - 0.5, ventZ);
        const lamp2 = lamps[(ln = (ln + 1) % LAMPS)];
        lamp2.position.set(x, y + 0.2, ventZ + vDir * 0.6);
        lamp2.intensity = 380;
        for (let i = 0; i < 20 * amount; i++) {
          const v = rand(21, 7);
          puff(x + rand(0.9, -0.9), Math.max(0.4, y + rand(0.6, -0.5)), ventZ, rand(3.5, -3.5), rand(2.5, -0.8), vDir * v, rand(1.05, 0.5), rand(2.2, 1.1), rand(0.88, 0.62), rand(8, 4.5), '#d4b8a6', 2.0);
        }
        for (let i = 0; i < 55 * amount; i++) {
          const a = rand(1.1, -1.1), v = rand(28, 10);
          sparks.take({ x: x + rand(0.7, -0.7), y: y + rand(0.4, -0.3), z: ventZ, vx: Math.sin(a) * v * 0.55, vy: rand(7, -2), vz: vDir * Math.cos(a) * v, life: rand(0.65, 0.18) });
        }
        stones(x, y, ventZ, 26, 11, true, 0.45, 0.9);
      }
      // the shock wave throws the dust that already hangs there aside
      for (const o of dust) {
        if (!o.live) continue;
        const dx = o.x - x, dz = o.z - z, d = Math.hypot(dx, dz);
        if (d < 12 && d > 0.1) { o.vx += (dx / d) * (12 - d) * 0.8; o.vz += (dz / d) * (12 - d) * 0.8; }
      }
      const bCol = isBrickBuilding ? '#d6beb0' : '#d6d3cc';
      for (let i = 0; i < 22 * amount; i++) {
        const a = (i / 22) * Math.PI * 2 + rand(0.2), v = rand(19, 13);
        puff(x + Math.cos(a), Math.max(0.3, y - 0.8), z + Math.sin(a), Math.cos(a) * v, rand(0.4), Math.sin(a) * v, rand(0.7, 0.4), rand(1.6, 0.9), rand(0.6, 0.4), rand(3.5, 2), bCol, 3.6);
      }
      for (let i = 0; i < 26 * amount; i++) {
        const v = rand(17, 4);
        puff(x + ox * 0.5 + rand(0.4, -0.4), Math.max(0.3, y + rand(0.7, -0.7)), z + oz * 0.5 + rand(0.4, -0.4), ox * v + rand(3.5, -3.5), rand(3, -1.5), oz * v + rand(3.5, -3.5), rand(0.9, 0.45), rand(2.4, 1.2), rand(0.85, 0.6), rand(13, 7), isBrickBuilding ? '#cfb4a4' : '#cfccc5', 2);
      }
      stones(x + ox * 0.6, y, z + oz * 0.6, 44, 13, isBrickBuilding, 0.42, isBrickBuilding ? 0.9 : 0.7);
      for (let i = 0; i < 70 * amount; i++) {
        const a = rand(7), u = rand(1, -0.4), v = rand(30, 8), k = Math.sqrt(1 - u * u);
        sparks.take({ x: x + ox * 0.6, y, z: z + oz * 0.6, vx: Math.cos(a) * k * v + ox * 9, vy: u * v, vz: Math.sin(a) * k * v + oz * 9, life: rand(0.8, 0.18) });
      }
      for (let i = 0; i < 6 * amount; i++) paper.take({ x, y: y + 0.5, z, vx: rand(7, -7), vy: rand(6, 0), vz: rand(7, -7), g: 1.2, life: rand(5.5, 3.2) });
    },
    /** an event of the run */
    event({ type, x, y, z, strength = 1 }) {
      if (type === 'blast') {
        this.blast(x, y, z);
        return;
      }
      if (type === 'impact') {
        const impCol = isBrickBuilding ? (y < 4 ? '#bfa08e' : '#cbb0a0') : (y < 4 ? '#bbb8b3' : '#c6c4c0');
        burst(x, Math.max(0.6, y), z, Math.round((6 + 26 * strength) * amount), 4 + 9 * strength, impCol, 1.2 + 2.4 * strength, 2);
        stones(x, Math.max(0.3, y), z, 18 + 56 * strength, 2.5 + 6.5 * strength, isBrickBuilding || rand() < 0.45);
        if (y < 6 && strength > 0.25) footRubble(x, Math.max(0.5, y), z, strength);
        if (strength > 0.5) calm = 0;
        if (strength > 0.5 && y < 5) {
          // the cloud that rolls out along the ground and down the street
          const nRoll = isTall ? 75 : 60;
          const rollDrag = isTall ? 0.44 : 0.55;
          const rollCol = isBrickBuilding ? '#c2a696' : '#b6b4b0';
          for (let i = 0; i < nRoll * amount; i++) {
            const a = Math.atan2(z / halfD, x / halfW) + rand(1.6, -1.6), v = rand(isTall ? 36 : 32, 7) * strength;
            puff(x + Math.cos(a) * 2, rand(1.6, 0.4), z + Math.sin(a) * 2, Math.cos(a) * v, rand(0.65, 0.04), Math.sin(a) * v, rand(3.0, 1.6), rand(3.5, 1.8), rand(0.62, 0.38), rand(10, 6), rollCol, rollDrag);
          }
          if (isTall) {
            // dedicated street-rolling surge pushing low forward into the car park & along the front curb
            for (let i = 0; i < 24 * amount; i++) {
              const vx = rand(18, -18), vz = rand(24, 10) * strength;
              puff(x + rand(5, -5), rand(1.3, 0.35), Math.max(halfD, z) + rand(3, 0), vx, rand(0.35, 0.02), vz, rand(2.6, 1.5), rand(3.2, 1.8), rand(0.56, 0.34), rand(8.5, 5.2), rollCol, 0.42);
            }
          }
        }
      } else if (type === 'crack' || type === 'fail' || type === 'tear') {
        burst(x, y, z, Math.round(6 * amount), 2, isBrickBuilding ? '#cbb2a4' : '#ccc9c2', 0.45, 0.3);
        stones(x, y, z, 6, 2, isBrickBuilding);
      } else if (type === 'creak') {
        for (let i = 0; i < 6; i++) puff(x + rand(0.3, -0.3), y + 1.2, z + rand(0.3, -0.3), 0, -rand(1.2, 0.5), 0, 0.12, 0.25, 0.5, 2.5, '#cfc6b6', 0.2);
      } else if (type === 'release') {
        burst(x, y, z, Math.round(30 * amount), 7, isBrickBuilding ? '#c4a999' : '#c0bdb6', 1.6, 5);
        for (let i = 0; i < (isTall ? 45 : 90) * amount; i++) paper.take({ x: x + rand(12, -12), y: y + rand(4, -2), z: z + rand(8, -8), vx: rand(3, -3), vy: rand(3, 0), vz: rand(3, -3), g: 0.9, life: rand(6.5, 3.5) });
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
      flashes[0].ring.position.set(0, -200, 0);
      flashes[0].ring.scale.setScalar(0.001);
      flashes[0].ring.visible = true;
      lamps[0].position.set(0, -200, 0);
      lamps[0].intensity = 0.001;
      renderOnce();
      this.reset();
    },
    reset() {
      for (const o of dust) o.live = false;
      for (const set of [...rocks, ...loose, glass, paper, sparks]) { for (const o of set.items) o.live = false; set.mesh.count = 0; }
      for (const f of flashes) { f.age = 9; f.sprite.visible = f.ring.visible = false; }
      for (const lamp of lamps) lamp.intensity = 0;
      flashAll = 0;
      spraying = 0;
      calm = -1;
    },
    update(dt, clock, { inside, cut }) {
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
      const wind = calm > 3 ? 1 : 0, clear = calm > 3 ? Math.max(0, 1 - (calm - 3) / 4) : 1;
      for (const o of dust) {
        if (!o.live) continue;
        if ((o.age += dt) >= o.life) { o.live = false; continue; }
        const k = Math.exp(-o.drag * dt);
        o.vx = o.vx * k - wind * 4.5 * dt; o.vz = o.vz * k + wind * 1.5 * dt; o.vy = o.vy * k - 0.09 * dt; // it settles
        o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt;
        const rest = o.size * 0.35;
        if (o.y < rest) { o.y += (rest - o.y) * Math.min(1, dt * 1.5); o.vy = Math.max(0, o.vy); }
        o.size += o.grow * dt * Math.exp(-o.age * 0.8);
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
        iData.setXYZW(i, o.size, o.alpha * clear * Math.min(1, o.age / 0.12) * Math.pow(1 - t, 1.8), o.rot, o.tex);
        const side = Math.max(-1, Math.min(1, ((o.x - middle.x) * dustSun.x + (o.y - middle.y) * dustSun.y + (o.z - middle.z) * dustSun.z) / 8));
        iColor.setXYZ(i, o.r * (1 + side * (side > 0 ? 0.3 : 0.52)), o.g * (1 + side * (side > 0 ? 0.27 : 0.46)), o.b * (1 + side * (side > 0 ? 0.2 : 0.32)));
      });
      quad.instanceCount = order.length;
      for (const a of [iPos, iData, iColor]) { a.clearUpdateRanges(); a.addUpdateRange(0, order.length * a.itemSize); a.needsUpdate = true; }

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
          if (isSpark) { q.setFromUnitVectors(Z, dirv.set(o.vx, o.vy, o.vz).normalize()); s.set(0.7, 0.7, Math.hypot(o.vx, o.vy, o.vz) * 0.016); }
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
        const k = f.age / (isBrickBuilding ? 0.085 : 0.065);
        f.sprite.visible = k < 1;
        f.sprite.scale.setScalar((isBrickBuilding ? 2.1 : 1.5) + k * (isBrickBuilding ? 3.4 : 2.3));
        f.sprite.material.opacity = 1 - k * k;
        const g = f.age / 0.28;
        f.ring.visible = g < 1;
        f.ring.scale.setScalar(1 + 14 * (1 - (1 - g) ** 2));
        f.ring.material.opacity = 0.36 * (1 - g) ** 2;
      }
      // the water cannon works against the dust
      if (spraying > 0 && dt > 0) {
        spraying -= dt;
        const wx = isBrickBuilding ? 15.5 : -18, wz = isBrickBuilding ? 18.6 : 13.6, vxSign = isBrickBuilding ? -1 : 1;
        for (let i = 0; i < 2 * amount; i++) puff(wx, 2.1, wz, vxSign * rand(13, 9), rand(5.5, 3.5), rand(-4, -7), rand(0.3, 0.18), rand(1.1, 0.6), rand(0.45, 0.25), rand(2.4, 1.6), '#dfe8ee', 0.5);
      }
      for (const lamp of lamps) lamp.intensity *= Math.exp(-dt * 38);
      flashAll *= Math.exp(-dt * 45);
    },
  };
  return api;
}
