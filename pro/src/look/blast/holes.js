// What a charge leaves on the front: where a window was it is dark, with soot torn upwards and sideways round it. The sheets hang on the bodies of the
// house (their pose comes from bodies.js) and appear when the smoke hides them.
import * as THREE from 'three';

export function createHoles({ scene, patch }) {
  const now = { value: -1 }, mat = new THREE.MeshStandardMaterial({ color: '#0d0c0b', roughness: 1, metalness: 0, envMapIntensity: 0.1, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, side: THREE.DoubleSide });
  mat.onBeforeCompile = (s) => {
    s.uniforms.uNow = now;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aHole; attribute vec4 aAt; varying vec4 vHole, vAtH;').replace('#include <fog_vertex>', '#include <fog_vertex>\nvHole = aHole; vAtH = aAt;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform float uNow; varying vec4 vHole, vAtH;
      float sh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); } float sn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(sh(i), sh(i + vec2(1, 0)), f.x), mix(sh(i + vec2(0, 1)), sh(i + vec2(1, 1)), f.x), f.y); }`)
      .replace('#include <map_fragment>', `
      // vAtH: metres from the middle, half width and half height of the hole
      vec2 d = max(vec2(0.0), abs(vAtH.xy) - vAtH.zw); float up = vAtH.y > 0.0 ? 0.62 : 1.5, r = length(vec2(d.x, d.y * up));
      float n = sn(vAtH.xy * vec2(1.7, 0.7) + vHole.y * 90.0) * 0.6 + sn(vAtH.xy * vec2(5.1, 2.0) + vHole.y * 50.0) * 0.4;
      float inner = 1.0 - smoothstep(0.0, 0.12, r), soot = 1.0 - smoothstep(0.1, 1.9, r + (n - 0.45) * 1.9);
      diffuseColor.a = max(inner * 0.62, soot * (0.45 + 0.4 * n)) * smoothstep(0.03, 0.2, uNow - vHole.x) * vHole.z;`);
  };
  patch?.(mat);
  let mesh = null;
  return {
    load(list) {
      mesh?.removeFromParent(); mesh?.geometry.dispose(); mesh = null;
      if (!list.length || !patch) return;
      const pos = [], nor = [], hole = [], at = [], body = [], idx = [];
      for (const h of list) {
        const W = h.w / 2 + 2, up = h.h / 2 + 3, down = h.h / 2 + 1.2, k = pos.length / 3;
        for (const [u, v] of [[-W, -down], [W, -down], [W, up], [-W, up]]) { pos.push(h.x - h.nz * -u + h.nx * 0.14, h.y + v, h.z - h.nx * u + h.nz * 0.14); nor.push(h.nx, 0, h.nz); hole.push(h.t, h.seed, Math.min(1, 0.4 + 0.6 * h.k), 0); at.push(u, v, h.w / 2, h.h / 2); body.push(h.b); }
        idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
      }
      const g = new THREE.BufferGeometry();
      for (const [n, a, s] of [['position', pos, 3], ['normal', nor, 3], ['aHole', hole, 4], ['aAt', at, 4], ['aBody', body, 1]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, s));
      g.setIndex(idx);
      mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.renderOrder = 2; scene.add(mesh);
    },
    show(t) { now.value = t; },
  };
}
