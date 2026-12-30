// The town between the four contracts: streets, rows of houses, trees, cars, the quay. Few draw calls: every house is a
// handful of quads, its windows, frames, shops and curtains are drawn by the shader in true metres.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { bar, box, merge, seeded } from '../look/geo.js';
import { KINDS, buildTower } from '../look/world/towers.js';
import { HASH } from './dawn.js';

export const QUAY = 40; // z of the quay's edge; the water lies in front of it
const BLOCK_W = 48, PITCH_X = 62, BLOCK_D = 44, PITCH_Z = 58;
/** middle of the block in row k (0: at the quay), column i. Every second row is moved by half a block */
export const blockAt = (i, k) => [i * PITCH_X + (k % 2 ? PITCH_X / 2 : 0), -4 - k * PITCH_Z];

// ---------------- quads
class Quads {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.h = []; this.i = []; }
  quad(a, b, c, d, uv, color, h) {
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]], l = Math.hypot(...n) || 1;
    const k = this.p.length / 3;
    [a, b, c, d].forEach((v, j) => { this.p.push(...v); this.n.push(n[0] / l, n[1] / l, n[2] / l); this.u.push(...uv[j]); this.c.push(color.r, color.g, color.b); this.h.push(...h); });
    this.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    for (const [name, list, size] of [['position', this.p, 3], ['normal', this.n, 3], ['uv', this.u, 2], ['color', this.c, 3], ['aHouse', this.h, 4]]) g.setAttribute(name, new THREE.Float32BufferAttribute(list, size));
    g.setIndex(this.i);
    return g;
  }
}

