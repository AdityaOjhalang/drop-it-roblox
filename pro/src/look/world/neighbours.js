// Menu-city architectural neighbours & urban street blocks for all four levels (bright sunny daylight edition).
// Adapted from pro/src/menu/town.js so the start screen and every level belong to the exact same European coastal city:
// varied closed rows of townhouses (6+ archetypes), dark sky-mirroring glass (no teal!), curtains, lit rooms, shopfronts,
// pitched clay & slate roofs with chimneys & dormers, and flat parapet modern/civic blocks in just 2 draw calls.
import * as THREE from 'three';
import { Fronts } from './fronts.js';
import { HAZE } from '../sky.js';
import { PANE_GLSL, SHAKE } from '../shake.js';

const AIR = `vec3(${HAZE.r.toFixed(3)}, ${HAZE.g.toFixed(3)}, ${HAZE.b.toFixed(3)})`; // the colour of the air, from the sky

const HASH = /* glsl */`
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p){ return vn(p) * 0.55 + vn(p * 2.13 + 7.7) * 0.30 + vn(p * 4.5 + 19.3) * 0.15; }
`;

export class Quads {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.h = []; this.i = []; }
  quad(a, b, c, d, uv, color, h) {
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]], l = Math.hypot(...n) || 1;
    const k = this.p.length / 3;
    [a, b, c, d].forEach((v, j) => {
      this.p.push(...v); this.n.push(n[0] / l, n[1] / l, n[2] / l);
      this.u.push(...uv[j]); this.c.push(color.r, color.g, color.b); this.h.push(...h);
    });
    this.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    for (const [name, list, size] of [['position', this.p, 3], ['normal', this.n, 3], ['uv', this.u, 2], ['color', this.c, 3], ['aHouse', this.h, 4]]) {
      g.setAttribute(name, new THREE.Float32BufferAttribute(list, size));
    }
    g.setIndex(this.i);
    return g;
  }
}

/**
 * Daylight procedural town facade shader: true-metre windows, stone sills/lintels, dark sky-reflecting glass (no teal!),
 * subtle curtains/blinds, occasional warm interior lights, painted ground-floor shopfront fascia boards, and crisp weathering.
 * aHouse = [seed, bayWidth, floorHeight, signedHeight (<0 = contemporary glass/office block)].
 */
