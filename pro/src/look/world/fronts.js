// House fronts with real depth: windows set back in their reveals, sills, cornices, balconies, bays, shop fronts,
// downpipes. Every house gets its own style (never the one of the house built before it), drawn with four
// materials for a whole town: wall (brick, plaster, stone by shader, with rain dirt), trim, glass and shop signs.
import * as THREE from 'three';
import { seeded } from '../geo.js';
import { PANE_GLSL, SHAKE } from '../shake.js';
import { keep } from '../shared.js';

let DETAIL = 1;
/** 1 = desktop, below 1 = phone: nearer houses only, no railings */
export const setFrontDetail = (d) => { DETAIL = d; };

const HASH = /* glsl */`
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p){ return vn(p) * 0.55 + vn(p * 2.13 + 7.7) * 0.30 + vn(p * 4.5 + 19.3) * 0.15; }
`;

class Mesh4 {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.a = []; this.i = []; }
  /** four corners, counter-clockwise seen from outside */
  quad(v, uv, c, a) {
    const [p0, p1, , p3] = v;
    const ex = p1[0] - p0[0], ey = p1[1] - p0[1], ez = p1[2] - p0[2], fx = p3[0] - p0[0], fy = p3[1] - p0[1], fz = p3[2] - p0[2];
    let nx = ey * fz - ez * fy, ny = ez * fx - ex * fz, nz = ex * fy - ey * fx;
    if (!nx && !ny && !nz) { // a triangle whose first edge is empty
      const q = v[2], gx = q[0] - p0[0], gy = q[1] - p0[1], gz = q[2] - p0[2];
      nx = gy * fz - gz * fy; ny = gz * fx - gx * fz; nz = gx * fy - gy * fx;
    }
    const l = Math.hypot(nx, ny, nz) || 1, k = this.p.length / 3;
    for (let j = 0; j < 4; j++) {
      this.p.push(...v[j]); this.n.push(nx / l, ny / l, nz / l); this.u.push(...uv[j]);
      this.c.push(c.r, c.g, c.b); this.a.push(...(Array.isArray(a[0]) ? a[j] : a));
    }
    this.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  mesh(mat, cast) {
    const g = new THREE.BufferGeometry();
    for (const [name, list, size] of [['position', this.p, 3], ['normal', this.n, 3], ['uv', this.u, 2], ['color', this.c, 3], ['aF', this.a, 4]]) g.setAttribute(name, new THREE.Float32BufferAttribute(list, size));
    g.setIndex(this.i);
    const m = new THREE.Mesh(g, mat);
    m.castShadow = cast; m.receiveShadow = true; m.matrixAutoUpdate = false;
    return m;
  }
}

/** patch a standard material: `aF` and the metre uv reach the fragment shader */
function patched(key, params, head, color, extra = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, ...params });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, SHAKE);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aF; varying vec4 vF; varying vec2 vM; varying vec3 vWp; varying vec3 vWn;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vF = aF; vM = uv;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n  vWp = (modelMatrix * vec4(transformed, 1.0)).xyz; vWn = normalize(mat3(modelMatrix) * objectNormal);');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec4 vF; varying vec2 vM; varying vec3 vWp; varying vec3 vWn; ${HASH}\n${head}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${color}`);
    for (const [at, code] of Object.entries(extra)) s.fragmentShader = s.fragmentShader.replace(`#include <${at}>`, code);
  };
  m.customProgramCacheKey = () => key;
  return m;
}

// wall: aF = [kind 0 plaster 1 brick 2 stone 3 panel, metres below a sill (-1 none), metres below the eaves, seed]
const wallMaterial = () => patched('town-front-wall', { roughness: 0.9, envMapIntensity: 0.9 }, '', /* glsl */`
  {
    float kind = floor(vF.x + 0.5), under = vF.y, top = vF.z, seed = floor(vF.w * 512.0 + 0.5) / 512.0;
    vec2 q = vM + seed * vec2(17.0, 5.0);
    float fw = max(fwidth(vM.x), fwidth(vM.y));
    vec3 c = diffuseColor.rgb;
    if (kind == 1.0) {
      vec2 b = q / vec2(0.26, 0.085); b.x += 0.5 * mod(floor(b.y), 2.0);
      vec2 f = fract(b);
      float near = 1.0 - smoothstep(0.016, 0.06, fw);
      float mortar = max(step(f.y, 0.16), step(f.x, 0.055));
      float tone = h21(floor(b)) - 0.5;
      c *= 1.0 + tone * 0.38 * near + (fbm(q * 2.2) - 0.5) * 0.30;
      c = mix(c, vec3(0.42, 0.39, 0.34), mortar * near * 0.75);
    } else if (kind == 2.0) {
      vec2 b = q / vec2(0.95, 0.44); b.x += h21(vec2(floor(b.y), 3.0));
      vec2 f = fract(b);
      float near = 1.0 - smoothstep(0.03, 0.14, fw);
      float joint = max(1.0 - smoothstep(0.0, 0.05, f.y), 1.0 - smoothstep(0.0, 0.025, f.x));
      c *= 1.0 + (h21(floor(b)) - 0.5) * 0.22 + (fbm(q * 3.0) - 0.5) * 0.22 - joint * 0.3 * near;
    } else if (kind == 3.0) {
      vec2 f = fract(q / vec2(1.5, 1.1));
      float joint = max(1.0 - smoothstep(0.0, 0.018, f.y), 1.0 - smoothstep(0.0, 0.012, f.x));
      c *= 1.0 + (h21(floor(q / vec2(1.5, 1.1))) - 0.5) * 0.08 - joint * 0.28 * (1.0 - smoothstep(0.02, 0.1, fw));
    } else {
      c *= 0.93 + fbm(q * 0.45) * 0.16 + (fbm(q * 5.0) - 0.5) * 0.10;
      float patchy = smoothstep(0.66, 0.74, fbm(q * 0.28 + 9.0));
      c = mix(c, c * vec3(0.90, 0.88, 0.85), patchy * 0.7);
    }
    // rain dirt: streaks under sills and eaves, splash and damp at the foot
    float streak = smoothstep(0.38, 0.85, vn(q * vec2(7.0, 0.45))) + 0.25;
    if (under >= 0.0) c *= 1.0 - 0.34 * streak * (1.0 - smoothstep(0.0, 0.95, under)) - 0.12 * (1.0 - smoothstep(0.0, 0.14, under));
    c *= 1.0 - 0.26 * streak * (1.0 - smoothstep(0.1, 1.5, top));
    float foot = 1.0 - smoothstep(0.15, 1.7, vWp.y + (fbm(q * 1.3) - 0.5) * 1.1);
    c = mix(c, c * vec3(0.55, 0.53, 0.49), foot * 0.85);
    c *= 1.0 - 0.10 * smoothstep(0.55, 0.9, fbm(q * vec2(0.9, 0.18) + 4.0));
    diffuseColor.rgb = c;
  }`);

