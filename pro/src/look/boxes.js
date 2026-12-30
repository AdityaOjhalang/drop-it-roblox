// Small boxes that ride on a house for the eye only (faces.js, antics.js): each on a piece of the wreck, so that it breaks off, flies and lands with it, or
// free in the world. One mesh a storey, moved by numbers.
import * as THREE from 'three';
import { MOVE } from './wreck/concrete/shader.js';

const { abs, floor } = Math;
export function createBoxes({ floors, wreck, uniforms }) {
  const byFloor = new Map(), tint = new THREE.Color(), onWreck = { value: 0 }, cube = new THREE.BoxGeometry(1, 1, 1);
  const material = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.55, vertexColors: true });
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms, wreck.own, { fWreck: onWreck });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
${MOVE}
attribute vec4 fAt, fSize; attribute vec2 fOf; uniform float fWreck; varying float vGlow; // middle, front, back | width, height, turn, free in the world: how deep | its body, its light
void fMove(inout vec3 pos, inout vec3 nor) {
  float c = cos(fSize.z), s = sin(fSize.z); mat2 turn = mat2(c, s, -s, c); vGlow = fOf.y;
  pos = vec3(fAt.xy + turn * (pos.xy * fSize.xy), pos.z > 0.0 ? fAt.z : fAt.w); nor.xy = turn * nor.xy;
  if (fSize.w > 0.5) { cState = vec2(0.0); return; }
  if (fWreck > 0.5 && cTick >= cT(int(aBody + 0.5), 5).x) { cMove(pos, nor); return; }
  int row = int(fOf.x + 0.5); vec4 q = texelFetch(bodyTex, ivec2(1, row), 0), rest = texelFetch(bodyTex, ivec2(2, row), 0);
  cState = vec2(texelFetch(bodyTex, ivec2(3, row), 0).y, 0.0);
  pos = texelFetch(bodyTex, ivec2(0, row), 0).xyz + cTurn(q, pos - rest.xyz) * rest.w; nor = cTurn(q, nor);
}`).replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n  vec3 fPos = position; fMove(fPos, objectNormal);').replace('#include <begin_vertex>', 'vec3 transformed = fPos;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 cState; varying float vGlow;')
      .replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.34, 0.325, 0.30) * (0.52 + 1.05 * dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))), min(0.78, cState.x * 0.2)); // the dust of the fall')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += vColor.rgb * vGlow;');
  };
  material.customProgramCacheKey = () => 'faces';
  return {
    /** f: its storey, piece: of the wreck, body: in the table of poses, back: how deep it begins */
    slot(f, piece, body, color, glow = 0, back = 5.2) {
      const g = byFloor.get(f) ?? byFloor.set(f, { list: [] }).get(f), o = { g, i: g.list.length, body, back };
      tint.set(color); g.list.push([piece, body, tint.r, tint.g, tint.b, glow]);
      return o;
    },
    /** after the last slot */
    build() {
      for (const [f, g] of byFloor) {
        const geo = new THREE.InstancedBufferGeometry(), n = g.list.length, put = (name, w, from) => { const a = new THREE.InstancedBufferAttribute(Float32Array.from({ length: n * w }, (_, i) => (from === null ? 0 : g.list[floor(i / w)][from + i % w])), w); geo.setAttribute(name, a); return a; };
        geo.setIndex(cube.index); for (const k of ['position', 'normal', 'uv']) geo.setAttribute(k, cube.attributes[k]);
        put('aBody', 1, 0); const of = put('fOf', 2, 0); put('color', 3, 2); for (let i = 0; i < n; i++) of.setXY(i, g.list[i][1], g.list[i][5]);
        geo.instanceCount = n;
        g.at = put('fAt', 4, null); g.size = put('fSize', 4, null); g.f = f; g.dirty = false;
        g.mesh = new THREE.Mesh(geo, material); g.mesh.frustumCulled = false; g.mesh.receiveShadow = true; floors[f].add(g.mesh);
      }
    },
    set({ g, i, back }, x, y, front, w, h, turn = 0, free = 0) {
      const a = g.at.array, b = g.size.array, k = i * 4, no = !(w > 0 && h > 0), W = no ? 0 : w, T = no ? 0 : h;
      if (no) x = y = front = turn = 0; // all of it in one point: a side of it would still be a line
      const deep = no ? 0 : free ? front - free : back;
      if (abs(a[k] - x) + abs(a[k + 1] - y) + abs(a[k + 2] - front) + abs(b[k] - W) + abs(b[k + 1] - T) + abs(b[k + 2] - turn) + abs(b[k + 3] - free) < 0.002) return;
      a[k] = x; a[k + 1] = y; a[k + 2] = front; a[k + 3] = deep; b[k] = W; b[k + 1] = T; b[k + 2] = turn; b[k + 3] = free; g.dirty = true;
    },
    /** hidden(storey) */
    show(hidden) { onWreck.value = wreck.on ? 1 : 0; for (const g of byFloor.values()) g.mesh.visible = !hidden(g.f); },
    send() { for (const g of byFloor.values()) if (g.dirty) { g.at.needsUpdate = g.size.needsUpdate = true; g.dirty = false; } },
    dispose() { cube.dispose(); material.dispose(); for (const g of byFloor.values()) g.mesh.geometry.dispose(); },
  };
}