export function createFacadeMaterial(key = 'world-facade', haze = 0) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.84, metalness: 0, envMapIntensity: 1.15, fog: haze <= 0 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, SHAKE);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aHouse; flat varying vec4 vH; varying vec2 vM; varying vec3 vFWPos; varying vec3 vFWNorm;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vH = aHouse; vM = uv;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n  vFWPos = (modelMatrix * vec4(transformed, 1.0)).xyz; vFWNorm = normalize(mat3(modelMatrix) * objectNormal);');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
      flat varying vec4 vH; varying vec2 vM; varying vec3 vFWPos; varying vec3 vFWNorm; ${HASH}
      float gGlass, gLit; vec3 gTurn; ${PANE_GLSL}
      float inside(vec2 f, vec2 lo, vec2 hi, vec2 w){ vec2 a = smoothstep(lo - w, lo + w, f) * (1.0 - smoothstep(hi - w, hi + w, f)); return a.x * a.y; }`)
      .replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
      {
        float seed = vH.x, H = abs(vH.w); bool office = vH.w < 0.0;
        gGlass = 0.0; gLit = 0.0; gTurn = vec3(0.0);
        vec3 wall = diffuseColor.rgb;
        float n1 = fbm(vM * 0.35 + seed * 31.0), n2 = vn(vM * vec2(1.6, 0.25) + seed * 7.0);
        float finePlaster = fbm(vM * 2.4 + seed * 19.0);
        wall *= 0.84 + n1 * 0.28 + (finePlaster - 0.5) * 0.12 - smoothstep(0.56, 0.95, n2) * 0.15;
        // Close-up masonry / rendered block joints & plaster patina (fades out cleanly at distance via fwidth)
        float closeVis = 1.0 - clamp(max(fwidth(vM.x), fwidth(vM.y)) * 1.4 - 0.15, 0.0, 1.0);
        vec2 blk = vM / vec2(office ? 1.6 : 0.95, office ? 0.85 : 0.42);
        blk.x += 0.5 * mod(floor(blk.y), 2.0);
        vec2 bf = fract(blk);
        float joint = max(1.0 - smoothstep(0.0, 0.045, bf.y), 1.0 - smoothstep(0.0, 0.032, bf.x)) * closeVis;
        wall *= 1.0 - joint * (office ? 0.14 : 0.10);
        wall *= 1.0 + (h21(floor(blk) + seed * 11.0) - 0.5) * 0.08 * closeVis;
        // Subtle ground-level street splash/grime
        wall *= mix(0.80, 1.0, smoothstep(0.0, 1.6, vM.y));
        float shopH = office ? 4.8 : 3.7;
        bool ground = vM.y < shopH;
        vec2 size = ground ? vec2(vH.y * 1.85, shopH) : vec2(vH.y, vH.z);
        vec2 q = ground ? vM : vM - vec2(0.0, shopH);
        vec2 cell = q / size, id = floor(cell), f = fract(cell);
        vec2 w = max(fwidth(q / size), vec2(1e-4)) * 0.75;
        float far = clamp(max(w.x, w.y) * 2.2 - 0.25, 0.0, 1.0);
        float k1 = h21(id + seed * 53.0), k2 = h21(id * 1.7 + seed * 91.0), k3 = h21(vec2(seed, 13.7));
        vec2 lo, hi;
        float hx = office ? mix(0.36, 0.46, k3) : mix(0.15, 0.36, h21(vec2(seed, 2.0)));
        float look = h21(vec2(seed, 6.6));
        float wLo = mix(0.18, 0.32, h21(vec2(seed, 3.3))), wHi = mix(0.72, 0.88, h21(vec2(seed, 7.1)));
        if (ground) { lo = vec2(0.09, 0.06); hi = vec2(0.91, 0.70); }
        else if (office) {
          if (look < 0.3) { lo = vec2(-0.05, 0.34); hi = vec2(1.05, 0.90); }        // ribbon bands
          else if (look < 0.55) { lo = vec2(0.22, -0.05); hi = vec2(0.78, 1.05); }  // standing piers
          else if (look < 0.75) { lo = vec2(0.03, 0.06); hi = vec2(0.97, 0.97); }   // glass skin
          else { lo = vec2(0.5 - hx, 0.22); hi = vec2(0.5 + hx, 0.86); }
        }
        else { lo = vec2(0.5 - hx, wLo); hi = vec2(0.5 + hx, wHi); }
        bool blank = !ground && !office && vM.y > H - 1.05;
        float hole = blank ? 0.0 : inside(f, lo, hi, w);
        vec2 fr = vec2(0.072) / size;
        float pane = blank ? 0.0 : inside(f, lo + fr, hi - fr, w);
        float bars = office ? (1.0 - smoothstep(0.015, 0.015 + w.x * 2.0, abs(f.x - 0.5) - 0.01)) * step(0.5, k3)
          : (1.0 - smoothstep(0.02, 0.02 + w.x * 2.0, abs(f.x - 0.5) - 0.012)) + (1.0 - smoothstep(0.0, w.y * 2.0, abs(f.y - mix(lo.y, hi.y, 0.66)) - 0.009));
        pane *= 1.0 - clamp(bars, 0.0, 1.0);
        // Stone window surrounds, projecting sills, sill drip stains, floor string courses, cornice & eaves shadow
        float trim = blank ? 0.0 : inside(f, lo - vec2(0.14, 0.12) / size, hi + vec2(0.14, 0.22) / size, w) - hole;
        wall = mix(wall, mix(wall, vec3(0.88, 0.84, 0.76), 0.64), trim * (office ? 0.22 : 0.88));
        float sillBar = blank ? 0.0 : inside(f, vec2(lo.x - 0.06, lo.y - 0.045), vec2(hi.x + 0.06, lo.y + 0.005), w);
        wall = mix(wall, vec3(0.82, 0.79, 0.73), sillBar * 0.78);
        // Subtle rain-drip weathering directly under window sills
        float dripZone = blank ? 0.0 : inside(f, vec2(lo.x - 0.02, max(0.0, lo.y - 0.20)), vec2(hi.x + 0.02, lo.y - 0.03), w);
        float dripPat = smoothstep(0.35, 0.85, vn(vM * vec2(3.8, 0.55) + seed * 17.0));
        wall *= 1.0 - dripZone * dripPat * 0.18 * closeVis;
        // Crisp recessed shadow lip around top & left of window reveal
        float revealShadow = blank ? 0.0 : inside(f, vec2(lo.x, hi.y - 0.05), vec2(hi.x, hi.y), w);
        float band = 1.0 - smoothstep(0.0, 0.10 + fwidth(vM.y), abs(vM.y - shopH) - 0.16);
        band = max(band, 1.0 - smoothstep(0.0, 0.08 + fwidth(vM.y), abs(vM.y - (H - 0.34)) - 0.28));
        wall = mix(wall, vec3(0.80, 0.76, 0.68), band * 0.62);
        wall *= 1.0 - 0.36 * (1.0 - smoothstep(0.0, 0.25 + fwidth(vM.y), abs(vM.y - (H - 0.92))));
        // Ground-floor shopfront fascia board & dark timber trim (tasteful muted architectural colours — no neon/magenta)
        if (ground && !office) {
          float board = inside(f, vec2(0.05, 0.74), vec2(0.95, 0.93), w);
          float sp = h21(vec2(seed, 4.1));
          vec3 paint = sp < 0.25 ? vec3(0.14, 0.24, 0.20)
            : sp < 0.50 ? vec3(0.15, 0.20, 0.28)
            : sp < 0.75 ? vec3(0.32, 0.14, 0.12)
            : vec3(0.24, 0.22, 0.19);
          float hasShop = step(0.32, h21(vec2(seed, 9.0)));
          wall = mix(wall * 0.76, paint, board * hasShop);
        }
        // Frame: warm white, dark slate green, or dark charcoal bronze
        vec3 frame = office ? vec3(0.15, 0.17, 0.20) : mix(vec3(0.84, 0.81, 0.75), vec3(0.15, 0.19, 0.18), step(0.58, h21(vec2(seed, 5.0))));
        // Real window interior: dark charcoal-navy depth + occasional pale curtains/blinds (ZERO teal!)
        float curtain = step(0.68, k2) * smoothstep(0.45, 0.56, f.y) * (ground ? 0.0 : 1.0);
        float sideDrape = step(0.76, k1) * (1.0 - smoothstep(0.28, 0.36, abs(f.x - 0.5))) * (ground ? 0.0 : 0.65);
        vec3 deep = mix(vec3(0.045, 0.055, 0.068), vec3(0.38, 0.35, 0.31), max(curtain, sideDrape));
        deep *= mix(0.38, 1.0, smoothstep(0.0, 0.20, hi.y - f.y)) * (1.0 - revealShadow * 0.35);
        vec3 col = mix(wall, frame, hole);
        col = mix(col, deep, pane);
        float share = office ? 0.60 : ground ? 0.44 : hx * 2.0 * 0.50;
        vec3 mean = mix(wall, vec3(0.10, 0.11, 0.13), blank ? 0.0 : share);
        diffuseColor.rgb = mix(col, mean, far);
        // a plant floor now and then, and rain dirt from the top
        if (office) diffuseColor.rgb *= 1.0 - 0.35 * step(0.9, fract((vM.y + seed * 40.0) / (vH.z * 11.0)));
        diffuseColor.rgb *= 1.0 - 0.16 * smoothstep(0.45, 0.85, vn(vM * vec2(0.9, 0.08) + seed * 5.0));
        gGlass = mix(pane, blank ? 0.0 : share * 0.8, far);
        gLit = (step(ground ? 0.64 : 0.91, k1) * pane) * (1.0 - far) + far * 0.015;
        gTurn = (vec3(k1, k2, h21(id + 3.3 + seed)) - 0.5) * 0.09 * (1.0 - far);
        if (gGlass > 0.05) gTurn += paneShake(vFWPos, k1) * (1.0 - far); // the pane trembles in its frame
      }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix(roughnessFactor, 0.06, gGlass);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n  metalnessFactor = mix(0.0, 0.14, gGlass);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n  normal = normalize(normal + (viewMatrix * vec4(gTurn, 0.0)).xyz * gGlass);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += vec3(1.0, 0.72, 0.36) * gLit * 0.55;')
      .replace('#include <dithering_fragment>', /* glsl */`
  // Crisp dark daylight window glass with realistic sky reflection (never chalky white or teal!)
  if (gGlass > 0.02) {
    vec3 fv = normalize(cameraPosition - vFWPos);
    vec3 fn = normalize(vFWNorm + gTurn * 0.65);
    float ffres = 0.04 + 0.96 * pow(1.0 - max(dot(fn, fv), 0.0), 4.5);
    vec3 fr = reflect(-fv, fn);
    vec3 fSky = mix(vec3(0.28, 0.44, 0.64), vec3(0.12, 0.30, 0.60), smoothstep(0.0, 0.52, max(0.0, fr.y)));
    float fCld = smoothstep(0.54, 0.84, fbm(fr.xz / (abs(fr.y) + 0.25) * 1.05 + vec2(3.0, 1.0)));
    fSky = mix(fSky, vec3(0.84, 0.87, 0.90), fCld * 0.42 * smoothstep(-0.05, 0.35, fr.y));
    gl_FragColor.rgb = mix(gl_FragColor.rgb, fSky, clamp(0.08 + ffres * 0.46, 0.0, 0.52) * gGlass);
  }
  ${haze > 0 ? `{
    // Single-pass clear-day atmospheric perspective: crisp solid contrast near/mid, paler & bluer ONLY far away
    float dH = length(cameraPosition - vFWPos);
    float hAmt = clamp((1.0 - exp(-max(0.0, dH - 130.0) * ${haze.toFixed(5)})) * mix(1.0, 0.7, clamp(vFWPos.y / 140.0, 0.0, 1.0)), 0.0, 0.68);
    vec3 skyHaze = mix(${AIR} * 0.92, ${AIR} * vec3(0.66, 0.76, 0.92), clamp(vFWPos.y / 140.0, 0.0, 1.0));
    gl_FragColor.rgb = mix(gl_FragColor.rgb, skyHaze, hAmt);
  }` : ''}
