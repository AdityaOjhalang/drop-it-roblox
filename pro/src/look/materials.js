// Surfaces: CC0 photo textures (assets/SOURCES.md) plus a little weathering added in the shader in world space,
// so that no two walls look the same. Painted by canvas: everything that has a shape of its own.
import * as THREE from 'three';
import { theatreMaterials } from './theatre-paint.js';
import { drumMaterials } from './drum-paint.js';
import { seeded } from './geo.js';
import { LIGHT, SUN_DIR } from './sky.js';
import { breath } from './breath.js';

const files = {};
import cD from '../../assets/concrete_diff.jpg'; import cN from '../../assets/concrete_nor.jpg'; import cR from '../../assets/concrete_rough.jpg';
import bD from '../../assets/brick_diff.jpg'; import bN from '../../assets/brick_nor.jpg'; import bR from '../../assets/brick_rough.jpg';
import pD from '../../assets/plaster_diff.jpg'; import pN from '../../assets/plaster_nor.jpg'; import pR from '../../assets/plaster_rough.jpg';
import aD from '../../assets/asphalt_diff.jpg'; import aN from '../../assets/asphalt_nor.jpg'; import aR from '../../assets/asphalt_rough.jpg';
import uD from '../../assets/rubble_diff.jpg'; import uN from '../../assets/rubble_nor.jpg'; import uR from '../../assets/rubble_rough.jpg';
import mD from '../../assets/metal_diff.jpg'; import mN from '../../assets/metal_nor.jpg'; import mR from '../../assets/metal_rough.jpg';
import wD from '../../assets/wood_diff.jpg'; import wN from '../../assets/wood_nor.jpg'; import wR from '../../assets/wood_rough.jpg';
import kD from '../../assets/bark_diff.jpg'; import kN from '../../assets/bark_nor.jpg'; import kR from '../../assets/bark_rough.jpg';
import gD from '../../assets/grass_diff.jpg'; import gN from '../../assets/grass_nor.jpg'; import gR from '../../assets/grass_rough.jpg';
import vD from '../../assets/pave_diff.jpg'; import vN from '../../assets/pave_nor.jpg'; import vR from '../../assets/pave_rough.jpg';
import leafConiferUrl from '../../assets/leaf_conifer.webp';
import grassTuftUrl from '../../assets/grass_tuft.webp';
Object.assign(files, { concrete: [cD, cN, cR], brick: [bD, bN, bR], plaster: [pD, pN, pR], asphalt: [aD, aN, aR], rubble: [uD, uN, uR], metal: [mD, mN, mR], wood: [wD, wN, wR], bark: [kD, kN, kR], grass: [gD, gN, gR], pave: [vD, vN, vR] });