/** walls with windows. aHouse: seed, metres per window, metres per floor, height (negative: an office tower) */
function facadeMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0 });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aHouse; flat varying vec4 vH; varying vec2 vM;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vH = aHouse; vM = uv;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      flat varying vec4 vH; varying vec2 vM; ${HASH}
      float gGlass, gLit; vec3 gTurn;
      float inside(vec2 f, vec2 lo, vec2 hi, vec2 w){ vec2 a = smoothstep(lo - w, lo + w, f) * (1.0 - smoothstep(hi - w, hi + w, f)); return a.x * a.y; }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      {
        float seed = vH.x, H = abs(vH.w); bool office = vH.w < 0.0;
        gGlass = 0.0; gLit = 0.0; gTurn = vec3(0.0);
        vec3 wall = diffuseColor.rgb;
        float n1 = fbm(vM * 0.35 + seed * 31.0), n2 = vn(vM * vec2(1.6, 0.25) + seed * 7.0);
        wall *= 0.84 + n1 * 0.34 - smoothstep(0.55, 0.95, n2) * 0.14;
        float shopH = office ? 5.0 : 3.9;
        bool ground = vM.y < shopH;
        vec2 size = ground ? vec2(vH.y * 1.9, shopH) : vec2(vH.y, vH.z);
        vec2 q = ground ? vM : vM - vec2(0.0, shopH);
        vec2 cell = q / size, id = floor(cell), f = fract(cell);
        vec2 w = max(fwidth(q / size), vec2(1e-4)) * 0.75;
        float far = clamp(max(w.x, w.y) * 2.2 - 0.25, 0.0, 1.0);          // too small to draw: the average instead
        float k1 = h21(id + seed * 53.0), k2 = h21(id * 1.7 + seed * 91.0);
        vec2 lo, hi;
        float hx = office ? 0.46 : mix(0.20, 0.31, h21(vec2(seed, 2.0)));
        if (ground) { lo = vec2(0.09, 0.05); hi = vec2(0.91, 0.70); }
        else if (office) {                                                 // the same four as in the levels, world/neighbours.js
          float look = h21(vec2(seed, 6.6));
          if (look < 0.3) { lo = vec2(-0.05, 0.34); hi = vec2(1.05, 0.90); }
          else if (look < 0.55) { lo = vec2(0.22, -0.05); hi = vec2(0.78, 1.05); }
          else if (look < 0.75) { lo = vec2(0.03, 0.06); hi = vec2(0.97, 0.97); }
          else { lo = vec2(0.24, 0.22); hi = vec2(0.76, 0.82); }
        }
        else { lo = vec2(0.5 - hx, 0.24); hi = vec2(0.5 + hx, 0.80); }
        bool blank = !ground && !office && vM.y > H - 1.1;                 // the wall below the eaves
        float hole = blank ? 0.0 : inside(f, lo, hi, w);
        vec2 fr = vec2(0.075) / size;
        float pane = blank ? 0.0 : inside(f, lo + fr, hi - fr, w);
        float bars = office ? 0.0 : (1.0 - smoothstep(0.02, 0.02 + w.x * 2.0, abs(f.x - 0.5) - 0.012)) + (1.0 - smoothstep(0.0, w.y * 2.0, abs(f.y - mix(lo.y, hi.y, 0.68)) - 0.008));
        pane *= 1.0 - clamp(bars, 0.0, 1.0);
        // stone round the hole, the sill, lines between the floors
        float trim = blank ? 0.0 : inside(f, lo - vec2(0.14, 0.12) / size, hi + vec2(0.14, 0.22) / size, w) - hole;
        wall = mix(wall, mix(wall, vec3(0.86, 0.82, 0.74), 0.62), trim * (office ? 0.0 : 0.85));
        float band = 1.0 - smoothstep(0.0, 0.10 + fwidth(vM.y), abs(vM.y - shopH) - 0.16);
        band = max(band, 1.0 - smoothstep(0.0, 0.08 + fwidth(vM.y), abs(vM.y - (H - 0.35)) - 0.3));
        wall = mix(wall, vec3(0.78, 0.74, 0.66), band * 0.6);
        wall *= 1.0 - 0.38 * (1.0 - smoothstep(0.0, 0.25 + fwidth(vM.y), abs(vM.y - (H - 0.95))));
        // the shop: a painted board above the glass
        if (ground && !office) {
          float board = inside(f, vec2(0.05, 0.74), vec2(0.95, 0.93), w);
          vec3 paint = 0.5 + 0.42 * cos(6.283 * (k1 + vec3(0.0, 0.33, 0.62)));
          wall = mix(wall * 0.72, paint * vec3(0.42, 0.40, 0.36), board * step(0.35, h21(vec2(seed, 9.0))));
        }
        vec3 frame = office ? vec3(0.16, 0.18, 0.20) : mix(vec3(0.80, 0.78, 0.72), vec3(0.13, 0.17, 0.16), step(0.62, h21(vec2(seed, 5.0))));
        vec3 deep = mix(vec3(0.055, 0.07, 0.085), vec3(0.34, 0.31, 0.27), step(0.72, k2) * smoothstep(0.55, 0.60, f.y) * (ground ? 0.0 : 1.0));
        deep *= mix(0.35, 1.0, smoothstep(0.0, 0.20, hi.y - f.y));          // the lintel's shadow in the hole
        vec3 col = mix(wall, frame, hole);
        col = mix(col, deep, pane);
        float share = office ? 0.62 : ground ? 0.45 : hx * 2.0 * 0.5;
        vec3 mean = mix(wall, vec3(0.10, 0.11, 0.13), blank ? 0.0 : share);
        diffuseColor.rgb = mix(col, mean, far);
        gGlass = mix(pane, blank ? 0.0 : share * 0.8, far);
        gLit = (step(ground ? 0.55 : 0.93, k1) * pane) * (1.0 - far) + far * 0.02;
        gTurn = (vec3(k1, k2, h21(id + 3.3 + seed)) - 0.5) * 0.10 * (1.0 - far);
      }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, 0.07, gGlass);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor = 0.0;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal = normalize(normal + (viewMatrix * vec4(gTurn, 0.0)).xyz * gGlass);')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.specularColorBlended = mix(material.specularColorBlended, vec3(0.5, 0.52, 0.55), gGlass);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += vec3(1.0, 0.62, 0.26) * gLit * 0.75;');
  };
  m.customProgramCacheKey = () => 'menu-facade';
  return m;
}

function roofMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aHouse; flat varying vec4 vH; varying vec2 vM;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vH = aHouse; vM = uv;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nflat varying vec4 vH; varying vec2 vM; ${HASH}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { float t = vH.y; vec2 q = vM / vec2(0.34, 0.30); q.x += 0.5 * mod(floor(q.y), 2.0); vec2 f = fract(q), w = fwidth(vM / vec2(0.34, 0.30));
        float keep = t * (1.0 - clamp(max(w.x, w.y) * 1.6 - 0.2, 0.0, 1.0));
        diffuseColor.rgb *= 0.80 + 0.40 * fbm(vM * 0.5 + vH.x * 17.0) + keep * (h21(floor(q)) - 0.5) * 0.34;
        diffuseColor.rgb *= 1.0 - keep * 0.45 * (1.0 - smoothstep(0.0, 0.18, f.y)); }`);
  };
  m.customProgramCacheKey = () => 'menu-roof';
  return m;
}

const WALLS = ['#b5674a', '#c9a77c', '#d8cdb8', '#a9563f', '#b9b4a8', '#c98f63', '#e0d9c9', '#8f8a84', '#c7b299', '#9c6a52', '#d9b98c', '#aeb7b8'].map((c) => new THREE.Color(c));
const TILES = ['#6e4437', '#7a4a3a', '#44494f', '#565352', '#5f463c', '#4c4a4b'].map((c) => new THREE.Color(c));
const POT = new THREE.Color('#6b5247');
const FLAT = ['#7c7a76', '#8b8780', '#6b6c6e'].map((c) => new THREE.Color(c));

/** one house on the ground x0..x1, z0..z1. along: the direction of its ridge */
function house(walls, roofs, r, x0, z0, x1, z1, h, { office = false, along = 'x', color = null } = {}) {
  const seed = r(), bay = office ? 1.5 : 2.1 + r(0.9), fl = office ? 3.6 : 3.05 + r(0.25), wh = [seed, bay, fl, office ? -h : h];
  const tint = (color ?? WALLS[r(WALLS.length) | 0]).clone().multiplyScalar(0.9 + r(0.2));
  const side = (a, b) => { const len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(len / bay)) * bay; walls.quad([a[0], 0, a[1]], [b[0], 0, b[1]], [b[0], h, b[1]], [a[0], h, a[1]], [[0, 0], [n, 0], [n, h], [0, h]], tint, wh); };
  side([x0, z1], [x1, z1]); side([x1, z1], [x1, z0]); side([x1, z0], [x0, z0]); side([x0, z0], [x0, z1]);
  const lid = (ax, az, bx, bz, y, c) => roofs.quad([ax, y, bz], [bx, y, bz], [bx, y, az], [ax, y, az], [[0, 0], [bx - ax, 0], [bx - ax, bz - az], [0, bz - az]], c, [seed, 0, 0, 0]);
  const crate = (ax, az, bx, bz, y0, y1, c) => {
    const v = [seed, 0, 0, 0], uv = [[0, 0], [2, 0], [2, 2], [0, 2]];
    roofs.quad([ax, y0, bz], [bx, y0, bz], [bx, y1, bz], [ax, y1, bz], uv, c, v); roofs.quad([bx, y0, bz], [bx, y0, az], [bx, y1, az], [bx, y1, bz], uv, c, v);
    roofs.quad([bx, y0, az], [ax, y0, az], [ax, y1, az], [bx, y1, az], uv, c, v); roofs.quad([ax, y0, az], [ax, y0, bz], [ax, y1, bz], [ax, y1, az], uv, c, v);
    lid(ax, az, bx, bz, y1, c);
  };
  if (office || r() < 0.34) {
    const c = FLAT[r(FLAT.length) | 0], e = 0.3, p = 0.8;
    lid(x0 + e, z0 + e, x1 - e, z1 - e, h - 0.02, c);
    for (const [ax, az, bx, bz] of [[x0, z0, x1, z0 + e], [x0, z1 - e, x1, z1], [x0, z0 + e, x0 + e, z1 - e], [x1 - e, z0 + e, x1, z1 - e]]) crate(ax, az, bx, bz, h, h + p, tint);
    const n = office ? 3 : 1 + r(2) | 0;
    for (let i = 0; i < n; i++) { const w = r(office ? 7 : 3.4, 1.6), d = r(office ? 5 : 3, 1.4), cx = x0 + 1.5 + w / 2 + r(Math.max(0.1, x1 - x0 - w - 3)), cz = z0 + 1.5 + d / 2 + r(Math.max(0.1, z1 - z0 - d - 3)); crate(cx - w / 2, cz - d / 2, cx + w / 2, cz + d / 2, h, h + r(office ? 4 : 2.6, 1.2), FLAT[r(3) | 0]); }
    return;
  }
  const c = TILES[r(TILES.length) | 0], v = [seed, 1, 0, 0], o = 0.45, rise = (along === 'x' ? z1 - z0 : x1 - x0) * (0.32 + r(0.12)), e = h - 0.12;
  if (along === 'x') {
    const m = (z0 + z1) / 2, L = x1 - x0, S = Math.hypot(rise, (z1 - z0) / 2 + o);
    roofs.quad([x0, e, z1 + o], [x1, e, z1 + o], [x1, h + rise, m], [x0, h + rise, m], [[0, 0], [L, 0], [L, S], [0, S]], c, v);
    roofs.quad([x1, e, z0 - o], [x0, e, z0 - o], [x0, h + rise, m], [x1, h + rise, m], [[0, 0], [L, 0], [L, S], [0, S]], c, v);
    for (const [x, dir] of [[x1, 1], [x0, -1]]) {
      const a = dir > 0 ? [x, h, z1] : [x, h, z0], b = dir > 0 ? [x, h, z0] : [x, h, z1], t = [x, h + rise, m];
      roofs.quad(a, b, t, t, [[0, 0], [1, 0], [1, 1], [0, 1]], tint, [seed, 0, 0, 0]);
    }
    for (let i = 0, n = 1 + (r(2) | 0); i < n; i++) { const cx = x0 + 1 + r(L - 2); crate(cx - 0.55, m - 0.4, cx + 0.55, m + 0.4, h + rise - 0.9, h + rise + 1.3, POT); }
    // dormers towards both streets
    if (L > 8 && r() < 0.6) for (let x = x0 + 2.2; x < x1 - 1.6; x += 3.4) for (const s of [1, -1]) { const zz = m + s * (z1 - z0) * 0.30; crate(x - 0.65, Math.min(zz, zz - s * 1.7), x + 0.65, Math.max(zz, zz - s * 1.7), h, h + rise * 0.4 + 1.25, tint); }
  } else {
    const m = (x0 + x1) / 2, L = z1 - z0, S = Math.hypot(rise, (x1 - x0) / 2 + o);
    roofs.quad([x1 + o, e, z1], [x1 + o, e, z0], [m, h + rise, z0], [m, h + rise, z1], [[0, 0], [L, 0], [L, S], [0, S]], c, v);
    roofs.quad([x0 - o, e, z0], [x0 - o, e, z1], [m, h + rise, z1], [m, h + rise, z0], [[0, 0], [L, 0], [L, S], [0, S]], c, v);
    for (const [z, dir] of [[z1, 1], [z0, -1]]) {
      const a = dir > 0 ? [x0, h, z] : [x1, h, z], b = dir > 0 ? [x1, h, z] : [x0, h, z], t = [m, h + rise, z];
      roofs.quad(a, b, t, t, [[0, 0], [1, 0], [1, 1], [0, 1]], tint, [seed, 0, 0, 0]);
    }
    crate(m - 0.4, z0 + L * 0.3 - 0.5, m + 0.4, z0 + L * 0.3 + 0.5, h + rise - 0.9, h + rise + 1.3, POT);
  }
}

/** trees with many small leaf cards, lit as one round crown */
function treeKit() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d'), rr = seeded(5);
  for (let i = 0; i < 64; i++) {
    const a = rr(7), d = Math.sqrt(rr()) * 54, l = 165 + rr(90);
    g.save(); g.translate(64 + Math.cos(a) * d, 64 + Math.sin(a) * d); g.rotate(rr(7));
    g.fillStyle = `rgb(${l},${l},${l})`; g.beginPath(); g.ellipse(0, 0, 9, 4.6, 0, 0, 7); g.fill(); g.restore();
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const r = seeded(77), cards = [], crown = [];
  for (let i = 0; i < 120; i++) {
    const u = r(1, -1), a = r(6.283), f = Math.sqrt(1 - u * u), d = 0.62 + r(0.38), dir = [f * Math.cos(a), u, f * Math.sin(a)];
    const lobe = 1 + 0.22 * Math.sin(a * 3 + u * 4);
    const q = new THREE.PlaneGeometry(1.5, 1.5);
    q.rotateX(r(6.28)); q.rotateY(r(6.28)); q.rotateZ(r(6.28));
    q.translate(dir[0] * d * 2.3 * lobe, 5 + dir[1] * d * 2.5, dir[2] * d * 2.3 * lobe);
    cards.push(q);
    const nn = new THREE.Vector3(dir[0], dir[1] * 0.8 + 0.3, dir[2]).normalize(), k = 0.62 + 0.38 * (u * 0.5 + 0.5);
    for (let j = 0; j < 4; j++) crown.push(nn.x, nn.y, nn.z, k);
  }
  const leaves = mergeGeometries(cards);
  leaves.setAttribute('crown', new THREE.Float32BufferAttribute(crown, 4));
  const leafMat = new THREE.MeshStandardMaterial({ map, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.8 });
  leafMat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 crown; varying float vK;').replace('#include <defaultnormal_vertex>', 'vec3 transformedNormal = normalMatrix * crown.xyz; vK = crown.w;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vK;').replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
      .replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb *= vK;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * vec3(0.20, 0.17, 0.05);');
  };
  const trunk = new THREE.CylinderGeometry(0.12, 0.2, 4.4, 6);
  trunk.translate(0, 2.2, 0);
  return { leaves, leafMat, trunk, trunkMat: new THREE.MeshStandardMaterial({ color: '#4a3a2e', roughness: 0.95 }) };
}

export function carGeometry() {
  const parts = [
    box(-2.15, 0.35, -0.9, 2.15, 0.95, 0.9, 'x', { t: 0xffffff }), box(-1.35, 0.95, -0.78, 1.0, 1.5, 0.78, 'x', { t: 0x1b2229 }), box(-1.2, 1.46, -0.74, 0.82, 1.54, 0.74, 'x', { t: 0xffffff }),
    box(2.1, 0.55, -0.8, 2.18, 0.75, -0.45, 'x', { t: 0xfff0c8 }), box(2.1, 0.55, 0.45, 2.18, 0.75, 0.8, 'x', { t: 0xfff0c8 }),
  ];
  for (const x of [-1.35, 1.35]) for (const z of [-0.92, 0.72]) parts.push(bar([x, 0.34, z], [x, 0.34, z + 0.2], 0.34, 'x', { t: 0x141414 }));
  return merge(parts, undefined, true);
}
export const carMaterial = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.25 });
const PAINTS = ['#7a1f1a', '#d9d6cf', '#2b3a4a', '#8d9296', '#1f2326', '#a68a4c', '#3f5a4c', '#c8c2b4'];

/** plots: Map of 'i,k' -> anything; those blocks stay free. detail: 1 or less */
export function buildTown(M, plots, detail = 1) {
  const r = seeded(1931), out = new THREE.Group(), walls = new Quads(), roofs = new Quads(), ground = [], trees = [], cars = [];
  const slab = (x0, z0, x1, z1, y, m, t) => ground.push(box(x0, y - 0.35, z0, x1, y, z1, m, { skip: [3], ...(t && { t }) }));
  const line = (x0, z0, x1, z1, y = 0.012) => ground.push(box(x0, y - 0.02, z0, x1, y, z1, 'line', { skip: [0, 1, 3, 4, 5] }));

  // the road network lies under everything, the blocks stand on their pavements
  slab(-640, -760, 760, QUAY - 9, 0, 'lot', 0xd9cbb8);
  slab(-640, QUAY - 9, 760, QUAY, 0.14, 'paving', 0xffeeda);
  ground.push(box(-640, -4, QUAY - 0.02, 760, 0.1, QUAY + 0.25, 'frame', { t: 0x9a958c }), box(-640, 0.1, QUAY - 0.7, 760, 0.34, QUAY + 0.32, 'stone', { t: 0xd8d2c4 }));
  for (let x = -300; x < 600; x += 7) { ground.push(bar([x, 0.3, QUAY - 0.2], [x, 0.85, QUAY - 0.2], 0.16, 'dark'), box(x - 0.24, 0.8, QUAY - 0.44, x + 0.24, 0.92, QUAY + 0.04, 'dark')); }
  for (let x = -250; x < 560; x += 22) for (const s of [-0.9, 0.9]) ground.push(bar([x + 3, -3, QUAY + 0.7], [x + 3, 1.3, QUAY + 0.7], 0.2, 'wood'), box(x + s - 0.05 + 8, -2, QUAY + 0.25, x + s + 0.05 + 8, 0.3, QUAY + 0.4, 'rust'));

  const lamp = (x, z) => { ground.push(bar([x, 0.1, z], [x, 6.2, z], 0.07, 'dark'), box(x - 0.9, 6.15, z - 0.05, x + 0.9, 6.25, z + 0.05, 'dark'), box(x - 0.95, 6.02, z - 0.13, x - 0.5, 6.16, z + 0.13, 'lamp'), box(x + 0.5, 6.02, z - 0.13, x + 0.95, 6.16, z + 0.13, 'lamp')); };
  for (let x = -196; x < 560; x += 18) { lamp(x, QUAY - 2.2); if (Math.abs(x) < 210 || x > 300) trees.push([x + 9, QUAY - 6.6, 0.78 + r(0.25)]); }

  // the towers stand in two groups, left and right of the four contracts, with low town and sky between them
  const group = (x, z) => Math.exp(-(((x + 175) / 85) ** 2) - ((z + 420) / 260) ** 2) * 0.8 + Math.exp(-(((x - 265) / 95) ** 2) - ((z + 430) / 260) ** 2);
  let kinds = 0;
  const ROWS = 11, near = (x, k) => (Math.abs(x - 40) < 170 || Math.abs(x - 402) < 150) && k < 4;
  for (let k = 0; k < ROWS; k++) {
    const span = 6 + k * 0.6 | 0;
    // the street in front of this row, with its worn marks
    const zs = blockAt(0, k)[1] + BLOCK_D / 2 + 7;
    if (k < 5) for (let x = -260; x < 580; x += 6) line(x, zs - 0.07, x + 2.6, zs + 0.07);
    for (let i = -span; i <= span + (k < 6 ? 5 : 2); i++) {
      const [cx, cz] = blockAt(i, k), x0 = cx - BLOCK_W / 2, x1 = cx + BLOCK_W / 2, z0 = cz - BLOCK_D / 2, z1 = cz + BLOCK_D / 2;
      if (k < 5 && cx > -220 && cx < 580) for (let z = z0; z < z1; z += 6) line(x1 + 7 - 0.07, z, x1 + 7 + 0.07, z + 2.6);
      if (plots.has(`${i},${k}`)) { // a building site: worn ground, the pavement round it, a fence
        slab(x0, z0, x1, z1, 0.14, 'paving', 0xd2ccc0);
        slab(x0 + 2, z0 + 2, x1 - 2, z1 - 2, 0.16, 'gravel', 0xffe2b8);
        // site things at the back: containers, a hut, sand, cable drums
        const crate = (x, z, w, d, h, t, m = 'paintflat') => ground.push(box(x, 0.16, z, x + w, 0.16 + h, z + d, m, { t }));
        crate(x0 + 3.4, z0 + 3.2, 6.1, 2.4, 2.6, 0x2f5d73); crate(x0 + 10.2, z0 + 3.2, 6.1, 2.4, 2.6, 0xb4572c); crate(x0 + 5, z0 + 3.3, 6.1, 2.4, 5.1, 0x8d9296); crate(x1 - 10, z0 + 3.2, 6.4, 2.6, 2.8, 0xe6dfcf); crate(x1 - 9.8, z0 + 5.75, 1.1, 0.1, 2.1, 0x3b4044);
        for (let n = 0; n < 4; n++) ground.push({ ...bar([x0 + 4.4 + n * 2.1, 0.7, z1 - 4], [x0 + 5.4 + n * 2.1, 0.7, z1 - 4], 0.62, 'wood'), seg: 14 });
        ground.push({ ...bar([x1 - 6, 0.1, z1 - 6.4], [x1 - 6, 1.9, z1 - 6.4], 3.1, 'gravel', { t: 0xffdcae }), r1: 0.3, seg: 14 }, { ...bar([x1 - 10.6, 0.1, z1 - 5.4], [x1 - 10.6, 1.3, z1 - 5.4], 2.2, 'earth', { t: 0xffffff }), r1: 0.2, seg: 12 });
        const f = (ax, az, bx, bz) => { const n = Math.round(Math.hypot(bx - ax, bz - az) / 3.4), ry = Math.atan2(-(bz - az), bx - ax); for (let q = 0; q < n; q++) { const t = (q + 0.5) / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t; ground.push({ k: 'box', c: [x, 1.2, z], s: [3.3, 1.8, 0.004], ry, m: 'mesh', skip: [0, 1, 2, 3] }, { k: 'box', c: [x, 2.1, z], s: [3.3, 0.05, 0.05], ry, m: 'galv' }, { k: 'box', c: [x, 0.3, z], s: [3.3, 0.05, 0.05], ry, m: 'galv' }); } };
        f(x0 + 1.4, z1 - 1.4, x1 - 1.4, z1 - 1.4); f(x1 - 1.4, z1 - 1.4, x1 - 1.4, z0 + 1.4); f(x0 + 1.4, z0 + 1.4, x1 - 1.4, z0 + 1.4); f(x0 + 1.4, z0 + 1.4, x0 + 1.4, z1 - 1.4);
        continue;
      }
      slab(x0, z0, x1, z1, 0.14, 'paving', k > 4 ? 0xb8b2a6 : 0xcfc9bd);
      const kind = r();
      if (kind < 0.07 && k > 0 && k < 6) { // a small park
        slab(x0 + 3, z0 + 3, x1 - 3, z1 - 3, 0.2, 'grass');
        for (let n = 0; n < 16; n++) trees.push([x0 + 5 + r(BLOCK_W - 10), z0 + 5 + r(BLOCK_D - 10), 0.9 + r(0.6)]);
        continue;
      }
      // office towers stand far back, so that the four contracts keep the sky
      const crowd = group(cx, cz);
      if (k > 3 && kind > 0.92 - 0.82 * Math.min(1, crowd * 1.15)) {
        const h = 30 + r(16) + crowd * (42 + r(58)), w = r(30, 22), d = r(28, 21);
        house(walls, roofs, r, x0 + 2, z0 + 2, x1 - 2, z1 - 2, 7 + r(5), { office: true });
        buildTower(walls, roofs, KINDS[(kinds++ * 5) % KINDS.length], { x: cx, z: cz, w, d, h, mast: 6 + r(12) }, r);
        continue;
      }
      // a block: rows of houses round a yard
      const D = 11.5, base = (k < 2 ? 9.5 : 12) + r(3), floor = () => base + (r(3.2) | 0) * 3.1;
      for (const [az, bz] of [[z1 - D, z1 - 1.5], [z0 + 1.5, z0 + D]]) for (let x = x0 + 1.5, end = x1 - 1.5; end - x > 4;) {
        let w = r(15, 8);
        if (end - x - w < 6) w = end - x;
        house(walls, roofs, r, x, az, x + w, bz, floor());
        x += w;
      }
      for (const [ax, bx] of [[x0 + 1.5, x0 + D], [x1 - D, x1 - 1.5]]) house(walls, roofs, r, ax, z0 + D, bx, z1 - D, floor(), { along: 'z' });
      if (k < 5) for (let n = 0; n < 3; n++) trees.push([cx + r(12, -12), cz + r(7, -7), 0.8 + r(0.4)]);
      if (near(cx, k)) for (let x = x0 + 4; x < x1 - 2; x += 5.6) {
        if (r() < 0.62) cars.push([x, z1 + 1.7, r() < 0.5 ? 0 : Math.PI]);
        if (r() < 0.34) trees.push([x + 2.8, z1 - 0.8, 0.62 + r(0.2)]);
      }
    }
  }
  const wallMesh = new THREE.Mesh(walls.geometry(), facadeMaterial()), roofMesh = new THREE.Mesh(roofs.geometry(), roofMaterial());
  for (const m of [wallMesh, roofMesh]) { m.castShadow = m.receiveShadow = true; out.add(m); }

  const byMat = new Map();
  for (const p of ground) (byMat.get(p.m) ?? byMat.set(p.m, []).get(p.m)).push(p);
  for (const [name, list] of byMat) {
    const mesh = new THREE.Mesh(merge(list, undefined, true), M[name]);
    mesh.receiveShadow = true;
    mesh.castShadow = !['lot', 'paving', 'gravel', 'grass', 'line', 'mesh'].includes(name);
    out.add(mesh);
  }

  const kit = treeKit(), n = trees.length, at = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), hue = new THREE.Color();
  const leaves = new THREE.InstancedMesh(kit.leaves, kit.leafMat, n), trunks = new THREE.InstancedMesh(kit.trunk, kit.trunkMat, n);
  trees.forEach(([x, z, s], i) => {
    at.compose(new THREE.Vector3(x, 0.1, z), q.setFromAxisAngle(up, r(6.28)), new THREE.Vector3(s * r(1.15, 0.9), s * r(1.2, 0.9), s * r(1.15, 0.9)));
    leaves.setMatrixAt(i, at); trunks.setMatrixAt(i, at);
    leaves.setColorAt(i, r() < 0.12 ? hue.setHSL(0.10 + r(0.03), 0.62, 0.36) : hue.setHSL(0.21 + r(0.06), 0.42 + r(0.14), 0.20 + r(0.08)));
  });
  for (const m of [leaves, trunks]) { m.castShadow = m.receiveShadow = true; m.computeBoundingSphere(); out.add(m); }

  const parked = new THREE.InstancedMesh(carGeometry(), carMaterial(), Math.max(1, cars.length));
  cars.forEach(([x, z, ry], i) => { parked.setMatrixAt(i, at.compose(new THREE.Vector3(x, 0, z), q.setFromAxisAngle(up, ry), new THREE.Vector3(1, 1, 1))); parked.setColorAt(i, hue.set(PAINTS[r(PAINTS.length) | 0])); });
  parked.castShadow = parked.receiveShadow = true;
  out.add(parked);
  return out;
}
