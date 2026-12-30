// The wreck of the Glass Tower, for the eye only: its glass front as one cloth that bends, cracks, peels off in strips and comes down in
// pieces, and all the loose stuff of the fall, from slab pieces to splinters, down to the pile. Plan: plan.js. Motion: shader.js, on the card.
// Everything is built with the house; setRun fills one table before the plunger; in the fall only the cloth (320 texels) and the pile are sent.
import { aim, inside, keep } from './truth.js';
import * as THREE from 'three';
import { atOnce } from '../breath.js';
import { merge, seeded } from '../geo.js';
import { shownAt } from '../blast/wave.js';
import { windowBreaks } from '../real.js';
import { bars, plate, rock, section, stub } from '../pieces.js';
import { NODES, isWreck, planWreck } from './plan.js';
import { createCrown } from './crown.js';
import { GLASS, MOVE, TEXELS, WIDE } from './shader.js';

export { isWreck };
const NEVER = 1e7;

/** one geometry from several */
function join(geos) {
  let n = 0; for (const g of geos) n += g.attributes.position.count;
  const out = new THREE.BufferGeometry();
  for (const [name, w] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3]]) {
    const a = new Float32Array(n * w); let o = 0;
    for (const g of geos) { a.set(g.attributes[name].array, o); o += g.attributes[name].array.length; }
    out.setAttribute(name, new THREE.BufferAttribute(a, w));
  }
  for (const g of geos) g.dispose();
  return out;
}
const tint = (g, r, gr, b) => { const c = g.attributes.color; for (let i = 0; i < c.count; i++) c.setXYZ(i, c.getX(i) * r, c.getY(i) * gr, c.getZ(i) * b); return g; };
const RUST = [0.42, 0.25, 0.17], STEEL = [0.30, 0.31, 0.33];
const id4 = new THREE.Matrix4(), put = (g, x, y, z, ry = 0, rz = 0) => g.applyMatrix4(id4.makeRotationFromEuler(new THREE.Euler(0, ry, rz)).setPosition(x, y, z));
const white = (g, k) => g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(k), 3));