export function canvasTexture(w, h, draw, { srgb = true, repeat = true } = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

const NOISE = /* glsl */`
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p){ return vnoise(p) * 0.55 + vnoise(p * 2.7) * 0.3 + vnoise(p * 7.1) * 0.15; }
`;

/** stains, faded patches, rain streaks on walls, dirt creeping up from the ground. The numbers are uniforms: one shader for all walls, a phone makes them slowly */
function weather(mat, { blotch = 0.25, streak = 0, grime = 0, chip = null, chipAt = 0.7, sat = 1 }) {
  const uWear = { value: new THREE.Vector4(blotch, streak, grime, sat) }, uChip = { value: new THREE.Vector4(...(chip ?? '0,0,0').split(',').map(Number), chipAt) };
  mat.userData.wear = [blotch, streak, grime, sat];
  mat.onBeforeCompile = (s) => {
    s.uniforms.uWear = uWear; s.uniforms.uChip = uChip;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos; varying vec3 vWNorm;')
      .replace('#include <fog_vertex>', '#include <fog_vertex>\n  { vec4 wp = vec4(position, 1.0); vec3 wn = vec3(normal);\n  #ifdef USE_INSTANCING\n  wp = instanceMatrix * wp; wn = mat3(instanceMatrix) * wn;\n  #endif\n  vWPos = (modelMatrix * wp).xyz; vWNorm = normalize(mat3(modelMatrix) * wn); }');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform vec4 uWear, uChip; varying vec3 vWPos; varying vec3 vWNorm;\n${NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
  {
    float wall = 1.0 - abs(vWNorm.y);
    vec2 wp = vec2(vWPos.x + vWPos.z, vWPos.y);
    vec2 q = wall > 0.5 ? wp : vWPos.xz;
    float big = fbm(q * 0.23 + 3.1), small = fbm(q * 1.7);
    diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722))), diffuseColor.rgb, uWear.w);
    diffuseColor.rgb *= 1.0 + (big - 0.5) * uWear.x * 2.0 + (small - 0.5) * uWear.x;
    ${chip ? `float ch = smoothstep(uChip.w, uChip.w + 0.03, fbm(q * 0.55 + 11.0) + (small - 0.5) * 0.25);
    diffuseColor.rgb = mix(diffuseColor.rgb, uChip.rgb * (0.8 + small * 0.4), ch);` : ''}
    float st = vnoise(vec2(wp.x * 5.0, wp.y * 0.22)) * vnoise(vec2(wp.x * 1.3 + 7.0, wp.y * 0.6));
    diffuseColor.rgb *= 1.0 - wall * uWear.y * smoothstep(0.18, 0.7, st);
    float gr = (1.0 - smoothstep(0.0, 1.6 + small * 1.4, vWPos.y)) * wall;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.09, 0.075, 0.055), gr * uWear.z);
  }`);
  };
  mat.customProgramCacheKey = () => (chip ? 'wear-chip' : 'wear');
  return mat;
}

// Old Safari and Firefox turn such pictures wrong: there the page itself unpacks them (as three's own GLTFLoader decides it)
const OLD = typeof createImageBitmap !== 'function' || Number(/Version\/(\d+)[\d.]* .*Safari/.exec(navigator.userAgent)?.[1] ?? 99) < 17 || Number(/Firefox\/(\d+)/.exec(navigator.userAgent)?.[1] ?? 99) < 98;
const packed = new Map(), pictures = new WeakMap(); // address -> the packed file; materials -> their photos
/** unpacked beside the page, not in it */
async function unpack(url) {
  if (OLD) { const img = new Image(); img.src = url; await img.decode(); return img; }
  if (!packed.has(url)) { const [head, body] = url.split(','), text = atob(body), bytes = new Uint8Array(text.length); for (let i = 0; i < bytes.length; i++) bytes[i] = text.charCodeAt(i); packed.set(url, new Blob([bytes], { type: /:(.*?);/.exec(head)[1] })); await breath(); }
  return createImageBitmap(packed.get(url), { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
}
/** the photos of these materials go to the card, one after the other. Unpacked they take 4 MB each, so they are given back at once: another renderer calls this again */
export async function loadPictures(M, renderer) {
  await Promise.all(pictures.get(M).map(async ([texture, url]) => {
    const picture = await unpack(url);
    await breath();
    texture.image = picture; texture.needsUpdate = true;
    renderer.initTexture(texture);
    if (picture.close) { // what asks for it later unpacks the file itself
      const img = new Image(); img.src = url; await new Promise((ok) => { img.onload = ok; });
      texture.image = img; picture.close();
    }
  }));
}

export async function loadMaterials(renderer) {
  const photos = [], photo = (url) => { const t = new THREE.Texture(); photos.push([t, url]); return t; };
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const sets = {};
  for (const [name, urls] of Object.entries(files)) {
    const [map, normalMap, roughnessMap] = urls.map(photo);
    map.colorSpace = THREE.SRGBColorSpace;
    for (const t of [map, normalMap, roughnessMap]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; }
    sets[name] = { map, normalMap, roughnessMap };
  }
  const [leafConiferTex, grassTuftTex] = [leafConiferUrl, grassTuftUrl].map((u) => {
    const t = photo(u);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = aniso;
    return t;
  });

  /** metres covered by one tile of the texture */
  const pbr = (set, metres, { color = '#ffffff', rough = 1, metal = 0, normal = 1, env = 1, flat = false, ...w } = {}) => {
    const t = {};
    for (const [k, tex] of Object.entries(sets[set])) {
      if (flat && k === 'map') continue;
      t[k] = tex.clone();
      t[k].repeat.set(1 / metres, 1 / metres);
    }
    const m = new THREE.MeshStandardMaterial({ ...t, color, roughness: rough, metalness: metal, vertexColors: true, envMapIntensity: env });
    m.normalScale.set(normal, normal);
    return weather(m, w);
  };
  const plain = (color, rough = 0.7, metal = 0, more = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, vertexColors: true, ...more });

  const M = {
    // outside
    frame: pbr('concrete', 3, { color: '#f4f7fa', sat: 0.15, streak: 0.22, grime: 0.35, blotch: 0.22, chip: '0.17, 0.17, 0.17' }),
    brick: pbr('brick', 1.15, { color: '#ffac80', sat: 1.12, streak: 0.14, grime: 0.3, blotch: 0.3, normal: 1.3 }),
    render: pbr('plaster', 2.4, { color: '#f1efe9', sat: 0.4, streak: 0.22, grime: 0.35, blotch: 0.18, chip: '0.22, 0.12, 0.09' }),
    oldPlaster: pbr('plaster', 2.4, { color: '#f6f2e8', streak: 0.34, grime: 0.55, blotch: 0.22, chip: '0.27, 0.15, 0.105', chipAt: 0.69 }), // the old street: colour that has faded and flaked
    oldStone: pbr('plaster', 1.7, { color: '#f4f1ea', sat: 0.8, streak: 0.36, grime: 0.45, blotch: 0.3, normal: 1.6 }),
    paint: pbr('metal', 1.4, { color: '#3d5c64', rough: 0.9, metal: 0.25, blotch: 0.25, streak: 0.3 }),
    roof: pbr('rubble', 3, { color: '#8b8784', blotch: 0.4 }),
    // inside: less of the sky reaches these
    column: pbr('concrete', 2, { color: '#ffffff', sat: 0.15, env: 1, blotch: 0.2, streak: 0.14, grime: 0.12, chip: '0.22, 0.22, 0.22', normal: 1.4 }),
    ceiling: pbr('concrete', 3.2, { color: '#e2dfd8', sat: 0.2, env: 0.75, blotch: 0.3 }),
    partition: pbr('plaster', 2.4, { color: '#e6dfcd', env: 0.55, blotch: 0.18, chip: '0.35, 0.22, 0.14' }),
    floor: pbr('wood', 2.6, { color: '#a89478', sat: 0.8, env: 0.5, rough: 0.85, blotch: 0.45, chip: '0.050, 0.046, 0.040', chipAt: 0.6 }),
    screed: pbr('concrete', 3, { color: '#a3a09a', sat: 0.15, env: 0.5, blotch: 0.45 }),
    wood: pbr('wood', 1.2, { color: '#c99a6a', env: 0.6, rough: 0.7, blotch: 0.2 }),
    rust: pbr('metal', 0.9, { color: '#d9b59c', metal: 0.45, env: 0.7, blotch: 0.3 }),
    steel: pbr('metal', 1.6, { color: '#56605f', metal: 0.55, rough: 0.8, env: 0.7, blotch: 0.3 }),
    galv: plain('#b9bfc2', 0.45, 0.75),
    enamel: plain('#d9d5c8', 0.42, 0.05, { envMapIntensity: 0.6 }),
    dark: plain('#22211f', 0.75, 0.1),
    rubber: plain('#1b1b1c', 0.9),
    glass: new THREE.MeshStandardMaterial({ color: '#212b34', roughness: 0.04, metalness: 0.28, transparent: true, opacity: 0.56, vertexColors: true, depthWrite: false, envMapIntensity: 2.6 }),
    // ground: rich photo PBR with world-space wear, cracks, tyre tracks, oil stains, reflective puddles & mown grass variation
    asphalt: asphaltWeather(pbr('asphalt', 4.6, { color: '#8d8f91', rough: 0.92, normal: 1.25, env: 1.35 }), { puddle: 1, laneWear: 1, key: 'road' }),
    lot: asphaltWeather(pbr('asphalt', 5.2, { color: '#b4b5b3', rough: 0.94, normal: 1.15, env: 1.25 }), { puddle: 0.85, laneWear: 0.55, key: 'lot' }),
    gravel: pbr('rubble', 3.4, { color: '#c4bfb6', sat: 0.48, blotch: 0.5, normal: 1.6 }),
    paving: paveWeather(pbr('pave', 2.4, { color: '#dad6ce', sat: 0.35, blotch: 0.24, normal: 1.15, rough: 0.88 })),
    grass: grassWeather(pbr('grass', 3.2, { color: '#dde2b2', sat: 0.86, rough: 0.96, normal: 1.35, env: 0.25 })),
    earth: pbr('rubble', 8.5, { color: '#8a8573', sat: 0.58, blotch: 0.6 }),
    line: lineWeather(plain('#ded9c6', 0.88)),
    // things
    yellow: pbr('metal', 2.4, { color: '#ffffff', flat: true, rough: 0.8, metal: 0.2, blotch: 0.3, streak: 0.35, grime: 0.6 }),
    paintflat: plain('#ffffff', 0.55, 0.15),
    cloth: plain('#ffffff', 0.92, 0, { side: THREE.DoubleSide }),
    lamp: plain('#fff2cf', 0.4, 0, { emissive: '#ffd58a', emissiveIntensity: 0.9 }),
    sheet: null,
  };
  M.yellow.color.set('#d99a1e');

  // roofs of the neighbours
  const tiles = (base, seed) => canvasTexture(512, 512, (g) => {
    const r = seeded(seed);
    g.fillStyle = base; g.fillRect(0, 0, 512, 512);
    for (let row = 0; row < 16; row++) {
      for (let i = -1; i < 12; i++) {
        const x = i * 46 + (row % 2) * 23, y = row * 32;
        g.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,235,210'},${r(0.22)})`;
        g.fillRect(x + 1, y + 1, 44, 30);
      }
      g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(0, row * 32 + 28, 512, 4);
    }
  });
  const tileMat = (base, seed) => { const t = tiles(base, seed); t.repeat.set(1 / 3, 1 / 3); return weather(new THREE.MeshStandardMaterial({ map: t, roughness: 0.78, vertexColors: true }), { blotch: 0.3, streak: 0.2 }); };
  M.clay = tileMat('#8c4a35', 3);
  M.slate = tileMat('#454a52', 5);
  M.stone = pbr('plaster', 1.7, { color: '#b7a98c', blotch: 0.55, streak: 0.35, grime: 0.6, normal: 2 });

  // chain-link fence with a printed banner is two materials
  M.mesh = new THREE.MeshStandardMaterial({
    map: canvasTexture(128, 128, (g) => {
      g.strokeStyle = '#c3c8ca'; g.lineWidth = 5;
      for (let i = -128; i <= 256; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 128, 128); g.stroke(); g.beginPath(); g.moveTo(i, 0); g.lineTo(i - 128, 128); g.stroke(); }
    }),
    alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.5, metalness: 0.5, vertexColors: true,
  });
  M.mesh.map.repeat.set(3, 3);

  M.stained = new THREE.MeshStandardMaterial({
    map: canvasTexture(256, 256, (g) => {
      const r = seeded(9), cols = ['#b3262e', '#1e5fae', '#e0a11c', '#2d7d4f', '#7a3c91', '#d96a2b'];
      g.fillStyle = '#17130f'; g.fillRect(0, 0, 256, 256);
      for (let ring = 0; ring < 3; ring++) {
        const n = [1, 8, 16][ring], r0 = [0, 34, 78][ring], r1 = [30, 74, 120][ring];
        for (let i = 0; i < n; i++) {
          g.fillStyle = cols[(i + ring * 2) % cols.length];
          g.beginPath();
          g.arc(128, 128, r1, (i / n) * 6.283 + 0.04, ((i + 1) / n) * 6.283 - 0.04);
          g.arc(128, 128, r0, ((i + 1) / n) * 6.283 - 0.04, (i / n) * 6.283 + 0.04, true);
          g.closePath(); g.fill();
          g.fillStyle = `rgba(255,255,255,${r(0.25)})`; g.fill();
        }
      }
    }, { repeat: false }),
    roughness: 0.15, vertexColors: true,
  });
  M.stained.emissiveMap = M.stained.map; M.stained.emissive.set('#ffffff'); M.stained.emissiveIntensity = 0.35;

  const sign = (text, bg, fg) => new THREE.MeshStandardMaterial({
    map: canvasTexture(512, 128, (g) => {
      g.fillStyle = bg; g.fillRect(0, 0, 512, 128);
      g.fillStyle = fg; g.font = '600 74px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(text, 256, 68, 470);
      const r = seeded(text.length);
      for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(60,45,30,${r(0.25)})`; g.fillRect(r(512), r(128), r(6, 1), r(14, 1)); }
    }, { repeat: false }),
    roughness: 0.7, vertexColors: true,
  });
  M.bakerySign = sign('BAKERY', '#243b35', '#e8d9ae');
  M.bookSign = sign('BOOKSHOP', '#2c4d3b', '#efe2b8');
  M.laundrySign = sign('LAUNDRY', '#e4dcc8', '#34566b');
  M.bankSign = sign('OLD BANK', '#cfd3d6', '#3a3b40');
  M.hatSign = sign('HAT SHOP', '#6b262b', '#f1e3c2');
  M.houseSign = sign('HARBOUR HOUSE', '#d9d2bf', '#3b423f');
  M.trainingSign = sign('TRAINING HOUSE', '#d9d2bf', '#3b423f');
  // painted by the owners of the two huts beside the training house
  for (const [id, ...lines] of [['left-hut', 'PLEASE', 'NOT HERE'], ['right-hut', 'OR', 'HERE']]) M[id] = new THREE.MeshStandardMaterial({ map: canvasTexture(512, 256, (g) => {
    g.fillStyle = '#f4efe2'; g.fillRect(0, 0, 512, 256); g.fillStyle = '#b3261a'; g.font = '900 112px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    lines.forEach((t, i) => g.fillText(t, 256, 74 + i * 114, 490));
  }, { repeat: false }), roughness: 0.7, vertexColors: true });
  M.siteSign = sign('DEMOLITION — KEEP OUT', '#e2b52f', '#1d1b16');
  M.schoolSign = sign('MUSIC SCHOOL', '#263a4e', '#f4ebd4');
  M.shopSign = sign('CORNER SHOP', '#264d3e', '#f5ecda');
  M.boathouseSign = sign('BOAT HOUSE', '#223b45', '#f3ebd8');

  await breath();
  const waterTex = canvasTexture(256, 256, (g) => {
    const rr = seeded(141);
    g.fillStyle = '#257996'; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 420; i++) {
      const y = rr(256), x = rr(256), w = rr(44, 12), h = rr(3.5, 1.2);
      g.fillStyle = rr() < 0.58 ? `rgba(185,235,250,${rr(0.22, 0.06)})` : `rgba(14,54,74,${rr(0.22, 0.06)})`;
      g.fillRect(x, y, w, h);
    }
  });
  waterTex.repeat.set(0.14, 0.14);
  M.water = new THREE.MeshStandardMaterial({ map: waterTex, color: '#58b4cc', roughness: 0.04, metalness: 0.72, envMapIntensity: 2.5, vertexColors: true });

  const stones = canvasTexture(512, 512, (g) => {
    const r = seeded(21);
    g.fillStyle = '#8e8a83'; g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 5000; i++) { const l = 90 + r(100) | 0; g.fillStyle = `rgb(${l},${l - 4},${l - 10})`; g.fillRect(r(512), r(512), r(4, 1), r(4, 1)); }
    for (let i = 0; i < 260; i++) {
      const x = r(512), y = r(512), rad = r(19, 5), tone = [['#5d5952', 1], ['#a8998a', 1], ['#746b60', 1], ['#c2b9aa', 1], ['#8a6f5c', 1]][r(5) | 0][0];
      for (const [fill, dx, grow] of [['rgba(30,26,22,0.55)', 2, 1.08], [tone, 0, 1]]) {
        g.fillStyle = fill; g.beginPath();
        for (let k = 0; k < 7; k++) { const a = (k / 7) * 6.283, d = rad * grow * (0.65 + ((k * 7 + i) % 5) / 10); g[k ? 'lineTo' : 'moveTo'](x + dx + Math.cos(a) * d, y + dx + Math.sin(a) * d); }
        g.closePath(); g.fill();
      }
    }
  });
  M.broken = new THREE.MeshStandardMaterial({ map: stones, normalMap: sets.rubble.normalMap, roughness: 0.96, metalness: 0, envMapIntensity: 0.4, vertexColors: true, color: '#b5ada0' });
  M.broken.normalScale.set(1.8, 1.8);
  M.brickCore = pbr('brick', 1.1, { color: '#c49680', sat: 0.75, blotch: 0.4, normal: 2.2, env: 0.45, rough: 0.95 });
  M.pileBrick = pbr('brick', 1.1, { color: '#ab8f7e', sat: 0.48, blotch: 0.45, normal: 2.0, env: 0.38, rough: 0.96 });
  M.brickHeap = pbr('brick', 0.95, { color: '#d47c58', sat: 0.95, blotch: 0.42, normal: 2.4, env: 0.44, rough: 0.95 });
  M.brickRubble = pbr('rubble', 1.3, { color: '#c4896c', sat: 0.78, blotch: 0.45, normal: 2.2, env: 0.42, rough: 0.96 });

  // styles for apartment blocks & office towers (data-driven materials)
  await breath();
  const wallPaperTex = canvasTexture(256, 256, (g) => {
    g.fillStyle = '#ddd7c5'; g.fillRect(0, 0, 256, 256);
    for (let x = 0; x < 256; x += 32) {
      g.fillStyle = 'rgba(138,150,132,0.22)'; g.fillRect(x, 0, 14, 256);
      g.fillStyle = 'rgba(165,146,118,0.18)'; g.fillRect(x + 15, 0, 3, 256);
    }
    const rr = seeded(61);
    for (let y = 16; y < 256; y += 32) for (let x = 8; x < 256; x += 32) {
      g.fillStyle = 'rgba(122,135,118,0.24)';
      g.beginPath(); g.ellipse(x + (y % 64 ? 16 : 0), y, 4, 7, 0, 0, 7); g.fill();
    }
    for (let i = 0; i < 120; i++) { g.fillStyle = `rgba(90,78,60,${rr(0.08)})`; g.fillRect(rr(256), rr(256), rr(18, 4), rr(28, 6)); }
  });
  wallPaperTex.repeat.set(0.65, 0.65);
  M.wallpaper = weather(new THREE.MeshStandardMaterial({ map: wallPaperTex, normalMap: sets.plaster.normalMap, roughness: 0.88, vertexColors: true, envMapIntensity: 0.55 }), { blotch: 0.2, chip: '0.45, 0.42, 0.36', chipAt: 0.78 });

  await breath();
  const tileTex = canvasTexture(256, 256, (g) => {
    const rr = seeded(73);
    g.fillStyle = '#8b8780'; g.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
      const alt = (x + y) % 2 === 0;
      const base = alt ? [224, 219, 206] : [188, 196, 194];
      const d = (rr(16, -8)) | 0;
      g.fillStyle = `rgb(${base[0] + d},${base[1] + d},${base[2] + d})`;
      g.fillRect(x * 64 + 3, y * 64 + 3, 58, 58);
    }
  });
  tileTex.repeat.set(0.85, 0.85);
  M.tile = weather(new THREE.MeshStandardMaterial({ map: tileTex, roughness: 0.38, metalness: 0.05, vertexColors: true, envMapIntensity: 0.75 }), { blotch: 0.22 });

  await breath();
  const parquetTex = canvasTexture(256, 256, (g) => {
    const rr = seeded(88);
    g.fillStyle = '#9c7852'; g.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 4; x++) {
      const l = rr(28, -22) | 0;
      g.fillStyle = `rgb(${164 + l},${124 + l},${82 + l})`;
      g.fillRect(x * 64 + (y % 2) * 32 - 32 + 1, y * 32 + 1, 62, 30);
    }
  });
  parquetTex.repeat.set(0.55, 0.55);
  M.parquet = weather(new THREE.MeshStandardMaterial({ map: parquetTex, normalMap: sets.wood.normalMap, roughness: 0.62, vertexColors: true, envMapIntensity: 0.55 }), { blotch: 0.25 });

  await breath();
  const panelTex = canvasTexture(256, 256, (g) => {
    g.fillStyle = '#cfd5da'; g.fillRect(0, 0, 256, 256);
    const rr = seeded(95);
    for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) {
      const d = rr(16, -12) | 0;
      g.fillStyle = `rgb(${204 + d},${210 + d},${214 + d})`;
      g.fillRect(x * 128 + 3, y * 128 + 3, 122, 122);
    }
    g.fillStyle = 'rgba(55,64,72,0.52)';
    g.fillRect(0, 0, 256, 4); g.fillRect(0, 128, 256, 3);
    g.fillRect(0, 0, 3, 256); g.fillRect(128, 0, 3, 256);
  });
  panelTex.repeat.set(0.4, 0.4);
  M.panel = weather(new THREE.MeshStandardMaterial({ map: panelTex, normalMap: sets.concrete.normalMap, roughness: 0.42, metalness: 0.28, vertexColors: true, envMapIntensity: 1.05 }), { blotch: 0.14, streak: 0.14, grime: 0.12 });
  M.panel.normalScale.setScalar(LIGHT.morning ? 0.6 : 0.35); // the raking sun of the morning shows the grain of the concrete

  await breath();
  const louvreTex = canvasTexture(128, 128, (g) => {
    g.fillStyle = '#3e454c'; g.fillRect(0, 0, 128, 128);
    for (let y = 0; y < 128; y += 12) {
      g.fillStyle = '#79828a'; g.fillRect(0, y, 128, 5);
      g.fillStyle = '#22272c'; g.fillRect(0, y + 6, 128, 5);
    }
  });
  louvreTex.repeat.set(1.2, 1.2);
  M.louvre = new THREE.MeshStandardMaterial({ map: louvreTex, roughness: 0.55, metalness: 0.55, vertexColors: true, envMapIntensity: 0.85 });

  await breath();
  const officeFloorTex = canvasTexture(256, 256, (g) => {
    g.fillStyle = '#c4c7ca'; g.fillRect(0, 0, 256, 256);
    const rr = seeded(104);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
      const d = rr(12, -10) | 0;
      g.fillStyle = `rgb(${194 + d},${197 + d},${200 + d})`;
      g.fillRect(x * 64 + 1, y * 64 + 1, 62, 62);
    }
  });
  officeFloorTex.repeat.set(0.5, 0.5);
  M.officeFloor = weather(new THREE.MeshStandardMaterial({ map: officeFloorTex, roughness: 0.72, vertexColors: true, envMapIntensity: 0.55 }), { blotch: 0.18 });

  M.alu = plain('#3a4249', 0.36, 0.68, { envMapIntensity: 1.1 });
  M.towerGlass = new THREE.MeshStandardMaterial({ color: '#4d8299', roughness: 0.04, metalness: 0.88, transparent: true, opacity: 0.7, vertexColors: true, depthWrite: false, envMapIntensity: 2.35 });
  // sleek skyscraper curtain-wall glass & steel: clear sky-mirroring reflections, crisp vertical pane sheen, strong sunlit vs shadowed side contrast
  await breath();
  const skyGlassTex = canvasTexture(256, 256, (g) => {
    const rr = seeded(163);
    const grad = g.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, '#58b4c4'); grad.addColorStop(0.55, '#3b8c9a'); grad.addColorStop(1, '#255c6a');
    g.fillStyle = grad; g.fillRect(0, 0, 256, 256);
    for (let x = 0; x < 256; x += 64) {
      g.fillStyle = `rgba(215,245,255,${rr(0.18, 0.04)})`;
      g.fillRect(x + 2, 0, 60, 256);
      g.fillStyle = 'rgba(12,28,36,0.38)';
      g.fillRect(x, 0, 3, 256);
    }
    // faint horizontal sky-reflection band across upper panes
    g.fillStyle = 'rgba(225,246,255,0.16)';
    g.fillRect(0, 22, 256, 54);
  });
  skyGlassTex.repeat.set(0.16, 0.28);
  M.skyGlass = new THREE.MeshStandardMaterial({
    map: skyGlassTex, color: '#6ec4d2', roughness: 0.045, metalness: 0.54, transparent: true, opacity: 0.85,
    defines: { STANDARD: '', ...(LIGHT.low && { LOWSUN: 1 }) }, vertexColors: true, depthWrite: LIGHT.low > 0, envMapIntensity: 2.85, // the air of the evening asks how far away the glass is, not the room behind it
  });
  M.skyGlass.onBeforeCompile = (sh) => {
    sh.uniforms.sgSunDir = { value: SUN_DIR };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSGPos; varying vec3 vSGNorm;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n  vSGPos = (modelMatrix * vec4(transformed, 1.0)).xyz; vSGNorm = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 sgSunDir; varying vec3 vSGPos; varying vec3 vSGNorm;')
      .replace('#include <dithering_fragment>', `
  {
    vec3 sgV = normalize(cameraPosition - vSGPos);
    vec3 sgN = normalize(vSGNorm);
    vec3 sgR = reflect(-sgV, sgN);
    float sgFres = pow(1.0 - max(dot(sgN, sgV), 0.0), 3.0);
    // crisp sunlit light face vs deep shadowed steel-blue face + bright sky/cloud mirror reflection (preserving blast light)
    float sgSun = dot(sgN, sgSunDir);
    float sgFace = smoothstep(-0.28, 0.45, sgSun);
    float sgSide = mix(0.42, 1.30, sgFace);
    vec3 sgSky = mix(vec3(0.20, 0.50, 0.72), vec3(0.80, 0.92, 1.0), smoothstep(-0.06, 0.52, sgR.y));
    float sgCloud = smoothstep(0.42, 0.82, sin(sgR.x * 5.2 + vSGPos.y * 0.025) * cos(sgR.z * 4.4 - vSGPos.y * 0.016) * 0.5 + 0.5);
    sgSky = mix(sgSky, vec3(0.98, 0.99, 1.0), sgCloud * 0.42 * smoothstep(-0.05, 0.42, sgR.y));
    float sgBlast = smoothstep(0.85, 2.2, max(gl_FragColor.r, max(gl_FragColor.g, gl_FragColor.b)));
    float sgRefl = clamp(0.18 + sgFres * 0.52, 0.0, 0.64) * (1.0 - sgBlast * 0.65);
    gl_FragColor.rgb = mix(gl_FragColor.rgb * sgSide, sgSky * mix(0.44, 1.18, sgFace), sgRefl);
    #ifdef LOWSUN
    gl_FragColor.rgb += vec3(0.42, 0.25, 0.10) * max(0.0, sgSun) * (0.55 + 0.45 * smoothstep(-0.2, 0.3, sgR.y)); // the low sun lies warm on the side that it meets
    #endif
    if (max(abs(cameraPosition.x), abs(cameraPosition.z)) < 13.0) gl_FragColor.a *= 0.34; // from a floor one looks out
  }
#include <dithering_fragment>`);
  };
  M.skyGlass.customProgramCacheKey = () => 'skyglass-v3';
  M.lobbyGlass = new THREE.MeshStandardMaterial({ color: '#7cc6cc', roughness: 0.02, metalness: 0.62, transparent: true, opacity: 0.28, vertexColors: true, depthWrite: false, envMapIntensity: 2.2 });
  M.lobbyGlow = plain('#fff0c4', 0.2, 0, { emissive: '#ffd27d', emissiveIntensity: 1.95 });
  M.skySteel = plain('#23303a', 0.3, 0.72, { envMapIntensity: 1.3 });
  M.beltSteel = plain('#a6b6c2', 0.32, 0.68, { envMapIntensity: 1.4 });
  M.skySpandrel = plain('#16333f', 0.14, 0.65, { envMapIntensity: 1.75 });
  M.crownGlow = plain('#e6f6fc', 0.2, 0.1, { emissive: '#bce8f8', emissiveIntensity: 1.15 });
  // Harbour House window glass: neutral dark reflective architectural glazing (keeps interior visible, zero teal!)
  M.glass.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vHGPos; varying vec3 vHGNorm;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n  vHGPos = (modelMatrix * vec4(transformed, 1.0)).xyz; vHGNorm = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vHGPos; varying vec3 vHGNorm;\n${NOISE}`)
      .replace('#include <dithering_fragment>', /* glsl */`
  {
    vec3 v = normalize(cameraPosition - vHGPos);
    vec3 n = normalize(vHGNorm);
    vec3 refl = reflect(-v, n);
    float fres = 0.08 + 0.92 * pow(1.0 - max(dot(n, v), 0.0), 3.6);
    vec3 skyR = mix(vec3(0.42, 0.62, 0.86), vec3(0.14, 0.36, 0.74), smoothstep(0.0, 0.52, max(0.0, refl.y)));
    float cld = smoothstep(0.54, 0.68, fbm(refl.xz / (abs(refl.y) + 0.22) * 1.6 + vec2(3.2, 1.1)));
    skyR = mix(skyR, vec3(0.95, 0.96, 0.98), cld * 0.55 * smoothstep(-0.04, 0.35, refl.y));
    gl_FragColor.rgb = mix(gl_FragColor.rgb * 0.72, skyR, clamp(0.14 + fres * 0.62, 0.0, 0.72));
    gl_FragColor.a = clamp(0.46 + fres * 0.36, 0.44, 0.84);
  }
#include <dithering_fragment>`);
  };
  M.glass.customProgramCacheKey = () => 'harbour-glass-v2';
  // Warm grey-brown bark (lime/plane/maple look, lifted out of dark shadow — never black)
  M.bark = pbr('bark', 1.4, { color: '#ffffff', sat: 0.42, rough: 0.96, normal: 1.4, blotch: 0.22, grime: 0 });
  M.bark.roughnessMap = null;
  M.grass.roughnessMap = null;
  M.bark.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb = mix(diffuseColor.rgb * 2.1, vec3(0.42, 0.37, 0.32), 0.35);');
  };
  M.bark.customProgramCacheKey = () => 'bark-greybrown-v1';
  // Realistic architectural neighbour window glass: dark interior depth + bright sky mirror reflection (no teal!)
  M.neighbourGlass = new THREE.MeshStandardMaterial({
    color: '#182028', roughness: 0.05, metalness: 0.12, envMapIntensity: 2.2, vertexColors: true,
  });
  M.neighbourGlass.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vNGPos; varying vec3 vNGNorm;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n  vNGPos = (modelMatrix * vec4(transformed, 1.0)).xyz; vNGNorm = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vNGPos; varying vec3 vNGNorm;\n${NOISE}`)
      .replace('#include <dithering_fragment>', /* glsl */`
  {
    vec3 v = normalize(cameraPosition - vNGPos);
    vec3 n = normalize(vNGNorm);
    vec3 refl = reflect(-v, n);
    float fres = 0.06 + 0.94 * pow(1.0 - max(dot(n, v), 0.0), 4.2);
    // Subtle curtain / interior warmth variation per window cell
    vec2 cell = floor(vec2(vNGPos.x + vNGPos.z, vNGPos.y) * vec2(0.55, 0.35));
    float k1 = h21(cell + 17.3), k2 = h21(cell * 2.1 + 5.7);
    vec3 interior = mix(vec3(0.035, 0.042, 0.052), vec3(0.24, 0.21, 0.18), step(0.70, k1) * 0.55);
    if (k2 > 0.89) interior += vec3(0.45, 0.30, 0.14);
    vec3 skyR = mix(vec3(0.44, 0.62, 0.82), vec3(0.16, 0.38, 0.72), smoothstep(0.0, 0.55, max(0.0, refl.y)));
    float cld = smoothstep(0.52, 0.82, fbm(refl.xz / (abs(refl.y) + 0.24) * 1.1 + vec2(2.5, 1.0)));
    skyR = mix(skyR, vec3(0.95, 0.96, 0.98), cld * 0.55 * smoothstep(-0.05, 0.35, refl.y));
    gl_FragColor.rgb = mix(interior, skyR, clamp(0.10 + fres * 0.52, 0.0, 0.62));
  }
#include <dithering_fragment>`);
  };
  M.neighbourGlass.customProgramCacheKey = () => 'neighbour-glass-v1';
  M.leafConiferTex = leafConiferTex;
  M.grassTuftTex = grassTuftTex;
  M.textures = sets;
  await breath();
  const all = theatreMaterials(M, pbr);
  await breath();
  drumMaterials(all);
  pictures.set(all, photos);
  await loadPictures(all, renderer);
  return all;
}

