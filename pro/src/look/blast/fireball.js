// Fire that turns into rolling smoke. The pictures come from our own small gas simulation (tools/look-blast-sim.mjs):
// 64 moments of a burst ("ball", "torn") and of a jet out of an opening ("jet"), with the light from three sides, the heat and the
// way the smoke moves. Between two moments the smoke is moved, not faded, so slow motion shows no steps.
import * as THREE from 'three';
import { seeded } from '../geo.js';
import ballLight from '../../../assets/blast_ball_light.webp'; import ballFire from '../../../assets/blast_ball_fire.webp'; import ballMove from '../../../assets/blast_ball_move.webp';
import tornLight from '../../../assets/blast_torn_light.webp'; import tornFire from '../../../assets/blast_torn_fire.webp'; import tornMove from '../../../assets/blast_torn_move.webp';
import jetLight from '../../../assets/blast_jet_light.webp'; import jetFire from '../../../assets/blast_jet_fire.webp'; import jetMove from '../../../assets/blast_jet_move.webp';

const MAX = 420, LAMPS = 8, LAST = 63;
const BALL = 0, JET = 1, TORN = 2, FLASH = 3, GRIT = 4;
/** seconds of the simulation -> picture (they lie close together at the start) */
const picture = (t) => LAST * Math.min(1, Math.max(0, t / 1.8) ** 0.625);

