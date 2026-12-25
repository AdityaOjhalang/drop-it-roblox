// All dust is one body of density, not a heap of pictures: the particles are poured into a coarse grid each frame,
// the grid carries how much sun and sky reaches each place, and a ray through it (half size) adds the fine, turning
// detail from a small noise block. So no single puff has an outline, and dust meets ground and houses softly.
import * as THREE from 'three';
import { seeded } from '../geo.js';

const KAPPA = 1.5; // how thick the dust is, per metre at density 1

/** 64 x 64 x 64, repeating: r = billows (round lumps), g b a = soft noise for bending */
function noiseBlock() {
  const S = 64, r = seeded(23), data = new Uint8Array(S * S * S * 4);
  const worley = (cells) => {
    const pts = Array.from({ length: cells ** 3 * 3 }, () => r()), w = S / cells, out = new Float32Array(S * S * S);
    for (let z = 0, o = 0; z < S; z++) for (let y = 0; y < S; y++) for (let x = 0; x < S; x++, o++) {
      const px = x / w, py = y / w, pz = z / w, ix = px | 0, iy = py | 0, iz = pz | 0;
      let best = 9;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
        const i = (((ix + a + cells) % cells) + (((iy + b + cells) % cells) + ((iz + c + cells) % cells) * cells) * cells) * 3;
        const dx = ix + a + pts[i] - px, dy = iy + b + pts[i + 1] - py, dz = iz + c + pts[i + 2] - pz, d = dx * dx + dy * dy + dz * dz;
        if (d < best) best = d;
      }
      out[o] = Math.max(0, 1 - Math.sqrt(best));
    }
    return out;
  };
  const a = worley(4), b = worley(8), c = worley(16);
  for (let o = 0; o < S * S * S; o++) data[o * 4] = Math.min(255, (a[o] * 0.55 + b[o] * 0.3 + c[o] * 0.15) * 330);
  const n = S * S * S;
  for (let o = 0; o < n; o++) {
    for (const [ch, off] of [[1, 0], [2, 21 + 37 * S + 11 * S * S], [3, 43 + 13 * S + 51 * S * S]]) {
      const q = (o + off) % n;
      data[o * 4 + ch] = Math.min(255, (a[q] * 0.7 + b[q] * 0.3) * 330);
    }
  }
  const t = new THREE.Data3DTexture(data, S, S, S);
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