/** Realistic asphalt shader: tarmac repair patches, branching tar cracks, tyre tracks, oil stains, and shallow sky-mirroring puddles. */
function asphaltWeather(mat, { puddle = 1, laneWear = 1, key = 'road' } = {}) {
  // a car park with a history of its own (world/ground.js paints it): x, z, width, depth, and the picture
  const own = mat.userData.lot = { rect: { value: new THREE.Vector4(0, 0, 0, 0) }, map: { value: null } };
  mat.onBeforeCompile = (s) => {
    s.uniforms.uLot = own.rect; s.uniforms.uLotMap = own.map;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vAWPos;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n  vAWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vAWPos;\nuniform vec4 uLot; uniform sampler2D uLotMap;\nfloat aPuddle; float aOil;\n${NOISE}`)
      .replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
  vec2 lotAt = (vAWPos.xz - uLot.xy) / max(uLot.zw, vec2(0.01));
  if (uLot.z > 0.0 && lotAt == clamp(lotAt, 0.0, 1.0)) {
    // inside the car park everything has its reason and its place: calm asphalt, and the painted history on it
    vec2 p = vAWPos.xz;
    vec4 past = texture2D(uLotMap, lotAt);
    float big = fbm(p * 0.07 + 2.3), fine = fbm(p * 2.3), grit = vnoise(p * 23.0);
    vec3 worn = mix(vec3(dot(diffuseColor.rgb, vec3(0.33))), diffuseColor.rgb, 0.7) * vec3(1.45, 1.42, 1.38) * (0.84 + 0.32 * big);
    diffuseColor.rgb = worn * past.r * 2.0 * (0.95 + 0.1 * fine);
    float lies = smoothstep(0.32, 0.62, past.b * 1.25 + (fine - 0.5) * 0.7 * smoothstep(0.0, 0.2, past.b) + (grit - 0.5) * 0.35 * smoothstep(0.0, 0.2, past.b));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.31, 0.275, 0.225) * (0.55 + 0.55 * fine + 0.35 * grit), lies * 0.85);
    float damp = smoothstep(0.12, 0.5, past.g + (fine - 0.5) * 0.18 * smoothstep(0.02, 0.2, past.g));
    aPuddle = smoothstep(0.66, 0.76, past.g + (big - 0.5) * 0.1);
    aOil = damp * 0.75;
    diffuseColor.rgb *= mix(1.0, 0.46, damp);
  } else {
    vec2 p = vAWPos.xz;
    #ifdef USE_MAP
    vec3 again = texture2D(map, mat2(0.80, -0.60, 0.60, 0.80) * vMapUv * 0.31 + 0.37).rgb;
    float lumA = dot(again, vec3(0.33));
    diffuseColor.rgb *= mix(1.0, clamp(0.45 + lumA * 2.6, 0.7, 1.45), smoothstep(0.3, 0.7, fbm(p * 0.21)));
    #endif
    // old trench repairs and sealed seams: long straight strips
    vec2 seam = vec2(p.x / 9.0 + 0.13 * vnoise(p * 0.3), p.y / 6.5);
    float sealed = max((1.0 - smoothstep(0.004, 0.011, abs(fract(seam.x) - 0.5))) * step(0.45, h21(floor(seam))),
                       (1.0 - smoothstep(0.005, 0.014, abs(fract(seam.y + 0.08 * vnoise(p * 0.5)) - 0.5))) * step(0.6, h21(floor(seam) + 5.0)));
    float trench = step(0.86, h21(vec2(floor(p.x / 3.1), 4.0))) * step(0.45, fbm(vec2(floor(p.x / 3.1), p.y * 0.07)));
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.3 + 0.006, trench * 0.5);
    // tyre marks: pieces of wide arcs
    vec2 cellT = floor(p / 17.0), mid = (cellT + 0.5) * 17.0 + (vec2(h21(cellT + 2.0), h21(cellT + 9.0)) - 0.5) * 9.0;
    float R = 4.0 + 5.0 * h21(cellT + 4.0), dist = abs(length(p - mid) - R);
    float skid = max(1.0 - smoothstep(0.07, 0.13, dist), 1.0 - smoothstep(0.07, 0.13, abs(dist - 1.45))) * step(0.8, h21(cellT + 7.0))
      * smoothstep(0.45, 0.65, fbm(p * 0.12 + cellT)) * (0.6 + 0.4 * vnoise(p * 14.0));
    diffuseColor.rgb *= (1.0 - 0.28 * skid) * (1.0 - 0.22 * sealed);
    float big = fbm(p * 0.085 + 2.3), med = fbm(p * 0.36 + 7.1), fine = fbm(p * 1.9);
    // 1. Tarmac repair patches (slightly darker/newer rectangular-ish slabs)
    vec2 patchCell = floor(p * vec2(0.11, 0.17));
    float patchId = h21(patchCell + 19.0);
    vec2 pf = fract(p * vec2(0.11, 0.17));
    float patchBox = step(0.84, patchId) * smoothstep(0.08, 0.14, pf.x) * (1.0 - smoothstep(0.82, 0.90, pf.x))
                   * smoothstep(0.10, 0.18, pf.y) * (1.0 - smoothstep(0.80, 0.88, pf.y));
    diffuseColor.rgb *= 1.0 + (big - 0.5) * 0.34 + (med - 0.5) * 0.18;
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.66, patchBox * 0.72);
    // 2. Branching tar cracks (ridge noise)
    float cr1 = abs(fbm(p * 0.42 + vec2(3.1, 8.7)) - 0.50);
    float cr2 = abs(fbm(p * 1.15 + vec2(12.4, 1.9)) - 0.50);
    float crack = (1.0 - smoothstep(0.0015, 0.007, cr1)) * smoothstep(0.5, 0.75, big) * smoothstep(0.42, 0.62, vnoise(p * 1.3 + 4.0))
                + (1.0 - smoothstep(0.001, 0.005, cr2)) * 0.45 * smoothstep(0.55, 0.8, med) * smoothstep(0.5, 0.7, vnoise(p * 2.6));
    diffuseColor.rgb *= 1.0 - clamp(crack, 0.0, 0.85) * 0.45;
    // 3. Longitudinal tyre wear tracks along both X and Z road lanes
    float trackX = pow(0.5 + 0.5 * cos(p.y * 2.15), 4.0) * smoothstep(0.25, 0.75, fbm(p * 0.09));
    float trackZ = pow(0.5 + 0.5 * cos(p.x * 2.15), 4.0) * smoothstep(0.25, 0.75, fbm(p * 0.09 + 5.0));
    float wear = max(trackX, trackZ) * ${laneWear.toFixed(2)};
    diffuseColor.rgb *= 1.0 + wear * 0.08 - (1.0 - wear) * 0.03;
    // 4. Oil stains (small dark low-roughness spots)
    float oilN = vnoise(p * 0.65 + 31.0) * vnoise(p * 1.4 - 4.0);
    aOil = smoothstep(0.54, 0.72, oilN);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.04, 0.042, 0.048), aOil * 0.65);
    // 5. Shallow puddles (a few sparse natural low spots: dark damp rim + physically accurate Fresnel sky glint)
    float pudN = fbm(p * 0.095 + vec2(17.3, -9.2)) * 0.72 + fbm(p * 0.27 + 4.0) * 0.28;
    float dampRim = smoothstep(0.68, 0.73, pudN) * ${puddle.toFixed(2)};
    aPuddle = smoothstep(0.72, 0.76, pudN) * ${puddle.toFixed(2)};
    diffuseColor.rgb *= mix(1.0, 0.48, dampRim);
    diffuseColor.rgb *= 0.94 + fine * 0.12;
  }`)
      .replace('#include <roughnessmap_fragment>', /* glsl */`#include <roughnessmap_fragment>
  roughnessFactor = mix(roughnessFactor, 0.28, aOil * 0.75);
  roughnessFactor = mix(roughnessFactor, 0.025, aPuddle);`)
      .replace('#include <normal_fragment_maps>', /* glsl */`#include <normal_fragment_maps>
  normal = normalize(mix(normal, normalize(vNormal), aPuddle * 0.92));`)
      .replace('#include <dithering_fragment>', /* glsl */`
  if (aPuddle > 0.02) {
    vec3 pv = normalize(cameraPosition - vAWPos);
    vec3 pn = vec3(0.0, 1.0, 0.0);
    float pfres = 0.04 + 0.96 * pow(1.0 - max(dot(pn, pv), 0.0), 4.5);
    vec3 pr = reflect(-pv, pn);
    vec3 pSky = mix(vec3(0.58, 0.69, 0.82), vec3(0.30, 0.50, 0.76), smoothstep(0.02, 0.55, pr.y));
    float pCloud = smoothstep(0.50, 0.78, fbm(pr.xz / (pr.y + 0.20) * 1.1 + vec2(3.0, 1.0)));
    pSky = mix(pSky, vec3(0.94, 0.95, 0.96), pCloud * 0.62);
    float reflAmt = clamp(0.10 + pfres * 0.78, 0.0, 0.76) * aPuddle;
    gl_FragColor.rgb = mix(gl_FragColor.rgb * (1.0 - 0.35 * aPuddle), pSky, reflAmt);
  }
#include <dithering_fragment>`);
  };
  mat.customProgramCacheKey = () => `asphalt-w3-${key}`;
  return mat;
}

