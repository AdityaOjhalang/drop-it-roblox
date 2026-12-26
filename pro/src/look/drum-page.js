// Only for look.html (tools/look-build.mjs): the five things view.js has to do for the Drum. Goes away when view.js does them itself.
import * as THREE from 'three';
import { harbourHouse as house } from './harbour.js';
import { buildSite as site } from './site.js';
import { loadMaterials as materials } from './materials.js';
import { drumHouse, drumMaterials } from './drum.js';
import { drumSite } from './drum-site.js';
import { createBodies as pieces } from './bodies.js';
import { createMarks as marks } from './marks.js';
import { drumMarks } from './drum-marks.js';
export { buildScreens, fitUVs } from './site.js';
export const harbourHouse = (building) => (building.ring ? drumHouse(building, fallsOf) : house(building));
let yard = null;
export const buildSite = (M, o) => (o.building?.ring ? (yard = drumSite(M, o)) : site(M, o));
export const createMarks = (o) => (yard ? drumMarks(yard.userData.building, o) : marks(o));
/** view.js: setRun() also tells the site `site.userData.setRun?.(run)`, show() also `site.userData.pose?.(tick)` */
export const createBodies = (building, detail) => {
  const b = pieces(building, detail);
  if (!building.ring) return b;
  const { setRun, pose } = b;
  return Object.assign(b, { setRun(run) { setRun.call(b, run); yard?.userData.setRun(run); }, pose(t, ...more) { pose.call(b, t, ...more); yard?.userData.pose(t); } });
};
export const loadMaterials = async (renderer) => drumMaterials(await materials(renderer));

/** a copy from harbour.js, which will hand its own to drumHouse, as to theatreHouse */
function fallsOf(parts) {
  const falls = new Map();
  for (const p of parts) {
    if (!p.skin || p.bd < 0 || p.glass || p.k === 'raw') continue;
    let c, size, quat;
    if (p.k === 'box') {
      c = p.c; size = p.s;
      quat = new THREE.Quaternion().setFromEuler(new THREE.Euler(p.rx || 0, p.ry || 0, p.rz || 0, 'YXZ'));
    } else {
      const d = new THREE.Vector3(...p.b).sub(new THREE.Vector3(...p.a));
      c = p.a.map((v, k) => (v + p.b[k]) / 2); size = [p.r * 2, d.length(), p.r * 2];
      quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    }
    if (size[0] * size[1] * size[2] < 0.0012) continue;
    (falls.get(p.bd) ?? falls.set(p.bd, []).get(p.bd)).push({ u: p.skin, c, size, quat, m: p.m, roof: !!p.roof });
  }
  for (const list of falls.values()) list.sort((a, c) => a.u - c.u);
  return falls;
}