#include <dithering_fragment>`);
  };
  m.customProgramCacheKey = () => `${key}-${haze}`;
  return m;
}

export function createRoofMaterial(key = 'world-roof', haze = 0) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, fog: haze <= 0 });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aHouse; flat varying vec4 vH; varying vec2 vM; varying vec3 vRWPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vH = aHouse; vM = uv;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n  vRWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nflat varying vec4 vH; varying vec2 vM; varying vec3 vRWPos; ${HASH}`)
      .replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
      {
        float t = vH.y;
        vec2 q = vM / vec2(0.34, 0.30);
        q.x += 0.5 * mod(floor(q.y), 2.0);
        vec2 f = fract(q), w = fwidth(vM / vec2(0.34, 0.30));
        float keep = t * (1.0 - clamp(max(w.x, w.y) * 1.6 - 0.2, 0.0, 1.0));
        diffuseColor.rgb *= 0.82 + 0.36 * fbm(vM * 0.5 + vH.x * 17.0) + keep * (h21(floor(q)) - 0.5) * 0.34;
        diffuseColor.rgb *= 1.0 - keep * 0.45 * (1.0 - smoothstep(0.0, 0.18, f.y));
      }`)
      .replace('#include <dithering_fragment>', haze > 0 ? /* glsl */`
  {
    float dH = length(cameraPosition - vRWPos);
    float hAmt = clamp((1.0 - exp(-max(0.0, dH - 130.0) * ${haze.toFixed(5)})) * mix(1.0, 0.7, clamp(vRWPos.y / 140.0, 0.0, 1.0)), 0.0, 0.68);
    vec3 skyHaze = mix(${AIR} * 0.92, ${AIR} * vec3(0.66, 0.76, 0.92), clamp(vRWPos.y / 140.0, 0.0, 1.0));
    gl_FragColor.rgb = mix(gl_FragColor.rgb, skyHaze, hAmt);
  }
#include <dithering_fragment>` : '#include <dithering_fragment>');
  };
  m.customProgramCacheKey = () => `${key}-${haze}`;
  return m;
}

