// The rigid pieces of a run. The whole house stays merged in a few meshes: each vertex knows its body, and the vertex
// shader moves it by that body's pose, read from a small texture. Broken faces are added as the run reports them.
// Texture, one row per body: position + glass visible | rotation | rest position + visible | outer skin visible.
// The second half of the rows holds the same poses for the broken faces and smashed lumps.
import * as THREE from 'three';
import { seeded, merge, box, raw } from './geo.js';

const PARS = /* glsl */`
attribute float aBody; uniform sampler2D bodyTex;
vec3 qrot(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }`;

export function createBodies(building) {
  const list = building.bodies, N = list.length;
  const data = new Float32Array(N * 2 * 16);
  const tex = new THREE.DataTexture(data, 4, N * 2, THREE.RGBAFormat, THREE.FloatType);
  const uniforms = { bodyTex: { value: tex } };
  let run = null, H = null, M = null, fx = null, floors = null, scene = null;
  let applied = 0, evented = 0, moving = false, brokenDirty = false;
  const changed = new Map(); // body -> {parts, faces}
  const loose = new Uint8Array(N), burst = new Uint8Array(N);
  const meshes = [];

  const row = (i, pos, quat, glass, visible, rest) => {
    for (const [r, v] of [[i, visible], [i + N, 1]]) {
      const o = r * 16;
      data.set([1, 0, 0, 0], o + 12);
      data.set([pos[0], pos[1], pos[2], glass], o);
      data.set(quat, o + 4);
      data.set([rest[0], rest[1], rest[2], v], o + 8);
    }
  };
  function reset() {
    list.forEach((b, i) => row(i, b.pos, [0, 0, 0, 1], 1, 1, b.pos));
    tex.needsUpdate = true;
    applied = 0; evented = 0; moving = false;
    changed.clear();
    loose.fill(0);
    burst.fill(0);
    brokenDirty = true;
  }

  function patch(material) {
    const prev = material.onBeforeCompile, key = material.customProgramCacheKey;
    material.onBeforeCompile = (s, r) => {
      prev?.call(material, s, r);
      s.uniforms.bodyTex = uniforms.bodyTex;
      s.vertexShader = s.vertexShader
        .replace('#include <common>', `#include <common>\n${PARS}`)
        .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n  if (aBody >= 0.0) objectNormal = qrot(texelFetch(bodyTex, ivec2(1, int(aBody + 0.01)), 0), objectNormal);')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
  if (aBody >= 0.0) {
    int row = int(aBody + 0.01);
    float kind = aBody - float(row);
    vec4 at = texelFetch(bodyTex, ivec2(0, row), 0), q = texelFetch(bodyTex, ivec2(1, row), 0), rest = texelFetch(bodyTex, ivec2(2, row), 0);
    transformed = at.xyz + qrot(q, transformed - rest.xyz) * rest.w * (kind > 0.4 ? texelFetch(bodyTex, ivec2(3, row), 0).x : kind > 0.1 ? at.w : 1.0);
  }`);
    };
    material.customProgramCacheKey = () => `body-${key.call(material)}`;
    return material;
  }

  // ---------------- broken faces
  const r = seeded(77);
  /** a rough, broken surface over one face of a box, with bent steel bars sticking out */
  function broken(b, part, face, out) {
    const axis = 'xyz'.indexOf(face[0]), sign = face[1] === '+' ? 1 : -1;
    const [au, av] = [[2, 1], [0, 2], [0, 1]][axis];
    const c = [b.pos[0] + part.pos[0], b.pos[1] + part.pos[1], b.pos[2] + part.pos[2]], half = part.size.map((v) => v / 2);
    const nu = Math.max(2, Math.ceil(part.size[au] / 0.22)), nv = Math.max(2, Math.ceil(part.size[av] / 0.22));
    const geo = new THREE.PlaneGeometry(1, 1, Math.min(nu, 24), Math.min(nv, 24));
    const p = geo.attributes.position, uv = geo.attributes.uv, col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i), v = p.getY(i), rim = Math.abs(u) > 0.49 || Math.abs(v) > 0.49;
      const deep = rim ? 0.015 : r(0.14, -0.03) + 0.02;
      const at = [0, 0, 0];
      at[au] = c[au] + u * part.size[au];
      at[av] = c[av] + v * part.size[av];
      at[axis] = c[axis] + sign * (half[axis] + deep * Math.min(1, part.size[au], part.size[av]) * 1.3);
      p.setXYZ(i, ...at);
      uv.setXY(i, at[au] * 0.9, at[av] * 0.9);
      const k = 0.55 + r(0.45) + deep;
      col.set([k, k, k], i * 3);
    }
    // the face must look outwards
    const idx = geo.index.array, a = new THREE.Vector3().fromBufferAttribute(p, idx[0]), e1 = new THREE.Vector3().fromBufferAttribute(p, idx[1]).sub(a), e2 = new THREE.Vector3().fromBufferAttribute(p, idx[2]).sub(a);
    if (e1.cross(e2).getComponent(axis) * sign < 0) for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
    geo.computeVertexNormals();
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const flat = geo.toNonIndexed();
    flat.computeVertexNormals();
    geo.dispose();
    out.face.push(raw(flat, b.material, { bd: out.row }));
    if (!b.rebar) return;
    const bars = Math.min(14, Math.max(4, Math.round((part.size[au] + part.size[av]) * 3)));
    for (let k = 0; k < bars; k++) {
      const s = [0, 0, 0];
      s[au] = c[au] + r(0.42, -0.42) * part.size[au];
      s[av] = c[av] + r(0.42, -0.42) * part.size[av];
      s[axis] = c[axis] + sign * (half[axis] - 0.05);
      const mid = [...s], end = [...s], len = r(0.55, 0.15);
      mid[axis] += sign * len * 0.6; end[axis] += sign * len;
      mid[au] += r(0.08, -0.08); end[au] += r(0.3, -0.3); end[av] += r(0.3, -0.3);
      const tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([s, mid, end].map((q) => new THREE.Vector3(...q))), 6, 0.016, 5);
      out.bars.push(raw(tube, 'rust', { bd: out.row }));
    }
  }

  function rebuildBroken() {
    brokenDirty = false;
    for (const m of meshes) { m.parent.remove(m); m.geometry.dispose(); }
    meshes.length = 0;
    const byFloor = floors.map(() => ({ face: [], bars: [], lumps: [] }));
    for (const [i, c] of changed) {
      const b = list[i], out = byFloor[b.storey], parts = c.parts ?? b.parts;
      for (const part of parts) {
        if (c.parts) {
          const [x, y, z] = part.pos.map((v, k) => v + b.pos[k]), [sx, sy, sz] = part.size;
          out.lumps.push(box(x - sx / 2, y - sy / 2, z - sz / 2, x + sx / 2, y + sy / 2, z + sz / 2, b.material === 'brick' ? 'brick' : 'column', { bd: i + N }));
        }
        out.row = i + N;
        for (const face of c.faces) broken(b, part, face, out);
      }
    }
    byFloor.forEach((set, f) => {
      const groups = new Map();
      for (const p of [...set.face, ...set.lumps, ...set.bars]) {
        // broken concrete and brick show their insides
        const name = set.face.includes(p) ? (p.m === 'brick' ? 'brickCore' : 'broken') : p.m;
        (groups.get(name) ?? groups.set(name, []).get(name)).push(p);
      }
      for (const [name, parts] of groups) {
        const mesh = new THREE.Mesh(merge(parts), M[name]);
        mesh.castShadow = mesh.receiveShadow = true;
        mesh.customDepthMaterial = api.depth;
        mesh.frustumCulled = false;
        floors[f].add(mesh);
        meshes.push(mesh);
      }
      for (const p of [...set.face, ...set.bars]) p.geo.dispose();
    });
  }

  const quat = new THREE.Quaternion(), v = new THREE.Vector3();
  const api = {
    patch,
    depth: null,
    uniforms,
    attach(o) { ({ scene, H, materials: M, fx, floors } = o); brokenDirty = false; },
    setRun(next) { run = next; reset(); if (floors) rebuildBroken(); },
    moving: () => moving,
    /** tick may be fractional. onEvent gets every event passed since `from` */
    pose(tick, from, onEvent) {
      if (tick < from) reset();
      const a = Math.floor(tick), bTick = Math.min(run.ticks, a + 1), k = tick - a;
      const pa = run.pose(a), pb = k > 0.001 ? run.pose(bTick) : pa;
      moving = false;
      for (let i = 0; i < N; i++) {
        const o = i * 7, b = list[i];
        const pos = [0, 1, 2].map((n) => pa[o + n] + (pb[o + n] - pa[o + n]) * k);
        quat.set(pa[o + 3], pa[o + 4], pa[o + 5], pa[o + 6]);
        if (pb !== pa) quat.slerp(new THREE.Quaternion(pb[o + 3], pb[o + 4], pb[o + 5], pb[o + 6]), k);
        const d = Math.hypot(pos[0] - b.pos[0], pos[1] - b.pos[1], pos[2] - b.pos[2]);
        if (Math.abs(pos[0] - data[i * 16]) + Math.abs(pos[1] - data[i * 16 + 1]) + Math.abs(pos[2] - data[i * 16 + 2]) > 0.001) moving = true;
        // a piece that has moved this far has lost its windows
        if (!loose[i] && d > 0.22) { loose[i] = 1; fx.shatter(i, tick - from > 30); }
        row(i, pos, [quat.x, quat.y, quat.z, quat.w], loose[i] ? 0 : 1, changed.get(i)?.parts ? 0 : 1, b.pos);
        // the brick skin does not survive a long drop
        if (!burst[i] && b.facade.length && b.pos[1] - pos[1] > 1.7) { burst[i] = 1; fx.crumble(b, pos, tick - from > 30); }
        if (burst[i]) data[i * 16 + 12] = data[(i + N) * 16 + 12] = 0;
      }
      while (applied < run.changes.length && run.changes[applied].tick <= tick) {
        const c = run.changes[applied++], old = changed.get(c.body);
        changed.set(c.body, { parts: c.parts ?? old?.parts ?? null, faces: [...new Set([...(c.parts ? [] : old?.faces ?? []), ...c.brokenFaces])] });
        if (c.parts) { data[c.body * 16 + 11] = 0; data[c.body * 16 + 3] = 0; }
        brokenDirty = true;
      }
      if (brokenDirty) rebuildBroken();
      while (evented < run.events.length && run.events[evented].tick <= tick) onEvent(run.events[evented++]);
      tex.needsUpdate = true;
    },
    /** where a point of a body is now */
    where(i, rest, out) {
      const o = i * 16, b = list[i];
      out.set(rest.x - b.pos[0], rest.y - b.pos[1], rest.z - b.pos[2]).applyQuaternion(quat.set(data[o + 4], data[o + 5], data[o + 6], data[o + 7]));
      return out.add(v.set(data[o], data[o + 1], data[o + 2]));
    },
  };
  reset();
  api.depth = patch(new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }), false);
  return api;
}