const trimMaterial = () => patched('town-front-trim', { roughness: 0.72 }, '', /* glsl */`
  diffuseColor.rgb *= 0.86 + fbm(vec2(vWp.x + vWp.z, vWp.y) * 1.7) * 0.28;`);

// glass: uv = metres inside the opening, aF = [random, kind, width, height]; the colour is the frame's
// kind: 0 sash, 1 casement, 2 arched, 3 wide, 4 shop, 5 curtain wall, 6 french door
const glassMaterial = () => patched('town-front-glass', { roughness: 0.6, envMapIntensity: 1.0 }, `float gPane, gLit; ${PANE_GLSL}`, /* glsl */`
  {
    float rnd = floor(vF.x * 512.0 + 0.5) / 512.0, kind = floor(vF.y + 0.5); vec2 size = vF.zw, p = vM, s = p / size;
    float fw = max(fwidth(p.x), fwidth(p.y));
    float t = kind == 5.0 ? 0.045 : 0.075;
    float edge = min(min(p.x, size.x - p.x), min(p.y, size.y - p.y));
    float n = kind == 3.0 ? 3.0 : kind == 4.0 || kind == 5.0 ? max(1.0, floor(size.x / 1.35 + 0.5)) : 2.0;
    float vx = abs(fract(s.x * n + 0.5) - 0.5) * size.x / n;
    float bar = vx < 0.028 && s.x * n > 0.5 && s.x * n < n - 0.5 ? 1.0 : 0.0;
    float hy = kind == 0.0 ? 0.52 : kind == 1.0 || kind == 3.0 ? 0.72 : kind == 2.0 ? 0.68 : kind == 4.0 ? 0.78 : kind == 6.0 ? 0.33 : -1.0;
    if (abs(p.y - hy * size.y) < 0.032 || (kind == 6.0 && abs(p.y - 0.66 * size.y) < 0.032)) bar = 1.0;
    float frame = max(1.0 - smoothstep(t - fw, t + fw, edge), bar * (1.0 - smoothstep(0.05, 0.2, fw)));
    float k1 = h21(vec2(rnd, 1.7)), k2 = h21(vec2(rnd, 8.3)), k3 = h21(vec2(rnd, 4.9));
    vec3 room = vec3(0.030, 0.037, 0.046) + 0.05 * k3 * vec3(1.0, 0.9, 0.75);
    // what stands behind the pane: curtains at the sides, a blind from the top, or a shop's shelves
    if (kind == 4.0) {
      float shelf = step(0.82, fract(p.y * 1.7)) + step(0.55, vn(p * 3.3 + rnd * 40.0)) * step(p.y, size.y * 0.55);
      room = mix(room, vec3(0.20, 0.15, 0.10) * (0.5 + k2), clamp(shelf, 0.0, 1.0) * 0.8);
    } else if (kind != 5.0) {
      vec3 cloth = k3 < 0.33 ? vec3(0.42, 0.39, 0.33) : k3 < 0.6 ? vec3(0.50, 0.50, 0.48) : k3 < 0.75 ? vec3(0.22, 0.13, 0.11) : k3 < 0.9 ? vec3(0.19, 0.23, 0.25) : vec3(0.32, 0.29, 0.20);
      if (k1 < 0.26) { float w = 0.12 + 0.2 * k2 + 0.04 * (1.0 - s.y); if (s.x < w || s.x > 1.0 - w * (0.5 + k3)) room = cloth * (0.9 + 0.1 * sin(p.x * 21.0 + 2.0 * sin(p.x * 6.0)) * (1.0 - smoothstep(0.02, 0.06, fw))); }
      else if (k1 < 0.44) { if (s.y > 1.0 - (0.2 + 0.6 * k2)) room = mix(cloth, vec3(0.6), 0.3) * (0.82 + 0.18 * s.y); }
      else if (k1 < 0.56) room = mix(room, cloth * 0.35, step(s.y, 0.4 + 0.25 * step(0.5, fract(s.x * 2.0 + k2))) * 0.7); // furniture by the window
    } else {
      if (k1 < 0.3 && s.y > 1.0 - 0.7 * k2) room = vec3(0.45, 0.46, 0.44);
      room = mix(room, vec3(0.10, 0.13, 0.16), 0.5);
    }
    room *= mix(0.45, 1.0, smoothstep(0.0, 0.45, size.y - p.y));
    gPane = 1.0 - frame;
    gLit = step(kind == 4.0 ? 0.55 : 0.92, k2) * gPane;
    diffuseColor.rgb = mix(room, diffuseColor.rgb, frame);
  }`, {
  roughnessmap_fragment: '#include <roughnessmap_fragment>\n  roughnessFactor = mix(roughnessFactor, 0.07, gPane);',
  emissivemap_fragment: '#include <emissivemap_fragment>\n  totalEmissiveRadiance += vec3(1.0, 0.70, 0.36) * gLit * 0.42 * (0.5 + 0.5 * smoothstep(0.2, 0.8, vn(vM * 1.9 + vF.x * 9.0)));',
  dithering_fragment: /* glsl */`
  if (gPane > 0.02) {
    vec3 fv = normalize(cameraPosition - vWp);
    vec3 fn = normalize(vWn + (vec3(h21(vec2(floor(vF.x * 512.0 + 0.5), 2.0)), h21(vec2(floor(vF.x * 512.0 + 0.5), 3.0)), h21(vec2(floor(vF.x * 512.0 + 0.5), 5.0))) - 0.5) * 0.07 + paneShake(vWp, h21(vec2(floor(vF.x * 512.0 + 0.5), 7.0))));
    float fres = 0.05 + 0.95 * pow(1.0 - max(dot(fn, fv), 0.0), 4.0);
    vec3 fr = reflect(-fv, fn);
    vec3 sky = mix(vec3(0.40, 0.50, 0.62), vec3(0.14, 0.30, 0.55), smoothstep(0.0, 0.55, fr.y));
    sky = mix(sky, vec3(0.84, 0.86, 0.88), smoothstep(0.5, 0.82, fbm(fr.xz / (abs(fr.y) + 0.25) + 3.0)) * 0.6 * smoothstep(-0.05, 0.3, fr.y));
    sky = mix(vec3(0.10, 0.09, 0.08), sky, smoothstep(-0.12, 0.06, fr.y)); // the street mirrors dark
    float k = clamp(0.11 + fres * 0.55, 0.0, 0.66) * gPane * (vF.y > 4.5 && vF.y < 5.5 ? 1.3 : 1.0);
    gl_FragColor.rgb = mix(gl_FragColor.rgb, sky, min(k, 0.8));
  }
#include <dithering_fragment>`,
});