// 6+ distinct European coastal city architectural palettes (matching menu-pc-start.jpg in bright daylight!)
const ARCHETYPES = [
  // 0: Warm red-terracotta brick townhouse, pitched clay roof, white sash windows
  { walls: ['#b86446', '#a8553d', '#c27150'], roofs: ['#7c4534', '#8a4c39'], bay: [2.1, 2.6], fl: [3.05, 3.25], flatChance: 0.08, office: false },
  // 1: Cream/ochre rendered corner mansion, dark slate pitched roof, dormers
  { walls: ['#dcd0b8', '#d4c19a', '#e3dac8'], roofs: ['#434950', '#4f545b'], bay: [2.3, 2.9], fl: [3.15, 3.35], flatChance: 0.18, office: false },
  // 2: Warm sandstone / biscuit rowhouse, terracotta tiles
  { walls: ['#cfa678', '#c89764', '#d8b78c'], roofs: ['#754437', '#63443a'], bay: [2.0, 2.5], fl: [3.0, 3.2], flatChance: 0.12, office: false },
  // 3: Cool pale stone / slate-grey apartment block, slate or flat parapet roof
  { walls: ['#beb9ae', '#aeb5b8', '#c9c4ba'], roofs: ['#4a4e54', '#56595f'], bay: [2.4, 3.0], fl: [3.1, 3.3], flatChance: 0.55, office: false },
  // 4: Deep burnt-sienna / weathered brick warehouse loft, flat parapet or low gable
  { walls: ['#965743', '#8c5d4c', '#a36850'], roofs: ['#524f4e', '#694338'], bay: [2.5, 3.2], fl: [3.2, 3.45], flatChance: 0.65, office: false },
  // 5: Contemporary stone-and-glass commercial / civic office block (flat roof + rooftop penthouse)
  { walls: ['#cdd4da', '#d8d4cb', '#b8c4ce', '#c4c7ca'], roofs: ['#6c7178', '#7c8188'], bay: [1.55, 2.0], fl: [3.4, 3.7], flatChance: 1.0, office: true },
];
const POT = new THREE.Color('#6b5247');
const FLAT_ROOF = ['#747472', '#82807a', '#64676b'].map((c) => new THREE.Color(c));

