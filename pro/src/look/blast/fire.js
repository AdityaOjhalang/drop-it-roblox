// The fireballs of the charges. Each is a real body, not a picture: a ray goes through a heap of round lobes whose skin is torn by noise. Inside it is
// white-yellow, the folds are dark orange, and it cools from the outside in until the same cloud is brown-grey dust that the sun lights and the wind takes.
// Where each ball is, how large and how hot follows from its data and the moment of the run, in the shader: slow motion and jumps show the same.
import * as THREE from 'three';

const MAX = 700, WIDE = 4, LOBES = 6;
const WIND = [-1.25, 0.5]; // m/s, as in dust/plan.js
const STEPS = [34, 22, 14];

export function createFire({ overlay, camera, depth, sunDir, noise, grit, puffLights }) {
  const data = new Float32Array(MAX * WIDE * 4), table = new THREE.DataTexture(data, WIDE, MAX, THREE.RGBAFormat, THREE.FloatType);
  table.needsUpdate = true;
  const quad = new THREE.InstancedBufferGeometry(), iId = new THREE.InstancedBufferAttribute(new Float32Array(MAX), 1);
  quad.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); quad.setIndex([0, 1, 2, 0, 2, 3]);
  iId.setUsage(THREE.DynamicDrawUsage); quad.setAttribute('iId', iId); quad.instanceCount = 0;
  const now = { value: 0 }, res = { value: new THREE.Vector2(1, 1) };
  const material = new THREE.ShaderMaterial({
    defines: { STEPS: STEPS[0] },
    uniforms: { table: { value: table }, now, res, sun: { value: sunDir }, dustNoise: { value: noise }, gritNoise: { value: grit }, tDepth: { value: depth }, near: { value: camera.near }, far: { value: camera.far },
      uBlastPos: { value: puffLights.uBlastPos }, uBlastCol: { value: puffLights.uBlastCol } },
    transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: /* glsl */`
      attribute float iId; uniform highp sampler2D table; uniform float now;
      flat varying vec4 vBall, vHeat, vMore, vLobe[${LOBES}]; flat varying float vFar; flat varying vec2 vKind; varying vec3 vAt;
      float h(float n) { return fract(sin(n * 78.233) * 43758.5453); }
      void main() {
        int id = int(iId + 0.5);
        // place, start | way it is thrown (m) , lit | size, seconds of fire, of dust, own number | how much it rises, how thick the dust stays, wide, tongue (from 2 on: no fire but the dark smoke that rolls out of it)
        vec4 a = texelFetch(table, ivec2(0, id), 0), b = texelFetch(table, ivec2(1, id), 0), c = texelFetch(table, ivec2(2, id), 0), d = texelFetch(table, ivec2(3, id), 0);
        vKind = vec2(step(1.5, d.w), 0.0); d.w -= 2.0 * vKind.x; vKind.y = d.w;
        float age = max(0.0, now - a.w), out1 = 1.0 - exp(-age / (0.055 + 0.006 * c.x)), old = 1.0 - exp(-age / 1.4), slow = age - 1.1 * (1.0 - exp(-age / 1.1));
        float eyeFar = smoothstep(260.0, 520.0, distance(cameraPosition, a.xyz)); // from far away it is a point with a glow: a little larger, so that it is seen
        float R = c.x * (1.0 + 0.45 * eyeFar) * (0.22 + 0.78 * out1) * (1.0 + 0.55 * old) * (1.0 + 0.95 * vKind.x * (1.0 - exp(-age / 1.6))); // the dark smoke grows on until its balls are one trail
        vec3 p = a.xyz + b.xyz * (1.0 - exp(-age / 0.13)) * (1.0 + 0.25 * old) + vec3(${WIND[0].toFixed(2)}, 0.0, ${WIND[1].toFixed(2)}) * slow * (1.0 + 1.2 * vKind.x);
        p.y += c.x * 0.42 * old * d.x;
        float toEye = max(1.0, distance(cameraPosition, p));
        float cool = age / c.y, hot = exp(-pow(cool, 1.5) * 1.25);
        vFar = eyeFar; vBall = vec4(p, R); vHeat = vec4(age, hot, c.w, clamp(age / c.z, 0.0, 1.0)); vMore = vec4(d.x, d.y, b.w, cool);
        // lobes: more of them away from the wall and to the sides
        vec3 n = normalize(b.xyz + vec3(1e-4));
        for (int i = 0; i < ${LOBES}; i++) {
          float k = float(i) + c.w * 37.0, z = h(k) * 2.0 - 1.0, w = h(k + 0.31) * 6.2832; vec3 e = vec3(sqrt(1.0 - z * z) * vec2(cos(w), sin(w)), z).xzy;
          e -= n * min(0.0, dot(e, n)) * 1.1; e.xz *= d.z;
          float far1 = 0.36 + 0.36 * h(k + 0.77);
          vLobe[i] = mix(vec4(e * far1 * (0.7 + 0.3 * out1), 0.26 + 0.26 * h(k + 0.53)), vec4(n * (float(i) * 0.36 - 0.85) + e * (0.10 + 0.05 * float(i)), (0.40 - 0.035 * float(i)) * (0.75 + 0.5 * h(k + 0.53))), d.w); // d.w: a tongue out of a window
        }
        vLobe[0] = mix(vec4(0.0, 0.0, 0.0, 0.50), vec4(n * -0.85, 0.34), d.w);
        // the glow round it needs more room than the ball
        float room = mix(1.5, 2.7 + 2.6 * eyeFar, smoothstep(0.02, 0.2, hot)), gone = step(c.z, age);
        vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
        float wide = R * room * toEye / sqrt(max(toEye * toEye * 0.12, toEye * toEye - R * R * 1.7));
        vAt = p + (right * position.x + up * position.y) * wide;
        gl_Position = gone > 0.5 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(vAt, 1.0);
      }`,
    fragmentShader: /* glsl */`
      precision highp sampler3D;
      uniform sampler3D dustNoise, gritNoise; uniform sampler2D tDepth; uniform vec2 res; uniform float near, far; uniform vec3 sun; uniform vec4 uBlastPos[4]; uniform vec3 uBlastCol[4];
      flat varying vec4 vBall, vHeat, vMore, vLobe[${LOBES}]; flat varying float vFar; flat varying vec2 vKind; varying vec3 vAt;
      float eyeZ() { float z = texture2D(tDepth, gl_FragCoord.xy / res).x * 2.0 - 1.0; return 2.0 * near * far / (far + near - z * (far - near)); }
      float heap(vec3 p) { // the lobes, melted together a little
        float s = 9.0; for (int i = 0; i < ${LOBES}; i++) { float l = length(p - vLobe[i].xyz) - vLobe[i].w, k = max(0.10 - abs(s - l), 0.0); s = min(s, l) - k * k * 2.5; } return s; }
      // colour of the glow: dark red, orange, yellow, white
      vec3 ramp(float t) {
        vec3 c = mix(vec3(0.0), vec3(0.34, 0.045, 0.004), smoothstep(0.10, 0.30, t));
        c = mix(c, vec3(1.55, 0.36, 0.015), smoothstep(0.26, 0.52, t)); c = mix(c, vec3(2.3, 0.64, 0.02), smoothstep(0.50, 0.98, t));
        c = mix(c, vec3(6.4, 3.4, 0.5), smoothstep(1.0, 1.5, t)); return mix(c, vec3(13.0, 11.0, 6.5), smoothstep(1.4, 2.2, t)); }
      void main() {
        vec3 ro = (cameraPosition - vBall.xyz) / vBall.w, rd = normalize(vAt - cameraPosition);
        float age = vHeat.x, hot = vHeat.y, seed = vHeat.z, life = vHeat.w, cool = vMore.w;
        float mid = -dot(ro, rd), miss2 = dot(ro, ro) - mid * mid, sceneT = eyeZ() / max(0.05, dot(rd, -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]))) / vBall.w;
        vec3 sum = vec3(0.0); float through = 1.0;
        float big1 = max(smoothstep(2.4, 6.0, vBall.w) * (1.0 - vFar), smoothstep(5.0, 2.0, length(ro))); // a large ball, or one right before the eye, shows its folds instead of one bright area
        const float ROOM = 1.45;
        if (miss2 < ROOM * ROOM) {
          float half1 = sqrt(ROOM * ROOM - miss2), t0 = max(mid - half1, 1.0 / vBall.w), t1 = min(mid + half1, sceneT), dt = 2.0 * ROOM / float(STEPS);
          float turn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
          float t = t0 + dt * turn, f = 0.27 * pow(max(1.0, vBall.w / 6.0), 0.35), roll = 0.55 * (1.0 - exp(-age * 1.1)) + 0.03 * age;
          vec3 own = vec3(seed * 17.3, seed * 9.1, seed * 5.7);
          float old2 = vKind.x * smoothstep(0.2, 2.2, age), soft = mix(mix(0.07, 0.6, smoothstep(0.6, 3.0, cool)), 1.1, old2), gnaw = 0.75 * smoothstep(0.25, 1.0, life), dense = mix(15.0, 5.0, smoothstep(0.8, 3.0, cool)) * mix(1.0, vMore.y, smoothstep(0.6, 1.6, cool)) * (1.0 - smoothstep(0.75, 1.0, life)) * (1.0 - 0.55 * old2);
          float heat0 = mix(1.16, 0.64, big1) * hot + 0.9 * exp(-age / 0.06), core = (1.0 - vKind.x) * (1.6 * exp(-miss2 * mix(6.0, 9.0, vKind.y)) * exp(-pow(cool, 1.4) * 3.2) - 0.24 * smoothstep(0.25, 0.9, miss2) * hot), smoky = smoothstep(0.35, 1.5, cool);
          for (int i = 0; i < STEPS; i++) {
            if (t > t1 || through < 0.03) break;
            vec3 p = ro + rd * t;
            float s = heap(p);
            if (s > 0.52) { t += max(dt, s - 0.42); continue; }
            // the folds run outward with the ball and turn over
            vec3 q = p * (f * (1.0 - 0.16 * roll)) + own - vec3(0.0, roll * 0.22, 0.0);
            vec4 big = texture(dustNoise, q); vec3 q2 = q * 2.35 + (big.gba - 0.45) * 0.35 - vec3(0.0, roll * 0.3, 0.0);
            float mid2 = texture(dustNoise, q2).r, fine = texture(gritNoise, q * 5.3 + (big.gba - 0.45) * 0.5).r;
            float lumps = (big.r - 0.52) * 0.62 + (mid2 - 0.5) * 0.30 + (fine - 0.5) * 0.17;
            float skin = s - lumps + gnaw;
            if (skin < 0.0) {
              float body = smoothstep(0.0, -soft, skin), alpha = 1.0 - exp(-body * dense * dt);
              // hot inside and on the round heads, cold in the folds and, more and more, on the skin
              float heat = heat0 * (0.50 + 1.55 * clamp(-skin, 0.0, 0.6)) + ((mid2 - 0.5) * 0.85 + (big.r - 0.5) * 0.55 + (fine - 0.5) * 0.45) * (0.95 + 0.55 * big1 + 0.15 * smoothstep(0.05, 0.6, cool)) * smoothstep(0.02, 0.2, hot) - 0.22 * smoky + core * smoothstep(0.0, 0.12, -skin + 0.05);
              vec3 glow = ramp(heat);
              // as dust: brown and dark where it has just burnt, then the warm grey of the concrete
              vec3 col = vec3(0.0);
              if (heat < 0.75) {
                vec3 tint = mix(mix(vec3(0.085, 0.058, 0.042), vec3(0.335, 0.295, 0.25), smoothstep(0.9, 4.5, cool)), vec3(0.055, 0.043, 0.035), vKind.x * (1.0 - 0.85 * smoothstep(0.8, 4.0, age))) * (0.75 + 0.5 * fine);
                vec3 ps = p + sun * 0.26; float shade = heap(ps) - ((texture(dustNoise, q + sun * 0.26 * f).r - 0.52) * 0.62 + (mid2 - 0.5) * 0.15) + gnaw;
                float day = clamp(0.62 + shade * 2.2, 0.04, 1.0) * vMore.z;
                vec3 light = vec3(1.0, 0.915, 0.81) * mix(1.3, 2.5, smoothstep(0.4, 1.5, cool)) * day + mix(vec3(0.36, 0.31, 0.27), vec3(0.50, 0.53, 0.58), clamp(p.y * 0.6 + 0.5, 0.0, 1.0)) * (0.65 + 0.5 * mid2);
                vec3 w = vBall.xyz + p * vBall.w;
                for (int k = 0; k < 4; k++) { float g = max(0.0, 1.0 - distance(uBlastPos[k].xyz, w) / max(1.0, uBlastPos[k].w)); light += uBlastCol[k] * g * g * mix(0.12, 0.7, smoothstep(0.5, 1.6, cool)); }
                col = tint * light;
              }
              sum += through * alpha * (col + glow); through *= 1.0 - alpha;
              t += dt * 0.8;
            } else t += max(dt * 0.7, skin * 0.55);
          }
        }
        // the light in the air round it
        float r = sqrt(max(0.0, miss2)), front = smoothstep(-0.9, 0.5, sceneT - mid);
        float halo = hot * hot * exp(-max(0.0, r - 0.55) * mix(2.3, 1.15, vFar)) * smoothstep(2.65 + 2.5 * vFar, 1.2, r) * front;
        sum += vec3(1.0, 0.42, 0.08) * halo * mix(0.22 - 0.19 * big1, 0.75, vFar) * through;
        if (through > 0.996 && halo < 0.004) discard;
        gl_FragColor = vec4(sum, 1.0 - through);
      }`,
  });
  const mesh = new THREE.Mesh(quad, material);
  mesh.frustumCulled = false; mesh.renderOrder = 8; overlay.add(mesh);
  let list = [], share = 1;
  const order = [], look = new THREE.Vector3();
  return {
    /** before the plunger: all the data goes to the card once */
    load(fires) {
      list = fires.slice(0, MAX);
      list.forEach((o, i) => data.set([o.x, o.y, o.z, o.t0, o.dx, o.dy, o.dz, o.lit, o.r, o.burn, o.life, o.seed, o.rise, o.thick, o.wide, o.tongue], i * WIDE * 4));
      table.needsUpdate = true; quad.instanceCount = 0;
    },
    show(t) {
      now.value = t; order.length = 0;
      camera.getWorldDirection(look);
      const { x, y, z } = camera.position;
      for (let i = 0; i < list.length; i++) {
        const o = list[i], age = t - o.t0;
        if (age < 0 || age >= o.life || o.rank > share) continue;
        o.key = (o.x + o.dx - x) * look.x + (o.y + o.dy - y) * look.y + (o.z + o.dz - z) * look.z;
        if (o.key > -o.r * 2) { o.id = i; order.push(o); }
      }
      order.sort((a, b) => b.key - a.key);
      for (let i = 0; i < order.length; i++) iId.array[i] = order[i].id;
      quad.instanceCount = order.length;
      if (order.length) { iId.clearUpdateRanges(); iId.addUpdateRange(0, order.length); iId.needsUpdate = true; }
    },
    hide() { quad.instanceCount = 0; },
    warm() { quad.instanceCount = 1; },
    setQuality(q) {
      const k = q > 0.75 ? 0 : q > 0.45 ? 1 : 2; share = [1, 0.75, 0.5][k];
      if (material.defines.STEPS !== STEPS[k]) { material.defines.STEPS = STEPS[k]; material.needsUpdate = true; }
    },
    resize(v) { res.value.copy(v); },
  };
}
