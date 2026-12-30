// The wreck of a concrete frame house, for the eye only. The house is cut into its pieces when it is built (pieces.js); a finished run fills one table
// before the plunger: when each piece breaks, how it bends and hangs, when it comes loose, how it flies and where it lies (plan.js knows the run,
// shader.js moves them on the card). In the fall only the tick and the heights of the pile are sent. The pile is what fell.
import { aim, keep } from '../truth.js';
import * as THREE from 'three';
import { atOnce } from '../../breath.js';
import { merge, seeded } from '../../geo.js';
import { windowBreaks } from '../../real.js';
import { bars, rock } from '../../pieces.js';
import { cuttingHouse } from './pieces.js';
import { isConcrete, mul, planConcrete, soft, spin } from './plan.js';
import { MOVE, TEXELS, WIDE } from './shader.js';
import { HARBOUR, PENCIL } from './harbour.js';
import { odd } from './odd.js';
import { redDust } from '../../dust/volume.js';

export { isConcrete };
const NEVER = 1e7, { abs, exp, floor, hypot, max, min, sign } = Math;

/** before: material -> { make, key }, its shader before bodies.js changed it. detail: 1 all, 0.35 a phone.
 *  kind: another material (wreck/brick): rules for cutting, its stones, how its broken faces and its heap look, how many floors hang */