/** Emit one detailed menu-city townhouse or office block into `walls` and `roofs` Quads. */
export function addTownHouse(walls, roofs, r, x0, z0, x1, z1, h, {
  archetype = null,
  office = null,
  along = null,
  color = null,
  aerials = null,
  acUnits = null,
} = {}) {
  const w = x1 - x0, d = z1 - z0;
  if (w < 4 || d < 4) return;
  const archIdx = archetype !== null ? archetype % ARCHETYPES.length : (office ? 5 : (r() * 5) | 0);
  const arch = ARCHETYPES[archIdx];
  const isOffice = office !== null ? office : arch.office;
  const dir = along ?? (w >= d ? 'x' : 'z');
  const seed = r();
  const bay = arch.bay[0] + r() * (arch.bay[1] - arch.bay[0]);
  const fl = arch.fl[0] + r() * (arch.fl[1] - arch.fl[0]);
  const wh = [seed, bay, fl, isOffice ? -h : h];
  const baseHex = arch.walls[(r() * arch.walls.length) | 0];
  const tint = (color ? new THREE.Color(color) : new THREE.Color(baseHex)).multiplyScalar(0.80 + r() * 0.14);

  const fronts = (walls.fronts ??= new Fronts());
  const style = fronts.style((x0 + x1) / 2, (z0 + z1) / 2, h, { office: isOffice, color, arch: archIdx });
  const side = (a, b) => {
    if (fronts.detailed(a, b)) return fronts.face(a, b, h, style);
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const n = Math.max(1, Math.round(len / bay)) * bay;
    walls.quad([a[0], 0, a[1]], [b[0], 0, b[1]], [b[0], h, b[1]], [a[0], h, a[1]], [[0, 0], [n, 0], [n, h], [0, h]], tint, wh);
  };
  side([x0, z1], [x1, z1]);
  side([x1, z1], [x1, z0]);
  side([x1, z0], [x0, z0]);
  side([x0, z0], [x0, z1]);
  if (!isOffice) tint.copy(style.wall); // gables and dormers match the walls

  // Optional rooftop aerial & wall-mounted A/C unit positions for props.js
  if (aerials && !isOffice && r() < 0.45) {
    aerials.push([(x0 + x1) / 2 + (r() - 0.5) * w * 0.4, h + (r() < arch.flatChance ? 0.5 : Math.min(w, d) * 0.34), (z0 + z1) / 2 + (r() - 0.5) * d * 0.3, r() * 6.28]);
  }
  if (acUnits && h >= 6 && r() < 0.55) {
    acUnits.push([x0 + 1.5 + r() * Math.max(1, w - 3), 3.6 + ((r() * 2) | 0) * fl, z1 + 0.18, 0]);
  }

  const lid = (ax, az, bx, bz, y, c) => roofs.quad([ax, y, bz], [bx, y, bz], [bx, y, az], [ax, y, az], [[0, 0], [bx - ax, 0], [bx - ax, bz - az], [0, bz - az]], c, [seed, 0, 0, 0]);
  const crate = (ax, az, bx, bz, y0, y1, c) => {
    const v = [seed, 0, 0, 0], uv = [[0, 0], [2, 0], [2, 2], [0, 2]];
    roofs.quad([ax, y0, bz], [bx, y0, bz], [bx, y1, bz], [ax, y1, bz], uv, c, v);
    roofs.quad([bx, y0, bz], [bx, y0, az], [bx, y1, az], [bx, y1, bz], uv, c, v);
    roofs.quad([bx, y0, az], [ax, y0, az], [ax, y1, az], [bx, y1, az], uv, c, v);
    roofs.quad([ax, y0, az], [ax, y0, bz], [ax, y1, bz], [ax, y1, az], uv, c, v);
    lid(ax, az, bx, bz, y1, c);
  };

  if (isOffice || r() < arch.flatChance) {
    const c = FLAT_ROOF[(r() * FLAT_ROOF.length) | 0], e = 0.28, p = 0.78;
    lid(x0 + e, z0 + e, x1 - e, z1 - e, h - 0.02, c);
    for (const [ax, az, bx, bz] of [[x0, z0, x1, z0 + e], [x0, z1 - e, x1, z1], [x0, z0 + e, x0 + e, z1 - e], [x1 - e, z0 + e, x1, z1 - e]]) {
      crate(ax, az, bx, bz, h, h + p, tint);
    }
    const n = isOffice ? 2 + ((r() * 2) | 0) : 1 + ((r() * 2) | 0);
    for (let i = 0; i < n; i++) {
      const pw = Math.min(w - 3.2, (isOffice ? 3.2 : 1.6) + r() * (isOffice ? 4.2 : 2.0));
      const pd = Math.min(d - 3.2, (isOffice ? 2.8 : 1.4) + r() * (isOffice ? 3.4 : 1.8));
      if (pw < 1.2 || pd < 1.2) continue;
      const cx = x0 + 1.5 + pw / 2 + r() * Math.max(0.1, w - pw - 3);
      const cz = z0 + 1.5 + pd / 2 + r() * Math.max(0.1, d - pd - 3);
      crate(cx - pw / 2, cz - pd / 2, cx + pw / 2, cz + pd / 2, h, h + (isOffice ? 1.5 + r() * 2.6 : 1.0 + r() * 1.4), FLAT_ROOF[(r() * 3) | 0]);
    }
    return;
  }

  // Pitched clay or slate roof with gables, chimneys & dormers
  const c = new THREE.Color(arch.roofs[(r() * arch.roofs.length) | 0]);
  const v = [seed, 1, 0, 0], o = 0.42;
  const rise = Math.min(4.8, (dir === 'x' ? d : w) * (0.30 + r() * 0.12));
  const e = h - 0.10;
  if (dir === 'x') {
    const m = (z0 + z1) / 2, L = w, S = Math.hypot(rise, d / 2 + o);
    roofs.quad([x0, e, z1 + o], [x1, e, z1 + o], [x1, h + rise, m], [x0, h + rise, m], [[0, 0], [L, 0], [L, S], [0, S]], c, v);
    roofs.quad([x1, e, z0 - o], [x0, e, z0 - o], [x0, h + rise, m], [x1, h + rise, m], [[0, 0], [L, 0], [L, S], [0, S]], c, v);
    for (const [x, sgn] of [[x1, 1], [x0, -1]]) {
      const a = sgn > 0 ? [x, h, z1] : [x, h, z0], b = sgn > 0 ? [x, h, z0] : [x, h, z1], t = [x, h + rise, m];
      roofs.quad(a, b, t, t, [[0, 0], [1, 0], [1, 1], [0, 1]], tint, [seed, 0, 0, 0]);
    }
    for (let i = 0, n = 1 + ((r() * 2) | 0); i < n; i++) {
      const cx = x0 + 1.2 + r() * Math.max(0.5, L - 2.4);
      crate(cx - 0.5, m - 0.38, cx + 0.5, m + 0.38, h + rise - 0.85, h + rise + 1.25, POT);
    }
    if (L > 8 && r() < 0.62) {
      for (let x = x0 + 2.2; x < x1 - 1.8; x += 3.5) {
        for (const sgn of [1, -1]) {
          const zz = m + sgn * d * 0.30;
          crate(x - 0.62, Math.min(zz, zz - sgn * 1.65), x + 0.62, Math.max(zz, zz - sgn * 1.65), h, h + rise * 0.42 + 1.15, tint);
          const fz = Math.max(zz, zz - sgn * 1.65) * (sgn > 0 ? 1 : 0) + Math.min(zz, zz - sgn * 1.65) * (sgn > 0 ? 0 : 1) + sgn * 0.02;
          fronts.pane({ a: [x - sgn * 0.45, fz], tx: sgn, tz: 0, nx: 0, nz: sgn }, 0, 0.9, h + rise * 0.42 + 0.1, h + rise * 0.42 + 0.98, 0, 0, style.frame, r());
        }
      }
    }
  } else {
    const m = (x0 + x1) / 2, L = d, S = Math.hypot(rise, w / 2 + o);
    roofs.quad([x1 + o, e, z1], [x1 + o, e, z0], [m, h + rise, z0], [m, h + rise, z1], [[0, 0], [L, 0], [L, S], [0, S]], c, v);
    roofs.quad([x0 - o, e, z0], [x0 - o, e, z1], [m, h + rise, z1], [m, h + rise, z0], [[0, 0], [L, 0], [L, S], [0, S]], c, v);
    for (const [z, sgn] of [[z1, 1], [z0, -1]]) {
      const a = sgn > 0 ? [x0, h, z] : [x1, h, z], b = sgn > 0 ? [x1, h, z] : [x0, h, z], t = [m, h + rise, z];
      roofs.quad(a, b, t, t, [[0, 0], [1, 0], [1, 1], [0, 1]], tint, [seed, 0, 0, 0]);
    }
    crate(m - 0.38, z0 + L * 0.32 - 0.48, m + 0.38, z0 + L * 0.32 + 0.48, h + rise - 0.85, h + rise + 1.25, POT);
    if (L > 8 && r() < 0.55) {
      for (let z = z0 + 2.2; z < z1 - 1.8; z += 3.6) {
        for (const sgn of [1, -1]) {
          const xx = m + sgn * w * 0.30;
          crate(Math.min(xx, xx - sgn * 1.65), z - 0.62, Math.max(xx, xx - sgn * 1.65), z + 0.62, h, h + rise * 0.42 + 1.15, tint);
          const fx = Math.max(xx, xx - sgn * 1.65) * (sgn > 0 ? 1 : 0) + Math.min(xx, xx - sgn * 1.65) * (sgn > 0 ? 0 : 1) + sgn * 0.02;
          fronts.pane({ a: [fx, z + sgn * 0.45], tx: 0, tz: -sgn, nx: sgn, nz: 0 }, 0, 0.9, h + rise * 0.42 + 0.1, h + rise * 0.42 + 0.98, 0, 0, style.frame, r());
        }
      }
    }
  }
}

