// Ground micro-details: bevelled kerbstone joints, recessed street gutters, cast-iron storm drains, manholes, and instanced foreground grass blades.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { box, bar, merge } from '../geo.js';

/**
 * Builds crisp urban street-level ground detail across any level:
 * - Raised kerbs with stone joints & concrete gutters along road borders
 * - Cast-iron storm drain grates in gutters + circular manhole covers in lanes
 * - Instanced grass blades/tufts near camera, lawn edges & tree bases (1 draw call, gentle wind sway)
 */
export function buildGroundDetails(M, r, {
  detail = 1,
  roads = [],       // [{ x0, x1, z0, z1, axis: 'x'|'z', y: 0.02, curbY: 0.16 }]
  lawns = [],       // [{ x0, x1, z0, z1, y: 0.0 }]
  treeBases = [],   // [{ x, z, r }]
  excludeBoxes = [], // buildings / roads / paved paths where grass blades must not sprout
} = {}) {
  const out = new THREE.Group();
  const parts = [];
  const add = (p) => parts.push(p);

  const gutterStone = 0x8f8c85;
  const kerbLight = 0xb9b4aa;
  const kerbDark = 0x9c9890;

  // 1. Gutters, kerbstone joints, storm drain grates & circular manhole covers along every street
  for (const rd of roads) {
    const y = rd.y ?? 0.02;
    const cy = rd.curbY ?? (y + 0.14);
    const axis = rd.axis ?? ((rd.x1 - rd.x0) >= (rd.z1 - rd.z0) ? 'x' : 'z');
    const len = axis === 'x' ? rd.x1 - rd.x0 : rd.z1 - rd.z0;
    if (len < 12) continue;

    if (axis === 'x') {
      const xa = Math.max(-160, rd.x0), xb = Math.min(160, rd.x1);
      const zm = (rd.z0 + rd.z1) / 2;
      // Stone gutter channels recessed flush along both edges of the road
      for (const [gz, side] of [[rd.z0, 1], [rd.z1, -1]]) {
        add(box(xa, y - 0.04, gz + (side > 0 ? 0 : -0.42), xb, y + 0.008, gz + (side > 0 ? 0.42 : 0), 'paving', { t: gutterStone, skip: [3] }));
        // Raised granite kerb with alternating slight stone tonal blocks every 4 m near the playable area
        const k0 = Math.max(-90, xa), k1 = Math.min(90, xb);
        for (let x = k0; x < k1; x += 4.0) {
          const x2 = Math.min(k1, x + 3.92);
          const kz0 = side > 0 ? gz - 0.24 : gz;
          const kz1 = side > 0 ? gz : gz + 0.24;
          add(box(x, y, kz0, x2, cy + 0.015, kz1, 'paving', { t: ((Math.round(x) & 4) ? kerbLight : kerbDark), skip: [3] }));
        }
        // Storm drain grates recessed in gutter every ~18 m
        for (let x = Math.max(-84, xa + 6); x < Math.min(84, xb - 6); x += 18) {
          const dz0 = side > 0 ? gz + 0.05 : gz - 0.40;
          const dz1 = dz0 + 0.35;
          add(box(x - 0.36, y + 0.004, dz0, x + 0.36, y + 0.022, dz1, 'dark', { t: 0x181a1c, skip: [3] }));
          // Slatted iron grate bars
          const bars = detail < 1 ? 3 : 5;
          for (let k = 0; k < bars; k++) {
            const bx = x - 0.28 + (k / (bars - 1)) * 0.56;
            add(box(bx - 0.024, y + 0.020, dz0 + 0.03, bx + 0.024, y + 0.030, dz1 - 0.03, 'steel', { t: 0x454a4f, skip: [3] }));
          }
        }
      }
      // Circular cast-iron manhole covers in road lane every ~24 m
      for (let x = Math.max(-72, xa + 10); x < Math.min(72, xb - 10); x += 24) {
        const mz = zm + ((((Math.abs(Math.round(x)) / 24) | 0) % 2) ? 1.6 : -1.6);
        add({ ...bar([x, y, mz], [x, y + 0.020, mz], 0.38, 'steel', { t: 0x3b4046 }), seg: 12 });
        add({ ...bar([x, y + 0.008, mz], [x, y + 0.026, mz], 0.31, 'dark', { t: 0x26292d }), seg: 12 });
      }
    } else {
      const za = Math.max(-160, rd.z0), zb = Math.min(180, rd.z1);
      const xm = (rd.x0 + rd.x1) / 2;
      for (const [gx, side] of [[rd.x0, 1], [rd.x1, -1]]) {
        add(box(gx + (side > 0 ? 0 : -0.42), y - 0.04, za, gx + (side > 0 ? 0.42 : 0), y + 0.008, zb, 'paving', { t: gutterStone, skip: [3] }));
        const k0 = Math.max(-90, za), k1 = Math.min(140, zb);
        for (let z = k0; z < k1; z += 4.0) {
          const z2 = Math.min(k1, z + 3.92);
          const kx0 = side > 0 ? gx - 0.24 : gx;
          const kx1 = side > 0 ? gx : gx + 0.24;
          add(box(kx0, y, z, kx1, cy + 0.015, z2, 'paving', { t: ((Math.round(z) & 4) ? kerbLight : kerbDark), skip: [3] }));
        }
        for (let z = Math.max(-80, za + 8); z < Math.min(130, zb - 8); z += 20) {
          const dx0 = side > 0 ? gx + 0.05 : gx - 0.40;
          const dx1 = dx0 + 0.35;
          add(box(dx0, y + 0.004, z - 0.36, dx1, y + 0.022, z + 0.36, 'dark', { t: 0x181a1c, skip: [3] }));
          const bars = detail < 1 ? 3 : 5;
          for (let k = 0; k < bars; k++) {
            const bz = z - 0.28 + (k / (bars - 1)) * 0.56;
            add(box(dx0 + 0.03, y + 0.020, bz - 0.024, dx1 - 0.03, y + 0.030, bz + 0.024, 'steel', { t: 0x454a4f, skip: [3] }));
          }
        }
      }
      for (let z = Math.max(-72, za + 12); z < Math.min(125, zb - 12); z += 26) {
        const mx = xm + ((((Math.abs(Math.round(z)) / 26) | 0) % 2) ? 1.5 : -1.5);
        add({ ...bar([mx, y, z], [mx, y + 0.020, z], 0.38, 'steel', { t: 0x3b4046 }), seg: 12 });
        add({ ...bar([mx, y + 0.008, z], [mx, y + 0.026, z], 0.31, 'dark', { t: 0x26292d }), seg: 12 });
      }
    }
  }

  if (parts.length) {
    const byMat = new Map();
    for (const p of parts) (byMat.get(p.m) ?? byMat.set(p.m, []).get(p.m)).push(p);
    for (const [name, arr] of byMat) {
      const geo = merge(arr, undefined, detail < 1);
      const mesh = new THREE.Mesh(geo, M[name]);
      mesh.castShadow = false;
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      out.add(mesh);
    }
  }

  // 2. Instanced foreground grass blades / tufts along mown lawn edges, verges & tree bases (1 draw call)
  if (M.grassTuftTex && (lawns.length || treeBases.length || roads.length)) {
    const blocked = (x, z) => {
      for (const b of excludeBoxes) {
        if (x >= b.x0 - 0.4 && x <= b.x1 + 0.4 && z >= b.z0 - 0.4 && z <= b.z1 + 0.4) return true;
      }
      return false;
    };
    const tufts = [];
    const maxTufts = detail < 1 ? 450 : 1650;
    const addTuft = (x, y, z, s = 1) => {
      if (tufts.length >= maxTufts || Math.hypot(x, z) > 135 || blocked(x, z)) return;
      tufts.push([x, y, z, s * r(1.35, 0.65), r(6.283)]);
    };

    // Border blades along mown edges of every lawn patch + scattered interior clumps
    for (const lw of lawns) {
      const ly = lw.y ?? 0;
      const x0 = Math.max(-95, lw.x0), x1 = Math.min(95, lw.x1);
      const z0 = Math.max(-75, lw.z0), z1 = Math.min(125, lw.z1);
      if (x1 <= x0 + 0.8 || z1 <= z0 + 0.8) continue;
      // Mown edges (slightly denser right along kerbs & paths)
      const step = detail < 1 ? 2.8 : 1.45;
      for (let x = x0 + 0.4; x < x1 - 0.4; x += step) {
        if (r() < 0.72) addTuft(x + r(0.4, -0.4), ly, z0 + r(0.7, 0.15), 0.95);
        if (r() < 0.72) addTuft(x + r(0.4, -0.4), ly, z1 - r(0.7, 0.15), 0.95);
      }
      for (let z = z0 + 0.4; z < z1 - 0.4; z += step) {
        if (r() < 0.72) addTuft(x0 + r(0.7, 0.15), ly, z + r(0.4, -0.4), 0.95);
        if (r() < 0.72) addTuft(x1 - r(0.7, 0.15), ly, z + r(0.4, -0.4), 0.95);
      }
      // Natural interior tufts
      const area = (x1 - x0) * (z1 - z0);
      const interior = Math.min(180, Math.round(area * (detail < 1 ? 0.012 : 0.045)));
      for (let i = 0; i < interior; i++) {
        addTuft(r(x1 - 0.5, x0 + 0.5), ly, r(z1 - 0.5, z0 + 0.5), 0.85);
      }
    }
    // weeds in the gutters and at the foot of kerbs
    for (const rd of roads) {
      const along = (rd.axis ?? (rd.x1 - rd.x0 >= rd.z1 - rd.z0 ? 'x' : 'z')) === 'x';
      const from = Math.max(-70, along ? rd.x0 : rd.z0), to = Math.min(90, along ? rd.x1 : rd.z1);
      for (let t = from; t < to; t += r(5.5, 0.8)) {
        const edge = r() < 0.5 ? (along ? rd.z0 : rd.x0) + r(0.14, 0.02) : (along ? rd.z1 : rd.x1) - r(0.14, 0.02);
        for (let k = 0, n = 1 + ((r() * 3) | 0); k < n; k++) {
          const x = along ? t + k * 0.13 : edge, z = along ? edge : t + k * 0.13;
          if (tufts.length < maxTufts && Math.hypot(x, z) < 100) tufts.push([x, rd.y ?? 0.02, z, r(0.42, 0.18), r(6.283)]);
        }
      }
    }
    // Small tufts around tree bases on grass
    for (const tb of treeBases) {
      if (Math.hypot(tb.x, tb.z) > 105) continue;
      const onLawn = lawns.some((lw) => tb.x > lw.x0 && tb.x < lw.x1 && tb.z > lw.z0 && tb.z < lw.z1);
      if (!onLawn) continue;
      const ly = lawns.find((lw) => tb.x > lw.x0 && tb.x < lw.x1 && tb.z > lw.z0 && tb.z < lw.z1)?.y ?? 0;
      for (let k = 0; k < (detail < 1 ? 2 : 5); k++) {
        const a = r(6.283), d = r(1.1, 0.35);
        addTuft(tb.x + Math.cos(a) * d, ly, tb.z + Math.sin(a) * d, 1.15);
      }
    }

    if (tufts.length) {
      // Crossed tuft geometry (3 angled planes = lush blades from every camera angle)
      const p1 = new THREE.PlaneGeometry(0.68, 0.34); p1.translate(0, 0.16, 0);
      const p2 = p1.clone(); p2.rotateY(Math.PI / 3);
      const p3 = p1.clone(); p3.rotateY((Math.PI * 2) / 3);
      const geo = mergeGeometries([p1.toNonIndexed(), p2.toNonIndexed(), p3.toNonIndexed()]);
      p1.dispose(); p2.dispose(); p3.dispose();

      const uTime = { value: 0 };
      const mat = new THREE.MeshStandardMaterial({
        map: M.grassTuftTex,
        alphaTest: 0.38,
        side: THREE.DoubleSide,
        roughness: 0.85,
        metalness: 0,
        envMapIntensity: 0.65,
      });
      mat.onBeforeCompile = (sh) => {
        sh.uniforms.uTime = uTime;
        sh.vertexShader = sh.vertexShader
          .replace('#include <common>', '#include <common>\nuniform float uTime;')
          .replace('#include <defaultnormal_vertex>', 'vec3 transformedNormal = normalize(normalMatrix * vec3(0.0, 1.0, 0.0));')
          .replace('#include <begin_vertex>', /* glsl */`#include <begin_vertex>
  float tip = clamp(position.y * 3.0, 0.0, 1.0);
  vec4 wT = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  float sw = sin(uTime * 2.1 + wT.x * 0.45 + wT.z * 0.35) * 0.055 * tip;
  transformed.x += sw;
  transformed.z += sw * 0.6;`);
      };
      mat.customProgramCacheKey = () => 'grass-tuft-v1';

      const mesh = new THREE.InstancedMesh(geo, mat, tufts.length);
      const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), pos = new THREE.Vector3(), sc = new THREE.Vector3(), col = new THREE.Color();
      for (let i = 0; i < tufts.length; i++) {
        const [x, y, z, s, ry] = tufts[i];
        mesh.setMatrixAt(i, m4.compose(pos.set(x, y, z), q.setFromAxisAngle(up, ry), sc.set(s, s * r(1.25, 0.78), s)));
        mesh.setColorAt(i, col.setHSL(r(0.26, 0.17), r(0.45, 0.25), r(0.82, 0.55)));
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.castShadow = false;
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      const t0 = performance.now();
      mesh.onBeforeRender = () => { uTime.value = (performance.now() - t0) * 0.001; };
      out.add(mesh);
    }
  }

  return out;
}
