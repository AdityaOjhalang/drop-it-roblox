// The dust and smoke of the charges: many small torn puffs that overlap to one body. Where each is, how large and how thick follows from its data
// and the moment of the run, in the shader; the processor only says which ones live and in which order (from far to near).
import * as THREE from 'three';

const MAX = 14000, WIDE = 5;
const WIND = [-1.25, 0.5]; // m/s, as in dust/plan.js

export function createSmoke({ overlay, camera, depth, sunDir, noise, grit, puffLights, pale }) {
  const data = new Float32Array(MAX * WIDE * 4), table = new THREE.DataTexture(data, WIDE, MAX, THREE.RGBAFormat, THREE.FloatType);
  table.needsUpdate = true;
  const quad = new THREE.InstancedBufferGeometry(), iId = new THREE.InstancedBufferAttribute(new Float32Array(MAX), 1);
  quad.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); quad.setIndex([0, 1, 2, 0, 2, 3]);
  iId.setUsage(THREE.DynamicDrawUsage); quad.setAttribute('iId', iId); quad.instanceCount = 0;
  const res = { value: new THREE.Vector2(1, 1) }, now = { value: 0 };
  const material = new THREE.ShaderMaterial({
    uniforms: { table: { value: table }, now, sun: { value: sunDir }, dustNoise: { value: noise }, gritNoise: { value: grit }, tDepth: { value: depth }, res, near: { value: camera.near }, far: { value: camera.far },
      pale: { value: new THREE.Color(pale) }, dark: { value: new THREE.Color('#5d544b') }, uBlastPos: { value: puffLights.uBlastPos }, uBlastCol: { value: puffLights.uBlastCol } },
    transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: /* glsl */`
      attribute float iId; uniform highp sampler2D table; uniform float now; uniform vec3 sun, pale, dark; uniform vec4 uBlastPos[4]; uniform vec3 uBlastCol[4];
      varying vec2 vP; varying float vZ, vR, vAlpha, vSeed, vLit, vAge, vFlash, vHigh; varying vec3 vTint, vHot, vSun, vUp;
      void main() {
        int id = int(iId + 0.5);
        vec4 a = texelFetch(table, ivec2(0, id), 0), b = texelFetch(table, ivec2(1, id), 0), c = texelFetch(table, ivec2(2, id), 0), d = texelFetch(table, ivec2(3, id), 0), m = texelFetch(table, ivec2(4, id), 0);
        float age = max(0.0, now - a.w), u = age / c.z, out1 = 1.0 - exp(-age / b.w);
        vec3 p = a.xyz + b.xyz * b.w * (out1 + 0.10 * (1.0 - exp(-age / 1.5)));
        float slow = age - 0.9 * (1.0 - exp(-age / 0.9)); // the wind takes it only when it has lost its speed
        p += vec3(${WIND[0].toFixed(2)}, 0.0, ${WIND[1].toFixed(2)}) * slow; p.y -= d.z * slow;
        float R = c.x + (c.y - c.x) * (1.0 - exp(-age / 0.17)) + c.y * 0.42 * (1.0 - exp(-age / 2.6)) * step(0.0, d.x);
        p += 0.22 * R * vec3(sin(c.w * 40.0 + age * 1.1), sin(c.w * 70.0 + age * 0.9), sin(c.w * 90.0 + age * 1.3)) * min(1.0, age * 2.0);
        float low = m.y < -100.0 ? m.x : 0.0, high = 1.0 - 0.72 * low; // dust that runs along the ground or a ledge is a flat sheet, no ball
        if (p.y < R * 0.42 * high && d.x >= 0.0) p.y = mix(p.y, R * 0.42 * high, 0.85);
        vFlash = d.x < 0.0 ? 1.0 : 0.0; vSeed = c.w; vAge = age; vR = R;
        vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]), eye = normalize(cameraPosition - p);
        // it lies along its way, and is drawn out while it is fast
        float speed = length(b.xyz) * exp(-age / b.w); vec2 way = vec2(dot(b.xyz, right), dot(b.xyz, up)); float side = length(way) / max(0.001, length(b.xyz));
        way = length(way) > 0.001 ? normalize(way) : vec2(1.0, 0.0);
        float turn = (c.w - 0.5) * 2.2 * (1.0 - side) + (c.w - 0.5) * 0.5; way = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * way;
        if (low > 0.0) way = normalize(vec2(1.0, 0.12 * (c.w - 0.5)));
        float longer = 1.0 + 1.3 * low + min(2.2, speed * 0.075) * side;
        vec3 ax = (right * way.x + up * way.y), ay = (up * way.x - right * way.y);
        vec4 mv = viewMatrix * vec4(p + ax * position.x * R * longer + ay * position.y * R * high, 1.0);
        gl_Position = projectionMatrix * mv; vZ = -mv.z; vP = position.xy;
        vSun = vec3(dot(sun, ax), dot(sun, ay), dot(sun, eye)); vUp = vec3(ax.y, ay.y, eye.y);
        float thin = pow(clamp(c.x / R + 0.55, 0.0, 1.0), 0.7); // the same dust in more room
        vAlpha = d.y * smoothstep(0.0, 0.03, age) * (1.0 - smoothstep(0.25, 1.0, u)) * mix(1.0, thin, 0.5);
        if (vFlash > 0.5) vAlpha = d.y * exp(-age * 21.0);
        // the side of the cloud that looks at the sun is bright, the other lies in its shadow
        vec3 off = p - (m.xyz + b.xyz * b.w * 0.45 * out1 + vec3(${WIND[0].toFixed(2)}, -0.4, ${WIND[1].toFixed(2)}) * slow);
        vLit = d.w * (m.y > -100.0 ? clamp(0.7 + dot(off, sun) / (1.2 + R * 1.6), 0.35, 1.15) : 1.0);
        vTint = mix(pale, dark, d.x * (0.45 + 0.55 * exp(-age / 1.3)));
        // the fire inside: white, then orange, then only a red glimmer behind the smoke
        float ca = now - m.w, l = distance(p, m.xyz);
        vHot = ca > 0.0 && ca < 0.9 ? exp(-l * l / 16.0) * (vec3(9.0, 5.2, 1.7) * exp(-ca / 0.05) + vec3(1.9, 0.62, 0.09) * exp(-ca / 0.2)) : vec3(0.0);
        for (int i = 0; i < 4; i++) { float q = max(0.0, 1.0 - distance(uBlastPos[i].xyz, p) / max(1.0, uBlastPos[i].w)); vHot += uBlastCol[i] * q * q * q * 0.35 * vTint; }
        vHigh = low;
      }`,
    fragmentShader: /* glsl */`
      precision highp sampler3D;
      uniform sampler3D dustNoise, gritNoise; uniform sampler2D tDepth; uniform vec2 res; uniform float near, far;
      varying vec2 vP; varying float vZ, vR, vAlpha, vSeed, vLit, vAge, vFlash, vHigh; varying vec3 vTint, vHot, vSun, vUp;
      float eyeZ() { float z = texture2D(tDepth, gl_FragCoord.xy / res).x * 2.0 - 1.0; return 2.0 * near * far / (far + near - z * (far - near)); }
      void main() {
        float rr = dot(vP, vP); if (rr > 1.0) discard;
        float gap = eyeZ() - vZ;
        if (vFlash > 0.5) {
          float a = atan(vP.y, vP.x), g = texture(gritNoise, vec3(vP * 0.5 + vSeed * 7.0, vSeed)).r;
          float body = exp(-rr * 9.0 * (0.4 + 1.5 * g)) * 3.4 + exp(-sqrt(rr) * 5.0) * 0.5; body *= smoothstep(1.0, 0.3, sqrt(rr)) * smoothstep(-vR * 0.9, vR * 0.4, gap) * mix(0.06, 1.0, smoothstep(2.0, 9.0, vZ)); // a lens right at it sees fire, not a white picture
          gl_FragColor = vec4(mix(vec3(1.0, 0.58, 0.2), vec3(1.0, 0.92, 0.72), clamp(body * 0.7, 0.0, 1.0)) * body * vAlpha * 5.0, 0.0);
          return;
        }
        float soft = clamp(gap / (vR * 0.7) + 0.12, 0.0, 1.0) * smoothstep(1.0 + 7.0 * vHigh, 6.0 + 26.0 * vHigh, vZ);
        if (soft * vAlpha < 0.006) discard;
        float nz = sqrt(1.0 - rr); vec3 n = vec3(vP, nz);
        vec3 q = n * (0.20 + 0.035 * vR) + vSeed * vec3(17.3, 9.1, 5.7) + vec3(0.0, 0.0, vAge * 0.05);
        float grain = texture(gritNoise, q * 1.7).r;
        vec3 w = q + (grain - 0.5) * 0.05;
        float big = texture(dustNoise, w).r, lump = big * 0.6 + texture(dustNoise, w * 2.3).r * 0.4;
        float sunLump = texture(dustNoise, w + vSun * 0.055).r * 0.6 + texture(dustNoise, w * 2.3 + vSun * 0.10).r * 0.4;
        // threads along its way (vP.x), torn finest at the rim and at the tip
        float thread = texture(gritNoise, vec3(vP.x * 0.16 + vSeed * 3.0, vP.y * 0.85 + vSeed * 11.0, vSeed * 5.0)).r * 0.6 + texture(gritNoise, vec3(vP.x * 0.5, vP.y * 2.1 + vSeed * 7.0, vSeed * 9.0)).r * 0.4;
        float body = (1.0 - rr) * 1.2 + (lump - 0.5) * 0.8 + (grain - 0.5) * 0.9 + (thread - 0.5) * mix(0.9, 1.9, rr);
        float a = smoothstep(0.36, 1.08, body) * smoothstep(1.0, 0.7, rr) * vAlpha * soft;
        if (a < 0.004) discard;
        float round = clamp(dot(n, vSun) * 0.5 + 0.5, 0.0, 1.0), relief = clamp(0.62 + (lump - sunLump) * 2.4 + (grain - 0.5) * 0.7, 0.1, 1.5);
        // light goes from grain to grain: the side away from the sun is grey, not black, and what is thin glows when the sun stands behind it
        float thin = 1.0 - smoothstep(0.1, 0.85, a / max(0.05, vAlpha)), against = max(0.0, -vSun.z);
        vec3 light = vec3(1.0, 0.94, 0.87) * 2.0 * vLit * mix(round, relief * round, 0.7) + vec3(0.60, 0.55, 0.49) * (0.85 + 0.15 * dot(n, vUp)) * (0.75 + 0.45 * lump) + vec3(0.94, 0.89, 0.83) * against * (0.3 + 0.8 * thin);
        vec3 hot = vHot * mix(0.15, 1.7, smoothstep(0.62, 0.3, lump + (grain - 0.5) * 0.6));
        gl_FragColor = vec4((vTint * light + hot) * a, a);
      }`,
  });
  const mesh = new THREE.Mesh(quad, material);
  mesh.frustumCulled = false; mesh.renderOrder = 7; overlay.add(mesh);

  let list = [], share = 1;
  const keys = new Float32Array(MAX), ids = new Uint16Array(MAX), look = new THREE.Vector3(), BINS = 512, count = new Uint32Array(BINS + 1);
  return {
    /** before the plunger: all the data goes to the card once */
    load(puffs) {
      list = puffs.slice(0, MAX);
      list.forEach((p, i) => data.set([p.x, p.y, p.z, p.t0, p.vx, p.vy, p.vz, p.tau, p.r0, p.r1, p.life, p.seed, p.tone, p.alpha, p.sink, p.lit, p.mx, p.my, p.mz, p.tc], i * WIDE * 4));
      table.needsUpdate = true;
      quad.instanceCount = 0;
    },
    show(t) {
      now.value = t;
      camera.getWorldDirection(look);
      const { x: cx, y: cy, z: cz } = camera.position, grow = share;
      let n = 0, lo = 1e9, hi = -1e9;
      for (let i = 0; i < list.length; i++) {
        const p = list[i], age = t - p.t0;
        if (age < 0 || age >= p.life || p.rank > grow) continue;
        const o = p.tau * (1 - Math.exp(-age / p.tau)), k = (p.x + p.vx * o - cx) * look.x + (p.y + p.vy * o - cy) * look.y + (p.z + p.vz * o - cz) * look.z - (p.tone < 0 ? 1 : 0);
        if (k < -4) continue;
        keys[n] = k; ids[n++] = i; if (k < lo) lo = k; if (k > hi) hi = k;
      }
      // into bins, from far to near
      const f = (BINS - 1) / Math.max(0.01, hi - lo), a = iId.array;
      count.fill(0);
      for (let i = 0; i < n; i++) count[((hi - keys[i]) * f | 0) + 1]++;
      for (let i = 0; i < BINS; i++) count[i + 1] += count[i];
      for (let i = 0; i < n; i++) a[count[(hi - keys[i]) * f | 0]++] = ids[i];
      quad.instanceCount = n;
      if (n) { iId.clearUpdateRanges(); iId.addUpdateRange(0, n); iId.needsUpdate = true; }
    },
    hide() { quad.instanceCount = 0; },
    warm() { quad.instanceCount = 1; },
    setQuality(q) { share = q > 0.75 ? 1 : q > 0.45 ? 0.62 : 0.36; },
    resize(v) { res.value.copy(v); },
  };
}
