// All dust is one body of density, not a heap of pictures: the graphics card pours the particles into a coarse grid,
// notes how much sun and sky reaches each place, and a ray through it (small picture) adds the fine, turning
// detail from a small noise block. So no single puff has an outline, and dust meets ground and houses softly.
import * as THREE from 'three';
import { seeded } from '../geo.js';
import { AIR, LIGHT } from '../sky.js';
import { once } from '../breath.js';
import { compileAll } from '../warm.js';

const KAPPA = 1.5; // how thick the dust is, per metre at density 1
const MOST = 2048; // particles in one volume
// [scale of the small picture, steps of the ray, share of the grid across, share up]
const LEVELS = [[0.5, 68, 1, 1], [0.4, 52, 5 / 6, 7 / 8], [0.3, 36, 2 / 3, 3 / 4]];

// the grid lies as a sheet of layers in one flat picture
const GRID = /* glsl */`
  uniform vec3 cells; uniform vec2 tiles;
  vec4 slice(sampler2D t, vec2 xz, float j) {
    return texture2D(t, (vec2(mod(j, tiles.x), floor((j + 0.5) / tiles.x)) + clamp(xz, 0.5 / cells.xz, 1.0 - 0.5 / cells.xz)) / tiles);
  }
  vec4 vol(sampler2D t, vec3 p) {
    float y = clamp(p.y * cells.y - 0.5, 0.0, cells.y - 1.0), j = floor(y);
    return mix(slice(t, p.xz, j), slice(t, p.xz, min(j + 1.0, cells.y - 1.0)), y - j);
  }
`;