export function createDustVolume({ overlay, camera, depth, sunDir, blastPos, blastCol, pale, smoke, dims = [96, 32], order = 5, roll = 6 }) {
  const sun = sunDir.clone().normalize();
  const noise = noiseBlock();
  let NX = dims[0], NY = dims[1], NZ = dims[0], dens, tone, column, above, tex;
  const marchUniforms = {
    grid: { value: null }, noise: { value: noise }, tDepth: { value: depth }, boxMin: { value: new THREE.Vector3() }, boxSize: { value: new THREE.Vector3(1, 1, 1) },
    projInv: { value: new THREE.Matrix4() }, camWorld: { value: new THREE.Matrix4() }, sun: { value: sun }, time: { value: 0 }, cell: { value: 1 },
    pale: { value: new THREE.Color(pale) }, smoke: { value: new THREE.Color(smoke) }, uBlastPos: { value: blastPos }, uBlastCol: { value: blastCol },
    near: { value: camera.near }, far: { value: camera.far }, roll: { value: roll },
  };
  function allocate(nx, ny, nz) {
    NX = nx; NY = ny; NZ = nz;
    const n = nx * ny * nz;
    dens = new Float32Array(n); tone = new Float32Array(n); column = new Float32Array(nx * nz); above = [new Float32Array(nx * nz), new Float32Array(nx * nz)];
    tex?.dispose();
    tex = new THREE.Data3DTexture(new Uint8Array(n * 4), nx, ny, nz);
    tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearFilter;
    marchUniforms.grid.value = tex;
  }
  allocate(NX, NY, NZ);

  const quad = new THREE.BufferGeometry();
  quad.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const VERT = 'varying vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  const march = new THREE.ShaderMaterial({
    uniforms: marchUniforms, defines: { STEPS: 68 }, depthTest: false, depthWrite: false, vertexShader: VERT,
    fragmentShader: /* glsl */`
      precision highp sampler3D;
      uniform sampler3D grid, noise; uniform sampler2D tDepth; uniform vec3 boxMin, boxSize, sun, pale, smoke; uniform mat4 projInv, camWorld;
      uniform float time, cell, near, far, roll; uniform vec4 uBlastPos[4]; uniform vec3 uBlastCol[4];
      varying vec2 vUv;
      void main() {
        vec4 v = projInv * vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
        vec3 dirView = normalize(v.xyz / v.w), rd = mat3(camWorld) * dirView, ro = camWorld[3].xyz;
        vec3 inv = 1.0 / rd, a = (boxMin - ro) * inv, b = (boxMin + boxSize - ro) * inv, lo = min(a, b), hi = max(a, b);
        float t0 = max(max(lo.x, max(lo.y, lo.z)), 1.0), t1 = min(hi.x, min(hi.y, hi.z));
        float z = texture2D(tDepth, vUv).x * 2.0 - 1.0;
        t1 = min(t1, 2.0 * near * far / (far + near - z * (far - near)) / -dirView.z);
        if (t1 <= t0) { gl_FragColor = vec4(0.0); return; }
        float dt = max(cell * 0.45, (t1 - t0) / float(STEPS));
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
          vec4 bend = texture(noise, q * (0.042 / fine));
          vec3 pw = p + (bend.gba - 0.42) * (2.2 * fine);
          vec3 uvw = (pw - boxMin) / boxSize;
          vec4 g = texture(grid, uvw);
          if (g.r > 0.004) {
            vec3 s = (q + bend.gba * 2.0) / fine;
            float big = texture(noise, s * 0.062).r, small = texture(noise, s * 0.17 + bend.bga * 0.12).r;
            float lumps = big * 0.76 + small * 0.24;
            // lumps cut into the mass from outside: thick places stay full, thin places break into wisps
            float body = g.r * 2.4;
            float high = smoothstep(roll * 0.7, roll * 1.6 + 0.01, p.y + (bend.r - 0.4) * 5.0);
            float d = clamp((body - (1.0 - lumps) * 1.45) * mix(5.5, 2.6, high), 0.0, 2.0) * min(1.0, body * 1.8) + body * 0.1;
            if (d > 0.003) {
              vec3 toSun = sun * (1.3 * fine);
              vec3 sSun = s + sun * 1.1;
              float lumpsSun = texture(noise, sSun * 0.062).r * 0.76 + texture(noise, sSun * 0.17 + bend.bga * 0.12).r * 0.24;
              float outer = texture(grid, (pw + toSun * 2.4 - boxMin) / boxSize).r;
              // relief: brighter where the dust thins towards the sun
              float relief = clamp(0.55 + (lumps - lumpsSun) * 3.8 + (g.r - outer) * 2.3, 0.0, 1.4);
              float direct = (0.04 + 0.96 * g.g) * relief;
              vec3 light = vec3(1.0, 0.93, 0.83) * direct * 2.25
                + mix(vec3(0.14, 0.13, 0.125), vec3(0.4, 0.45, 0.55), clamp(uvw.y * 1.6 + 0.2, 0.0, 1.0)) * (0.25 + 0.75 * g.b) * (0.55 + 0.6 * lumps);
              // against the sun the thin edge glows
              light += vec3(1.0, 0.82, 0.55) * behind * (1.0 - smoothstep(0.0, 0.9, body)) * 2.4 * (0.3 + g.g);
              for (int k = 0; k < 4; k++) {
                float reach = max(1.0, uBlastPos[k].w), f = max(0.0, 1.0 - distance(uBlastPos[k].xyz, p) / reach);
                light += uBlastCol[k] * f * f * 1.2;
              }
              vec3 col = mix(pale * mix(1.08, 0.88, high), smoke, clamp(g.a * 1.15 + (bend.g - 0.45) * g.a, 0.0, 1.0)) * light;
              float alpha = 1.0 - exp(-d * ${KAPPA.toFixed(2)} * dt);
              sum += through * alpha * col;
              through *= 1.0 - alpha;
            }
            t += dt;
          } else t += dt * 1.6;
        }
        gl_FragColor = vec4(sum, 1.0 - through);
      }`,
  });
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
    const before = renderer.getRenderTarget(), clear = renderer.autoClear;
    renderer.setRenderTarget(target);
    renderer.autoClear = true;
    renderer.render(marchScene, camera);
    renderer.setRenderTarget(before);
    renderer.autoClear = clear;
  };
  overlay.add(lay);

  /** a quantised cell, so that the grid does not swim as the box grows */
  const step = (v) => 0.4 * 1.12 ** Math.max(0, Math.ceil(Math.log(v / 0.4) / Math.log(1.12)));
  let last = '';

  /** items: {x, y, z, r, a, tone}[] of which the first n count */
  function build(items, n) {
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
    dens.fill(0); tone.fill(0);
    const dx2 = new Float32Array(NX);
    for (let q = 0; q < n; q++) {
      const p = items[q], rx = Math.max(p.r, c * 1.2), ry = Math.max(p.r * 0.8, cy * 1.2);
      const weight = p.a * 0.5 * Math.min(1, p.r / rx) * Math.min(1, (p.r * 0.8) / ry);
      const i0 = Math.max(1, Math.ceil((p.x - rx - x0) / c - 0.5)), i1 = Math.min(NX - 2, Math.floor((p.x + rx - x0) / c - 0.5));
      const j0 = Math.max(0, Math.ceil((p.y - ry - y0) / cy - 0.5)), j1 = Math.min(NY - 2, Math.floor((p.y + ry - y0) / cy - 0.5));
      const k0 = Math.max(1, Math.ceil((p.z - rx - z0) / c - 0.5)), k1 = Math.min(NZ - 2, Math.floor((p.z + rx - z0) / c - 0.5));
      for (let i = i0; i <= i1; i++) dx2[i] = ((x0 + (i + 0.5) * c - p.x) / rx) ** 2;
      for (let k = k0; k <= k1; k++) {
        const dz = ((z0 + (k + 0.5) * c - p.z) / rx) ** 2;
        for (let j = j0; j <= j1; j++) {
          const rest = 1 - dz - ((y0 + (j + 0.5) * cy - p.y) / ry) ** 2;
          if (rest <= 0) continue;
          let o = i0 + NX * (j + NY * k);
          for (let i = i0; i <= i1; i++, o++) {
            const f = rest - dx2[i];
            if (f <= 0) continue;
            const w = weight * f * (2 - f);
            dens[o] += w; tone[o] += w * p.tone;
          }
        }
      }
    }
    // from the top down: how much dust lies towards the sun and straight above
    const data = tex.image.data, ox = (sun.x / sun.y) * (cy / c), oz = (sun.z / sun.y) * (cy / c), path = cy / sun.y;
    const sx = Math.floor(ox), sz = Math.floor(oz), fx = ox - sx, fz = oz - sz;
    let [up, now] = above;
    up.fill(0); column.fill(0);
    for (let j = NY - 1; j >= 0; j--) {
      for (let k = 0; k < NZ; k++) for (let i = 0; i < NX; i++) {
        const o = i + NX * (j + NY * k), col = i + NX * k, d = dens[o];
        const a = i + sx, b = k + sz;
        let s = 0;
        if (a >= 0 && b >= 0 && a < NX - 1 && b < NZ - 1) {
          const u = a + NX * b;
          s = (up[u] * (1 - fx) + up[u + 1] * fx) * (1 - fz) + (up[u + NX] * (1 - fx) + up[u + NX + 1] * fx) * fz;
        }
        now[col] = s + d * path;
        const sunLeft = Math.exp(-(s + d * path * 0.5) * 0.8), skyLeft = Math.exp(-column[col] * 0.3);
        column[col] += d * cy;
        const m = o * 4;
        data[m] = d >= 1 ? 255 : d * 255;
        data[m + 1] = sunLeft * 255;
        data[m + 2] = skyLeft * 255;
        data[m + 3] = d > 1e-4 ? (tone[o] / d) * 255 : 0;
      }
      [up, now] = [now, up];
    }
    tex.needsUpdate = true;
  }

  return {
    build,
    noise,
    resize(v) { res.copy(v); },
    setQuality(q) {
      const light = q < 0.5;
      scale = light ? 0.34 : 0.5;
      const steps = light ? 40 : 68;
      if (march.defines.STEPS !== steps) { march.defines.STEPS = steps; march.needsUpdate = true; }
      const [nx, ny] = light ? [Math.round(dims[0] * 2 / 3), Math.round(dims[1] * 3 / 4)] : dims;
      if (nx !== NX) allocate(nx, ny, nx);
      last = '';
    },
    time(t) { marchUniforms.time.value = t; },
    hide() { lay.visible = false; last = ''; },
  };
}
