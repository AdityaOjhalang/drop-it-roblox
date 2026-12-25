// Draws one run as a sheet: columns are moments, rows are views. Bundled by load-film.mjs.
import * as THREE from 'three';
import { addBuilding, createRun, loadSim, getBuilding } from '../src/sim/index.js';

window.film = async (plan, { every = 0.5, from = 0, count = 12, w = 260, h = 200 } = {}, table = null) => {
  if (table) addBuilding(table);
  await loadSim();
  const t0 = performance.now(), run = createRun(plan);
  while (!run.done) run.advance(30);
  const ms = performance.now() - t0, B = getBuilding(plan.building), high = B.grid.levels.at(-1), zoom = Math.max(1, high / 26);
  const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  document.body.style.margin = 0; document.body.replaceChildren(r.domElement);
  r.setSize(w * count, h * 3, false); r.setScissorTest(true); r.shadowMap.enabled = true;
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0xdfe6ea);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x99a, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 2.4); sun.position.set(30 * zoom, 50 * zoom, 25 * zoom); sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -45 * zoom, right: 45 * zoom, top: 45 * zoom, bottom: -45 * zoom, far: 900 }); sun.shadow.mapSize.set(2048, 2048); scene.add(sun);
  const slab = (x0, x1, z0, z1, c, y) => { const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, 0.05, z1 - z0), new THREE.MeshLambertMaterial({ color: c })); m.position.set((x0 + x1) / 2, y, (z0 + z1) / 2); m.receiveShadow = true; scene.add(m); };
  slab(-400, 400, -400, 400, 0xb9c3b0, -0.05);
  const f = B.zones[plan.goal ?? 'footprint']; slab(f.x0, f.x1, f.z0, f.z1, 0xc9b98f, 0.02);
  for (const n of B.neighbours) { if (n.goals && !n.goals.includes(plan.goal)) continue; const m = new THREE.Mesh(new THREE.BoxGeometry(n.x1 - n.x0, n.height, n.z1 - n.z0), new THREE.MeshLambertMaterial({ color: 0xa8745a })); m.position.set((n.x0 + n.x1) / 2, n.height / 2, (n.z0 + n.z1) / 2); scene.add(m); }
  const color = { slab: 0xd8d4ca, column: 0x5e7fa3, core: 0xc9553f, wall: 0xb07a4a, partition: 0xd9c27a };
  const groups = B.bodies.map((b) => { const g = new THREE.Group(); scene.add(g); return g; });
  const fill = (i, parts) => { const b = B.bodies[i]; groups[i].clear(); for (const p of parts) { const m = new THREE.Mesh(new THREE.BoxGeometry(...p.size), new THREE.MeshLambertMaterial({ color: b.kind === 'slab' ? new THREE.Color(color.slab).multiplyScalar(0.72 + b.storey * 0.33 / B.grid.storeys) : color[b.kind] })); m.position.set(...p.pos); m.castShadow = m.receiveShadow = true; groups[i].add(m); } };
  B.bodies.forEach((b, i) => fill(i, b.parts));
  const cams = [[60, 14, 30, 5], [14, 14, 75, 0], [0, 80, 4.01, 4]].map(([x, y, z, tz]) => { const c = new THREE.PerspectiveCamera(33, w / h, 1, 300); c.far = 2000; c.updateProjectionMatrix(); c.position.set(x * zoom, y * zoom, z * zoom); c.lookAt(0, y === 80 ? 0 : 7 * zoom, tz * zoom); return c; });
  let ch = 0;
  for (let k = 0; k < count; k++) {
    const t = Math.min(run.ticks, run.fireTick + Math.round((from + (k + 1) * every) * 60));
    while (ch < run.changes.length && run.changes[ch].tick <= t) { const c = run.changes[ch++]; if (c.parts) fill(c.body, c.parts); }
    const p = run.pose(t);
    groups.forEach((g, i) => { g.position.fromArray(p, i * 7); g.quaternion.fromArray(p, i * 7 + 3); });
    cams.forEach((c, j) => { r.setViewport(k * w, (2 - j) * h, w, h); r.setScissor(k * w, (2 - j) * h, w - 2, h - 2); r.render(scene, c); });
  }
  return { ms: Math.round(ms), ticks: run.ticks, hash: run.hash, result: run.result };
};