function crumb() {
  const g = new THREE.TetrahedronGeometry(0.6, 0), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * 1.2, p.getY(i) * 0.8, p.getZ(i));
  return white(g, 0.85);
}
function splinter() {
  const g = new THREE.BufferGeometry(), at = [[-0.5, -0.32], [0.34, -0.5], [0.5, 0.08], [-0.12, 0.5]], p = [], n = [], u = [];
  for (const k of [0, 1, 2, 0, 2, 3]) { p.push(at[k][0], at[k][1], 0); n.push(0, 0, 1); u.push(at[k][0], at[k][1]); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
  return white(g, 1);
}

/** before: material -> { make, key }, its shader before bodies.js changed it. detail: 1 all, 0.35 a phone */
export function* createWreck({ scene, H, materials: M, building, before, detail = 1 }) {
  const { levels } = building.grid, list = building.bodies, S = levels.length - 1, lattice = new Float32Array(NODES * (S + 1) * 4);
  const latTex = new THREE.DataTexture(lattice, NODES, S + 1, THREE.RGBAFormat, THREE.FloatType);
  const own = { wTick: { value: 0 }, wLat: { value: latTex }, wTab: { value: null }, wLevels: { value: [...levels] } };
  const group = new THREE.Group(); group.visible = false; scene.add(group);
  let on = false, plan = null, run = null, built = null, turn = 0;

  // ---------------- the front, cut into panes, rails, and posts one floor high. recs: what each piece is
  const recs = [], groups = new Map(), panes = [], into = (map, k) => map.get(k) ?? map.set(k, []).get(k);
  const sideOf = (c) => (Math.abs(c[0]) > Math.abs(c[2]) ? [Math.sign(c[0]), 0] : [0, Math.sign(c[2]) || 1]);
  const storeyOf = (y) => { let s = 0; while (s < S - 1 && y > levels[s + 1] + 0.001) s++; return s; };
  for (const p of H.parts) {
    yield;
    if (p.bd < 0 || p.k === 'raw' || !(p.glass || p.skin) || (p.roof && !p.glass)) continue;
    const add = (c, more) => { recs.push({ c, out: sideOf(p.c ?? c), body: p.bd, s: storeyOf(c[1]), roof: !!p.roof, glass: !!p.glass }); into(groups, p.m).push({ ...p, ...more, bd: recs.length - 1, skin: 0 }); };
    if (p.k === 'cyl') { add(p.a.map((v, k) => (v + p.b[k]) / 2)); continue; }
    const cut = p.s.map((d, a) => Math.max(1, Math.round(d / (a === 1 ? 3.4 : 2.1))));
    for (let i = 0; i < cut[0]; i++) for (let j = 0; j < cut[1]; j++) for (let k = 0; k < cut[2]; k++) {
      const s = p.s.map((d, a) => d / cut[a]), c = [i, j, k].map((n, a) => p.c[a] + ((n + 0.5) / cut[a] - 0.5) * p.s[a]);
      if (!p.glass) { add(c, { c, s }); continue; }
      const out = sideOf(p.c);
      panes.push({ id: recs.length, c, s, out, from: p, m: p.m });
      recs.push({ c, out, body: p.bd, s: storeyOf(c[1]), roof: !!p.roof, glass: true });
    }
  }
  const stripAt = recs.length, STRIPS = Math.round(60 * (0.4 + 0.6 * detail));

  yield;
  // ---------------- the loose pieces: a few large, more in the middle, very many small ones
  const lr = seeded(77);
  const slabPiece = (w, d) => join([plate(lr, w, d, 0.34, 0.42), ...[0, 1.57, 3.14, 4.71].map((a) => tint(put(bars(lr, 5, 1.1, [1, -0.1, 0], 0.7, 0.55), Math.cos(a) * w * 0.4, 0, -Math.sin(a) * d * 0.4, a), ...RUST))]);
  const column = (len) => join([stub(lr, len, 0.95, 0.9, 0.5), tint(put(bars(lr, 7, 1.3, [1, 0, 0], 0.4, 0.5), len * 0.46, 0, 0), ...RUST), tint(put(bars(lr, 7, 1.2, [1, 0, 0], 0.4, 0.5), -len * 0.46, 0, 0, Math.PI), ...RUST)]);
  /** a piece of the front, several floors high and bent: posts and rails, some panes still in it. It lies flat, y is its outside */
  const panel = (w, h) => {
    const list = [], bend = (g) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getX(i) / h, k = p.getZ(i) / w; p.setY(i, p.getY(i) + 1.5 * u * u - 0.5 * k * u + 0.3 * Math.sin(u * 7 + k * 3)); } g.computeVertexNormals(); return g; };
    for (let k = 0; k <= 3; k++) list.push(tint(bend(put(section(lr, h * lr(1.05, 0.8), 0.2, 0.25), lr(0.4, -0.4), 0, (k / 3 - 0.5) * w)), 0.42, 0.44, 0.47));
    const rows = Math.round(h / 1.7); for (let k = 0; k <= rows; k++) list.push(tint(bend(put(section(lr, w * lr(1, 0.7), 0.16, 0.2), (k / rows - 0.5) * h, 0.02, 0, Math.PI / 2)), 0.6, 0.62, 0.64));
    for (let a = 0; a < rows; a++) for (let b = 0; b < 3; b++) if (lr() < 0.62) list.push(tint(bend(put(plate(lr, h / rows * 0.92, w / 3 * 0.92, 0.05, 0.05), ((a + 0.5) / rows - 0.5) * h, -0.05, ((b + 0.5) / 3 - 0.5) * w)), ...(lr() < 0.7 ? [0.16, 0.27, 0.32] : [0.5, 0.56, 0.58])));
    return join(list);
  };
  const girder = (len) => join([tint(section(lr, len, 0.6, 1.3), 0.5, 0.48, 0.46), tint(put(section(lr, len * 0.5, 0.3, 0.8), len * 0.2, 0.3, 0.9, 0.7), 0.42, 0.33, 0.27), tint(put(bars(lr, 5, 1.6, [1, 0, 0], 0.5, 0.6), len * 0.48, 0, 0), ...RUST)]);
  // n: how many for a bay that breaks. size from..to, speed outwards, drag in s (small: the air holds it), turns a second. Few and heavy: what is
  // small comes out of the low floors, into the dust and onto the pile, not out of the sky
  const KINDS = [
    { geo: slabPiece(7.2, 5.2), n: 0.8, size: [0.75, 1.1], out: [2, 7], drag: 14, spin: 0.1, big: 1 },
    { geo: slabPiece(3.8, 2.8), n: 1.8, size: [0.75, 1.3], out: [2, 9], drag: 10, spin: 0.2, big: 1 },
    { geo: slabPiece(2.2, 1.7), n: 1.4, size: [0.7, 1.2], out: [2, 10], drag: 8, spin: 0.35, big: 1 },
    { geo: column(7.4), n: 0.7, size: [0.8, 1.1], out: [2, 7], drag: 14, spin: 0.12, big: 1 },
    { geo: column(3.1), n: 1.1, size: [0.8, 1.15], out: [2, 9], drag: 10, spin: 0.22, big: 1 },
    { geo: panel(4.2, 8.5), n: 0.9, size: [0.7, 1.1], out: [3, 8], drag: 5, spin: 0.1, big: 1, metal: 1 },
    { geo: girder(8), n: 0.7, size: [0.7, 1.1], out: [2, 7], drag: 14, spin: 0.12, big: 1, metal: 1 },
    { geo: rock(lr, 0.9), n: 7, size: [0.35, 1.25], out: [2, 12], drag: 6, spin: 0.7, low: 1 },
    { geo: plate(lr, 1.1, 0.8, 0.26, 0.5), n: 2.2, size: [0.5, 1.2], out: [2, 11], drag: 6, spin: 0.6, low: 1 },
    { geo: crumb(), n: 16, size: [0.1, 0.4], out: [3, 16], drag: 4, spin: 1.5, low: 1 },
  ];
  const slabs = [...list.keys()].filter((i) => list[i].kind === 'slab'), bodyOf = [];
  let next = stripAt + STRIPS;
  for (const k of KINDS) { k.count = Math.round(slabs.length * k.n * (k.big ? 0.5 + 0.5 * detail : detail)); k.first = next; next += k.count; }
  const PER = Math.max(1, Math.round(2 * detail)), shards = { geo: splinter(), first: next, count: panes.length * PER };
  next += shards.count;
  const tall = Math.ceil((next * TEXELS) / WIDE), table = new Float32Array(WIDE * tall * 4), tabTex = new THREE.DataTexture(table, WIDE, tall, THREE.RGBAFormat, THREE.FloatType);
  own.wTab.value = tabTex;

  yield;
  // ---------------- materials: those of the house, moved by the table
  const STATE = '#include <common>\nvarying vec4 wState;';
  function moved(like, mode, name = '', more = null) {
    const m = like.clone(), first = before.get(like), flat = like.isMeshDepthMaterial;
    m.defines = { ...like.defines, ...(mode && { [mode]: 1 }) };
    m.onBeforeCompile = (s, rd) => {
      first?.make?.call(like, s, rd);
      Object.assign(s.uniforms, own);
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${MOVE}`);
      if (!flat) s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n  vec3 wPos = position; wMove(wPos, objectNormal);');
      s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `${flat ? 'vec3 wPos = position, wNor = vec3(0.0, 1.0, 0.0); wMove(wPos, wNor); ' : ''}vec3 transformed = wPos;`);
      more?.(s);
    };
    m.customProgramCacheKey = () => `wreck-${mode}-${name}-${first?.key?.() ?? like.type}`;
    return m;
  }
  const depths = Object.fromEntries(['', 'W_LOOSE'].map((k) => [k, moved(new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }), k)]));
  function show(geo, material, mode, shadow) {
    const mesh = new THREE.Mesh(geo, material);
    mesh.frustumCulled = false; mesh.castShadow = shadow; mesh.receiveShadow = true; mesh.customDepthMaterial = depths[mode] ?? depths[''];
    group.add(mesh);
    return mesh;
  }
  /** what the front has reached is grey with dust */
  const dusty = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <common>', STATE).replace('#include <color_fragment>', `#include <color_fragment>
  float wDust = clamp(wState.x / 60.0, 0.0, 1.0) * 0.72; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.34, 0.335, 0.33) * (0.7 + 0.5 * wState.w), wDust);`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += diffuseColor.rgb * wDust * 0.55; // light from the pale dust all round')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix(roughnessFactor, 0.95, wDust);').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n  metalnessFactor *= 1.0 - wDust;');
  };
  for (const [m, parts] of groups) show(merge(parts), moved(M[m], '', 'dusty', dusty), '', true);

  /** the glass: small sheets, so that a pane can bend, with the picture of the house's own glass */
  function sheet(items) {
    const p = [], n = [], u = [], c = [], b = [], w = [], idx = [], col = new THREE.Color();
    for (const o of items) {
      const [ox, oz] = o.out, au = ox ? 2 : 0, axis = ox ? 0 : 2, f = o.from, ou = (f.c[0] * 7.31 + f.c[2] * 3.77 + f.c[1] * 1.13) % 4;
      const wide = o.s[au], high = o.s[1], nu = detail < 0.5 ? 1 : 2, nv = detail < 0.5 ? 2 : 3;
      col.set(f.t ?? 0xffffff);
      for (const sign of [1, -1]) {
        const base = p.length / 3, face = (ox || oz) * sign, su = ox ? -face : face;
        for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
          const q = [...o.c]; q[au] += (i / nu - 0.5) * wide; q[1] += (j / nv - 0.5) * high; q[axis] += (ox || oz) * sign * o.s[axis] / 2;
          p.push(...q); n.push(ox * sign, 0, oz * sign); u.push(su * (q[au] - f.c[au]) + ou, q[1]); c.push(col.r, col.g, col.b); b.push(o.id); w.push(i / nu, j / nv, wide, high);
        }
        for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = base + j * (nu + 1) + i, d = a + nu + 1; if (su < 0) idx.push(a, d, a + 1, a + 1, d, d + 1); else idx.push(a, a + 1, d, a + 1, d + 1, d); }
      }
    }
    const g = new THREE.BufferGeometry();
    for (const [name, a, k] of [['position', p, 3], ['normal', n, 3], ['uv', u, 2], ['color', c, 3], ['aBody', b, 1], ['aPane', w, 4]]) g.setAttribute(name, new THREE.Float32BufferAttribute(a, k));
    g.setIndex(idx);
    return g;
  }
  const cracked = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aPane; varying vec4 vPaneAt;').replace('vec3 transformed = wPos;', 'vec3 transformed = wPos; vPaneAt = aPane;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${GLASS.pars}`).replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${GLASS.cut}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  if (wState.z > 0.01) { // where the cloth is strained every pane is bent its own way: the mirror image breaks first
    vec2 e = vPaneAt.xy; float k = wState.z, o = wState.w * 40.0;
    normal = normalize(normal + k * 0.34 * vec3(sin(o) * 0.7 + 0.9 * sin(e.x * 3.1 + e.y * 2.3 + o) * (0.4 + e.y), cos(o * 1.7) * 0.7 + 0.8 * cos(e.y * 4.2 - e.x * 2.0 + o * 1.3), 0.0));
  }
  if (wState.x > 0.0) normal = normalize(normal + (vec3(fract(wCell.x * 7.0), fract(wCell.x * 13.0), 0.5) - 0.5) * 0.3);`)
      .replace('#include <opaque_fragment>', 'outgoingLight = mix(outgoingLight, vec3(0.62, 0.68, 0.68), wNet * 0.8); diffuseColor.a = max(diffuseColor.a, wNet);\n#include <opaque_fragment>');
  };
  const byGlass = new Map(); for (const p of panes) into(byGlass, p.m).push(p);
  for (const [m, items] of byGlass) show(sheet(items), moved(M[m], '', 'cracked', cracked), '', false).renderOrder = 1;

  function many(o, material, shadow) {
    const g = new THREE.InstancedBufferGeometry();
    for (const [k, a] of Object.entries(o.geo.attributes)) g.setAttribute(k, a);
    if (o.geo.index) g.setIndex(o.geo.index);
    g.setAttribute('aBody', new THREE.InstancedBufferAttribute(Float32Array.from({ length: o.count }, (_, i) => o.first + i), 1));
    g.instanceCount = o.count;
    return show(g, material, 'W_LOOSE', shadow);
  }
  const stone = moved(M.broken, 'W_LOOSE', 'grit', (s) => { // pale outside, darker where it broke, every piece a little different
    s.fragmentShader = s.fragmentShader.replace('#include <common>', STATE).replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb = mix(vec3(1.0, 0.985, 0.95) * dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1)), diffuseColor.rgb, 0.2) * mix(1.9, 3.7, wState.w); { float k = fract(wState.w * 17.3); diffuseColor.rgb *= k > 0.9 ? vec3(0.72, 0.56, 0.45) : k > 0.74 ? vec3(0.44, 0.45, 0.47) : k > 0.6 ? vec3(0.95, 0.84, 0.68) : vec3(1.0); }').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += diffuseColor.rgb * 0.45; // light from the pale dust all round: no black chip against the sun');
  });
  const metal = moved(M.broken, 'W_LOOSE', 'metal', (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <common>', STATE).replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb = vColor.rgb * mix(0.55, 1.15, wState.w) * (fract(wState.w * 9.7) > 0.7 ? vec3(1.15, 0.72, 0.5) : vec3(1.0)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.40, 0.37), 0.28);').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += diffuseColor.rgb * 0.3;');
  });
  for (const k of KINDS) many(k, k.metal ? metal : stone, true).receiveShadow = false; // the sun is to find the pile, also behind a neighbour
  many(shards, moved(new THREE.MeshStandardMaterial({ color: '#8fa39d', roughness: 0.06, metalness: 0.35, transparent: true, opacity: 0.5, side: THREE.DoubleSide, envMapIntensity: 1.6, vertexColors: true }), 'W_LOOSE', 'glint', (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <common>', STATE).replace('#include <opaque_fragment>', `float wEdge = 1.0 - abs(dot(normal, geometryViewDir)); diffuseColor.a = mix(diffuseColor.a, 0.95, wEdge * wEdge);