const SHOPS = ['TALLOW & SON', 'PIPPIN BOOKS', 'QUILLAN OPTIK', 'THE BLUE KETTLE', 'MIRELLE FLOWERS', 'OSKEL BAKERY', 'VELLUM PAPERS', 'CAFE NIMBLE',
  'DRUM & DOVE', 'SILVAN CHEMIST', 'BRACKEN TOOLS', 'LUMEN LAMPS', 'THE GREEN SPRIG', 'CORVO TAILOR', 'PEBBLE TOYS', 'WENLO CYCLES'];
const BOARDS = [['#1f3a30', '#ece3c8'], ['#22304a', '#e9e6dc'], ['#5a231c', '#f0e2c0'], ['#2b2a28', '#d9b45e'], ['#d8cfb4', '#2c3b33'], ['#3f5560', '#f2efe6']];
let signTex = null;
function signTexture() {
  if (signTex) return signTex;
  const c = document.createElement('canvas'); c.width = 1024; c.height = 1024;
  const g = c.getContext('2d');
  SHOPS.forEach((name, i) => {
    const [bg, fg] = BOARDS[i % BOARDS.length], x = (i % 2) * 512, y = (i >> 1) * 128;
    g.fillStyle = bg; g.fillRect(x, y, 512, 128);
    g.strokeStyle = fg; g.lineWidth = 3; g.strokeRect(x + 10, y + 10, 492, 108);
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `600 ${i % 3 ? 52 : 48}px ${i % 3 === 1 ? 'Georgia, serif' : 'Trebuchet MS, Arial, sans-serif'}`;
    g.fillText(name, x + 256, y + 68, 450);
  });
  signTex = keep(new THREE.CanvasTexture(c));
  signTex.colorSpace = THREE.SRGBColorSpace; signTex.anisotropy = 8;
  return signTex;
}

const col = (hex) => new THREE.Color(hex);
const pick = (r, list) => list[(r() * list.length) | 0];
const WALLS = {
  0: ['#cdbf9f', '#c4b49a', '#b3b8b0', '#c0a78d', '#d2ccbc', '#9ca89f', '#ab8c7a', '#b99a6c', '#939ea8', '#dad5c7', '#a7a39a', '#c9ab8c'],
  1: ['#8d503d', '#7b4a3a', '#9b6a52', '#653f35', '#a48064', '#7f6052', '#93452f', '#b59a7c'],
  2: ['#b5a78d', '#9f998d', '#c0b59f', '#8b877e', '#a8957a'],
  3: ['#cfd0cc', '#8b9096', '#55595f', '#a89a84', '#6d7f86', '#d9d3c2'],
};
const FRAMES = ['#e6e1d3', '#e6e1d3', '#d8cfb6', '#24382f', '#2b2f35', '#5b2a22', '#5c6e7a', '#6a4a30'];
const DOORS = ['#4a2c1e', '#1f3a30', '#22304a', '#5a231c', '#33302c', '#6b6a62'];
const AWNINGS = [['#7c2f27', '#e8e0c8'], ['#1f4a3a', '#e8e0c8'], ['#2c4766', '#dcd8cc'], ['#8a6a1f', '#efe6cc'], ['#3d3a36', '#3d3a36'], ['#8c5a3a', '#8c5a3a']];
const STONE = col('#bdb3a0'), IRON = col('#2b2d2f'), ZINC = col('#777b7c');

export class Fronts {
  constructor() { this.wall = new Mesh4(); this.trim = new Mesh4(); this.glass = new Mesh4(); this.sign = new Mesh4(); this.last = -1; this.count = 0; }

  /** is this face of a house near enough and turned towards the site? a->b runs left to right seen from outside */
  detailed(a, b) {
    const tx = b[0] - a[0], tz = b[1] - a[1], len = Math.hypot(tx, tz), mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2, d = Math.hypot(mx, mz);
    return len > 3 && d < (DETAIL < 1 ? 105 : 230) && (-tz * -mx + tx * -mz) / (len * (d || 1)) > -0.25;
  }