/**
 * Emit a closed menu-city perimeter block (rowhouses around a sheltered inner courtyard) inside [bx0..bx1, bz0..bz1].
 * Returns { bldgBoxes, yardTrees, carSpots, shopSpots }.
 */
export function emitPerimeterBlock(walls, roofs, r, bx0, bz0, bx1, bz1, {
  minH = 8.8, maxH = 14.5, wingDepth = 11.2, officeChance = 0.08,
  bldgBoxes = [], yardTrees = [], aerials = [], acUnits = [], shopSpots = [],
} = {}) {
  const bw = bx1 - bx0, bd = bz1 - bz0;
  if (bw < 14 || bd < 14) return;
  const D = Math.min(wingDepth, bw * 0.34, bd * 0.34);
  const pickH = () => minH + r() * (maxH - minH + 1.5);

  // North & South street rows split into varied narrow townhouses (8..15 m wide each)
  for (const [az, bz, frontZ] of [[bz1 - D, bz1, bz1], [bz0, bz0 + D, null]]) {
    for (let x = bx0; bx1 - x > 5.5;) {
      let w = 8.5 + r() * 6.5;
      if (bx1 - x - w < 6.5) w = bx1 - x;
      const h = pickH();
      const arch = r() < officeChance ? 5 : ((r() * 5) | 0);
      addTownHouse(walls, roofs, r, x, az, x + w, bz, h, { archetype: arch, along: 'x', aerials, acUnits });
      bldgBoxes.push({ x0: x, z0: az, x1: x + w, z1: bz });
      x += w;
    }
  }
  // West & East closing wings
  if (bd > D * 2 + 6) {
    for (const [ax, bx] of [[bx0, bx0 + D], [bx1 - D, bx1]]) {
      for (let z = bz0 + D; bz1 - D - z > 5.5;) {
        let l = 9.0 + r() * 6.5;
        if (bz1 - D - z - l < 6.5) l = bz1 - D - z;
        const h = pickH();
        const arch = r() < officeChance ? 5 : ((r() * 5) | 0);
        addTownHouse(walls, roofs, r, ax, z, bx, z + l, h, { archetype: arch, along: 'z', aerials, acUnits });
        bldgBoxes.push({ x0: ax, z0: z, x1: bx, z1: z + l });
        z += l;
      }
    }
  }
  // Sheltered courtyard trees
  const cx = (bx0 + bx1) / 2, cz = (bz0 + bz1) / 2;
  const innerW = bw - D * 2 - 5, innerD = bd - D * 2 - 5;
  if (innerW > 4 && innerD > 4) {
    const n = Math.min(4, Math.max(1, Math.round((innerW * innerD) / 140)));
    for (let k = 0; k < n; k++) {
      yardTrees.push([cx + (r() - 0.5) * innerW, cz + (r() - 0.5) * innerD, 0.85 + r() * 0.38]);
    }
  }
}

/** Finalize Quads into a 2-draw-call Three.js Group (walls + roofs). */
export function finalizeTownQuads(walls, roofs, { key = 'town', haze = 0, castShadow = true } = {}) {
  const g = new THREE.Group();
  if (walls.i.length) {
    const wm = new THREE.Mesh(walls.geometry(), createFacadeMaterial(`${key}-w`, haze));
    wm.castShadow = castShadow;
    wm.receiveShadow = true;
    wm.matrixAutoUpdate = false;
    g.add(wm);
  }
  if (roofs.i.length) {
    const rm = new THREE.Mesh(roofs.geometry(), createRoofMaterial(`${key}-r`, haze));
    rm.castShadow = castShadow;
    rm.receiveShadow = true;
    rm.matrixAutoUpdate = false;
    g.add(rm);
  }
  for (const m of walls.fronts?.meshes() ?? []) { m.castShadow &&= castShadow; g.add(m); }
  return g;
}
