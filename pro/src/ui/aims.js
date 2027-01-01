// Chaos mode, before the blast: where each toy will hit. A red target for what strikes, a line of dots for the way it takes, a ring for what it takes along.
// All of it comes from the same paths as the toys themselves. It lies over everything, so that no wall hides it.
import * as THREE from 'three';
import { lane, mark } from '../sim/rocks.js';
import { plot } from '../sim/toys.js';

const RED = '#ff3b2f', GREEN = '#7dff9a', WHITE = '#ffffff', GAP = 2.6;

export function createAims(view, building, still) {
  const { grid, members, bodies } = building, H = grid.levels.at(-1), z1 = grid.z.at(-1), all = new THREE.Group(), size = Math.max(2.4, Math.min(9, H * 0.09));
  all.renderOrder = 30;
  view.scene.add(all);
  const paint = (color, opacity = 0.95) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, side: THREE.DoubleSide, depthTest: false, depthWrite: false, toneMapped: false, fog: false });
  const add = (geometry, material, [x, y, z] = [0, 0, 0]) => { const m = new THREE.Mesh(geometry, material); m.position.set(x, y, z); m.renderOrder = 30; root.add(m); return m; };
  let root = null, moves = null, last = 0; // of the toy that is being drawn
  const toys = new Map(); // text of the toy -> { root, moves, k: how far it is there, 0 to 1 }
  const grown = (k) => 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2; // a little too big, then right
  const grows = (mesh, full = mesh.material.opacity) => { moves.push((t, k) => { mesh.material.opacity = full * k; }); return mesh; };

  /** a target on the front, or lying on the ground */
  function target(at, r) {
    const g = new THREE.Group();
    [[1, WHITE], [0.86, RED], [0.6, WHITE], [0.36, RED]].forEach(([k, color], i) => { const m = add(new THREE.CircleGeometry(r * k, 40), paint(color, 1)); m.renderOrder = 31 + i; g.add(m); });
    g.position.set(...at);
    root.add(g);
    moves.push((t, k) => g.scale.setScalar(Math.max(0.001, grown(k) * (1 + Math.sin(t * 5) * 0.07))));
  }
  /** a band round the house at this floor */
  function band(storey, color) {
    const own = members.filter((m) => m.storey === storey && m.charges).map((m) => [m.pos, bodies[m.body].size]), edge = (i, s) => s * Math.max(...own.map(([p, q]) => s * p[i] + q[i] / 2)) + s * 0.4;
    const [a, b, c, d] = [edge(0, -1), edge(0, 1), edge(2, -1), edge(2, 1)], y = (grid.levels[storey] + grid.levels[storey + 1]) / 2, h = Math.max(0.5, size * 0.16);
    for (const [x, z, w, l] of [[(a + b) / 2, d, b - a, 0.2], [b, (c + d) / 2, 0.2, d - c]]) grows(add(new THREE.BoxGeometry(w, h, l), paint(color, 0.7), [x, y, z]));
    return d + 0.3;
  }
  /** dots that walk along a way */
  function dots(way, color, r = 0.55, flat = true) {
    const list = [];
    let left = 0;
    for (let i = 1; i < way.length; i++) { const a = way[i - 1], b = way[i], l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); for (; left < l; left += GAP / 6) list.push(a.map((v, k) => v + (b[k] - v) * left / l)); left -= l; }
    const n = Math.floor(list.length / 6), mesh = new THREE.InstancedMesh(flat ? new THREE.CircleGeometry(r, 20).rotateX(-Math.PI / 2) : new THREE.SphereGeometry(r, 12, 8), paint(color), n), M = new THREE.Matrix4();
    mesh.frustumCulled = false; mesh.renderOrder = 30;
    root.add(mesh);
    // the row is laid out from its beginning; a dot grows at the first place and shrinks at the last
    moves.push((t, k) => {
      const u = t * 9 % 6, s = Math.floor(u), f = u - s;
      for (let i = 0; i < n; i++) {
        const a = list[i * 6 + s], b = list[Math.min(list.length - 1, i * 6 + s + 1)], big = Math.max(0, Math.min(1, k * (n + 4) / 4 - i / 4)) * Math.min(1, i + u / 2) * Math.min(1, n - i - 1 + (6 - u) / 2);
        mesh.setMatrixAt(i, M.makeScale(big, big, big).setPosition(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f));
      }
      mesh.instanceMatrix.needsUpdate = true;
    });
  }
  const way = (from, to, at, n = 90) => Array.from({ length: n + 1 }, (_, i) => at(from + (to - from) * i / n));
  const ground = ([x, , z]) => [x, 0.15, z];

  const show = {
    meteor(o) { const [x, y] = mark(building, o.storey); target([x, y, band(o.storey, RED)], size); },
    ball() { const x = lane(building); dots([[x, 0.15, z1 + 44], [x, 0.15, z1 + 1]], WHITE, 0.7); target([x, 3.4, z1 + 0.5], Math.max(2.4, size * 0.8)); },
    wrecker() {
      const o = plot('wrecker', building), p = o.at(o.beat / 2);
      dots(way(0, o.beat / 2, o.at), WHITE, 0.6, false);
      target([p[0], p[1], z1 + 0.5], size);
    },
    ufo() {
      const o = plot('ufo', building), [x, , z] = o.at(3);
      grows(add(new THREE.RingGeometry(o.radius * 0.88, o.radius * 0.95, 72).rotateX(-Math.PI / 2), paint(GREEN), [x, 0.2, z]));
      grows(add(new THREE.CircleGeometry(o.radius * 0.88, 72).rotateX(-Math.PI / 2), paint(GREEN, 0.16), [x, 0.18, z]));
      band(o.storey, GREEN);
    },
    tornado() { const o = plot('tornado', building); dots(way(0, o.end, (t) => ground(o.at(t))), WHITE, 0.9); },
    cat() {
      const o = plot('cat', building), p = o.at(1.7);
      dots(way(2.8, 3.4, o.at), WHITE, 0.6, false);
      target([p[0], p[1], z1 + 0.5], size);
    },
    duck() {
      const o = plot('duck', building), p = o.at(o.lands[0]);
      dots(way(0, o.lands[0], o.at), WHITE, 0.6, false);
      target([p[0], H, z1 + 0.5], size);
    },
    foot() { // an arrow from above, and the print it will leave
      const o = plot('foot', building), r = size * 0.75, [x, , z] = o.at(9), g = new THREE.Group(), print = new THREE.Group(), sole = new THREE.Shape();
      sole.moveTo(-5, 0); sole.bezierCurveTo(-5, 2.2, -2.4, 1.5, -0.6, 1.5); sole.bezierCurveTo(1, 1.6, 2.9, 2.6, 3, 0.4); sole.bezierCurveTo(3, -1.4, 2.6, -2.3, 1.2, -2.1); sole.bezierCurveTo(-1, -1.7, -5, -2.2, -5, 0);
      print.add(add(new THREE.ShapeGeometry(sole).rotateX(-Math.PI / 2), paint(RED, 0.6)));
      for (const [tx, ty, t] of [[4.1, 1.5, 0.85], [3.9, 0.2, 0.52], [3.6, -0.75, 0.46], [3.1, -1.6, 0.42], [2.5, -2.4, 0.38]]) print.add(add(new THREE.CircleGeometry(t, 24).rotateX(-Math.PI / 2), paint(RED, 0.6), [tx, 0, -ty]));
      print.position.set(x, 0.2, z); print.scale.setScalar(o.length / 10); print.rotation.y = o.along ? -Math.PI / 2 : 0;
      root.add(print);
      g.add(add(new THREE.ConeGeometry(r, r * 1.5, 24).rotateX(Math.PI), paint(RED, 1), [0, r * 0.75, 0]), add(new THREE.CylinderGeometry(r * 0.4, r * 0.4, r * 1.6, 20), paint(RED, 1), [0, r * 2.2, 0]));
      root.add(g);
      moves.push((t, k) => { g.position.set(x, H + 1.5 + Math.abs(Math.sin(t * 3)) * r * 0.5 + (1 - k) ** 2 * r * 3, z); g.scale.setScalar(Math.max(0.001, k)); print.scale.setScalar(Math.max(0.001, grown(k)) * o.length / 10); });
    },
  };
  return {
    /** rocks: the toys of the plan, or null: nothing to see */
    frame(rocks, now) {
      const want = new Map((rocks ?? []).map((o) => [JSON.stringify(o), o])), calm = still(), dt = Math.min(0.05, now - last);
      last = now;
      for (const [key, o] of want) if (!toys.has(key)) {
        root = new THREE.Group(); moves = []; all.add(root);
        show[o.kind](o);
        toys.set(key, { root, moves, k: 0 });
      }
      for (const [key, o] of toys) {
        const there = want.has(key), was = o.k;
        o.k = calm ? +there : Math.max(0, Math.min(1, o.k + (there ? dt / 0.3 : -dt / 0.15)));
        if (!there && o.k <= 0) { o.root.traverse((m) => { m.geometry?.dispose(); m.material?.dispose(); m.dispose?.(); }); o.root.removeFromParent(); toys.delete(key); continue; }
        if (!calm || o.k !== was) for (const f of o.moves) f(calm ? 0 : now, o.k);
      }
    },
  };
}
