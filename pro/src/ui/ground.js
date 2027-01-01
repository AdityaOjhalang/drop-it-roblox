// What the page draws into the 3D world, on top of whichever view it has: the landing zone, the bet outline,
// the loads that glow while a fall is scrubbed. Labels lie flat on the ground so they never float over fences or walls.
import * as THREE from 'three';
import { BAND } from './bands.js';
import { lettering } from './type.js';
import { calm as reduced } from '../film/motion.js';

export function createGround(view, building) {
  const root = new THREE.Group();
  view.scene.add(root);
  const flat = (color, opacity, more) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, toneMapped: false, fog: false, ...more });
  const unit = new THREE.BoxGeometry(1, 1, 1), plate = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);

  /** a flat painted ground decal (never a floating sprite) */
  function groundLabel(text, color) {
    const c = document.createElement('canvas'); c.width = 512; c.height = 96;
    const g = c.getContext('2d');
    g.font = lettering('main', 54); g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 10; g.strokeStyle = 'rgba(20,16,10,0.85)'; g.strokeText(text, 256, 50, 496);
    g.fillStyle = color; g.fillText(text, 256, 50, 496);
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(11, 2.06).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map, transparent: true, depthTest: true, depthWrite: false, toneMapped: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    );
    mesh.renderOrder = 6;
    return mesh;
  }

  /** a painted rectangle: fill, a fat border and a flat name on the ground */
  function patch(color, fill, width, labelAt = 'front') {
    const g = new THREE.Group(), inner = new THREE.Mesh(plate, flat(color, fill));
    const sides = [0, 1, 2, 3].map(() => new THREE.Mesh(plate, flat(color, 0.95)));
    const knobs = [0, 1, 2, 3].map(() => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.2, 16), flat(color, 1)); g.add(m); return m; });
    g.add(inner, ...sides);
    let tag = null, shown = '';
    g.set = (r, text, ends = false, big = false) => {
      g.visible = !!r;
      if (big !== g.big) { g.big = big; for (const m of [inner, ...sides, ...knobs]) { m.material.depthTest = !big; m.material.needsUpdate = true; m.renderOrder = big ? 20 : 0; } inner.material.opacity = big ? 0.38 : fill; for (const k of knobs) k.scale.set(big ? 3 : 1, 1, big ? 3 : 1); } // in the hand: over everything, with fat corners
      if (!r) return;
      const w = r.x1 - r.x0, d = r.z1 - r.z0, x = (r.x0 + r.x1) / 2, z = (r.z0 + r.z1) / 2;
      inner.position.set(x, 0.06, z); inner.scale.set(w, 1, d);
      [[x, r.z0, w + width, width], [x, r.z1, w + width, width], [r.x0, z, width, d], [r.x1, z, width, d]].forEach(([px, pz, sx, sz], i) => { sides[i].position.set(px, 0.08, pz); sides[i].scale.set(sx, 1, sz); });
      [[r.x0, r.z0], [r.x1, r.z0], [r.x1, r.z1], [r.x0, r.z1]].forEach(([px, pz], i) => { knobs[i].position.set(px, 0.14, pz); knobs[i].visible = ends; });
      if (text !== shown) { if (tag) { g.remove(tag); tag.material.map.dispose(); tag.material.dispose(); tag.geometry.dispose(); tag = null; } if (text) g.add((tag = groundLabel(text, color))); shown = text; }
      if (tag) {
        tag.material.depthTest = !big; tag.renderOrder = big ? 21 : 6;
        if (labelAt === 'back') tag.position.set(x, 0.11, r.z0 - 1.7);
        else tag.position.set(Math.min(x, r.x1 - 5.5), 0.11, r.z1 > 40 ? r.z1 + 1.8 : Math.min(r.z1 + 1.8, 31.2)); // a long strip ends beyond the car park
        if (labelAt === 'corner') tag.position.set(Math.max(r.x0 + 5.8, r.x1 - 5.8), 0.11, Math.min(r.z1 + 1.8, 31.2));
      }
    };
    root.add(g);
    g.visible = false;
    return g;
  }
  const zone = patch('#ffd23f', 0.13, 0.35, 'front'), bet = patch('#ff5a36', 0.2, 0.3, 'corner'), house = patch('#cce6ff', 0.08, 0.25, 'back');

  // ---------------- loads that follow the pieces
  const carriers = building.members.map((m, i) => ({ m, i })).filter(({ m }) => m.kind === 'column' || m.kind === 'core' || m.kind === 'wall');
  const boxes = carriers.flatMap(({ m, i }) => building.bodies[m.body].parts.map((p) => ({ i, body: m.body, p, id: m.id })));
  const instanced = (n, mat) => {
    const mesh = new THREE.InstancedMesh(unit, mat, n);
    mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 12;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    root.add(mesh);
    return mesh;
  };
  const glow = instanced(boxes.length, flat('#ffffff', 0.9, { depthTest: false })), calm = instanced(boxes.length, flat(BAND[0][1], 0.4));
  const bandColor = BAND.map(([, c]) => new THREE.Color(c)), white = new THREE.Color('#ffffff'), color = new THREE.Color();
  const M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), O = new THREE.Vector3();
  const place = (mesh, k, pose, body, part, grow, dx, dz = 0) => {
    const a = body * 7;
    Q.set(pose[a + 3], pose[a + 4], pose[a + 5], pose[a + 6]);
    O.set(...part.pos).applyQuaternion(Q);
    P.set(pose[a] + O.x + dx, pose[a + 1] + O.y, pose[a + 2] + O.z + dz);
    S.set(part.size[0] + grow, part.size[1], part.size[2] + grow);
    mesh.setMatrixAt(k, M.compose(P, Q, S));
  };
  const nothing = new THREE.Matrix4().makeScale(0, 0, 0);
  let want = null, now = null, rest = []; // the bet: where it is, and where one sees it

  return {
    zone: (r, text) => zone.set(r, text),
    bet(r, text, big) {
      want = r && [r.x0, r.x1, r.z0, r.z1]; rest = [text, true, big];
      if (!want) { now = null; bet.set(null); return; }
      if (reduced) now = [...want];
      now ??= want.map((v, i) => v * 0.7 + (want[i ^ 1] + v) * 0.15); // it opens from the middle
      this.glide(0);
    },
    /** the box follows the hand softly, though it lies on half metres */
    glide(dt) {
      if (!want) return;
      const far = now.some((v, i) => v !== want[i]);
      if (dt && !far) return;
      now = now.map((v, i) => { const n = want[i] + (v - want[i]) * Math.exp(-dt * 26); return Math.abs(n - want[i]) < 0.01 ? want[i] : n; });
      bet.set({ x0: now[0], x1: now[1], z0: now[2], z1: now[3] }, ...rest);
    },
    house: (r, text) => house.set(r, text),
    /** run null: hide. tick may be fractional. lit: member ids that shine white */
    loads(run, tick, lit) {
      glow.visible = calm.visible = !!run;
      if (!run) return;
      const pose = run.pose(tick), use = run.use(tick), blink = (performance.now() / 260) % 2 < 1;
      boxes.forEach((o, k) => {
        const u = use[o.i];
        const hot = lit?.has(o.id), quiet = !hot && u * 100 <= BAND[0][0];
        glow.setMatrixAt(k, nothing); calm.setMatrixAt(k, nothing);
        if (u < 0) return;
        place(quiet ? calm : glow, k, pose, o.body, o.p, hot ? 0.5 : 0.08, 0);
        if (quiet) return;
        const band = BAND.findIndex(([t]) => u * 100 <= t);
        color.copy(hot && blink ? white : bandColor[band]);
        if (u > 1 && blink) color.lerp(white, 0.4);
        glow.setColorAt(k, color);
      });
      glow.instanceMatrix.needsUpdate = true;
      calm.instanceMatrix.needsUpdate = true;
      if (glow.instanceColor) glow.instanceColor.needsUpdate = true;
    },
  };
}
