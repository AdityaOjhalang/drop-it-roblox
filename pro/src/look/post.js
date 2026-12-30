// Scene (HDR, 4x MSAA) -> ambient occlusion from depth -> dust and other see-through effects -> bloom -> filmic
// tone mapping, colour grade and, for photos only, depth of field.
import * as THREE from 'three';
import { AIR } from './sky.js';
import { compileAll } from './warm.js';

const VERT = 'varying vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';

/** sunDir: where the sun stands in the world, for the short shadows right where things touch.
 * low: 1 with a low sun: the air between here and there is seen, warm towards the sun and blue away from it */
export function createPost(renderer, sunDir, low = 0) {
  const tri = new THREE.BufferGeometry();
  tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const quad = new THREE.Mesh(tri), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  quad.frustumCulled = false;
  const pass = (frag, uniforms, more) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false, ...more });
  const run = (mat, target) => { quad.material = mat; renderer.setRenderTarget(target); renderer.render(quad, cam); };
  const rt = (o) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, ...o });

  const main = rt({ samples: 4, depthBuffer: true, depthTexture: new THREE.DepthTexture(4, 4, THREE.FloatType) });
  const aoA = rt(), aoB = rt(), comp = rt();
  const levels = [0, 1, 2, 3].map(() => [rt(), rt()]);

  const depth = { value: main.depthTexture };
  const projInv = { value: new THREE.Matrix4() }, proj = { value: new THREE.Matrix4() };
  const POS = /* glsl */`
    uniform sampler2D tDepth; uniform mat4 projInv, proj;
    vec3 viewPos(vec2 uv){ float z = textureLod(tDepth, uv, 0.0).x; vec4 p = projInv * vec4(uv * 2.0 - 1.0, z * 2.0 - 1.0, 1.0); return p.xyz / p.w; }`;

  const ao = pass(/* glsl */`
    varying vec2 vUv; uniform vec2 texel; uniform float radius; uniform vec3 sun; ${POS}
    void main(){
      vec3 p = viewPos(vUv);
      if (p.z < -360.0) { gl_FragColor = vec4(1.0); return; }
      vec3 dx1 = viewPos(vUv + vec2(texel.x, 0)) - p, dx2 = p - viewPos(vUv - vec2(texel.x, 0));
      vec3 dy1 = viewPos(vUv + vec2(0, texel.y)) - p, dy2 = p - viewPos(vUv - vec2(0, texel.y));
      vec3 n = normalize(cross(abs(dx1.z) < abs(dx2.z) ? dx1 : dx2, abs(dy1.z) < abs(dy2.z) ? dy1 : dy2));
      float noise = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
      float occ = 0.0;
      for (int i = 0; i < SAMPLES; i++) {
        float k = (float(i) + noise) / float(SAMPLES);
        float a = float(i) * 2.39996 + noise * 6.283;
        // Dual-scale kernel: tight contact shadows under cars/kerbs/trees/bases + broad architectural crevice AO
        float rr = radius * (i < SAMPLES / 3 ? (0.06 + k * 0.42) : (0.14 + k * k * 1.15) * (i > SAMPLES / 2 ? 2.1 : 1.0));
        vec3 t = normalize(cross(n, abs(n.y) < 0.9 ? vec3(0,1,0) : vec3(1,0,0)));
        vec3 b = cross(n, t);
        float el = 0.22 + 0.72 * fract(float(i) * 0.618 + noise);
        vec3 s = p + (t * cos(a) * (1.0 - el) + b * sin(a) * (1.0 - el) + n * el) * rr;
        vec4 q = proj * vec4(s, 1.0);
        vec3 h = viewPos(q.xy / q.w * 0.5 + 0.5);
        float diff = h.z - s.z;
        float wgt = i < SAMPLES / 3 ? 1.25 : 0.92;
        occ += wgt * step(0.022, diff) * smoothstep(1.0, 0.0, (diff - 0.022) / (radius * 2.3));
      }
      float v = clamp(1.0 - occ / float(SAMPLES), 0.0, 1.0);
      // contact shadow: a short walk towards the sun; something close in front of the ray keeps its light away
      float shade = 0.0, facing = dot(n, sun);
      if (facing > 0.05 && p.z > -140.0) {
        float reach = 0.35 - p.z * 0.006;
        for (int i = 0; i < CONTACT; i++) {
          vec3 s = p + n * (0.012 - p.z * 0.0006) + sun * reach * (float(i) + noise) / float(CONTACT);
          vec4 q = proj * vec4(s, 1.0);
          float diff = viewPos(q.xy / q.w * 0.5 + 0.5).z - s.z;
          if (diff > 0.01 - p.z * 0.0006 && diff < reach) { shade = 1.0 - float(i) / float(CONTACT + 1); break; }
        }
        shade *= smoothstep(0.05, 0.2, facing) * smoothstep(-140.0, -90.0, p.z);
      }
      gl_FragColor = vec4(v, 1.0 - shade, 0.0, -p.z);
    }`, { sun: { value: new THREE.Vector3() }, tDepth: depth, projInv, proj, texel: { value: new THREE.Vector2() }, radius: { value: 1.05 } }, { defines: { SAMPLES: 16, CONTACT: 8 } });

  const blur = pass(/* glsl */`
    varying vec2 vUv; uniform sampler2D tex; uniform vec2 step_;
    void main(){
      vec4 c = texture2D(tex, vUv); vec2 sum = c.rg; float w = 1.0;
      for (int i = -3; i <= 3; i++) { if (i == 0) continue;
        vec4 s = texture2D(tex, vUv + step_ * float(i));
        float k = exp(-float(i*i) / 8.0) * max(0.0, 1.0 - abs(s.a - c.a) / (0.03 * c.a + 0.2));
        sum += s.rg * k; w += k; }
      gl_FragColor = vec4(sum / w, 0.0, c.a);
    }`, { tex: { value: null }, step_: { value: new THREE.Vector2() } });

  const combine = pass(/* glsl */`
    varying vec2 vUv; uniform sampler2D tex, tAO; uniform float amount, haze;
    #ifdef AIR
    uniform vec3 sun; uniform mat4 camWorld; ${POS} ${AIR}
    #endif
    void main(){ vec4 c = texture2D(tex, vUv); vec2 o = texture2D(tAO, vUv).rg; float a = mix(1.0, max(0.12, o.r) * mix(0.45, 1.0, o.g), amount);
      // very bright things (sky, lamps) are not shaded
      a = mix(a, 1.0, smoothstep(1.2, 2.5, dot(c.rgb, vec3(0.333))));
      c.rgb *= a;
      #ifdef AIR
      vec3 p = viewPos(vUv); float dist = length(p);
      if (dist < 1200.0) { // the sky has its own air
        vec4 air = airOf(mat3(camWorld) * (p / dist), camWorld[3].y, dist, sun);
        c.rgb = mix(c.rgb, air.rgb, min(0.93, air.a * haze));
      }
      #endif
      gl_FragColor = vec4(c.rgb, 1.0); }`, { tex: { value: main.texture }, tAO: { value: aoA.texture }, amount: { value: 1 }, haze: { value: 1 }, ...(low ? { sun: { value: sunDir }, camWorld: { value: new THREE.Matrix4() }, tDepth: depth, projInv, proj } : {}) }, low ? { defines: { AIR: 1 } } : {});

  const down = pass(/* glsl */`
    varying vec2 vUv; uniform sampler2D tex; uniform vec2 texel; uniform float threshold;
    void main(){ vec3 s = vec3(0.0);
      for (int x = -1; x <= 1; x += 2) for (int y = -1; y <= 1; y += 2) s += texture2D(tex, vUv + texel * vec2(x, y)).rgb;
      s *= 0.25;
      if (threshold > 0.0) { float l = max(s.r, max(s.g, s.b)); s *= max(0.0, l - threshold) / max(l, 1e-4); s = min(s, vec3(6.0)); }
      gl_FragColor = vec4(s, 1.0); }`, { tex: { value: null }, texel: { value: new THREE.Vector2() }, threshold: { value: 0 } });

  const final = pass(/* glsl */`
    varying vec2 vUv; uniform sampler2D tex, b0, b1, b2, b3; uniform float exposure, bloom, dof, focus, time, flash, uAspect; uniform vec2 texel; uniform vec3 lens; uniform vec4 uWaves[6]; uniform float uWaveK[6]; uniform mat4 uToWorld; ${POS}
    // lens: strength, distance of the sharp plane, widest smear (film). How wide a point is smeared, share of the picture's height
    float smear(vec2 at){ return min(lens.z, lens.x * abs(1.0 / lens.y + 1.0 / viewPos(at).z)); }
    vec3 aces(vec3 x){
      const mat3 i = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777);
      const mat3 o = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602);
      vec3 v = i * x; vec3 a = v * (v + 0.0245786) - 0.000090537, b = v * (0.983729 * v + 0.4329510) + 0.238081;
      return clamp(o * (a / b), 0.0, 1.0); }
    float wh(vec3 p){ p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
    float wn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); vec2 e = vec2(0.0, 1.0);
      return mix(mix(mix(wh(i), wh(i + e.yxx), f.x), mix(wh(i + e.xyx), wh(i + e.yyx), f.x), f.y), mix(mix(wh(i + e.xxy), wh(i + e.yxy), f.x), mix(wh(i + e.xyy), wh(i + e.yyy), f.x), f.y), f.z); }
    void main(){
      // the pressure wave of a charge: a shell of thicker air. One sees it as a thin ring where one looks along its skin, dark on one side and bright on the other: it bends
      // what lies behind, and it runs over walls and the ground as a line. uWaves: middle in the eye's space and radius, the strongest first
      vec2 uv = vUv; float waveGlint = 0.0;
      if (uWaveK[0] > 0.004) {
        vec3 here = viewPos(vUv); float deep = length(here); vec3 ray = here / deep;
        for (int wi = 0; wi < 6; wi++) {
          float k = uWaveK[wi]; if (k < 0.004) break;
          vec3 c = uWaves[wi].xyz; float R = uWaves[wi].w, m = dot(c, ray), wide = 0.4 + 0.045 * R;
          if (m > 0.0) {
            vec3 off = ray * m - c; float b = length(off), x = (b - R) / wide;
            if (abs(x) < 5.0) {
              // no drawn circle: the shell is uneven, soft, strongest near the ground, and it breaks up as it grows
              vec3 way = mat3(uToWorld) * off / max(b, 0.001); float n1 = wn(way * 2.6 + float(wi) * 7.0), n2 = wn(way * 7.0 + 3.0 + float(wi) * 5.0), old = smoothstep(12.0, 110.0, R);
              x = (x + (n1 - 0.5) * 2.4 * (0.4 + old) + (n2 - 0.5) * 0.9) / (1.0 + 1.1 * n2 + 0.5 * old);
              float part = mix(1.0, smoothstep(0.12, 0.66, n1 * 0.6 + n2 * 0.4), 0.5 + 0.5 * old) * mix(1.7, 0.6, smoothstep(0.0, 0.8, way.y));
              float f = exp(-x * x) * k * part * smoothstep(-0.5, 1.5, deep - m);
              vec4 to = proj * vec4(ray * m + off / max(b, 0.001) * wide, 1.0), at0 = proj * vec4(ray * m, 1.0);
              vec2 step1 = (to.xy / to.w - at0.xy / at0.w) * 0.5;
              uv -= step1 * min(1.0, 0.03 / max(length(step1), 0.0001)) * x * f * mix(0.45, 2.0, smoothstep(20.0, 90.0, deep - m)); // a wall right behind it hardly bends: a house is not of rubber
              waveGlint += (0.30 * (1.0 - 2.0 * x * x) - 0.85 * x) * exp(-x * x) * smoothstep(-0.5, 1.5, deep - m) * part * min(1.0, k * 1.8) * mix(0.62, 1.05, smoothstep(0.3, 0.6, k)); // light inside, dark outside; softer high up, where one sees the whole circle
            }
          }
          vec3 far = here - c; float s = (length(far) - R) / wide;
          if (abs(s) < 2.6) {
            vec4 to = proj * vec4(here + far / max(length(far), 0.001) * wide, 1.0); vec2 step2 = to.xy / to.w * 0.5 + 0.5 - vUv;
            uv -= step2 * min(1.0, 0.03 / max(length(step2), 0.0001)) * s * exp(-s * s) * k * 0.35;
            waveGlint += (s > 0.0 ? 0.5 : 1.0) * -s * exp(-s * s) * min(1.0, k * 1.5) * 0.6;
          }
        }
      }
      uv = clamp(uv, vec2(0.001), vec2(0.999));
      vec3 c = texture2D(tex, uv).rgb;
      if (dof > 0.0) {
        float z = -viewPos(uv).z;
        float coc = clamp(abs(z - focus) / z - 0.08, 0.0, 1.0) * dof;
        vec3 sum = c; float w = 1.0;
        for (int i = 1; i < 40; i++) {
          float a = float(i) * 2.39996, rr = sqrt(float(i) / 40.0) * coc * 14.0;
          sum += texture2D(tex, uv + vec2(cos(a), sin(a)) * rr * texel).rgb; w += 1.0;
        }
        c = sum / w;
      }
      if (lens.x > 0.0) {
        // what lies before the sharp plane spreads over it, what lies behind does not
        float own = smear(uv), w = 1.0, here = -viewPos(uv).z, turn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); vec3 sum = c;
        for (int i = 1; i < 64; i++) {
          float a = float(i) * 2.39996 + turn * 6.2832, k = sqrt((float(i) - 0.5 + turn * 0.9) / 64.0) * lens.z;
          vec2 q = uv + vec2(cos(a) / uAspect, sin(a)) * k; float s = smear(q), far = -viewPos(q).z;
          if (far > here * 1.05) s = min(s, own);
          float u = smoothstep(k * 0.7 - 0.0006, k + 0.0006, s);
          sum += min(texture2D(tex, q).rgb, vec3(5.0)) * u; w += u;
        }
        c = sum / w;
      }
      c += (texture2D(b0, uv).rgb * 0.5 + texture2D(b1, uv).rgb * 0.8 + texture2D(b2, uv).rgb + texture2D(b3, uv).rgb) * bloom;
      c *= 1.0 + waveGlint;
      c += flash * vec3(1.0, 0.88, 0.66);
      c = aces(c * exposure / 0.6);
      // the darkest corners are really black, as in a photo; the rest keeps its brightness
      c = max(c - 0.0045, 0.0) / 0.9955;
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(l), c, 1.10);
      // warm-neutral balance of the sunlight
      c *= mix(vec3(1.01, 1.00, 0.98), vec3(1.02, 1.01, 0.985), smoothstep(0.05, 0.65, l));
      c = pow(max(c, 0.0), vec3(1.0 / 2.2));
      c = mix(c, c * c * (3.0 - 2.0 * c), 0.26);
      vec2 d = vUv - 0.5;
      c *= 1.0 - dot(d, d) * 0.18;
      c += (fract(sin(dot(gl_FragCoord.xy + time, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 180.0;
      gl_FragColor = vec4(c, 1.0); }`, {
    tex: { value: comp.texture }, b0: { value: levels[0][0].texture }, b1: { value: levels[1][0].texture }, b2: { value: levels[2][0].texture }, b3: { value: levels[3][0].texture },
    exposure: { value: 1 }, bloom: { value: 0.055 }, dof: { value: 0 }, focus: { value: 40 }, lens: { value: new THREE.Vector3(0, 1, 0.01) }, time: { value: 0 }, flash: { value: 0 }, uAspect: { value: 16 / 9 }, uToWorld: { value: new THREE.Matrix4() }, uWaves: { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, -1, 0)) }, uWaveK: { value: new Float32Array(6) }, texel: { value: new THREE.Vector2() }, tDepth: depth, projInv, proj,
  });

  let width = 4, height = 4, useAO = true, useBloom = true;
  const size = new THREE.Vector2();
  return {
    depth: main.depthTexture,
    final: final.uniforms,
    haze: combine.uniforms.haze,
    setQuality({ aoOn, samples, contact = 8, bloomOn }) {
      useAO = aoOn; useBloom = bloomOn;
      if (aoOn && (ao.defines.SAMPLES !== samples || ao.defines.CONTACT !== contact)) { Object.assign(ao.defines, { SAMPLES: samples, CONTACT: contact }); ao.needsUpdate = true; }
    },
    /** every shader of it as it is set now, before it is drawn */
    async compile() {
      const mesh = (m) => Object.assign(new THREE.Mesh(tri, m), { frustumCulled: false }), scene = new THREE.Scene();
      await compileAll(renderer, [ao, blur, combine, down].map(mesh), cam, scene, aoA);
      await compileAll(renderer, [mesh(final)], cam, scene, null);
    },
    resize() {
      renderer.getDrawingBufferSize(size);
      width = size.x; height = size.y;
      main.setSize(width, height); comp.setSize(width, height);
      const hw = Math.max(1, width >> 1), hh = Math.max(1, height >> 1);
      aoA.setSize(hw, hh); aoB.setSize(hw, hh);
      levels.forEach((pair, i) => pair.forEach((t) => t.setSize(Math.max(1, width >> (i + 1)), Math.max(1, height >> (i + 1)))));
      final.uniforms.texel.value.set(1 / width, 1 / height);
      final.uniforms.uAspect.value = width / Math.max(1, height);
    },
    /** overlay: a scene with see-through effects that read the depth themselves */
    render(scene, camera, overlay) {
      projInv.value.copy(camera.projectionMatrixInverse); proj.value.copy(camera.projectionMatrix);
      renderer.setRenderTarget(main);
      renderer.clear();
      renderer.render(scene, camera);
      if (useAO) {
        ao.uniforms.sun.value.copy(sunDir).transformDirection(camera.matrixWorldInverse);
        ao.uniforms.texel.value.set(1 / width, 1 / height);
        run(ao, aoA);
        blur.uniforms.tex.value = aoA.texture; blur.uniforms.step_.value.set(2 / width, 0); run(blur, aoB);
        blur.uniforms.tex.value = aoB.texture; blur.uniforms.step_.value.set(0, 2 / height); run(blur, aoA);
      }
      combine.uniforms.amount.value = useAO ? 0.95 : 0;
      if (low) combine.uniforms.camWorld.value.copy(camera.matrixWorld);
      run(combine, comp);
      if (overlay) { renderer.autoClear = false; renderer.setRenderTarget(comp); renderer.render(overlay, camera); renderer.autoClear = true; }
      let src = comp;
      levels.forEach(([t], i) => {
        if (!useBloom) { renderer.setRenderTarget(t); renderer.clear(); return; }
        down.uniforms.tex.value = src.texture;
        down.uniforms.texel.value.set(1 / src.width, 1 / src.height);
        down.uniforms.threshold.value = i ? 0 : 1.15;
        run(down, t);
        src = t;
      });
      run(final, null);
    },
  };
}