  /** the style of one house: all its fronts share it */
  style(x, z, h, { office = false, color = null, arch = null } = {}) {
    const r = seeded(Math.abs(Math.round(x * 131 + z * 977 + h * 53)) % 100000 + 1);
    for (let i = 0; i < 4; i++) r();
    if (office) {
      let kind = (r() * 6) | 0;
      if (kind === this.last) kind = (kind + 1 + ((r() * 4) | 0)) % 6;
      this.last = kind;
      const name = ['punched', 'ribbon', 'fins', 'curtain', 'frame', 'loft'][kind];
      const wall = { punched: ['#b7a98e', 2], ribbon: [pick(r, ['#d3cfc2', '#8d9296', '#6e5a4a']), 3], fins: [pick(r, ['#c9c4b6', '#a58f74', '#4b5156']), 3], curtain: [pick(r, ['#3f5159', '#2f3438', '#5a5246']), 3], frame: [pick(r, ['#a29c90', '#bdb6a6', '#8a7d6e']), 0], loft: [pick(r, WALLS[1]), 1] }[name];
      return { r, office: name, wall: col(wall[0]), kind: wall[1], frame: col(pick(r, ['#2b2f35', '#3a3f44', '#7a7f82', '#4a3b2c'])), bay: { punched: 2.5, ribbon: 6, fins: 1.5 + r() * 0.9, curtain: 4.5, frame: 3.4 + r(), loft: 3.2 }[name], floor: 3.3 + r() * 0.5, ground: 4.4 + r() * 0.8 };
    }
    // residential: brick houses stay brick coloured, the rest is plaster, stone or paint
    let kind = arch === 0 || arch === 4 ? 1 : arch === 3 ? (r() < 0.6 ? 2 : 0) : r() < 0.2 ? 1 : r() < 0.2 ? 2 : 0;
    const wall = col(pick(r, WALLS[kind]));
    if (color) wall.copy(col(color));
    let win = (r() * 6) | 0;
    if (win === this.last) win = (win + 1 + ((r() * 4) | 0)) % 6;
    this.last = win;
    const name = ['sash', 'casement', 'arched', 'paired', 'wide', 'french'][win];
    return {
      r, wall, kind, win: name, frame: col(pick(r, FRAMES)),
      bay: { sash: 2.0, casement: 2.45, arched: 2.2, paired: 2.7, wide: 3.1, french: 2.5 }[name] + r() * 0.5,
      floor: 2.85 + r() * 0.55, ground: 3.3 + r() * 1.0, depth: 0.16 + r() * 0.16,
      sill: r() < 0.9, head: (r() * 4) | 0, surround: r() < 0.3, shutters: name !== 'wide' && name !== 'paired' && r() < 0.18,
      balcony: r() < 0.28 ? ((r() * 3) | 0) + 1 : 0, bayWin: r() < 0.22, quoins: kind !== 2 && r() < 0.22, band: r() < 0.6,
      cornice: (r() * 3) | 0, shop: r() < 0.5, awning: r() < 0.6 ? pick(r, AWNINGS) : null, rustic: r() < 0.3, boxes: r() < 0.2,
    };
  }

