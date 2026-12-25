// What the page draws into the 3D world, on top of whichever view it has: the landing zone, the bet outline,
// the loads that glow while a fall is scrubbed, and the last fall standing beside the new one as a plaster model.
import * as THREE from 'three';
import { BAND } from './bands.js';

export function createGround(view, building) {
  // where the last fall plays: to the right, clear of the building
  const xs = building.grid.x, BESIDE = xs[xs.length - 1] - xs[0] + 16, high = building.grid.storeys * building.grid.height + 6;
  const root = new THREE.Group();
  view.scene.add(root);
  const flat = (color, opacity, more) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, toneMapped: false, fog: false, ...more });
  const unit = new THREE.BoxGeometry(1, 1, 1), plate = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);

  function words(text, color) {
    const c = document.createElement('canvas'); c.width = 512; c.height = 96;
    const g = c.getContext('2d');
    g.font = 'bold 56px "Arial Narrow", Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 9; g.strokeStyle = 'rgba(20,16,10,0.8)'; g.strokeText(text, 256, 50, 500);
    g.fillStyle = color; g.fillText(text, 256, 50, 500);
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false, transparent: true, toneMapped: false, fog: false }));
    s.scale.set(10, 1.9, 1);
    s.renderOrder = 30;
    return s;
  }

  /** a painted rectangle: fill, a fat border and a name */
  function patch(color, fill, width) {
    const g = new THREE.Group(), inner = new THREE.Mesh(plate, flat(color, fill));
    const sides = [0, 1, 2, 3].map(() => new THREE.Mesh(plate, flat(color, 0.95)));
    const knobs = [0, 1, 2, 3].map(() => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.25, 16), flat(color, 1)); g.add(m); return m; });
    g.add(inner, ...sides);
    let tag = null, shown = '';
    g.set = (r, text, ends = false) => {
      g.visible = !!r;
      if (!r) return;
      const w = r.x1 - r.x0, d = r.z1 - r.z0, x = (r.x0 + r.x1) / 2, z = (r.z0 + r.z1) / 2;
      inner.position.set(x, 0.07, z); inner.scale.set(w, 1, d);
      [[x, r.z0, w + width, width], [x, r.z1, w + width, width], [r.x0, z, width, d], [r.x1, z, width, d]].forEach(([px, pz, sx, sz], i) => { sides[i].position.set(px, 0.09, pz); sides[i].scale.set(sx, 1, sz); });
      [[r.x0, r.z0], [r.x1, r.z0], [r.x1, r.z1], [r.x0, r.z1]].forEach(([px, pz], i) => { knobs[i].position.set(px, 0.2, pz); knobs[i].visible = ends; });
      if (text !== shown) { if (tag) { g.remove(tag); tag.material.map.dispose(); tag.material.dispose(); tag = null; } if (text) g.add((tag = words(text, color))); shown = text; }
      tag?.position.set(x, 0.9, ends ? r.z0 - 2 : r.z1 + 3);
    };
    root.add(g);
    g.visible = false;
    return g;
  }
  const zone = patch('#ffd23f', 0.13, 0.35), bet = patch('#ff5a36', 0.2, 0.3);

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

  // ---------------- the last fall, beside the new one
  const solid = building.bodies.flatMap((b, i) => b.parts.map((p) => ({ i, p })));
  const ghost = instanced(solid.length, new THREE.MeshLambertMaterial({ color: '#e9e4d8' }));
  const ghostTag = words('last time', '#ffffff'), nowTag = words('this time', '#ffd23f');
  nowTag.position.set(0, high, 0);
  // on a tall screen the last fall stands behind the building, so both fit on top of each other
  const BEHIND = 40, tall = () => innerWidth < innerHeight;
  root.add(ghostTag, nowTag);
  ghostTag.visible = nowTag.visible = false;

  return {
    /** where the camera has to look to see both */
    middle: () => (tall() ? [0, -BEHIND / 2] : [BESIDE / 2, 0]),
    zone: (r, text) => zone.set(r, text),
    bet: (r, text) => bet.set(r, text, true),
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
    beside(run, tick) {
      ghost.visible = ghostTag.visible = nowTag.visible = !!run;
      if (!run) return;
      const pose = run.pose(tick), dx = tall() ? 0 : BESIDE, dz = tall() ? -BEHIND : 0;
      ghostTag.position.set(dx, high, dz);
      solid.forEach((o, k) => (pose[o.i * 7 + 1] < -20 ? ghost.setMatrixAt(k, nothing) : place(ghost, k, pose, o.i, o.p, 0, dx, dz)));
      ghost.instanceMatrix.needsUpdate = true;
    },
  };
}