/** Realistic lawn grass shader: multi-scale natural green variation, worn earth patches, and subtle mowing stripes. */
function grassWeather(mat) {
  mat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGWPos;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n  vGWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vGWPos;\n${NOISE}`)
      .replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
  {
    vec2 p = vGWPos.xz;
    float big = fbm(p * 0.065 + 4.7), med = fbm(p * 0.24 + 13.2), small = fbm(p * 1.1);
    // Natural colour variation between lush emerald, sunlit meadow green, and warmer dry patches
    vec3 lush = diffuseColor.rgb * vec3(1.00, 1.14, 0.86);
    vec3 dry = diffuseColor.rgb * vec3(1.40, 1.22, 0.92);
    #ifdef USE_MAP
    diffuseColor.rgb *= 0.55 + 0.9 * sqrt(max(0.0, dot(texture2D(map, mat2(0.6, -0.8, 0.8, 0.6) * vMapUv * 0.23).rgb, vec3(0.33))));
    lush = diffuseColor.rgb * vec3(1.00, 1.14, 0.86); dry = diffuseColor.rgb * vec3(1.40, 1.22, 0.92);
    #endif
    diffuseColor.rgb = mix(lush, dry, smoothstep(0.32, 0.74, big));
    // Subtle lawn mower stripes (2.2 m wide alternating bands)
    float stripe = smoothstep(-0.35, 0.35, sin((p.x + p.y * 0.12) * 1.42));
    diffuseColor.rgb *= mix(0.93, 1.07, stripe * (0.45 + 0.55 * (1.0 - smoothstep(0.55, 0.80, med))));
    // Worn trampled earth spots (natural footpaths & dry soil patches)
    float worn = smoothstep(0.74, 0.86, fbm(p * 0.15 + vec2(-8.1, 6.4)) * 0.7 + med * 0.3);
    vec3 soil = vec3(0.30, 0.24, 0.16) * (0.80 + small * 0.40);
    diffuseColor.rgb = mix(diffuseColor.rgb, soil, worn * 0.68);
    diffuseColor.rgb *= 0.92 + small * 0.18;
    // clover patches and small white flowers
    float clover = smoothstep(0.62, 0.72, fbm(p * 0.55 + 31.0));
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.72, 0.92, 0.9), clover * 0.7);
    vec2 fc = floor(p * 5.0);
    float daisy = step(0.965, h21(fc + 3.0)) * step(0.6, fbm(p * 0.4)) * (1.0 - smoothstep(0.1, 0.22, length(fract(p * 5.0) - 0.5))) * (1.0 - smoothstep(0.03, 0.09, fwidth(p.x)));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.75, 0.74, 0.62), daisy);
  }`);
  };
  mat.customProgramCacheKey = () => 'grass-w3';
  return mat;
}

