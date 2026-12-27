// The streets round the Glass Tower are closed for the demolition: striped barriers across the road, warning lamps and one plain sign each.
import * as THREE from 'three';
import { box, bar, merge } from '../geo.js';
import { canvasTexture } from '../materials.js';
import { lettering } from '../../ui/type.js';

/** list: [x, z, turn, width]: the sign looks along +z turned by `turn`, away from the tower */
export function buildClosures(M, list) {
  const out = new THREE.Group(), parts = [], P = (t) => ({ t }), quads = [];
  for (const [x, z, turn, width] of list) {
    const c = Math.cos(turn), s = Math.sin(turn), at = (a, y, b) => [x + a * c + b * s, y, z - a * s + b * c];
    const put = (a, y, b, w, h, d, t) => parts.push({ ...box(0, 0, 0, w, h, d, 'paintflat', P(t)), c: at(a, y, b), ry: turn });
    for (let u = -width / 2; u < width / 2 - 1; u += 2.5) {
      const m = u + 1.2;
      for (const k of [-0.95, 0.95]) { parts.push(bar(at(m + k, 0.03, -0.3), at(m + k, 1.12, 0), 0.028, 'paintflat', P(0xd8d4ca))); parts.push(bar(at(m + k, 0.03, 0.3), at(m + k, 1.12, 0), 0.028, 'paintflat', P(0xd8d4ca))); }
      for (const y of [0.55, 0.96]) for (let i = 0; i < 8; i++) put(m - 1.05 + i * 0.3, y, 0.05, 0.3, 0.2, 0.03, i % 2 ? 0xf1ede3 : 0xc4321f);
      put(m - 0.95, 1.2, 0, 0.16, 0.16, 0.1, 0xf0a02a);
    }
    const g = new THREE.PlaneGeometry(1.9, 1.05); g.rotateY(turn); g.translate(...at(width * 0.41, 1.72, 0.1)); quads.push(g);
    put(width * 0.41, 1.72, 0.07, 1.96, 1.11, 0.03, 0x33383b);
    for (const k of [-0.7, 0.7]) parts.push(bar(at(width * 0.41 + k, 0, 0.03), at(width * 0.41 + k, 1.3, 0.03), 0.03, 'paintflat', P(0x8e9396)));
  }
  const mesh = new THREE.Mesh(merge(parts, undefined, true), M.paintflat);
  mesh.castShadow = mesh.receiveShadow = true;
  const map = canvasTexture(512, 284, (g) => {
    g.fillStyle = '#e9b22c'; g.fillRect(0, 0, 512, 284); g.strokeStyle = '#1d1f20'; g.lineWidth = 10; g.strokeRect(14, 14, 484, 256);
    g.fillStyle = '#1d1f20'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = lettering('main', 84); g.fillText('ROAD CLOSED', 256, 98, 450);
    g.font = lettering('main', 50); g.fillText('PLANNED DEMOLITION', 256, 192, 440);
  }, { repeat: false });
  const pos = [], nor = [], uv = [], idx = [];
  quads.forEach((g, i) => { pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); uv.push(...g.attributes.uv.array); idx.push(...[0, 2, 1, 2, 3, 1].map((k) => k + i * 4)); });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx);
  out.add(mesh, new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map, roughness: 0.6 })));
  return out;
}