/** 64 x 64 x 64, repeating: r = billows (round lumps), g b a = soft noise for bending */
export const dustNoise = once(function* () {
  const S = 64, r = seeded(23), data = new Uint8Array(S * S * S * 4), near = new Float64Array(81);
  const worley = function* (cells) {
    const pts = Array.from({ length: cells ** 3 * 3 }, () => r()), w = S / cells, out = new Float32Array(S * S * S);
    for (let iz = 0; iz < cells; iz++) for (let iy = 0; iy < cells; iy++) { for (let ix = 0; ix < cells; ix++) {
      let n = 0; // the 27 points round this cell, the same for every place in it
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
        const i = (((ix + a + cells) % cells) + (((iy + b + cells) % cells) + ((iz + c + cells) % cells) * cells) * cells) * 3;
        near[n++] = ix + a + pts[i]; near[n++] = iy + b + pts[i + 1]; near[n++] = iz + c + pts[i + 2];
      }
      for (let z = iz * w; z < (iz + 1) * w; z++) for (let y = iy * w; y < (iy + 1) * w; y++) for (let x = ix * w; x < (ix + 1) * w; x++) {
        const px = x / w, py = y / w, pz = z / w;
        let best = 9;
        for (let k = 0; k < 81; k += 3) { const dx = near[k] - px, dy = near[k + 1] - py, dz = near[k + 2] - pz, d = dx * dx + dy * dy + dz * dz; if (d < best) best = d; }
        out[x + (y + z * S) * S] = Math.max(0, 1 - Math.sqrt(best));
      }
    } yield; }
    return out;
  };
  const a = yield* worley(4), b = yield* worley(8), c = yield* worley(16);
  for (let o = 0; o < S * S * S; o++) data[o * 4] = Math.min(255, (a[o] * 0.55 + b[o] * 0.3 + c[o] * 0.15) * 330);
  yield;
  const n = S * S * S;
  for (let o = 0; o < n; o++) {
    if (o % 65536 === 65535) yield;
    for (const [ch, off] of [[1, 0], [2, 21 + 37 * S + 11 * S * S], [3, 43 + 13 * S + 51 * S * S]]) {
      const q = (o + off) % n;
      data[o * 4 + ch] = Math.min(255, (a[q] * 0.7 + b[q] * 0.3) * 330);
    }
  }
  return data;
});
function noiseBlock() {
  const S = 64, t = new THREE.Data3DTexture(dustNoise(), S, S, S);
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

let paleNow = null, paleBase = null; const RED = new THREE.Color('#9c6a55');
/** a building whose dust carries some brick (wreck/concrete/harbour.js): share 0 to 1 of red-brown in the light dust. Each new volume starts without */
export function redDust(share) { paleNow?.copy(paleBase).lerp(RED, share); }
export function createDustVolume({ overlay, camera, depth, sunDir, blastPos, blastCol, pale, smoke, brick = null, dims = [96, 32], order = 5, roll = 6 }) {
  const sun = sunDir; // the same one, the film lets it sink
  const noise = noiseBlock();
  let NX = dims[0], NY = dims[1], NZ = dims[0], splatGeo = null, at, tq, dirty = false, count = 0;
  const off = { type: THREE.HalfFloatType, depthBuffer: false };
  const poured = new THREE.WebGLRenderTarget(4, 4, off), lit = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false });
  const cellsU = { value: new THREE.Vector3() }, tilesU = { value: new THREE.Vector2() };
  const marchUniforms = {
    grid: { value: lit.texture }, cells: cellsU, tiles: tilesU, noise: { value: noise }, tDepth: { value: depth }, boxMin: { value: new THREE.Vector3() }, boxSize: { value: new THREE.Vector3(1, 1, 1) },
    projInv: { value: new THREE.Matrix4() }, camWorld: { value: new THREE.Matrix4() }, sun: { value: sun }, time: { value: 0 }, cell: { value: 1 },
    pale: { value: new THREE.Color(pale) }, smoke: { value: new THREE.Color(smoke) }, uBlastPos: { value: blastPos }, uBlastCol: { value: blastCol },
    near: { value: camera.near }, far: { value: camera.far }, roll: { value: roll }, glow: { value: 0 }, bare: { value: 1 },
    ...(brick && { brick: { value: new THREE.Color(brick.color) }, brickX: { value: new THREE.Vector2(brick.x0, brick.x1) } }), // the red dust round the brick house of a street
  };
  paleNow = marchUniforms.pale.value; paleBase = paleNow.clone();
  const splatU = { boxMin: marchUniforms.boxMin, boxSize: marchUniforms.boxSize, cells: cellsU, tiles: tilesU };
  const splat = new THREE.ShaderMaterial({
    uniforms: splatU, depthTest: false, depthWrite: false, transparent: true, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    vertexShader: /* glsl */`
      attribute vec4 iAt; attribute vec2 iTq; uniform vec3 boxMin, boxSize, cells; uniform vec2 tiles;
      varying vec2 vD; varying float vRest, vW, vTone;
      void main() {
        int layers = int(cells.y), j = gl_InstanceID % layers;
        vec3 c = boxSize / cells;
        float rx = max(iAt.w, c.x * 1.2), ry = max(iAt.w * 0.8, c.y * 1.2);
        float dy = (boxMin.y + (float(j) + 0.5) * c.y - iAt.y) / ry;
        vRest = 1.0 - dy * dy; vTone = iTq.y;
        vW = iTq.x * 0.5 * min(1.0, iAt.w / rx) * min(1.0, iAt.w * 0.8 / ry);
        // the outermost cells stay empty
        vec2 g = clamp((iAt.xz + position.xy * rx * sqrt(max(0.0, vRest)) - boxMin.xz) / boxSize.xz, 1.0 / cells.xz, 1.0 - 1.0 / cells.xz);
        vD = (boxMin.xz + g * boxSize.xz - iAt.xz) / rx;
        vec2 uv = (vec2(float(j % int(tiles.x)), float(j / int(tiles.x))) + g) / tiles;
        gl_Position = vRest > 0.0 && j < layers - 1 ? vec4(uv * 2.0 - 1.0, 0.0, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: /* glsl */`
      varying vec2 vD; varying float vRest, vW, vTone;
      void main() {
        float f = vRest - dot(vD, vD);
        if (f <= 0.0) discard;
        float w = vW * f * (2.0 - f);
        gl_FragColor = vec4(w, w * vTone, 0.0, 1.0);
      }`,
  });
  const splatMesh = new THREE.Mesh(new THREE.BufferGeometry(), splat), splatScene = new THREE.Scene();
  splatMesh.frustumCulled = false;
  splatScene.add(splatMesh);

  function allocate(nx, ny, nz) {
    NX = nx; NY = ny; NZ = nz;
    const cols = ny > 40 ? 12 : 8, rows = Math.ceil(ny / cols);
    cellsU.value.set(nx, ny, nz); tilesU.value.set(cols, rows);
    poured.setSize(nx * cols, nz * rows); lit.setSize(nx * cols, nz * rows);
    splatGeo?.dispose();
    splatGeo = new THREE.InstancedBufferGeometry();
    splatGeo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    at = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4, false, ny);
    tq = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 2), 2, false, ny);
    splatGeo.setAttribute('iAt', at.setUsage(THREE.DynamicDrawUsage));
    splatGeo.setAttribute('iTq', tq.setUsage(THREE.DynamicDrawUsage));
    splatMesh.geometry = splatGeo;
  }
  allocate(NX, NY, NZ);

  const quad = new THREE.BufferGeometry();
  quad.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const VERT = 'varying vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  const march = new THREE.ShaderMaterial({
    uniforms: marchUniforms, defines: { STEPS: LEVELS[0][1], ...(brick && { BRICK: 1 }), ...(LIGHT.low && { LOW: 1 }) }, depthTest: false, depthWrite: false, vertexShader: VERT,
    fragmentShader: /* glsl */`
      precision highp sampler3D;
      uniform sampler3D noise; uniform sampler2D grid, tDepth; uniform vec3 boxMin, boxSize, sun, pale, smoke; uniform mat4 projInv, camWorld;
      uniform float time, cell, bare, near, far, roll, glow; uniform vec4 uBlastPos[4]; uniform vec3 uBlastCol[4];
      varying vec2 vUv;
      #ifdef BRICK
      uniform vec3 brick; uniform vec2 brickX;
      #define PALE mix(pale, brick, smoothstep(brickX.x - 12.0, brickX.x + 4.0, pw.x) * (1.0 - smoothstep(brickX.y - 4.0, brickX.y + 12.0, pw.x)))
      #else
      #define PALE pale
      #endif
      ${GRID} ${AIR}
      void main() {
        vec4 v = projInv * vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
        vec3 dirView = normalize(v.xyz / v.w), rd = mat3(camWorld) * dirView, ro = camWorld[3].xyz;
        vec3 inv = 1.0 / rd, a = (boxMin - ro) * inv, b = (boxMin + boxSize - ro) * inv, lo = min(a, b), hi = max(a, b);
        float t0 = max(max(lo.x, max(lo.y, lo.z)), bare), t1 = min(hi.x, min(hi.y, hi.z));
        float z = texture2D(tDepth, vUv).x * 2.0 - 1.0;
        float whole = t1 - t0; // not up to the wall behind: its windows would show in the grain of the dust
        t1 = min(t1, 2.0 * near * far / (far + near - z * (far - near)) / -dirView.z);
        if (t1 <= t0) { gl_FragColor = vec4(0.0); return; }
        float dt = max(cell * 0.45, ${LIGHT.low ? 'whole' : '(t1 - t0)'} / float(STEPS)), full = dt;${LIGHT.low ? '\n        dt = full * mix(0.4, 1.0, smoothstep(8.0, 110.0, t0));' : ''}
        float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
        float t = t0 + dt * jitter, through = 1.0;
        vec3 sum = vec3(0.0);
        float behind = pow(max(0.0, dot(rd, sun)), 4.0);
        float fine = clamp(cell, 0.6, 1.6);
        for (int i = 0; i < STEPS; i++) {
          if (t > t1 || through < 0.02) break;
          vec3 p = ro + rd * t;
          // the whole mass turns over: the bending noise rises and drifts with it
          vec3 q = p + vec3(time * 0.9, -time * 0.7, -time * 0.35);
          ${LIGHT.low ? 'fine = clamp(cell, 0.6, 1.6) * (1.0 + 1.3 * smoothstep(90.0, 260.0, t)); float close = 1.0 - smoothstep(30.0, 110.0, t); dt = full * mix(0.4, 1.0, smoothstep(8.0, 110.0, t));' : ''}
          vec4 bend = texture(noise, q * (0.042 / fine));
          vec3 pw = p + (bend.gba - 0.42) * (4.4 * fine);
          vec3 uvw = (pw - boxMin) / boxSize;
          vec4 g = uvw == clamp(uvw, 0.0, 1.0) ? vol(grid, uvw) : vec4(0.0);
          if (g.r > 0.004) {
            // where the dust is not thick, one round lump alone would hang there as a ball: there it is torn finer
            float ragged = 1.0 - smoothstep(0.7, 1.9, g.r * 2.4), part = ${LIGHT.low ? 'mix(0.24, 0.5, ragged)' : 'mix(0.24, 0.62, ragged)'};
            vec3 s = (q + bend.gba * (2.0 + 1.7 * ragged)) / fine;
            float big = texture(noise, s * 0.062).r, small = texture(noise, s * 0.17 + bend.bga * 0.12).r;
            float lumps = mix(big, small, part);
            ${LIGHT.low ? 'if (close > 0.0) lumps = mix(lumps, mix(small, texture(noise, s * 0.34 + bend.gab * 0.2).r, 0.42), close * 0.62); // near the lens a wall of dust shows its small curls' : ''}
            // thin dust is soft: fine lumps cut into it would stand as grain
            float thick = smoothstep(0.15, 1.1, g.r * 2.4);
            lumps = mix(texture(noise, s * 0.062).g * 0.8 + 0.1, lumps, thick);
            // lumps cut into the mass from outside: thick places stay full, thin places break into wisps
            float body = g.r * 2.4;${LIGHT.low ? '\n            body = mix(body, min(body, 1.1 + bend.r * 0.35), 0.85 * (1.0 - smoothstep(60.0, 170.0, t))); // near the lens it is never so full that the lumps cannot cut into it\n            float rim = 1.0 - smoothstep(0.5, 1.7, body); if (rim > 0.0) body *= max(0.0, 1.0 + rim * ((texture(noise, s * vec3(0.46, 0.27, 0.46) + bend.gab * 0.4).r - 0.46) * 3.4 + (texture(noise, s * 0.95 + bend.bga * 0.5).g - 0.4) * 1.3)); // the rim is torn into fingers and threads' : ''}
            float high = smoothstep(roll * 0.7, roll * 1.6 + 0.01, p.y + (bend.r - 0.4) * 5.0);
            float d = clamp((body - (1.0 - lumps) * 1.45) * mix(mix(2.4, ${LIGHT.low ? '3.4' : '5.5'}, thick), ${LIGHT.low ? '2.0' : '2.6'}, high), 0.0, 2.0) * min(1.0, body * 1.8) + body * 0.1;
            if (d > 0.003) {
              vec3 toSun = sun * (1.3 * fine);
              vec3 sSun = s + sun * 1.1;
              float lumpsSun = mix(texture(noise, sSun * 0.062).r, texture(noise, sSun * 0.17 + bend.bga * 0.12).r, part);
              float outer = vol(grid, clamp((pw + toSun * 2.4 - boxMin) / boxSize, 0.0, 1.0)).r;
              // relief: brighter where the dust thins towards the sun
              float relief = clamp(0.55 + (lumps - lumpsSun) * ${LIGHT.low ? '2.7' : '3.8'} + (g.r - outer) * 2.3, 0.0, 1.4);
              float direct = (0.04 + 0.96 * g.g) * relief;
              vec3 light = vec3(1.0, 0.93, 0.84) * direct * 2.25
                + mix(vec3(0.50, 0.48, 0.46), vec3(0.54, 0.57, 0.62), clamp(uvw.y * 1.6 + 0.2, 0.0, 1.0)) * (0.6 + 0.4 * g.b) * (0.7 + 0.5 * lumps); // never darker than a concrete wall in the shade
              #ifdef LOW
              light = vec3(1.0, 0.925, 0.835) * (0.06 + 0.94 * g.g) * relief * 2.05
                + mix(vec3(0.58, 0.54, 0.50), vec3(0.62, 0.64, 0.68), clamp(uvw.y * 1.6 + 0.2, 0.0, 1.0)) * (0.65 + 0.35 * g.b) * (0.5 + 0.75 * lumps);
              light *= vec3(1.0, 0.975, 0.94) * (0.70 + 0.56 * texture(noise, s * 0.71).r); // concrete, not snow: fine grit in it
              #endif
              // seen from far away against the evening sun it glows, most where the sun stands behind it and at its rim
              light = mix(light, vec3(1.0, 0.82, 0.66) * (0.45 + 0.9 * g.g * relief) + vec3(1.0, 0.82, 0.62) * 2.0 * (1.0 - smoothstep(0.02, 0.6, body)) * behind + vec3(0.60, 0.53, 0.48) * (0.7 + 0.5 * lumps), glow);
              // against the sun the thin edge glows
              light += ${LIGHT.low ? 'vec3(1.0, 0.94, 0.86)' : 'vec3(1.0, 0.82, 0.55)'} * (1.0 - glow * 0.7) * behind * (1.0 - smoothstep(0.0, 0.9, body)) * 2.4 * (0.3 + g.g);
              for (int k = 0; k < 4; k++) {
                float reach = max(1.0, uBlastPos[k].w), f = max(0.0, 1.0 - distance(uBlastPos[k].xyz, p) / reach);
                light += uBlastCol[k] * f * f * 1.6;
              }
              // thin dust takes no colour from the light
              light = mix(${LIGHT.low ? 'vec3(1.03, 0.99, 0.94)' : 'vec3(1.02, 1.0, 0.97)'} * dot(light, vec3(0.3, 0.6, 0.1)), light, max(glow, ${LIGHT.low ? 'smoothstep(0.6, 1.8, body)' : 'smoothstep(0.1, 0.8, body)'}));
              vec3 col = mix(PALE * mix(1.08, 0.88, high), smoke, clamp(g.a * 1.15 + (bend.g - 0.45) * g.a, 0.0, 1.0)) * light;
              float alpha = 1.0 - exp(-d * ${KAPPA.toFixed(2)} * dt);
              sum += through * alpha * col;
              through *= 1.0 - alpha;
            }
            t += dt;
          } else t += full * ${LIGHT.low ? '1.2' : '1.6'};
        }
        #ifdef LOW
        vec4 air = airOf(rd, ro.y, 0.5 * (t0 + min(t, t1)), sun);
        sum = mix(sum, air.rgb * (1.0 - through), air.a);
        #endif
        gl_FragColor = vec4(sum, 1.0 - through);
      }`,
  });
  // how much dust lies from each cell towards the sun and straight above
  const light = new THREE.ShaderMaterial({
    uniforms: { dens: { value: poured.texture }, cells: cellsU, tiles: tilesU, boxSize: marchUniforms.boxSize, sun: marchUniforms.sun },
    defines: LIGHT.low ? { LOW: 1 } : {}, depthTest: false, depthWrite: false, vertexShader: VERT,
    fragmentShader: /* glsl */`
      uniform sampler2D dens; uniform vec3 boxSize, sun; varying vec2 vUv;
      ${GRID}
      void main() {
        vec2 t = vUv * tiles, g = fract(t);
        float j = floor(t.x) + floor(t.y) * tiles.x;
        vec3 p = vec3(g.x, (j + 0.5) / cells.y, g.y);
        vec4 own = texture2D(dens, vUv);
        float up = (cells.y - j - 1.0) * boxSize.y / cells.y, len = ${LIGHT.low ? 'min(up / sun.y, 90.0)' : 'up / sun.y'}, sunward = 0.0, above = 0.0;
        for (int i = 0; i < 9; i++) {
          vec3 q = p + sun * (len * (float(i) + 0.5) / 9.0 + boxSize.y / cells.y * 0.5) / boxSize;
          if (q == clamp(q, 0.0, 1.0)) sunward += vol(dens, q).r;
        }
        for (int i = 0; i < 5; i++) above += vol(dens, p + vec3(0.0, (up * (float(i) + 0.5) / 5.0 + boxSize.y / cells.y * 0.5) / boxSize.y, 0.0)).r;
        float path = boxSize.y / cells.y / sun.y;
        #ifdef LOW
        // light that goes from grain to grain reaches further into the cloud than the straight ray
        float deep = sunward * len / 9.0 + own.r * path * 0.5;
        gl_FragColor = vec4(min(1.0, own.r), exp(-deep * 0.6) * 0.72 + exp(-deep * 0.07) * 0.28, exp(-above * up / 5.0 * 0.2), own.r > 1e-4 ? own.g / own.r : 0.0);
        return;
        #endif
        gl_FragColor = vec4(min(1.0, own.r), exp(-(sunward * len / 9.0 + own.r * path * 0.5) * 0.8), exp(-above * up / 5.0 * 0.3), own.r > 1e-4 ? own.g / own.r : 0.0);
      }`,
  });
  const lightScene = new THREE.Scene(), lightMesh = new THREE.Mesh(quad, light);
  lightMesh.frustumCulled = false;
  lightScene.add(lightMesh);

  const marchScene = new THREE.Scene(), marchMesh = new THREE.Mesh(quad, march);
  marchMesh.frustumCulled = false;
  marchScene.add(marchMesh);

  const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false });
  const res = new THREE.Vector2(1, 1);
  let scale = 0.5;
  const lay = new THREE.Mesh(quad, new THREE.ShaderMaterial({
    uniforms: { tex: { value: target.texture }, tDepth: { value: depth }, small: { value: new THREE.Vector2() }, near: { value: camera.near }, far: { value: camera.far } },
    transparent: true, depthTest: false, depthWrite: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: VERT,
    fragmentShader: /* glsl */`
      uniform sampler2D tex, tDepth; uniform vec2 small; uniform float near, far; varying vec2 vUv;
      float eye(vec2 uv) { float z = texture2D(tDepth, uv).x * 2.0 - 1.0; return 2.0 * near * far / (far + near - z * (far - near)); }
      void main() {
        // from the small picture, taking only neighbours that lie at about the same depth: no halo round edges
        vec2 at = vUv * small - 0.5;
        float here = eye(vUv), total = 0.0; vec4 sum = vec4(0.0);
        for (int i = 0; i < 16; i++) {
          vec2 texel = floor(at) + vec2(float(i & 3), float(i >> 2)) - 1.0, uv = (texel + 0.5) / small;
          vec2 away = (texel - at) / 1.8;
          float w = max(0.0, 1.0 - dot(away, away)) + 0.0005;
          w /= 1.0 + abs(eye(uv) - here) / (here * 0.02 + 0.3) * 8.0;
          sum += texture2D(tex, uv) * w; total += w;
        }
        gl_FragColor = sum / total;
      }`,
  }));
  const colour = new THREE.Color();
  lay.frustumCulled = false;
  lay.renderOrder = order;
  lay.visible = false;
  lay.onBeforeRender = (renderer) => {
    const w = Math.max(1, Math.round(res.x * scale)), h = Math.max(1, Math.round(res.y * scale));
    if (target.width !== w || target.height !== h) target.setSize(w, h);
    lay.material.uniforms.small.value.set(w, h);
    lay.material.uniformsNeedUpdate = true;
    marchUniforms.projInv.value.copy(camera.projectionMatrixInverse);
    marchUniforms.camWorld.value.copy(camera.matrixWorld);
    const before = renderer.getRenderTarget(), clear = renderer.autoClear, alpha = renderer.getClearAlpha();
    renderer.getClearColor(colour);
    renderer.setClearColor(0x000000, 0);
    renderer.autoClear = true;
    if (dirty) {
      dirty = false;
      renderer.setRenderTarget(poured);
      renderer.render(splatScene, camera);
      renderer.setRenderTarget(lit);
      renderer.render(lightScene, camera);
    }
    renderer.setRenderTarget(target);
    renderer.render(marchScene, camera);
    renderer.setRenderTarget(before);
    renderer.autoClear = clear;
    renderer.setClearColor(colour, alpha);
  };
  overlay.add(lay);

  /** a quantised cell, so that the grid does not swim as the box grows */
  const step = (v) => 0.4 * 1.12 ** Math.max(0, Math.ceil(Math.log(v / 0.4) / Math.log(1.12)));
  let last = '';

  /** items: {x, y, z, r, a, tone}[] of which the first n count */
  function build(items, n) {
    n = Math.min(n, MOST);
    let sig = 0, minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9, maxY = 4;
    for (let i = 0; i < n; i++) {
      const p = items[i];
      sig += p.x * 1.3 + p.y * 1.7 + p.z * 1.9 + p.a * 31 + p.r;
      minX = Math.min(minX, p.x - p.r); maxX = Math.max(maxX, p.x + p.r); minZ = Math.min(minZ, p.z - p.r); maxZ = Math.max(maxZ, p.z + p.r);
      maxY = Math.max(maxY, p.y + p.r * 0.85);
    }
    const key = `${n} ${sig} ${NX}`;
    lay.visible = n > 0;
    if (!n || key === last) return;
    last = key;
    const c = step((Math.max(maxX - minX, maxZ - minZ) + 6) / NX), cy = step((maxY + 3) / NY);
    const x0 = Math.floor(((minX + maxX) / 2 - (NX * c) / 2) / c) * c, z0 = Math.floor(((minZ + maxZ) / 2 - (NZ * c) / 2) / c) * c, y0 = -0.5;
    marchUniforms.boxMin.value.set(x0, y0, z0);
    marchUniforms.boxSize.value.set(NX * c, NY * cy, NZ * c);
    marchUniforms.cell.value = c;
    for (let i = 0; i < n; i++) {
      const p = items[i];
      at.array.set([p.x, p.y, p.z, p.r], i * 4);
      tq.array[i * 2] = p.a; tq.array[i * 2 + 1] = p.tone;
    }
    at.needsUpdate = tq.needsUpdate = true;
    at.clearUpdateRanges(); at.addUpdateRange(0, n * 4);
    tq.clearUpdateRanges(); tq.addUpdateRange(0, n * 2);
    splatGeo.instanceCount = n * NY;
    dirty = true;
  }

  return {
    build,
    noise,
    /** the shaders behind the picture that lies in the scene */
    async compile(renderer) { await Promise.all([[splatMesh, splatScene, poured], [lightMesh, lightScene, lit], [marchMesh, marchScene, target]].map(([m, scene, to]) => compileAll(renderer, [m], camera, scene, to))); },
    resize(v) { res.copy(v); },
    /** one parameter for the three steps: high (q 1), middle (0.6), low (0.35, a phone) */
    setQuality(q) {
      let [small, steps, across, up] = LEVELS[q > 0.75 ? 0 : q > 0.45 ? 1 : 2];
      scale = small;
      if (LIGHT.low) steps = Math.round(steps * 1.6); // a wider cloud, seen along the streets
      if (march.defines.STEPS !== steps) { march.defines.STEPS = steps; march.needsUpdate = true; }
      const nx = Math.round(dims[0] * across), ny = Math.round(dims[1] * up);
      if (nx !== NX || ny !== NY) allocate(nx, ny, nx);
      last = '';
    },
    time(t) { marchUniforms.time.value = t; },
    /** how far the bricks have come from where their house stood */
    drift(dx) { if (brick) marchUniforms.brickX.value.set(brick.x0 + dx, brick.x1 + dx); },
    hide() { lay.visible = false; last = ''; },
    /** no dust nearer to the lens than this */
    bare(d) { marchUniforms.bare.value = d; },
    /** 1: seen from far away against the sun, the cloud glows */
    glow(k) { marchUniforms.glow.value = k; dirty = true; },
  };
}
