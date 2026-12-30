// The charges as the film shows them, invented props: flat dark packs under straps, cables, and a small red light that blinks. Where the plan has
// them; each is gone from the moment it fires. The coloured toys of the game are hidden meanwhile. One draw call.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { seeded } from './geo.js';
import { atOnce } from './breath.js';

export function createFilmCharges(scene, H) {
  const U = { uTick: { value: 0 }, uTime: { value: 0 } };
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0 });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aGo; uniform float uTick; varying vec2 vLamp;').replace('#include <project_vertex>', '#include <project_vertex>\nvLamp = aGo.yz; if (uTick >= aGo.x) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uTime; varying vec2 vLamp;').replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularColor *= 0.22; material.specularColorBlended *= 0.22; material.specularF90 = 0.22;').replace('#include <emissivemap_fragment>', 'float on = smoothstep(0.0, 0.05, fract(uTime * 1.7 + vLamp.y)) * (1.0 - smoothstep(0.32, 0.5, fract(uTime * 1.7 + vLamp.y))); totalEmissiveRadiance += vLamp.x * vec3(1.0, 0.05, 0.02) * (0.25 + 9.0 * on);');
  };
  // a speck of it while the page loads: its shader is made then, not before the plunger
  const speck = new THREE.BoxGeometry(0.01, 0.01, 0.01); speck.deleteAttribute('uv'); for (const k of ['color', 'aGo']) speck.setAttribute(k, new THREE.BufferAttribute(new Float32Array(72), 3));
  let mesh = new THREE.Mesh(speck, mat), of = null;
  mesh.visible = false; mesh.receiveShadow = true; scene.add(mesh);
  function* build(run, seen) {
    of = run; mesh?.geometry.dispose(); mesh?.removeFromParent(); mesh = null;
    const blasts = run.events.filter((e) => e.type === 'blast'), out = [], r = seeded(77);
    if (!blasts.length) return;
    const put = (g, hex, go, lamp = 0, phase = 0) => {
      const c = new THREE.Color(hex), n = g.attributes.position.count, col = new Float32Array(n * 3), a = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { c.toArray(col, i * 3); a.set([go, lamp, phase], i * 3); }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('aGo', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); out.push(g.index ? g.toNonIndexed() : g);
    };
    const tube = (pts, rad, hex, go) => { const way = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))); way.arcLengthDivisions = 24; put(new THREE.TubeGeometry(way, pts.length * 5, rad, 5), hex, go); };
    const feet = new Map();
    for (const e of blasts) {
      yield;
      const b = H.bodies[H.members.get(e.member)?.body ?? e.body]; if (!b) continue;
      const go = seen.get(e) ?? e.tick, y = H.levels[e.storey] + 1.32, hx = b.size[0] / 2, hz = b.size[2] / 2, [x, , z] = b.pos, big = Math.max(hx, hz) > 1.2;
      for (const [k, [dx, dz]] of [[1, 0], [0, 1], [-1, 0], [0, -1]].entries()) {
        const half = dx ? hz : hx, wide = Math.min(0.4, half * 1.1), yaw = Math.atan2(dx, dz), P = (g) => g.rotateY(yaw).translate(x + dx * (hx + 0), 0, z + dz * (hz + 0)), near = 0;
        const spots = big ? [-half * 0.5, half * 0.5] : [0];
        for (const s of spots) {
          for (const [j, up] of [-0.17, 0.17].entries()) { put(P(new RoundedBoxGeometry(wide, 0.3, 0.09, 3, 0.03).translate(s, y + up, 0.055)), j ? '#101213' : '#141615', go); put(P(new THREE.BoxGeometry(wide * 0.5, 0.022, 0.01).translate(s - wide * 0.12, y + up + 0.07, 0.098)), '#4a473e', go); }
          for (const v of [-0.3, 0.3]) put(P(new THREE.BoxGeometry(0.035, 0.74, 0.1).translate(s + v * wide, y, 0.052)), '#0c0c0c', go);
          // cables from pack to pack, and a loose loop
          const L = (u, v, w) => { const q = new THREE.Vector3(s + u, y + v, w).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw); return [q.x + x + dx * hx, q.y, q.z + z + dz * hz]; };
          tube([L(-0.12, 0.3, 0.13), L(-0.05, 0.46 + near, 0.2), L(0.08, 0.42, 0.19), L(0.13, 0.28, 0.14)], 0.007, '#3c0d05', go);
          tube([L(0.1, -0.1, 0.14), L(0.2, -0.26, 0.2), L(0.06, -0.42, 0.2), L(-0.12, -0.36, 0.17), L(-0.1, -0.2, 0.14)], 0.007, '#151515', go);
          tube([L(-0.14, -0.2, 0.14), L(-0.2, -0.5, 0.19), L(-0.13, -0.95, 0.12), L(-0.1, -1.28, 0.16)], 0.008, '#161616', go);
        }
        for (const v of [-0.36, 0.36]) put(P(new THREE.BoxGeometry(half * 2 + 0.03, 0.045, 0.03).translate(0, y + v, 0.012)), '#0e0e0e', go);
        // the box with the small light, on two sides
        if (k !== 1) { const s = spots.at(-1); put(P(new THREE.BoxGeometry(0.15, 0.1, 0.05).translate(s, y + 0.19, 0.115)), '#151718', go); put(P(new THREE.SphereGeometry(0.014, 10, 8).translate(s + 0.045, y + 0.205, 0.142)), '#701008', go, 1, (e.storey * 0.37 + k * 0.11) % 1); }
      }
      if (!big) { const f = feet.get(e.storey) ?? feet.set(e.storey, []).get(e.storey); f.push([x, z, hx, hz, go]); }
    }
    // from foot to foot over the floor
    for (const [s, f] of feet) for (let i = 1; i < f.length; i++) { const a = f[i - 1], b = f.slice(i).reduce((p, q) => (Math.hypot(q[0] - a[0], q[1] - a[1]) < Math.hypot(p[0] - a[0], p[1] - a[1]) ? q : p)), y = H.levels[s] + 0.05, w = () => r(0.5, -0.5); if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 14) tube([[a[0] - 0.1, y, a[1]], [a[0] * 0.7 + b[0] * 0.3 + w(), y, a[1] * 0.7 + b[1] * 0.3 + w()], [a[0] * 0.3 + b[0] * 0.7 + w(), y, a[1] * 0.3 + b[1] * 0.7 + w()], [b[0], y, b[1]]], 0.014, '#121212', Math.min(a[4], b[4])); }
    if (!out.length) return; // only a meteor
    mesh = new THREE.Mesh(mergeGeometries(out), mat); for (const g of out) g.dispose();
    mesh.frustumCulled = false; mesh.visible = false; mesh.receiveShadow = true; scene.add(mesh);
  }
  return {
    ready(run, seen) { if (run !== of) atOnce(build(run, seen)); },
    *prepare(run, seen) { if (run !== of) yield* build(run, seen); },
    show(on, tick, t) { if (mesh) mesh.visible = on; U.uTick.value = tick; U.uTime.value = t; },
  };
}