/** Paved ground (only what looks up): flags of their own tone, joints with moss, cracked and stained ones, gum. */
function paveWeather(mat) {
  const before = mat.onBeforeCompile;
  mat.onBeforeCompile = (s, r) => {
    before.call(mat, s, r);
    s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', /* glsl */`if (vWNorm.y > 0.9) {
    vec2 p = vWPos.xz, q = p / vec2(1.2, 0.8); q.x += 0.5 * mod(floor(q.y), 2.0);
    vec2 id = floor(q), f = fract(q);
    float fw = max(fwidth(p.x), fwidth(p.y)), near = 1.0 - smoothstep(0.04, 0.2, fw);
    float one = h21(id), joint = max(1.0 - smoothstep(0.0, 0.022 + fw, f.y), 1.0 - smoothstep(0.0, 0.015 + fw * 0.7, f.x));
    diffuseColor.rgb *= 1.0 + (one - 0.5) * 0.2 + (fbm(p * 0.06 + 41.0) - 0.5) * 0.5;
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.06, 0.98, 0.9), step(0.8, h21(id + 11.0)));
    vec3 gap = mix(vec3(0.07, 0.065, 0.055), vec3(0.09, 0.12, 0.03), smoothstep(0.55, 0.75, fbm(p * 0.33)));
    diffuseColor.rgb = mix(diffuseColor.rgb, gap, joint * (0.35 + 0.45 * near));
    float crack = (1.0 - smoothstep(0.006, 0.02, abs(fbm(p * 1.3 + id * 7.0) - 0.5))) * step(0.82, h21(id + 23.0));
    diffuseColor.rgb *= 1.0 - 0.5 * crack * near;
    float stain = smoothstep(0.62, 0.8, fbm(p * 0.45 + 7.0) * 0.7 + fbm(p * 2.1) * 0.3);
    diffuseColor.rgb *= 1.0 - 0.28 * stain;
    float gum = step(0.93, h21(floor(p * 3.0))) * (1.0 - smoothstep(0.08, 0.14, length(fract(p * 3.0) - 0.5)));
    diffuseColor.rgb *= 1.0 - 0.45 * gum * near;
  }
#include <roughnessmap_fragment>`);
  };
  mat.customProgramCacheKey = () => 'paving-flags';
  return mat;
}

/** Worn road paint markings: chipped edges and traffic scuffing so lines look painted on real tarmac. */
function lineWeather(mat) {
  mat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLWPos;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n  vLWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vLWPos;\n${NOISE}`)
      .replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
  {
    // chipped away down to the asphalt, most where wheels go
    float chips = fbm(vLWPos.xz * vec2(7.0, 5.0)) * 0.62 + fbm(vLWPos.xz * 0.35 + 9.0) * 0.38;
    if (chips > 0.555 && fwidth(vLWPos.x) < 0.2) discard;
    float scuff = fbm(vLWPos.xz * 1.8 + 5.2);
    float fade = fbm(vLWPos.xz * 0.22 + 1.7);
    float wear = smoothstep(0.28, 0.78, scuff * 0.65 + fade * 0.35);
    diffuseColor.rgb = mix(vec3(0.24, 0.25, 0.26), diffuseColor.rgb * (0.80 + fade * 0.22), 0.30 + wear * 0.55);
  }`);
  };
  mat.customProgramCacheKey = () => 'line-w3';
  return mat;
}