/** the nine sheets, smaller on a weak device */
export async function loadBlastSheets(small) {
  const load = async (url) => {
    const text = atob(url.slice(url.indexOf(',') + 1)), blob = new Blob([Uint8Array.from(text, (c) => c.charCodeAt(0))], { type: 'image/webp' });
    const side = small ? 1024 : 0;
    const image = await createImageBitmap(blob, { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none', ...(side && url.length > 40000 ? { resizeWidth: side, resizeHeight: side, resizeQuality: 'high' } : {}) });
    const t = new THREE.Texture(image);
    t.flipY = false; // done above
    t.colorSpace = THREE.NoColorSpace;
    t.anisotropy = 2;
    t.needsUpdate = true;
    return t;
  };
  return Promise.all([ballLight, ballFire, ballMove, jetLight, jetFire, jetMove, tornLight, tornFire, tornMove].map(load));
}

/** 64 x 64 x 64, repeating: grit, noise of five sizes laid over each other, no round lumps in it */
function gritBlock() {
  const S = 64, r = seeded(91), sum = new Float32Array(S * S * S);
  let weight = 0.42;
  for (const cells of [4, 8, 16, 32]) {
    const grid = Float32Array.from({ length: cells ** 3 }, () => r()), w = S / cells, m = cells - 1;
    const at = (x, y, z) => grid[(x & m) + ((y & m) + (z & m) * cells) * cells];
    for (let z = 0, o = 0; z < S; z++) for (let y = 0; y < S; y++) for (let x = 0; x < S; x++, o++) {
      const ix = (x / w) | 0, iy = (y / w) | 0, iz = (z / w) | 0;
      let a = x / w - ix, b = y / w - iy, c = z / w - iz;
      a *= a * (3 - 2 * a); b *= b * (3 - 2 * b); c *= c * (3 - 2 * c);
      const low = (at(ix, iy, iz) * (1 - a) + at(ix + 1, iy, iz) * a) * (1 - b) + (at(ix, iy + 1, iz) * (1 - a) + at(ix + 1, iy + 1, iz) * a) * b;
      const high = (at(ix, iy, iz + 1) * (1 - a) + at(ix + 1, iy, iz + 1) * a) * (1 - b) + (at(ix, iy + 1, iz + 1) * (1 - a) + at(ix + 1, iy + 1, iz + 1) * a) * b;
      sum[o] += (low * (1 - c) + high * c) * weight;
    }
    weight *= 0.68;
  }
  const mean = sum.reduce((a, b) => a + b, 0) / sum.length;
  const t = new THREE.Data3DTexture(Uint8Array.from(sum, (v) => Math.max(0, Math.min(255, 127 + (v - mean) * 420))), S, S, S);
  t.format = THREE.RedFormat;
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  return t;
}

export function createFireballSystem({ overlay, scene, camera, depth, sunDir, ctx, sheets, puffLights, noise, pale }) {
  const res = { value: new THREE.Vector2(1, 1) };
  const sun = sunDir;
  const quad = new THREE.InstancedBufferGeometry();
  quad.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  quad.setIndex([0, 1, 2, 0, 2, 3]);
  const attr = (name, n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * n), n); a.setUsage(THREE.DynamicDrawUsage); quad.setAttribute(name, a); return a; };
  const iPos = attr('iPos', 3), iRight = attr('iRight', 3), iUp = attr('iUp', 3);
  const iData = attr('iData', 4); // picture, heat, cover, kind
  const iTint = attr('iTint', 4); // colour of the smoke, how much sun reaches it
  const iMore = attr('iMore', 3); // number of its own, how much wind and grit tear it, age in seconds
  const attrs = [iPos, iRight, iUp, iData, iTint, iMore];
  quad.instanceCount = 0;

  const { uBlastPos, uBlastCol } = puffLights, grit = gritBlock();
  const material = new THREE.ShaderMaterial({
    uniforms: {
      lightA: { value: sheets[0] }, fireA: { value: sheets[1] }, moveA: { value: sheets[2] }, lightB: { value: sheets[3] }, fireB: { value: sheets[4] }, moveB: { value: sheets[5] }, lightC: { value: sheets[6] }, fireC: { value: sheets[7] }, moveC: { value: sheets[8] },
      dustNoise: { value: noise }, gritNoise: { value: grit }, time: { value: 0 }, tDepth: { value: depth }, res, near: { value: camera.near }, far: { value: camera.far }, sun: { value: sun }, uBlastPos: { value: uBlastPos }, uBlastCol: { value: uBlastCol },
    },
    transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: /* glsl */`
      varying vec3 sunWorld;
      attribute vec3 iPos, iRight, iUp; attribute vec4 iData, iTint; attribute vec3 iMore;
      uniform vec3 sun;
      varying vec2 vAt; varying vec3 vW, vSun; varying float vZ, vThick; varying vec4 vData, vTint; varying vec3 vMore;
      void main() {
        vW = iPos + iRight * position.x + iUp * position.y;
        vec4 mv = viewMatrix * vec4(vW, 1.0);
        vAt = position.xy * 0.5 + 0.5;
        vZ = -mv.z; vThick = length(iUp) * 0.6;
        vec3 eye = normalize(cameraPosition - iPos);
        vSun = vec3(dot(sun, normalize(iRight)), dot(sun, normalize(iUp)), dot(sun, eye));
        vData = iData; vTint = iTint; vMore = iMore; sunWorld = sun;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      precision highp sampler3D;
      uniform sampler3D dustNoise, gritNoise; uniform float time;
      uniform sampler2D lightA, fireA, moveA, lightB, fireB, moveB, lightC, fireC, moveC, tDepth;
      uniform vec2 res; uniform float near, far; uniform vec4 uBlastPos[4]; uniform vec3 uBlastCol[4];
      varying vec2 vAt; varying vec3 vW, vSun, sunWorld; varying float vZ, vThick; varying vec4 vData, vTint; varying vec3 vMore;
      vec2 cell(float n, vec2 at) { return (vec2(mod(n, 8.0), 7.0 - floor(n / 8.0)) + clamp(at, 0.006, 0.994)) / 8.0; }
      float eyeZ() { float z = texture2D(tDepth, gl_FragCoord.xy / res).x * 2.0 - 1.0; return 2.0 * near * far / (far + near - z * (far - near)); }
      // sheet: where in the picture, bent by its own noise. wide: the same body without its hard edge
      #define SHOW(L, F, M) vec2 a = sheet - (texture2D(M, cell(f0, sheet)).xy - 0.502) * 0.24 * t, b = sheet + (texture2D(M, cell(f1, sheet)).xy - 0.502) * 0.24 * (1.0 - t); \
        lit = mix(texture2D(L, cell(f0, a)), texture2D(L, cell(f1, b)), t); fire = mix(texture2D(F, cell(f0, a)).rgb, texture2D(F, cell(f1, b)).rgb, t); \
        wide = textureLod(F, (vec2(mod(f0, 8.0), 7.0 - floor(f0 / 8.0)) + clamp(a, 0.05, 0.95)) / 8.0, 3.6).g;
      void main() {
        float kind = vData.w;
        float gap = eyeZ() - vZ;
        float soft = clamp((gap + vThick * 0.55) / (vThick * 0.8), 0.0, 1.0) * smoothstep(0.8, 5.0, vZ) * smoothstep(-0.1, 0.8, vW.y + 0.25);
        if (kind > 0.5 && kind < 1.5) soft *= smoothstep(0.0, 0.11, vAt.x);
        if (soft < 0.004) discard;
        if (kind > 2.5 && kind < 3.5) {
          // the flash: a hard heart, a glow and a few uneven rays
          vec2 p = vAt * 2.0 - 1.0; float r = length(p), a = atan(p.y, p.x) + vData.x;
          float ray = pow(abs(sin(a * 3.0) * sin(a * 5.0 + 1.3) * sin(a * 2.0 + 0.4)), 1.5);
          float g = exp(-r * r * 26.0) * 3.0 + exp(-r * (7.0 - ray * 3.6)) * 0.55;
          g *= smoothstep(1.0, 0.45, r);
          gl_FragColor = vec4(mix(vec3(1.0, 0.76, 0.34), vec3(1.0, 0.93, 0.78), clamp(g * 1.4, 0.0, 1.0)) * g * vData.y * soft, 0.0);
          return;
        }
        float seed = vMore.x, grit = vMore.y, age = vMore.z;
        if (kind > 3.5) {
          // grit: a fan of streaks out of the opening, long along their way and thin across; no body, no outline
          vec2 p = vec2(vAt.x, vAt.y * 2.0 - 1.0);
          float slope = p.y / max(p.x, 0.03), go = vData.x;
          float wideRay = texture(gritNoise, vec3(slope * 0.30 + seed, seed * 2.3, 0.31)).r;
          vec3 way = vec3(slope * 0.55 + seed * 3.1, p.x * 0.14 - go * 0.25, seed * 1.7);
          float streaks = texture(gritNoise, way).r * 0.5 + texture(gritNoise, way * vec3(3.1, 4.0, 1.0)).r * 0.3 + texture(gritNoise, vW * 0.45).r * 0.2;
          float front = go * (0.45 + 0.95 * wideRay);
          float body = smoothstep(front, front * 0.45, p.x) * smoothstep(0.0, 0.05 + 0.25 * go, p.x) * (1.0 - smoothstep(0.35, 0.95, abs(slope) + (wideRay - 0.5) * 0.5));
          float a = smoothstep(0.50, 0.74, streaks - (1.0 - body) * 0.22) * body * 0.8 * vData.z * soft;
          if (a < 0.004) discard;
          vec3 day = vec3(1.0, 0.9, 0.77) * 1.2 * vTint.a * (0.3 + 0.8 * streaks) + vec3(0.28, 0.30, 0.33), hot = vec3(0.0);
          for (int i = 0; i < 4; i++) { float d = max(0.0, 1.0 - distance(uBlastPos[i].xyz, vW) / max(1.0, uBlastPos[i].w)); hot += uBlastCol[i] * d * d * d; }
          day += min(hot, vec3(1.5, 0.85, 0.36)) * exp(-age * 5.0);
          gl_FragColor = vec4(vTint.rgb * day * a, a);
          return;
        }
        // no two pictures alike: each is bent by a noise of its own, most in the middle of its sides, not at the mouth of a jet
        vec3 own = vec3(vAt * 0.55 + seed * vec2(3.7, 1.9), seed * 5.3 + age * 0.05);
        vec3 far1 = texture(dustNoise, own).gba, far2 = texture(dustNoise, own * 3.1 + far1 * 0.2).gba;
        vec2 room = smoothstep(vec2(0.0), vec2(0.22), vAt) * smoothstep(vec2(1.0), vec2(0.78), vAt);
        vec2 sheet = vAt + ((far1.xy - 0.46) * 0.055 + (far2.xy - 0.46) * 0.013) * room.x * room.y * (kind > 0.5 && kind < 1.5 ? 0.6 : 1.0);
        float wide = 0.0;
        float f0 = floor(vData.x), f1 = min(63.0, f0 + 1.0), t = vData.x - f0;
        vec4 lit; vec3 fire;
        if (kind < 0.5) { SHOW(lightA, fireA, moveA) } else if (kind < 1.5) { SHOW(lightB, fireB, moveB) } else { SHOW(lightC, fireC, moveC) }
        // old smoke: the same turning noise, soft edges and light as the dust (dust/volume.js). A burning ball keeps its own look.
        float keep = vData.z, hot = smoothstep(0.1, 0.7, vData.y) * smoothstep(0.55, 1.0, keep); // a fading ball is old smoke
        vec3 at = vW * 0.05 + vec3(0.0, -time * 0.045, time * 0.02), toSun = sunWorld * 0.07;
        float big = texture(dustNoise, at).g, small = texture(dustNoise, at * 2.1).g, lumps = big * 0.82 + small * 0.18;
        float lumpsSun = texture(dustNoise, at + toSun).g * 0.82 + texture(dustNoise, (at + toSun) * 2.1).g * 0.18;
        // thin places go first, so old smoke tears open instead of fading as a card
        float dense = fire.g + (lumps - 0.46) * 0.6 * (1.0 - fire.g * 0.45);
        float torn0 = (1.0 - keep) * 0.75;
        float cover = mix(smoothstep((1.0 - keep) * 0.7 - 0.02, (1.0 - keep) * 0.7 + 0.85, dense) * smoothstep(0.0, 0.3, fire.g), smoothstep(torn0, torn0 + 0.25 + 0.75 * keep, fire.g), hot) * min(1.0, keep * 1.6) * soft;
        // wind and grit tear the rim: threads as fine as a hand, drawn out along the way the blast threw them, thin veils outside
        vec2 flung = kind > 0.5 && kind < 1.5 ? vAt - vec2(0.0, 0.36) : vAt - 0.5;
        float gone = length(flung);
        vec3 ray = vec3(flung / max(gone, 0.02) * 0.62 + seed, gone * 0.5 - age * 0.5);
        vec3 pull = texture(dustNoise, vW * 0.07 + seed).gba - 0.45, grain = vW * 0.17 + pull * 0.12 + vec3(0.0, -age * 0.04, seed);
        float coarse = texture(gritNoise, grain).r, threads = coarse * 0.68 + texture(gritNoise, grain * 4.7).r * 0.32;
        threads = mix(threads, texture(gritNoise, ray).r * 0.6 + texture(gritNoise, ray * vec3(2.3, 2.3, 1.4)).r * 0.4, 0.55 * (1.0 - smoothstep(0.2, 0.75, age)));
        float ragged = smoothstep(0.30, 0.86, wide * 1.12 + (threads - 0.52) * 1.15) * smoothstep(0.02, 0.2, wide) * min(1.0, keep * 1.5) * soft;
        float veil = smoothstep(0.02, 0.45, wide) * (1.0 - smoothstep(0.35, 0.75, wide)) * smoothstep(0.40, 0.80, threads) * 0.30 * keep * soft;
        cover = mix(cover, max(ragged * mix(1.0, cover / max(soft, 0.01), 0.35), veil), grit);
        // all of it is gone before the border of its picture, along a line that the noise pushes to and fro
        vec2 brim = min(vAt, 1.0 - vAt) + (threads - 0.5) * 0.10;
        if (kind > 0.5 && kind < 1.5) brim.x = max(brim.x, 1.0 - vAt.x > 0.5 ? 1.0 : 0.0);
        cover *= smoothstep(0.02, 0.15, min(brim.x, brim.y));
        float side = vSun.x > 0.0 ? lit.r * vSun.x : lit.g * -vSun.x;
        float direct = side * 0.95 + lit.b * max(0.0, vSun.y) * 1.1 + fire.b * max(0.0, vSun.z) * 0.7 + (1.0 - fire.g) * max(0.0, -vSun.z) * 0.4;
        float relief = clamp(0.6 + (lumps - lumpsSun) * 2.6, 0.15, 1.35);
        // the same threads on its face, so that a round fold is dust and not a ball
        float fineSun = texture(gritNoise, grain + sunWorld * 0.05).r - coarse;
        direct = clamp(direct * (1.0 + (threads - 0.52) * 1.1 * grit) - fineSun * 0.8 * grit, 0.0, 1.3);
        vec3 light = mix(vec3(1.0, 0.9, 0.77) * mix(direct, 0.55, 0.3) * relief * 2.1 * vTint.a
            + mix(vec3(0.17, 0.155, 0.145), vec3(0.42, 0.45, 0.5), lit.b) * (0.35 + 0.65 * fire.b) * (0.55 + 0.6 * lumps) * 1.2,
          vec3(1.0, 0.93, 0.8) * direct * direct * 3.6 * vTint.a + mix(vec3(0.6, 0.52, 0.44), vec3(0.43, 0.46, 0.5), smoothstep(0.15, 0.85, fire.g)) * (0.35 + 0.65 * lit.b) * (0.35 + 0.65 * fire.b), hot);
        for (int i = 0; i < 4; i++) {
          float reach = max(1.0, uBlastPos[i].w), d = max(0.0, 1.0 - distance(uBlastPos[i].xyz, vW) / reach);
          light += uBlastCol[i] * d * d * d * (0.4 + 0.6 * fire.b);
        }
        float heat = -2.5 * log(max(0.004, 1.0 - fire.r * fire.r)) * vData.y;
        heat /= 1.0 + heat * 0.24;
        heat *= smoothstep(0.0, 0.32, heat);
        // the fire is torn: a few soft white holes and a little black smoke right beside them
        float torn = texture(dustNoise, vW * 0.21 + vec3(0.0, -time * 0.45, 0.0)).g * 0.65 + small * 0.35;
        light *= 1.0 - 0.45 * (1.0 - smoothstep(0.2, 0.42, torn)) * hot;
        heat *= mix(0.75, 1.8, smoothstep(0.25, 0.65, torn)) * mix(1.0, mix(0.55, 1.4, smoothstep(0.36, 0.62, coarse * 0.6 + threads * 0.4)), grit * smoothstep(0.12, 0.4, age));
        // no drawn outline: the thin cold rim of a burning ball is clear air, only thick black smoke stays
        cover *= 1.0 - hot * (1.0 - smoothstep(0.03, 0.45, heat)) * (1.0 - smoothstep(0.4, 0.9, fire.g));
        // cold smoke is thinner and greyer than the fire's black, so that it goes over into the dust
        float cold = 1.0 - smoothstep(0.02, 0.5, vData.y);
        cover *= 1.0 - 0.22 * cold;
        light = light * (1.0 + 0.15 * cold) + vec3(0.14, 0.13, 0.125) * cold;
        vec3 glow = vec3(heat * 2.2, pow(heat, 1.3) * 0.86, pow(heat, 2.0) * 0.2);
        float sunny = smoothstep(0.32, 0.85, direct * relief) * vTint.a * cold;
        vec3 body = mix(vTint.rgb, vec3(0.52, 0.47, 0.39), sunny * 0.7) * light * mix(vec3(1.5, 1.36, 1.08), vec3(1.0), max(cold, smoothstep(0.0, 0.7, cover)));
        // thin old smoke is grey: a dark or coloured veil would stand as blue or orange spots in the sky
        float high = smoothstep(12.0, 28.0, vW.y), luma = dot(body, vec3(0.3, 0.6, 0.1));
        float thin = (1.0 - smoothstep(0.02, 0.4, heat)) * max(1.0 - smoothstep(0.15, 0.75, cover), high);
        // it goes from the edge inwards, and keeps its folds and its light
        cover *= mix(1.0, smoothstep(0.08, 0.75, fire.g + (lumps - 0.5) * 0.5), thin * max(high, 1.0 - keep));
        glow *= 1.0 - high * thin;
        // smoke against the sky: the edge is thinned from a ring of places round about, pushed to and fro by the noise,
        // so that it is soft and torn and never cut out
        float against = high * (1.0 - smoothstep(0.1, 0.6, heat));
        if (against > 0.0) {
          vec2 push = (vec2(texture(dustNoise, vW * 0.09).g, texture(dustNoise, vW * 0.09 + 0.37).g) - 0.45) * 0.22;
          float wide = 0.0;
          for (int i = 0; i < 6; i++) {
            vec2 here = cell(f0, vAt + push + 0.075 * vec2(cos(float(i) * 1.047), sin(float(i) * 1.047)));
            wide += (kind < 0.5 ? textureLod(fireA, here, 1.0) : kind < 1.5 ? textureLod(fireB, here, 1.0) : textureLod(fireC, here, 1.0)).g / 6.0;
          }
          cover *= mix(1.0, smoothstep(0.05, 0.85, wide), against);
        }
        body = mix(body, vec3(1.07, 1.0, 0.92) * (mix(0.05, 0.24, high) + luma * mix(0.75, 0.85, high)), thin * 0.9);
        body += vec3(1.0, 0.92, 0.82) * 1.1 * cover * (1.0 - cover) * cold * smoothstep(5.0, 11.0, vW.y); // half through black smoke the sky would look blue as ink
        gl_FragColor = vec4(body * cover + glow * soft * min(1.0, keep * 2.0), cover);
      }`,
  });
  const mesh = new THREE.Mesh(quad, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 8;
  overlay.add(mesh);

  const lamps = Array.from({ length: LAMPS }, () => {
    const light = new THREE.PointLight('#ffb765', 0, 56, 1.5);
    scene.add(light);
    return { light, age: 9, peak: 0, time: 0.2 };
  });
  const list = Array.from({ length: MAX }, () => ({ live: false, dir: new THREE.Vector3(), color: new THREE.Color() }));
  const order = [], byDepth = (a, b) => b.depth - a.depth;
  const look = new THREE.Vector3(), camRight = new THREE.Vector3(), camUp = new THREE.Vector3(), r = new THREE.Vector3(), up = new THREE.Vector3();
  const mild = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0.3 : 1; // the whole picture jumps less for those who ask for it
  let next = 0, lamp = 0, quality = 1, clock = 0, jump = 0, veil = 0, lastJump = -9;

  /** is this place in the shadow of the standing house? */
  function sunAt(x, y, z) {
    let t0 = 0, t1 = 1e9;
    for (const [p, d, lo, hi] of [[x, sun.x, -ctx.halfW, ctx.halfW], [y, sun.y, 0, ctx.height], [z, sun.z, -ctx.halfD, ctx.halfD]]) {
      if (Math.abs(d) < 1e-4) { if (p < lo || p > hi) return 1; continue; }
      const a = (lo - p) / d, b = (hi - p) / d;
      t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b));
    }
    return t1 - t0 > 1.5 ? 0.22 : 1;
  }

  /** o: kind, x y z, size (the box of the simulation in metres), dir (jets), heat, tint, rate, wait, fade: [from, to] in seconds, out: drift in m/s */
  const own = seeded(311);
  function take(o) {
    const p = list[(next = (next + 1) % MAX)];
    p.dir.set(0, 0, 0); p.color.set(o.tint ?? '#4a4642');
    Object.assign(p, { live: true, age: -(o.wait ?? 0), wide: 1, tall: 1, behind: 0, mirror: 1, tilt: 0, rate: 1, heat: 1, cover: 1, seed: own(), grit: 0.8, fade: [0.7, 1.5], vx: 0, vy: 0, vz: 0, drag: 3 }, o, { dir: p.dir, color: p.color });
    if (o.dir) p.dir.set(...o.dir);
    p.lit = sunAt(p.x + p.dir.x * p.size * 0.4, p.y, p.z + p.dir.z * p.size * 0.4);
  }

  /** how much this tongue, turned by `turn`, points at the eye: 0 side, 1 straight */
  function front(o, turn) {
    const c = Math.cos(turn), s = Math.sin(turn), dx = camera.position.x - o.x, dy = camera.position.y - o.y, dz = camera.position.z - o.z;
    return Math.abs((o.nx * c - o.nz * s) * dx + (o.nx * s + o.nz * c) * dz) / (Math.hypot(dx, dy, dz) || 1);
  }

  function glow(x, y, z, peak, reach, time) {
    const l = lamps[(lamp = (lamp + 1) % LAMPS)];
    l.light.position.set(x, y, z); l.light.distance = reach; l.light.intensity = l.peak = peak; l.age = 0; l.time = time;
  }

  function spawn(b) {
    const { power, openings, rand, budget, look: L } = b, first = openings[0], late = b.late;
    const size = b.size, share = 1 / Math.sqrt(Math.max(1, b.salvo * 0.7)); // blasts at one moment share the light
    // the flash and its light on street, house fronts and dust
    const ahead = 0.8 + size * 0.1;
    take({ kind: FLASH, x: first.x + first.nx * ahead, y: Math.max(0.8, first.y), z: first.z + first.nz * ahead, size: size * 1.7 * L.flash, heat: (6 + 4 * power) * share * L.flash, picture: rand(6.28), wait: late, fade: [0, 0.16] });
    glow(first.x + first.nx * (1.6 + size * 0.22), Math.max(1.6, first.y + 0.5), first.z + first.nz * (1.6 + size * 0.22), (ctx.isTower ? 6.5 : 11) * size * size * (0.5 + 0.5 * power) * share * L.flash, size * 7, 0.2 + 0.12 * power);
    const near = Math.min(1.25, (size * 3.2) / b.camDist);
    if (clock - lastJump > 0.32) { jump = Math.min(0.42, jump + 0.4 * near * power); veil = Math.min(0.05, veil + 0.04 * near * power); lastJump = clock; }
    else { jump = Math.max(jump, 0.12 * near); } // a salvo keeps the light up, it does not flicker
    const flip = () => (rand() < 0.5 ? -1 : 1), rich = quality > 0.5 && budget > 0.4;

    // streaks of grit: they are there first, all round the mouth of the opening, some of them high up
    for (let i = 0, n = quality > 0.5 && L.streaks > 2 ? 1 : 0; i < n; i++) {
      const o = openings[i % openings.length], turn = rand(1.35, -1.35), c = Math.cos(turn), s = Math.sin(turn), rise = i % 2 ? rand(1.5, 0.35) : rand(0.3, 0.02);
      take({ kind: GRIT, x: o.x, y: Math.max(0.5, o.y - 0.4), z: o.z, size: size * rand(1.25, 0.6), tall: rand(0.6, 0.3), dir: [o.nx * c - o.nz * s, rise, o.nx * s + o.nz * c], tint: rand() < 0.35 ? b.smoke : pale, rate: rand(1.3, 0.7), wait: late + rand(0.03), cover: rand(1, 0.65), behind: rand() < 0.4 ? 1 : 0, fade: [0.12, rand(0.95, 0.5)] });
    }
    // jets of fire out of the openings
    const jets = Math.min(openings.length, budget > 0.5 || quality > 0.9 ? L.jets : Math.min(1, L.jets));
    for (let i = 0; i < jets; i++) {
      // it bursts out in a fan; the tongue that shows its side to the eye is the one drawn
      const o = openings[i], wide = rand(1.25, 0.25), turn = front(o, wide) < front(o, -wide) ? wide : -wide, c = Math.cos(turn), s = Math.sin(turn), k = (i ? rand(0.8, 0.55) : rand(1.15, 0.85)) * L.reach;
      const dir = [o.nx * c - o.nz * s, 0, o.nx * s + o.nz * c];
      take({ kind: JET, x: o.x - o.nx * 0.5, y: Math.max(0.9, o.y - 0.1), z: o.z - o.nz * 0.5, size: size * k * 1.05, tall: rand(1.2, 0.8), dir, heat: b.fire * rand(1.2, 0.85), tint: b.smoke, rate: rand(1.3, 0.95), wait: late + i * rand(0.07, 0.02), fade: [0.72, 1.55] });
    }
    // the burst itself, right in front
    const bursts = L.bursts > 1 && !(power > 1.1 && budget > 0.5) ? 1 : L.bursts;
    for (let i = 0; i < bursts; i++) {
      const o = openings[Math.min(i, openings.length - 1)], away = size * rand(0.24, 0.1), wide = L.wide * rand(1.2, 0.85);
      take({ kind: rand() < L.round ? BALL : TORN, x: o.x + o.nx * away + o.nz * rand(1, -1) * size * 0.18, y: Math.max(size * 0.2, o.y + size * rand(0.12, 0.0) * L.tall), z: o.z + o.nz * away + o.nx * rand(1, -1) * size * 0.18, size: size * (i ? rand(0.75, 0.5) : rand(1.05, 0.8)), wide, tall: L.tall * rand(1.1, 0.9), heat: b.fire * rand(1.2, 0.9), tint: b.smoke,
        mirror: flip(), tilt: rand(1.1, -1.1), rate: rand(1.4, 0.95), wait: late + i * rand(0.1, 0.03), grit: rand(1, 0.7), fade: [0.6, rand(1.55, 1.2)], vx: o.nx * size * 0.5, vz: o.nz * size * 0.5, vy: 0.4 + 1.4 * (L.tall - 1) });
    }
    // black smoke stands above and beside the fire
    for (let i = 0; i < (rich ? L.soot : 0); i++) {
      const side = flip() * size * rand(0.6, 0.25), high = i ? rand(1.1, 0.8) : rand(0.75, 0.45);
      take({ kind: rand() < 0.3 ? BALL : TORN, x: first.x + first.nx * size * 0.25 + first.nz * side, y: first.y + size * high * L.tall, z: first.z + first.nz * size * 0.25 - first.nx * side, size: size * rand(0.9, 0.55), wide: rand(1.1, 0.7), tall: rand(1.3, 0.85), heat: 0, tint: b.smoke, mirror: flip(), tilt: rand(3.1, -3.1), rate: rand(1.2, 0.8), behind: 1, wait: late + 0.05 + rand(0.09), cover: 0.85, grit: 1, fade: [0.45, rand(1.6, 1.2)], vy: rand(3, 1) });
    }
    // the dust that is blown out and pressed flat along the ground: smoke.js
  }

  /** the light of the charges at the moment t: hard and white for two or three pictures, then a short orange rest. In the floor behind the glass, and in front of it */
  const lit = [];
  function shine(charges, t) {
    lit.length = 0;
    for (const c of charges) { const a = t - c.t; if (a < 0 || a > 0.42) continue; lit.push([c.size * (Math.exp(-a / 0.03) + 0.16 * Math.exp(-a / 0.11)), a, c]); }
    lit.sort((a, b) => b[0] - a[0]);
    for (let i = 0; i < LAMPS; i++) {
      const l = lamps[i], on = lit[i >> 1];
      l.age = 0; l.peak = 0;
      if (!on) { l.light.intensity = 0; continue; }
      const [k, a, c] = on, o = c.openings[0], out = i & 1, u = Math.min(1, a / 0.12);
      if (out) l.light.position.set(o.x + o.nx * 4.2, Math.max(1.4, o.y + 0.4), o.z + o.nz * 4.2); else l.light.position.set(c.x * 0.72, c.y + 0.6, c.z * 0.72);
      l.light.distance = out ? 62 : 26; l.light.intensity = k * (out ? 1500 : 900);
      l.light.color.setRGB(1, 0.80 - 0.34 * u, 0.56 - 0.44 * u);
    }
    const near = lit[0] ? Math.min(1, 40 / Math.max(20, camera.position.distanceTo(look.set(lit[0][2].x, lit[0][2].y, lit[0][2].z)))) * Math.min(1, lit[0][0]) : 0;
    jump = 0.16 * near; veil = 0.012 * near;
  }

  function update(dt, given = false) {
    clock += dt;
    material.uniforms.time.value = clock;
    camera.updateMatrixWorld();
    camera.getWorldDirection(look);
    camRight.setFromMatrixColumn(camera.matrixWorld, 0); camUp.setFromMatrixColumn(camera.matrixWorld, 1);
    const on = [];
    for (const l of lamps) {
      l.age += dt;
      const u = l.age / l.time;
      if (!given) l.light.intensity = u > 3 ? 0 : l.peak * (u < 0.15 ? 1 : 0.55 * Math.exp(-(u - 0.15) * 6) + 0.45 * Math.exp(-(u - 0.15) * 1.1) * (1 - u / 3));
      if (l.light.intensity > 1) on.push(l);
    }
    on.sort((a, b) => b.light.intensity / b.light.distance - a.light.intensity / a.light.distance);
    for (let i = 0; i < 4; i++) {
      const l = on[i];
      if (!l) { uBlastPos[i].set(0, -500, 0, 1); uBlastCol[i].set(0, 0, 0); continue; }
      const k = Math.min(3, (l.light.intensity / (l.light.distance * l.light.distance)) * 2.6);
      uBlastPos[i].set(l.light.position.x, l.light.position.y, l.light.position.z, l.light.distance * 0.6);
      uBlastCol[i].set(1.5 * k, 0.78 * k, 0.28 * k);
    }
    if (!given) { jump *= Math.exp(-dt * 9); veil *= Math.exp(-dt * 20); }

    order.length = 0;
    for (const p of list) {
      if (!p.live) continue;
      p.age += dt;
      if (p.age < 0) continue;
      if (p.age >= p.fade[1]) { p.live = false; continue; }
      const k = Math.exp(-p.drag * dt);
      p.vx *= k; p.vy *= k; p.vz *= k;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      p.depth = (p.x + p.dir.x * p.size * 0.4 - camera.position.x) * look.x + (p.y - camera.position.y) * look.y + (p.z + p.dir.z * p.size * 0.4 - camera.position.z) * look.z + p.behind * p.size * 0.35;
      if (p.depth > -p.size) order.push(p);
    }
    order.sort(byDepth);
    order.forEach((p, i) => {
      const half = p.size / 2;
      let x = p.x, y = p.y, z = p.z, heat = p.heat, shot = p.kind === FLASH ? p.picture : picture(p.age * p.rate);
      if (p.kind === GRIT) {
        // it lies along its way and faces the eye; it shoots out and stands still at once
        shot = 1 - Math.exp(-p.age * p.rate * 9);
        r.copy(p.dir).normalize();
        up.crossVectors(r, look).normalize();
        const flat = Math.sqrt(Math.max(0.12, 1 - r.dot(look) ** 2));
        x += r.x * half; y += r.y * half; z += r.z * half;
        up.multiplyScalar(0.5 + 0.5 * flat);
      } else if (p.kind === JET) {
        // the picture lies along the jet; seen from the front it is turned a little so that it never becomes a line
        const along = p.dir.dot(camRight), flat = Math.sqrt(Math.max(0, 1 - p.dir.dot(look) ** 2));
        r.copy(p.dir);
        if (flat < 0.8) r.addScaledVector(camRight, (along < 0 ? -1 : 1) * (0.8 - flat) * 1.5).normalize();
        up.copy(camUp).multiplyScalar(0.72 + 0.28 * Math.min(1, flat));
        x += r.x * half + up.x * p.size * 0.14; y += r.y * half + up.y * p.size * 0.14; z += r.z * half + up.z * p.size * 0.14;
      } else {
        const c = Math.cos(p.tilt), s = Math.sin(p.tilt);
        r.copy(camRight).multiplyScalar(c).addScaledVector(camUp, s).multiplyScalar(p.mirror);
        up.copy(camUp).multiplyScalar(c).addScaledVector(camRight, -s);
        if (p.kind === FLASH) heat *= Math.exp(-p.age * 26) * Math.max(0, 1 - p.age / p.fade[1]);
        else { x += up.x * p.size * 0.07; y += up.y * p.size * 0.07; z += up.z * p.size * 0.07; }
      }
      const gone = p.kind === FLASH ? 1 : 1 - Math.max(0, (p.age - p.fade[0]) / (p.fade[1] - p.fade[0]));
      iPos.setXYZ(i, x, y, z);
      iRight.setXYZ(i, r.x * half * p.wide, r.y * half * p.wide, r.z * half * p.wide);
      iUp.setXYZ(i, up.x * half * p.tall, up.y * half * p.tall, up.z * half * p.tall);
      iData.setXYZW(i, shot, heat, p.cover * (p.behind ? Math.min(1, p.age / 0.16) : 1) * gone * gone * (3 - 2 * gone), p.kind);
      const thin = 1 + 1.6 * (1 - gone); // old smoke thins out to grey, it does not stay a dark stain in the sky
      iTint.setXYZW(i, p.color.r * thin, p.color.g * thin, p.color.b * thin, p.lit);
      iMore.setXYZ(i, p.seed, p.grit, p.age);
    });
    quad.instanceCount = order.length;
    for (const a of attrs) { a.clearUpdateRanges(); a.addUpdateRange(0, order.length * a.itemSize); a.needsUpdate = true; }
  }

  function reset() {
    for (const p of list) p.live = false;
    quad.instanceCount = 0;
    for (const l of lamps) { l.light.intensity = 0; l.peak = 0; l.age = 9; }
    for (let i = 0; i < 4; i++) { uBlastPos[i].set(0, -500, 0, 1); uBlastCol[i].set(0, 0, 0); }
    jump = veil = clock = 0; lastJump = -9;
  }

  return {
    spawn, update, reset, shine, sunAt, grit,
    /** a floor lights up for a moment, all round; k: 0 to 1 */
    glimmer(y, k) {
      for (const [nx, nz] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) for (const s of [-0.62, 0, 0.62]) take({ kind: FLASH, x: (nx + nz * s) * (ctx.halfW + 0.5 * nx * nx), y, z: (nz + nx * s) * (ctx.halfD + 0.5 * nz * nz), size: 3.1, heat: 1.5 * k, picture: s + nx, wait: 0.03 * Math.abs(s) + 0.02 * (nx + 1), fade: [0, 0.13] });
    },
    /** upload everything once before the first blast */
    warm() {
      iPos.setXYZ(0, 0, -200, 0); iRight.setXYZ(0, 0.01, 0, 0); iUp.setXYZ(0, 0, 0.01, 0);
      for (const a of attrs) a.needsUpdate = true;
      quad.instanceCount = 1;
    },
    setQuality(q) { quality = q; },
    resize(v) { res.value.copy(v); },
    exposureKick: () => jump * mild,
    flash: () => veil * mild,
  };
}
