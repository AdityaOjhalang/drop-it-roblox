// The ground between the near town and the horizon, as one sees it from above: streets, blocks of low houses, parks and
// trees, paler and bluer with the distance like the towers that stand on it. Three draws, no shadows.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { seeded } from '../geo.js';
import { HAZE } from '../sky.js';

const BX = 66, BZ = 54, STREET = 10, WING = 11, FAR = 1000, BAND = 190; // m: a block with its street, a wing of houses
const air = `vec3(${HAZE.r}, ${HAZE.g}, ${HAZE.b})`;
/** the same course of the air for ground, houses and trees */
function hazed(m, key, more = (s) => s) {
  m.fog = false;
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGW;')
      .replace('#include <fog_vertex>', /* glsl */`#include <fog_vertex>
  { vec4 w = vec4(transformed, 1.0);
    #ifdef USE_INSTANCING
    w = instanceMatrix * w;
    #endif
    vGW = (modelMatrix * w).xyz; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vGW;')
      .replace('#include <dithering_fragment>', /* glsl */`
  { float h = min(0.88, 1.0 - exp(-max(0.0, length(cameraPosition - vGW) - 150.0) * 0.0021));
    gl_FragColor.rgb = mix(gl_FragColor.rgb, ${air} * 0.9, h); }
#include <dithering_fragment>`);
    more(s);
  };
  m.customProgramCacheKey = () => key;
  return m;
}
// which block is a park: the same here and in the shader
const park = (i, k) => (((i * 7 + k * 13) % 11) + 11) % 11 < 2;