export function* createConcrete({ scene, H, materials: M, building, before, detail = 1, kind = null }) {
  kind ??= ['harbour-house', 'training-house'].includes(building.id) ? HARBOUR : building.shape ? odd(H) : PENCIL;
  redDust(kind?.red ?? 0); // the light dust gets some brick red, or none
  const list = building.bodies, own = { cTick: { value: 0 }, cTab: { value: null }, bodyTex: { value: scene.userData.bodyTex } }, W = building.grid.x.at(-1), D = building.grid.z.at(-1);
  const group = new THREE.Group(); group.visible = false; scene.add(group);
  H.concrete = building; // the dust asks for the same plan (dust/plan.js)
  let on = false, plan = null, run = null, built = null, turn = 0;
  const landed = []; // per piece: where and when it comes down, [x, y, z, tick]
  const { recs, groups } = yield* cuttingHouse(H, building, detail, kind?.rules);
  yield;
  // the window frames are drawn here all the time, like the panes: a charge blows them out of a floor that still stands. In the house they count as glass, which bodies.js hides
  scene.traverse((m) => { const a = m.material === M.alu && m.geometry?.attributes.aBody; if (a) for (let i = 0; i < a.count; i++) if (a.getX(i) >= 0 && a.getX(i) % 1 < 0.05) a.setX(i, a.getX(i) + 0.25); });

  // the stones between the pieces: how many for a bay that breaks, sizes, speed outwards
  const lr = seeded(77), slabs = [...list.keys()].filter((i) => list[i].kind === 'slab');
  const crumb = new THREE.TetrahedronGeometry(0.6, 0); crumb.setAttribute('color', new THREE.BufferAttribute(new Float32Array(crumb.attributes.position.count * 3).fill(0.85), 3));
  const KINDS = kind.kinds?.(lr, M) ?? [{ geo: rock(lr, 0.9), n: 15, size: [0.3, 1.3], out: [1, 8] }, { geo: crumb, n: 24, size: [0.12, 0.45], out: [2, 12] }, { geo: bars(lr, 6, 1.7, [1, 0.1, 0], 0.5, 0.8), n: 2.2, size: [0.7, 1.4], out: [1, 6], steel: 1 }];
  let next = recs.length; for (const k of KINDS) { k.count = Math.round(slabs.length * k.n * detail); k.first = next; next += k.count; }
  const tall = Math.ceil(next * TEXELS / WIDE), table = new Float32Array(WIDE * tall * 4), tex = new THREE.DataTexture(table, WIDE, tall, THREE.RGBAFormat, THREE.FloatType); own.cTab.value = tex;

  // ---------------- materials: those of the house, moved by the table, dusty as bodies.js makes them
  function moved(like, mode, name = '', more = null) {
    const m = like.clone(), first = before.get(like), flat = !!like.isMeshDepthMaterial;
    m.defines = { ...like.defines, ...(mode && { [mode]: 1 }) };
    m.onBeforeCompile = (s, rd) => {
      first?.make?.call(like, s, rd); Object.assign(s.uniforms, own);
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${MOVE}`);
      if (!flat) s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n  vec3 cPos = position; cMove(cPos, objectNormal);');
      s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `${flat ? 'vec3 cPos = position, cNor = vec3(0.0, 1.0, 0.0); cMove(cPos, cNor); ' : ''}vec3 transformed = cPos;`);
      if (!flat) {
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 cState;').replace('#include <color_fragment>', `#include <color_fragment>
  { float lum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114)); diffuseColor.rgb = mix(diffuseColor.rgb, ${kind?.dusty ?? 'vec3(0.34, 0.325, 0.30)'} * (0.52 + 1.05 * lum), min(0.78, cState.x * ${(kind?.coat ?? 0.62).toFixed(2)})); }`)
          .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix(roughnessFactor, 0.96, cState.x * 0.85);').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n  metalnessFactor *= 1.0 - cState.x;');
        more?.(s);
      }
    };
    m.customProgramCacheKey = () => `concrete-${mode}-${name}-${first?.key?.() ?? like.type}`;
    return m;
  }
  const depths = Object.fromEntries(['', 'C_LOOSE'].map((k) => [k, moved(new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }), k)]));
  const show = (geo, material, mode, shadow) => { const mesh = new THREE.Mesh(geo, material); mesh.frustumCulled = false; mesh.castShadow = shadow; mesh.receiveShadow = true; mesh.customDepthMaterial = depths[mode]; group.add(mesh); return mesh; };
  /** where it broke it is grey-beige stone, every piece a little different, with light from the pale dust all round */
  const stone = kind?.stone ?? ((s) => { s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb = mix(vec3(1.0, 0.97, 0.91) * dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1)), diffuseColor.rgb, 0.25) * mix(1.25, 2.1, cState.y);').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += diffuseColor.rgb * 0.12;'); });
  for (const [m, geos] of groups) for (const g of geos) show(g, moved(M[m], '', m === 'broken' ? 'stone' : '', m === 'broken' ? stone : null), '', m !== 'towerGlass' && m !== 'rust');
  for (const k of KINDS) {
    const g = new THREE.InstancedBufferGeometry(); for (const [n, a] of Object.entries(k.geo.attributes)) g.setAttribute(n, a); if (k.geo.index) g.setIndex(k.geo.index);
    g.setAttribute('aBody', new THREE.InstancedBufferAttribute(Float32Array.from({ length: k.count }, (_, i) => k.first + i), 1)); g.instanceCount = k.count;
    if (k.m) { show(g, moved(M[k.m], 'C_LOOSE', k.m), 'C_LOOSE', true); continue; } // of the house's own stuff: whole bricks, boards
    show(g, moved(k.steel ? M.rust : M.broken, 'C_LOOSE', k.steel ? 'steel' : 'stone', k.steel ? null : stone), 'C_LOOSE', !k.steel);
  }

  yield;
  // ---------------- the crushed stuff between and under the pieces that lie: a hill as high as the floors that came to rest
  const hill = (() => {
    const N = 64, cell = 1.8, q = detail < 0.5 ? 1 : 3, r = seeded(4418), g = new THREE.PlaneGeometry(N * cell, N * cell, N * q, N * q); g.rotateX(-Math.PI / 2);
    const col = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < col.length; i += 3) { const k = r(1, 0.66); col[i] = k; col[i + 1] = k * 0.98; col[i + 2] = k * 0.93; } g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * N * cell * 0.4, uv.getY(i) * N * cell * 0.4);
    const data = new Float32Array(N * N), map = new THREE.DataTexture(data, N, N, THREE.RedFormat, THREE.FloatType);
    const lift = (s) => {
      s.uniforms.cHill = { value: map };
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
uniform sampler2D cHill; varying float vHigh;
float hAt(vec2 p) { vec2 g = clamp(p / ${cell.toFixed(1)} + ${(N / 2 - 0.5).toFixed(1)}, vec2(0.0), vec2(${N - 2}.0)); ivec2 i = ivec2(floor(g)); vec2 f = fract(g); return mix(mix(texelFetch(cHill, i, 0).r, texelFetch(cHill, i + ivec2(1, 0), 0).r, f.x), mix(texelFetch(cHill, i + ivec2(0, 1), 0).r, texelFetch(cHill, i + ivec2(1, 1), 0).r, f.x), f.y); }
float hn(vec2 p) { return fract(sin(dot(floor(p), vec2(127.1, 311.7))) * 43758.5453); }`).replace('#include <begin_vertex>', `vec3 transformed = position; float h0 = hAt(position.xz), uneven = min(1.0, h0 * 0.6); vHigh = h0;
  transformed.y = h0 * 0.78 - 0.12 + uneven * ((hn(position.xz * 1.9) - 0.5) * 0.7 + (hn(position.xz * 0.4 + 9.0) - 0.5) * 1.1); transformed.xz += uneven * (vec2(hn(position.xz * 3.1 + 3.0), hn(position.xz * 2.7 + 7.0)) - 0.5) * 0.5;`);
      s.fragmentShader = s.fragmentShader.replace('void main() {', 'varying float vHigh;\nvoid main() {\n  if (vHigh < 0.14) discard;');
    };
    const m = M.broken.clone(), d = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }); m.flatShading = true; d.onBeforeCompile = lift; m.customProgramCacheKey = d.customProgramCacheKey = () => 'concrete-hill';
    m.onBeforeCompile = (s) => { lift(s); s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>\n  ${kind?.hill ?? 'diffuseColor.rgb = mix(vec3(1.0, 0.97, 0.91) * dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1)), diffuseColor.rgb, 0.12) * 1.75;'}`); };
    const mesh = show(g, m, '', true); mesh.customDepthMaterial = d;
    return { data, map, mesh };
  })();

  // ---------------- a run: when each piece breaks, how it bends, when it comes loose and where it lies
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), dq = new THREE.Quaternion(), e1 = new THREE.Euler(), P = new Float32Array(7), v = [0, 0, 0], T = (id, k) => (id * TEXELS + k) * 4;
  /** the place of a rest point that rides on body i, bent by angle a round pivot: into p; q0: its turn */
  function ride(i, c, tick, bend, p) {
    let x = c[0], y = c[1], z = c[2], q = [0, 0, 0, 1];
    if (bend && bend.a) { const h = bend.a / 2; q = [bend.x * Math.sin(h), 0, bend.z * Math.sin(h), Math.cos(h)]; spin(q, 0, x - bend.p[0], y - bend.p[1], z - bend.p[2], v); x = bend.p[0] + v[0]; y = bend.p[1] + v[1]; z = bend.p[2] + v[2]; }
    plan.where(i, tick, P); const b = i < 0 ? [0, 0, 0] : list[i].pos; spin(P, 3, x - b[0], y - b[1], z - b[2], v); for (let n = 0; n < 3; n++) p[n] = P[n] + v[n];
    q = mul([P[3], P[4], P[5], P[6]], q); q0.set(q[0], q[1], q[2], q[3]);
    return p;
  }
  function flight(id, t0, p, w, drag, turns, thin, lift, rr, i, big) {
    const o = T(id, 0), g = 9.81 * drag; let s = 0, x = 0, y = 0, z = 0, ground = 0;
    const go = (t) => { const e = 1 - exp(-t / drag); x = p[0] + w[0] * drag * e; y = p[1] + (w[1] + g) * drag * e - g * t; z = p[2] + w[2] * drag * e; ground = plan.pile(x, z, t0 + t * 60 + (recs[id]?.early ? 0 : 150)) * 0.9 + lift; };
    for (; s < 9; s += 0.07) { go(s); if (y <= ground) break; }
    let a = max(0, s - 0.07), b = s; for (let i = 0; i < 5; i++) { const m = (a + b) / 2; go(m); if (y <= ground) b = m; else a = m; }
    go(b); if (b < 0.12) { b = 0.75; w[0] *= 0.25; w[2] *= 0.25; go(b); w[1] += (max(lift, min(ground, p[1] + 2.4)) - y) / (drag * (1 - exp(-b / drag))); } // it is in the heap already: it is thrown up a little and comes to lie on it
    const [tx, tz] = keep(plan.zone, plan.end[i * 7], plan.end[i * 7 + 2], big, x, z, rr); if ((tx !== x || tz !== z) && run.ticks - t0 > (kind?.aim ?? 30)) { b = aim(p, w, drag, b, tx, tz, (x, z, s) => plan.pile(x, z, t0 + s * 60 + 150) * 0.9 + lift); go(b); }
    const end = (run.ticks - 1 - t0) / 60; if (b > end && end > 0.4) { b = end; go(b); w[1] += (ground - y) / (drag * (1 - exp(-b / drag))); go(b); } // down before the last picture
    if (id < recs.length) landed[id] = [x, max(y, ground), z, t0 + b * 60];
    if (id < recs.length) { const e = exp(-b / drag) * 0.18; if (abs(plan.pile(x + w[0] * e, z + w[2] * e, t0 + b * 60 + 150) - (ground - lift) / 0.9) < 0.6) table[o + 30] = 0.18; } // it slides on, but not over an edge
    table[o + 3] = t0; table.set([p[0], p[1], p[2], t0 + b * 60, w[0], w[1], w[2], drag, q0.x, q0.y, q0.z, q0.w], o + 4);
    // it comes to lie on its broad side, a little askew: one turn round one axis, with whole rounds more for what spins
    const tilt = (rr() < 0.25 ? rr(0.75, 0.3) : rr(0.28)) * (recs[id]?.gmid ? 0.2 : 1), d = rr(6.28), want = V(Math.sin(tilt) * Math.cos(d), Math.cos(tilt), Math.sin(tilt) * Math.sin(d)), now = V(...thin).applyQuaternion(q0); if (now.y < 0) want.negate();
    dq.setFromAxisAngle(UP, rr(0.5, -0.5)).multiply(q1.setFromUnitVectors(now, want)); if (dq.w < 0) dq.set(-dq.x, -dq.y, -dq.z, -dq.w);
    const an = 2 * Math.acos(min(1, dq.w)), l = Math.sin(an / 2), rounds = Math.round(turns * b * rr(1.4, 0.5)) * (rr() < 0.5 ? -1 : 1);
    table.set(l > 1e-4 ? [dq.x / l, dq.y / l, dq.z / l] : [1, 0, 0], o + 16); table[o + 19] = an + rounds * Math.PI * 2;
  }

  function* build() {
    const rr = seeded(9021), { hit, swap, cut, near } = plan, last = run.ticks, p = [0, 0, 0], p0 = [0, 0, 0], blasts = run.events.filter((e) => e.type === 'blast'), done = new Map(), away = new Set((run.plan?.prep ?? []).filter((o) => o.action === 'remove').map((o) => o.id));
    table.fill(0); landed.length = 0;
    const patch = (c) => 0.5 + 0.3 * Math.sin((c[0] + c[2]) * 0.5 + c[1] * 0.21 + 1) + 0.2 * Math.sin((c[0] - c[2]) * 0.37 - c[1] * 0.33 + 4);
    const each = (o, id) => {
      const i = o.body, b = list[i], t = o.type, shows = t === 'pane' ? 0 : swap[i], dusty = plan.near0[i]?.[1] ?? 0, k = T(id, 0);
      table.set([...(o.gmid ?? o.mid), NEVER], k); table[k + 7] = NEVER; table.set([shows, i, NEVER, t === 'pane' ? -1 : dusty], k + 20);
      if (o.own && !away.has(o.id) && !plan.removed[i]) {
        table[k + 20] = 0; table[k + 23] = shows > last ? -1 : -2 - shows;
        const e = o.type === 'frame' && blasts.find((q) => abs(o.mid[1] - q.y) < 2.6 && hypot(o.mid[0] - q.x, o.mid[2] - q.z) < 4.4);
        if (e) { // blown out by the charge beside it
          const f = Math.round(e.tick + 1 + rr(3)), out = rr(19, 8), dx = (o.out?.[0] ?? 0) + (o.mid[0] - e.x) * 0.25, dz = (o.out?.[1] ?? 0) + (o.mid[2] - e.z) * 0.25, l = hypot(dx, dz) || 1; table.set(o.mid, k); ride(i, o.mid, f, null, p);
          flight(id, f, p, [dx / l * out, rr(5), dz / l * out], 6, 0.8, [o.out?.[0] ?? 1, 0, o.out?.[1] ?? 0], 0.12, rr, i, o.size ?? 1); return;
        }
        if (shows > last) return;
      } else if (away.has(o.id) || plan.removed[i] || shows > last) { table[k + 20] = NEVER; return; }
      if (t === 'pane') { // the wave of a charge, the bend, and at the latest the break
        let gone = hit[i] < Infinity ? hit[i] - (rr() < 0.7 ? 46 * rr() ** 2 : 0) - 4 : NEVER; const c = o.mid, s = b.storey;
        for (const e of blasts) { if (abs(c[1] - e.y) > 11) continue; const w = windowBreaks(hypot(c[0] - e.x, c[1] - e.y, c[2] - e.z), 1.3, rr(1.6, 0.7)); if (w !== null) gone = min(gone, e.tick + 1 + w * 60); }
        for (const [tear, at] of [[plan.tear1, plan.t1], [plan.tear2, plan.t2]]) { const f = s - tear; if (f >= 0 && f < 3 && rr() < [0.75, 0.9, 0.4][f]) gone = min(gone, at + 8 + rr(60)); }
        if (plan.falls && s >= plan.base - 1 && patch(c) + rr(0.3) > 0.72) gone = min(gone, plan.t1 + 20 + rr() * (plan.lands - plan.t1 - 30)); // the bend of the whole
        if (plan.burst) gone = min(gone, plan.burst[i] + rr(14)); table[k + 22] = gone; return;
      }
      if (o.group >= 0 && done.has(o.group)) { const a = table[k + 20], b1 = table[k + 23], from = T(done.get(o.group), 0); table.copyWithin(k, from, from + TEXELS * 4); table[k + 20] = a; table[k + 23] = b1; return; } // one piece with the others of its group
      const corner = plan.cornerOf[i], c = o.gmid ?? o.mid, side = [abs(b.pos[0]) > W * 0.6 ? sign(b.pos[0]) : 0, abs(b.pos[2]) > D * 0.6 ? sign(b.pos[2]) : 0];
      let on = i, loose = hit[i] + rr(9), bend = null, push = 1, thin = [0, 1, 0], lift = 0.12, swings = 0, turns = 0.12, blown = false;
      if (t === 'column') { // it cracks slantwise and buckles outward: its foot stands on the floor, its head hangs from the ceiling
        const up = o.piece >= o.of / 2, out = side[0] && side[1] ? (rr() < 0.5 ? [side[0], 0] : [0, side[1]]) : side[0] || side[1] ? side : [1, 0], a = cut[i] ? rr(0.24, 0.05) : rr(0.75, 0.4);
        on = up ? near(b.storey, b.pos[0], b.pos[2]) : b.storey ? near(b.storey - 1, b.pos[0], b.pos[2]) : -1; loose = hit[near(b.storey, b.pos[0], b.pos[2])] + rr(8) - 2;
        bend = { p: [b.pos[0], plan.levels[b.storey] + (up ? b.size[1] : 0), b.pos[2]], a: up ? -a : a, x: out[1], z: -out[0] }; thin = [1, 0, 0]; lift = o.thick * 0.42;
        if (cut[i] && o.piece > 0 && o.piece < o.of - 1) { loose = shows; blown = true; bend = null; push = rr(12, 5); side[0] = out[0]; side[1] = out[1]; turns = 0.5; }
      } else if (t === 'core' || t === 'wall') { thin = [0, 1, 2].map((n) => +(n === o.thin)); lift = 0.18; if (cut[i] && abs(o.across[1]) < o.half[1] * 0.45 && rr() < 0.8) { loose = shows; blown = true; push = 4; } } else if (t === 'slab' || t === 'roof') { // it folds at the columns: the middle goes down first
        thin = [0, 1, 2].map((n) => +(n === (o.thin ?? 1))); const f = (i * 7 + b.storey) % 2, u = c[0] - b.pos[0], w = c[2] - b.pos[2], a = (corner ? rr(0.9, 0.35) : rr(0.3, 0.1));
        if (o.thin === 1) bend = f ? { p: [b.pos[0] + sign(u) * b.size[0] / 2, c[1], c[2]], a: a * sign(u), x: 0, z: 1 } : { p: [c[0], c[1], b.pos[2] + sign(w) * b.size[2] / 2], a: -a * sign(w), x: 1, z: 0 };
        if (rr() < (kind?.hang ?? 0.16)) { swings = 1; loose += rr(46, 14); } // some hang on their steel for a while
      } else if (o.out) { // the front opens and leans out, held at its floor
        const a = corner ? rr(0.7, 0.2) : rr(0.35, 0.08); thin = [o.out[0], 0, o.out[1]]; side[0] = o.out[0]; side[1] = o.out[1]; push = (o.strip ? rr(3.5, 1) : rr(6, 1.5)) * (kind?.push ?? 1); lift = o.strip ? 0.3 : 0.15;
        bend = { p: [c[0], c[1] + (rr() < 0.5 ? 1.2 : -1.2), c[2]], a: a * (rr() < 0.6 ? 1 : -1), x: o.out[1], z: -o.out[0] }; loose += rr(4, -4);
        if (o.type === 'band' && rr() < 0.2) { swings = 1; bend.a = -rr(1.5, 0.9); bend.p[1] = c[1] + 0.4; loose += rr(50, 10); }
        if (kind?.shed) loose = kind.shed(id, o, b, shows, loose, plan, bend);
      } else if (o.lie) { thin = o.lie; // it comes to lie on this side (wreck/concrete/harbour.js)
      } else if (o.long !== undefined) { thin = o.long === 0 ? [0, 0, 1] : [1, 0, 0]; lift = o.thick * 0.45; }
      if (on !== i && !blown) { ride(on, c, shows, null, p); ride(i, c, shows, null, p0); if (hypot(p[0] - p0[0], p[1] - p0[1], p[2] - p0[2]) > 0.4) on = i; } // it has left its floor before: it bends round its own end
      if (kind?.inside && (t === 'thing' || t === 'top') && plan.falls) loose = max(loose, plan.lands - 6 + rr(20)); // the things inside go with their floor until it lies
      loose = max(loose, shows + (blown ? 0 : 1)); table[k + 21] = on;
      if (plan.swap0 && (o.out ? kind?.hold && !o.early : !plan.sag?.[b.storey]) && plan.swap0[i] > shows) table[k + 23] = -2 - plan.swap0[i]; // shown early, for the front that goes before it: it bends only when it breaks
      if (bend) { table.set([...bend.p, bend.a], k + 24); table.set([bend.x, bend.z], k + 28); } table[k + 31] = swings + (o.group >= 0 && kind.crack ? 2 : 0);
      if (o.group >= 0) done.set(o.group, id);
      if (kind?.own && !(loose <= last - 2) && on >= 0) { ride(on, c, shows, null, p0); for (let q = shows + 2; q < last - 30; q += 2) if (p0[1] - ride(on, c, q, null, p)[1] > 0.8) { loose = q; break; } } // its floor sinks away under it: it lets go
      if (!(loose <= last - 2) || (kind && loose > last - (blown ? 45 : kind.late ?? 0))) return; // what is blown out just before the end stays: it would hang in the last picture
      if (t === 'column' && !blown) for (let q = shows; q < loose; q++) { // the run whips it round: it lets go there, or, when that is at once, it keeps to its own body
        ride(on, c, q, null, p0); ride(on, c, q + 1, null, p); if (hypot(p[0] - p0[0], p[1] - p0[1], p[2] - p0[2]) < 0.9) continue;
        if (q < shows + 2 && on !== i) { table[k + 21] = on = i; q = shows - 1; } else { loose = max(q, shows + 1); break; }
      }
      const s = (loose - shows) / 60, full = bend && { ...bend, a: bend.a * (swings ? 1 - exp(-1.6 * s) * Math.cos(3.4 * s) : 1) };
      if (blown) { ride(kind?.own ? i : on, c, loose, null, p); p0[0] = p[0]; p0[1] = p[1]; p0[2] = p[2]; } else { ride(on, c, loose - 3, full, p0); ride(on, c, loose, full, p); }
      const w = [0, 1, 2].map((n) => max(-34, min(n === 1 ? 6 : 34, (p[n] - p0[n]) * 20))), l = hypot(side[0], side[1]) || 1, wild = rr(0.4, -0.4) * push;
      spin(P, 3, (side[0] / l) * push - side[1] * wild, 0, (side[1] / l) * push + side[0] * wild, v);
      const low = p[1] < 9 ? 1 : 0.6; w[0] += v[0] * low + rr(1.2, -1.2); w[1] += v[1] * low + rr(2.4, -0.8) + (blown ? rr(3) : 0); w[2] += v[2] * low + rr(1.2, -1.2);
      if (rr() < 0.55) { // the heap spills over its sides
        const x = p[0] - plan.cx, z = p[2] - plan.cz, along = plan.over ? x * plan.dir[0] + z * plan.dir[1] : 0, dx = x - along * plan.dir[0] * plan.over + rr(2, -2), dz = z - along * plan.dir[1] * plan.over + rr(2, -2), d = hypot(dx, dz) || 1, out = rr(plan.over ? 5 : 11, 2) * (kind?.spill ?? 1); w[0] += dx / d * out; w[2] += dz / d * out;
      }
      if (kind && blown) w[1] = min(w[1], 1.5);
      if (kind?.low !== undefined && (o.out || t === 'rail' || t === 'top')) w[1] = min(w[1], kind.low); // a blown out piece of a low wall: it does not fly high
      flight(id, loose, p, w, o.size && o.size < 0.7 ? 7 : 14, turns, thin, lift, rr, i, o.gmid || !(o.size < 0.7) ? o.size ?? 1 : 0);
      if (kind && table[k + 7] > last - 2 && landed[id]) { // it would still fly in the last picture: it comes down sooner, steeper
        const d = table[k + 11], b = max(0.1, (last - 2 - loose) / 60), e = 1 - exp(-b / d), g = 9.81 * d; table[k + 7] = loose + b * 60; table[k + 9] = (landed[id][1] - p[1] + g * b) / (d * e) - g; table[k + 30] = 0;
      }
    };
    for (let id = 0; id < recs.length; id++) { each(recs[id], id); if (id % 16 === 15) yield; }

    const order = slabs.filter((i) => hit[i] < last - 4);
    for (const kind of KINDS) for (let n = 0, spots = kind.on && recs.map((_, j) => j).filter((j) => kind.on.includes(recs[j].type) && landed[j]?.[3] < last - 4 && (recs[j].group < 0 || recs[j].group === j)); n < kind.count; n++) {
      if (n % 16 === 15) yield;
      const id = kind.first + n, k = T(id, 0); table[k + 20] = NEVER; table[k + 3] = NEVER; if (!order.length) continue;
      if (spots) { // it bursts where a piece of wall lands: lumps and single bricks jump out of it
        if (!spots.length) continue;
        const j = spots[(n * 13 + floor(rr(5))) % spots.length], L = landed[j], t0 = Math.round(L[3] + rr(4)), out = rr(6.28), push = kind.out[0] + (kind.out[1] - kind.out[0]) * rr() ** 1.6, size = kind.size[0] + (kind.size[1] - kind.size[0]) * rr() ** 2;
        p[0] = L[0] + rr(1.6, -1.6); p[1] = L[1] + rr(0.8, 0.2); p[2] = L[2] + rr(1.6, -1.6); q0.setFromEuler(e1.set(rr(6), rr(6), rr(6)));
        flight(id, t0, p, [Math.cos(out) * push, rr(4.5, 1.2), Math.sin(out) * push], 5, 1.1, [0, 1, 0], size * 0.2, rr, recs[j].body, size > 0.9 ? size : 0);
        table.set([t0, -1, NEVER, 0.5], k + 20); table.set([size * rr(1.25, 0.8), size * rr(1.15, 0.7), size * rr(1.2, 0.8)], k + 28); continue;
      }
      const i = order[(n * 7 + floor(rr(3))) % order.length], b = list[i], t0 = Math.round(hit[i] + rr(16, -4)), out = rr(6.28), push = kind.out[0] + (kind.out[1] - kind.out[0]) * rr() ** 1.6, size = kind.size[0] + (kind.size[1] - kind.size[0]) * rr() ** 2;
      const c = [b.pos[0] + rr(2.5, -2.5), b.pos[1] - rr() * (b.floors ?? 1) * 3, b.pos[2] + rr(2.5, -2.5)]; ride(i, c, t0 - 3, null, p0); ride(i, c, t0, null, p); q0.setFromEuler(e1.set(rr(6), rr(6), rr(6)));
      flight(id, t0, p, [max(-34, min(34, (p[0] - p0[0]) * 20)) + Math.cos(out) * push, max(-34, min(5, (p[1] - p0[1]) * 20)) + rr(4), max(-34, min(34, (p[2] - p0[2]) * 20)) + Math.sin(out) * push], kind.steel ? 8 : 6, kind.steel ? 0.3 : 0.9, [0, 1, 0], size * 0.22, rr, i, size > 0.9 ? size : 0);
      table.set([t0, -1, NEVER, 0.5], k + 20); table.set([size * rr(1.25, 0.8), size * rr(1.15, 0.7), size * rr(1.2, 0.8)], k + 28);
    }
    kind?.burst?.(recs, landed, table, T);
    tex.needsUpdate = true;
  }

  const api = {
    get on() { return on; },
    get plan() { return plan; },
    own, // faces.js
    recs, table, // tools/concrete-check.mjs
    /** the same work before setRun, in pieces: the page goes on meanwhile */
    *prepare(value) {
      if (!value?.done || value === built || on) return;
      const mine = ++turn; built = null; run = value; plan = planConcrete(run, building); if (kind?.replan && !plan.swap0) kind.replan(plan, run, building); hill.mesh.position.set(plan.cx, 0, plan.cz);
      yield;
      for (const _ of build()) { yield; if (mine !== turn) return; }
      built = value;
    },
    /** a finished run: the plan is made and the table filled. null or an unfinished one: the house as it was */
    setRun(value) {
      const same = value && value === built; // also after the result, which shows the whole house in between
      run = value?.done ? value : null; on = group.visible = !!run;
      if (!on) { turn++; return; }
      if (!same) { built = run; plan = planConcrete(run, building); if (kind?.replan && !plan.swap0) kind.replan(plan, run, building); hill.mesh.position.set(plan.cx, 0, plan.cz); turn++; atOnce(build()); }
      api.pose(0);
    },
    pose(tick) {
      if (!on) return;
      own.cTick.value = tick;
      const f = min(plan.frames - 1.001, tick / plan.EVERY), a = floor(f), k = f - a, n = plan.N * plan.N; let any = false;
      for (let i = 0; i < n; i++) { const h = plan.field[a * n + i] * (1 - k) + plan.field[(a + 1) * n + i] * k; hill.data[i] = h; if (h > 0.2) any = true; }
      hill.map.needsUpdate = true; hill.mesh.visible = any;
    },
  };
  return api;
}