  /** one front from a to b, height h, in the house's style */
  face(a, b, h, st, { plain = false, ground = true } = {}) {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]), tx = (b[0] - a[0]) / len, tz = (b[1] - a[1]) / len;
    const F = { a, tx, tz, nx: -tz, nz: tx, len, h, seed: st.r() };
    if (st.office) this.officeFace(F, st);
    else this.houseFace(F, st, plain, ground);
  }

  // ---------------- pieces, in face coordinates: u along the wall, y up, d out of the wall
  at(F, u, y, d = 0) { return [F.a[0] + F.tx * u + F.nx * d, y, F.a[1] + F.tz * u + F.nz * d]; }
  /** a flat piece of wall; under = height of the sill above it */
  plate(F, st, u0, u1, y0, y1, d = 0, under = null, tint = null) {
    if (u1 - u0 < 0.01 || y1 - y0 < 0.01) return;
    const k = st.kind, top = (y) => F.h - y, un = (y) => (under === null ? -1 : under - y);
    this.wall.quad([this.at(F, u0, y0, d), this.at(F, u1, y0, d), this.at(F, u1, y1, d), this.at(F, u0, y1, d)], [[u0, y0], [u1, y0], [u1, y1], [u0, y1]], tint ?? st.wall,
      [[k, un(y0), top(y0), F.seed], [k, un(y0), top(y0), F.seed], [k, un(y1), top(y1), F.seed], [k, un(y1), top(y1), F.seed]]);
  }
  trimQuad(v, c) { this.trim.quad(v, [[0, 0], [1, 0], [1, 1], [0, 1]], c, [0, 0, 0, 0]); }
  /** a box standing out of the wall from d0 to d1 (front, sides, top and bottom) */
  block(F, u0, u1, y0, y1, d0, d1, c) {
    const P = (u, y, d) => this.at(F, u, y, d);
    this.trimQuad([P(u0, y0, d1), P(u1, y0, d1), P(u1, y1, d1), P(u0, y1, d1)], c);
    this.trimQuad([P(u0, y1, d1), P(u1, y1, d1), P(u1, y1, d0), P(u0, y1, d0)], c);
    this.trimQuad([P(u0, y0, d0), P(u1, y0, d0), P(u1, y0, d1), P(u0, y0, d1)], c);
    this.trimQuad([P(u0, y0, d0), P(u0, y0, d1), P(u0, y1, d1), P(u0, y1, d0)], c);
    this.trimQuad([P(u1, y0, d1), P(u1, y0, d0), P(u1, y1, d0), P(u1, y1, d1)], c);
  }
  /** the inner sides of an opening, darker towards the top */
  reveal(F, st, u0, u1, y0, y1, depth, head = true) {
    const P = (u, y, d) => this.at(F, u, y, d), side = st.wall.clone().multiplyScalar(0.72), top = st.wall.clone().multiplyScalar(0.45), sill = st.wall.clone().multiplyScalar(1.05);
    const w = (v, c) => this.wall.quad(v, [[0, 0], [depth, 0], [depth, 1], [0, 1]], c, [st.kind === 1 ? 1 : 0, -1, 9, F.seed]);
    w([P(u0, y0, 0), P(u0, y0, -depth), P(u0, y1, -depth), P(u0, y1, 0)], side);
    w([P(u1, y0, -depth), P(u1, y0, 0), P(u1, y1, 0), P(u1, y1, -depth)], side);
    if (head) w([P(u0, y1, -depth), P(u1, y1, -depth), P(u1, y1, 0), P(u0, y1, 0)], top);
    w([P(u0, y0, 0), P(u1, y0, 0), P(u1, y0, -depth), P(u0, y0, -depth)], sill);
  }
  pane(F, u0, u1, y0, y1, d, kind, frame, rnd) {
    const w = u1 - u0, h = y1 - y0;
    this.glass.quad([this.at(F, u0, y0, d), this.at(F, u1, y0, d), this.at(F, u1, y1, d), this.at(F, u0, y1, d)], [[0, 0], [w, 0], [w, h], [0, h]], frame, [rnd, kind, w, h]);
  }
  /** an opening with everything round it, inside the wall cell [c0, c1] x [y0, y1] */
  opening(F, st, c0, c1, y0, y1, u0, u1, v0, v1, kind, { arched = false, deco = true } = {}) {
    const d = st.depth, r = st.r;
    const spring = arched ? v1 - (u1 - u0) / 2 : v1;
    this.plate(F, st, c0, u0, y0, y1); this.plate(F, st, u1, c1, y0, y1);
    this.plate(F, st, u0, u1, y0, v0, 0, v0);
    if (!arched) this.plate(F, st, u0, u1, v1, y1);
    this.reveal(F, st, u0, u1, v0, spring, d, !arched);
    this.pane(F, u0, u1, v0, v1, -d, kind, st.frame, r() + 0.01);
    if (arched) { // the wall over a round head, and the curved reveal
      const m = (u0 + u1) / 2, R = (u1 - u0) / 2, n = 8, dark = st.wall.clone().multiplyScalar(0.5);
      for (let i = 0; i < n; i++) {
        const p = (k) => [m - Math.cos((Math.PI * k) / n) * R, spring + Math.sin((Math.PI * k) / n) * R], [au, ay] = p(i), [bu, by] = p(i + 1);
        this.wall.quad([this.at(F, au, ay), this.at(F, bu, by), this.at(F, bu, y1), this.at(F, au, y1)], [[au, ay], [bu, by], [bu, y1], [au, y1]], st.wall, [st.kind, -1, F.h - ay, F.seed]);
        this.wall.quad([this.at(F, au, ay, -d), this.at(F, bu, by, -d), this.at(F, bu, by, 0), this.at(F, au, ay, 0)], [[0, 0], [1, 0], [1, 1], [0, 1]], dark, [0, -1, 9, F.seed]);
        // voussoirs standing slightly proud
        const o = 0.17, q = (k) => [m - Math.cos((Math.PI * k) / n) * (R + o), spring + Math.sin((Math.PI * k) / n) * (R + o)];
        const [cu, cy] = q(i), [du, dy] = q(i + 1);
        this.trimQuad([this.at(F, au, ay, 0.05), this.at(F, cu, cy, 0.05), this.at(F, du, dy, 0.05), this.at(F, bu, by, 0.05)], i % 2 ? STONE : STONE.clone().multiplyScalar(0.82));
      }
    }
    if (!deco) return;
    if (st.sill) this.block(F, u0 - 0.1, u1 + 0.1, v0 - 0.09, v0, -d * 0.4, 0.13, STONE);
    const trim = st.kind === 1 ? STONE : st.wall.clone().multiplyScalar(1.22);
    if (st.surround && !arched) {
      this.block(F, u0 - 0.13, u0, v0, v1, 0, 0.045, trim); this.block(F, u1, u1 + 0.13, v0, v1, 0, 0.045, trim);
      this.block(F, u0 - 0.13, u1 + 0.13, v1, v1 + 0.15, 0, 0.07, trim);
    } else if (!arched) {
      if (st.head === 1) this.block(F, u0 - 0.14, u1 + 0.14, v1 + 0.02, v1 + 0.2, 0, 0.06, trim);
      else if (st.head === 2) { this.block(F, u0 - 0.1, u1 + 0.1, v1 + 0.05, v1 + 0.13, 0, 0.18, trim); this.block(F, u0 - 0.06, u1 + 0.06, v1, v1 + 0.05, 0, 0.09, trim); }
      else if (st.head === 3) { const m = (u0 + u1) / 2; this.block(F, m - 0.09, m + 0.09, v1 - 0.02, v1 + 0.3, 0, 0.07, trim); }
    }
    if (st.shutters) {
      const w = (u1 - u0) * 0.5, c = st.shutterColor ??= col(pick(r, ['#3d5a4a', '#56636e', '#7a3b2e', '#4a5a72', '#77705c']));
      if (u0 - w - 0.04 > c0 + 0.02) for (const x of [u0 - w - 0.04, u1 + 0.04]) {
        this.block(F, x, x + w, v0, v1, 0.01, 0.06, c);
        for (let y = v0 + 0.12; y < v1 - 0.08; y += 0.2) this.block(F, x + 0.06, x + w - 0.06, y, y + 0.05, 0.06, 0.075, c);
      }
    }
    if (st.boxes && r() < 0.45) {
      this.block(F, u0 + 0.04, u1 - 0.04, v0 - 0.02, v0 + 0.16, 0.02, 0.24, col('#6b4632'));
      for (let u = u0 + 0.1; u < u1 - 0.2; u += 0.19) this.block(F, u, u + 0.16, v0 + 0.14, v0 + 0.22 + r() * 0.12, 0.03, 0.22, col(pick(r, ['#4c6b31', '#59762f', '#3f5a2c', '#a8423a', '#b9b2a0'])));
    }
  }
  railing(F, u0, u1, y, d, c) {
    this.block(F, u0, u1, y + 0.98, y + 1.04, d - 0.05, d, c);
    this.block(F, u0, u1, y + 0.08, y + 0.11, d - 0.04, d - 0.01, c);
    if (DETAIL >= 1) for (let u = u0 + 0.04; u < u1; u += 0.14) this.trimQuad([this.at(F, u - 0.012, y + 0.08, d - 0.025), this.at(F, u + 0.012, y + 0.08, d - 0.025), this.at(F, u + 0.012, y + 1, d - 0.025), this.at(F, u - 0.012, y + 1, d - 0.025)], c);
    for (const u of [u0, u1]) this.block(F, u - 0.025, u + 0.025, y, y + 1.04, d - 0.05, d, c);
  }

  houseFace(F, st, plain, ownGround = true) {
    const { len, h } = F, r = st.r;
    const ground = plain ? 0 : Math.min(st.ground, h * 0.5);
    const floors = Math.max(1, Math.round((h - ground - 0.45) / st.floor)), fh = (h - ground - 0.45) / floors;
    const n = Math.max(1, Math.round(len / st.bay)), bw = len / n;
    const size = { sash: [1.0, 1.7], casement: [1.3, 1.5], arched: [1.05, 1.9], paired: [0.68, 1.6], wide: [1.95, 1.42], french: [1.12, 2.25] }[st.win];
    const kind = { sash: 0, casement: 1, arched: 2, paired: 0, wide: 3, french: 6 }[st.win];
    const balFloor = st.balcony ? Math.min(floors - 1, st.balcony - 1) : -1;
    const bayAt = !plain && st.bayWin && n >= 3 && floors >= 2 ? 1 + ((r() * (n - 2)) | 0) : -1, bayTop = Math.min(floors, 2 + ((r() * 2) | 0));
    for (let f = 0; f < floors; f++) {
      const y0 = ground + f * fh, y1 = y0 + fh;
      const french = st.win === 'french' || (f === balFloor && st.win !== 'wide');
      for (let i = 0; i < n; i++) {
        const c0 = i * bw, c1 = c0 + bw, m = (c0 + c1) / 2;
        if (i === bayAt && f < bayTop) { this.plate(F, st, c0, c1, y0, y1); continue; }
        const ww = Math.min(size[0], bw - 0.55);
        const wh = Math.min(french ? 2.3 : size[1] * (f === floors - 1 && floors > 2 ? 0.86 : 1), fh - (french ? 0.45 : 0.95));
        const v0 = y0 + (french ? 0.12 : Math.max(0.62, (fh - wh) * 0.52)), v1 = v0 + wh;
        const opt = { arched: st.win === 'arched' && (f === floors - 1 || f === 0 || st.head === 0) };
        if (st.win === 'paired' && bw > 2 * ww + 0.6) {
          this.opening(F, st, c0, m, y0, y1, m - ww - 0.11, m - 0.11, v0, v1, kind, opt);
          this.opening(F, st, m, c1, y0, y1, m + 0.11, m + ww + 0.11, v0, v1, kind, opt);
        } else this.opening(F, st, c0, c1, y0, y1, m - ww / 2, m + ww / 2, v0, v1, french ? 6 : kind, opt);
        if (french && f !== balFloor) this.railing(F, m - ww / 2 - 0.08, m + ww / 2 + 0.08, v0 - 0.08, 0.16, IRON);
      }
      if (f === balFloor && !plain) { // a long balcony or single ones
        const long = r() < 0.4 && bayAt < 0, rail = r() < 0.7 ? IRON : st.frame;
        for (let i = 0; i < (long ? 1 : n); i++) {
          if (!long && (i === bayAt || r() < 0.25)) continue;
          const u0 = long ? 0.25 : i * bw + bw * 0.12, u1 = long ? len - 0.25 : (i + 1) * bw - bw * 0.12;
          this.block(F, u0, u1, y0 - 0.02, y0 + 0.13, 0, 0.85, STONE);
          for (let u = u0 + 0.2; u < u1; u += 1.8) this.block(F, u, u + 0.14, y0 - 0.35, y0 - 0.02, 0, 0.35, STONE);
          this.railing(F, u0 + 0.05, u1 - 0.05, y0 + 0.13, 0.82, rail);
          for (const u of [u0 + 0.05, u1 - 0.05]) this.block(F, u - 0.02, u + 0.02, y0 + 1.11, y0 + 1.15, 0, 0.82, rail);
        }
      }
    }
    if (bayAt >= 0) this.bayWindow(F, st, bayAt * bw, (bayAt + 1) * bw, ground, fh, bayTop);
    this.plate(F, st, 0, len, ground + floors * fh, h);
    if (!plain && ownGround) this.groundFloor(F, st, ground);
    else if (!plain) this.plate(F, st, 0, len, 0, ground); // the builder puts its own door or shop on it
    // cornice, string course, quoins, downpipe
    const trim = st.kind === 1 ? STONE.clone().multiplyScalar(0.9) : st.wall.clone().multiplyScalar(1.18);
    if (st.band && !plain) this.block(F, 0, len, ground - 0.1, ground + 0.1, 0, 0.13, trim);
    this.block(F, -0.05, len + 0.05, h - 0.2, h, 0, 0.28 + 0.1 * st.cornice, trim);
    this.block(F, -0.03, len + 0.03, h - 0.34, h - 0.2, 0, 0.15, trim);
    if (st.cornice === 2 && DETAIL >= 1) for (let u = 0.2; u < len - 0.2; u += 0.42) this.block(F, u, u + 0.16, h - 0.5, h - 0.34, 0, 0.2, trim);
    if (st.quoins && !plain) for (let y = 0.6, k = 0; y < h - 0.8; y += 0.42, k++) {
      const w = k % 2 ? 0.34 : 0.55;
      this.block(F, 0, w, y, y + 0.34, 0, 0.05, trim); this.block(F, len - w, len, y, y + 0.34, 0, 0.05, trim);
    }
    if (!plain && r() < 0.75) {
      const u = r() < 0.5 ? 0.2 : len - 0.32;
      this.block(F, u, u + 0.11, 0.1, h - 0.45, 0.05, 0.16, ZINC);
      this.block(F, u - 0.08, u + 0.19, h - 0.68, h - 0.45, 0.02, 0.24, ZINC);
    }
  }

  bayWindow(F, st, c0, c1, ground, fh, floors) {
    const out = 0.7, a = c0 + 0.08, b = c1 - 0.08, chamfer = st.r() < 0.6 ? 0.45 : 0.02;
    const pts = [this.at(F, a, 0, 0), this.at(F, a + chamfer, 0, out), this.at(F, b - chamfer, 0, out), this.at(F, b, 0, 0)];
    const top = ground + floors * fh, trim = st.wall.clone().multiplyScalar(1.15);
    for (let s = 0; s < 3; s++) {
      const p = [pts[s][0], pts[s][2]], q = [pts[s + 1][0], pts[s + 1][2]], len = Math.hypot(q[0] - p[0], q[1] - p[1]);
      const G = { a: p, tx: (q[0] - p[0]) / len, tz: (q[1] - p[1]) / len, nx: -(q[1] - p[1]) / len, nz: (q[0] - p[0]) / len, len, h: top + 0.3, seed: F.seed };
      for (let f = 0; f < floors; f++) {
        const y0 = ground + f * fh, y1 = y0 + fh, ww = len - 0.3;
        if (ww < 0.4) { this.plate(G, st, 0, len, y0, y1); continue; }
        this.opening(G, { ...st, depth: 0.1, surround: false, head: 0, shutters: false, boxes: false }, 0, len, y0, y1, 0.15, len - 0.15, y0 + 0.75, y1 - 0.3, ww > 1.6 ? 3 : 0);
        this.block(G, 0, len, y0 - 0.08, y0 + 0.09, -0.03, 0.08, trim);
      }
      this.block(G, -0.04, len + 0.04, top - 0.05, top + 0.24, -0.02, 0.14, trim);
      this.block(G, 0, len, ground - 0.3, ground, -0.3, 0.05, trim);
    }
    const lid = [this.at(F, a, top + 0.24, 0), this.at(F, a + chamfer, top + 0.24, out), this.at(F, b - chamfer, top + 0.24, out), this.at(F, b, top + 0.24, 0)];
    this.trimQuad(lid, ZINC);
    this.trimQuad([this.at(F, a, ground - 0.3, 0), this.at(F, b, ground - 0.3, 0), this.at(F, b - chamfer, ground - 0.3, out), this.at(F, a + chamfer, ground - 0.3, out)], trim);
  }

  groundFloor(F, st, gh) {
    const { len } = F, r = st.r;
    const base = st.rustic ? { ...st, kind: 2, wall: col(pick(r, WALLS[2])) } : st;
    const n = Math.max(1, Math.round(len / 3.6)), bw = len / n, door = (r() * n) | 0, shop = st.shop && len > 6;
    const deep = { ...base, depth: 0.3, sill: !shop, surround: false, head: 0, shutters: false, boxes: false, frame: shop ? col(pick(r, ['#1f3a30', '#22304a', '#4a2c1e', '#2b2d2f', '#d8d0ba'])) : st.frame };
    for (let i = 0; i < n; i++) {
      const c0 = i * bw, c1 = c0 + bw, m = (c0 + c1) / 2;
      if (i === door) {
        const w = Math.min(1.35, bw - 0.6), top = Math.min(gh - 0.55, 2.75);
        this.plate(F, base, c0, m - w / 2, 0, gh); this.plate(F, base, m + w / 2, c1, 0, gh); this.plate(F, base, m - w / 2, m + w / 2, top, gh);
        this.reveal(F, base, m - w / 2, m + w / 2, 0, top, 0.32);
        const paint = col(pick(r, DOORS));
        this.block(F, m - w / 2, m + w / 2, 0, top - 0.5, -0.34, -0.28, paint);
        for (const [y0, y1] of [[0.25, 0.95], [1.15, top - 0.75]]) for (const s of [-1, 1]) this.block(F, m + s * w * 0.25 - w * 0.17, m + s * w * 0.25 + w * 0.17, y0, y1, -0.28, -0.25, paint.clone().multiplyScalar(1.3));
        this.pane(F, m - w / 2, m + w / 2, top - 0.5, top, -0.3, 1, deep.frame, r());
        this.block(F, m - w / 2 - 0.25, m + w / 2 + 0.25, 0, 0.16, -0.3, 0.3, STONE);
        if (r() < 0.6) this.block(F, m - w / 2 - 0.3, m + w / 2 + 0.3, top + 0.08, top + 0.2, 0, 0.6, st.awning ? col(st.awning[0]) : STONE);
      } else if (shop) {
        this.opening(F, deep, c0, c1, 0, gh, c0 + 0.22, c1 - 0.22, 0.55, Math.min(gh - 0.85, 3.0), 4, { deco: false });
        this.block(F, c0 + 0.16, c1 - 0.16, 0.05, 0.55, -0.05, 0.08, deep.frame);
      } else {
        this.opening(F, deep, c0, c1, 0, gh, m - 0.62, m + 0.62, 1.05, Math.min(gh - 0.6, 2.85), st.win === 'arched' ? 2 : 1, { arched: st.win === 'arched' });
        if (r() < 0.3) for (let u = m - 0.55; u < m + 0.6; u += 0.22) this.block(F, u, u + 0.035, 1.05, 2.0, 0.02, 0.06, IRON);
      }
    }
    this.block(F, 0, len, 0, 0.45, -0.02, 0.06, col('#6f6a61')); // plinth
    if (!shop) return;
    const top = Math.min(gh - 0.85, 3.0), sign = (r() * SHOPS.length) | 0, sw = Math.min(len - 0.8, 3.4 + r() * 1.6), su = 0.4 + r() * Math.max(0, len - 0.8 - sw);
    const sy = top + 0.14, sh = Math.min(0.6, gh - sy - 0.12);
    if (sh > 0.3) {
      this.block(F, su, su + sw, sy, sy + sh, 0, 0.07, deep.frame);
      const x = (sign % 2) * 0.5, y = 1 - (sign >> 1) / 8;
      this.sign.quad([this.at(F, su + 0.04, sy + 0.03, 0.085), this.at(F, su + sw - 0.04, sy + 0.03, 0.085), this.at(F, su + sw - 0.04, sy + sh - 0.03, 0.085), this.at(F, su + 0.04, sy + sh - 0.03, 0.085)],
        [[x, y - 0.125], [x + 0.5, y - 0.125], [x + 0.5, y], [x, y]], col('#ffffff'), [0, 0, 0, 0]);
    }
    if (st.awning) {
      const [c1, c2] = st.awning, u0 = su - 0.1, u1 = su + sw + 0.1, y1 = top + 0.06, y0 = top - 0.45, d = 1.05;
      for (let u = u0, k = 0; u < u1 - 0.05; u += 0.42, k++) {
        const e = Math.min(u1, u + 0.42), c = col(k % 2 ? c2 : c1);
        this.trimQuad([this.at(F, u, y0, d), this.at(F, e, y0, d), this.at(F, e, y1, 0.05), this.at(F, u, y1, 0.05)], c);
        this.trimQuad([this.at(F, u, y1, 0.05), this.at(F, e, y1, 0.05), this.at(F, e, y0, d), this.at(F, u, y0, d)], c.clone().multiplyScalar(0.7));
        this.trimQuad([this.at(F, u, y0 - 0.18, d), this.at(F, e, y0 - 0.14, d), this.at(F, e, y0, d), this.at(F, u, y0, d)], c);
      }
    }
  }

  officeFace(F, st) {
    const { len, h } = F, r = st.r, name = st.office;
    const gh = Math.min(st.ground, h * 0.4), floors = Math.max(1, Math.round((h - gh - 0.6) / st.floor)), fh = (h - gh - 0.6) / floors;
    const n = Math.max(1, Math.round(len / st.bay)), bw = len / n, dark = st.frame;
    // the ground floor: a glazed lobby between piers, a canopy over the door
    const gn = Math.max(1, Math.round(len / 4.5)), gw = len / gn, door = (r() * gn) | 0;
    const stone = { ...st, kind: 2, wall: col(pick(r, ['#8b877e', '#6e6a64', '#a89c86', '#55524e'])) };
    for (let i = 0; i < gn; i++) {
      const c0 = i * gw, c1 = c0 + gw;
      this.plate(F, stone, c0, c0 + 0.3, 0, gh); this.plate(F, stone, c1 - 0.3, c1, 0, gh); this.plate(F, stone, c0 + 0.3, c1 - 0.3, gh - 0.7, gh);
      this.reveal(F, stone, c0 + 0.3, c1 - 0.3, 0, gh - 0.7, 0.5);
      this.pane(F, c0 + 0.3, c1 - 0.3, 0, gh - 0.7, -0.5, 4, dark, r());
      if (i === door) this.block(F, c0 + 0.1, c1 - 0.1, gh - 0.85, gh - 0.68, 0, 1.3, dark);
    }
    this.block(F, 0, len, gh - 0.12, gh + 0.12, 0, 0.18, stone.wall);
    for (let f = 0; f < floors; f++) {
      const y0 = gh + f * fh, y1 = y0 + fh;
      if (name === 'ribbon') {
        this.plate(F, st, 0, len, y0, y0 + 1.0, 0, y0 + 9);
        this.plate(F, st, 0, len, y1 - 0.3, y1);
        this.reveal(F, st, 0, len, y0 + 1.0, y1 - 0.3, 0.2);
        for (let i = 0; i < n; i++) this.pane(F, i * bw, (i + 1) * bw, y0 + 1.0, y1 - 0.3, -0.2, 5, dark, r());
        this.block(F, 0, len, y0 + 0.92, y0 + 1.0, -0.05, 0.16, ZINC);
        this.block(F, 0, len, y1 - 0.3, y1 - 0.18, 0, 0.42, st.wall.clone().multiplyScalar(0.92));
      } else if (name === 'curtain') {
        for (let i = 0; i < n; i++) {
          this.pane(F, i * bw, (i + 1) * bw, y0 + 0.75, y1, -0.05, 5, dark, r());
          this.pane(F, i * bw, (i + 1) * bw, y0, y0 + 0.75, -0.05, 5, st.wall, 0.96 + r() * 0.001);
        }
        this.block(F, 0, len, y0 - 0.03, y0 + 0.05, -0.06, 0.02, dark);
        this.block(F, 0, len, y0 + 0.73, y0 + 0.79, -0.06, 0.01, dark);
      } else if (name === 'fins') {
        this.plate(F, st, 0, len, y0, y0 + 0.55, -0.04);
        for (let i = 0; i < n; i++) this.pane(F, i * bw, (i + 1) * bw, y0 + 0.55, y1, -0.06, 5, dark, r());
      } else {
        const sill = name === 'loft' ? 0.75 : name === 'frame' ? 0.45 : 0.9, lintel = name === 'loft' ? 0.55 : name === 'frame' ? 0.35 : 0.6;
        const side = name === 'loft' ? 0.45 : name === 'frame' ? 0.2 : 0.55;
        const deep = { ...st, depth: name === 'frame' ? 0.45 : name === 'punched' ? 0.34 : 0.22, sill: name !== 'frame', surround: false, head: name === 'loft' ? 1 : 0, shutters: false, boxes: false };
        for (let i = 0; i < n; i++) this.opening(F, deep, i * bw, (i + 1) * bw, y0, y1, i * bw + side, (i + 1) * bw - side, y0 + sill, y1 - lintel, name === 'loft' ? 3 : 1);
        if (name === 'frame') this.block(F, 0, len, y0 - 0.1, y0 + 0.14, 0, 0.14, st.wall.clone().multiplyScalar(1.1));
      }
    }
    const top = gh + floors * fh;
    if (name === 'fins') for (let i = 0; i <= n; i++) this.block(F, Math.max(0, i * bw - 0.08), Math.min(len, i * bw + 0.08), gh, top + 0.5, -0.06, 0.42, st.wall);
    if (name === 'curtain') for (let i = 0; i <= n * 3; i++) { const u = Math.min(len - 0.06, Math.max(0, (i * bw) / 3 - 0.03)); this.block(F, u, u + 0.06, gh, top, -0.06, 0.04, dark); }
    if (name === 'frame') for (let i = 0; i <= n; i++) this.block(F, Math.max(0, i * bw - 0.2), Math.min(len, i * bw + 0.2), gh, top, 0, 0.2, st.wall.clone().multiplyScalar(1.06));
    this.plate(F, st, 0, len, top, h);
    this.block(F, -0.05, len + 0.05, h - 0.18, h + 0.02, 0, name === 'punched' || name === 'loft' ? 0.45 : 0.12, name === 'loft' ? STONE : st.wall.clone().multiplyScalar(1.1));
    if (name === 'punched') this.block(F, 0, len, top - 0.05, top + 0.1, 0, 0.2, st.wall.clone().multiplyScalar(1.15));
  }

  /** the meshes for everything built so far */
  meshes() {
    const out = [];
    if (this.wall.i.length) out.push(this.wall.mesh(wallMaterial(), true));
    if (this.trim.i.length) out.push(this.trim.mesh(trimMaterial(), true));
    if (this.glass.i.length) out.push(this.glass.mesh(glassMaterial(), false));
    if (this.sign.i.length) out.push(this.sign.mesh(new THREE.MeshStandardMaterial({ map: signTexture(), vertexColors: true, roughness: 0.6 }), false));
    return out;
  }
}
