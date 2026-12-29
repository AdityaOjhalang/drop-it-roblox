import * as THREE from 'three';
export function makeRuin(cut) { // stand-in until the real one is there
  const group = new THREE.Group(), m = new THREE.Mesh(new THREE.BoxGeometry(cut.L - 0.6, cut.H - 0.6, 0.3), new THREE.MeshStandardMaterial({ color: '#c9b38a' })); m.position.set(cut.L / 2, cut.H / 2, -Math.min(cut.D - 0.4, cut.deep + 1)); group.add(m); return { group, pose() {} };
}