#if NUM_DIR_LIGHTS > 0
  float wGlint = pow(max(0.0, dot(reflect(-geometryViewDir, normal), directionalLights[0].direction)), 60.0); outgoingLight += vec3(1.0, 0.86, 0.66) * wGlint * 5.0; diffuseColor.a = max(diffuseColor.a, min(1.0, wGlint * 2.0));
#endif
#include <opaque_fragment>`);
  }), false).renderOrder = 2;

  // ---------------- the pile: a hill of crushed stuff under everything that lies there, as high as the floors that came to rest
  const hill = (() => {
    const N = 56, cell = 1.8, q = detail < 0.5 ? 1 : 3, r = seeded(4418), g = new THREE.PlaneGeometry(N * cell, N * cell, N * q, N * q); g.rotateX(-Math.PI / 2);
    white(g, 1); const col = g.attributes.color; for (let i = 0; i < col.count; i++) { const k = r(1, 0.62); col.setXYZ(i, k, k * 0.98, k * 0.94); }
    const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * N * cell * 0.4, uv.getY(i) * N * cell * 0.4);
    const data = new Float32Array(N * N), tex = new THREE.DataTexture(data, N, N, THREE.RedFormat, THREE.FloatType);
    const lift = (s) => {
      s.uniforms.wHill = { value: tex };
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
uniform sampler2D wHill; varying float vHigh;
float hAt(vec2 p) { vec2 g = clamp(p / ${cell.toFixed(1)} + ${(N / 2 - 0.5).toFixed(1)}, vec2(0.0), vec2(${N - 2}.0)); ivec2 i = ivec2(floor(g)); vec2 f = fract(g); return mix(mix(texelFetch(wHill, i, 0).r, texelFetch(wHill, i + ivec2(1, 0), 0).r, f.x), mix(texelFetch(wHill, i + ivec2(0, 1), 0).r, texelFetch(wHill, i + ivec2(1, 1), 0).r, f.x), f.y); }
float hn(vec2 p) { return fract(sin(dot(floor(p), vec2(127.1, 311.7))) * 43758.5453); }`).replace('#include <begin_vertex>', `vec3 transformed = position; float h0 = hAt(position.xz);
  vHigh = h0; float uneven = min(1.0, h0 * 0.5); transformed.y = h0 * 0.8 - 0.1 + uneven * ((hn(position.xz * 1.9) - 0.5) * 0.8 + (hn(position.xz * 0.35 + 9.0) - 0.5) * 2.0); transformed.xz += uneven * (vec2(hn(position.xz * 3.1 + 3.0), hn(position.xz * 2.7 + 7.0)) - 0.5) * 0.5;`);
      s.fragmentShader = s.fragmentShader.replace('void main() {', 'varying float vHigh;\nvoid main() {\n  if (vHigh < 0.12) discard;');
    };
    const m = M.broken.clone(), d = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
    m.flatShading = true; m.color.set('#cfcdc8'); d.onBeforeCompile = lift; m.onBeforeCompile = (s) => { lift(s); s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb = vec3(1.0, 0.985, 0.94) * dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1)) * mix(0.9, 2.1, fract(sin(dot(floor(vUvHill * 1.3), vec2(12.9, 78.2))) * 43758.5)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.40, 0.385, 0.36), 0.4); { float a = sin(vUvHill.x * 0.21 + 1.0) * sin(vUvHill.y * 0.17 + 2.0) + 0.6 * sin(vUvHill.x * 0.53 - vUvHill.y * 0.41); diffuseColor.rgb *= mix(vec3(1.12, 1.1, 1.06), vec3(0.66, 0.56, 0.47), smoothstep(-0.2, 1.0, a)); }').replace('varying float vHigh;', 'varying float vHigh; varying vec2 vUvHill;'); s.vertexShader = s.vertexShader.replace('varying float vHigh;', 'varying float vHigh; varying vec2 vUvHill;').replace('vHigh = h0;', 'vHigh = h0; vUvHill = position.xz;'); }; m.customProgramCacheKey = d.customProgramCacheKey = () => 'wreck-hill';
    const mesh = show(g, m, '', true); mesh.customDepthMaterial = d; mesh.receiveShadow = false;
    return { data, tex, mesh };
  })();

  // the roof house, its mast, and the torn ends of the corners
  const house = list.findIndex((b) => b.id === `K2-${S - 1}`), like = (m) => { const c = M[m].clone(), first = before.get(M[m]); if (first?.make) { c.onBeforeCompile = (s, rd) => first.make.call(M[m], s, rd); c.customProgramCacheKey = () => `crown-${first.key?.() ?? m}`; } return c; };
  const crown = createCrown({ group, H, building, body: house, like, kit: { plate, stub, bars, section, join, tint } });

  // ---------------- soft puffs: the trails of the large pieces and what they throw up where they hit
  const over = scene.userData.dustMesh, TRAIL = Math.round(7 * detail), PUFFS = KINDS.reduce((s, k) => s + (k.big ? k.count : 0), 0) * (TRAIL + 3), puffGeo = new THREE.InstancedBufferGeometry();
  puffGeo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); puffGeo.setIndex([0, 1, 2, 0, 2, 3]);
  const [pA, pB, pC] = ['aA', 'aB', 'aC'].map((k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(PUFFS * 4), 4); puffGeo.setAttribute(k, a); return a; }); puffGeo.instanceCount = PUFFS;
  const puffs = new THREE.Mesh(puffGeo, new THREE.ShaderMaterial({
    uniforms: { ...over.material.uniforms, wTick: own.wTick }, transparent: true, depthTest: false, depthWrite: false,
    vertexShader: /* glsl */`
      attribute vec4 aA, aB, aC; uniform float wTick; varying vec2 vUv; varying float vA, vZ, vS, vT; // place, tick | speed, size | life s, alpha, tone, turn
      void main() {
        float age = (wTick - aA.w) / 60.0; vUv = position.xy * 0.5 + 0.5; vA = 0.0; vZ = vS = vT = 0.0; gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        if (age <= 0.0 || age >= aC.x) return;
        float k = age / aC.x, e = 1.0 - exp(-age * 1.6), c = cos(aC.w + age * 0.3), s = sin(aC.w + age * 0.3); vS = aB.w * (0.5 + 1.9 * (1.0 - exp(-age * 1.3)));
        vec3 P = aA.xyz + aB.xyz * e / 1.6 + vec3(-0.9, -0.5, 0.4) * age; P.y = max(P.y, vS * 0.35);
        vec4 mv = viewMatrix * vec4(P, 1.0); mv.xy += mat2(c, s, -s, c) * position.xy * vS; vZ = -mv.z; vT = aC.z; vA = aC.y * min(1.0, age * 14.0) * pow(1.0 - k, 1.5); gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D map, tDepth; uniform vec2 res; uniform float near, far; varying vec2 vUv; varying float vA, vZ, vS, vT;
      void main() {
        float z = texture2D(tDepth, gl_FragCoord.xy / res).x * 2.0 - 1.0; z = 2.0 * near * far / (far + near - z * (far - near));
        float a = texture2D(map, vUv).a * vA * clamp((z - vZ) / (vS * 0.6) + 0.3, 0.0, 1.0); if (a < 0.006) discard;
        gl_FragColor = vec4(mix(vec3(0.46, 0.435, 0.40), vec3(0.70, 0.63, 0.54), vT) * (0.8 + 0.4 * vUv.y), a);
      }`,
  }));
  puffs.frustumCulled = false; puffs.renderOrder = 5.5; puffs.visible = false; over.parent.add(puffs);

  // ---------------- a run: where, when and how fast each piece comes off, and where it lies in the end
  const P = new Float32Array(12), Q = new Float32Array(12), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), R1 = V(), U1 = V(), O1 = V(), n1 = V(), r1 = V();
  const m1 = new THREE.Matrix4(), m2 = new THREE.Matrix4(), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), dq = new THREE.Quaternion(), e1 = new THREE.Euler();
  const at = (id, k) => (id * TEXELS + k) * 4;
  /** q0: turn of the cloth against its rest at P, for a piece that looks along out */
  function turnOf(out, level) {
    n1.set(out[0], 0, out[1]); r1.crossVectors(UP, n1);
    R1.set(P[3] * r1.x + P[9] * r1.z, P[4] * r1.x + P[10] * r1.z, P[5] * r1.x + P[11] * r1.z).normalize(); U1.set(P[6], P[7], P[8]).normalize().lerp(UP, level).normalize(); O1.crossVectors(R1, U1).normalize(); U1.crossVectors(O1, R1);
    if (O1.lengthSq() < 0.5) { q0.identity(); return; }
    m1.makeBasis(R1, U1, O1); m2.makeBasis(r1, UP, n1).transpose();
    q0.setFromRotationMatrix(m1.multiply(m2));
  }
  /** place P at tick t, and the speed there in m/s, not faster than things fall here */
  function start(c, t, most = -38) { plan.place(...c, t - 4, Q); plan.place(...c, t, P); return [0, 1, 2].map((n) => Math.max(most, Math.min(10, (P[n] - Q[n]) * 15))); }
  /** writes the flight of piece id: from p with speed v at t0; drag, turns a second, its thin axis, how high its middle lies over the ground, slide */
  function flight(id, t0, p, v, drag, spin, thin, lift, slide, rr, later = 0, body = -1, big = 0) {
    const o = at(id, 0), g = 9.81 * drag; let s = 0, x = 0, y = 0, z = 0, floor = 0;
    const where = (t) => { const e = 1 - Math.exp(-t / drag); x = p[0] + v[0] * drag * e; y = p[1] + (v[1] + g) * drag * e - g * t; z = p[2] + v[2] * drag * e; floor = plan.pile(x, z, t0 + t * 60 + later) * 0.93 + lift; };
    for (; s < 14; s += 0.08) { where(s); if (y <= floor) break; }
    let a = Math.max(0, s - 0.08), b = s; for (let i = 0; i < 5; i++) { const m = (a + b) / 2; where(m); if (y <= floor) b = m; else a = m; }
    where(b);
    if (body >= 0) { const [tx, tz] = keep(plan.zone, plan.end[body * 7], plan.end[body * 7 + 2], big, x, z, rr); if (tx !== x || tz !== z) b = aim(p, v, drag, b, tx, tz, (x, z, s) => plan.pile(x, z, t0 + s * 60 + later) * 0.93 + lift, 99, 60); }
    s = Math.max(b, 0.03);
    table[o + 3] = t0; table.set([p[0], b < 0.03 ? Math.max(p[1], floor) : p[1], p[2], t0 + s * 60, v[0], v[1], v[2], drag, q0.x, q0.y, q0.z, q0.w], o + 4);
    // it lies on its broad side, a little askew; the way there is one turn round one axis, with whole rounds more for what spins
    const tilt = rr() < 0.2 ? rr(0.9, 0.35) : rr(0.32), dir = rr(6.28), want = V(Math.sin(tilt) * Math.cos(dir), Math.cos(tilt), Math.sin(tilt) * Math.sin(dir)), now = V(...thin).applyQuaternion(q0); if (now.y < 0) want.negate();
    dq.setFromAxisAngle(UP, rr(1.4, -1.4)).multiply(q1.setFromUnitVectors(now, want)); if (dq.w < 0) dq.set(-dq.x, -dq.y, -dq.z, -dq.w);
    const an = 2 * Math.acos(Math.min(1, dq.w)), l = Math.sin(an / 2), rounds = Math.round(spin * s * rr(1.4, 0.5)) * (rr() < 0.5 ? -1 : 1);
    table.set(l > 1e-4 ? [dq.x / l, dq.y / l, dq.z / l] : [1, 0, 0], o + 16); table[o + 19] = an + rounds * Math.PI * 2;
    table[o + 26] = slide;
    return { x, y: floor, z, s, land: t0 + s * 60 };
  }

  function* build() {
    const rr = seeded(9021), { hit } = plan, last = run.ticks;
    table.fill(0);
    // charges break the glass round them, when their wave arrives
    const blasts = [...shownAt(run.events)];
    const wave = (c, tough) => { let t = NEVER; for (const [e, tick] of blasts) { if (Math.abs(c[1] - e.y) > 9) continue; const w = windowBreaks(Math.hypot(c[0] - e.x, c[1] - e.y, c[2] - e.z), e.y < 7 ? 3 : 1.3, tough); if (w !== null) t = Math.min(t, tick + 1 + w * 60); } return t; };
    // a charge blows the front off its own floor: the cut is a gap one sees through
    const cutOff = (o) => { let t = NEVER; if (!o.glass && !o.roof) for (const [e, tick] of blasts) if (e.storey === o.s) { const d = Math.hypot(o.c[0] - e.x, o.c[2] - e.z); if (d < 7) t = Math.min(t, tick + 1 + d * 0.5); } return t; };
    // where the cloth is pulled apart it tears: no pane is longer than it was
    const pulled = (k) => { const a = Math.hypot(P[k], P[k + 1], P[k + 2]), b = Math.hypot(P[6], P[7], P[8]); return a > 1.3 || b > 1.22 || Math.abs(P[k] * P[6] + P[k + 1] * P[7] + P[k + 2] * P[8]) > 0.5 * a * b; };
    const top = (o) => { for (let t = run.fireTick ?? 0; t < last; t += 4) { plan.place(...o.c, t, P); if (pulled(o.out[0] ? 9 : 3)) return t; } return NEVER; }; // the parapet looks over the last floor
    const tears = new Map(), tearOf = (s, i, out) => {
      const key = `${s} ${i} ${out}`; let t = tears.get(key);
      if (t !== undefined) return t;
      const b = list[i].pos, y = (levels[s] + levels[s + 1]) / 2, far = Math.min(last, hit[i]);
      for (t = run.fireTick ?? 0; t < far; t += 4) if ([-3.5, 0, 3.5].some((u) => { plan.place(b[0] + (out[0] ? out[0] * 4 : u), y, b[2] + (out[1] ? out[1] * 4 : u), t, P); const k = out[0] ? 9 : 3; return pulled(k); })) break;
      tears.set(key, t = t < far ? t : NEVER);
      return t;
    };
    // the glass on the roof breaks while the roof is still seen: the storey under it folds, and nothing may hang in the air above
    let sunk = NEVER; { const i = plan.near(S - 1, 0, 0) * 7, y0 = run.pose(0)[i + 1], y1 = run.pose(last)[i + 1]; if (y0 - y1 > 20) for (sunk = 0; sunk < last && y0 - run.pose(sunk)[i + 1] < (y0 - y1) * 0.6; sunk += 4); }
    if (plan.falls) sunk = Math.min(sunk, plan.knocks[1] + 2); // the glass of the crown goes at the second hard knock
    // the floor under a corner that lets go, and the one over it, are torn open at once
    const seamed = (o) => { let t = NEVER; for (const c of plan.corners) if ((o.s === c.a || o.s === c.b + 1) && o.c[0] * c.sx > 3.9 && o.c[2] * c.sz > 3.9) t = Math.min(t, c.t + 8); return t; };
    // and its own end is ragged: every strip of the front breaks off at its own height, and here and there a piece of it is missing
    const ragged = (o) => { let t = NEVER; for (const c of plan.corners) { if (o.s < c.a || o.s > c.b || o.c[0] * c.sx < 3.9 || o.c[2] * c.sz < 3.9) continue; const u = Math.round((o.out[0] ? o.c[2] : o.c[0]) / 2.15), n = (k) => Math.abs(Math.sin(u * 12.9 + o.out[0] * 5.1 + o.out[1] * 3.3 + c.t + k) * 437.5) % 1, H1 = levels[c.b + 1] - levels[c.a]; if (o.c[1] < levels[c.a + 1] + n(0) * Math.min(4, H1 * 0.3) || o.c[1] > levels[c.b + 1] - n(4) * 2) t = Math.min(t, c.t + n(1) * 26); else if (o.glass && patch(o.c) > 0.58) t = Math.min(t, c.t + 10 + n(2) * 60); } return t; };
    const patch = (c) => 0.5 + 0.3 * Math.sin((c[0] + c[2]) * 0.34 + c[1] * 0.13 + 1) + 0.2 * Math.sin((c[0] - c[2]) * 0.21 - c[1] * 0.29 + 4);
    const when = recs.map((o) => { const s = o.s, h = hit[list[o.body].kind === 'slab' ? o.body : plan.near(s, o.c[0], o.c[2])], f = (o.c[1] - levels[s]) / (levels[s + 1] - levels[s]); return Math.min(seamed(o), o.roof ? NEVER : ragged(o), o.roof ? Math.min(top(o), sunk + 40 * ((o.c[0] * 0.37 + o.c[2] * 0.73 + 99) % 1)) : NEVER, tearOf(s, plan.near(s, o.c[0], o.c[2]), o.out), h === Infinity ? NEVER : h) + (0.5 - f) * 9; });

    yield;
    // strips: two to six floors that open like a peel, just before the front comes
    const taken = new Map(), tops = [], PANE = 2.15; let strips = 0;
    for (let tries = 0; strips < STRIPS && tries < 900; tries++) {
      if (tries % 8 === 7) yield;
      const side = [[1, 0], [0, 1], [-1, 0], [0, -1]][(rr() * 4) | 0], floors = 3 + ((rr() * 6) | 0), y1 = (5 + ((rr() * 39) | 0)) * 3.4 - 0.1, y0 = y1 - floors * 3.4, wide = rr() < 0.3 ? 2 : 3, u0 = -6 + ((rr() * (13 - wide)) | 0), key = side.join();
      if (y0 < 4 || y1 > plan.headTop || tops.some((o) => o.key === key && Math.abs(o.u0 - u0) < 3 && Math.abs(o.y1 - y1) < 22)) continue;
      const mine = []; let first = NEVER, late = 0;
      recs.forEach((o, i) => { const u = side[0] ? o.c[2] : o.c[0]; if (o.out[0] === side[0] && o.out[1] === side[1] && !o.roof && !taken.has(i) && o.c[1] > y0 && o.c[1] < y1 && u > u0 * PANE + 0.1 && u < (u0 + wide) * PANE + 0.1) { mine.push(i); first = Math.min(first, when[i]); late = Math.max(late, when[i]); } });
      if (mine.length < 5 || first >= NEVER || first < 150) continue;
      const id = stripAt + strips++, peel = first - rr(46, 14), off = Math.max(peel + 26, Math.min(late + rr(16), peel + 74)), L = y1 - y0, u = (u0 + wide / 2) * PANE + 0.1, h = side[0] ? [side[0] * 12.9, y1, u] : [u, y1, side[1] * 12.9], curl = rr(0.07, 0.02), swing = rr(6.28), o = at(id, 0);
      tops.push({ key, u0, y1 }); for (const i of mine) taken.set(i, id);
      const v = start(h, off); turnOf(side, 0.55);
      const age = (off - peel) / 60, open = 1 - Math.exp(-age * 1.9), a0 = open * (0.32 + 0.2 * Math.sin(age * 3.1 + swing)), k = Math.max(0.004, open * curl * (0.7 + 0.5 * Math.sin(age * 2.3 + swing * 1.7))), a = a0 + k * L / 2;
      const m = V(side[0], 0, side[1]).multiplyScalar((Math.cos(a0) - Math.cos(a)) / k).add(V(0, (Math.sin(a0) - Math.sin(a)) / k, 0)).applyQuaternion(q0), push = rr(6, 2.5);
      flight(id, off, [P[0] + m.x, P[1] + m.y, P[2] + m.z], [v[0] + side[0] * push, v[1] - 2, v[2] + side[1] * push], 14, 0.24, [side[0], 0, side[1]], 0.35, 0.05, rr, 0, plan.near(recs[mine[0]].s, recs[mine[0]].c[0], recs[mine[0]].c[2]), 5);
      table.set(h, o); table.set(side, o + 24); table.set([peel, L, curl, swing], o + 28);
    }

    const paneAt = new Map(panes.map((p, k) => [p.id, k]));
    const each = (o, id) => {
      const t = when[id], strip = taken.get(id), k = at(id, 0), out = o.out, blown = o.glass ? wave(o.c, rr(1.6, 0.6)) : NEVER, patchy = patch(o.c);
      let fall = NEVER, crack = t - 14, off = t + rr(12, -7); if (!o.glass) crack = Math.min(crack, plan.letGo[plan.near(o.s, o.c[0], o.c[2])], plan.falls && o.c[1] > plan.headTop - 24 ? plan.knocks[1] : NEVER); // for steel the crack is where it turns dusty
      if (o.glass) {
        // near the front half of the panes are gone before it comes, far from it nearly none
        const early = rr() < 0.3 + patchy * 0.55 ? 95 * rr() ** 2.4 * (0.35 + patchy) : rr(6), whole = rr() < 0.02 && !o.roof, peel = strip === undefined ? 0 : table[at(strip, 7)];
        fall = Math.min(t >= NEVER ? NEVER : strip === undefined ? t - early : rr() < 0.75 ? peel + rr(60, 4) : table[at(strip, 1) + 3], blown); crack = fall - (fall === blown ? 2 : rr(38, 6));
        if (fall !== blown && strip === undefined && whole) { fall = NEVER; crack = t - 20; } else off = NEVER; // a few stay whole and come down as a bent sheet
        if (fall >= last) fall = NEVER;
      }
      const cut = cutOff(o); if (cut < off) { off = cut; crack = cut - 1; }
      if (off >= last) off = NEVER;
      table.set([crack, fall, strip ?? -1, o.glass ? 1 : 0, out[0], out[1]], k + 20);
      if (off < NEVER && strip === undefined) {
        const v = start(o.c, off), push = rr() ** 2 * 7 + 0.8, lean = rr(3, -3); turnOf(out, 0);
        if (o.glass || rr() < (off === cut ? 0.08 : P[1] > 45 && plan.corners.some((c) => o.s >= c.a && o.s <= c.b + 1 && t > c.t && t < c.t + 90) ? 0.14 : 0.05)) flight(id, off, [P[0], P[1], P[2]], [v[0] + out[0] * (push + (off === cut ? 9 : 0)) + out[1] * lean, v[1] * 0.8 + rr(2, -2), v[2] + out[1] * (push + (off === cut ? 9 : 0)) + out[0] * lean], o.glass ? 5 : rr(7, 4), 0.55, [out[0], 0, out[1]], 0.12, 0.1, rr, 0, plan.near(o.s, o.c[0], o.c[2]), 2);
        else table.set([0, -90, 0, off + 1, 0, 0, 0, 1, 0, 0, 0, 1], k + 4); // most rails and posts stay in the dust of the floor that closes
      }
      table.set([o.c[0], o.c[1], o.c[2], off], k); if (off >= NEVER) table[k + 7] = t + 8;
      // its splinters
      const n = paneAt.get(id);
      if (n !== undefined) for (let j = 0; j < PER; j++) {
        const sid = shards.first + n * PER + j;
        if (fall >= NEVER || rr() < (fall === blown ? 0.25 : 0.5)) { table[at(sid, 0) + 3] = NEVER; continue; }
        const t0 = fall + rr(9), size = panes[n].s, u = rr(0.5, -0.5) * size[out[0] ? 2 : 0], c = [o.c[0] + (out[0] ? 0 : u), o.c[1] + rr(0.5, -0.5) * size[1], o.c[2] + (out[0] ? u : 0)], v = start(c, t0, -34); turnOf(out, 0);
        const push = fall === blown ? rr(19, 6) : rr(3.2, 0.3), side = rr(1.6, -1.6), big = 0.1 + 0.34 * rr() ** 2;
        flight(sid, t0, [P[0], P[1], P[2]], [v[0] + out[0] * push + out[1] * side, v[1] + rr(1, -1.5), v[2] + out[1] * push + out[0] * side], 1.5 + big * 1.2, 1.3, [0, 0, 1], 0.03, 0.25, rr);
        table.set([big * rr(1.2, 0.7), big * rr(1.9, 0.7), big], at(sid, 7));
      }
    };
    for (let id = 0; id < recs.length; id++) { each(recs[id], id); if (id % 16 === 15) yield; }

    // slab pieces, columns, steel, stones, crumbs: out of the floors as the front crushes them
    const order = slabs.filter((i) => hit[i] < last), edge = building.grid.x.at(-1); let puff = 0;
    const setPuff = (p, tick, v, size, life, alpha, tone) => { pA.setXYZW(puff, ...p, tick); pB.setXYZW(puff, ...v, size); pC.setXYZW(puff++, life, alpha, tone, rr(6.28)); };
    for (const k of KINDS) for (let n = 0; n < k.count; n++) {
      if (n % 16 === 15) yield;
      const id = k.first + n, o = at(id, 0);
      if (!order.length) { table[o + 3] = NEVER; continue; }
      let i = order[(n * 7 + ((rr() * 3) | 0)) % order.length]; if (k.low || rr() < 0.62) for (let m = 0; m < 6 && run.pose(Math.min(last, Math.round(hit[i])))[i * 7 + 1] > 26; m++) i = order[(rr() * order.length) | 0];
      const b = list[i], t0 = Math.round(hit[i] + rr(k.big ? 16 : 22, -6)), out = [0, 2].map((a) => (Math.abs(b.pos[a]) > edge / 3 ? Math.sign(b.pos[a]) : 0));
      if (out[0] && out[1]) out[rr() < 0.5 ? 0 : 1] = 0;
      const c = [b.pos[0] + (out[0] ? out[0] * rr(4.2, 1.5) : rr(4, -4)), b.pos[1] - rr() * (b.floors ?? 1) * 3.2, b.pos[2] + (out[1] ? out[1] * rr(4.2, 1.5) : rr(4, -4))], v = start(c, t0);
      q0.setFromEuler(e1.set(rr(0.5, -0.5), rr(6.28), rr(0.5, -0.5)));
      // out of the last floors it is thrown as far as the slope of the pile reaches, so the parts lie all over it and round it
      const far = P[1] < 26 ? Math.min(24, (k.big ? rr(30, 3) : rr(38, 3)) / Math.sqrt((P[1] + 2) / 4.9)) : 0, push = far || k.out[0] + (k.out[1] - k.out[0]) * rr() ** 1.6, side = rr(0.5, -0.5) * push, size = k.size[0] + (k.size[1] - k.size[0]) * rr() ** (k.big ? 1 : 2.2), lying = t0 > 380 && P[1] < 40 && rr() < (k.big ? 0.8 : 0.6), p = [P[0], P[1], P[2]], v0 = [v[0] + out[0] * push + out[1] * side, v[1] * 0.85 + rr(3, -2), v[2] + out[1] * push + out[0] * side];
      if (lying) { // in the middle of the thick dust nobody sees where it comes from: it falls onto the slope of the pile, all round
        for (let m = 0; m < 9; m++) { const a = rr(6.28), R = 9 + 37 * Math.sqrt(rr()); p[0] = Math.cos(a) * R; p[2] = Math.sin(a) * R; if (!(Math.abs(p[0]) > 33 && Math.abs(p[2]) < 23) && (R < 33 || rr() < 0.3)) break; p[0] = p[2] = 12; }
        const e = plan.end, ex = e[i * 7], ez = e[i * 7 + 2]; if (e[i * 7 + 1] < 20 && inside(plan.zone, ex, ez, 0) < 0.5) { p[0] = ex + rr(7, -7); p[2] = ez + rr(7, -7); } else [p[0], p[2]] = keep(plan.zone, ex, ez, size, p[0], p[2], rr); // what the simulation has outside lies outside
        p[1] = plan.pile(p[0], p[2], t0 + 240) + rr(9, 3); v0[0] = p[0] * 0.05; v0[1] = -8; v0[2] = p[2] * 0.05;
      }
      const end = flight(id, t0, p, v0, k.drag, k.spin, [0, 1, 0], k.big ? 0.22 : 0.2 * size, k.big ? 0.06 : 0.12, rr, t0 > 380 ? 240 : 0, (bodyOf[id] = i), k.big || size > 0.9 ? size : 0); // in the thick dust it comes to lie where the pile will be, not under it
      table.set([size * rr(1.25, 0.8), size * rr(1.2, 0.75), size * rr(1.2, 0.8)], o + 28);
      if (!k.big) continue;
      const g = 9.81 * k.drag;
      for (let j = 0; j < TRAIL; j++) {
        const s = (j + rr()) / TRAIL * Math.min(end.s, 1.9), left = Math.exp(-s / k.drag), e = k.drag * (1 - left);
        setPuff([p[0] + v0[0] * e, p[1] + (v0[1] + g) * e - g * s, p[2] + v0[2] * e], t0 + s * 60, [v0[0] * 0.25, ((v0[1] + g) * left - g) * 0.22, v0[2] * 0.25], Math.min(1.6, size) * rr(2, 1), rr(1.3, 0.7), 0.42 * (1 - s / 2.4), rr(0.75, 0.2));
      }
      for (let j = 0; j < 3; j++) { const a = rr(6.28), w = rr(6, 2); setPuff([end.x, end.y + 0.3, end.z], end.land + rr(4), [Math.cos(a) * w, rr(2.5, 0.6), Math.sin(a) * w], size * rr(2.6, 1.5), rr(2.6, 1.4), 0.42, rr(0.9, 0.4)); }
    }
    for (; puff < PUFFS; puff++) pA.setXYZW(puff, 0, -99, 0, NEVER);
    pA.needsUpdate = pB.needsUpdate = pC.needsUpdate = tabTex.needsUpdate = true;
  }

  const api = {
    get on() { return on; },
    get plan() { return plan; },
    get check() { return { table, TEXELS, bodyOf, kinds: KINDS.map((k) => [k.first, k.first + k.count, k.big]), strips: [stripAt, stripAt + STRIPS] }; }, // tools/truth-check.mjs
    house, // bodies.js does not draw the crown of this body: crown.js does
    /** the same work before setRun, in pieces: the page goes on meanwhile */
    *prepare(value) {
      if (!value?.done || value === built || on) return;
      const mine = ++turn; built = null; run = value; plan = planWreck(run, building);
      yield;
      for (const _ of build()) { yield; if (mine !== turn) return; }
      built = value;
    },
    /** a finished run: the plan is made and the table filled. null or an unfinished one: the house as it was */
    setRun(value) {
      const same = value && value === built; // also after the result, which shows the whole house in between
      run = value?.done ? value : null; on = !!run; group.visible = puffs.visible = on;
      if (!on) { turn++; return; }
      if (!same) { built = run; plan = planWreck(run, building); turn++; atOnce(build()); }
      api.pose(0);
    },
    pose(tick) {
      if (!on) return;
      own.wTick.value = tick; plan.lattice(tick, lattice); latTex.needsUpdate = true; crown.pose(plan, run, tick);
      const f = Math.min(plan.frames - 1.001, tick / plan.EVERY), a = Math.floor(f), k = f - a, n = plan.N * plan.N; let any = false;
      for (let i = 0; i < n; i++) { const h = plan.field[a * n + i] * (1 - k) + plan.field[(a + 1) * n + i] * k; hill.data[i] = h; if (h > 0.2) any = true; }
      hill.tex.needsUpdate = true; hill.mesh.visible = any;
    },
  };
  return api;
}