/** near: [x0, z0, x1, z1], the ground the town itself covers */
export function buildFarGround(near) {
  const [x0, z0, x1, z1] = near, r = seeded(77), out = new THREE.Group();

  // the ground: four strips round the near town
  const pos = [], idx = [];
  for (const [a, b, c, d] of [[-FAR, -FAR, FAR, z0], [-FAR, z1, FAR, FAR], [-FAR, z0, x0, z1], [x1, z0, FAR, z1]]) {
    const n = pos.length / 3;
    pos.push(a, 0.18, b, a, 0.18, d, c, 0.18, d, c, 0.18, b);
    idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  geo.setIndex(idx);
  const mat = hazed(new THREE.MeshStandardMaterial({ roughness: 0.92 }), 'far-ground', (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', /* glsl */`
  {
    vec2 size = vec2(${BX}.0, ${BZ}.0), cell = floor(vGW.xz / size), m = vGW.xz - cell * size, w = fwidth(vGW.xz);
    float road = max(1.0 - smoothstep(${STREET}.0 - w.x, ${STREET}.0 + w.x, m.x), 1.0 - smoothstep(${STREET}.0 - w.y, ${STREET}.0 + w.y, m.y));
    vec2 in_ = min(m - ${STREET}.0, size - m); // metres into the block from its street
    float edge = min(in_.x, in_.y);
    vec2 lot = floor(vGW.xz / vec2(13.0, 11.0));
    float h = fract(sin(dot(lot, vec2(127.1, 311.7))) * 43758.5453);
    vec3 roof = h < 0.4 ? vec3(0.33, 0.13, 0.09) : h < 0.65 ? vec3(0.16, 0.18, 0.21) : h < 0.85 ? vec3(0.36, 0.32, 0.25) : vec3(0.23, 0.22, 0.21);
    vec3 green = vec3(0.10, 0.17, 0.05) * (0.85 + 0.3 * h);
    vec3 block = edge < 2.5 ? vec3(0.30, 0.28, 0.24) : edge < 2.5 + ${WING}.0 ? roof : green;
    float f = mod(cell.x * 7.0 + cell.y * 13.0, 11.0);
    if (f < 1.5) block = edge < 2.5 ? vec3(0.30, 0.28, 0.24) : green;
    // far out single roofs would shimmer: one mixed tone
    block = mix(block, vec3(0.24, 0.20, 0.17), clamp(max(w.x, w.y) / 9.0 - 0.3, 0.0, 1.0));
    diffuseColor.rgb = mix(block, vec3(0.075, 0.08, 0.09), road);
  }`);
  });
  const ground = new THREE.Mesh(geo, mat);
  ground.renderOrder = 1; // after the town, which hides much of it
  out.add(ground);

  // low houses and trees that stand up in the first blocks outside the town
  const houses = [], trees = [], tint = new THREE.Color();
  const free = (x, z, w, d) => x + w / 2 < x0 || x - w / 2 > x1 || z + d / 2 < z0 || z - d / 2 > z1;
  const far = (x, z) => Math.max(x0 - x, x - x1, z0 - z, z - z1);
  for (let i = Math.floor((x0 - BAND) / BX); i <= (x1 + BAND) / BX; i++) {
    for (let k = Math.floor((z0 - BAND) / BZ); k <= (z1 + BAND) / BZ; k++) {
      const ax = i * BX + STREET + 2.5, az = k * BZ + STREET + 2.5, bx = (i + 1) * BX - 2.5, bz = (k + 1) * BZ - 2.5, green = park(i, k);
      const tree = (x, z) => { if (free(x, z, 5, 5) && far(x, z) < BAND) trees.push([x, z, 1.8 + r() * 1.6]); };
      for (let n = green ? 16 : 3; n > 0; n--) tree(ax + (green ? 0 : WING) + r() * (bx - ax - (green ? 0 : 2 * WING)), az + (green ? 0 : WING) + r() * (bz - az - (green ? 0 : 2 * WING)));
      if (green) continue;
      const wing = (xa, za, xb, zb) => {
        const along = xb - xa > zb - za, len = along ? xb - xa : zb - za, n = Math.max(1, Math.round(len / 14));
        for (let j = 0; j < n; j++) {
          const w = along ? len / n : xb - xa, d = along ? zb - za : len / n;
          const x = along ? xa + w * (j + 0.5) : (xa + xb) / 2, z = along ? (za + zb) / 2 : za + d * (j + 0.5);
          if (free(x, z, w, d) && far(x, z) < BAND) houses.push([x, z, w - 0.4, 6 + r() * 9, d - 0.4]);
        }
      };
      wing(ax, az, bx, az + WING); wing(ax, bz - WING, bx, bz);
      wing(ax, az + WING, ax + WING, bz - WING); wing(bx - WING, az + WING, bx, bz - WING);
    }
  }
  const M = new THREE.Matrix4();
  const many = (geometry, material, list, place) => {
    const mesh = new THREE.InstancedMesh(geometry, material, list.length);
    list.forEach((o, i) => { place(o); mesh.setMatrixAt(i, M); mesh.setColorAt(i, tint); });
    mesh.matrixAutoUpdate = false;
    mesh.computeBoundingSphere();
    out.add(mesh);
  };
  // walls light, the top darker: a roof
  const box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0).toNonIndexed(), n = box.attributes.normal;
  const col = new Float32Array(n.count * 3);
  for (let i = 0; i < n.count; i++) col.fill(n.getY(i) > 0.5 ? 0.42 : 1, i * 3, i * 3 + 3);
  box.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const WALLS = ['#c9bda6', '#a96a52', '#d8d2c4', '#8e8a84', '#b9996f', '#9aa3ab'];
  many(box, hazed(new THREE.MeshStandardMaterial({ roughness: 0.85, vertexColors: true }), 'far-houses'), houses,
    ([x, z, w, h, d]) => { M.makeScale(w, h, d).setPosition(x, 0, z); tint.set(WALLS[(r() * WALLS.length) | 0]).multiplyScalar(0.85 + r() * 0.3); });
  // a tree: five uneven lumps, rough all over, dark below and between
  const lump = ([x, y, z, s]) => {
    const g = new THREE.IcosahedronGeometry(s, 2), p = g.attributes.position, c = new Float32Array(p.count * 3), v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const h = Math.sin(Math.round(v.x * 90) * 12.9 + Math.round(v.y * 90) * 78.2 + Math.round(v.z * 90) * 37.7) * 43758.5453, k = h - Math.floor(h);
      v.multiplyScalar(0.8 + 0.38 * k);
      p.setXYZ(i, v.x + x, v.y + y, v.z + z);
      c.fill((0.35 + 0.65 * THREE.MathUtils.smoothstep(v.y + y, -0.9, 0.8)) * (0.7 + 0.5 * k), i * 3, i * 3 + 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    return g;
  };
  many(mergeGeometries([[0, 0.25, 0, 0.62], [0.5, -0.1, 0.15, 0.5], [-0.42, -0.02, 0.32, 0.52], [-0.12, -0.2, -0.5, 0.5], [0.2, 0.62, -0.1, 0.4]].map(lump)),
    hazed(new THREE.MeshStandardMaterial({ roughness: 0.95, flatShading: true, vertexColors: true }), 'far-trees-2', (s) => { // leaves: light and dark specks a hand wide
      s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
  { vec3 q = vGW * 4.5 + 0.35 * sin(vGW.zxy * 7.0), c = floor(q); float k = fract(sin(dot(c, vec3(12.9, 78.2, 37.7))) * 43758.5453);
    diffuseColor.rgb *= mix(0.45 + 1.1 * k, 1.0, clamp(length(fwidth(q)) * 0.8, 0.0, 1.0)); }`);
    }), trees,
    ([x, z, s]) => { M.makeRotationY(r() * 6.28).scale(new THREE.Vector3(s, s * (1 + r() * 0.35), s)).setPosition(x, s * 0.95, z); tint.setRGB(0.055 + r() * 0.03, 0.095 + r() * 0.03, 0.03); });
  return out;
}
